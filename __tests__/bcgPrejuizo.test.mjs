/**
 * Tour v5 (285): o Ranking chamava de "Mina de ouro" (Cavalo de Batalha, verde)
 * o Brigadeiro que dá prejuízo (ingredientes = 97% do preço). Produto com
 * prejuízo real (lucro por venda <= 0) vai sempre para "Repensar" (Abacaxi),
 * nunca para um grupo positivo, e não é suavizado para "Acompanhar".
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { classificarMatrizBCG, suavizarRankingBCG, explicarItemBCG, classeExibidaBCG, medianaMargemBCG } from '../src/utils/bcgClassify.js';

const base = [
  { nome: 'Bolo', precoVenda: 18.98, margemPerc: 75, margemVenda: 0.30, qtdVendida: 40 },
  { nome: 'Pudim', precoVenda: 10, margemPerc: 69, margemVenda: 0.25, qtdVendida: 60 },
  { nome: 'Brigadeiro', precoVenda: 0.5, margemPerc: 3, margemVenda: -0.63, qtdVendida: 100 },
  { nome: 'Torta', precoVenda: 30, margemPerc: 68, margemVenda: 0.2, qtdVendida: 50 },
];

test('produto com prejuízo que vende muito NÃO vira Mina de ouro: vira Repensar', () => {
  const r = classificarMatrizBCG(base);
  const b = r.find((p) => p.nome === 'Brigadeiro');
  assert.equal(b.classificacao, 'Abacaxi');
  assert.equal(b.prejuizo, true);
});

test('prejuízo com margem bruta alta (contas/taxas comem tudo) também é Repensar', () => {
  const itens = base.map((p) => (p.nome === 'Bolo' ? { ...p, margemVenda: -0.05 } : p));
  const r = classificarMatrizBCG(itens);
  assert.equal(r.find((p) => p.nome === 'Bolo').classificacao, 'Abacaxi');
});

test('margem bruta zero ou negativa sem margemVenda conhecida é Repensar', () => {
  const itens = base.map((p) => (p.nome === 'Brigadeiro' ? { ...p, margemVenda: null, margemPerc: -4 } : p));
  const r = classificarMatrizBCG(itens);
  assert.equal(r.find((p) => p.nome === 'Brigadeiro').classificacao, 'Abacaxi');
});

test('produto com prejuízo não é suavizado para Acompanhar, mesmo com poucos produtos', () => {
  const dois = [base[0], base[2]];
  const r = suavizarRankingBCG(classificarMatrizBCG(dois));
  const b = r.find((p) => p.nome === 'Brigadeiro');
  assert.equal(classeExibidaBCG(b), 'Abacaxi');
});

test('texto do produto com prejuízo fala do prejuízo, sem "vendeu bem … continue"', () => {
  const r = classificarMatrizBCG(base);
  const b = r.find((p) => p.nome === 'Brigadeiro');
  const txt = explicarItemBCG(b, medianaMargemBCG(r));
  assert.match(txt, /prejuízo/i);
  assert.doesNotMatch(txt, /Continue investindo/);
});

test('produtos com lucro continuam com a classificação de antes', () => {
  const r = classificarMatrizBCG(base);
  assert.notEqual(r.find((p) => p.nome === 'Pudim').classificacao, 'Abacaxi');
  assert.equal(r.find((p) => p.nome === 'Pudim').prejuizo, undefined);
});

test('prejuízo sem venda anotada aparece em Repensar (não some em "Sem vendas")', () => {
  const itens = base.map((p) => (p.nome === 'Brigadeiro' ? { ...p, qtdVendida: 0 } : p));
  const b = suavizarRankingBCG(classificarMatrizBCG(itens)).find((p) => p.nome === 'Brigadeiro');
  assert.equal(classeExibidaBCG(b), 'Abacaxi');
  assert.match(explicarItemBCG(b, 30), /^Cada venda dá prejuízo/);
});
