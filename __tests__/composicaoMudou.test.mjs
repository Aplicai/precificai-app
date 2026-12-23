import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composicaoMudou, itensDoSnapshot } from '../src/utils/composicaoMudou.js';

const base = [
  { tipo: 'materia_prima', id: 1, quantidade: '0,5' },
  { tipo: 'embalagem', id: 3, quantidade: 1 },
];

test('mesma composição (ordem e formato diferentes) não muda', () => {
  assert.equal(composicaoMudou(base, [{ tipo: 'embalagem', id: 3, quantidade: '1' }, { tipo: 'materia_prima', id: 1, quantidade: 0.5 }]), false);
  assert.equal(composicaoMudou([], []), false);
});

test('quantidade, item ou tamanho diferente muda', () => {
  assert.equal(composicaoMudou(base, [{ tipo: 'materia_prima', id: 1, quantidade: '0,6' }, base[1]]), true);
  assert.equal(composicaoMudou(base, [base[0]]), true);
  assert.equal(composicaoMudou(base, [{ tipo: 'preparo', id: 1, quantidade: '0,5' }, base[1]]), true);
  assert.equal(composicaoMudou([{ tipo: 'materia_prima', id: 1, quantidade: '1.000,5' }], [{ tipo: 'materia_prima', id: 1, quantidade: 1000.5 }]), false);
});

test('na dúvida, grava', () => {
  assert.equal(composicaoMudou(null, base), true);
  assert.equal(composicaoMudou(base, undefined), true);
  assert.equal(composicaoMudou([{ tipo: 'x', id: 1, quantidade: 'abc' }], [{ tipo: 'x', id: 1, quantidade: 'abc' }]), true);
});

test('itens do snapshot', () => {
  assert.deepEqual(itensDoSnapshot(JSON.stringify({ nome: 'a', itens: base })), base);
  assert.equal(itensDoSnapshot('{oops'), null);
  assert.equal(itensDoSnapshot(null), null);
});
