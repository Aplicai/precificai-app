/**
 * Testes — inserirVarios (src/database/inserirVarios.js): lote quando o banco
 * sabe, uma por vez (na ordem) quando não.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { inserirVarios } from '../src/database/inserirVarios.js';

const SQL = 'INSERT INTO t (a, b) VALUES (?, ?)';

test('sem insertManyAsync: uma por vez, na ordem', async () => {
  const feitas = [];
  const db = { runAsync: async (sql, p) => { feitas.push(p); return { lastInsertRowId: feitas.length }; } };
  const r = await inserirVarios(db, SQL, [[1, 2], [3, 4], [5, 6]]);
  assert.deepEqual(feitas, [[1, 2], [3, 4], [5, 6]]);
  assert.deepEqual(r.map((x) => x.lastInsertRowId), [1, 2, 3]);
});

test('com insertManyAsync: uma chamada só com todas as linhas', async () => {
  const chamadas = [];
  const db = {
    runAsync: async () => { throw new Error('não devia'); },
    insertManyAsync: async (sql, lista) => { chamadas.push([sql, lista]); return lista.map((_, i) => ({ lastInsertRowId: 10 + i })); },
  };
  const r = await inserirVarios(db, SQL, [[1, 2], [3, 4]]);
  assert.equal(chamadas.length, 1);
  assert.deepEqual(chamadas[0], [SQL, [[1, 2], [3, 4]]]);
  assert.deepEqual(r.map((x) => x.lastInsertRowId), [10, 11]);
});

test('uma linha só ou lista vazia: sem lote', async () => {
  let lote = 0;
  const db = { runAsync: async () => ({ lastInsertRowId: 7 }), insertManyAsync: async () => { lote += 1; return []; } };
  assert.deepEqual(await inserirVarios(db, SQL, []), []);
  assert.deepEqual((await inserirVarios(db, SQL, [[1, 2]])).map((x) => x.lastInsertRowId), [7]);
  assert.equal(lote, 0);
});

test('erro no lote sobe (quem chama desfaz)', async () => {
  const db = { runAsync: async () => ({}), insertManyAsync: async () => { throw new Error('Erro ao salvar em t'); } };
  await assert.rejects(() => inserirVarios(db, SQL, [[1, 2], [3, 4]]), /Erro ao salvar/);
});
