/**
 * Tour 13 (F09b): trocar g → kg no editor de ingrediente converte o "Comprei".
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { converterCompraNaTroca } from '../src/utils/trocaUnidadeCompra.js';
import { calcPrecoBase, parseQuantidadeBR, parseMoneyBR } from '../src/utils/calculations.js';

test('1000 g → 1 kg; 1 kg → 1000 g', () => {
  assert.equal(converterCompraNaTroca({ quantidade_bruta: '1000' }, 'g', 'kg').quantidade_bruta, '1');
  assert.equal(converterCompraNaTroca({ quantidade_bruta: '1.000' }, 'g', 'kg').quantidade_bruta, '1');
  assert.equal(converterCompraNaTroca({ quantidade_bruta: '1' }, 'kg', 'g').quantidade_bruta, '1000');
  assert.equal(converterCompraNaTroca({ quantidade_bruta: '395' }, 'g', 'kg').quantidade_bruta, '0,395');
  assert.equal(converterCompraNaTroca({ quantidade_bruta: '0,5' }, 'L', 'mL').quantidade_bruta, '500');
});

test('a sobra (líquida) também converte', () => {
  const r = converterCompraNaTroca({ quantidade_bruta: '1000', quantidade_liquida: '800' }, 'g', 'kg');
  assert.equal(r.quantidade_liquida, '0,8');
  assert.equal(r.convertido, true);
});

test('preço por kg continua o mesmo depois da troca', () => {
  const valor = parseMoneyBR('18,99');
  const antes = calcPrecoBase(valor, parseQuantidadeBR('1000'), 'g');
  const r = converterCompraNaTroca({ quantidade_bruta: '1000' }, 'g', 'kg');
  const depois = calcPrecoBase(valor, parseQuantidadeBR(r.quantidade_bruta), 'kg');
  assert.ok(Math.abs(antes - depois) < 1e-9, `${antes} vs ${depois}`);
  assert.ok(Math.abs(depois - 18.99) < 1e-9);
});

test('entre famílias, mesma unidade ou campo vazio: não mexe', () => {
  assert.deepEqual(converterCompraNaTroca({ quantidade_bruta: '1000' }, 'g', 'un'), { quantidade_bruta: '1000', convertido: false });
  assert.equal(converterCompraNaTroca({ quantidade_bruta: '1000' }, 'kg', 'kg').convertido, false);
  assert.equal(converterCompraNaTroca({ quantidade_bruta: '' }, 'g', 'kg').quantidade_bruta, '');
  assert.equal(converterCompraNaTroca({ quantidade_bruta: 'abc' }, 'g', 'kg').quantidade_bruta, 'abc');
});
