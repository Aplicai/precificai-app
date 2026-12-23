/**
 * Tour v6 (print 001): o Painel dizia "1 produto com lucro baixo" para o
 * Brigadeiro que dá prejuízo (−54%). Lucro negativo é "prejuízo".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { textoStatusMargemBaixa } = await import('../src/utils/margemMeta.js');

test('só prejuízo: fala prejuízo', () => {
  assert.equal(textoStatusMargemBaixa([{ margem: -0.54 }]), '1 produto com prejuízo');
  assert.equal(textoStatusMargemBaixa([{ margem: -0.1 }, { margem: -0.2 }]), '2 produtos com prejuízo');
});

test('só lucro baixo: mantém lucro baixo', () => {
  assert.equal(textoStatusMargemBaixa([{ margem: 0.05 }]), '1 produto com lucro baixo');
  assert.equal(textoStatusMargemBaixa([{ margem: 0.05 }, { margem: 0.1 }]), '2 produtos com lucro baixo');
});

test('misto: prejuízo primeiro', () => {
  assert.equal(
    textoStatusMargemBaixa([{ margem: -0.54 }, { margem: 0.05 }, { margem: 0.1 }]),
    '1 produto com prejuízo e 2 com lucro baixo',
  );
});

test('mesma régua da lista da Home: prejuízo é margem < 0', () => {
  assert.equal(textoStatusMargemBaixa([{ margem: 0 }]), '1 produto com lucro baixo');
  assert.equal(textoStatusMargemBaixa([]), '');
});
