/**
 * Testes — src/services/jornada.js (jornada de missões, contrato v2).
 * O client do Supabase é um stub em memória (globalThis.__supabaseStub, ver loader.mjs).
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const UID = 'u-1';
let tabela; // Map "user:missao" → row
let sessao;
let falhar;
let upserts;

function builder() {
  const filtros = {};
  const q = {
    _op: 'select',
    select() { return q; },
    eq(col, val) { filtros[col] = val; return q; },
    upsert(row) {
      if (falhar) return Promise.resolve({ error: new Error('rede') });
      upserts.push(row);
      // Como o PostgREST: conflito atualiza só as colunas enviadas.
      const k = `${row.user_id}:${row.missao}`;
      tabela.set(k, { concluida_em: null, ...(tabela.get(k) || {}), ...row });
      return Promise.resolve({ error: null });
    },
    maybeSingle() {
      if (falhar) return Promise.resolve({ data: null, error: new Error('rede') });
      const row = tabela.get(`${filtros.user_id}:${filtros.missao}`) || null;
      return Promise.resolve({ data: row, error: null });
    },
    then(res, rej) {
      if (falhar) return Promise.resolve({ data: null, error: new Error('rede') }).then(res, rej);
      const data = [...tabela.values()].filter((r) => r.user_id === filtros.user_id);
      return Promise.resolve({ data, error: null }).then(res, rej);
    },
  };
  return q;
}

globalThis.__supabaseStub = {
  auth: { getSession: async () => ({ data: { session: sessao } }) },
  from: () => builder(),
};

const {
  lerJornada, salvarEntradaParcial, concluirMissao, marcarCelebradas, missoesDerivadas, progressoJornada, MISSOES, textoTresPrecos,
} = await import('../src/services/jornada.js');

beforeEach(() => {
  tabela = new Map();
  sessao = { user: { id: UID } };
  falhar = false;
  upserts = [];
});

test('MISSOES: 5 chaves (delivery saiu em 16/12), em ordem', () => {
  assert.deepEqual(MISSOES, ['entrada', 'tres_precos', 'conferir_precos', 'negocio_whatsapp', 'lista_compras']);
});

test('salvarEntradaParcial grava fase/estado sem concluir; lerJornada devolve para continuar', async () => {
  const estado = { pedido: 'brigadeiro 25 g', salario: null, _ui: { passo: 2 } };
  assert.equal(await salvarEntradaParcial('salario', estado), true);
  const j = await lerJornada();
  assert.equal(j.concluidas.has('entrada'), false);
  assert.deepEqual(j.entrada, { fase: 'salario', estado, adiada_em: null });
  assert.equal(j.temLinhaEntrada, true);
  assert.equal(j.erro, false);
});

test('salvarEntradaParcial nunca manda concluida_em e mantém chaves de dados (adiada_em)', async () => {
  await salvarEntradaParcial('receita', { pedido: 'a' }, { adiada_em: '2026-12-10T12:00:00Z' });
  await salvarEntradaParcial('contas', { pedido: 'b' });
  assert.ok(upserts.length === 2 && upserts.every((u) => !('concluida_em' in u)));
  const j = await lerJornada();
  assert.equal(j.entrada.fase, 'contas');
  assert.equal(j.entrada.adiada_em, '2026-12-10T12:00:00Z');
  assert.equal(j.dados.entrada.adiada_em, '2026-12-10T12:00:00Z');
});

test('concluirMissao marca feita; entrada concluída não volta a parcial', async () => {
  await salvarEntradaParcial('lucro', { pedido: 'x' });
  assert.equal(await concluirMissao('entrada'), true);
  const data1 = tabela.get(`${UID}:entrada`).concluida_em;
  assert.ok(data1);
  await salvarEntradaParcial('receita', { pedido: 'y' });
  const j = await lerJornada();
  assert.equal(j.concluidas.has('entrada'), true);
  assert.equal(j.entrada, null);
  assert.equal(tabela.get(`${UID}:entrada`).concluida_em, data1);
});

test('concluirMissao: chave inválida não grava', async () => {
  assert.equal(await concluirMissao('qualquer'), false);
  assert.equal(tabela.size, 0);
});

test('marcarCelebradas grava a missão derivada como concluída e celebrada', async () => {
  await marcarCelebradas(['tres_precos']);
  const j = await lerJornada();
  assert.equal(j.concluidas.has('tres_precos'), true);
  assert.ok(j.dados.tres_precos.celebrada_em);
});

test('falhas nunca lançam: sem sessão ou erro de rede devolve vazio/false', async () => {
  sessao = null;
  const j = await lerJornada();
  assert.equal(j.concluidas.size, 0);
  assert.equal(j.entrada, null);
  assert.equal(j.erro, true);
  assert.equal(j.temLinhaEntrada, false);
  assert.equal(await concluirMissao('entrada'), false);
  sessao = { user: { id: UID } };
  falhar = true;
  const comErro = await lerJornada();
  assert.equal(comErro.concluidas.size, 0);
  assert.equal(comErro.erro, true);
  assert.equal(await salvarEntradaParcial('receita', {}), false);
  assert.equal(await concluirMissao('delivery'), false);
});

function fakeDb(t) {
  return {
    async getAllAsync(sql) {
      if (sql.includes('FROM produtos')) return t.produtos || [];
      if (sql.includes('produto_preco_delivery')) return t.precosDelivery || [];
      if (sql.includes('delivery_produtos')) return t.deliveryProdutos || [];
      if (sql.includes('FROM perfil')) return t.perfil || [];
      if (sql.includes('materias_primas')) return t.insumos || [];
      // Receita: por padrão todo produto tem (tour 7 C29: sem receita não conta).
      if (sql.includes('produto_ingredientes')) return t.receita || (t.produtos || []).map((p) => ({ produto_id: p.id }));
      return [];
    },
  };
}

test('missoesDerivadas: produtos com preço e perfil (delivery não é mais missão)', async () => {
  const um = await missoesDerivadas(fakeDb({ produtos: [{ id: 1, preco_venda: 2 }, { id: 2, preco_venda: 0 }] }));
  assert.deepEqual([...um], ['entrada']);

  const tudo = await missoesDerivadas(fakeDb({
    produtos: [{ id: 1, preco_venda: 2 }, { id: 2, preco_venda: 3 }, { id: 3, preco_venda: 4 }],
    precosDelivery: [{ preco_venda: 5.5 }],
    perfil: [{ nome_negocio: 'Doces da Ana', telefone: '(11) 99999-1234' }],
  }));
  assert.ok(tudo.has('entrada') && tudo.has('tres_precos') && tudo.has('negocio_whatsapp'));
  assert.equal(tudo.has('delivery'), false, 'delivery saiu da jornada');
  assert.equal(tudo.has('conferir_precos'), false);
  assert.equal(tudo.has('lista_compras'), false);

  const semTelefone = await missoesDerivadas(fakeDb({ perfil: [{ nome_negocio: 'Doces', telefone: '' }] }));
  assert.equal(semTelefone.has('negocio_whatsapp'), false);
});

test('missoesDerivadas: conferir_precos só pelo dado quando pedido, e sem preço estimado/zerado', async () => {
  const insumos = [{ valor_pago: 10, marca: '' }, { valor_pago: 5, marca: 'Nestlé' }];
  assert.equal((await missoesDerivadas(fakeDb({ insumos }))).has('conferir_precos'), false);
  assert.equal((await missoesDerivadas(fakeDb({ insumos }), { conferirPeloDado: true })).has('conferir_precos'), true);
  const comEstimado = [...insumos, { valor_pago: 8, marca: '__VALOR_ESTIMADO_KIT__' }];
  assert.equal((await missoesDerivadas(fakeDb({ insumos: comEstimado }), { conferirPeloDado: true })).has('conferir_precos'), false);
  const comZerado = [...insumos, { valor_pago: 0, marca: '' }];
  assert.equal((await missoesDerivadas(fakeDb({ insumos: comZerado }), { conferirPeloDado: true })).has('conferir_precos'), false);
});

test('missoesDerivadas: leitura com erro não marca nada', async () => {
  const db = { async getAllAsync() { throw new Error('rede'); } };
  assert.equal((await missoesDerivadas(db, { conferirPeloDado: true })).size, 0);
  assert.equal((await missoesDerivadas(null)).size, 0);
});

test('missoesDerivadas: produto com preço mas SEM receita (cardápio importado) não conta como preço feito', async () => {
  const produtos = Array.from({ length: 34 }, (_, i) => ({ id: i + 1, preco_venda: 20 }));
  const contagem = {};
  const nada = await missoesDerivadas(fakeDb({ produtos, receita: [] }), { contagem });
  assert.equal(nada.has('entrada'), false);
  assert.equal(nada.has('tres_precos'), false);
  assert.equal(contagem.precos, 0);
  const um = await missoesDerivadas(fakeDb({ produtos, receita: [{ produto_id: 7 }, { produto_id: 7 }] }));
  assert.deepEqual([...um], ['entrada']);
});

test('progressoJornada: X de 5 e a próxima; delivery feito antes não conta', () => {
  assert.deepEqual(progressoJornada(new Set()), { feitas: 0, total: 5, proxima: 'entrada' });
  assert.deepEqual(progressoJornada(new Set(['entrada', 'delivery'])), { feitas: 1, total: 5, proxima: 'tres_precos' });
  assert.deepEqual(progressoJornada(new Set(['entrada', 'tres_precos', 'conferir_precos'])), { feitas: 3, total: 5, proxima: 'negocio_whatsapp' });
  assert.equal(progressoJornada(new Set(MISSOES)).proxima, null);
});

// ── Fila do cardápio (missao='cardapio') ─────────────────────────────────
const { salvarFilaCardapio, lerFilaCardapio, marcarItemCardapioFeito, filaDoCardapio } = await import('../src/services/jornada.js');

test('fila do cardápio: salvar, ler, marcar feito; nunca conclui nem entra no progresso', async () => {
  const itens = [
    { id: 'brigadeiro-25-g', nome: 'Brigadeiro', tamanho: '25 g', preco: 2.5, categoria: 'Doces', pedido: 'Brigadeiro 25 g', duvidoso: false },
    { id: 'coxinha', nome: 'Coxinha', tamanho: null, preco: null, categoria: null, pedido: 'Coxinha' },
    { id: 'sem-pedido', nome: 'X' },
  ];
  assert.equal(await salvarFilaCardapio(itens), true);
  let f = await lerFilaCardapio();
  assert.equal(f.erro, false);
  assert.deepEqual(f.itens.map((i) => i.id), ['brigadeiro-25-g', 'coxinha']);
  assert.ok(!('duvidoso' in f.itens[0]));
  assert.equal(f.feitos.size, 0);
  assert.equal(await marcarItemCardapioFeito('coxinha'), true);
  assert.equal(await marcarItemCardapioFeito('coxinha'), true);
  f = await lerFilaCardapio();
  assert.deepEqual([...f.feitos], ['coxinha']);
  assert.ok(upserts.every((u) => !('concluida_em' in u)));
  const j = await lerJornada();
  assert.equal(j.concluidas.has('cardapio'), false);
  assert.deepEqual(filaDoCardapio(j.dados.cardapio).itens.length, 2);
  // Nova fila recomeça os feitos.
  await salvarFilaCardapio([itens[1]]);
  f = await lerFilaCardapio();
  assert.equal(f.feitos.size, 0);
  assert.equal(f.itens.length, 1);
});

test('fila do cardápio: sem sessão ou rede caída não lança', async () => {
  sessao = null;
  assert.equal(await salvarFilaCardapio([{ id: 'a', pedido: 'A' }]), false);
  assert.equal((await lerFilaCardapio()).erro, true);
  assert.equal(await marcarItemCardapioFeito('a'), false);
  sessao = { user: { id: UID } };
  falhar = true;
  assert.equal(await salvarFilaCardapio([{ id: 'a', pedido: 'A' }]), false);
  assert.equal((await lerFilaCardapio()).erro, true);
  assert.equal(await marcarItemCardapioFeito('a'), false);
  assert.deepEqual(filaDoCardapio(null), { itens: [], feitos: new Set() });
});

test('missoesDerivadas: opts.contagem recebe os produtos com preço (só com leitura OK)', async () => {
  const contagem = {};
  await missoesDerivadas(fakeDb({ produtos: [{ id: 1, preco_venda: 1.35 }, { id: 2, preco_venda: 0 }] }), { contagem });
  assert.equal(contagem.precos, 1);
  const comErro = {};
  const dbErro = { async getAllAsync() { throw new Error('rede'); } };
  await missoesDerivadas(dbErro, { contagem: comErro });
  assert.equal(comErro.precos, undefined, 'erro de leitura não vira "0 de 3"');
});

test('textoTresPrecos: título de ação com a contagem ao vivo (nunca "3 preços prontos" com 1 produto)', () => {
  assert.deepEqual(textoTresPrecos(1), { titulo: 'Faça 3 preços (1 de 3)', texto: 'Mais 2 produtos e você ganha uma tabela de preços para mandar no WhatsApp.' });
  assert.deepEqual(textoTresPrecos(2), { titulo: 'Faça 3 preços (2 de 3)', texto: 'Mais 1 produto e você ganha uma tabela de preços para mandar no WhatsApp.' });
  assert.equal(textoTresPrecos(0).titulo, 'Faça 3 preços (0 de 3)');
  assert.equal(textoTresPrecos(null).titulo, 'Faça 3 preços');
  assert.equal(textoTresPrecos(undefined).titulo, 'Faça 3 preços');
  assert.equal(textoTresPrecos(3).titulo, '3 preços prontos');
  for (const n of [null, 0, 1, 2, 3]) {
    const t = textoTresPrecos(n);
    assert.ok(!/[\u2014\u2013]/.test(t.titulo + t.texto), 'sem travessão');
  }
});
