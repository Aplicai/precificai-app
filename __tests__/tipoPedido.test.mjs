/**
 * Rodada 3 (17/12/2026): receita base × produto vendido (src/utils/tipoPedido.js)
 * e o `tipo` que a IA devolve (validarRespostaIA).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { classificarPedido, tipoFinal, FRASE_BASE } from '../src/utils/tipoPedido.js';
import { validarRespostaIA } from '../src/utils/montarReceita.js';

const tipo = (t) => classificarPedido(t).tipo;

test('receita base: massa, ganache, recheio, cobertura, calda, molho', () => {
  for (const t of [
    'Massa de brigadeiro', 'ganache', 'Ganache de chocolate meio amargo', 'Recheio de ninho',
    'massa de bolo de chocolate', 'Molho de tomate', 'Cobertura de chocolate', 'Calda de caramelo',
    'Massa de pizza', 'Creme de confeiteiro', 'Brigadeiro para rechear', 'Pão de ló', 'Chantilly',
  ]) {
    assert.deepEqual(classificarPedido(t), { tipo: 'base', certeza: 'alta' }, t);
  }
});

test('produto vendido: com tamanho, embalagem de venda ou nome de produto', () => {
  for (const t of ['Brigadeiro de 25 g', 'Bolo de pote 250 ml', 'Marmita 500 g', 'Fatia de bolo de cenoura']) {
    assert.deepEqual(classificarPedido(t), { tipo: 'produto', certeza: 'alta' }, t);
  }
  for (const t of ['Brigadeiro', 'Coxinha', 'Bolo de chocolate com recheio de ninho', 'Pizza de calabresa', 'Mousse de maracujá', 'Brigadeiro de colher']) {
    assert.equal(tipo(t), 'produto', t);
  }
  // Molho vendido em pote é produto.
  assert.equal(tipo('Molho de tomate caseiro pote 500 ml'), 'produto');
  assert.deepEqual(classificarPedido(''), { tipo: 'produto', certeza: 'baixa' });
});

test('base com peso (ex.: ganache 1 kg): base, mas sem certeza (a IA desempata)', () => {
  assert.deepEqual(classificarPedido('Ganache 1 kg'), { tipo: 'base', certeza: 'baixa' });
  assert.equal(tipoFinal(classificarPedido('Ganache 1 kg'), 'produto'), 'produto');
  assert.equal(tipoFinal(classificarPedido('Ganache 1 kg'), null), 'base');
});

test('tipoFinal: a IA decide o que a heurística não sabe; tamanho de venda manda', () => {
  assert.equal(tipoFinal(classificarPedido('Doce de leite cremoso'), 'base'), 'base');
  assert.equal(tipoFinal(classificarPedido('Doce de leite cremoso'), 'produto'), 'produto');
  assert.equal(tipoFinal(classificarPedido('Doce de leite cremoso'), undefined), 'produto');
  assert.equal(tipoFinal(classificarPedido('Brigadeiro de 25 g'), 'base'), 'produto');
  assert.equal(tipoFinal(classificarPedido('Massa de brigadeiro'), 'xyz'), 'base');
  assert.match(FRASE_BASE, /receita base, que vai dentro de outros produtos/);
});

test('validarRespostaIA guarda o tipo que a IA disse (base | produto | null)', () => {
  const ings = [{ nome: 'Leite condensado', quantidade: 395, unidade: 'g' }, { nome: 'Chocolate em pó', quantidade: 40, unidade: 'g' }];
  assert.equal(validarRespostaIA({ tipo: 'base', porcao: 'unidade', rende: 1, ingredientes: ings }, 'Massa de brigadeiro').tipo, 'base');
  assert.equal(validarRespostaIA({ tipo: 'produto', porcao: 'unidade', rende: 20, ingredientes: ings }, 'Brigadeiro').tipo, 'produto');
  assert.equal(validarRespostaIA({ porcao: 'unidade', rende: 20, ingredientes: ings }, 'Brigadeiro').tipo, null);
  assert.equal(validarRespostaIA({ tipo: 'outro', porcao: 'unidade', rende: 20, ingredientes: ings }, 'Brigadeiro').tipo, null);
});
