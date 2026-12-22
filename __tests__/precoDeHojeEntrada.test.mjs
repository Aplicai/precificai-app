/**
 * Testes — preço gravado no produto ao sair do resultado da Entrada: o que a
 * pessoa cobra hoje (digitado) vale mais que o calculado (decisão do dono,
 * 22/12/2026); vazio ou inválido fica o calculado.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { precoParaGravarNaEntrada } from '../src/screens/onboarding/entradaHelpers.js';

test('digitado válido ganha do calculado (R$ 2,00 em vez de R$ 2,48)', () => {
  assert.equal(precoParaGravarNaEntrada({ digitado: 2, calculado: 2.48 }), 2);
  assert.equal(precoParaGravarNaEntrada({ digitado: '2,00', calculado: 2.48 }), 2);
  assert.equal(precoParaGravarNaEntrada({ digitado: 'R$ 1.200,50', calculado: 900 }), 1200.5);
  assert.equal(precoParaGravarNaEntrada({ digitado: 3.456, calculado: 2.48 }), 3.46);
});

test('vazio, zero, negativo ou texto inválido → calculado', () => {
  for (const digitado of [null, undefined, '', '   ', 0, '0', -1, 'abc', NaN]) {
    assert.equal(precoParaGravarNaEntrada({ digitado, calculado: 2.48 }), 2.48, String(digitado));
  }
});

test('sem calculado válido e sem digitado → null', () => {
  assert.equal(precoParaGravarNaEntrada({ digitado: null, calculado: 0 }), null);
  assert.equal(precoParaGravarNaEntrada(), null);
});

test('EntradaScreen grava o preço de hoje ao sair do resultado', () => {
  const src = readFileSync(new URL('../src/screens/onboarding/EntradaScreen.js', import.meta.url), 'utf8');
  assert.match(src, /precoParaGravarNaEntrada\(\{ digitado: precoHoje, calculado: r\.preco \}\)/);
  assert.match(src, /await gravarPrecoDeHoje\(precoFinal\)/);
});
