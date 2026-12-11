/**
 * Testes — src/utils/contaProvedor.js (auditoria pré-Play: excluir conta Google).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { contaTemSenha, contaSoGoogle, sessaoRecente, SESSAO_RECENTE_MS } from '../src/utils/contaProvedor.js';

test('conta só Google (identities) → sem senha', () => {
  const u = { identities: [{ provider: 'google' }], app_metadata: { provider: 'google', providers: ['google'] } };
  assert.equal(contaTemSenha(u), false);
  assert.equal(contaSoGoogle(u), true);
});

test('conta e-mail+senha → tem senha', () => {
  const u = { identities: [{ provider: 'email' }], app_metadata: { provider: 'email', providers: ['email'] } };
  assert.equal(contaTemSenha(u), true);
  assert.equal(contaSoGoogle(u), false);
});

test('e-mail e Google vinculados → tem senha (fluxo antigo com senha)', () => {
  const u = { identities: [{ provider: 'email' }, { provider: 'google' }] };
  assert.equal(contaTemSenha(u), true);
  assert.equal(contaSoGoogle(u), false);
});

test('sem identities: usa app_metadata.providers, depois provider', () => {
  assert.equal(contaTemSenha({ app_metadata: { providers: ['google'] } }), false);
  assert.equal(contaTemSenha({ identities: [], app_metadata: { provider: 'google' } }), false);
  assert.equal(contaTemSenha({ app_metadata: { providers: ['email', 'google'] } }), true);
});

test('sem nenhuma informação → assume que tem senha (comportamento antigo)', () => {
  assert.equal(contaTemSenha(null), true);
  assert.equal(contaTemSenha({}), true);
  assert.equal(contaSoGoogle({}), false);
});

test('sessaoRecente: dentro de 10 min sim; depois não; sem data não', () => {
  const agora = Date.parse('2026-12-11T12:00:00Z');
  assert.equal(sessaoRecente({ last_sign_in_at: '2026-12-11T11:55:00Z' }, agora), true);
  assert.equal(sessaoRecente({ last_sign_in_at: '2026-12-11T11:49:00Z' }, agora), false);
  assert.equal(sessaoRecente({}, agora), false);
  assert.equal(sessaoRecente({ last_sign_in_at: 'lixo' }, agora), false);
  assert.equal(sessaoRecente({ last_sign_in_at: '2026-12-11T12:01:00Z' }, agora), true);
  assert.equal(sessaoRecente({ last_sign_in_at: '2026-12-11T12:30:00Z' }, agora), false);
  assert.equal(SESSAO_RECENTE_MS, 600000);
});
