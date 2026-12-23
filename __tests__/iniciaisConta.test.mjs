/**
 * Tour v6 (094): o avatar do topo mostrava "PR" (2 letras do e-mail) e o do
 * Perfil "D" (1ª letra do negócio). Uma fonte só: a 1ª letra do nome do
 * negócio; sem nome, a 1ª letra do e-mail.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { inicialDaConta } = await import('../src/utils/iniciaisConta.js');

test('nome do negócio manda', () => {
  assert.equal(inicialDaConta({ nomeNegocio: 'Doces da Ana', email: 'precificai@x.com' }), 'D');
  assert.equal(inicialDaConta({ nomeNegocio: '  ébano doces ', email: 'a@b.c' }), 'É');
});

test('sem nome: 1ª letra do e-mail', () => {
  assert.equal(inicialDaConta({ nomeNegocio: '', email: 'precificai@x.com' }), 'P');
  assert.equal(inicialDaConta({ nomeNegocio: null, email: 'zé@x.com' }), 'Z');
});

test('sem nada: null (a tela mostra o ícone neutro)', () => {
  assert.equal(inicialDaConta({}), null);
  assert.equal(inicialDaConta(), null);
});
