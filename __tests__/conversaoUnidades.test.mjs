/**
 * Rodada 6 (G05): conversões de unidade (g, kg, mL, L, un) usadas na receita
 * base e no produto. Convenção do app: a quantidade usada fica na unidade do
 * próprio ingrediente; preco_por_kg é o preço de 1 kg, 1 L ou 1 un;
 * custo_por_kg da receita base é o custo de 1000 unidades-base (g, mL ou un).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  converterParaBase, converterDeBase, normalizarUnidade, getTipoUnidade,
  calcPrecoBase, calcCustoIngrediente, calcCustoPreparo, calcCustoPorKgPreparo,
  calcCustoTotalPreparo, calcCustoListaPreparo,
} from '../src/utils/calculations.js';

const perto = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('g ↔ kg e mL ↔ L na base', () => {
  assert.equal(converterParaBase(1, 'kg'), 1000);
  assert.equal(converterParaBase(395, 'g'), 395);
  assert.equal(converterDeBase(1500, 'kg'), 1.5);
  assert.equal(converterParaBase(1, 'L'), 1000);
  assert.equal(converterParaBase(250, 'mL'), 250);
  assert.equal(converterParaBase(250, 'ml'), 250); // minúsculo também
  assert.equal(converterDeBase(200, 'L'), 0.2);
  assert.equal(converterParaBase(12, 'un'), 12);
});

test('grafias antigas viram a unidade certa', () => {
  assert.equal(normalizarUnidade('ml'), 'mL');
  assert.equal(normalizarUnidade('Litros'), 'L');
  assert.equal(normalizarUnidade('l'), 'L');
  assert.equal(normalizarUnidade('Quilograma'), 'kg');
  assert.equal(normalizarUnidade('Gramas'), 'g');
  assert.equal(normalizarUnidade('Unidades'), 'un');
  assert.equal(getTipoUnidade('ml'), 'volume');
  assert.equal(getTipoUnidade('Litro'), 'volume');
  assert.equal(getTipoUnidade('kg'), 'peso');
  assert.equal(getTipoUnidade('un'), 'unidade');
  assert.equal(converterParaBase(2, 'Litros'), 2000);
});

test('preço do kg/L/un a partir da compra', () => {
  perto(calcPrecoBase(18.99, 1000, 'g'), 18.99); // 1000 g por R$ 18,99
  perto(calcPrecoBase(18.99, 1, 'kg'), 18.99); // mesmo pacote em kg
  perto(calcPrecoBase(24.95, 5, 'kg'), 4.99);
  perto(calcPrecoBase(5, 1, 'L'), 5); // leite 1 L
  perto(calcPrecoBase(5, 1000, 'mL'), 5); // mesmo leite em mL
  perto(calcPrecoBase(5, 1000, 'ml'), 5);
  perto(calcPrecoBase(18, 12, 'un'), 1.5); // dúzia de ovos
});

test('ingrediente em g ou kg: mesma conta qualquer que seja a unidade do cadastro', () => {
  // Leite condensado a R$ 18,99 o kg, 395 g na receita.
  const emG = calcCustoIngrediente(18.99, 395, 'g', 'g');
  const emKg = calcCustoIngrediente(18.99, 0.395, 'kg', 'kg');
  perto(emG, 18.99 * 0.395);
  perto(emKg, emG);
  // Cadastrado em kg e usado em g (quando a tela informa a unidade de uso).
  perto(calcCustoIngrediente(18.99, 395, 'kg', 'g'), emG);
});

test('ingrediente cadastrado em L e usado em mL', () => {
  // Leite a R$ 5,00 o litro; 200 mL na receita = R$ 1,00.
  perto(calcCustoIngrediente(5, 200, 'L', 'mL'), 1);
  perto(calcCustoIngrediente(5, 200, 'L', 'ml'), 1);
  // Na unidade do próprio ingrediente (como a receita base grava): 0,2 L.
  perto(calcCustoIngrediente(5, 0.2, 'L', 'L'), 1);
  // Cadastrado em mL e usado em L.
  perto(calcCustoIngrediente(5, 0.2, 'mL', 'L'), 1);
  // Custo de 1 unidade × quantidade (o que a tela da receita base faz) bate.
  const custoUnit = calcCustoIngrediente(5, 1, 'L', 'L');
  perto(custoUnit * 0.2, calcCustoIngrediente(5, 0.2, 'L', 'L'));
});

test('ingrediente em unidade: preço × quantidade, sem ×1000', () => {
  perto(calcCustoIngrediente(1.5, 3, 'un', 'un'), 4.5);
  perto(calcCustoIngrediente(1.5, 3, 'un', 'g'), 4.5); // unidade de uso não muda nada
  assert.equal(calcCustoIngrediente(1.5, 0, 'un', 'un'), 0);
});

test('receita base: custo por kg, por L e por unidade', () => {
  // Massa de brigadeiro: R$ 8,33 de ingredientes, rende 500 g.
  const porKg = calcCustoPorKgPreparo(8.33, 500, 'g');
  perto(porKg, 16.66);
  perto(calcCustoPorKgPreparo(8.33, 0.5, 'kg'), porKg); // rende 0,5 kg = 500 g
  perto(calcCustoTotalPreparo(porKg, 500, 'g'), 8.33);
  // Usada no produto: 25 g de massa.
  perto(calcCustoPreparo(porKg, 25, 'g'), 0.4165);
  // Calda: R$ 6,00, rende 1 L; 50 mL no produto.
  const porL = calcCustoPorKgPreparo(6, 1, 'L');
  perto(porL, 6);
  perto(calcCustoPorKgPreparo(6, 1000, 'mL'), porL);
  perto(calcCustoPreparo(porL, 50, 'mL'), 0.3);
  perto(calcCustoPreparo(porL, 50, 'ml'), 0.3);
  // Receita que rende 20 unidades: custo de cada uma.
  const porUn = calcCustoPorKgPreparo(8.33, 20, 'un');
  perto(calcCustoPreparo(porUn, 1, 'un'), 8.33 / 20);
  perto(calcCustoPreparo(porUn, 3, 'un'), (8.33 / 20) * 3);
  perto(calcCustoListaPreparo(porUn, 'un'), 8.33 / 20);
  perto(calcCustoListaPreparo(porKg, 'g'), 16.66);
});
