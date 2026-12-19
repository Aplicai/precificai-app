/**
 * Testes da classificação da Matriz BCG (ranking de produtos).
 *
 * Roda via Node 18+ test runner: `node --test __tests__/`.
 * Não requer Jest nem React Native.
 *
 * Cobre o bug reportado pela mbcafeteria (sessão atual): vendas cadastradas no
 * mês de referência NÃO eram refletidas no ranking (apareciam 0 un) porque a
 * classificação lia o mês errado. O contrato agora é: classificar por
 * `qtdVendida` (mês de referência = o que o usuário digita e vê).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { classificarMatrizBCG, median, medianaMargemBCG, nivelMargemBCG } from '../src/utils/bcgClassify.js';

const byName = (arr) => Object.fromEntries(arr.map((p) => [p.nome, p.classificacao]));

// ─────────────────────────────────────────────────────────────────────
// Regressão do bug: vendas no mês de referência DEVEM contar no ranking
// ─────────────────────────────────────────────────────────────────────
test('produto com vendas no mês de referência + margem alta → Estrela', () => {
  // Cenário estilo mbcafeteria: ela cadastrou vendas (qtdVendida) e o produto
  // de margem alta e muita venda tem que ser Estrela — não Abacaxi/Repensar.
  const items = [
    { nome: 'Croissant', precoVenda: 25, margemPerc: 70, qtdVendida: 120 }, // alta margem, alta venda
    { nome: 'Espresso', precoVenda: 6, margemPerc: 80, qtdVendida: 10 },    // alta margem, baixa venda
    { nome: 'Soda', precoVenda: 12, margemPerc: 15, qtdVendida: 90 },       // baixa margem, alta venda
    { nome: 'Quiche', precoVenda: 15, margemPerc: 12, qtdVendida: 5 },      // baixa margem, baixa venda
  ];
  const r = byName(classificarMatrizBCG(items));
  assert.equal(r['Croissant'], 'Estrela');
  assert.equal(r['Soda'], 'Cavalo de Batalha');
  assert.equal(r['Espresso'], 'Quebra-Cabeça');
  assert.equal(r['Quiche'], 'Abacaxi');
});

test('o ranking NÃO pode ignorar qtdVendida (guarda contra o off-by-one de mês)', () => {
  // Se a classificação lesse outro campo (ex.: o antigo qtdVendidaRanking),
  // todos cairiam em baixa venda e nenhum seria Estrela. Aqui garantimos que
  // existir venda em qtdVendida produz ao menos uma "alta venda".
  const items = [
    { nome: 'A', precoVenda: 10, margemPerc: 60, qtdVendida: 100 },
    { nome: 'B', precoVenda: 10, margemPerc: 60, qtdVendida: 1 },
  ];
  const r = classificarMatrizBCG(items);
  const temAltaVenda = r.some((p) => p.classificacao === 'Estrela' || p.classificacao === 'Cavalo de Batalha');
  assert.equal(temAltaVenda, true);
});

// ─────────────────────────────────────────────────────────────────────
// Casos de borda
// ─────────────────────────────────────────────────────────────────────
test('menos de 2 produtos com preço → todos Quebra-Cabeça (sem base p/ mediana)', () => {
  const items = [
    { nome: 'Único', precoVenda: 20, margemPerc: 50, qtdVendida: 10 },
    { nome: 'SemPreco', precoVenda: 0, margemPerc: 0, qtdVendida: 0 },
  ];
  const r = byName(classificarMatrizBCG(items));
  assert.equal(r['Único'], 'Quebra-Cabeça');
});

test('ninguém com venda → ninguém é Estrela/Cavalo (classifica só por margem)', () => {
  const items = [
    { nome: 'X', precoVenda: 10, margemPerc: 70, qtdVendida: 0 },
    { nome: 'Y', precoVenda: 10, margemPerc: 20, qtdVendida: 0 },
  ];
  const r = classificarMatrizBCG(items);
  const algumAltaVenda = r.some((p) => ['Estrela', 'Cavalo de Batalha'].includes(p.classificacao));
  assert.equal(algumAltaVenda, false);
});

test('empate na mediana de vendas conta como BAIXA venda (> estrito)', () => {
  // vendas: 2,2,2,8 → mediana 2. Só o 8 é "alta venda".
  const items = [
    { nome: 'a', precoVenda: 10, margemPerc: 90, qtdVendida: 2 },
    { nome: 'b', precoVenda: 10, margemPerc: 90, qtdVendida: 2 },
    { nome: 'c', precoVenda: 10, margemPerc: 90, qtdVendida: 2 },
    { nome: 'd', precoVenda: 10, margemPerc: 90, qtdVendida: 8 },
  ];
  const r = classificarMatrizBCG(items);
  const estrelas = r.filter((p) => p.classificacao === 'Estrela').length;
  assert.equal(estrelas, 1); // só o 'd'
});

test('median: pares e ímpares', () => {
  assert.equal(median([2, 2, 2, 8]), 2);
  assert.equal(median([1, 3, 5]), 3);
  assert.equal(median([]), 0);
});

test('cor da margem segue a mesma régua da classificação (mediana), não um limite absoluto', () => {
  const items = [
    { nome: 'A', precoVenda: 10, margemPerc: 48, qtdVendida: 30 },
    { nome: 'B', precoVenda: 10, margemPerc: 56, qtdVendida: 30 },
    { nome: 'C', precoVenda: 10, margemPerc: 70, qtdVendida: 1 },
    { nome: 'Sem preço', precoVenda: 0, margemPerc: -100, qtdVendida: 0 },
  ];
  const med = medianaMargemBCG(items);
  assert.equal(med, 56);
  const cls = byName(classificarMatrizBCG(items));
  // 48% abaixo da mediana → classe de margem baixa E nível 'baixa' (antes: selo verde)
  assert.equal(cls.A, 'Abacaxi');
  assert.equal(nivelMargemBCG(48, med), 'baixa');
  assert.equal(nivelMargemBCG(56, med), 'alta');
  assert.equal(nivelMargemBCG(-5, med), 'negativa');
});

// ─────────────────────────────────────────────────────────────────────
// 17/12/2026 — produto sem venda e textos do ranking
// ─────────────────────────────────────────────────────────────────────
import { classeExibidaBCG, contarClassesBCG, explicarItemBCG, SEM_VENDAS } from '../src/utils/bcgClassify.js';

test('produto com preço e sem venda anotada aparece como "Sem vendas", nunca "Repensar"', () => {
  const items = classificarMatrizBCG([
    { nome: 'Bolo', precoVenda: 30, margemPerc: 80.6, qtdVendida: 0 },
    { nome: 'Torta', precoVenda: 40, margemPerc: 81.4, qtdVendida: 0 },
  ]);
  const bolo = items.find((p) => p.nome === 'Bolo');
  assert.equal(classeExibidaBCG(bolo), SEM_VENDAS);
  const txt = explicarItemBCG(bolo, medianaMargemBCG(items));
  assert.match(txt, /Nenhuma venda anotada/);
  assert.doesNotMatch(txt, /tirar do cardápio|retirar/);
  const c = contarClassesBCG(items);
  assert.equal(c[SEM_VENDAS], 2);
  assert.equal(c['Abacaxi'], 0);
});

test('texto compara com a média arredondada (sem "81% abaixo da típica (81%)")', () => {
  const item = { precoVenda: 10, margemPerc: 80.6, qtdVendida: 3, classificacao: 'Abacaxi' };
  const txt = explicarItemBCG(item, 81.2);
  // Tour 7 (H55): fala do que ingredientes e embalagem LEVAM do preço (19%).
  assert.match(txt, /igual à média dos seus produtos \(19%\)/);
  assert.doesNotMatch(txt, /abaixo|mais que/);
  assert.match(txt, /ingredientes e embalagem levam 19% do preço/);
});

test('texto de cada grupo com vendas', () => {
  assert.match(explicarItemBCG({ precoVenda: 10, margemPerc: 70, qtdVendida: 50, classificacao: 'Estrela' }, 60), /levam 30% do preço, menos que a média dos seus produtos \(40%\)/);
  assert.match(explicarItemBCG({ precoVenda: 10, margemPerc: 40, qtdVendida: 50, classificacao: 'Cavalo de Batalha' }, 60), /mais que a média/);
  assert.match(explicarItemBCG({ precoVenda: 10, margemPerc: 70, qtdVendida: 1, classificacao: 'Quebra-Cabeça' }, 60), /Divulgue mais/);
});

import { suavizarRankingBCG, ACOMPANHAR } from '../src/utils/bcgClassify.js';

test('Tour 8 (H35): resumo conta "Acompanhar" igual à lista (não "Repensar")', () => {
  const items = suavizarRankingBCG(classificarMatrizBCG([
    { nome: 'Brigadeiro', precoVenda: 3.27, margemPerc: 79.2, qtdVendida: 120 },
    { nome: 'Beijinho', precoVenda: 2.65, margemPerc: 79.1, qtdVendida: 80 },
    { nome: 'Bolo', precoVenda: 30, margemPerc: 90, qtdVendida: 0 },
  ]));
  const beij = items.find((p) => p.nome === 'Beijinho');
  assert.equal(beij.suavizado, true);
  assert.equal(classeExibidaBCG(beij), ACOMPANHAR);
  const c = contarClassesBCG(items);
  assert.equal(c['Abacaxi'], 0);
  // Tour 11 (H33): 2 vendidos com a margem praticamente igual → os dois "Acompanhar".
  assert.equal(c[ACOMPANHAR], 2);
  assert.equal(c[SEM_VENDAS], 1);
  // soma do resumo = itens com preço
  assert.equal(Object.values(c).reduce((a, n) => a + n, 0), 3);
});

// ── Tour 11 (H33/H33c): Brigadeiro (mais vendido, sobra mais) não é "Mina de ouro" ──
test('Tour 11 (H33): Brigadeiro 120/0,49 e Beijinho 80/0,40 com combo sem venda → ambos Acompanhar', () => {
  const brig = { nome: 'Brigadeiro', precoVenda: 0.62, custoUnitario: 0.13, margemPerc: 79.1, qtdVendida: 120 };
  const beij = { nome: 'Beijinho', precoVenda: 0.51, custoUnitario: 0.11, margemPerc: 78.9, qtdVendida: 80 };
  // Combo sem venda com margem que caía entre os dois e invertia o eixo.
  const kit = { nome: 'Kit Festa (Combo)', precoVenda: 9.28, margemPerc: 79.0, qtdVendida: 0, isCombo: true };
  for (const kitM of [79.0, 79.15, 85, 60]) {
    const items = suavizarRankingBCG(classificarMatrizBCG([brig, beij, { ...kit, margemPerc: kitM }]));
    const b = items.find((p) => p.nome === 'Brigadeiro');
    const j = items.find((p) => p.nome === 'Beijinho');
    assert.notEqual(b.classificacao, 'Cavalo de Batalha', `kit ${kitM}`);
    assert.equal(classeExibidaBCG(b), ACOMPANHAR, `kit ${kitM}`);
    assert.equal(classeExibidaBCG(j), ACOMPANHAR, `kit ${kitM}`);
    const c = contarClassesBCG(items);
    assert.deepEqual([c['Estrela'], c['Cavalo de Batalha'], c['Quebra-Cabeça'], c['Abacaxi'], c[ACOMPANHAR], c[SEM_VENDAS]], [0, 0, 0, 0, 2, 1]);
    const med = medianaMargemBCG(items);
    const tb = explicarItemBCG(b, med);
    assert.match(tb, /^Vendeu mais que os outros \(120 un/);
    assert.doesNotMatch(tb, /reduzir custos|mas ingredientes/);
    assert.match(explicarItemBCG(j, med), /^Vendeu menos que os outros \(80 un/);
  }
});

test('Tour 11 (H33): margem igual no % inteiro conta como boa (texto e grupo concordam)', () => {
  const items = classificarMatrizBCG([
    { nome: 'A', precoVenda: 10, margemPerc: 79.1, qtdVendida: 120 },
    { nome: 'B', precoVenda: 10, margemPerc: 78.9, qtdVendida: 80 },
    { nome: 'C', precoVenda: 10, margemPerc: 60, qtdVendida: 100 },
    { nome: 'D', precoVenda: 10, margemPerc: 90, qtdVendida: 10 },
  ]);
  const med = medianaMargemBCG(items); // 79,0
  const a = items.find((p) => p.nome === 'A');
  const b = items.find((p) => p.nome === 'B');
  assert.equal(a.classificacao, 'Estrela');
  assert.equal(b.classificacao, 'Quebra-Cabeça', '78,9% ≈ 79%: sobra bem (não Repensar)');
  assert.equal(items.find((p) => p.nome === 'C').classificacao, 'Cavalo de Batalha');
  assert.equal(nivelMargemBCG(78.9, med), 'alta');
  // Cavalo só quando leva MAIS que a média — nunca "mas … igual à média".
  for (const p of items) assert.doesNotMatch(explicarItemBCG(p, med), /mas ingredientes e embalagem levam \d+% do preço, igual/);
});
