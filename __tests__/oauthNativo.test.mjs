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

test('lerRetornoOAuth: tokens no fragmento são recusados (PKCE obrigatório)', () => {
  // Outro app pode registrar precificai:// no Android; tokens que chegam por
  // ele não provam que o login começou aqui. Nunca viram sessão.
  const r = lerRetornoOAuth('precificai://auth-callback#access_token=AT&refresh_token=RT&expires_in=3600');
  assert.equal(r.code, null);
  assert.equal(r.tokensRecusados, true);
  assert.ok(r.erro);
  assert.equal('accessToken' in r, false);
  assert.equal('refreshToken' in r, false);
});

test('lerRetornoOAuth: code junto com tokens no fragmento não é aceito', () => {
  const r = lerRetornoOAuth('precificai://auth-callback?code=abc#access_token=AT&refresh_token=RT');
  assert.equal(r.code, null);
  assert.ok(r.erro);
});

test('lerRetornoOAuth: code só no fragmento não conta (PKCE volta na query)', () => {
  const r = lerRetornoOAuth('precificai://auth-callback#code=abc');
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
    assert.equal(r.erro, null);
    assert.equal(r.tokensRecusados, false);
  }
});

test('lerRetornoOAuth: access_token solto também é recusado', () => {
  const r = lerRetornoOAuth('precificai://auth-callback#access_token=AT');
  assert.equal(r.code, null);
  assert.equal(r.tokensRecusados, true);
});
