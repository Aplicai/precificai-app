/**
 * Testes — src/utils/saudacao.js (topo da Home).
 * Conta nova mostrava "Olá" solto, sem nome.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saudacaoHome } from '../src/utils/saudacao.js';

test('nome da pessoa primeiro; sem ele, o do negócio (tour v7 032)', () => {
  assert.equal(saudacaoHome({ nomeNegocio: 'Doces da Ana', user: { user_metadata: { full_name: 'Maria Silva' } } }), 'Olá, Maria');
  assert.equal(saudacaoHome({ nomeNegocio: 'Doces da Ana', user: { user_metadata: {} } }), 'Olá, Doces da Ana');
  assert.equal(saudacaoHome({ nomeNegocio: '  Doces da Ana ', exclamacao: true }), 'Olá, Doces da Ana!');
});

test('sem negócio: primeiro nome do login com Google', () => {
  assert.equal(saudacaoHome({ nomeNegocio: '', user: { user_metadata: { full_name: 'maria silva' } } }), 'Olá, Maria');
  assert.equal(saudacaoHome({ user: { user_metadata: { name: 'João' } } }), 'Olá, João');
});

test('sem nome nenhum: "Olá!", nunca o "Olá" pendurado', () => {
  assert.equal(saudacaoHome({}), 'Olá!');
  assert.equal(saudacaoHome({ nomeNegocio: '   ', user: { user_metadata: {} } }), 'Olá!');
  assert.equal(saudacaoHome({ user: { user_metadata: { full_name: 'maria@ex.com' } } }), 'Olá!');
  assert.equal(saudacaoHome(), 'Olá!');
});
