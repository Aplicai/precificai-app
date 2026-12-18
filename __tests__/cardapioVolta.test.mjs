/**
 * Rodada 6: C09 (lista "Seus produtos do cardápio" depois de calcular um) e
 * C10 (a descrição do cardápio só monta a receita quando lista ingredientes).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { listaDoCardapioDepois, descricaoTemIngredientes } = await import('../src/utils/cardapio.js');

test('C10: descrição com ingredientes monta direto; frase de marketing pergunta', () => {
  assert.equal(descricaoTemIngredientes('Carne de sol desfiada com mandioca frita e queijo coalho'), true);
  assert.equal(descricaoTemIngredientes('Massa de chocolate com recheio de morango'), true);
  assert.equal(descricaoTemIngredientes('Prato-assinatura da casa e o prato de dividir que mais vende'), false);
  assert.equal(descricaoTemIngredientes('Delicioso, feito com amor'), false);
  assert.equal(descricaoTemIngredientes(''), false);
  assert.equal(descricaoTemIngredientes(null), false);
});

test('C09: o produto calculado ganha ✓ e preço; os sem receita continuam faltando', () => {
  const lista = listaDoCardapioDepois({
    anteriores: [{ produtoId: 1, nome: 'Tchó Tchó', preco: null }, { produtoId: 2, nome: 'Bolo', preco: 30 }],
    semReceita: [{ id: 2, nome: 'Bolo', preco_venda: 30 }],
    atual: { produtoId: 1, nome: 'Tchó Tchó', preco: 42.5 },
  });
  assert.deepEqual(lista.map((p) => [p.produtoId, p.semReceita, p.precoCalculado]), [[1, false, 42.5], [2, true, null]]);
});

test('C09: sem lista de antes, monta pelo banco e mantém o preço calculado antes', () => {
  const lista = listaDoCardapioDepois({
    anteriores: [{ produtoId: 5, nome: 'Coxinha', precoCalculado: 6 }],
    semReceita: [{ id: 7, nome: 'Pastel', preco_venda: '8,00' }],
    atual: { produtoId: 9, nome: 'Empada', preco: 7 },
  });
  assert.deepEqual(lista.map((p) => p.produtoId), [5, 9, 7]);
  assert.equal(lista[0].semReceita, false);
  assert.equal(lista[0].precoCalculado, 6);
  assert.equal(lista[2].semReceita, true);
  assert.equal(lista[2].preco, 8);
});
