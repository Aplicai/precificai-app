/**
 * Testes — supabase/functions/asaas-webhook/regras.ts (o que cada evento faz e
 * como o objeto reconciliado na API do Asaas é conferido).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  regraDoEvento, idDoCorpo, objetoDoCorpo, conferirObjeto, corpoDivergente, linhaDaAcao,
  novaValidade, resolveTarget, limparChave,
} from '../supabase/functions/asaas-webhook/regras.ts';

const UID = '3f2b8c1e-5d4a-4b7e-9c2d-1a2b3c4d5e6f';
const OUTRO = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const EXT = `${UID}|pro|mensal`;

function pagamento(extra = {}) {
  return {
    id: 'pay_1', status: 'CONFIRMED', value: 29.9, externalReference: EXT,
    customer: 'cus_1', subscription: 'sub_1', billingType: 'CREDIT_CARD', deleted: false, ...extra,
  };
}

test('regraDoEvento: eventos que mudam estado e o objeto que cada um aponta', () => {
  assert.deepEqual(regraDoEvento('PAYMENT_CONFIRMED'), { acao: 'conceder', objeto: 'payment' });
  assert.deepEqual(regraDoEvento('PAYMENT_RECEIVED'), { acao: 'conceder', objeto: 'payment' });
  assert.deepEqual(regraDoEvento('PAYMENT_OVERDUE'), { acao: 'atraso', objeto: 'payment' });
  assert.deepEqual(regraDoEvento('PAYMENT_DELETED'), { acao: 'cancelar', objeto: 'payment' });
  assert.deepEqual(regraDoEvento('SUBSCRIPTION_DELETED'), { acao: 'cancelar', objeto: 'subscription' });
  assert.deepEqual(regraDoEvento('SUBSCRIPTION_INACTIVATED'), { acao: 'cancelar', objeto: 'subscription' });
  for (const e of ['PAYMENT_REFUNDED', 'PAYMENT_PARTIALLY_REFUNDED', 'PAYMENT_REFUND_IN_PROGRESS',
    'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK_DISPUTE']) {
    assert.deepEqual(regraDoEvento(e), { acao: 'revogar', objeto: 'payment' }, e);
  }
  assert.equal(regraDoEvento('PAYMENT_CREATED'), null);
  assert.equal(regraDoEvento('toString'), null);
  assert.equal(regraDoEvento(undefined), null);
});

test('idDoCorpo / objetoDoCorpo: só o id do objeto certo', () => {
  const pr = regraDoEvento('PAYMENT_OVERDUE');
  const sr = regraDoEvento('SUBSCRIPTION_DELETED');
  assert.equal(idDoCorpo({ payment: { id: 'pay_9' } }, pr), 'pay_9');
  assert.equal(idDoCorpo({ subscription: { id: 'sub_9' } }, sr), 'sub_9');
  assert.equal(idDoCorpo({ subscription: { id: 'sub_9' } }, pr), null);
  assert.equal(idDoCorpo({ payment: { id: 123 } }, pr), null);
  assert.equal(idDoCorpo(null, pr), null);
  assert.deepEqual(objetoDoCorpo({ payment: { id: 'x' } }, pr), { id: 'x' });
  assert.equal(objetoDoCorpo({}, sr), null);
});

test('conceder: pago, dono e valor do plano vêm da API', () => {
  const r = regraDoEvento('PAYMENT_CONFIRMED');
  const c = conferirObjeto('PAYMENT_CONFIRMED', r, 'pay_1', pagamento());
  assert.equal(c.ok, true);
  assert.deepEqual(c.target, { userId: UID, plano: 'pro', ciclo: 'mensal' });
  assert.equal(c.customerId, 'cus_1');
  assert.equal(c.subscriptionId, 'sub_1');
  assert.equal(c.value, 29.9);
  assert.equal(c.billingType, 'CREDIT_CARD');
});

test('conceder: recusa status não pago, valor errado, id trocado, sem externalReference', () => {
  const r = regraDoEvento('PAYMENT_RECEIVED');
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ status: 'PENDING' })).reason, /^state_mismatch/);
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ status: 'REFUNDED' })).reason, /^state_mismatch/);
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ deleted: true })).reason, /^state_mismatch/);
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ value: 1 })).reason, /^value_mismatch/);
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ value: 'x' })).reason, /^value_not_numeric/);
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ id: 'pay_2' })).reason, /^id_mismatch/);
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ id: undefined })).reason, /^id_mismatch/);
  assert.equal(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ externalReference: null })).reason, 'no_external_ref');
  assert.equal(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ externalReference: `${UID}|gratis|mensal` })).reason, 'no_external_ref');
  assert.equal(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', null).reason, 'parse_error');
  // Anual com o preço do anual passa (R$ 299 desde 11/12/2026).
  const anual = conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ externalReference: `${UID}|pro|anual`, value: 299 }));
  assert.equal(anual.ok, true);
  // Pix anual gerado antes da troca (R$ 322,90) e pago depois continua valendo.
  const anualAntigo = conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ externalReference: `${UID}|pro|anual`, value: 322.9 }));
  assert.equal(anualAntigo.ok, true);
  // Preço do anual não serve para o mensal, nem o contrário.
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ externalReference: `${UID}|pro|mensal`, value: 299 })).reason, /^value_mismatch/);
  assert.match(conferirObjeto('PAYMENT_RECEIVED', r, 'pay_1', pagamento({ externalReference: `${UID}|pro|anual`, value: 29.9 })).reason, /^value_mismatch/);
});

test('atraso: só com a cobrança realmente vencida', () => {
  const r = regraDoEvento('PAYMENT_OVERDUE');
  assert.equal(conferirObjeto('PAYMENT_OVERDUE', r, 'pay_1', pagamento({ status: 'OVERDUE' })).ok, true);
  // Pagou entre o vencimento e o webhook: não marca past_due.
  assert.match(conferirObjeto('PAYMENT_OVERDUE', r, 'pay_1', pagamento({ status: 'RECEIVED' })).reason, /^state_mismatch/);
});

test('cancelar: cobrança removida; assinatura removida ou inativa', () => {
  const pr = regraDoEvento('PAYMENT_DELETED');
  assert.equal(conferirObjeto('PAYMENT_DELETED', pr, 'pay_1', pagamento({ status: 'PENDING', deleted: true })).ok, true);
  assert.match(conferirObjeto('PAYMENT_DELETED', pr, 'pay_1', pagamento({ status: 'PENDING' })).reason, /^state_mismatch/);

  const sr = regraDoEvento('SUBSCRIPTION_DELETED');
  const sub = { id: 'sub_1', status: 'ACTIVE', deleted: true, customer: 'cus_1', externalReference: EXT };
  const c = conferirObjeto('SUBSCRIPTION_DELETED', sr, 'sub_1', sub);
  assert.equal(c.ok, true);
  assert.equal(c.subscriptionId, 'sub_1');
  assert.equal(conferirObjeto('SUBSCRIPTION_INACTIVATED', sr, 'sub_1', { ...sub, deleted: false, status: 'INACTIVE' }).ok, true);
  // Assinatura viva no Asaas: corpo dizendo "removida" é mentira.
  assert.match(conferirObjeto('SUBSCRIPTION_DELETED', sr, 'sub_1', { ...sub, deleted: false }).reason, /^state_mismatch/);
  assert.equal(conferirObjeto('SUBSCRIPTION_DELETED', sr, 'sub_1', { ...sub, externalReference: undefined }).reason, 'no_external_ref');
});

test('revogar: estorno/chargeback confirmado na API', () => {
  const r = regraDoEvento('PAYMENT_REFUNDED');
  for (const status of ['REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS', 'CHARGEBACK_REQUESTED',
    'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL']) {
    assert.equal(conferirObjeto('PAYMENT_REFUNDED', r, 'pay_1', pagamento({ status })).ok, true, status);
  }
  // Cobrança paga e sem estorno: não revoga.
  assert.match(conferirObjeto('PAYMENT_CHARGEBACK_REQUESTED', r, 'pay_1', pagamento({ status: 'RECEIVED' })).reason, /^state_mismatch/);
  // Estorno parcial: status pode seguir RECEIVED, vale a lista de estornos.
  assert.equal(conferirObjeto('PAYMENT_PARTIALLY_REFUNDED', r, 'pay_1', pagamento({ status: 'RECEIVED', refunds: [{ value: 10 }] })).ok, true);
  assert.match(conferirObjeto('PAYMENT_PARTIALLY_REFUNDED', r, 'pay_1', pagamento({ status: 'RECEIVED', refunds: [] })).reason, /^state_mismatch/);
  // Valor não importa para revogar.
  assert.equal(conferirObjeto('PAYMENT_REFUNDED', r, 'pay_1', pagamento({ status: 'REFUNDED', value: 5 })).ok, true);
});

test('corpoDivergente: externalReference do corpo diferente do real', () => {
  const t = resolveTarget({ externalReference: EXT });
  assert.equal(corpoDivergente({ externalReference: EXT }, t), false);
  assert.equal(corpoDivergente({}, t), false);
  assert.equal(corpoDivergente(null, t), false);
  assert.equal(corpoDivergente({ externalReference: `${OUTRO}|pro|mensal` }, t), true);
  assert.equal(corpoDivergente({ externalReference: `${UID}|ilimitado|mensal` }, t), true);
  assert.equal(corpoDivergente({ externalReference: 'lixo' }, t), true);
});

test('linhaDaAcao: cliente e assinatura do objeto reconciliado; revogar zera a validade', () => {
  const agora = new Date('2026-12-11T12:00:00Z');
  const c = conferirObjeto('PAYMENT_CONFIRMED', regraDoEvento('PAYMENT_CONFIRMED'), 'pay_1', pagamento());
  assert.deepEqual(linhaDaAcao('conceder', c, agora), {
    user_id: UID, plan: 'pro', ciclo: 'mensal', status: 'active', asaas_customer_id: 'cus_1', asaas_subscription_id: 'sub_1', origem: 'asaas',
  });
  assert.deepEqual(linhaDaAcao('atraso', c, agora), { user_id: UID, status: 'past_due' });
  assert.deepEqual(linhaDaAcao('cancelar', c, agora), { user_id: UID, status: 'canceled' });
  assert.deepEqual(linhaDaAcao('revogar', c, agora), { user_id: UID, status: 'canceled', expires_at: '2026-12-11T12:00:00.000Z' });
});

test('novaValidade: soma ao período vigente; recomeça de hoje se já venceu', () => {
  const agora = new Date('2026-12-11T00:00:00Z');
  assert.equal(novaValidade('mensal', null, agora), '2027-01-10T00:00:00.000Z');
  assert.equal(novaValidade('mensal', '2026-12-20T00:00:00Z', agora), '2027-01-19T00:00:00.000Z');
  assert.equal(novaValidade('anual', '2026-12-01T00:00:00Z', agora), '2027-12-11T00:00:00.000Z');
  assert.equal(novaValidade('mensal', 'lixo', agora), '2027-01-10T00:00:00.000Z');
});

test('limparChave: tira espaços e aspas coladas do painel', () => {
  assert.equal(limparChave(' "$aact_prod_x" '), '$aact_prod_x');
  assert.equal(limparChave(undefined), '');
});
