/**
 * Testes — cardápio vira produto na hora (16/12/2026):
 *   - regras puras em src/utils/cardapio.js (nome, categoria, sem receita, preço a manter);
 *   - src/services/produtosCardapioService.js (salvar sem duplicar, categorias, sem receita);
 *   - salvarPrecoMontado completando o MESMO produto e guardando o preço de hoje.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  nomeDoProdutoDoCardapio, categoriaDoCardapio, produtosSemReceita, idsComReceita, itemDoProduto, precoParaManter,
} from '../src/utils/cardapio.js';
import { salvarProdutosDoCardapio, lerProdutosSemReceita } from '../src/services/produtosCardapioService.js';
import { salvarPrecoMontado } from '../src/services/montarReceitaService.js';
import { custoReceita } from '../src/utils/montarReceita.js';

// ── Regras puras ──────────────────────────────────────────────────────────

test('nomeDoProdutoDoCardapio: tamanho entre parênteses, sem repetir', () => {
  assert.equal(nomeDoProdutoDoCardapio({ nome: 'Brigadeiro tradicional', tamanho: 'cento' }), 'Brigadeiro tradicional (cento)');
  assert.equal(nomeDoProdutoDoCardapio({ nome: 'Bolo de chocolate 1 kg', tamanho: '1 kg' }), 'Bolo de chocolate 1 kg');
  assert.equal(nomeDoProdutoDoCardapio({ nome: 'Cupcake de baunilha', tamanho: null }), 'Cupcake de baunilha');
  assert.equal(nomeDoProdutoDoCardapio({ pedido: 'Pudim de leite inteiro' }), 'Pudim de leite inteiro');
  assert.equal(nomeDoProdutoDoCardapio({}), '');
});

test('categoriaDoCardapio: maiúsculas viram nome normal; vazio = null', () => {
  assert.equal(categoriaDoCardapio('DOCINHOS'), 'Docinhos');
  assert.equal(categoriaDoCardapio('bolos:'), 'Bolos');
  assert.equal(categoriaDoCardapio('  '), null);
  assert.equal(categoriaDoCardapio(null), null);
});

test('produtosSemReceita: sem ingrediente, receita base nem embalagem; mais antigos primeiro', () => {
  const prods = [{ id: 9, nome: 'C' }, { id: 3, nome: 'A' }, { id: 5, nome: 'B' }, { id: 7, nome: 'D' }];
  const ings = [{ produto_id: 5 }];
  const preps = [{ produto_id: '7' }];
  const embs = [];
  assert.deepEqual([...idsComReceita(ings, preps, embs)].sort(), ['5', '7']);
  assert.deepEqual(produtosSemReceita(prods, ings, preps, embs).map((p) => p.id), [3, 9]);
  assert.deepEqual(produtosSemReceita([], null, undefined, []), []);
});

test('itemDoProduto: pedido sem parênteses, preço do produto, produtoId', () => {
  const it = itemDoProduto({ id: 42, nome: 'Brigadeiro tradicional (cento)', preco_venda: 150 });
  assert.equal(it.produtoId, 42);
  assert.equal(it.pedido, 'Brigadeiro tradicional cento');
  assert.equal(it.nome, 'Brigadeiro tradicional (cento)');
  assert.equal(it.preco, 150);
  assert.equal(it.id, 'produto-42');
  assert.equal(itemDoProduto({ id: 1, nome: 'X', preco_venda: 0 }).preco, null);
});

test('precoParaManter: unidade mantém o preço; cento vira por unidade e o nome diz "(unidade)"', () => {
  const un = precoParaManter({ precoAtual: 3.5, nome: 'Brigadeiro gourmet', tamanho: 'unidade', pedido: 'Brigadeiro gourmet unidade' }, 'Brigadeiro gourmet (unidade)');
  assert.equal(un.precoManter, 3.5);
  assert.equal(un.nome, 'Brigadeiro gourmet (unidade)');
  const cento = precoParaManter({ precoAtual: 150, nome: 'Brigadeiro tradicional (cento)', pedido: 'Brigadeiro tradicional cento' }, 'Brigadeiro tradicional (cento)');
  assert.equal(cento.precoManter, 1.5);
  assert.equal(cento.nome, 'Brigadeiro tradicional (unidade)');
  const semParen = precoParaManter({ precoAtual: 36, nome: 'Beijinho caixa 12 un', pedido: 'Beijinho caixa 12 un' }, 'Beijinho caixa 12 un');
  assert.equal(semParen.precoManter, 3);
  assert.equal(semParen.nome, 'Beijinho caixa 12 un (unidade)');
  assert.equal(precoParaManter({ precoAtual: null, nome: 'X' }, 'X').precoManter, null);
});

// ── Serviço ───────────────────────────────────────────────────────────────

function dbFalso({ produtos = [], categorias = [], ings = [], preps = [], embs = [], falharLeitura = false } = {}) {
  const chamadas = [];
  let id = 500;
  const tabela = { produtos: [...produtos], categorias_produtos: [...categorias] };
  return {
    chamadas,
    tabela,
    async getAllAsync(sql) {
      if (falharLeitura) return { error: 'falha simulada' };
      if (sql.includes('FROM produtos')) return tabela.produtos;
      if (sql.includes('FROM categorias_produtos')) return tabela.categorias_produtos;
      if (sql.includes('FROM produto_ingredientes')) return ings;
      if (sql.includes('FROM produto_preparos')) return preps;
      if (sql.includes('FROM produto_embalagens')) return embs;
      return [];
    },
    async runAsync(sql, params) {
      chamadas.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
      id += 1;
      if (sql.includes('INSERT INTO produtos')) tabela.produtos.push({ id, nome: params[0], preco_venda: params[6], categoria_id: params[1] });
      if (sql.includes('INSERT INTO categorias_produtos')) tabela.categorias_produtos.push({ id, nome: params[0] });
      return { lastInsertRowId: id };
    },
  };
}

const ITENS = [
  { id: 'a', nome: 'Brigadeiro tradicional', tamanho: 'cento', preco: 150, categoria: 'DOCINHOS' },
  { id: 'b', nome: 'Beijinho', tamanho: 'cento', preco: 140, categoria: 'Docinhos' },
  { id: 'c', nome: 'Bolo de chocolate 1 kg', tamanho: '1 kg', preco: 85, categoria: 'BOLOS' },
  { id: 'd', nome: 'Cupcake de baunilha', tamanho: null, preco: null, categoria: null },
];

test('salvarProdutosDoCardapio: todos viram produto com preço de hoje e categoria; categoria criada uma vez', async () => {
  const db = dbFalso({ categorias: [{ id: 7, nome: 'Bolos' }] });
  const r = await salvarProdutosDoCardapio(db, ITENS);
  assert.equal(r.length, 4);
  const prods = db.chamadas.filter((c) => c.sql.startsWith('INSERT INTO produtos'));
  assert.deepEqual(prods.map((p) => p.params[0]), ['Brigadeiro tradicional (cento)', 'Beijinho (cento)', 'Bolo de chocolate 1 kg', 'Cupcake de baunilha']);
  assert.deepEqual(prods.map((p) => p.params[6]), [150, 140, 85, 0], 'preço de hoje; sem preço = 0');
  const cats = db.chamadas.filter((c) => c.sql.startsWith('INSERT INTO categorias_produtos'));
  assert.deepEqual(cats.map((c) => c.params[0]), ['Docinhos'], 'Docinhos criada 1x; Bolos já existia');
  assert.equal(prods[2].params[1], 7, 'Bolos usa a categoria que já existia');
  assert.equal(prods[0].params[1], prods[1].params[1], 'os dois docinhos na mesma categoria nova');
  assert.equal(prods[3].params[1], null);
  assert.ok(r.every((x) => x.existia === false && x.produtoId > 0));
});

test('salvarProdutosDoCardapio: nome que já existe não duplica', async () => {
  const db = dbFalso({ produtos: [{ id: 3, nome: 'Beijinho (Cento)' }] });
  const r = await salvarProdutosDoCardapio(db, ITENS.slice(0, 2));
  const prods = db.chamadas.filter((c) => c.sql.startsWith('INSERT INTO produtos'));
  assert.equal(prods.length, 1);
  assert.equal(r[1].produtoId, 3);
  assert.equal(r[1].existia, true);
});

test('salvarProdutosDoCardapio: leitura com erro não grava nada (evita duplicar)', async () => {
  const db = dbFalso({ falharLeitura: true });
  await assert.rejects(() => salvarProdutosDoCardapio(db, ITENS));
  assert.equal(db.chamadas.length, 0);
});

test('lerProdutosSemReceita: só os sem nenhum item', async () => {
  const db = dbFalso({ produtos: [{ id: 1, nome: 'A' }, { id: 2, nome: 'B' }], ings: [{ produto_id: 1 }] });
  const r = await lerProdutosSemReceita(db);
  assert.deepEqual(r.map((p) => p.id), [2]);
});

// ── salvarPrecoMontado completando o produto do cardápio ─────────────────

const itens = [
  { nome: 'Leite condensado', q: 395, un: 'g', preco: 18.96, contaId: null, emb: false },
  { nome: 'Chocolate em pó', q: 30, un: 'g', preco: 40, contaId: null, emb: false },
  { nome: 'Forminha', q: 1, un: 'un', preco: 0.12, contaId: null, emb: true },
];
const base = { nome: 'Brigadeiro gourmet (unidade)', itens, rende: 22, gastoMes: '2.000', vendaMes: '8.000' };

function dbProduto({ ings = [], existe = true } = {}) {
  const chamadas = [];
  let id = 900;
  return {
    chamadas,
    async getAllAsync(sql) {
      if (sql.includes('FROM produtos WHERE id')) return existe ? [{ id: 55, nome: 'Brigadeiro gourmet (unidade)', rendimento_total: 1, unidade_rendimento: 'por_unidade', rendimento_unidades: 1, preco_venda: 3.5 }] : [];
      if (sql.includes('FROM produto_ingredientes')) return ings;
      return [];
    },
    async runAsync(sql, params) {
      chamadas.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
      id += 1;
      return { lastInsertRowId: id };
    },
  };
}

test('salvarPrecoMontado com produtoId: atualiza o produto (não cria outro) e grava o preço de hoje', async () => {
  const c = custoReceita(itens, 22);
  const db = dbProduto();
  const r = await salvarPrecoMontado(db, { ...base, custoReceita: c.custoReceita, produtoId: 55, precoVenda: 3.5 });
  assert.equal(r.produtoId, 55);
  assert.equal(r.precoGravado, 3.5);
  assert.ok(r.preco > 0 && r.preco !== 3.5);
  assert.equal(db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO produtos')).length, 0, 'não cria produto novo');
  const up = db.chamadas.find((x) => x.sql.startsWith('UPDATE produtos SET nome'));
  assert.deepEqual(up.params, ['Brigadeiro gourmet (unidade)', 1, 'por_unidade', 22, 3.5, 55]);
  const ligs = db.chamadas.filter((x) => x.sql.startsWith('INSERT INTO produto_ingredientes') || x.sql.startsWith('INSERT INTO produto_embalagens'));
  assert.equal(ligs.length, 3);
  assert.ok(ligs.every((l) => l.params[0] === 55), 'ligações no MESMO produto');
});

test('salvarPrecoMontado com produtoId: produto que já tem receita não mistura; produto apagado avisa', async () => {
  const c = custoReceita(itens, 22);
  await assert.rejects(
    () => salvarPrecoMontado(dbProduto({ ings: [{ id: 1 }] }), { ...base, custoReceita: c.custoReceita, produtoId: 55 }),
    /já tem receita/,
  );
  await assert.rejects(
    () => salvarPrecoMontado(dbProduto({ existe: false }), { ...base, custoReceita: c.custoReceita, produtoId: 55 }),
    /não existe mais/,
  );
});

test('salvarPrecoMontado com produtoId: falha nas ligações volta o produto como estava', async () => {
  const c = custoReceita(itens, 22);
  const db = dbProduto();
  const run = db.runAsync.bind(db);
  db.runAsync = async (sql, params) => {
    if (sql.startsWith('INSERT INTO produto_embalagens')) throw new Error('falha simulada');
    return run(sql, params);
  };
  await assert.rejects(() => salvarPrecoMontado(db, { ...base, custoReceita: c.custoReceita, produtoId: 55, precoVenda: 3.5 }));
  const volta = db.chamadas.filter((x) => x.sql.startsWith('UPDATE produtos SET nome')).pop();
  assert.deepEqual(volta.params, ['Brigadeiro gourmet (unidade)', 1, 'por_unidade', 1, 3.5, 55], 'restaura nome, rendimento e preço');
  assert.ok(db.chamadas.some((x) => x.sql.startsWith('DELETE FROM produto_ingredientes WHERE produto_id')));
  assert.ok(!db.chamadas.some((x) => x.sql.startsWith('DELETE FROM produtos')), 'nunca apaga o produto do cardápio');
});

test('salvarPrecoMontado sem produtoId e sem precoVenda: comportamento de antes (cria e grava o calculado)', async () => {
  const c = custoReceita(itens, 22);
  const db = dbProduto();
  const r = await salvarPrecoMontado(db, { ...base, custoReceita: c.custoReceita });
  const ins = db.chamadas.find((x) => x.sql.startsWith('INSERT INTO produtos'));
  assert.equal(ins.params[6], r.preco);
  assert.equal(r.precoGravado, r.preco);
});
