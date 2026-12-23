/** Testes — supabase/functions/_shared/cotaEmail.ts (reserva para a confirmação de cadastro). */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { cotaRestante } from '../supabase/functions/_shared/cotaEmail.ts';

const banco = (resposta) => ({ rpc: async (nome) => { assert.equal(nome, 'email_cota_restante'); return resposta; } });

test('devolve o que ainda cabe hoje', async () => {
  assert.equal(await cotaRestante(banco({ data: 42, error: null })), 42);
  assert.equal(await cotaRestante(banco({ data: 0, error: null })), 0);
});

test('sem conseguir ler a cota, a campanha espera', async () => {
  const log = console.error; console.error = () => {};
  try {
    assert.equal(await cotaRestante(banco({ data: null, error: { message: 'caiu' } })), 0);
    assert.equal(await cotaRestante(banco({ data: null, error: null })), 0);
  } finally { console.error = log; }
});
