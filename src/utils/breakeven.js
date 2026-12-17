/**
 * breakeven.js — Ponto de equilíbrio e "sobra do mês" (funções puras).
 *
 * Auditoria de fórmulas 2026-09-09 (docs/AUDIT-FORMULAS-2026-09-09.md):
 *  - [B11] RelatorioSimplesScreen dividia as fixas pela margem LÍQUIDA média
 *    (que já desconta os fixos %) → PE 1,5–2,5× maior que Home/Simulador/FAQ.
 *  - [B10] Home "Sobra do mês" = faturamento − fixas ignorava CMV e variáveis
 *    e podia dizer "Receita cobre custos" ao lado de "Falta R$ …".
 *
 * Fórmula canônica (mesma de HomeScreen.js `pontoEquilibrio`, SimuladorScreen
 * e FAQ): PE = fixas / (1 − variáveis% − CMV%)  — margem de contribuição.
 */

function safe(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Ponto de equilíbrio MENSAL (faturamento mínimo pra pagar as contas).
 *
 * @param {object} p
 * @param {number} p.fixas         - Σ despesas fixas do mês (R$)
 * @param {number} p.variaveisPerc - Σ despesas variáveis (decimal, ex.: 0.115)
 * @param {number} p.cmvPerc       - CMV médio (decimal, ex.: 0.165)
 * @param {number} [p.perdasPerc]  - perdas (margem_seguranca, decimal): o CMV pesa (1 + perdas)
 * @returns {number} PE mensal em R$; 0 quando fixas ≤ 0 ou margem de
 *   contribuição ≤ 0 (mesmo comportamento da Home: `denominador > 0 ? … : 0`).
 */
export function calcPontoEquilibrio({ fixas, variaveisPerc, cmvPerc, perdasPerc = 0 }) {
  const f = safe(fixas);
  const denominador = 1 - safe(variaveisPerc) - safe(cmvPerc) * (1 + Math.max(0, safe(perdasPerc)));
  if (!(f > 0) || !(denominador > 0)) return 0;
  return f / denominador;
}

/**
 * "Sobra do mês" — resultado operacional estimado.
 *
 *   com produtos: faturamento − fixas − faturamento × (variáveis% + CMV% × (1 + perdas))
 *   sem produtos: faturamento − fixas   (CMV desconhecido — só custos fixos)
 *
 * Por construção, com produtos: sobra ≥ 0  ⇔  faturamento ≥ calcPontoEquilibrio(...)
 * — o card "Sobra do mês" nunca contradiz o "Mínimo pra pagar as contas".
 *
 * @returns {{ sobra:number, soFixas:boolean }}
 */
export function calcSobraMes({ faturamento, fixas, variaveisPerc, cmvPerc, perdasPerc = 0, temProdutos }) {
  const fat = safe(faturamento);
  const fix = safe(fixas);
  if (!temProdutos) return { sobra: fat - fix, soFixas: true };
  const cmvComPerdas = safe(cmvPerc) * (1 + Math.max(0, safe(perdasPerc)));
  return { sobra: fat - fix - fat * (safe(variaveisPerc) + cmvComPerdas), soFixas: false };
}

/**
 * Lucro de UMA venda (Home "Seus produtos", "Lucro de cada R$ 100").
 *
 * Mesma conta do preço (calcPrecoSugerido): tira TUDO o que o preço paga.
 *   lucro = preço − custo × (1 + perdas) − preço × (fixas% + variáveis%)
 * custo = ingredientes + embalagem da unidade; perdas = margem_seguranca;
 * fixas% = despesas fixas (salário da dona(o) incluso) ÷ faturamento médio;
 * variáveis% = maquininha, impostos sobre a venda.
 *
 * Antes a Home não tirava as perdas: o "Sobra R$ 0,47" passava do
 * "R$ 0,45 de lucro" da tela do resultado da Entrada.
 *
 * `margemParaMeta`: o preço gravado é arredondado para o centavo e pode ficar
 * meio centavo abaixo do exato. Para comparar com a meta, devolve esse meio
 * centavo (senão o preço calculado pelo próprio app viraria "margem baixa").
 *
 * @returns {{ lucro:number, margem:number, margemParaMeta:number }}
 */
export function calcLucroPorVenda({ preco, custo, fixasPerc, variaveisPerc, perdasPerc = 0 }) {
  const p = safe(preco);
  if (!(p > 0)) return { lucro: 0, margem: 0, margemParaMeta: 0 };
  const custoComPerdas = safe(custo) * (1 + Math.max(0, safe(perdasPerc)));
  const lucro = p - custoComPerdas - p * (safe(fixasPerc) + safe(variaveisPerc));
  return { lucro, margem: lucro / p, margemParaMeta: (lucro + 0.005) / p };
}
