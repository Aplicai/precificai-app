/**
 * Tour v5 (247): em Atualizar preços, o AUMENTO do custo de um ingrediente
 * aparecia em verde (cor de coisa boa). Custo que sobe é alerta; custo que cai
 * é bom. No preço de venda (Produtos/Combos) é o contrário.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { tomVariacaoPreco } from '../src/utils/atualizarPrecos.js';

test('ingrediente/embalagem: aumento é alerta, queda é boa', () => {
  assert.equal(tomVariacaoPreco('insumos', 0.49, 10.9), 'alerta');
  assert.equal(tomVariacaoPreco('embalagens', 0.2, 5), 'alerta');
  assert.equal(tomVariacaoPreco('insumos', -0.3, -6), 'bom');
});

test('produto/combo: preço de venda que sobe é bom, que cai é alerta', () => {
  assert.equal(tomVariacaoPreco('produtos', 1, 10), 'bom');
  assert.equal(tomVariacaoPreco('combos', -1, -10), 'alerta');
});

test('variação grande (>= 30%) é perigo em qualquer aba', () => {
  assert.equal(tomVariacaoPreco('insumos', 5, 50), 'perigo');
  assert.equal(tomVariacaoPreco('insumos', -5, -50), 'perigo');
  assert.equal(tomVariacaoPreco('produtos', 5, 40), 'perigo');
});
