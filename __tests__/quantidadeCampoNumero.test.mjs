/**
 * Testes — auditoria pré-Play (12/2026):
 *  - parseQuantidadeBR: "comprei 1.000 g" era lido como 1 g (preço 1000× maior).
 *  - CampoNumero: a vírgula sumia enquanto a pessoa digitava ("1,5" → 15).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  parseQuantidadeBR, parseQuantidadeBROrZero, parseDecimalBR,
} from '../src/utils/calculations.js';
import {
  lerNumeroCampo, formatarNumeroCampo, valorDoTextoCampo, mesmoNumeroCampo, textoDesatualizadoCampo,
} from '../src/utils/campoNumero.js';

test('parseQuantidadeBR — ponto seguido de 3 dígitos é milhar', () => {
  assert.equal(parseQuantidadeBR('1.000'), 1000);
  assert.equal(parseQuantidadeBR('5.000'), 5000);
  assert.equal(parseQuantidadeBR('12.500'), 12500);
  assert.equal(parseQuantidadeBR('1.000.000'), 1000000);
  assert.equal(parseQuantidadeBR('1.000,5'), 1000.5);
  assert.equal(parseQuantidadeBR('1.000,'), 1000);
  assert.equal(parseQuantidadeBR(' 2.500 '), 2500);
});

test('parseQuantidadeBR — decimais continuam decimais', () => {
  assert.equal(parseQuantidadeBR('1.5'), 1.5);
  assert.equal(parseQuantidadeBR('0.25'), 0.25);
  assert.equal(parseQuantidadeBR('0.500'), 0.5); // zero à esquerda não é milhar
  assert.equal(parseQuantidadeBR('1,5'), 1.5);
  assert.equal(parseQuantidadeBR('0,5'), 0.5);
  assert.equal(parseQuantidadeBR('2,125'), 2.125);
  assert.equal(parseQuantidadeBR('1.25'), 1.25);
  assert.equal(parseQuantidadeBR('1.2345'), 1.2345);
  assert.equal(parseQuantidadeBR('1,000.50'), 1000.5);
  assert.equal(parseQuantidadeBR('395'), 395);
  assert.equal(parseQuantidadeBR(8.145), 8.145); // número não é relido como texto
});

test('parseQuantidadeBR — inválido vira NaN; OrZero vira 0', () => {
  assert.ok(Number.isNaN(parseQuantidadeBR('')));
  assert.ok(Number.isNaN(parseQuantidadeBR(null)));
  assert.ok(Number.isNaN(parseQuantidadeBR(undefined)));
  assert.ok(Number.isNaN(parseQuantidadeBR('abc')));
  assert.ok(Number.isNaN(parseQuantidadeBR(NaN)));
  assert.equal(parseQuantidadeBROrZero('abc'), 0);
  assert.equal(parseQuantidadeBROrZero('1.000'), 1000);
});

test('parseDecimalBR não mudou (percentuais)', () => {
  assert.equal(parseDecimalBR('1.000'), 1);
  assert.equal(parseDecimalBR('3,2'), 3.2);
});

test('lerNumeroCampo — parser por tipo', () => {
  assert.equal(lerNumeroCampo('1.000', 'quantidade'), 1000);
  assert.equal(lerNumeroCampo('1.200', 'dinheiro'), 1200);
  assert.equal(lerNumeroCampo('5,50', 'dinheiro'), 5.5);
  assert.equal(lerNumeroCampo('3,2', 'percentual'), 3.2);
  assert.equal(lerNumeroCampo('1,5'), 1.5);
});

test('digitação com vírgula não perde o decimal (texto parcial)', () => {
  // "1," é um texto parcial válido: vale 1 e o campo segue mostrando "1,"
  assert.equal(valorDoTextoCampo('1,', 'quantidade'), 1);
  assert.equal(valorDoTextoCampo('1,5', 'quantidade'), 1.5);
  assert.equal(valorDoTextoCampo('0,', 'quantidade'), 0);
  assert.equal(valorDoTextoCampo('0,5', 'quantidade'), 0.5);
  assert.equal(valorDoTextoCampo('3,', 'percentual'), 3);
  assert.equal(valorDoTextoCampo('3,2', 'percentual'), 3.2);
  assert.equal(valorDoTextoCampo('5,5', 'dinheiro'), 5.5);
  // O pai recebe 1 depois de "1,": o texto NÃO é trocado (a vírgula fica)
  assert.equal(textoDesatualizadoCampo('1,', 1, 'quantidade'), false);
  assert.equal(textoDesatualizadoCampo('0,', 0, 'quantidade'), false);
  assert.equal(textoDesatualizadoCampo('5,50', 5.5, 'dinheiro'), false);
});

test('campo vazio usa o valor "vazio"; texto inválido não avisa o pai', () => {
  assert.equal(valorDoTextoCampo('', 'quantidade'), 0);
  assert.equal(valorDoTextoCampo('  ', 'quantidade', null), null);
  assert.ok(Number.isNaN(valorDoTextoCampo('abc', 'quantidade')));
  assert.equal(textoDesatualizadoCampo('', 0, 'quantidade'), false);
  assert.equal(textoDesatualizadoCampo('abc', 5, 'quantidade'), false);
  assert.equal(textoDesatualizadoCampo('', null, 'quantidade', null), false);
});

test('valor trocado por fora com o campo em foco → texto desatualizado', () => {
  assert.equal(textoDesatualizadoCampo('1,5', 2, 'quantidade'), true);
  assert.equal(textoDesatualizadoCampo('150', 100, 'percentual'), true);
  assert.equal(textoDesatualizadoCampo('', 3, 'quantidade', null), true);
});

test('formatarNumeroCampo — vírgula, sem ponto de milhar', () => {
  assert.equal(formatarNumeroCampo(1.5), '1,5');
  assert.equal(formatarNumeroCampo(1000), '1000');
  assert.equal(formatarNumeroCampo(0.25), '0,25');
  assert.equal(formatarNumeroCampo(0), '0');
  assert.equal(formatarNumeroCampo(0, 'percentual', { mostrarZero: false }), '');
  assert.equal(formatarNumeroCampo(3.2, 'percentual'), '3,2');
  assert.equal(formatarNumeroCampo(1 / 3), '0,3333');
  assert.equal(formatarNumeroCampo(5.5, 'dinheiro'), '5,50');
  assert.equal(formatarNumeroCampo(1200, 'dinheiro'), '1200,00');
  assert.equal(formatarNumeroCampo(null), '');
  assert.equal(formatarNumeroCampo(undefined), '');
  assert.equal(formatarNumeroCampo(NaN), '');
  assert.equal(formatarNumeroCampo('2.5'), '2,5'); // valor gravado como texto
});

test('formatar → ler devolve o mesmo número (ida e volta)', () => {
  for (const [n, tipo] of [[1.5, 'quantidade'], [1000, 'quantidade'], [1234.5, 'quantidade'],
    [3.2, 'percentual'], [27, 'percentual'], [5.5, 'dinheiro'], [1200, 'dinheiro']]) {
    assert.ok(mesmoNumeroCampo(lerNumeroCampo(formatarNumeroCampo(n, tipo), tipo), n), `${n} ${tipo}`);
  }
});
