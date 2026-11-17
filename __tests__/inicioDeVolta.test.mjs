/**
 * Testes — início "de volta" (17/11/2026), src/utils/inicioDeVolta.js.
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/inicioDeVolta.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { ehVolta, exemploDeVolta, HORAS_PARA_VOLTA } from '../src/utils/inicioDeVolta.js';

const AGORA = Date.parse('2026-11-17T15:00:00Z');
const H = 3600 * 1000;

test('ehVolta: conta com mais de 24 h conta como volta', () => {
  assert.equal(HORAS_PARA_VOLTA, 24);
  assert.equal(ehVolta(new Date(AGORA - 25 * H).toISOString(), AGORA), true);
  assert.equal(ehVolta('2026-10-21T13:00:00Z', AGORA), true);
});

test('ehVolta: conta nova (mesmo dia) fica no cartão do 1º acesso', () => {
  assert.equal(ehVolta(new Date(AGORA - 2 * H).toISOString(), AGORA), false);
  assert.equal(ehVolta(new Date(AGORA - 24 * H).toISOString(), AGORA), false);
});

test('ehVolta: data ausente ou inválida → false', () => {
  assert.equal(ehVolta(null, AGORA), false);
  assert.equal(ehVolta(undefined, AGORA), false);
  assert.equal(ehVolta('', AGORA), false);
  assert.equal(ehVolta('não é data', AGORA), false);
});

test('exemploDeVolta: R$ 40 que rende 20, gastos 25% e lucro 15% → R$ 3,33', () => {
  const ex = exemploDeVolta();
  assert.equal(ex.custoReceita, 40);
  assert.equal(ex.rendimento, 20);
  assert.equal(ex.gastoMes, 2000);
  assert.equal(ex.vendaMes, 8000);
  assert.ok(Math.abs(ex.custoUnit - 2) < 1e-9);
  assert.ok(Math.abs(ex.preco - 2 / 0.6) < 0.005, `preço ${ex.preco}`);
  assert.ok(ex.preco > ex.custoUnit);
});

test('exemploDeVolta: cobrar custo + 25% (R$ 2,50) dá prejuízo no exemplo', () => {
  const ex = exemploDeVolta();
  assert.equal(ex.ingenuo, 2.5);
  assert.ok(ex.resultadoIngenuo < 0, `resultado ${ex.resultadoIngenuo}`);
  assert.ok(ex.ingenuo < ex.preco);
});
