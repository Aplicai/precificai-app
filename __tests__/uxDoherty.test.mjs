/**
 * Rodada UX 1.0.1 (Frente B, Doherty < 400 ms): cache de leitura mais longo,
 * Início lendo os itens de receita com o MESMO SELECT de Produtos (mesma
 * chave de cache) e a mensagem do "Ver meu preço" por tempo decorrido.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const C = await import('../src/database/cacheLeitura.js');
const L = await import('../src/database/leiturasReceita.js');
const { chaveDaConsulta } = await import('../src/database/chaveConsulta.js');
const { mensagemCalculando, PRAZO_QUASE_LA_MS } = await import('../src/screens/onboarding/entradaHelpers.js');

const fonte = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ── Cache ────────────────────────────────────────────────────────────────

test('CACHE_TTL de leitura é 2 min', () => {
  assert.equal(C.CACHE_TTL, 120000);
});

test('entrada do cache vale até o TTL e expira depois', () => {
  const t0 = 1_000_000;
  assert.equal(C.entradaValida({ data: [1], time: t0 }, t0 + 119_999), true);
  assert.equal(C.entradaValida({ data: [1], time: t0 }, t0 + 120_000), false);
  assert.equal(C.entradaValida(null, t0), false);
  assert.equal(C.entradaValida(undefined, t0), false);
});

test('gravação invalida só as leituras que citam a tabela', () => {
  const k1 = chaveDaConsulta('u1', 'SELECT * FROM produtos ORDER BY nome', []);
  const k2 = chaveDaConsulta('u1', 'SELECT * FROM despesas_fixas', []);
  const k3 = chaveDaConsulta('u1', 'SELECT pi.produto_id FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id', []);
  assert.equal(C.deveInvalidar(k1, 'produtos'), true);
  assert.equal(C.deveInvalidar(k1, 'PRODUTOS'), true);
  assert.equal(C.deveInvalidar(k2, 'produtos'), false);
  // Tabela da junção também invalida a leitura com JOIN.
  assert.equal(C.deveInvalidar(k3, 'materias_primas'), true);
  // Sem tabela: limpa tudo.
  assert.equal(C.deveInvalidar(k2, null), true);
});

test('gravação invalida também as tabelas que o banco muda em cascata (revisão #4)', () => {
  const k = (sql) => chaveDaConsulta('u1', sql, []);
  // embalagens → produtos (ON DELETE SET NULL embalagem_delivery_id) e ligações
  assert.equal(C.deveInvalidar(k('SELECT * FROM produtos'), 'embalagens'), true);
  assert.equal(C.deveInvalidar(k('SELECT * FROM preparo_embalagens'), 'embalagens'), true);
  assert.equal(C.deveInvalidar(k('SELECT * FROM embalagem_categoria_padrao'), 'embalagens'), true);
  // produtos → itens da receita, preço por plataforma e vendas
  for (const t of ['produto_preco_delivery', 'produto_ingredientes', 'produto_embalagens', 'produto_preparos', 'vendas']) {
    assert.equal(C.deveInvalidar(k(`SELECT * FROM ${t}`), 'produtos'), true, t);
  }
  // materias_primas → ingredientes de produto e de preparo
  assert.equal(C.deveInvalidar(k('SELECT * FROM produto_ingredientes'), 'materias_primas'), true);
  assert.equal(C.deveInvalidar(k('SELECT * FROM preparo_ingredientes'), 'materias_primas'), true);
  // preparos → ligações
  for (const t of ['produto_preparos', 'preparo_ingredientes', 'preparo_embalagens', 'preparo_subpreparos']) {
    assert.equal(C.deveInvalidar(k(`SELECT * FROM ${t}`), 'preparos'), true, t);
  }
  // categorias → a tabela da entidade (ON DELETE SET NULL categoria_id)
  assert.equal(C.deveInvalidar(k('SELECT * FROM materias_primas'), 'categorias_insumos'), true);
  assert.equal(C.deveInvalidar(k('SELECT * FROM embalagens'), 'categorias_embalagens'), true);
  assert.equal(C.deveInvalidar(k('SELECT * FROM preparos'), 'categorias_preparos'), true);
  assert.equal(C.deveInvalidar(k('SELECT * FROM produtos'), 'categorias_produtos'), true);
  // Sem cascata: continua seletivo.
  assert.equal(C.deveInvalidar(k('SELECT * FROM despesas_fixas'), 'embalagens'), false);
  assert.equal(C.deveInvalidar(k('SELECT * FROM produtos'), 'despesas_fixas'), false);
  assert.equal(C.deveInvalidar(k('SELECT * FROM materias_primas'), 'produtos'), false);
  assert.deepEqual(C.tabelasAfetadas('despesas_fixas'), ['despesas_fixas']);
});

test('supabaseDb usa o TTL e a regra de invalidação do módulo puro (e mantém o alerta de lentidão)', () => {
  const src = fonte('src/database/supabaseDb.js');
  assert.match(src, /from '\.\/cacheLeitura'/);
  assert.doesNotMatch(src, /const CACHE_TTL\s*=\s*2000/);
  assert.match(src, /entradaValida\(/);
  assert.match(src, /deveInvalidar\(/);
  assert.match(src, /medirConsulta/);
});

// ── Início reaproveita as leituras de Produtos ───────────────────────────

test('itens de receita do Início: mesmo SQL de Produtos (mesma chave de cache)', () => {
  const produtos = fonte('src/screens/ProdutosListScreen.js');
  for (const sql of Object.values(L.SQL_RECEITA)) {
    assert.ok(produtos.includes(`'${sql}'`), `Produtos não lê "${sql}"`);
    assert.equal(chaveDaConsulta('u1', sql, []), chaveDaConsulta('u1', sql, []));
  }
});

test('HomeScreen lê pelo SQL_RECEITA e não pelos JOINs antigos', () => {
  const home = fonte('src/screens/HomeScreen.js');
  assert.match(home, /SQL_RECEITA\./);
  assert.doesNotMatch(home, /FROM produto_ingredientes pi JOIN/);
  assert.doesNotMatch(home, /FROM produto_embalagens pe JOIN/);
  assert.doesNotMatch(home, /FROM produto_preparos pp JOIN/);
});

test('juntarItensReceita: mesmos campos do JOIN antigo, INNER (órfão fica de fora)', () => {
  const r = L.juntarItensReceita({
    ingredientes: [
      { id: 1, produto_id: 7, materia_prima_id: 10, quantidade_utilizada: 200 },
      { id: 2, produto_id: 7, materia_prima_id: 99, quantidade_utilizada: 5 }, // insumo apagado
    ],
    materias: [{ id: 10, preco_por_kg: 12.5, unidade_medida: 'g', nome: 'Açúcar' }],
    embalagensItens: [{ id: 3, produto_id: 7, embalagem_id: 20, quantidade_utilizada: 1 }],
    embalagens: [{ id: 20, preco_unitario: 0.4 }],
    preparosItens: [{ id: 4, produto_id: 7, preparo_id: 30, quantidade_utilizada: 50 }],
    preparos: [{ id: 30, custo_por_kg: 18, unidade_medida: 'kg' }],
  });
  assert.equal(r.ingredientes.length, 1);
  assert.deepEqual(
    { produto_id: r.ingredientes[0].produto_id, quantidade_utilizada: r.ingredientes[0].quantidade_utilizada, preco_por_kg: r.ingredientes[0].preco_por_kg, unidade_medida: r.ingredientes[0].unidade_medida },
    { produto_id: 7, quantidade_utilizada: 200, preco_por_kg: 12.5, unidade_medida: 'g' },
  );
  assert.equal(r.embalagens[0].preco_unitario, 0.4);
  assert.equal(r.preparos[0].custo_por_kg, 18);
  assert.equal(r.preparos[0].unidade_medida, 'kg');
});

test('juntarItensReceita: unidade vem do insumo, não do item (igual ao JOIN mp.unidade_medida)', () => {
  const r = L.juntarItensReceita({
    ingredientes: [{ id: 1, produto_id: 7, materia_prima_id: 10, quantidade_utilizada: 2, unidade_medida: 'xícara' }],
    materias: [{ id: 10, preco_por_kg: 1, unidade_medida: 'kg' }],
  });
  assert.equal(r.ingredientes[0].unidade_medida, 'kg');
});

test('juntarItensReceita: entradas ausentes viram listas vazias', () => {
  assert.deepEqual(L.juntarItensReceita({}), { ingredientes: [], embalagens: [], preparos: [] });
});

// ── "Ver meu preço" ──────────────────────────────────────────────────────

test('mensagem do cálculo: "Calculando seu preço…" e, depois de 4 s, "Quase lá…"', () => {
  assert.equal(PRAZO_QUASE_LA_MS, 4000);
  assert.equal(mensagemCalculando(0).titulo, 'Calculando seu preço…');
  assert.equal(mensagemCalculando(3999).titulo, 'Calculando seu preço…');
  assert.equal(mensagemCalculando(4000).titulo, 'Quase lá…');
  assert.equal(mensagemCalculando(20000).titulo, 'Quase lá…');
  assert.equal(mensagemCalculando(0).detalhe, null);
  assert.ok(mensagemCalculando(5000).detalhe);
  // Entrada estranha não quebra.
  assert.equal(mensagemCalculando(NaN).titulo, 'Calculando seu preço…');
  assert.equal(mensagemCalculando(-5).titulo, 'Calculando seu preço…');
});

test('Entrada mostra o esqueleto do preço e a mensagem por tempo no "Calculando"', () => {
  const src = fonte('src/screens/onboarding/EntradaScreen.js');
  assert.match(src, /mensagemCalculando\(/);
  assert.doesNotMatch(src, /Montando seu preço…<\/Text>/);
});
