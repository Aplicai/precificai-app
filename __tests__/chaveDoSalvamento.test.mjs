import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chaveDoSalvamento } from '../src/screens/onboarding/entradaHelpers.js';

test('mesmas respostas em outra ordem e _ui diferente: mesma chave (028)', () => {
  const a = { produto: 'Bolo', lucro: 0.15, contas: { luz: 120, gas: 40 }, _ui: { somas: { lucro: 6.96 } } };
  const b = { contas: { gas: 40, luz: 120 }, lucro: 0.15, produto: 'Bolo', _ui: { itemCardapio: { refazer: true } } };
  assert.equal(chaveDoSalvamento(a), chaveDoSalvamento(b));
});

test('lucro mudou: chave diferente', () => {
  assert.notEqual(chaveDoSalvamento({ lucro: 0.15 }), chaveDoSalvamento({ lucro: 0.2 }));
});

test('sem estado: null', () => {
  assert.equal(chaveDoSalvamento(null), null);
});
