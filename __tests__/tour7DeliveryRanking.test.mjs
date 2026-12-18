/**
 * Tour 7 — itens 5 (combos na Visão geral do Delivery), 6 (Ranking H55) e
 * 10 (partes da conta somam o preço: E03/H45).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { partesQueSomamOTotal } from '../src/utils/partesSomamPreco.js';
import { calcCustoComboDosItens } from '../src/utils/comboPricing.js';
import { classificarMatrizBCG, suavizarRankingBCG, explicarItemBCG, medianaMargemBCG } from '../src/utils/bcgClassify.js';

const soma = (xs) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

test('E03: 0,55 + 0,03 + 1,62 + 0,06 + 0,40 passa a somar 2,65 (lucro intacto)', () => {
  const partes = [
    { valor: 0.5515 }, { valor: 0.0275 }, { valor: 1.6249 }, { valor: 0.0564 }, { valor: 0.3967, fixo: true },
  ];
  const r = partesQueSomamOTotal(partes, 2.65);
  assert.equal(soma(r), 2.65);
  assert.equal(r[4], 0.4); // lucro não muda
  assert.equal(r[2], 1.61); // a maior parte absorve o centavo
});

test('H45: partes + lucro somam 3,86', () => {
  const partes = [
    { valor: 0.5867 }, { valor: 0.5515 }, { valor: 0.0275 }, { valor: 1.6249 }, { valor: 0.5 }, { valor: 0.5751, fixo: true },
  ];
  const r = partesQueSomamOTotal(partes, 3.86);
  assert.equal(soma(r), 3.86);
  assert.equal(r[5], 0.58);
});

test('partes que já somam não mudam; diferença grande não é escondida', () => {
  assert.deepEqual(partesQueSomamOTotal([{ valor: 1 }, { valor: 2 }], 3), [1, 2]);
  assert.deepEqual(partesQueSomamOTotal([{ valor: 1 }, { valor: 2 }], 5), [1, 2]);
  assert.deepEqual(partesQueSomamOTotal([], 3), []);
});

test('prejuízo (lucro negativo): custos + lucro = preço', () => {
  const r = partesQueSomamOTotal([{ valor: 1.005 }, { valor: 1.005 }, { valor: -0.0149, fixo: true }], 2);
  assert.equal(soma(r), 2);
  assert.equal(r[2], -0.01);
});

test('combo na Visão geral: custo dos itens por tipo (produto, insumo, embalagem)', () => {
  const custo = calcCustoComboDosItens({
    itens: [
      { tipo: 'produto', item_id: 1, quantidade: 3 },
      { tipo: 'produto', item_id: '2', quantidade: 2 },
      { tipo: 'embalagem', item_id: 9, quantidade: 1 },
      { tipo: 'materia_prima', item_id: 5, quantidade: 0.5 },
    ],
    custoProdutoPorId: { 1: 0.55, 2: 0.5 },
    embalagens: [{ id: 9, preco_unitario: 1.2 }],
    materias: [{ id: 5, preco_por_kg: 10, unidade_medida: 'kg' }],
  });
  assert.ok(Math.abs(custo - (1.65 + 1 + 1.2 + 5)) < 1e-9);
});

test('H55: 2 produtos com a mesma margem — nada de "tirar do cardápio"', () => {
  const items = suavizarRankingBCG(classificarMatrizBCG([
    { nome: 'Brigadeiro', precoVenda: 3.27, margemPerc: 79.2, qtdVendida: 120 },
    { nome: 'Beijinho', precoVenda: 2.65, margemPerc: 79.1, qtdVendida: 80 },
  ]));
  const beij = items.find((i) => i.nome === 'Beijinho');
  assert.equal(beij.suavizado, true);
  const txt = explicarItemBCG(beij, medianaMargemBCG(items));
  assert.doesNotMatch(txt, /tirar do cardápio/);
  assert.doesNotMatch(txt, /sobram/);
  assert.match(txt, /ingredientes e embalagem levam 21% do preço/);
});

test('H55: com 4+ produtos e margem baixa de verdade, "Repensar" continua', () => {
  const items = suavizarRankingBCG(classificarMatrizBCG([
    { nome: 'A', precoVenda: 10, margemPerc: 80, qtdVendida: 100 },
    { nome: 'B', precoVenda: 10, margemPerc: 70, qtdVendida: 90 },
    { nome: 'C', precoVenda: 10, margemPerc: 60, qtdVendida: 10 },
    { nome: 'D', precoVenda: 10, margemPerc: 40, qtdVendida: 5 },
  ]));
  const d = items.find((i) => i.nome === 'D');
  assert.equal(d.classificacao, 'Abacaxi');
  assert.notEqual(d.suavizado, true);
  assert.match(explicarItemBCG(d, medianaMargemBCG(items)), /tirar do cardápio/);
});
