import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nivelDeAnimacao, registrarUso, PREFIXO_USO } from '../src/utils/movimento.js';

test('reduzir movimento sempre desliga a animação', () => {
  for (const v of [0, 2, 3, 10]) assert.equal(nivelDeAnimacao(v, true), 'nenhuma');
});

test('completa nas 3 primeiras vezes, depois discreta', () => {
  assert.equal(nivelDeAnimacao(0, false), 'completa');
  assert.equal(nivelDeAnimacao(2, false), 'completa');
  assert.equal(nivelDeAnimacao(3, false), 'discreta');
  assert.equal(nivelDeAnimacao(10, false), 'discreta');
  assert.equal(nivelDeAnimacao(undefined, false), 'completa');
});

test('registrarUso conta e devolve o total anterior', async () => {
  const mem = {};
  const storage = { getItem: async (k) => mem[k] ?? null, setItem: async (k, v) => { mem[k] = v; } };
  assert.equal(await registrarUso('comemoracao:produto', storage), 0);
  assert.equal(await registrarUso('comemoracao:produto', storage), 1);
  assert.equal(mem[PREFIXO_USO + 'comemoracao:produto'], '2');
});

test('registrarUso com storage quebrado devolve 0 sem lançar', async () => {
  const storage = { getItem: async () => { throw new Error('x'); }, setItem: async () => {} };
  assert.equal(await registrarUso('a', storage), 0);
});
