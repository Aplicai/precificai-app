/**
 * Tour desktop final (112–113): Importar cardápio preso no skeleton, selos
 * "PRO" num teste grátis e, ao recarregar, o login.
 *
 * Causa: o auth-js emite SIGNED_OUT DENTRO da trava da sessão (_removeSession
 * chamado por um refresh que falhou) e ESPERA os callbacks do
 * onAuthStateChange. O callback do AuthContext chamava
 * supabase.auth.refreshSession()/getSession() — que pedem a mesma trava e
 * entram na fila ATRÁS da operação que está esperando o callback: deadlock.
 * Toda leitura seguinte (o supabase-js pega o token via getSession) ficava
 * presa para sempre; o usePlan (callback síncrono) já tinha zerado o plano
 * (selos PRO). Ao recarregar, a sessão já tinha sido apagada → login.
 *
 * Regra (documentação do Supabase): nada de chamada ao auth dentro do
 * callback. O callback devolve na hora e o trabalho roda depois, um evento
 * por vez, na ordem em que chegaram.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { foraDaTravaDoAuth } from '../src/utils/authRede.js';

const esperar = (ms = 5) => new Promise((r) => setTimeout(r, ms));

test('o callback volta na hora (sem promessa que o auth-js espere)', async () => {
  let chamou = null;
  const cb = foraDaTravaDoAuth(async (ev, s) => { chamou = [ev, s]; });
  const r = cb('SIGNED_OUT', null);
  assert.equal(r, undefined, 'nada para o auth-js esperar dentro da trava');
  assert.equal(chamou, null, 'ainda não rodou (roda depois que a trava solta)');
  await esperar();
  assert.deepEqual(chamou, ['SIGNED_OUT', null]);
});

test('simula a trava do auth-js: callback que chama o auth não trava mais', async () => {
  // Trava mínima como a do GoTrueClient: chamadas dentro da trava entram na fila.
  let fila = Promise.resolve();
  const comTrava = (fn) => { const r = fila.then(fn); fila = r.catch(() => {}); return r; };
  const handlers = [];
  const refreshSession = () => comTrava(async () => ({ data: { session: null }, error: null }));
  let terminou = false;
  handlers.push(foraDaTravaDoAuth(async () => { await refreshSession(); terminou = true; }));
  // _removeSession → _notifyAllSubscribers('SIGNED_OUT') dentro da trava, esperando os callbacks.
  const operacao = comTrava(async () => { await Promise.all(handlers.map((h) => h('SIGNED_OUT', null))); });
  const venceu = await Promise.race([operacao.then(() => 'ok'), esperar(200).then(() => 'travou')]);
  assert.equal(venceu, 'ok');
  await esperar(20);
  assert.equal(terminou, true);
});

test('eventos rodam um por vez, na ordem', async () => {
  const ordem = [];
  const cb = foraDaTravaDoAuth(async (ev) => {
    ordem.push(`inicio ${ev}`);
    await esperar(ev === 'SIGNED_OUT' ? 20 : 1);
    ordem.push(`fim ${ev}`);
  });
  cb('SIGNED_OUT');
  cb('SIGNED_IN');
  await esperar(60);
  assert.deepEqual(ordem, ['inicio SIGNED_OUT', 'fim SIGNED_OUT', 'inicio SIGNED_IN', 'fim SIGNED_IN']);
});

test('erro num evento não para os seguintes', async () => {
  const vistos = [];
  const orig = console.error; console.error = () => {};
  try {
    const cb = foraDaTravaDoAuth(async (ev) => { vistos.push(ev); if (ev === 'A') throw new Error('x'); });
    cb('A'); cb('B');
    await esperar(10);
  } finally { console.error = orig; }
  assert.deepEqual(vistos, ['A', 'B']);
});
