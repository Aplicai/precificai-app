/**
 * Tour 14 (rodada 15): regras puras dos consertos.
 * Roda via `npm test` (node --test).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { arredondarSomando, reaisDeCem, composicaoSomando100 } from '../src/utils/relatorios.js';
import { adicionarOuSomarItemCombo } from '../src/utils/comboPricing.js';
import { serializarCacheHome, lerCacheHome, CHAVE_CACHE_HOME } from '../src/utils/cacheHome.js';
import { codificarAbaSalva, abaParaRestaurar } from '../src/utils/abaSalva.js';
import { rotuloA11yRanking } from '../src/utils/bcgClassify.js';
import { LOCAL_KEYS_CLEARED_ON_SIGNOUT } from '../src/utils/logoutCleanup.js';

const soma = (xs) => xs.reduce((a, b) => a + b, 0);
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

// ---------- #2: "De cada R$ 100" ----------

test('arredondarSomando: maior resto, soma exata', () => {
  assert.deepEqual(arredondarSomando([22.4, 45.4, 15.4, 16.8], 100), [23, 45, 15, 17]);
  const r = arredondarSomando([33.3333, 33.3333, 33.3334], 100);
  assert.equal(soma(r), 100);
  assert.deepEqual(r, [33, 33, 34]);
  // ruído de ponto flutuante não vira arredondamento para cima
  assert.deepEqual(arredondarSomando([0.15 * 100, 0.85 * 100], 100), [15, 85]);
});

test('arredondarSomando: aceita parte negativa (prejuízo)', () => {
  const r = arredondarSomando([60.6, 40.7, 10.2, -11.5], 100);
  assert.equal(soma(r), 100);
  assert.equal(r[3], -12); // −11,5 → −12 (os outros restos são maiores)
});

test('reaisDeCem: partes inteiras somam R$ 100 e o lucro é o mesmo para Home e Relatórios', () => {
  // Caso do tour: Home arredondava a margem sozinha (16), Relatórios fechava a conta (17).
  const fr = { ingredientes: 0.2245, fixas: 0.4545, variaveis: 0.1545 };
  const cem = reaisDeCem(fr);
  assert.equal(cem.ingredientes + cem.fixas + cem.variaveis + cem.lucro, 100);
  // lucro exato 16,65 → 17 pelo maior resto (as outras sobram ,45)
  assert.equal(cem.lucro, 17);
  for (let k = 0; k < 200; k += 1) {
    const a = Math.random() * 0.5; const b = Math.random() * 0.4; const c = Math.random() * 0.3;
    const x = reaisDeCem({ ingredientes: a, fixas: b, variaveis: c });
    assert.equal(x.ingredientes + x.fixas + x.variaveis + x.lucro, 100);
  }
});

test('reaisDeCem: prejuízo vira lucro negativo e ainda soma 100', () => {
  const x = reaisDeCem({ ingredientes: 0.7, fixas: 0.35, variaveis: 0.1 });
  assert.equal(x.lucro, -15);
  assert.equal(x.ingredientes + x.fixas + x.variaveis + x.lucro, 100);
});

test('Home e Relatórios usam reaisDeCem (mesma conta)', () => {
  assert.match(src('screens/HomeScreen.js'), /reaisDeCem\(/);
  assert.match(src('screens/RelatorioSimplesScreen.js'), /reaisDeCem\(/);
  assert.doesNotMatch(src('screens/HomeScreen.js'), /Math\.round\(\(d\.margemMedia \|\| 0\) \* 100\)/);
});

test('composicaoSomando100: PDF com 1 casa soma 100,0% e a margem fica igual ao resumo', () => {
  // 100,1% do tour: 22,46 + 45,46 + 15,46 + 0,0 → cada uma arredondada sozinha passava de 100.
  const custos = [0.22456, 0.45456, 0.15456];
  const margem = 1 - soma(custos);
  const r = composicaoSomando100(custos, margem);
  const total = Math.round((soma(r.custos) + r.margem) * 1000);
  assert.equal(total, 1000);
  assert.equal(r.margem, Math.round(margem * 1000) / 1000);
});

test('PDF da ficha: "Contas do mês e seu salário" no lugar de "Custos Fixos"', () => {
  const pdf = src('screens/ExportPDFScreen.js');
  assert.doesNotMatch(pdf, /Custos Fixos/);
  assert.match(pdf, /Contas do mês e seu salário/);
  assert.match(pdf, /composicaoSomando100\(/);
});

// ---------- #3: Financeiro é a meta ----------

test('Financeiro: barra "de cada R$ 100" diz que é a meta', () => {
  const f = src('screens/FinanceiroConfigScreen.js');
  assert.match(f, /Lucro que você quer/);
  assert.match(f, /Sua meta: de cada R\$ 100/);
  assert.doesNotMatch(f, /label: 'Seu lucro'/);
});

// ---------- #5: "+" no mesmo item soma ----------

test('adicionarOuSomarItemCombo: mesmo item soma 1 na linha', () => {
  const l1 = adicionarOuSomarItemCombo([], { tipo: 'produto', item_id: 7, quantidade: 1, nome: 'Brigadeiro' });
  const l2 = adicionarOuSomarItemCombo(l1, { tipo: 'produto', item_id: 7, quantidade: 1, nome: 'Brigadeiro' });
  assert.equal(l2.length, 1);
  assert.equal(l2[0].quantidade, 2);
  assert.equal(l1[0].quantidade, 1, 'não muta a lista anterior');
});

test('adicionarOuSomarItemCombo: tipo diferente com o mesmo id vira outra linha', () => {
  const l = adicionarOuSomarItemCombo([{ tipo: 'produto', item_id: 7, quantidade: 1 }], { tipo: 'embalagem', item_id: 7, quantidade: 1 });
  assert.equal(l.length, 2);
});

test('adicionarOuSomarItemCombo: quantidade digitada em PT-BR ("1,5") soma certo', () => {
  const l = adicionarOuSomarItemCombo([{ tipo: 'materia_prima', item_id: '3', quantidade: '1,5' }], { tipo: 'materia_prima', item_id: 3, quantidade: 1 });
  assert.equal(l[0].quantidade, '2,5');
});

// ---------- #1: Cancelar do combo novo ----------

test('Combo novo: Cancelar pergunta como o voltar e o descarte zera o rascunho', () => {
  const c = src('screens/DeliveryCombosScreen.js');
  assert.doesNotMatch(c, /onPress=\{\(\) => \{ setShowComboModal\(false\); setEditingCombo\(null\); \}\}/);
  assert.doesNotMatch(c, /window\.confirm\('Descartar este combo/);
  const fechar = c.slice(c.indexOf('function fecharComboNovo'), c.indexOf('// Incomplete modal actions'));
  assert.match(fechar, /setNovoCombo\(\{ nome: '', preco_venda: '', itens: \[\] \}\)/);
  assert.match(fechar, /removeItem\('deliveryComboDraft'\)/);
});

// ---------- #4: cache da Home por conta ----------

test('cacheHome: só a mesma conta lê', () => {
  const raw = serializarCacheHome('user-a', { d: { totalProdutos: 3 } });
  assert.deepEqual(lerCacheHome(raw, 'user-a'), { d: { totalProdutos: 3 } });
  assert.equal(lerCacheHome(raw, 'user-b'), null);
  assert.equal(lerCacheHome(raw, null), null);
  assert.equal(lerCacheHome('{quebrado', 'user-a'), null);
  assert.equal(lerCacheHome(JSON.stringify({ v: 0, u: 'user-a', p: {} }), 'user-a'), null);
  assert.equal(serializarCacheHome(null, { d: {} }), null);
});

test('cacheHome: sai do aparelho no logout', () => {
  assert.ok(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes(CHAVE_CACHE_HOME));
});

// ---------- #8: aba salva por conta ----------

test('abaSalva: navegador restaura só a mesma conta; app instalado abre no Início', () => {
  const raw = codificarAbaSalva('user-a', 'Mais');
  const validas = ['Início', 'Mais'];
  assert.equal(abaParaRestaurar(raw, 'user-a', { web: true, validas }), 'Mais');
  assert.equal(abaParaRestaurar(raw, 'user-b', { web: true, validas }), null);
  assert.equal(abaParaRestaurar(raw, 'user-a', { web: false, validas }), null);
  // formato antigo (só o nome da aba) → Início
  assert.equal(abaParaRestaurar('Mais', 'user-a', { web: true, validas }), null);
  assert.equal(abaParaRestaurar(codificarAbaSalva('user-a', 'Velha'), 'user-a', { web: true, validas }), null);
});

// ---------- #11: rótulo do Ranking ----------

test('rotuloA11yRanking: fala o lucro de cada venda, não a margem bruta', () => {
  const t = rotuloA11yRanking({ nome: 'Brigadeiro', margemPerc: 81, margemVenda: 0.149 }, 'Estrela', '10 vendas no mês');
  assert.equal(t, 'Brigadeiro, Estrela, lucro de 14,9% por venda, 10 vendas no mês');
  assert.doesNotMatch(t, /81/);
  assert.match(rotuloA11yRanking({ nome: 'X', margemVenda: -0.05 }, 'C', ''), /prejuízo de 5,0% por venda/);
  assert.equal(rotuloA11yRanking({ nome: 'X', margemVenda: null }, 'C', '1 venda no mês'), 'X, C, 1 venda no mês');
});
