/**
 * Tour 16 (rodada 17): regras puras dos consertos + guardas de texto.
 * Roda via `npm test` (node --test).
 */
import { test, beforeEach } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import * as C from '../src/utils/cardapio.js';
import { faixaPrecoAgora, retomadaDoProduto, idRascunhoDoEstado, estadoInicial } from '../src/screens/onboarding/entradaHelpers.js';
import { fonteQtdSemQuebra, larguraQtdSemQuebra, ESCALA_MAX_QTD, LARGURA_POR_CARACTERE } from '../src/utils/qtdSemQuebra.js';
import { criarLeituraAntecipada } from '../src/utils/leituraAntecipada.js';
import { acaoDaConferenciaEntrada } from '../src/utils/perfilSetup.js';
import { guardarNomeNegocioSessao, nomeNegocioSessao, limparNomeNegocioSessao } from '../src/utils/nomeNegocioSessao.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ── Supabase em memória (jornada_missoes), como em jornada.test.mjs ──
const UID = 'u-17';
let tabela;
let sessao;
function builder() {
  const filtros = {};
  const q = {
    select() { return q; },
    eq(col, val) { filtros[col] = val; return q; },
    upsert(row) {
      const k = `${row.user_id}:${row.missao}`;
      tabela.set(k, { concluida_em: null, ...(tabela.get(k) || {}), ...row });
      return Promise.resolve({ error: null });
    },
    maybeSingle() { return Promise.resolve({ data: tabela.get(`${filtros.user_id}:${filtros.missao}`) || null, error: null }); },
    then(res, rej) {
      const data = [...tabela.values()].filter((r) => r.user_id === filtros.user_id);
      return Promise.resolve({ data, error: null }).then(res, rej);
    },
  };
  return q;
}
globalThis.__supabaseStub = { auth: { getSession: async () => ({ data: { session: sessao } }) }, from: () => builder() };
const J = await import('../src/services/jornada.js');

beforeEach(() => {
  tabela = new Map();
  sessao = { user: { id: UID } };
});

// ---------- #7: perguntas do cardápio ----------

test('#7 componente que é pedaço de frase não vira pergunta ("A na casa: você faz aqui…")', () => {
  assert.equal(C.componenteValido('na casa'), false);
  assert.equal(C.componenteValido('Na casa'), false);
  assert.equal(C.componenteValido('a da casa'), false);
  assert.equal(C.componenteValido('de'), false);
  assert.equal(C.componenteValido('aqui'), false);
  assert.equal(C.componenteValido('Pão de hambúrguer'), true);
  assert.equal(C.componenteValido('Massa de pizza'), true);
  assert.equal(C.componenteValido('Pão'), true, 'comida curta de verdade fica');
  assert.equal(C.componenteValido('Ovo'), true);
  assert.equal(C.componenteDaPergunta('Calabresa', 'Você faz na casa ou compra pronto?'), null);

  const r = C.normalizarItensCardapio([
    { nome: 'Calabresa', tipo: 'produto', preco: 48, categoria: 'Pizzas', duvida: 'Você faz na casa ou compra pronto?' },
    { nome: 'Portuguesa', tipo: 'produto', preco: 50, categoria: 'Pizzas', duvida: 'Você faz na casa ou compra pronto?' },
    { nome: 'Na casa', tipo: 'base', duvida: 'Você faz na casa aqui ou compra pronto?' },
  ]);
  const perguntas = C.perguntasPendentes(r).map((p) => p.duvida);
  assert.ok(!perguntas.some((p) => /^A na casa/.test(p)), perguntas.join(' | '));
  assert.ok(!r.some((it) => it.nome === 'Na casa'));
  assert.deepEqual(r.map((it) => it.nome), ['Calabresa', 'Portuguesa']);
});

test('#7 título de seção não vira ingrediente ("Sobremesa · vai em Delícia de Morango")', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Delícia de Morango', tipo: 'produto', preco: 18, categoria: 'Sobremesas' },
    { nome: 'Pudim', tipo: 'produto', preco: 12, categoria: 'Sobremesas' },
    { nome: 'Sobremesa', tipo: 'ingrediente', duvida: 'Você faz a sobremesa aqui ou compra pronta?' },
    { nome: 'Calda de chocolate', tipo: 'base', duvida: 'Você faz a calda de chocolate aqui ou compra pronta?' },
  ]);
  assert.ok(!r.some((it) => it.nome === 'Sobremesa'));
  const rotulos = C.perguntasPendentes(r).map(C.rotuloDaDuvida);
  assert.ok(!rotulos.includes('Sobremesa · vai em Delícia de Morango'), rotulos.join(' | '));
  assert.ok(r.some((it) => it.nome === 'Calda de chocolate'), 'componente de verdade fica');
  // Produto vendido com o mesmo nome da seção (tem preço) fica.
  const r2 = C.normalizarItensCardapio([
    { nome: 'Sobremesa', tipo: 'produto', preco: 9, categoria: 'Sobremesas' },
  ]);
  assert.equal(r2.length, 1);
});

test('#7 "Massa de pizza" vai em TODAS as pizzas que a citam (não só na que perguntou)', () => {
  const r = C.normalizarItensCardapio([
    { nome: 'Calabresa', tipo: 'produto', preco: 48, categoria: 'Pizzas', duvida: 'Você faz a massa da pizza ou compra pronta?' },
    { nome: 'Portuguesa', tipo: 'produto', preco: 50, categoria: 'Pizzas' },
    { nome: 'Marguerita', tipo: 'produto', preco: 46, categoria: 'Pizzas' },
    { nome: 'Batata frita', tipo: 'produto', preco: 25, categoria: 'Porções' },
  ]);
  const massa = r.find((it) => it.nome === 'Massa de pizza');
  assert.ok(massa);
  assert.deepEqual([...massa.usadoEm].sort(), ['Calabresa', 'Marguerita', 'Portuguesa']);
  assert.equal(C.rotuloDaDuvida(massa), 'Massa de pizza · vai em 3 itens');
});

test('#7 prompt do servidor pede nome de comida (sem frase nem título de seção)', () => {
  const f = src('supabase/functions/ler-cardapio/index.ts');
  assert.match(f, /nunca um pedaço de frase \("na casa", "a da casa"\), nunca o título de uma seção do cardápio/);
});

// ---------- #6: faixa "Preço agora" ----------

const pilhaFn = (e) => ({ preco: e._preco, bloqueado: false });
const est = (preco, passo = 'precos') => ({ ...estadoInicial(), receita: { rende: 1, ingredientes: [{ nome: 'x' }], embalagem: null }, _preco: preco, _ui: { ...estadoInicial()._ui, passo } });

test('#6 voltar com ‹ para uma tela com preço sempre mostra a faixa (do preço de agora)', () => {
  // Voltou: sem faixa guardada, preço da tela = preço de chegada.
  const f = faixaPrecoAgora({ entrou: null, passo: 'precos', estado: est(3.27), pilha: { preco: 3.27 }, precoTela: 3.27, pilhaFn });
  assert.ok(f && f.texto.startsWith('Preço agora R$'), JSON.stringify(f));
  assert.match(f.texto, /3,27/);
  // Faixa guardada com outro preço (o 3º ingrediente mudou depois): não some.
  const g = faixaPrecoAgora({ entrou: { id: 1, texto: 'Preço agora R$ 2,00 (+R$ 0,10 com os ingredientes)', sinal: 1, preco: 2 }, passo: 'precos', estado: est(3.27), pilha: { preco: 3.27 }, precoTela: 3.27, pilhaFn });
  assert.match(g.texto, /3,27/);
  // Faixa guardada que bate: ela mesma.
  const ok = { id: 2, texto: 'Preço agora R$ 3,27 (+R$ 0,40 com os ingredientes)', sinal: 1, preco: 3.27 };
  assert.equal(faixaPrecoAgora({ entrou: ok, passo: 'precos', estado: est(3.27), pilha: { preco: 3.27 }, precoTela: 3.27, pilhaFn }), ok);
  // Preço mudando nesta tela: o quanto ela somou.
  const v = faixaPrecoAgora({ entrou: ok, passo: 'precos', estado: est(3.5), pilha: { preco: 3.5 }, precoTela: 3.27, pilhaFn });
  assert.equal(v.id, 'vivo-precos');
  assert.match(v.texto, /\+R\$\s?0,23/);
  // Sem preço, bloqueado ou antes da receita: sem faixa.
  assert.equal(faixaPrecoAgora({ passo: 'precos', estado: est(0), pilha: { preco: 0 }, pilhaFn }), null);
  assert.equal(faixaPrecoAgora({ passo: 'precos', estado: est(3), pilha: { preco: 3, bloqueado: true }, pilhaFn }), null);
  assert.equal(faixaPrecoAgora({ passo: 'pedido', estado: est(3), pilha: { preco: 3 }, pilhaFn, vazio: true }), null);
  // A tela usa a faixa calculada (não o snapshot).
  assert.match(src('src/screens/onboarding/EntradaScreen.js'), /const entrouAgora = faixaPrecoAgora\(\{/);
});

// ---------- #4: Qtd sem quebrar linha ----------

test('#4 "0,395" cabe numa linha no Qtd com fonte grande (fonte diminui o que precisar)', () => {
  for (const escala of [1, 1.3, 1.5, 2]) {
    const f = fonteQtdSemQuebra('0,395', { largura: 56, fonte: 12, padding: 4, borda: 1, escala });
    const usada = Math.min(Math.max(escala, 1), ESCALA_MAX_QTD);
    assert.ok(5 * LARGURA_POR_CARACTERE * f * usada <= 56 - 8 - 2 - 2 + 1e-9, `escala ${escala}: fonte ${f}`);
    assert.ok(f <= 12 && f >= 8);
  }
  assert.equal(fonteQtdSemQuebra('1', { largura: 56, fonte: 12, padding: 4, borda: 1, escala: 1 }), 12, 'texto curto: fonte normal');
  // Campo sem largura fixa (passo a passo): a largura mínima cresce.
  assert.ok(larguraQtdSemQuebra('0,395', { fonte: 13, padding: 4, borda: 0, escala: 2 }) > 40);
});

test('#4 os 6 campos de várias linhas usam o ajuste sem quebra', () => {
  const cn = src('src/components/CampoNumero.js');
  assert.match(cn, /maxFontSizeMultiplier: ESCALA_MAX_QTD/);
  assert.match(cn, /const ajuste = rest\.multiline && rest\.numberOfLines === 1 \? estiloQtdSemQuebra\(campo\.value, rest\.style\) : null;/);
  const pf = src('src/screens/ProdutoFormScreen.js');
  assert.equal((pf.match(/\{\.\.\.PROPS_ARRASTE_ROLA_PAGINA\}/g) || []).length, 3, '3 CampoNumero (ajuste automático)');
  assert.match(pf, /colQtd: \{ width: 56, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' \}/);
  const ecm = src('src/components/EntityCreateModal.js');
  assert.equal((ecm.match(/\{\.\.\.PROPS_ARRASTE_ROLA_PAGINA\}/g) || []).length, 3);
  assert.equal((ecm.match(/estiloQtdSemQuebra\(/g) || []).length, 3);
});

// ---------- #5: seta ‹ depois do voltar do Android ----------

test('#5 seta ‹ da Entrada: sem fundo em nenhum estado e nova a cada voltar do Android', () => {
  const e = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(e, /<Pressable key=\{`seta-\$\{setaN\}`\} onPress=\{voltar\} style=\{estiloSeta\}/);
  assert.match(e, /return \[s\.voltar, \{ backgroundColor: 'transparent', opacity: pressed \? 0\.6 : 1 \}\];/);
  assert.match(e, /TextInput\.State\?\.currentlyFocusedInput\?\.\(\)/);
  assert.match(e, /setSetaN\(\(n\) => n \+ 1\);/);
});

// ---------- #8: carregando do item do cardápio ----------

test('#8 item do cardápio: título neutro e a pergunta "O que vai no X?" sem esperar o mínimo', () => {
  const e = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(e, /return doCardapio \? 'Procurando a receita…' : 'A IA está montando sua receita…';/);
  assert.match(e, /<Buscando produto=\{estado\.produto \|\| texto\} doCardapio=\{!!ui\.itemCardapio\} \/>/);
  assert.match(e, /const falta = \(generica && !descricao \? 0 : 1400\) - \(Date\.now\(\) - inicio\);/);
});

// ---------- #9: "Copiado ✓" no botão ----------

test('#9 Tabela de preços: "Copiado ✓" no botão tocado, sem toast de sucesso', () => {
  const t = src('src/screens/TabelaPrecosScreen.js');
  assert.match(t, /export const ROTULO_COPIADO = 'Copiado';/);
  assert.match(t, /texto=\{copiado === 'tabela' \? ROTULO_COPIADO : 'Copiar a tabela'\}/);
  assert.match(t, /texto=\{copiado === 'link' \? ROTULO_COPIADO : 'Copiar link'\}/);
  assert.doesNotMatch(t, /showToast\(ok \? 'Copiado/);
  assert.match(t, /if \(ok\) \{ marcarCopiado\('tabela'\); return; \}/);
  assert.match(t, /if \(ok\) \{ marcarCopiado\('link'\); return; \}/);
});

// ---------- #2: "Seu negócio" vira a raiz ----------

test('#2 conexão voltou numa conta sem nome: "Seu negócio" é a raiz (sem ‹ e sem Home vazia atrás)', () => {
  assert.deepEqual(acaoDaConferenciaEntrada('ProfileSetup'), { tipo: 'reset', index: 0, routes: [{ name: 'ProfileSetup' }] });
  assert.deepEqual(acaoDaConferenciaEntrada('Entrada'), { tipo: 'navigate', name: 'Entrada' });
  assert.equal(acaoDaConferenciaEntrada(false), null);
  assert.equal(acaoDaConferenciaEntrada(null), null);
  const h = src('src/screens/HomeScreen.js');
  assert.match(h, /raiz\.dispatch\(CommonActions\.reset\(\{ index: acao\.index, routes: acao\.routes \}\)\);/);
});

// ---------- #1: Home depois do "Sair por agora" ----------

test('#1 leitura antecipada: usada uma vez, dentro da validade, e descartável', async () => {
  let t = 0;
  let leituras = 0;
  const a = criarLeituraAntecipada({ ler: async () => { leituras += 1; return leituras; }, validadeMs: 100, agora: () => t });
  assert.equal(a.tomar(), null, 'nada começado');
  const p1 = a.iniciar();
  assert.equal(a.iniciar(), p1, 'começar de novo reaproveita');
  assert.equal(await a.tomar(), 1);
  assert.equal(a.tomar(), null, 'uma vez só');
  a.iniciar();
  t = 500;
  assert.equal(a.tomar(), null, 'vencida');
  a.iniciar();
  a.descartar();
  assert.equal(a.tomar(), null);
  // Erro na leitura não vira rejeição sem dono e chega para quem toma.
  const b = criarLeituraAntecipada({ ler: async () => { throw new Error('rede'); } });
  b.iniciar();
  await assert.rejects(b.tomar(), /rede/);
});

test('#1 Home começa a Jornada junto (1ª vez), sincroniza as receitas base depois; nome sai na hora', () => {
  const h = src('src/screens/HomeScreen.js');
  // Rodada 18: a antecipação e a sincronização esperam a conferência do onboarding.
  // Abertura (22/12/2026): a trilha é antecipada na mesma regra, junto com a Jornada.
  assert.match(h, /if \(vaiAbrir \|\| !vivoRef\.current\) return null;[\s\S]{0,600}anteciparTrilha\(userIdRef\.current, getDatabase\);\n\s+return anteciparJornada\(userIdRef\.current\);/);
  assert.match(h, /await primeiraCarga;\n\s+await Promise\.resolve\(jornadaP\)\.catch\(\(\) => null\);/);
  assert.match(h, /const custos = await sincronizarCustosPreparos/);
  assert.match(h, /useState\(\(\) => nomeNegocioSessao\(user\?\.id\)\)/);
  // Mesma SQL da Jornada (missoesDerivadas): a leitura em voo é compartilhada.
  assert.match(h, /'SELECT nome_negocio, telefone FROM perfil LIMIT 1'/);
  assert.match(src('src/services/jornada.js'), /'SELECT nome_negocio, telefone FROM perfil LIMIT 1'/);
  const j = src('src/components/Jornada.js');
  assert.match(j, /dados = await \(antecipada\.tomar\(uidRef\.current\) \|\| lerDadosJornada\(\)\);/);
  assert.match(src('src/screens/PerfilScreen.js'), /guardarNomeNegocioSessao\(user\?\.id, nomeNeg\);/);
});

test('#1 nome do negócio da sessão é por conta', () => {
  limparNomeNegocioSessao();
  assert.equal(nomeNegocioSessao('a'), '');
  guardarNomeNegocioSessao('a', '  Doces da Ana ');
  assert.equal(nomeNegocioSessao('a'), 'Doces da Ana');
  assert.equal(nomeNegocioSessao('b'), '', 'outra conta não vê');
  guardarNomeNegocioSessao('a', '');
  assert.equal(nomeNegocioSessao('a'), 'Doces da Ana', 'vazio não apaga');
});

// ---------- #3: progresso do produto do cardápio ----------

const estadoTcho = () => ({
  ...estadoInicial(),
  pedido: 'Tchó Tchó',
  produto: 'Tchó Tchó',
  precoAtual: 12,
  receita: { rende: 5, ingredientes: [{ nome: 'Leite condensado', quantidade: 395, unidade: 'g' }], embalagem: null },
  _ui: { ...estadoInicial()._ui, passo: 'rende', itemCardapio: { id: 'produto-42', produtoId: 42, pedido: 'Tchó Tchó', nome: 'Tchó Tchó', preco: 12 } },
});

test('#3 rascunho do produto: grava, volta igual (receita, 5 porções, item do cardápio) e apaga', async () => {
  assert.equal(await J.salvarRascunhoProduto(42, 'receita', estadoTcho()), true);
  const j = await J.lerJornada();
  assert.ok(!j.concluidas.has(J.RASCUNHOS_CARDAPIO), 'não é missão');
  const r = J.rascunhoDoProduto(j, 42);
  assert.equal(r.deEntrada, false);
  const ret = retomadaDoProduto(r, 'completo');
  // 22/12/2026: parou no rendimento antigo → a tela da receita (o rendimento está nela).
  assert.equal(ret.passo, 'receita');
  assert.equal(ret.estado.receita.rende, 5);
  assert.equal(ret.estado.receita.ingredientes.length, 1);
  assert.equal(ret.estado._ui.itemCardapio.preco, 12, '"No cardápio: R$ 12,00" volta junto');
  assert.deepEqual([...J.idsComRascunho(j)], [42]);
  assert.equal(J.rascunhoDoProduto(j, 7), null);
  assert.equal(await J.apagarRascunhoProduto(42), true);
  assert.equal(J.rascunhoDoProduto(await J.lerJornada(), 42), null);
});

test('#3 1ª entrada parada no mesmo produto do cardápio também conta como rascunho dele', async () => {
  await J.salvarEntradaParcial('receita', estadoTcho());
  const j = await J.lerJornada();
  const r = J.rascunhoDoProduto(j, 42);
  assert.equal(r.deEntrada, true);
  assert.equal(retomadaDoProduto(r).estado.receita.rende, 5);
  assert.ok(J.idsComRascunho(j).has(42));
});

test('#3 rascunho sem receita montada começa de novo; modo próximo só nas telas da receita', () => {
  const vazio = { ...estadoTcho(), receita: { rende: 1, ingredientes: [], embalagem: null } };
  assert.equal(retomadaDoProduto({ estado: vazio }), null);
  const nasContas = { ...estadoTcho(), _ui: { ...estadoTcho()._ui, passo: 'contas' } };
  assert.equal(retomadaDoProduto({ estado: nasContas }, 'proximo').passo, 'precos');
  assert.equal(retomadaDoProduto({ estado: estadoTcho() }, 'proximo').passo, 'receita');
});

test('#3 para onde vai o progresso: rascunho só fora da 1ª entrada e com produto do cardápio', () => {
  const e = estadoTcho();
  assert.equal(idRascunhoDoEstado(e, 'rende', { modo: 'completo', semProgresso: false }), null, '1ª entrada grava na linha dela');
  assert.equal(idRascunhoDoEstado(e, 'rende', { modo: 'completo', semProgresso: true }), 42);
  assert.equal(idRascunhoDoEstado(e, 'rende', { modo: 'proximo' }), 42);
  assert.equal(idRascunhoDoEstado(e, 'buscando', { modo: 'proximo' }), null);
  assert.equal(idRascunhoDoEstado(e, 'resultado', { modo: 'proximo' }), null);
  assert.equal(idRascunhoDoEstado({ ...e, _ui: {} }, 'rende', { modo: 'proximo' }), null);
  const t = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(t, /if \(itemParam\) \{ if \(!retomouItemRef\.current\) buscar\(itemParam\.pedido, itemParam\); \}/);
  // Rodada 18: só apaga quando há (ou pode haver) rascunho, depois das leituras do resultado.
  assert.match(t, /if \(apagarRascunho\) enfileirar\(\(\) => apagarRascunhoProduto\(apagarRascunho\)\);/);
});

// ---------- #10: produto em andamento no "Seu próximo passo" ----------

test('#10 produto do cardápio em andamento vem primeiro, como "Continuar"', () => {
  const itens = [{ produtoId: 1, nome: 'A' }, { produtoId: 42, nome: 'Tchó Tchó' }, { produtoId: 3, nome: 'C' }];
  const r = C.ordenarComRascunho(itens, new Set([42]));
  assert.deepEqual(r.map((x) => x.nome), ['Tchó Tchó', 'A', 'C']);
  assert.equal(r[0].emAndamento, true);
  assert.equal(r[1].emAndamento, false);
  assert.deepEqual(C.ordenarComRascunho(itens, new Set()).map((x) => x.nome), ['A', 'Tchó Tchó', 'C']);
  assert.match(src('src/components/Jornada.js'), /\{proximo\.emAndamento \? 'Continuar' : 'Calcular'\} \{proximo\.nome\}/);
});
