import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juntarPorId } from '../src/utils/juntarLinhas.js';

test('junta como INNER JOIN (sem par fica de fora)', () => {
  const pi = [{ produto_id: 1, materia_prima_id: 10, quantidade_utilizada: 2 }, { produto_id: 1, materia_prima_id: 99, quantidade_utilizada: 1 }, { produto_id: 2, materia_prima_id: '10', quantidade_utilizada: 3 }];
  const mp = [{ id: 10, preco_por_kg: 5, unidade_medida: 'kg', nome: 'x' }];
  assert.deepEqual(juntarPorId(pi, 'materia_prima_id', mp, { preco_por_kg: 'preco_por_kg', unidade_medida: 'unidade_medida' }), [
    { produto_id: 1, materia_prima_id: 10, quantidade_utilizada: 2, preco_por_kg: 5, unidade_medida: 'kg' },
    { produto_id: 2, materia_prima_id: '10', quantidade_utilizada: 3, preco_por_kg: 5, unidade_medida: 'kg' },
  ]);
  assert.deepEqual(juntarPorId(null, 'x', null, {}), []);
});
