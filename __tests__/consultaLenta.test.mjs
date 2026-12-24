import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAvisoLentidao, faixaDeTempo, LIMITE_LENTO_MS } from '../src/database/consultaLenta.js';

test('limite padrão é 1 segundo', () => {
  assert.equal(LIMITE_LENTO_MS, 1000);
});

test('abaixo do limite não avisa', () => {
  const deve = criarAvisoLentidao({ agora: () => 0 });
  assert.equal(deve('produtos', 999), false);
  assert.equal(deve('produtos', 1000), true);
});

test('avisa uma vez por tabela dentro do intervalo, de novo depois dele', () => {
  let t = 0;
  const deve = criarAvisoLentidao({ intervaloMs: 600000, agora: () => t });
  assert.equal(deve('produtos', 1500), true);
  assert.equal(deve('produtos', 3000), false);
  assert.equal(deve('materias_primas', 1500), true);
  t = 600001;
  assert.equal(deve('produtos', 1500), true);
});

test('entrada inválida nunca avisa', () => {
  const deve = criarAvisoLentidao({ agora: () => 0 });
  assert.equal(deve('produtos', NaN), false);
  assert.equal(deve('produtos', undefined), false);
  assert.equal(deve('', 5000), true);
});

test('faixa de tempo para a tag do Sentry', () => {
  assert.equal(faixaDeTempo(1200), '1-2s');
  assert.equal(faixaDeTempo(2000), '2-5s');
  assert.equal(faixaDeTempo(4999), '2-5s');
  assert.equal(faixaDeTempo(5000), '>5s');
});
