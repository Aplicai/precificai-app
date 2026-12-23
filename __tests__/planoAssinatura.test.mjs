/**
 * Tour 13 (H36): conta nova (subscriptions plan='free', active, sem validade)
 * aparecia como "Plano Pro — Acesso vitalício". Regra pura do plano + cache por conta.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  planoPagoDaAssinatura, decidirPlano, planoEfetivo, serializarCache, lerCache,
} from '../src/utils/planoAssinatura.js';
import { calcAcesso } from '../src/utils/acesso.js';

const agora = new Date('2026-12-19T12:00:00-03:00');
const futuro = '2027-01-19T12:00:00Z';
const passado = '2026-12-01T12:00:00Z';
const testeAte = '2026-12-26T12:00:00Z';

test('free + active + sem validade NUNCA é pago', () => {
  const sub = { plan: 'free', status: 'active', expires_at: null, origem: null };
  assert.equal(planoPagoDaAssinatura(sub, agora), 'free');
  for (const status of ['active', 'past_due', 'canceled', 'trialing', null]) {
    assert.equal(planoPagoDaAssinatura({ ...sub, status }, agora), 'free');
  }
});

test('free/active/null com teste no servidor → teste (pro efetivo), não pagante', () => {
  const r = decidirPlano({ sub: { plan: 'free', status: 'active', expires_at: null }, acesso: { pago: false, testeAte }, agora });
  assert.equal(r.pago, false);
  assert.equal(r.pagoPlano, 'free');
  assert.equal(r.plano, 'pro');
  assert.equal(calcAcesso({ pago: r.pago, testeAte: r.testeAte, status: 'active', agora }).modo, 'teste');
});

test('free/active/null com teste vencido → grátis / só leitura', () => {
  const r = decidirPlano({ sub: { plan: 'free', status: 'active', expires_at: null }, acesso: { pago: false, testeAte: passado }, agora });
  assert.equal(r.plano, 'free');
  assert.equal(r.pago, false);
  assert.equal(calcAcesso({ pago: r.pago, testeAte: r.testeAte, agora }).modo, 'leitura');
});

test('free/active/null sem resposta do meu_acesso → grátis (nunca promove)', () => {
  const r = decidirPlano({ sub: { plan: 'free', status: 'active', expires_at: null }, acesso: undefined, testeAteAnterior: undefined, agora });
  assert.equal(r.plano, 'free');
  assert.equal(r.pago, false);
});

test('sem resposta do meu_acesso mantém o último teste conhecido desta conta', () => {
  const r = decidirPlano({ sub: null, acesso: undefined, testeAteAnterior: testeAte, agora });
  assert.equal(r.plano, 'pro');
  assert.equal(r.pago, false);
});

test('pro com validade no futuro → pro pago', () => {
  const r = decidirPlano({ sub: { plan: 'pro', status: 'active', expires_at: futuro }, acesso: { pago: true, testeAte }, agora });
  assert.deepEqual([r.plano, r.pago], ['pro', true]);
  assert.equal(planoPagoDaAssinatura({ plan: 'pro', status: 'past_due', expires_at: futuro }, agora), 'pro');
  assert.equal(planoPagoDaAssinatura({ plan: 'pro', status: 'canceled', expires_at: futuro }, agora), 'pro');
});

test('pro vencido → grátis', () => {
  assert.equal(planoPagoDaAssinatura({ plan: 'pro', status: 'active', expires_at: passado }, agora), 'free');
  assert.equal(planoPagoDaAssinatura({ plan: 'pro', status: 'canceled', expires_at: passado }, agora), 'free');
  assert.equal(planoPagoDaAssinatura({ plan: 'pro', status: 'canceled', expires_at: null }, agora), 'free');
  const r = decidirPlano({ sub: { plan: 'pro', status: 'active', expires_at: passado }, acesso: { pago: false, testeAte: passado }, agora });
  assert.deepEqual([r.plano, r.pago], ['free', false]);
});

test('pro ativo sem validade = sem prazo (igual a tem_plano_pago no servidor)', () => {
  assert.equal(planoPagoDaAssinatura({ plan: 'pro', status: 'active', expires_at: null }, agora), 'pro');
});

test('cache: só vale para a mesma conta e no formato novo', () => {
  const raw = serializarCache({ userId: 'A', pagoPlano: 'pro', pago: true, testeAte, at: 1 });
  assert.equal(lerCache(raw, 'A').pagoPlano, 'pro');
  assert.equal(lerCache(raw, 'B'), null, 'troca de conta descarta o cache da anterior');
  assert.equal(lerCache(raw, null), null);
  // Formato antigo (plano efetivo sem dono) — era a origem do "Pro vitalício".
  assert.equal(lerCache(JSON.stringify({ plan: 'pro', at: Date.now() }), 'A'), null);
  assert.equal(lerCache('pro', 'A'), null);
});

test('cache do teste grátis volta como teste, não como pagante', () => {
  const raw = serializarCache({ userId: 'A', pagoPlano: 'free', pago: false, testeAte, at: 1 });
  const c = lerCache(raw, 'A');
  assert.equal(planoEfetivo(c, agora), 'pro');
  assert.equal(calcAcesso({ pago: c.pago, testeAte: c.testeAte, agora }).modo, 'teste');
});

// Tour desktop final (112): selos "PRO" no menu de uma conta em teste grátis
// quando a sessão caiu (o plano voltou a 'free' por falta de leitura). O selo
// só aparece quando o plano é CONHECIDO (servidor ou cache válido desta conta).
import { mostrarSeloPro } from '../src/utils/planoAssinatura.js';

test('selo PRO só com plano conhecido e sem o recurso', () => {
  assert.equal(mostrarSeloPro({ temFeature: true, temRecurso: false, planoConhecido: true }), true);
  assert.equal(mostrarSeloPro({ temFeature: true, temRecurso: true, planoConhecido: true }), false);
  // Plano desconhecido (carregando, erro, sessão caindo): sem selo.
  assert.equal(mostrarSeloPro({ temFeature: true, temRecurso: false, planoConhecido: false }), false);
  // Item sem recurso pago: nunca.
  assert.equal(mostrarSeloPro({ temFeature: false, temRecurso: false, planoConhecido: true }), false);
});
