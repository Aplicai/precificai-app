/**
 * Testes — supabase/functions/_shared/cotaConta.ts (cota de IA de conta nova,
 * auditoria de segurança 18/12/2026).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { limiteDaConta, emailConfirmado, CONTA_NOVA_MS } from '../supabase/functions/_shared/cotaConta.ts';

const agora = Date.parse('2026-12-18T12:00:00Z');

test('limiteDaConta: conta com mais de 24 h tem a cota cheia', () => {
  assert.equal(limiteDaConta(10, '2026-12-01T00:00:00Z', agora), 10);
  assert.equal(limiteDaConta(5, new Date(agora - CONTA_NOVA_MS).toISOString(), agora), 5);
});

test('limiteDaConta: conta com menos de 24 h tem metade (para cima, mínimo 1)', () => {
  const nova = new Date(agora - 60 * 60 * 1000).toISOString();
  assert.equal(limiteDaConta(10, nova, agora), 5);
  assert.equal(limiteDaConta(5, nova, agora), 3);
  assert.equal(limiteDaConta(15, nova, agora), 8);
  assert.equal(limiteDaConta(1, nova, agora), 1);
});

test('limiteDaConta: data ausente ou inválida conta como nova', () => {
  assert.equal(limiteDaConta(10, null, agora), 5);
  assert.equal(limiteDaConta(10, 'xyz', agora), 5);
});

test('emailConfirmado: só com email_confirmed_at', () => {
  assert.equal(emailConfirmado({ email_confirmed_at: '2026-12-18T10:00:00Z' }), true);
  assert.equal(emailConfirmado({ email_confirmed_at: null }), false);
  assert.equal(emailConfirmado(null), false);
});
