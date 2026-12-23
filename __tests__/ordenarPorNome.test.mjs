import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordenarPorNome } from '../src/utils/ordenarPorNome.js';

test('combo novo no topo vai para o lugar alfabético (mesma ordem do recarregamento)', () => {
  const otimista = [{ id: 9, nome: 'Kit festa' }, { id: 1, nome: 'Combo café' }, { id: 2, nome: 'Marmita + suco' }];
  assert.deepEqual(ordenarPorNome(otimista).map(c => c.id), [1, 9, 2]);
});

test('ignora acento e caixa; números em ordem natural', () => {
  const l = [{ id: 1, nome: 'Ágata' }, { id: 2, nome: 'agenda' }, { id: 3, nome: 'Kit 10' }, { id: 4, nome: 'Kit 2' }];
  assert.deepEqual(ordenarPorNome(l).map(c => c.id), [1, 2, 4, 3]);
});

test('empate de nome mantém a ordem por id e não mexe no array original', () => {
  const l = [{ id: 5, nome: 'Combo' }, { id: 3, nome: 'combo' }];
  assert.deepEqual(ordenarPorNome(l).map(c => c.id), [3, 5]);
  assert.equal(l[0].id, 5);
  assert.deepEqual(ordenarPorNome(null), []);
});

import { ordenarSecoesCategoria } from '../src/utils/ordenarPorNome.js';
test('categorias como na tela Produtos: alfabética e "Sem categoria" no fim', () => {
  const e = [['Sem categoria', [1]], ['Doces', [2]], ['Bolos', [3]], ['Água e bebidas', [4]]];
  assert.deepEqual(ordenarSecoesCategoria(e).map(([n]) => n), ['Água e bebidas', 'Bolos', 'Doces', 'Sem categoria']);
  assert.deepEqual(ordenarSecoesCategoria(null), []);
});
