/**
 * Testes — src/utils/pagamentoFalhou.js
 * Aviso "seu pagamento não passou" para assinaturas past_due.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { calcPagamentoFalhou, devePopup, diaLocal, textosPagamentoFalhou } from '../src/utils/pagamentoFalhou.js';

const agora = new Date('2026-12-10T12:00:00-03:00');

test('só avisa past_due', () => {
  for (const status of ['active', 'canceled', null, undefined, 'free']) {
    assert.equal(calcPagamentoFalhou({ status, expiresAt: '2026-11-28T00:00:00Z', agora }), null);
  }
});

test('past_due já vencido = expirou', () => {
  const r = calcPagamentoFalhou({ status: 'past_due', expiresAt: '2026-11-28T15:00:00Z', agora });
  assert.equal(r.expirou, true);
});

test('past_due ainda na validade = não expirou', () => {
  const r = calcPagamentoFalhou({ status: 'past_due', expiresAt: '2026-12-20T15:00:00Z', agora });
  assert.equal(r.expirou, false);
  assert.ok(r.venceEm instanceof Date);
});

test('past_due sem validade (vitalício) ou data inválida não expira', () => {
  assert.equal(calcPagamentoFalhou({ status: 'past_due', expiresAt: null, agora }).expirou, false);
  assert.equal(calcPagamentoFalhou({ status: 'past_due', expiresAt: 'lixo', agora }).expirou, false);
});

test('popup uma vez por dia', () => {
  assert.equal(devePopup(null, agora), true);
  assert.equal(devePopup(diaLocal(agora), agora), false);
  assert.equal(devePopup('2026-12-09', agora), true);
});

test('textos: grátis x ainda no Pro, sem travessão', () => {
  const a = textosPagamentoFalhou({ expirou: true, venc: '28/11/2026' });
  assert.match(a.faixa, /só para leitura/);
  assert.match(a.mensagem, /continuam salvos/);
  const b = textosPagamentoFalhou({ expirou: false, venc: '20/12/2026' });
  assert.match(b.faixa, /até 20\/12\/2026/);
  for (const t of [a, b]) assert.doesNotMatch(t.faixa + t.titulo + t.mensagem, /—/);
});
