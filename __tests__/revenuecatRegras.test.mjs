/**
 * Testes — supabase/functions/revenuecat-webhook/regras.ts (estado da
 * assinatura da Google Play pela API do RevenueCat e como ele se junta com a
 * linha atual de `subscriptions`).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  cicloDoProduto, estadoDaLoja, decidirGravacao, userIdsDoEvento, autorizacaoConfere, liberado,
} from '../supabase/functions/revenuecat-webhook/regras.ts';

const UID = '3f2b8c1e-5d4a-4b7e-9c2d-1a2b3c4d5e6f';
const OUTRO = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const AGORA = new Date('2026-12-12T12:00:00Z');
const FUTURO = '2027-01-12T12:00:00Z';
const PASSADO = '2026-12-01T12:00:00Z';

function assinante({ produto = 'pro:mensal', ent = {}, sub = {} } = {}) {
  return {
    entitlements: { pro: { expires_date: FUTURO, product_identifier: produto, purchase_date: PASSADO, grace_period_expires_date: null, ...ent } },
    subscriptions: {
      [produto]: {
        expires_date: FUTURO, store: 'play_store', is_sandbox: false, refunded_at: null,
        unsubscribe_detected_at: null, billing_issues_detected_at: null, grace_period_expires_date: null, ...sub,
      },
    },
  };
}

test('cicloDoProduto: base plans da Google e sinônimos', () => {
  assert.equal(cicloDoProduto('pro:anual'), 'anual');
  assert.equal(cicloDoProduto('pro:mensal'), 'mensal');
  assert.equal(cicloDoProduto('pro_annual'), 'anual');
  assert.equal(cicloDoProduto('pro.yearly'), 'anual');
  assert.equal(cicloDoProduto('pro_12m'), 'anual');
  assert.equal(cicloDoProduto('pro ano'), 'anual');
  assert.equal(cicloDoProduto('pro:monthly'), 'mensal');
  assert.equal(cicloDoProduto(null), 'mensal');
});

test('estadoDaLoja: ativa', () => {
  assert.deepEqual(estadoDaLoja(assinante({ produto: 'pro:anual' }), AGORA), {
    plan: 'pro', ciclo: 'anual', origem: 'google_play', produto: 'pro:anual', status: 'active', expires_at: '2027-01-12T12:00:00.000Z',
  });
});

test('estadoDaLoja: cancelou a renovação mas ainda vale → canceled com validade futura', () => {
  const e = estadoDaLoja(assinante({ sub: { unsubscribe_detected_at: PASSADO } }), AGORA);
  assert.equal(e.status, 'canceled');
  assert.equal(e.expires_at, '2027-01-12T12:00:00.000Z');
  assert.equal(liberado(e.status, e.expires_at, AGORA), true);
});

test('estadoDaLoja: vencida → canceled no passado', () => {
  const e = estadoDaLoja(assinante({ ent: { expires_date: PASSADO }, sub: { expires_date: PASSADO } }), AGORA);
  assert.equal(e.status, 'canceled');
  assert.equal(e.expires_at, '2026-12-01T12:00:00.000Z');
  assert.equal(liberado(e.status, e.expires_at, AGORA), false);
});

test('estadoDaLoja: reembolsada → canceled na data do reembolso', () => {
  const e = estadoDaLoja(assinante({ sub: { refunded_at: '2026-12-10T08:00:00Z' } }), AGORA);
  assert.equal(e.status, 'canceled');
  assert.equal(e.expires_at, '2026-12-10T08:00:00.000Z');
  assert.equal(liberado(e.status, e.expires_at, AGORA), false);
});

test('estadoDaLoja: problema na cobrança dentro da carência → past_due até o fim da carência', () => {
  const graca = '2026-12-20T12:00:00Z';
  const e = estadoDaLoja(assinante({
    ent: { expires_date: PASSADO, grace_period_expires_date: graca },
    sub: { expires_date: PASSADO, billing_issues_detected_at: PASSADO, grace_period_expires_date: graca },
  }), AGORA);
  assert.equal(e.status, 'past_due');
  assert.equal(e.expires_at, '2026-12-20T12:00:00.000Z');
  assert.equal(liberado(e.status, e.expires_at, AGORA), true);
});

test('estadoDaLoja: carência já acabou → canceled', () => {
  const e = estadoDaLoja(assinante({
    ent: { expires_date: '2026-11-01T00:00:00Z', grace_period_expires_date: PASSADO },
    sub: { billing_issues_detected_at: '2026-11-01T00:00:00Z' },
  }), AGORA);
  assert.equal(e.status, 'canceled');
  assert.equal(e.expires_at, '2026-12-01T12:00:00.000Z');
});

test('estadoDaLoja: sem validade (vitalício) → active sem expires_at', () => {
  const e = estadoDaLoja(assinante({ ent: { expires_date: null } }), AGORA);
  assert.equal(e.status, 'active');
  assert.equal(e.expires_at, null);
});

test('estadoDaLoja: promocional vira loja_promo; App Store vira app_store', () => {
  assert.equal(estadoDaLoja(assinante({ sub: { store: 'promotional' } }), AGORA).origem, 'loja_promo');
  assert.equal(estadoDaLoja(assinante({ sub: { store: 'app_store' } }), AGORA).origem, 'app_store');
});

test('estadoDaLoja: sem entitlement → null', () => {
  assert.equal(estadoDaLoja({ entitlements: {}, subscriptions: {} }, AGORA), null);
  assert.equal(estadoDaLoja(null, AGORA), null);
  assert.equal(estadoDaLoja(assinante(), AGORA, 'outro'), null);
});

test('estadoDaLoja: chave da assinatura diferente do produto do entitlement usa o mesmo produto-base', () => {
  const s = assinante({ produto: 'pro:anual' });
  s.subscriptions = { 'pro:mensal': { ...s.subscriptions['pro:anual'], unsubscribe_detected_at: PASSADO } };
  assert.equal(estadoDaLoja(s, AGORA).status, 'canceled');
});

test('decidirGravacao: loja ativa sem linha → grava (sem colunas asaas_*)', () => {
  const d = decidirGravacao(UID, null, estadoDaLoja(assinante(), AGORA), AGORA);
  assert.equal(d.gravar, true);
  assert.deepEqual(d.linha, {
    user_id: UID, plan: 'pro', ciclo: 'mensal', status: 'active', expires_at: '2027-01-12T12:00:00.000Z', origem: 'google_play',
  });
});

test('decidirGravacao: Asaas vivo e mais longo que a loja → mantém o Asaas', () => {
  const atual = { plan: 'pro', status: 'active', expires_at: '2027-12-01T00:00:00Z', asaas_subscription_id: 'sub_1', origem: 'asaas' };
  const d = decidirGravacao(UID, atual, estadoDaLoja(assinante(), AGORA), AGORA);
  assert.equal(d.gravar, false);
  assert.equal(d.motivo, 'mantem_assinatura_atual');
  // linha antiga do Asaas sem origem também conta
  const d2 = decidirGravacao(UID, { ...atual, origem: null }, estadoDaLoja(assinante(), AGORA), AGORA);
  assert.equal(d2.gravar, false);
});

test('decidirGravacao: acesso manual vitalício não é trocado pela loja', () => {
  const atual = { plan: 'pro', status: 'active', expires_at: null, asaas_subscription_id: null, origem: null };
  assert.equal(decidirGravacao(UID, atual, estadoDaLoja(assinante(), AGORA), AGORA).gravar, false);
});

test('decidirGravacao: loja ativa e Asaas vencido → grava a loja', () => {
  const atual = { plan: 'pro', status: 'canceled', expires_at: PASSADO, asaas_subscription_id: 'sub_1', origem: 'asaas' };
  const d = decidirGravacao(UID, atual, estadoDaLoja(assinante(), AGORA), AGORA);
  assert.equal(d.gravar, true);
  assert.equal(d.linha.origem, 'google_play');
  assert.equal('asaas_subscription_id' in d.linha, false);
});

test('decidirGravacao: loja ativa e Asaas vivo mas mais curto → grava a loja', () => {
  const atual = { plan: 'pro', status: 'active', expires_at: '2026-12-20T00:00:00Z', asaas_subscription_id: 'sub_1', origem: 'asaas' };
  assert.equal(decidirGravacao(UID, atual, estadoDaLoja(assinante(), AGORA), AGORA).gravar, true);
});

test('decidirGravacao: loja vencida e linha da loja → grava canceled', () => {
  const atual = { plan: 'pro', status: 'active', expires_at: PASSADO, asaas_subscription_id: null, origem: 'google_play' };
  const estado = estadoDaLoja(assinante({ ent: { expires_date: PASSADO }, sub: { expires_date: PASSADO } }), AGORA);
  const d = decidirGravacao(UID, atual, estado, AGORA);
  assert.equal(d.gravar, true);
  assert.equal(d.linha.status, 'canceled');
  assert.equal(d.motivo, 'loja_encerrada');
});

test('decidirGravacao: loja vencida e linha do Asaas → não mexe', () => {
  const atual = { plan: 'pro', status: 'active', expires_at: FUTURO, asaas_subscription_id: 'sub_1', origem: 'asaas' };
  const estado = estadoDaLoja(assinante({ sub: { refunded_at: PASSADO } }), AGORA);
  assert.equal(decidirGravacao(UID, atual, estado, AGORA).gravar, false);
  assert.equal(decidirGravacao(UID, null, estado, AGORA).gravar, false);
});

test('decidirGravacao: sem entitlement → não grava', () => {
  assert.deepEqual(decidirGravacao(UID, null, null, AGORA), { gravar: false, motivo: 'sem_entitlement' });
});

test('userIdsDoEvento: UUIDs de app_user_id, original, aliases e transferências; ignora anônimos', () => {
  const ids = userIdsDoEvento({
    app_user_id: UID,
    original_app_user_id: '$RCAnonymousID:abc123',
    aliases: [UID.toUpperCase(), '$RCAnonymousID:abc123', 42],
    transferred_to: [OUTRO],
  });
  assert.deepEqual(ids, [UID, OUTRO]);
  assert.deepEqual(userIdsDoEvento({}), []);
  assert.deepEqual(userIdsDoEvento(null), []);
});

test('autorizacaoConfere: valor puro ou com Bearer; segredo vazio barra tudo', async () => {
  assert.equal(await autorizacaoConfere('s3gr3d0-forte', 's3gr3d0-forte'), true);
  assert.equal(await autorizacaoConfere('Bearer s3gr3d0-forte', 's3gr3d0-forte'), true);
  assert.equal(await autorizacaoConfere('Bearer s3gr3d0-forte', 'Bearer s3gr3d0-forte'), true);
  assert.equal(await autorizacaoConfere('outro', 's3gr3d0-forte'), false);
  assert.equal(await autorizacaoConfere(null, 's3gr3d0-forte'), false);
  assert.equal(await autorizacaoConfere('', ''), false);
  assert.equal(await autorizacaoConfere('x', undefined), false);
});
