/**
 * Testes — supabase/functions/_shared/segredo.ts (comparação de segredo em
 * tempo constante: webhook do Asaas e funções do pg_cron).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { timingSafeEqual, segredoConfere } from '../supabase/functions/_shared/segredo.ts';

test('timingSafeEqual: igual só quando os textos são idênticos', async () => {
  assert.equal(await timingSafeEqual('abc123', 'abc123'), true);
  assert.equal(await timingSafeEqual('abc123', 'abc124'), false);
  assert.equal(await timingSafeEqual('abc', 'abc123'), false);
  assert.equal(await timingSafeEqual('', ''), true);
});

test('segredoConfere: secret ausente no ambiente nunca passa', async () => {
  assert.equal(await segredoConfere('', ''), false);
  assert.equal(await segredoConfere(null, undefined), false);
  assert.equal(await segredoConfere('qualquer', ''), false);
});

test('segredoConfere: header ausente ou diferente é recusado; igual passa', async () => {
  assert.equal(await segredoConfere(null, 's3gr3do'), false);
  assert.equal(await segredoConfere('s3gr3d0', 's3gr3do'), false);
  assert.equal(await segredoConfere('s3gr3do', 's3gr3do'), true);
});
