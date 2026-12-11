import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { planoSalvarVenda } from '../src/utils/planoSalvarVenda.js';

test('sem linha e com quantidade: insere', () => {
  assert.deepEqual(planoSalvarVenda([], 5), { tipo: 'insert' });
  assert.deepEqual(planoSalvarVenda(null, 2.5), { tipo: 'insert' });
});

test('com linha: atualiza a primeira e só depois apaga duplicadas', () => {
  assert.deepEqual(planoSalvarVenda([{ id: 7 }], 3), { tipo: 'update', id: 7, apagarIds: [] });
  assert.deepEqual(planoSalvarVenda([{ id: 7 }, { id: 9 }], 3), { tipo: 'update', id: 7, apagarIds: [9] });
});

test('quantidade zero: apaga se existir, senão nada', () => {
  assert.deepEqual(planoSalvarVenda([{ id: 1 }], 0), { tipo: 'delete' });
  assert.deepEqual(planoSalvarVenda([], 0), { tipo: 'nada' });
  assert.deepEqual(planoSalvarVenda([{ id: 1 }], NaN), { tipo: 'delete' });
});

test('linhas sem id são ignoradas', () => {
  assert.deepEqual(planoSalvarVenda([{ id: null }, {}], 4), { tipo: 'insert' });
});
