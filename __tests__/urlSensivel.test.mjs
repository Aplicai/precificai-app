/**
 * Testes — src/utils/urlSensivel.js (tokens fora do Sentry, auditoria 18/12/2026).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { stripSensitiveUrl, stripSensitiveText } from '../src/utils/urlSensivel.js';

test('stripSensitiveUrl: token_hash, type e code do link de e-mail saem', () => {
  const u = stripSensitiveUrl('https://app.precificaiapp.com/?token_hash=abc123&type=recovery&utm_source=x');
  assert.equal(u, 'https://app.precificaiapp.com/?token_hash=[REDACTED]&type=[REDACTED]&utm_source=x');
  assert.equal(stripSensitiveUrl('https://app.precificaiapp.com/?code=xyz'), 'https://app.precificaiapp.com/?code=[REDACTED]');
});

test('stripSensitiveUrl: fragmento com access_token sai inteiro', () => {
  assert.equal(stripSensitiveUrl('https://app.precificaiapp.com/#access_token=a&refresh_token=b'), 'https://app.precificaiapp.com/');
  assert.equal(stripSensitiveUrl('/x?refresh_token=r&access_token=a'), '/x?refresh_token=[REDACTED]&access_token=[REDACTED]');
});

test('stripSensitiveUrl: URL sem token fica igual; não-string passa direto', () => {
  assert.equal(stripSensitiveUrl('https://app.precificaiapp.com/produtos?id=3'), 'https://app.precificaiapp.com/produtos?id=3');
  assert.equal(stripSensitiveUrl(undefined), undefined);
});

test('stripSensitiveText: limpa token dentro de mensagem, inclusive no fragmento', () => {
  const t = stripSensitiveText('Navegou para https://a.com/#access_token=abc&x=1 e depois ?token_hash=zz');
  assert.ok(!t.includes('abc') && !t.includes('zz'));
  assert.ok(t.includes('x=1'));
});
