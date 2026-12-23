/**
 * Tour v5 (198): "3 produtos com preço certo!" aparecia mostrando o Brigadeiro
 * com prejuízo de R$ 0,32. Produto com prejuízo não conta como "preço certo"
 * e não abre a comemoração.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { escolherComemoracao, produtoComPrecoCerto } from '../src/utils/comemoracaoProduto.js';

test('produtoComPrecoCerto: prejuízo não; lucro sim; lucro desconhecido conta', () => {
  assert.equal(produtoComPrecoCerto({ preco: 0.5, lucro: -0.32 }), false);
  assert.equal(produtoComPrecoCerto({ preco: 0.5, lucro: 0 }), false);
  assert.equal(produtoComPrecoCerto({ preco: 2.65, lucro: 0.4 }), true);
  assert.equal(produtoComPrecoCerto({ preco: 2.65, lucro: null }), true);
  assert.equal(produtoComPrecoCerto({ preco: 0, lucro: 1 }), false);
  assert.equal(produtoComPrecoCerto(null), false);
});

test('o último produto com prejuízo: sem comemoração', () => {
  const r = escolherComemoracao([
    { id: 1, nome: 'Bolo', preco: 40, lucro: 6 },
    { id: 2, nome: 'Pudim', preco: 10, lucro: 2 },
    { id: 3, nome: 'Brigadeiro', preco: 0.5, lucro: -0.32 },
  ]);
  assert.equal(r, null);
});

test('número conta só os produtos com preço certo', () => {
  const r = escolherComemoracao([
    { id: 1, nome: 'Brigadeiro', preco: 0.5, lucro: -0.32 },
    { id: 2, nome: 'Bolo', preco: 40, lucro: 6 },
    { id: 3, nome: 'Pudim', preco: 10, lucro: 2 },
  ]);
  assert.equal(r.numero, 2);
  assert.equal(r.produto.nome, 'Pudim');
});

test('3 produtos com lucro: comemora o 3º com o último salvo', () => {
  const r = escolherComemoracao([
    { id: 5, nome: 'Bolo', preco: 40, lucro: 6 },
    { id: 9, nome: 'Torta', preco: 30, lucro: 4 },
    { id: 7, nome: 'Pudim', preco: 10, lucro: 2 },
  ]);
  assert.equal(r.numero, 3);
  assert.equal(r.produto.nome, 'Torta');
});

test('só 1 produto com preço certo: nada (o 1º é do fim da Entrada)', () => {
  assert.equal(escolherComemoracao([{ id: 1, nome: 'A', preco: 1, lucro: -1 }, { id: 2, nome: 'B', preco: 2, lucro: 1 }]), null);
  assert.equal(escolherComemoracao([]), null);
});

test('mais de 3 com preço: nada (a meta é 2º e 3º)', () => {
  const l = [1, 2, 3, 4].map((id) => ({ id, nome: `P${id}`, preco: 5, lucro: 1 }));
  assert.equal(escolherComemoracao(l), null);
});

// Tour v6 (137): "2 produtos com preço certo!" com o Pudim vendido ABAIXO do
// preço sugerido. Só é certo quem cobra pelo menos o preço sugerido.
test('preço abaixo do sugerido não é preço certo (mesmo com lucro)', () => {
  assert.equal(produtoComPrecoCerto({ preco: 10, lucro: 1.2, sugerido: 12 }), false);
  assert.equal(produtoComPrecoCerto({ preco: 12, lucro: 2, sugerido: 12 }), true);
  assert.equal(produtoComPrecoCerto({ preco: 11.996, lucro: 2, sugerido: 12 }), true); // arredonda para R$ 12,00
  assert.equal(produtoComPrecoCerto({ preco: 15, lucro: 3, sugerido: 12 }), true);
  // Sem sugerido conhecido: vale só o lucro.
  assert.equal(produtoComPrecoCerto({ preco: 10, lucro: 1, sugerido: null }), true);
});

test('escolherComemoracao não conta o Pudim abaixo do sugerido', () => {
  const pudim = { id: 1, nome: 'Pudim', preco: 10, lucro: 1, sugerido: 14 };
  const bolo = { id: 2, nome: 'Bolo de pote', preco: 14.29, lucro: 2.15, sugerido: 14.29 };
  assert.equal(escolherComemoracao([pudim, bolo]), null);
  const torta = { id: 3, nome: 'Torta', preco: 20, lucro: 4, sugerido: 20 };
  assert.equal(escolherComemoracao([pudim, bolo, torta]).numero, 2);
});
