/**
 * Testes — taxas editáveis (teste da v4 no Android, 12/2026): as taxas só
 * mudavam de 5% em 5% (No cartão) e de 0,5% em 0,5% (maquininha, Pix).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  arredondarFracaoPerc, fmtPercEditavel, lerPercDigitado, percIncompleto, passoPerc,
} from '../src/utils/percentualEditavel.js';

test('fmtPercEditavel — vírgula, até 2 casas, sem zeros à direita', () => {
  assert.equal(fmtPercEditavel(0.0379), '3,79');
  assert.equal(fmtPercEditavel(0.035), '3,5');
  assert.equal(fmtPercEditavel(0.04), '4');
  assert.equal(fmtPercEditavel(0), '0');
  assert.equal(fmtPercEditavel(1), '100');
  assert.equal(fmtPercEditavel(0.037891), '3,79');
  assert.equal(fmtPercEditavel(0.0379, { sufixo: true }), '3,79%');
  assert.equal(fmtPercEditavel(null), '0');
  assert.equal(fmtPercEditavel(undefined, { sufixo: true }), '0%');
});

test('lerPercDigitado — PT-BR, ponto e % aceitos', () => {
  assert.equal(lerPercDigitado('3,79'), 0.0379);
  assert.equal(lerPercDigitado('3.79'), 0.0379);
  assert.equal(lerPercDigitado(' 3,79 % '), 0.0379);
  assert.equal(lerPercDigitado('4'), 0.04);
  assert.equal(lerPercDigitado('0'), 0);
  assert.equal(lerPercDigitado('3,'), 0.03);
});

test('lerPercDigitado — no máximo 2 casas no percentual', () => {
  assert.equal(lerPercDigitado('3,789'), 0.0379);
  assert.equal(lerPercDigitado('2,995'), 0.03);
});

test('lerPercDigitado — texto que não é número → null (o campo volta ao valor de antes)', () => {
  assert.equal(lerPercDigitado(''), null);
  assert.equal(lerPercDigitado('   '), null);
  assert.equal(lerPercDigitado('%'), null);
  assert.equal(lerPercDigitado('abc'), null);
  assert.equal(lerPercDigitado(','), null);
  assert.equal(lerPercDigitado(null), null);
});

test('lerPercDigitado — fora do limite encosta no limite', () => {
  assert.equal(lerPercDigitado('20', { max: 0.15 }), 0.15);
  assert.equal(lerPercDigitado('150'), 1);
  assert.equal(lerPercDigitado('-2'), 0);
  assert.equal(lerPercDigitado('8', { max: 0.05 }), 0.05);
  assert.equal(lerPercDigitado('4,5', { max: 0.05 }), 0.045);
});

test('percIncompleto — vírgula/ponto no fim é digitação em andamento', () => {
  assert.equal(percIncompleto('3,'), true);
  assert.equal(percIncompleto('3.'), true);
  assert.equal(percIncompleto('3,7'), false);
  assert.equal(percIncompleto(''), false);
  assert.equal(percIncompleto(null), false);
});

test('passoPerc — soma o passo sem encaixar na grade (3,79 + 0,5 = 4,29)', () => {
  assert.equal(passoPerc(0.0379, 0.005, { max: 0.15 }), 0.0429);
  assert.equal(passoPerc(0.0379, -0.005, { max: 0.15 }), 0.0329);
  assert.equal(passoPerc(0.035, 0.005, { max: 0.15 }), 0.04);
  assert.equal(passoPerc(0.33, 0.05), 0.38);
  assert.equal(fmtPercEditavel(passoPerc(0.0379, 0.005, { max: 0.15 })), '4,29');
});

test('passoPerc — segura nos limites', () => {
  assert.equal(passoPerc(0.002, -0.005, { max: 0.15 }), 0);
  assert.equal(passoPerc(0.148, 0.005, { max: 0.15 }), 0.15);
  assert.equal(passoPerc(0.98, 0.05), 1);
  assert.equal(passoPerc(undefined, 0.005), 0.005);
});

test('arredondarFracaoPerc — 4 casas da fração; lixo vira 0', () => {
  assert.equal(arredondarFracaoPerc(0.1 + 0.2), 0.3);
  assert.equal(arredondarFracaoPerc(0.03789), 0.0379);
  assert.equal(arredondarFracaoPerc('x'), 0);
});
