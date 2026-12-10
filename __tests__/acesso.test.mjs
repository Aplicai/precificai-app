/**
 * Testes — src/utils/acesso.js (teste grátis de 7 dias + só leitura).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { calcAcesso, textoDiasRestantes, mensagemSomenteLeitura, sqlBloqueadoNoSomenteLeitura } from '../src/utils/acesso.js';

const agora = new Date('2026-12-15T12:00:00-03:00');

test('pago ganha de tudo', () => {
  assert.equal(calcAcesso({ pago: true, testeAte: '2026-01-01T00:00:00Z', agora }).modo, 'pago');
});

test('sem a regra no servidor (testeAte undefined) = legado, sem bloqueio', () => {
  assert.equal(calcAcesso({ pago: false, testeAte: undefined, agora }).modo, 'legado');
});

test('no teste: dias restantes arredondam pra cima', () => {
  const a = calcAcesso({ pago: false, testeAte: '2026-12-18T03:00:00Z', agora });
  assert.equal(a.modo, 'teste');
  assert.equal(a.diasRestantes, 3);
  const b = calcAcesso({ pago: false, testeAte: new Date(agora.getTime() + 60_000).toISOString(), agora });
  assert.equal(b.diasRestantes, 1);
});

test('teste acabou = só leitura, motivo depende do status', () => {
  const a = calcAcesso({ pago: false, testeAte: '2026-12-10T00:00:00Z', status: 'active', agora });
  assert.deepEqual(a, { modo: 'leitura', motivo: 'teste_acabou' });
  const b = calcAcesso({ pago: false, testeAte: '2026-12-10T00:00:00Z', status: 'past_due', agora });
  assert.equal(b.motivo, 'pagamento_falhou');
  assert.equal(calcAcesso({ pago: false, testeAte: null, agora }).modo, 'leitura');
});

test('textos', () => {
  assert.equal(textoDiasRestantes(1), 'falta 1 dia');
  assert.equal(textoDiasRestantes(5), 'faltam 5 dias');
  assert.match(mensagemSomenteLeitura('pagamento_falhou'), /pagamento não passou/);
  assert.match(mensagemSomenteLeitura('teste_acabou'), /teste grátis acabou/);
  for (const t of [mensagemSomenteLeitura('x'), mensagemSomenteLeitura('pagamento_falhou')]) assert.doesNotMatch(t, /—/);
});

test('quais comandos o só leitura bloqueia', () => {
  assert.equal(sqlBloqueadoNoSomenteLeitura('INSERT INTO produtos (nome) VALUES (?)'), true);
  assert.equal(sqlBloqueadoNoSomenteLeitura('insert or ignore into categorias_produtos (nome) values (?)'), true);
  assert.equal(sqlBloqueadoNoSomenteLeitura('  UPDATE materias_primas SET valor_pago = ? WHERE id = ?'), true);
  assert.equal(sqlBloqueadoNoSomenteLeitura('UPDATE configuracao SET lucro_desejado = ?'), true);
  assert.equal(sqlBloqueadoNoSomenteLeitura('INSERT INTO configuracao (lucro_desejado) VALUES (?)'), false);
  assert.equal(sqlBloqueadoNoSomenteLeitura('UPDATE perfil SET nome_negocio = ?'), false);
  assert.equal(sqlBloqueadoNoSomenteLeitura('DELETE FROM produtos WHERE id = ?'), false);
  assert.equal(sqlBloqueadoNoSomenteLeitura('SELECT * FROM produtos'), false);
});
