import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  markErrorResult, isErrorResult, getErrorInfo, unwrapErrorResult,
  rowsOrThrow, countOrThrow, firstOrThrow, DbReadError, MSG_LEITURA,
} from '../src/database/dbResult.js';

test('markErrorResult — marca [] sem aparecer na iteração; null vira caixa com value null', () => {
  const r = markErrorResult([], '401 JWT expired');
  assert.equal(isErrorResult(r), true);
  assert.equal(getErrorInfo(r), '401 JWT expired');
  assert.deepEqual(Object.keys(r), []);
  assert.equal(JSON.stringify(r), '[]');
  const boxed = markErrorResult(null, 'x');
  assert.equal(isErrorResult(boxed), true);
  assert.equal(unwrapErrorResult(boxed), null);
  assert.equal(isErrorResult([]), false);
  assert.equal(isErrorResult(null), false);
});

test('rowsOrThrow — vazio legítimo passa; vazio por erro lança DbReadError com a info', () => {
  assert.deepEqual(rowsOrThrow([]), []);
  assert.deepEqual(rowsOrThrow(null), []);
  const linhas = [{ id: 1 }];
  assert.equal(rowsOrThrow(linhas), linhas);
  assert.throws(() => rowsOrThrow(markErrorResult([], 'PGRST301')), (e) => e instanceof DbReadError && e.info === 'PGRST301' && e.message === MSG_LEITURA);
});

test('countOrThrow — null (leitura falhou) lança; linha com n devolve número', async () => {
  const dbOk = { getFirstAsync: async () => ({ n: '7' }) };
  assert.equal(await countOrThrow(dbOk, 'SELECT COUNT(*) as n FROM produtos'), 7);
  const dbZero = { getFirstAsync: async () => ({ n: 0 }) };
  assert.equal(await countOrThrow(dbZero, 'x'), 0);
  const dbErro = { getFirstAsync: async () => null };
  await assert.rejects(() => countOrThrow(dbErro, 'x'), DbReadError);
});

test('firstOrThrow — erro lança; não encontrado devolve null; linha volta', async () => {
  // Wrapper real: getFirstRawAsync preserva a marca de erro (getFirstAsync a perde).
  const dbLinha = { getFirstRawAsync: async () => ({ id: 1, valor_pago: 10 }), getFirstAsync: async () => { throw new Error('não usar'); } };
  assert.deepEqual(await firstOrThrow(dbLinha, 'SELECT', [1]), { id: 1, valor_pago: 10 });
  const dbVazio = { getFirstRawAsync: async () => null };
  assert.equal(await firstOrThrow(dbVazio, 'SELECT', [1]), null);
  const dbErro = { getFirstRawAsync: async () => markErrorResult(null, '401 JWT expired') };
  await assert.rejects(() => firstOrThrow(dbErro, 'SELECT', [1]), (e) => e instanceof DbReadError && e.info === '401 JWT expired');
  const dbExplode = { getFirstRawAsync: async () => { throw new Error('Lock broken'); } };
  await assert.rejects(() => firstOrThrow(dbExplode, 'SELECT', [1]), DbReadError);
});

test('firstOrThrow — db sem getFirstRawAsync (fakes/legado) usa getFirstAsync e respeita a marca', async () => {
  const seen = [];
  const db = { getFirstAsync: async (sql, params) => { seen.push([sql, params]); return { id: 2 }; } };
  assert.deepEqual(await firstOrThrow(db, 'SELECT x', [2]), { id: 2 });
  assert.deepEqual(seen, [['SELECT x', [2]]]);
  const dbErro = { getFirstAsync: async () => markErrorResult(null) };
  await assert.rejects(() => firstOrThrow(dbErro, 'SELECT'), DbReadError);
});
