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
 * Tour 7 (D01×D12): "Mínimo por dia" (Home) e "Para não ter prejuízo" (Relatórios)
 * saíam R$ 107 e R$ 108 (um arredondava, o outro subia). Uma conta só:
 * PE mensal ÷ 30, em reais inteiros, sempre para CIMA (abaixo disso dá prejuízo).
 * @param {number} peMensal - resultado de calcPontoEquilibrio
 * @returns {number} reais inteiros por dia; 0 sem ponto de equilíbrio
 */
export function calcMinimoPorDia(peMensal) {
  const pe = safe(peMensal);
  if (!(pe > 0)) return 0;
  // Tira o ruído de ponto flutuante antes do teto (107,0000001 → 107).
  return Math.ceil(Math.round((pe / 30) * 100) / 100);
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
 * Preço sugerido em centavos, SEMPRE para cima (fonte única do arredondamento).
 *
 * Tour 10 (consistência onboarding × ficha): a Entrada arredondava o preço
 * para o centavo mais próximo e a régua da meta dava meio centavo de folga.
 * Um preço gravado até meio centavo ABAIXO do exato passava, então a ficha
 * podia sugerir 1 centavo a mais sem acusar "abaixo da meta" (ou o contrário).
 * Agora: sugerido = teto do exato no centavo ⇒ margem no sugerido ≥ meta, e
 * 1 centavo abaixo dele já é < meta. O ruído de ponto flutuante sai antes do
 * teto (3,2700000001 → 3,27, não 3,28).
 * @param {number} exato preço exato (calcPrecoSugerido / calcPrecoParaMargem)
 * @returns {number} reais com 2 casas; 0 quando não há preço
 */
export function arredondarPrecoSugerido(exato) {
  const v = safe(exato);
  if (!(v > 0)) return 0;
  return Math.ceil(Math.round(v * 1e6) / 1e4) / 100;
}

/** Ruído de ponto flutuante (R$ 0,000001): a mesma tolerância do teto acima. */
const FOLGA_RUIDO = 1e-6;

/**
 * Tolerância dos AVISOS (decisão do dono, 18/12/2026): o sugerido continua o
 * teto no centavo, mas um preço até R$ 0,02 abaixo dele NÃO entra em "Margem
 * em risco", sino, "Revise estes preços", aviso de margem do ingrediente, nem
 * fica marcado como abaixo da meta nas listas e relatórios.
 */
export const TOLERANCIA_AVISO = 0.02;

/**
 * A regra única dos avisos: true só quando o preço está MAIS de R$ 0,02 abaixo
 * do sugerido (arredondarPrecoSugerido). Sem sugerido (0/null) → false.
 * Equivale a isMargemBaixa(calcLucroPorVenda(...).margemParaMeta, meta), que
 * as telas usam quando não têm o sugerido em mãos.
 */
export function abaixoDaMetaParaAviso(preco, sugerido) {
  const s = safe(sugerido);
  if (!(s > 0)) return false;
  return safe(preco) + TOLERANCIA_AVISO + FOLGA_RUIDO < s;
}

/** Folga antiga (meio centavo): fica só no delivery, cujo sugerido não passa pelo teto. */
const MEIO_CENTAVO = 0.005;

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
 * `margemParaMeta`: a margem que a régua de "abaixo da meta" usa (é a ÚNICA
 * régua dos avisos: isMargemBaixa). O preço sugerido é o teto no centavo
 * (arredondarPrecoSugerido); a régua tolera R$ 0,02 abaixo dele
 * (TOLERANCIA_AVISO, abaixoDaMetaParaAviso): no sugerido, ou até 2 centavos
 * abaixo, não avisa; 3 centavos abaixo, avisa.
 *
 * @returns {{ lucro:number, margem:number, margemParaMeta:number }}
 */
export function calcLucroPorVenda({ preco, custo, fixasPerc, variaveisPerc, perdasPerc = 0 }) {
  const p = safe(preco);
  if (!(p > 0)) return { lucro: 0, margem: 0, margemParaMeta: 0 };
  const custoComPerdas = safe(custo) * (1 + Math.max(0, safe(perdasPerc)));
  const percs = safe(fixasPerc) + safe(variaveisPerc);
  const lucro = p - custoComPerdas - p * percs;
  // Margem no preço + R$ 0,02 (TOLERANCIA_AVISO): ≥ meta ⇔ preço ≥ sugerido − 0,02
  // (o sugerido é o teto do exato), a mesma regra de abaixoDaMetaParaAviso.
  const pM = p + TOLERANCIA_AVISO + FOLGA_RUIDO;
  const margemParaMeta = (pM - custoComPerdas - pM * percs) / pM;
  return { lucro, margem: lucro / p, margemParaMeta };
}


/**
 * Lucro de uma venda com a config do Financeiro (buildPricingConfig):
 * despFixasPerc, despVarPerc e margemSeguranca (perdas). Atalho para todas as
 * telas usarem a MESMA conta da Home e do preço (calcLucroPorVenda).
 *
 * @param {number} preco
 * @param {number} custo  custo da unidade (ingredientes + receitas base + embalagem)
 * @param {{ despFixasPerc:number, despVarPerc:number, margemSeguranca:number }} pc
 * @param {{ variaveisExtra?: number }} [opts] % extra sobre a venda (ex.: comissão do app)
 */
export function calcLucroVendaConfig(preco, custo, pc, { variaveisExtra = 0 } = {}) {
  const c = pc || {};
  return calcLucroPorVenda({
    preco,
    custo,
    fixasPerc: c.despFixasPerc,
    variaveisPerc: safe(c.despVarPerc) + safe(variaveisExtra),
    perdasPerc: c.margemSeguranca,
  });
}

/**
 * Preço que deixa `margem` de lucro (fração) depois de TUDO: a mesma conta
 * do preço sugerido (calcPrecoSugerido + calcMarkup):
 *   preço = custo × (1 + perdas) / (1 − fixas% − variáveis% − margem)
 * null quando os percentuais somam 100% ou mais (nenhum preço fecha a conta).
 */
export function calcPrecoParaMargem({ custo, margem, fixasPerc, variaveisPerc, perdasPerc = 0 }) {
  const denom = 1 - safe(margem) - safe(fixasPerc) - safe(variaveisPerc);
  if (!(denom > 0)) return null;
  const preco = safe(custo) * (1 + Math.max(0, safe(perdasPerc))) / denom;
  return Number.isFinite(preco) && preco > 0 ? preco : null;
}

/**
 * Faturamento do mês para pagar as contas E sobrar `lucroMes` (R$):
 *   (fixas + lucroMes) / (1 − variáveis% − CMV% × (1 + perdas))
 * lucroMes = 0 → ponto de equilíbrio (calcPontoEquilibrio). 0 quando a
 * margem de contribuição é ≤ 0.
 */
export function calcFaturamentoParaLucro({ fixas, lucroMes = 0, variaveisPerc, cmvPerc, perdasPerc = 0 }) {
  const alvo = safe(fixas) + Math.max(0, safe(lucroMes));
  const denominador = 1 - safe(variaveisPerc) - safe(cmvPerc) * (1 + Math.max(0, safe(perdasPerc)));
  if (!(alvo > 0) || !(denominador > 0)) return 0;
  return alvo / denominador;
}

/**
 * Lucro de UMA venda no DELIVERY — a mesma conta de calcLucroPorVenda, mais
 * os valores em R$ que a plataforma tira do pedido (cupom, frete subsidiado):
 *   lucro = preço − custo × (1 + perdas) − preço × (fixas% + variáveis%) − custosAbsolutos
 * variáveis% do delivery = imposto + comissão da plataforma + pagamento online
 * + outras taxas (todas sobre o preço do delivery). custo = custo no delivery
 * (ingredientes + embalagem de delivery).
 *
 * Antes o delivery não tirava as perdas do lucro, embora o preço sugerido do
 * delivery (calcularPrecoDelivery) já as incluísse: o mesmo produto sobrava
 * mais no delivery do que a conta do preço prometia.
 *
 * @returns {{ lucro:number, margem:number, margemParaMeta:number, valorPerdas:number }}
 */
export function calcLucroVendaDelivery({ preco, custo, fixasPerc, variaveisPerc, perdasPerc = 0, custosAbsolutos = 0 }) {
  const p = safe(preco);
  const valorPerdas = safe(custo) * Math.max(0, safe(perdasPerc));
  if (!(p > 0)) return { lucro: 0, margem: 0, margemParaMeta: 0, valorPerdas };
  const base = calcLucroPorVenda({ preco: p, custo, fixasPerc, variaveisPerc, perdasPerc });
  const lucro = base.lucro - safe(custosAbsolutos);
  // Delivery: o sugerido da plataforma não passa pelo teto no centavo
  // (arredondarPrecoSugerido), então aqui fica a folga de meio centavo no preço.
  const pM = p + MEIO_CENTAVO;
  const custoComPerdas = safe(custo) * (1 + Math.max(0, safe(perdasPerc)));
  const percs = safe(fixasPerc) + safe(variaveisPerc);
  const margemParaMeta = (pM - custoComPerdas - pM * percs - safe(custosAbsolutos)) / pM;
  return { lucro, margem: lucro / p, margemParaMeta, valorPerdas };
}

/**
 * Inversa de calcLucroVendaDelivery: preço que deixa `lucroReais` (R$) por
 * venda depois de TUDO (custo + perdas, fixas%, variáveis%, custos em R$):
 *   preço = (lucroReais + custo × (1 + perdas) + custosAbsolutos) / (1 − fixas% − variáveis%)
 * null quando os percentuais somam 100% ou mais.
 */
export function calcPrecoParaLucroReais({ lucroReais = 0, custo, fixasPerc, variaveisPerc, perdasPerc = 0, custosAbsolutos = 0 }) {
  const divisor = 1 - safe(fixasPerc) - safe(variaveisPerc);
  if (!(divisor > 0)) return null;
  const custoComPerdas = safe(custo) * (1 + Math.max(0, safe(perdasPerc)));
  const preco = (safe(lucroReais) + custoComPerdas + safe(custosAbsolutos)) / divisor;
  return Number.isFinite(preco) ? preco : null;
}
