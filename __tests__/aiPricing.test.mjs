/**
 * Testes — src/services/aiPricing.js alinhado com a conta do app
 * (buildPricingConfig + calcPrecoSugerido).
 *
 * Antes: lucro padrão 30% (o resto do app usa 15%), margem_seguranca ignorada
 * e, com gastos + lucro ≥ 95%, um preço de "fallback" que não cobria os custos.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { suggestPrice, gatherFinancialContext, MSG_SOMA_INVIAVEL } = await import('../src/services/aiPricing.js');
const { buildPricingConfig, calcPrecoSugerido } = await import('../src/utils/calculations.js');
const { arredondarPrecoSugerido } = await import('../src/utils/breakeven.js');

function fakeDb({ config = null, fixas = [], vars = [], fat = [] } = {}) {
  return {
    async getFirstAsync() { return config; },
    async getAllAsync(sql) {
      if (sql.includes('despesas_fixas')) return fixas;
      if (sql.includes('despesas_variaveis')) return vars;
      if (sql.includes('faturamento_mensal')) return fat;
      return [];
    },
  };
}

test('gatherFinancialContext: sem lucro_desejado usa 15% (não 30%)', async () => {
  const ctx = await gatherFinancialContext(fakeDb({ config: {} }));
  assert.equal(ctx.margem_alvo, 0.15);
  assert.equal(ctx.margem_seguranca, 0);
  const vazio = await gatherFinancialContext(null);
  assert.equal(vazio.margem_alvo, 0.15);
});

test('gatherFinancialContext: lê margem_seguranca e usa a mesma regra de fixos% do app', async () => {
  const dados = {
    config: { lucro_desejado: 0.2, margem_seguranca: 0.05 },
    fixas: [{ valor: 1000 }, { valor: 500 }],
    vars: [{ percentual: 0.035 }, { percentual: 0.06 }],
    fat: [{ valor: 6000 }, { valor: 0 }, { valor: 4000 }],
  };
  const ctx = await gatherFinancialContext(fakeDb(dados));
  const cfg = buildPricingConfig({ cfgs: [dados.config], fixas: dados.fixas, vars: dados.vars, fat: dados.fat });
  assert.equal(ctx.margem_alvo, 0.2);
  assert.equal(ctx.margem_seguranca, 0.05);
  assert.ok(Math.abs(ctx.despesas_fixas_pct - cfg.despFixasPerc) < 1e-12);
  assert.ok(Math.abs(ctx.despesas_fixas_pct - 0.3) < 1e-12); // 1500 / média(6000, 4000)
  assert.ok(Math.abs(ctx.despesas_variaveis_pct - 0.095) < 1e-12);
});

test('suggestPrice: mesmo preço de calcPrecoSugerido, com margem de segurança', async () => {
  const dados = {
    config: { lucro_desejado: 0.15, margem_seguranca: 0.05 },
    fixas: [{ valor: 1200 }],
    vars: [{ percentual: 0.035 }],
    fat: [{ valor: 6000 }],
  };
  const ctx = await gatherFinancialContext(fakeDb(dados));
  const r = await suggestPrice({ produto_nome: 'Brigadeiro', cmv: 0.68, ...ctx });
  const cfg = buildPricingConfig({ cfgs: [dados.config], fixas: dados.fixas, vars: dados.vars, fat: dados.fat });
  // Teto no centavo, o mesmo sugerido da ficha e da Entrada.
  const esperado = arredondarPrecoSugerido(calcPrecoSugerido(0.68, cfg.markup, cfg.margemSeguranca));
  assert.equal(r.preco_sugerido, esperado);
  assert.match(r.racional, /perdas/);
});

test('suggestPrice: margem_alvo vazio cai em 15%', async () => {
  const r = await suggestPrice({ produto_nome: 'X', cmv: 10 });
  assert.equal(r.preco_sugerido, 11.77); // 11,7647 → teto no centavo
});

test('suggestPrice: gastos + taxas + lucro ≥ 100% dá erro claro, sem preço enganoso', async () => {
  await assert.rejects(
    suggestPrice({ produto_nome: 'X', cmv: 10, despesas_fixas_pct: 0.7, despesas_variaveis_pct: 0.2, margem_alvo: 0.15 }),
    (e) => e.message === MSG_SOMA_INVIAVEL,
  );
});

test('suggestPrice: soma alta (≥ 70%) calcula e avisa', async () => {
  const r = await suggestPrice({ produto_nome: 'X', cmv: 10, despesas_fixas_pct: 0.5, despesas_variaveis_pct: 0.1, margem_alvo: 0.15 });
  assert.equal(r.preco_sugerido, 40);
  assert.ok(r.alertas.some((a) => a.includes('Gastos, taxas e lucro somam')));
});
