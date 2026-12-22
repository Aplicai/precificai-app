/**
 * Tour v5 (184): o pedido de permissão de notificações do Android aparecia no
 * meio do salvar de um produto, sem explicação. Agora o app explica antes
 * (convite próprio) e só depois o sistema pergunta; nunca durante o salvar.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { decidirConvitePush, CONVITE_NOTIFICACOES, ATRASO_CONVITE_PUSH_MS } from '../src/utils/pushConvite.js';

test('já perguntado: pula', () => {
  assert.equal(decidirConvitePush({ jaPerguntado: true, status: 'undetermined', canAskAgain: true }), 'pular');
});

test('permissão já dada: registra sem perguntar nada', () => {
  assert.equal(decidirConvitePush({ jaPerguntado: false, status: 'granted' }), 'registrar');
});

test('sistema não deixa perguntar de novo: pula (sem convite inútil)', () => {
  assert.equal(decidirConvitePush({ jaPerguntado: false, status: 'denied', canAskAgain: false }), 'pular');
});

test('ainda não perguntado: convite do app primeiro', () => {
  assert.equal(decidirConvitePush({ jaPerguntado: false, status: 'undetermined', canAskAgain: true }), 'convidar');
});

test('comemoração na tela: espera outra hora (não marca como perguntado)', () => {
  assert.equal(decidirConvitePush({ jaPerguntado: false, status: 'undetermined', canAskAgain: true, ocupado: true }), 'depois');
});

test('sem status conhecido: pula (não arrisca pedir no escuro)', () => {
  assert.equal(decidirConvitePush({ jaPerguntado: false, status: null }), 'pular');
});

test('texto do convite em PT-BR simples, com sim e não', () => {
  assert.match(CONVITE_NOTIFICACOES.titulo, /lembretes/i);
  assert.ok(CONVITE_NOTIFICACOES.mensagem.length > 20);
  assert.ok(CONVITE_NOTIFICACOES.sim && CONVITE_NOTIFICACOES.nao);
  assert.ok(ATRASO_CONVITE_PUSH_MS >= 800);
});
