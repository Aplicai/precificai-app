/**
 * Testes — src/utils/somenteLeitura.js (trava de gravação do só leitura).
 */
import { test, beforeEach } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  registrarAcesso, estaSomenteLeitura, exigirEscrita, erroSeSomenteLeitura,
  onPedirAssinatura, pedirAssinatura, traduzirRecusaDoServidor, _resetarParaTeste,
} from '../src/utils/somenteLeitura.js';
import { isPlanRejection } from '../src/utils/planGate.js';

beforeEach(() => _resetarParaTeste());

test('sem registro (legado) nada é bloqueado', () => {
  assert.equal(estaSomenteLeitura(), false);
  assert.equal(exigirEscrita(), true);
  assert.equal(erroSeSomenteLeitura('INSERT INTO produtos (nome) VALUES (?)'), null);
});

test('no teste ou pago, grava normalmente', () => {
  registrarAcesso(() => ({ modo: 'teste', diasRestantes: 3 }));
  assert.equal(exigirEscrita(), true);
  assert.equal(erroSeSomenteLeitura('UPDATE produtos SET nome = ?'), null);
});

test('só leitura: bloqueia INSERT/UPDATE, libera DELETE e perfil, e pede assinatura', () => {
  registrarAcesso(() => ({ modo: 'leitura', motivo: 'teste_acabou' }));
  const pedidos = [];
  onPedirAssinatura((p) => pedidos.push(p));
  const e = erroSeSomenteLeitura('INSERT INTO produtos (nome) VALUES (?)');
  assert.ok(e);
  assert.equal(isPlanRejection(e), true);
  assert.match(e.message, /teste grátis acabou/);
  assert.equal(erroSeSomenteLeitura('DELETE FROM produtos WHERE id = ?'), null);
  assert.equal(erroSeSomenteLeitura('UPDATE perfil SET nome_negocio = ?'), null);
  assert.equal(pedidos.length, 1);
  assert.deepEqual(pedidos[0], { motivo: 'teste_acabou' });
});

test('exigirEscrita pede assinatura uma vez a cada 1,5 s', () => {
  registrarAcesso(() => ({ modo: 'leitura', motivo: 'pagamento_falhou' }));
  const pedidos = [];
  onPedirAssinatura((p) => pedidos.push(p));
  assert.equal(exigirEscrita(), false);
  assert.equal(exigirEscrita(), false);
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].motivo, 'pagamento_falhou');
  pedirAssinatura(Date.now() + 2000);
  assert.equal(pedidos.length, 2);
});

test('RPC de estoque: recusa 42501 do servidor vira erro do só leitura e abre a assinatura', () => {
  registrarAcesso(() => ({ modo: 'leitura', motivo: 'pagamento_falhou' }));
  const pedidos = [];
  onPedirAssinatura((p) => pedidos.push(p));
  const e = traduzirRecusaDoServidor({ code: '42501', message: 'somente_leitura' });
  assert.equal(e.somenteLeitura, true);
  assert.equal(isPlanRejection(e), true);
  assert.match(e.message, /pagamento não passou/);
  assert.equal(pedidos.length, 1);
  const outro = { code: 'P0001', message: 'Saldo insuficiente' };
  assert.equal(traduzirRecusaDoServidor(outro), outro);
  assert.equal(traduzirRecusaDoServidor(null), null);
});
