import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { quantidadeDigitada } from '../src/utils/selecionarAoFocar.js';

test('digitar sobre o 0 troca o 0 (tour v7: "05" → "5")', () => {
  assert.equal(quantidadeDigitada('05'), '5');
  assert.equal(quantidadeDigitada('50'), '50');
  assert.equal(quantidadeDigitada('007'), '7');
  assert.equal(quantidadeDigitada('00'), '0');
  assert.equal(quantidadeDigitada('0'), '0');
});

test('só dígitos; vazio continua vazio', () => {
  assert.equal(quantidadeDigitada(''), '');
  assert.equal(quantidadeDigitada(null), '');
  assert.equal(quantidadeDigitada('1,5'), '15');
  assert.equal(quantidadeDigitada('a0b3'), '3');
});
