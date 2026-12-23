/**
 * Testes — faixa com dica da Precí no topo das listas (22/12/2026):
 * regras puras (src/components/preci/faixa.js), falas novas
 * (lembrete.* da faixa e dica.<tela> em src/data/preciFalas.js) e o uso nas telas.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const F = await import('../src/data/preciFalas.js');
const X = await import('../src/components/preci/faixa.js');

const TELA_ARQUIVO = {
  ingredientes: 'src/screens/MateriasPrimasScreen.js',
  receitas: 'src/screens/PreparosScreen.js',
  produtos: 'src/screens/ProdutosListScreen.js',
  embalagens: 'src/screens/EmbalagensScreen.js',
  combos: 'src/screens/DeliveryCombosScreen.js',
  lista_compras: 'src/screens/ListaComprasScreen.js',
};

// ── Falas ────────────────────────────────────────────────────────────────

test('toda tela da faixa tem 2 a 4 dicas, curtas e sem valor solto', () => {
  assert.deepEqual([...X.TELAS_FAIXA].sort(), Object.keys(TELA_ARQUIVO).sort());
  for (const tela of X.TELAS_FAIXA) {
    const lista = F.FALAS[`dica.${tela}`];
    assert.ok(Array.isArray(lista) && lista.length >= 2 && lista.length <= 4, `dica.${tela}`);
    for (const t of lista) {
      assert.ok(t.length <= X.MAX_FAIXA, `dica.${tela}: ${t.length} caracteres em "${t}"`);
      assert.ok(!/\{\w+\}/.test(t), `dica.${tela}: "${t}"`);
    }
  }
});

// Todas as linhas que dicaDaTela pode devolver, com os maiores valores possíveis.
const MAIORES = {
  ingredientes: [{ semPreco: 999, estimados: 999 }, { diasUltimoPreco: 999 }],
  produtos: [{ abaixo: 999, podeFiltrar: true }, { semPreco: 999, podeFiltrar: true }],
  receitas: [{ semRendimento: 999 }, { semCusto: 999 }],
  embalagens: [{ semPreco: 999 }],
  combos: [{ abaixoDoCusto: 999 }, { semPreco: 999 }],
  lista_compras: [{}],
};

test('toda linha da faixa existe, troca os valores e cabe em ~2 linhas', () => {
  for (const [tela, casos] of Object.entries(MAIORES)) {
    for (const resumo of [...casos, {}]) {
      const d = X.dicaDaTela(tela, resumo);
      assert.ok(d && F.FALAS[d.chave], `${tela}: ${d && d.chave}`);
      for (let semente = 0; semente < 8; semente++) {
        const t = F.falaCom(d.chave, semente, d.valores);
        assert.ok(t, `${d.chave}: fala vazia (faltou valor?)`);
        assert.ok(t.length <= X.MAX_FAIXA, `${d.chave}: ${t.length} caracteres em "${t}"`);
      }
      if (d.acao) assert.ok(X.ROTULO_ACAO[d.acao], `${d.acao} sem rótulo`);
    }
  }
});

test('lembretes da faixa: o alvo é o preço/o dado, nunca a pessoa', () => {
  for (const [chave, lista] of Object.entries(F.FALAS)) {
    if (!chave.startsWith('lembrete.') && !chave.startsWith('dica.')) continue;
    for (const t of lista) {
      assert.ok(!/voc[eê] (errou|erra|esqueceu|est[aá] errad)|culpa|burr|descuid/i.test(t), `${chave}: "${t}"`);
      assert.ok(!/\b(te|ti|contigo)\b/i.test(t), `${chave}: "${t}"`);
    }
  }
});

// ── Qual linha ───────────────────────────────────────────────────────────

test('ingredientes: sem o seu preço > preço velho > dica', () => {
  const a = X.dicaDaTela('ingredientes', { semPreco: 3, estimados: 2, diasUltimoPreco: 90 });
  assert.equal(a.chave, 'lembrete.precos');
  assert.equal(a.valores.qtd, '3 ingredientes');
  assert.equal(a.acao, 'so_estimados');
  assert.equal(X.dicaDaTela('ingredientes', { semPreco: 1 }).valores.qtd, '1 ingrediente');
  assert.equal(X.dicaDaTela('ingredientes', { semPreco: 1, estimados: 0 }).acao, null, 'sem estimado o filtro não mostra nada');
  const v = X.dicaDaTela('ingredientes', { semPreco: 0, diasUltimoPreco: 40 });
  assert.deepEqual(v, { chave: 'lembrete.preco_velho', valores: { dias: '40' }, acao: 'importar_nota' });
  assert.equal(X.dicaDaTela('ingredientes', { diasUltimoPreco: X.DIAS_PRECO_VELHO - 1 }).chave, 'dica.ingredientes');
  assert.equal(X.dicaDaTela('ingredientes', { diasUltimoPreco: null }).chave, 'dica.ingredientes', 'sem data: não fala de preço velho');
  assert.equal(X.dicaDaTela('ingredientes').chave, 'dica.ingredientes');
});

test('produtos: abaixo do certo > sem preço > dica; falta a receita não repete o chip', () => {
  const a = X.dicaDaTela('produtos', { abaixo: 2, semPreco: 5, podeFiltrar: true });
  assert.equal(a.chave, 'lembrete.produtos_abaixo');
  assert.equal(a.valores.qtd, '2 produtos');
  assert.equal(a.acao, 'filtro_abaixo');
  assert.equal(X.dicaDaTela('produtos', { abaixo: 1 }).acao, null, 'sem meta de lucro não há filtro');
  const b = X.dicaDaTela('produtos', { semPreco: 1, podeFiltrar: true });
  assert.equal(b.chave, 'lembrete.produtos_sem_preco');
  assert.equal(b.valores.qtd, '1 produto');
  assert.equal(b.acao, 'filtro_sem_preco');
  assert.equal(X.dicaDaTela('produtos', { semReceita: 4 }).chave, 'dica.produtos');
});

test('receitas, embalagens, combos e lista de compras', () => {
  assert.equal(X.dicaDaTela('receitas', { semRendimento: 1, semCusto: 2 }).valores.qtd, '1 receita base');
  assert.equal(X.dicaDaTela('receitas', { semCusto: 2 }).chave, 'lembrete.receitas_sem_custo');
  assert.equal(X.dicaDaTela('receitas', { semCusto: 2 }).valores.qtd, '2 receitas base');
  assert.equal(X.dicaDaTela('receitas', {}).chave, 'dica.receitas');
  assert.equal(X.dicaDaTela('embalagens', { semPreco: 2 }).valores.qtd, '2 embalagens');
  assert.equal(X.dicaDaTela('embalagens', {}).chave, 'dica.embalagens');
  assert.equal(X.dicaDaTela('combos', { abaixoDoCusto: 1, semPreco: 1 }).chave, 'lembrete.combos_abaixo_custo');
  assert.equal(X.dicaDaTela('combos', { semPreco: 1 }).chave, 'lembrete.combos_sem_preco');
  assert.equal(X.dicaDaTela('combos', {}).chave, 'dica.combos');
  assert.equal(X.dicaDaTela('lista_compras', { qualquer: 1 }).chave, 'dica.lista_compras');
  assert.equal(X.dicaDaTela('home', {}), null, 'tela fora da lista: sem faixa');
});

test('contagens inválidas não viram lembrete', () => {
  for (const v of [NaN, -3, '0', null, undefined, 'abc']) {
    assert.equal(X.dicaDaTela('embalagens', { semPreco: v }).chave, 'dica.embalagens', String(v));
  }
});

// ── Resumos a partir das linhas ─────────────────────────────────────────

test('resumo dos ingredientes: sem o seu preço = sem preço OU estimado do kit', () => {
  const agora = Date.parse('2026-12-22T12:00:00Z');
  const r = X.resumoIngredientes([
    { preco_por_kg: 0, marca: null, updated_at: '2026-11-01 10:00:00' },
    { preco_por_kg: 12, marca: '__VALOR_ESTIMADO_KIT__', updated_at: '2026-11-10T10:00:00Z' },
    { preco_por_kg: 8, marca: 'Dona Benta', updated_at: 'lixo' },
    { preco_por_kg: null },
  ], agora);
  assert.equal(r.semPreco, 3);
  assert.equal(r.estimados, 1);
  assert.equal(r.diasUltimoPreco, 42);
  assert.deepEqual(X.resumoIngredientes(null), { semPreco: 0, estimados: 0, diasUltimoPreco: null });
});

test('dias desde o último preço: a data mais recente; nenhuma válida → null', () => {
  const agora = Date.parse('2026-12-22T00:00:00Z');
  assert.equal(X.diasDesdeUltima(['2026-12-01T00:00:00Z', '2026-12-20T00:00:00Z'], agora), 2);
  assert.equal(X.diasDesdeUltima([null, '', 'x'], agora), null);
  assert.equal(X.diasDesdeUltima(['2027-01-01T00:00:00Z'], agora), 0, 'relógio adiantado não dá negativo');
  assert.equal(X.diasDesdeUltima(undefined, agora), null);
});

test('resumo das receitas, embalagens e combos', () => {
  assert.deepEqual(X.resumoReceitas([
    { rendimento_total: 0, custo_por_kg: 0 },
    { rendimento_total: 1000, custo_por_kg: 0 },
    { rendimento_total: 500, custo_por_kg: 12.5 },
  ]), { semRendimento: 1, semCusto: 1 });
  assert.deepEqual(X.resumoEmbalagens([{ preco_unitario: 0 }, { preco_unitario: 0.3 }, {}]), { semPreco: 2 });
  assert.deepEqual(X.resumoCombos([
    { preco_venda: 10, custo: 12, itens: [1] },
    { preco_venda: 10, custo: 10.004, itens: [1] },
    { preco_venda: 0, custo: 5, itens: [1] },
    { preco_venda: 0, custo: 0, itens: [] },
    null,
  ]), { abaixoDoCusto: 1, semPreco: 1 });
});

// ── Quando aparece ──────────────────────────────────────────────────────

test('faixa some no meio de uma tarefa, com erro, vazia ou com outro aviso da Precí', () => {
  assert.equal(X.faixaVisivel({}), true);
  assert.equal(X.faixaVisivel(), true);
  for (const k of ['carregando', 'erro', 'offline', 'buscando', 'filtrando', 'selecionando', 'vazio', 'outroAviso']) {
    assert.equal(X.faixaVisivel({ [k]: true }), false, k);
  }
});

// ── Minimizada por tela ─────────────────────────────────────────────────

test('minimizada fica salva por tela no aparelho', async () => {
  const mem = new Map();
  const storage = { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => { mem.set(k, v); } };
  assert.equal(await X.lerFaixaMinimizada(storage, 'produtos'), false);
  await X.salvarFaixaMinimizada(storage, 'produtos', true);
  assert.equal(mem.get('preci_faixa_minimizada_produtos'), '1');
  assert.equal(await X.lerFaixaMinimizada(storage, 'produtos'), true);
  assert.equal(await X.lerFaixaMinimizada(storage, 'receitas'), false, 'cada tela tem a sua');
  await X.salvarFaixaMinimizada(storage, 'produtos', false);
  assert.equal(await X.lerFaixaMinimizada(storage, 'produtos'), false);
  const ruim = { getItem: async () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); } };
  assert.equal(await X.lerFaixaMinimizada(ruim, 'produtos'), false);
  await X.salvarFaixaMinimizada(ruim, 'produtos', true);
  assert.equal(await X.lerFaixaMinimizada(null, 'produtos'), false);
  assert.notEqual(X.chaveFaixaMinimizada('produtos'), 'preci_companheira_minimizada', 'não mistura com a da Entrada');
});

// ── Uso nas telas ───────────────────────────────────────────────────────

test('cada tela usa a faixa com a regra (visível + linha) e a própria chave', () => {
  for (const [tela, arq] of Object.entries(TELA_ARQUIVO)) {
    const t = fs.readFileSync(arq, 'utf8');
    assert.match(t, new RegExp(`<PreciFaixa[\\s\\S]{0,40}tela="${tela}"`), `${arq}: tela="${tela}"`);
    assert.match(t, /faixaVisivel\(/, arq);
    assert.match(t, new RegExp(`dicaDaTela\\('${tela}'`), arq);
  }
});

test('sem empilhar: Ingredientes trocou o PrecosZeradosBanner pela faixa; Produtos esconde com o "Opa, prejuízo!"', () => {
  const ing = fs.readFileSync(TELA_ARQUIVO.ingredientes, 'utf8');
  assert.ok(!/<PrecosZeradosBanner/.test(ing), 'a mesma fala não aparece duas vezes');
  const prod = fs.readFileSync(TELA_ARQUIVO.produtos, 'utf8');
  assert.match(prod, /outroAviso: !!alertaFraco/);
  const c = fs.readFileSync('src/components/preci/PreciFaixa.js', 'utf8');
  assert.match(c, /<PreciReacao/, 'parada no topo das listas (reação estática)');
  assert.match(c, /PreciRosto/, 'minimizada vira o rostinho');
  assert.ok(!/tom="alerta"/.test(c), 'vermelho só no "Opa, prejuízo!"');
});
