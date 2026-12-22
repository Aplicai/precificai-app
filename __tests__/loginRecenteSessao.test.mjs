/**
 * Testes — auditoria diff v5 (22/12), B1/B2/B3:
 * - "Criar senha" e "Excluir conta" sem senha exigem login recente DESTA
 *   sessão (amr[].timestamp do access_token), não o last_sign_in_at da conta;
 * - erro "reauthentication_needed" do updateUser vira mensagem clara;
 * - Home confere erro do wrapper na leitura de vendas.
 * Payloads de JWT são fixtures (nenhum token real).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

import {
  payloadDoJwt, ultimoLoginDaSessaoMs, loginRecenteDaSessao, ehErroReautenticacao,
  textoEntrarDeNovo, SESSAO_RECENTE_MS,
} from '../src/utils/contaProvedor.js';

function jwt(payload) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'HS256' })}.${b64(payload)}.assinatura`;
}

const AGORA = Date.parse('2026-12-22T12:00:00Z');
const seg = (ms) => Math.floor(ms / 1000);

test('payloadDoJwt: lê o payload; token inválido → null', () => {
  assert.deepEqual(payloadDoJwt(jwt({ sub: 'x', amr: [] })), { sub: 'x', amr: [] });
  assert.equal(payloadDoJwt('lixo'), null);
  assert.equal(payloadDoJwt('a.%%%.c'), null);
  assert.equal(payloadDoJwt(null), null);
  assert.equal(payloadDoJwt(''), null);
});

test('ultimoLoginDaSessaoMs: maior timestamp do amr, em ms', () => {
  const p = { amr: [{ method: 'password', timestamp: 100 }, { method: 'otp', timestamp: 250 }] };
  assert.equal(ultimoLoginDaSessaoMs(p), 250000);
  assert.equal(ultimoLoginDaSessaoMs({ amr: ['otp'] }), null);
  assert.equal(ultimoLoginDaSessaoMs({ amr: [{ method: 'otp' }] }), null);
  assert.equal(ultimoLoginDaSessaoMs({}), null);
  assert.equal(ultimoLoginDaSessaoMs(null), null);
});

test('loginRecenteDaSessao: até 10 min sim; depois não', () => {
  const ha5min = { amr: [{ method: 'otp', timestamp: seg(AGORA - 5 * 60 * 1000) }] };
  const ha11min = { amr: [{ method: 'otp', timestamp: seg(AGORA - 11 * 60 * 1000) }] };
  assert.equal(SESSAO_RECENTE_MS, 10 * 60 * 1000);
  assert.equal(loginRecenteDaSessao(ha5min, AGORA), true);
  assert.equal(loginRecenteDaSessao(ha11min, AGORA), false);
  // Janela customizada.
  assert.equal(loginRecenteDaSessao(ha5min, AGORA, 60 * 1000), false);
});

test('loginRecenteDaSessao: vale o login mais recente da sessão', () => {
  const p = { amr: [{ method: 'oauth', timestamp: seg(AGORA - 3 * 3600 * 1000) }, { method: 'otp', timestamp: seg(AGORA - 60 * 1000) }] };
  assert.equal(loginRecenteDaSessao(p, AGORA), true);
});

test('loginRecenteDaSessao: falha para o lado seguro', () => {
  assert.equal(loginRecenteDaSessao(null, AGORA), false);
  assert.equal(loginRecenteDaSessao({}, AGORA), false);
  assert.equal(loginRecenteDaSessao({ amr: ['otp'] }, AGORA), false);
  assert.equal(loginRecenteDaSessao({ amr: [{ method: 'otp', timestamp: 'abc' }] }, AGORA), false);
  // Muito no futuro (relógio errado/ token estranho) → não.
  assert.equal(loginRecenteDaSessao({ amr: [{ method: 'otp', timestamp: seg(AGORA + 10 * 60 * 1000) }] }, AGORA), false);
  // Um pouco no futuro (relógio do aparelho atrasado) → tolera.
  assert.equal(loginRecenteDaSessao({ amr: [{ method: 'otp', timestamp: seg(AGORA + 60 * 1000) }] }, AGORA), true);
});

test('loginRecenteDaSessao: last_sign_in_at da conta NÃO conta (B2)', () => {
  // Login da dona em OUTRO aparelho agora; esta sessão entrou há 2 h.
  const p = { amr: [{ method: 'otp', timestamp: seg(AGORA - 2 * 3600 * 1000) }], last_sign_in_at: new Date(AGORA).toISOString() };
  assert.equal(loginRecenteDaSessao(p, AGORA), false);
});

test('ponta a ponta com token fixture', () => {
  const tok = jwt({ amr: [{ method: 'magiclink', timestamp: seg(AGORA - 2 * 60 * 1000) }] });
  assert.equal(loginRecenteDaSessao(payloadDoJwt(tok), AGORA), true);
  assert.equal(loginRecenteDaSessao(payloadDoJwt('token-quebrado'), AGORA), false);
});

test('ehErroReautenticacao: código ou mensagem do Supabase', () => {
  assert.equal(ehErroReautenticacao({ code: 'reauthentication_needed', message: 'x' }), true);
  assert.equal(ehErroReautenticacao({ message: 'Password update requires reauthentication' }), true);
  assert.equal(ehErroReautenticacao({ code: 'reauthentication_not_valid' }), true);
  assert.equal(ehErroReautenticacao({ message: 'Invalid login credentials' }), false);
  assert.equal(ehErroReautenticacao(null), false);
});

test('textoEntrarDeNovo: PT-BR simples, com o caminho certo', () => {
  const senha = textoEntrarDeNovo('senha', false);
  assert.match(senha, /criar a senha/);
  assert.match(senha, /link do e-mail/);
  assert.match(senha, /Sair agora/);
  const exc = textoEntrarDeNovo('excluir', true);
  assert.match(exc, /excluir a conta/);
  assert.match(exc, /com o Google/);
  assert.doesNotMatch(exc, /link do e-mail/);
  assert.match(textoEntrarDeNovo('trocar', false), /trocar a senha/);
});

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('tela de conta usa o login desta sessão, não o last_sign_in_at', () => {
  const c = src('screens/ContaSegurancaScreen.js');
  assert.doesNotMatch(c, /sessaoRecente\(/);
  assert.match(c, /loginRecenteDaSessao\(payloadDoJwt\(/);
  // "Criar senha" (sem senha atual) também passa pela checagem.
  const criar = c.slice(c.indexOf('async function handleUpdatePassword'), c.indexOf('async function handleDeleteAccount'));
  assert.match(criar, /sessaoEntrouAgora\(\)/);
  assert.match(criar, /ehErroReautenticacao\(/);
  const excluir = c.slice(c.indexOf('async function excluirConta'), c.indexOf('async function handleCancelPlan'));
  assert.match(excluir, /sessaoEntrouAgora\(\)/);
});

test('Home confere erro do wrapper na leitura de vendas (B3)', () => {
  const c = src('screens/HomeScreen.js');
  assert.match(c, /isErrorResult\(vendasRows\)/);
});
