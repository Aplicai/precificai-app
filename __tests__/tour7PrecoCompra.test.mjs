// Tour 7 (F04–F10): o preço do ingrediente sai do "Comprei" + preço (+ sobra).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { precoDaCompra, quantidadeAproveitada, sobraMaiorQueCompra, deveAbrirPerda } from '../src/utils/compraSentence.js';

const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} ≠ ${b}`);

test('2 kg por R$ 18,99 → R$ 9,50 o kg', () => {
  perto(precoDaCompra({ quantidade: '2', unidade: 'kg', valor: 18.99 }), 9.495);
});

test('500 g por R$ 18,99 → R$ 37,98 o kg', () => {
  perto(precoDaCompra({ quantidade: '500', unidade: 'g', valor: '18,99' }), 37.98);
});

test('1,5 L por R$ 9,00 → R$ 6,00 o litro', () => {
  perto(precoDaCompra({ quantidade: '1,5', unidade: 'L', valor: 9 }), 6);
});

test('12 un por R$ 18,00 → R$ 1,50 a unidade (un ignora sobra)', () => {
  perto(precoDaCompra({ quantidade: '12', unidade: 'un', valor: 18, sobra: '6' }), 1.5);
});

test('sem perda marcada a sobra velha é ignorada (bug F04: 1000 escondido)', () => {
  perto(precoDaCompra({ quantidade: '2', unidade: 'kg', valor: 18.99, sobra: '1000', temPerda: false }), 9.495);
  perto(precoDaCompra({ quantidade: '500', unidade: 'g', valor: 18.99, sobra: '1000', temPerda: false }), 37.98);
});

test('com perda: 1 kg por R$ 10 com sobra 800 g → R$ 12,50 o kg', () => {
  perto(precoDaCompra({ quantidade: '1000', unidade: 'g', valor: 10, sobra: '800' }), 12.5);
});

test('sobra maior que o comprado não conta (limita ao comprado)', () => {
  assert.equal(quantidadeAproveitada('500', '1000'), 500);
  perto(precoDaCompra({ quantidade: '500', unidade: 'g', valor: 18.99, sobra: '1000' }), 37.98);
  assert.equal(sobraMaiorQueCompra('500', '1000'), true);
  assert.equal(sobraMaiorQueCompra('1000', '800'), false);
});

test('sobra vazia = 100% aproveitado; dados faltando → 0', () => {
  assert.equal(quantidadeAproveitada('2', ''), 2);
  assert.equal(precoDaCompra({ quantidade: '', unidade: 'kg', valor: 10 }), 0);
  assert.equal(precoDaCompra({ quantidade: '2', unidade: 'kg', valor: 0 }), 0);
});

test('ao reabrir, sobra ≥ comprado não marca "Tem perda?" (F10)', () => {
  assert.equal(deveAbrirPerda(500, 1000), false);
  assert.equal(deveAbrirPerda(1000, 800), true);
});
