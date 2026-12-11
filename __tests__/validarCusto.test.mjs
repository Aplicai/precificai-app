import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { validarValorCusto } from '../src/utils/validarCusto.js';

test('campo apagado/zerado não grava 0', () => {
  for (const v of [NaN, 0, -5, undefined, null]) {
    assert.equal(validarValorCusto(v, 'fixa').ok, false);
    assert.equal(validarValorCusto(v, 'variavel').ok, false);
  }
  assert.match(validarValorCusto(0, 'fixa').erro, /maior que zero/);
  assert.match(validarValorCusto(0, 'variavel').erro, /porcentagem/);
});

test('valor positivo passa', () => {
  assert.deepEqual(validarValorCusto(1200, 'fixa'), { ok: true, valor: 1200 });
  assert.deepEqual(validarValorCusto(4.5, 'variavel'), { ok: true, valor: 4.5 });
});

test('porcentagem de 100 ou mais é recusada', () => {
  assert.equal(validarValorCusto(100, 'variavel').ok, false);
  assert.equal(validarValorCusto(150, 'fixa').ok, true);
});
