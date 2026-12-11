/**
 * Testes: src/utils/oauthNativo.js — leitura do retorno do login com Google
 * no app instalado (deep link precificai://auth-callback).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { lerRetornoOAuth } = await import('../src/utils/oauthNativo.js');

test('lerRetornoOAuth: código PKCE na query', () => {
  const r = lerRetornoOAuth('precificai://auth-callback?code=abc123');
  assert.equal(r.code, 'abc123');
  assert.equal(r.erro, null);
});

test('lerRetornoOAuth: tokens no fragmento (fluxo implícito)', () => {
  const r = lerRetornoOAuth('precificai://auth-callback#access_token=AT&refresh_token=RT&expires_in=3600');
  assert.equal(r.accessToken, 'AT');
  assert.equal(r.refreshToken, 'RT');
  assert.equal(r.code, null);
});

test('lerRetornoOAuth: erro devolvido pelo Supabase vira mensagem legível', () => {
  const r = lerRetornoOAuth('precificai://auth-callback?error=access_denied&error_description=User+cancelled+login');
  assert.equal(r.erro, 'User cancelled login');
  assert.equal(r.code, null);
});

test('lerRetornoOAuth: erro no fragmento também é lido', () => {
  const r = lerRetornoOAuth('precificai://auth-callback#error=server_error&error_description=Falha%20no%20provedor');
  assert.equal(r.erro, 'Falha no provedor');
});

test('lerRetornoOAuth: URL vazia ou sem nada útil', () => {
  for (const u of [undefined, null, '', 'precificai://auth-callback']) {
    const r = lerRetornoOAuth(u);
    assert.equal(r.code, null);
    assert.equal(r.accessToken, null);
    assert.equal(r.erro, null);
  }
});

test('lerRetornoOAuth: ignora access_token sem refresh_token', () => {
  const r = lerRetornoOAuth('precificai://auth-callback#access_token=AT');
  assert.equal(r.accessToken, null);
});
