/**
 * Home x tela do resultado da Entrada: o MESMO lucro por venda.
 *
 * Cenário (conta nova, Android, 17/12/2026): Brigadeiro (receita da
 * biblioteca, 25 unidades), salário R$ 2.000, sem aluguel, luz 120, água 40,
 * gás 120, internet 80, MEI (DAS 82,05), vendas R$ 4.000/mês, maquininha 3,5%,
 * perdas 5%, lucro 15%.
 *
 * Antes: a Home não tirava as perdas (margem_seguranca) e mostrava "Sobra"
 * maior que o "lucro" do resultado. Agora as duas telas usam a conta do preço:
 * lucro = preço − custo × (1 + perdas) − preço × (fixas% + variáveis%).
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/homeLucroCenario.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { pilhaDoPreco, montarFinanceiro, itensDaReceita, rendeDaReceita } from '../src/utils/onboardingV2.js';
import { buildPricingConfig, calcCustoIngrediente, calcCMVPercentual, calcDespesasFixasPercentual } from '../src/utils/calculations.js';
import { calcLucroPorVenda, calcSobraMes, calcPontoEquilibrio, arredondarPrecoSugerido } from '../src/utils/breakeven.js';
import { calcularPrecoRapido } from '../src/utils/precoRapido.js';
import { isMargemBaixa, resolverMargemMeta } from '../src/utils/margemMeta.js';
import { acharReceita } from '../src/utils/montarReceita.js';
import { RECEITAS_SUGERIDAS } from '../src/data/receitasSugeridas.js';
import { getMarketPriceInfo } from '../src/data/marketPrices.js';

const centavos = (v) => Math.round(v * 100) / 100;

function estadoCenario({ receitaNome = 'brigadeiro', faturamento = 4000 } = {}) {
  const r = acharReceita(receitaNome, RECEITAS_SUGERIDAS);
  const ingredientes = r.ingredientes.map(([nome, quantidade, unidade]) => {
    const info = getMarketPriceInfo(nome);
    return {
      nome, quantidade, unidade,
      precoCompra: info ? info.valor : null,
      qtdCompra: info ? info.qty : null,
      unidadeCompra: info ? (info.unit === 'un' ? 'un' : unidade === 'ml' ? 'ml' : 'g') : null,
    };
  });
  return {
    pedido: 'brigadeiro de 25 g', nicho: 'confeitaria', produto: 'Brigadeiro',
    receita: { rende: r.rende, ingredientes, embalagem: r.embalagem ? { nome: r.embalagem[0], preco: r.embalagem[1], quantidade: 1 } : null },
    salario: 2000, contas: { aluguel: 0, energia: 120, agua: 40, gas: 120, internet: 80 },
    mei: true, das: 82.05, faturamento, taxaCartao: 0.035, impostoPerc: 0, perdas: 0.05, lucro: 0.15,
  };
}

/** O que salvarEntrada grava (financeiro + produto) e o preço gravado. */
function gravar(estado) {
  const fin = montarFinanceiro(estado);
  const fixas = fin.despesasFixas;
  const vars = fin.despesasVariaveis;
  const fat = Array.from({ length: 12 }, () => ({ valor: fin.faturamentoMensal }));
  const cfgs = [fin.configuracao];
  const cfg = buildPricingConfig({ cfgs, fixas, vars, fat });
  const itens = itensDaReceita(estado);
  const rende = rendeDaReceita(estado);
  const custoReceita = itens.reduce((a, i) => a + (i.emb ? i.preco * i.q * rende : calcCustoIngrediente(i.preco, i.q, i.un, i.un)), 0);
  const calc = calcularPrecoRapido({
    custoReceita, rendimento: rende, gastoMes: fixas.reduce((a, f) => a + f.valor, 0), vendaMes: fin.faturamentoMensal,
    lucro: cfg.lucroDesejado, taxasPerc: cfg.despVarPerc, margemSeguranca: cfg.margemSeguranca,
  });
  // Como salvarPrecoMontado grava: teto no centavo (arredondarPrecoSugerido).
  return { fin, fixas, vars, fat, cfgs, itens, rende, preco: arredondarPrecoSugerido(calc.preco) };
}

/** A conta da Home (HomeScreen.loadAll) a partir das linhas gravadas. */
function contaDaHome({ fixas, vars, fat, cfgs, itens, rende, preco }) {
  const ings = itens.filter((i) => !i.emb).reduce((a, i) => a + calcCustoIngrediente(i.preco, i.q, i.un, i.un), 0);
  const embs = itens.filter((i) => i.emb).reduce((a, e) => a + e.preco * e.q * rende, 0);
  const custoUnit = (ings + embs) / rende;
  const totalFixas = fixas.reduce((a, f) => a + f.valor, 0);
  const totalVar = vars.reduce((a, v) => a + v.percentual, 0);
  const meses = fat.filter((f) => f.valor > 0);
  const fatMedio = meses.reduce((a, f) => a + f.valor, 0) / meses.length;
  const dfPerc = calcDespesasFixasPercentual(totalFixas, fatMedio);
  const perdasPerc = cfgs[0].margem_seguranca;
  const lv = calcLucroPorVenda({ preco, custo: custoUnit, fixasPerc: dfPerc, variaveisPerc: totalVar, perdasPerc });
  const cmv = calcCMVPercentual(custoUnit, preco);
  const { sobra } = calcSobraMes({ faturamento: fatMedio, fixas: totalFixas, variaveisPerc: totalVar, cmvPerc: cmv, perdasPerc, temProdutos: true });
  // Conta antiga da Home (sem perdas), para documentar a diferença.
  const lucroAntigo = preco - custoUnit - preco * (dfPerc + totalVar);
  return { ...lv, custoUnit, sobraMes: sobra, de100: Math.round(lv.margem * 100), lucroAntigo, fatMedio, totalFixas, totalVar, perdasPerc, cmv };
}

test('cenário: resultado da Entrada e Home dão o MESMO lucro por venda (com perdas)', () => {
  const estado = estadoCenario();
  const pilha = pilhaDoPreco(estado);
  const g = gravar(estado);
  assert.equal(g.preco, pilha.preco, 'preço gravado = preço da tela do resultado');
  assert.equal(pilha.preco, 2.98); // exato 2,9722 → teto no centavo (antes 2,97)

  const lucroResultado = pilha.camadas.find((c) => c.chave === 'lucro').valor;
  assert.equal(lucroResultado, 0.45, '"R$ 0,45 de lucro em cada venda" no resultado');

  const h = contaDaHome(g);
  assert.equal(centavos(h.lucro), 0.45, 'Home "Lucro R$ 0,45 por venda"');
  assert.equal(h.de100, 15, 'Home "Lucro de cada R$ 100 vendidos: R$ 15" = lucro de 15%');
  // Lucro do mês = vendas × lucro% (todo produto no preço do app).
  assert.ok(Math.abs(h.sobraMes - 4000 * h.margem) < 0.01);
  // Teto no centavo: o preço gravado fica um pouco ACIMA do exato, então o mês
  // sobra um pouco mais que 15% (antes R$ 599,44, um pouco abaixo da meta).
  assert.equal(centavos(h.sobraMes), 602.19, "R$ 602,19 de lucro no mês (15% de 4.000 e o centavo a mais do preço)");
  // Antes: sobra = lucro + reserva de perdas (custo × 5%) → R$ 0,47, R$ 16.
  assert.equal(centavos(h.lucroAntigo), 0.48); // no preço 2,98 (era 0,47 em 2,97)
  assert.ok(h.lucroAntigo - h.lucro > 0.028 && h.lucroAntigo - h.lucro < 0.03, 'diferença = custo × perdas');
});

test('cenário: todo custo entra (ingredientes, embalagem, perdas, salário, contas, DAS, maquininha)', () => {
  const g = gravar(estadoCenario());
  const h = contaDaHome(g);
  assert.equal(h.totalFixas, 2442.05, 'salário 2.000 + luz 120 + água 40 + gás 120 + internet 80 + DAS 82,05');
  assert.equal(h.totalVar, 0.035, 'maquininha 3,5% (MEI: imposto só no DAS)');
  assert.equal(h.perdasPerc, 0.05);
  const partes = h.custoUnit * 1.05 + g.preco * (h.totalFixas / 4000) + g.preco * 0.035 + h.lucro;
  assert.ok(Math.abs(partes - g.preco) < 1e-9, 'preço = custo com perdas + fixas + taxas + lucro');
});

test('cenário: o preço do próprio app nunca vira "margem baixa" (arredondamento do centavo)', () => {
  const meta = resolverMargemMeta(0.15);
  for (const fat of [3000, 4000, 5000, 7000, 10000, 15000]) {
    for (const nome of ['brigadeiro', 'beijinho', 'brigadeiro gourmet']) {
      const g = gravar(estadoCenario({ receitaNome: nome, faturamento: fat }));
      if (!(g.preco > 0)) continue;
      const h = contaDaHome(g);
      assert.equal(isMargemBaixa(h.margemParaMeta, meta), false, `${nome} com vendas ${fat}: margem ${h.margem}`);
      assert.ok(Math.abs(h.margem - 0.15) < 0.01, `${nome}/${fat}: lucro ≈ 15% do preço (${h.margem})`);
    }
  }
});

test('calcLucroPorVenda: preço 0 não divide por zero; perdas negativas não somam', () => {
  assert.deepEqual(calcLucroPorVenda({ preco: 0, custo: 1, fixasPerc: 0.2, variaveisPerc: 0.1 }), { lucro: 0, margem: 0, margemParaMeta: 0 });
  const r = calcLucroPorVenda({ preco: 10, custo: 4, fixasPerc: 0.2, variaveisPerc: 0.1, perdasPerc: -0.5 });
  assert.ok(Math.abs(r.lucro - 3) < 1e-9);
  const p = calcLucroPorVenda({ preco: 10, custo: 4, fixasPerc: 0.2, variaveisPerc: 0.1, perdasPerc: 0.1 });
  assert.ok(Math.abs(p.lucro - 2.6) < 1e-9);
  assert.ok(Math.abs(p.margem - 0.26) < 1e-9);
});

test('calcSobraMes / calcPontoEquilibrio: perdas pesam sobre o CMV; sem perdas = conta antiga', () => {
  const base = { faturamento: 10000, fixas: 3000, variaveisPerc: 0.1, cmvPerc: 0.3, temProdutos: true };
  assert.equal(calcSobraMes(base).sobra, 3000);
  assert.ok(Math.abs(calcSobraMes({ ...base, perdasPerc: 0.1 }).sobra - 2700) < 1e-9);
  assert.ok(Math.abs(calcPontoEquilibrio({ fixas: 3000, variaveisPerc: 0.1, cmvPerc: 0.3 }) - 5000) < 1e-9);
  assert.ok(Math.abs(calcPontoEquilibrio({ fixas: 3000, variaveisPerc: 0.1, cmvPerc: 0.3, perdasPerc: 0.1 }) - 3000 / 0.57) < 1e-9);
});
