/**
 * Testes — src/utils/emParalelo.js (gravações independentes ao mesmo tempo).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emParalelo } from '../src/utils/emParalelo.js';

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

test('emParalelo: valores na ordem das tarefas, respeitando o limite', async () => {
  let rodando = 0;
  let pico = 0;
  const tarefas = Array.from({ length: 10 }, (_, i) => async () => {
    rodando += 1; pico = Math.max(pico, rodando);
    await esperar(10 - i);
    rodando -= 1;
    return i * 2;
  });
  assert.deepEqual(await emParalelo(tarefas, 3), [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
  assert.equal(pico, 3);
  assert.deepEqual(await emParalelo([]), []);
});

test('emParalelo: mais rápido que uma atrás da outra', async () => {
  const inicio = Date.now();
  await emParalelo(Array.from({ length: 6 }, () => () => esperar(40)), 6);
  assert.ok(Date.now() - inicio < 150, `levou ${Date.now() - inicio} ms`);
});

test('emParalelo: falha espera as outras terminarem e lança o 1º erro com os resultados', async () => {
  const feitas = [];
  const tarefas = [
    async () => { await esperar(20); feitas.push('a'); return 'a'; },
    async () => { throw new Error('b falhou'); },
    async () => { await esperar(30); feitas.push('c'); return 'c'; },
    async () => { throw new Error('d falhou'); },
  ];
  await assert.rejects(emParalelo(tarefas, 4), (e) => {
    assert.equal(e.message, 'b falhou');
    assert.deepEqual(e.resultados.map((r) => r.ok), [true, false, true, false]);
    assert.equal(e.resultados[2].valor, 'c');
    return true;
  });
  // Nada ficou rodando depois do erro (quem chama pode desfazer em paz).
  assert.deepEqual(feitas.sort(), ['a', 'c']);
});
