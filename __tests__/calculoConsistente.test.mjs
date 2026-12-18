/**
 * Auditoria de cálculo 17/12/2026: preço, lucro e "sobra" iguais em todas as telas.
 *
 * Fórmula do app (calcDespesasFixasPercentual + calcMarkup + calcPrecoSugerido):
 *   preço = custo × (1 + perdas) / (1 − fixas/faturamento − variáveis% − lucro%)
 *   lucro da venda = preço − custo × (1 + perdas) − preço × (fixas% + variáveis%)
 * custo = ingredientes + receitas base + embalagem da unidade; fixas = salário
 * + contas + DAS do MEI (R$/mês); variáveis = maquininha + imposto sobre a venda.
 *
 * Cenário da conta nova (Brigadeiro da biblioteca, 25 un): os números da tela
 * (0,58 → 1,16 → 1,32 → 1,36 → 0,88 → 0,93 → 1,03 → 1,35) eram EXATAMENTE os de
 * salário R$ 3.000, vendas R$ 10.000 e perdas 10% ("Bastante"), não os de
 * salário 2.000 / vendas 4.000 / perdas 5% (esses davam R$ 2,97). Desde o teto
 * no centavo do preço sugerido (arredondarPrecoSugerido) são 0,89 / 0,94 / 1,36
 * e R$ 2,98.
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/calculoConsistente.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { pilhaDoPreco, montarFinanceiro } from '../src/utils/onboardingV2.js';
import { receitaDaSugestao } from '../src/screens/onboarding/entradaHelpers.js';
import { buildPricingConfig, calcPrecoSugerido, calcMarkup } from '../src/utils/calculations.js';
import { calcularPrecoRapido } from '../src/utils/precoRapido.js';
import {
  calcLucroPorVenda, calcLucroVendaConfig, calcPrecoParaMargem, calcFaturamentoParaLucro,
  calcPontoEquilibrio, calcSobraMes,
} from '../src/utils/breakeven.js';

const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

// Receita aceita na tela: preços médios por kg/un (buscarSugestao).
const RECEITA = receitaDaSugestao({ itens: [
  { nome: 'Leite condensado', q: 395, un: 'g', preco: 18.99 },
  { nome: 'Chocolate em pó 50%', q: 40, un: 'g', preco: 50 },
  { nome: 'Manteiga sem sal', q: 15, un: 'g', preco: 56 },
  { nome: 'Chocolate granulado', q: 80, un: 'g', preco: 36 },
  { nome: 'Forminha nº 5', emb: true, preco: 0.05 },
] });
const CONTAS = { aluguel: 0, energia: 120, agua: 40, gas: 120, internet: 80 };

function passos({ salario, faturamento, perdas }) {
  let e = { nicho: 'confeitaria', receita: { rende: 25, ...RECEITA } };
  const out = [];
  const marca = () => out.push(pilhaDoPreco(e).preco);
  marca();
  e = { ...e, salario }; marca();
  e = { ...e, contas: CONTAS }; marca();
  e = { ...e, mei: true, das: 82.05 }; marca();
  e = { ...e, faturamento }; marca();
  e = { ...e, taxaCartao: 0.035 }; marca();
  e = { ...e, perdas }; marca();
  e = { ...e, lucro: 0.15 }; marca();
  return { precos: out, estado: e };
}

test('cenário pedido (salário 2.000, vendas 4.000, perdas 5%): R$ 2,98 (teto no centavo do exato 2,9722)', () => {
  const { precos, estado } = passos({ salario: 2000, faturamento: 4000, perdas: 0.05 });
  // Antes das vendas a pilha estima com as vendas comuns do ramo (confeitaria: R$ 6.000).
  // Preço sugerido = teto no centavo (arredondarPrecoSugerido): antes 0,95 / 1,63 / 1,71 / 2,97.
  assert.deepEqual(precos, [0.58, 0.87, 0.96, 0.98, 1.49, 1.64, 1.72, 2.98]);
  // Conta à mão: custo 13,22105/25 + 0,05 = 0,578842; fixas 2.442,05/4.000 = 61,05125%.
  const custo = (395 * 18.99 + 40 * 50 + 15 * 56 + 80 * 36) / 1000 / 25 + 0.05;
  const exato = custo * 1.05 / (1 - 2442.05 / 4000 - 0.035 - 0.15);
  assert.ok(close(pilhaDoPreco(estado).precoExato, exato, 1e-12));
  assert.equal(Math.ceil(exato * 100) / 100, 2.98);
});

test('cenário da tela (salário 3.000, vendas 10.000, perdas 10%): 0,58 → … → 1,36 com o teto no centavo (R$ 0,20 de lucro)', () => {
  const { precos, estado } = passos({ salario: 3000, faturamento: 10000, perdas: 0.10 });
  // Antes (centavo mais próximo): 0,88 / 0,93 / 1,35; com o teto: 0,89 / 0,94 / 1,36.
  assert.deepEqual(precos, [0.58, 1.16, 1.32, 1.36, 0.89, 0.94, 1.03, 1.36]);
  const lucro = pilhaDoPreco(estado).camadas.find((c) => c.chave === 'lucro').valor;
  assert.equal(lucro, 0.20);
});

test('o que salvarEntrada grava dá o mesmo preço da pilha (Financeiro relido + calcularPrecoRapido)', () => {
  const { estado } = passos({ salario: 2000, faturamento: 4000, perdas: 0.05 });
  const fin = montarFinanceiro(estado);
  // DAS do MEI é linha FIXA; maquininha é % da venda; MEI não ganha imposto %.
  assert.ok(fin.despesasFixas.some((f) => /DAS/.test(f.descricao) && close(f.valor, 82.05)));
  assert.deepEqual(fin.despesasVariaveis.map((v) => v.percentual), [0.035]);
  const fat = Array.from({ length: 12 }, () => ({ valor: fin.faturamentoMensal }));
  const pc = buildPricingConfig({ cfgs: [fin.configuracao], fixas: fin.despesasFixas, vars: fin.despesasVariaveis, fat });
  const totalFixas = fin.despesasFixas.reduce((a, f) => a + f.valor, 0);
  assert.ok(close(totalFixas, 2442.05, 1e-9));
  const p = pilhaDoPreco(estado);
  const calc = calcularPrecoRapido({
    custoReceita: p.custo * 25, rendimento: 25, gastoMes: totalFixas, vendaMes: fin.faturamentoMensal,
    lucro: pc.lucroDesejado, taxasPerc: pc.despVarPerc, margemSeguranca: pc.margemSeguranca,
  });
  assert.ok(close(calc.preco, p.precoExato, 1e-12));
  // No preço gravado (centavos) o lucro é o pedido (meio centavo de tolerância).
  const l = calcLucroVendaConfig(2.98, p.custo, pc);
  assert.ok(Math.abs(l.lucro - 2.98 * 0.15) < 0.01);
  assert.ok(l.margemParaMeta >= 0.15);
});

test('sobra do mês = lucro% × faturamento quando o preço é o calculado', () => {
  const { estado } = passos({ salario: 2000, faturamento: 4000, perdas: 0.05 });
  const p = pilhaDoPreco(estado);
  const { sobra } = calcSobraMes({ faturamento: 4000, fixas: 2442.05, variaveisPerc: 0.035, cmvPerc: p.custo / p.precoExato, perdasPerc: 0.05, temProdutos: true });
  assert.ok(close(sobra, 4000 * 0.15, 1e-6));
});

test('calcLucroVendaConfig = calcLucroPorVenda com a config do Financeiro (perdas incluídas)', () => {
  const pc = { despFixasPerc: 0.2, despVarPerc: 0.05, margemSeguranca: 0.1 };
  const a = calcLucroVendaConfig(10, 4, pc);
  const b = calcLucroPorVenda({ preco: 10, custo: 4, fixasPerc: 0.2, variaveisPerc: 0.05, perdasPerc: 0.1 });
  assert.deepEqual(a, b);
  assert.ok(close(a.lucro, 10 - 4.4 - 2.5));
  // Comissão extra (delivery) entra como % da venda.
  assert.ok(close(calcLucroVendaConfig(10, 4, pc, { variaveisExtra: 0.1 }).lucro, 10 - 4.4 - 3.5));
});

test('calcPrecoParaMargem inclui as perdas e fecha o círculo com o lucro', () => {
  const args = { custo: 7.5, margem: 0.2, fixasPerc: 0.18, variaveisPerc: 0.07, perdasPerc: 0.1 };
  const preco = calcPrecoParaMargem(args);
  assert.ok(close(preco, calcPrecoSugerido(7.5, calcMarkup(0.18, 0.07, 0.2), 0.1), 1e-12));
  const l = calcLucroPorVenda({ preco, custo: 7.5, fixasPerc: 0.18, variaveisPerc: 0.07, perdasPerc: 0.1 });
  assert.ok(close(l.margem, 0.2, 1e-12));
  assert.equal(calcPrecoParaMargem({ ...args, margem: 0.8 }), null);
});

test('calcFaturamentoParaLucro: lucro 0 = ponto de equilíbrio; com lucro sobra exatamente o pedido', () => {
  const base = { fixas: 2442.05, variaveisPerc: 0.035, cmvPerc: 0.2, perdasPerc: 0.05 };
  assert.ok(close(calcFaturamentoParaLucro(base), calcPontoEquilibrio(base), 1e-9));
  const fat = calcFaturamentoParaLucro({ ...base, lucroMes: 600 });
  const { sobra } = calcSobraMes({ faturamento: fat, fixas: 2442.05, variaveisPerc: 0.035, cmvPerc: 0.2, perdasPerc: 0.05, temProdutos: true });
  assert.ok(close(sobra, 600, 1e-6));
});

// ── Telas: todas tiram as perdas do lucro (a mesma conta da Home) ──────────

const TELAS_LUCRO = [
  'screens/ProdutosListScreen.js',
  'screens/MargemBaixaScreen.js',
  'screens/ProdutoFormScreen.js',
  'screens/RelatorioSimplesScreen.js',
  'screens/ExportPDFScreen.js',
  'components/EntityCreateModal.js',
  'screens/MateriaPrimaFormScreen.js',
  'screens/SimuladorScreen.js',
];

for (const f of TELAS_LUCRO) {
  test(`${f}: lucro por venda com perdas (calcLucroVendaConfig), sem a conta antiga`, () => {
    const s = src(f);
    assert.match(s, /calcLucroVendaConfig\(/, 'usa calcLucroVendaConfig');
    assert.doesNotMatch(s, /calcLucroLiquido\(|calcMargemLiquida\(/, 'calcLucroLiquido/calcMargemLiquida não tiram as perdas');
  });
}

test('MargemBaixa: preço para a meta inclui as perdas', () => {
  const s = src('screens/MargemBaixaScreen.js');
  assert.match(s, /calcPrecoParaMargem\(/);
  assert.match(s, /margemParaMeta/);
});

test('MateriaPrimaForm: "margem em risco" usa o custo da UNIDADE (divide pelo rendimento)', () => {
  const s = src('screens/MateriaPrimaFormScreen.js');
  assert.match(s, /getDivisorRendimento\(/);
});

test('Simulador e Relatório: ponto de equilíbrio com perdas e CMV ponderado (igual à Home)', () => {
  const sim = src('screens/SimuladorScreen.js');
  assert.match(sim, /calcFaturamentoParaLucro\(/);
  assert.doesNotMatch(sim, /somaCmvPerc \/ countCmv/);
  const rel = src('screens/RelatorioSimplesScreen.js');
  assert.match(rel, /calcPontoEquilibrio\(\{[^}]*perdasPerc/);
});

test('Financeiro: o "multiplicador do custo" mostrado inclui as perdas (é o que vira preço)', () => {
  const s = src('screens/FinanceiroConfigScreen.js');
  assert.match(s, /formatMarkup\(markup \* \(1 \+ perdasPerc\)\)/);
});
