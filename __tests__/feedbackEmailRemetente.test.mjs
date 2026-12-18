// 18/12/2026: o suporte ficou semanas sem chegar porque o remetente era o de
// teste do Resend (onboarding@resend.dev). Estas checagens travam o código.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../supabase/functions/send-feedback-email/index.ts', import.meta.url), 'utf8');

test('remetente padrão é do domínio verificado', () => {
  assert.match(src, /REMETENTE_PADRAO = 'Precificaí <noreply@precificaiapp\.com>'/);
  assert.match(src, /DESTINO_PADRAO = 'contato@precificaiapp\.com'/);
});

test('remetente e destino do secret passam pelo filtro', () => {
  assert.match(src, /remetenteSeguro\(Deno\.env\.get\('FEEDBACK_FROM_EMAIL'\)\)/);
  assert.match(src, /destinoSeguro\(Deno\.env\.get\('FEEDBACK_TO_EMAIL'\)\)/);
  assert.ok(src.includes(String.raw`/@precificaiapp\.com$/`));
});

test('falha no envio volta como erro (não como ok)', () => {
  assert.match(src, /ok: false, emailSent: false/);
  assert.doesNotMatch(src, /ok: true, emailSent: false, resendStatus/);
});

test('app só considera enviado quando o e-mail saiu', () => {
  const tela = readFileSync(new URL('../src/screens/SuporteScreen.js', import.meta.url), 'utf8');
  assert.match(tela, /emailOk = data\?\.emailSent === true/);
});
