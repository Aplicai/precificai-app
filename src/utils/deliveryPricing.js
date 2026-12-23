/**
 * Precificação do delivery.
 *
 * CONTA CANÔNICA (12/2026) — use estas funções em tela nova:
 *   calcPrecoMesmoLucroDoBalcao / calcPrecoMesmoLucroReais (preço que rende o
 *   mesmo lucro em R$ do balcão), calcLucroDeliveryLiquido (a inversa) e
 *   calcSugestaoDeliveryCompleta (meta de lucro %), todas com:
 *     preço = (custo no delivery × (1 + perdas) + contas do mês em R$ do balcão
 *              + lucro + cupom/entrega por unidade + mensalidade por unidade)
 *             ÷ (1 − comissão − pagamento online − outras taxas − imposto)
 *   Cupom e entrega que a loja banca são POR PEDIDO (÷ itens_por_pedido) e a
 *   mensalidade é por mês (÷ unidades_mes) — custosPorUnidadeDaPlataforma.
 *
 * O bloco abaixo (calcResultadoDelivery, sugerirPrecoDelivery,
 * calcPrecoBreakEven) é o MODELO ANTIGO, sem contas do mês nem imposto. Nenhuma
 * tela usa mais; fica só pelos testes de histórico. Texto original:
 *
 * Sprint 2 S3 — Módulo único e canônico de precificação delivery.
 *
 * MOTIVAÇÃO (audit P0-03):
 * Existiam 3 fórmulas divergentes espalhadas pelo app:
 *   - DeliveryPrecosScreen.calcDeliveryPrice    → só taxa_plataforma (P / (1-taxa))
 *   - ComparativoCanaisScreen.calcPrecoDelivery → mesma fórmula + abatia comissao_app como R$ (errado: comissao_app é %)
 *   - DeliveryHubScreen.simularPreco            → fórmula completa (desconto → cupom → comissão sobre base+frete → frete)
 *
 * Resultado: o mesmo produto mostrava 3 preços sugeridos diferentes em telas diferentes.
 * Sintoma reportado: lojista colocava R$ 25 no produto, via "lucro positivo" em uma tela e "prejuízo" na outra.
 *
 * REGRA DE NEGÓCIO (única, agora canônica):
 * Para um pedido de delivery, o restaurante cobra `precoVenda`. Os abatimentos vêm em ordem:
 *   1. Desconto promocional (% sobre o preço cheio): `preco × (1 - descontoPct)`
 *   2. Cupom de desconto (R$ fixo, abatido após o %): `precoComDesconto - cupomR$`
 *   3. Comissão da plataforma (% sobre [preço-após-cupom + taxa de entrega cobrada do cliente]):
 *      `(precoAposCupom + taxaEntrega) × comissaoPct`
 *   4. Receita líquida = `precoAposCupom - comissão - taxaEntrega`
 *   5. Lucro = receita líquida - custoUnitário
 *   6. Margem = lucro / precoVenda
 *
 * INVERSÃO (preço sugerido para atingir margem alvo):
 *   lucro = receitaLiq - custo = preco × margemAlvo
 *   ⟹  preco × ((1-d)(1-com) - margemAlvo) = cupom×(1-com) + frete + custo
 *   ⟹  preco = (cupom×(1-com) + frete + custo) / ((1-d)(1-com) - margemAlvo)
 *
 * Se o divisor ≤ 0 → INVIÁVEL (descontos + comissão + margem alvo ≥ 100% do preço).
 *
 * Colunas de `delivery_config`: ver o mapa em deliveryAdapter.js (taxa_plataforma
 * = comissão %, comissao_app = pagamento online %, outros_perc = outras taxas %,
 * desconto_promocao = cupom R$ por pedido, taxa_entrega = entrega R$ por pedido).
 */

import { custosPorUnidadeDaPlataforma } from './deliveryAdapter';
import { comissaoPendente } from './deliveryPlataformasPadrao';

const DEFAULT_MARGEM_ALVO = 0.30; // 30%

function safeNum(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function roundUpTo50(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.ceil(value * 2) / 2;
}

/**
 * Shape do MODELO ANTIGO (calcResultadoDelivery/sugerirPrecoDelivery).
 * comissaoPct = comissão + pagamento online + outras taxas (decimal);
 * cupom e entrega em R$ POR UNIDADE (por pedido ÷ itens_por_pedido).
 * descontoPct fica em 0: cupom em % de campanha não é modelado.
 */
export function normalizePlatform(plat) {
  const porUn = custosPorUnidadeDaPlataforma(plat);
  return {
    nome: plat?.plataforma || plat?.nome || 'Plataforma',
    comissaoPct: (safeNum(plat?.taxa_plataforma) + safeNum(plat?.comissao_app) + safeNum(plat?.outros_perc)) / 100,
    descontoPct: 0,
    cupomR$: porUn.cupomR,
    taxaEntregaR$: porUn.freteR,
  };
}

/**
 * Calcula o resultado financeiro de vender `precoVenda` numa plataforma.
 * Retorna sempre um objeto (nunca null) para facilitar consumo em renderização.
 */
export function calcResultadoDelivery({ precoVenda, custoUnit, plat }) {
  const preco = safeNum(precoVenda);
  const custo = safeNum(custoUnit);
  const p = normalizePlatform(plat);

  if (preco <= 0) {
    return {
      preco: 0, custoUnit: custo, ...p,
      valorDesconto: 0, precoComDesconto: 0, precoAposCupom: 0,
      baseComissao: 0, valorComissao: 0,
      receitaLiq: 0, lucro: 0, margem: 0,
      inviavel: true, motivoInviavel: 'Preço de venda zero ou negativo',
    };
  }

  // 1. Desconto %
  const valorDesconto = preco * p.descontoPct;
  const precoComDesconto = preco * (1 - p.descontoPct);
  // 2. Cupom R$
  const precoAposCupom = precoComDesconto - p.cupomR$;
  // 3. Comissão sobre (preço após cupom + frete)
  const baseComissao = precoAposCupom + p.taxaEntregaR$;
  const valorComissao = baseComissao * p.comissaoPct;
  // 4. Receita líquida (o que entra no caixa do restaurante)
  const receitaLiq = precoAposCupom - valorComissao - p.taxaEntregaR$;
  // 5. Lucro e margem
  const lucro = receitaLiq - custo;
  const margem = lucro / preco;

  // Sinaliza inviabilidade se a receita líquida for menor que o custo (loja paga pra trabalhar)
  const inviavel = receitaLiq < 0 || lucro < 0;

  return {
    preco, custoUnit: custo, ...p,
    valorDesconto, precoComDesconto, precoAposCupom,
    baseComissao, valorComissao,
    receitaLiq, lucro, margem,
    inviavel,
    motivoInviavel: inviavel
      ? (receitaLiq < 0 ? 'Descontos + comissão > preço' : 'Lucro negativo (o que sobra não paga os ingredientes)')
      : null,
  };
}

/**
 * Inverte a fórmula: dado custo, plataforma e margem alvo, retorna o preço
 * mínimo que precisa ser cobrado para atingir essa margem.
 *
 * Retorna `{ precoSugerido: null, inviavel: true, ... }` quando o conjunto de
 * taxas + margem alvo for matematicamente impossível de atingir.
 */
export function sugerirPrecoDelivery({ custoUnit, plat, margemAlvo = DEFAULT_MARGEM_ALVO, arredondar = true }) {
  const custo = safeNum(custoUnit);
  const p = normalizePlatform(plat);
  const m = safeNum(margemAlvo);

  if (custo <= 0) {
    return { precoSugerido: null, precoMinimo: null, inviavel: true, motivoInviavel: 'Custo zero ou negativo' };
  }

  // Audit: o modelo direto (calcResultadoDelivery) cobra comissão sobre
  // (preço após cupom + frete) E abate o frete → o frete pesa frete×(1+comissão).
  // Antes o numerador usava só `frete` e a margem obtida ficava abaixo do alvo.
  const numerador = p.cupomR$ * (1 - p.comissaoPct) + p.taxaEntregaR$ * (1 + p.comissaoPct) + custo;
  const divisorAlvo = (1 - p.descontoPct) * (1 - p.comissaoPct) - m;
  const divisorMin = (1 - p.descontoPct) * (1 - p.comissaoPct);

  const precoSugeridoBruto = (Number.isFinite(divisorAlvo) && divisorAlvo > 0) ? numerador / divisorAlvo : null;
  const precoMinimoBruto = (Number.isFinite(divisorMin) && divisorMin > 0)
    ? (custo + p.cupomR$ * (1 - p.comissaoPct) + p.taxaEntregaR$ * (1 + p.comissaoPct)) / divisorMin
    : null;

  const inviavel = precoSugeridoBruto === null || precoSugeridoBruto <= 0;

  return {
    precoSugerido: arredondar && precoSugeridoBruto ? roundUpTo50(precoSugeridoBruto) : precoSugeridoBruto,
    precoMinimo: arredondar && precoMinimoBruto ? roundUpTo50(precoMinimoBruto) : precoMinimoBruto,
    inviavel,
    motivoInviavel: inviavel
      ? `Descontos (${(p.descontoPct * 100).toFixed(0)}%) + comissão (${(p.comissaoPct * 100).toFixed(0)}%) + margem alvo (${(m * 100).toFixed(0)}%) ultrapassam 100% do preço`
      : null,
  };
}

/**
 * Preço do balcão ÷ (1 − taxas), arredondado para cima de R$ 0,50 em R$ 0,50.
 * Equivale a `sugerirPrecoDelivery({ custoUnit: precoVenda, plat, margemAlvo: 0 })`.
 *
 * @deprecated Nenhuma tela usa (o Comparativo de Canais passou para
 *   calcPrecoMesmoLucroDoBalcao em 12/2026). Mantido pelos testes antigos.
 */
export function calcPrecoBreakEven(precoVenda, plat) {
  const r = sugerirPrecoDelivery({
    custoUnit: precoVenda, // usa o preço atual como "custo" → preço que cobre as taxas
    plat,
    margemAlvo: 0,
    arredondar: true,
  });
  return r.inviavel ? null : r.precoSugerido;
}

// ─────────────────────────────────────────────────────────────────────────
// APP-25/26/27: NOVO MODELO COMPLETO DE PRECIFICAÇÃO DELIVERY
// ─────────────────────────────────────────────────────────────────────────
//
// O modelo legado acima (calcResultadoDelivery, sugerirPrecoDelivery) NÃO
// considera custos fixos do mês nem imposto. A testadora reclamou: "Eu não
// tô diluindo o custo fixo, eu não tô colocando esses 8% lá. O custo do mês
// tem que entrar lá também."
//
// Esta nova função delega ao engine unificado em `precificacao.js` e adiciona
// TODOS os componentes:
//   - Lucro desejado delivery (configurável independente do balcão)
//   - Custos fixos % (mesmo do balcão)
//   - Imposto %
//   - Comissão % (taxa_plataforma)
//   - Taxa pagamento online % (comissao_app, agora interpretado como %)
//   - Cupom recorrente em R$ (desconto_promocao, agora R$)
//   - Frete subsidiado em R$ (taxa_entrega)
//
// Mantém o legado pra não quebrar telas existentes; novas telas devem usar este.
// (12/2026: cupom e frete por PEDIDO ÷ itens_por_pedido; mensalidade ÷ unidades_mes.)

import { calcularPrecoDelivery as _engCalcDelivery, compararDeliveryVsBalcao as _engCompara } from './precificacao';
import { formatPercentBR, formatCurrency } from './calculations';
import { calcLucroPorVenda, calcLucroVendaDelivery, calcPrecoParaLucroReais } from './breakeven';

// Perdas (configuracao.margem_seguranca, decimal) do contexto financeiro
// (buildContextoFinanceiro → margemSegurancaPerc). O preço do delivery já as
// inclui (calcularPrecoDelivery); o lucro tem que tirá-las também.
function perdasDoContexto(contexto) {
  const n = Number(contexto?.margemSegurancaPerc);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Contas do mês (salário + contas fixas) em R$ que UMA unidade carrega no
 * balcão: fixo% × preço do balcão. É esse mesmo R$ que a unidade carrega no
 * delivery — o custo fixo do mês não aumenta porque a venda foi pelo iFood.
 *
 * Bug 12/2026: o delivery cobrava o fixo como % do PRÓPRIO preço. Com 61% de
 * contas do mês + 30,2% do iFood o divisor ficava em 8,75% e o "mesmo lucro"
 * de um Beijinho de R$ 2,65 saía R$ 11,16 (correto: R$ 3,72).
 *
 * null quando não há preço de balcão (quem chama cai no fixo % legado).
 */
export function fixoReaisPorUnidade({ precoBalcao, contexto }) {
  const p = Number(precoBalcao);
  if (!(Number.isFinite(p) && p > 0)) return null;
  const f = Number(contexto?.fixoPerc);
  return p * (Number.isFinite(f) && f > 0 ? f : 0);
}

/**
 * Preço sugerido delivery completo (APP-25).
 *
 * @param {object} params
 * @param {number} params.cmv          - CMV em R$ (insumos + embalagem)
 * @param {object} params.plat         - row delivery_config
 * @param {object} params.contexto     - financeiro: { lucroPerc, fixoPerc, impostoPerc } em decimal
 * @param {number} [params.precoBalcao] - preço do produto no balcão. Com ele, as contas
 *   do mês entram em R$ (fixoReaisPorUnidade) e não como % do preço do delivery.
 * @returns {object} resultado completo do engine
 */
export function calcSugestaoDeliveryCompleta({ cmv, plat, contexto, precoBalcao }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  // Semântica canônica (mapa em deliveryAdapter.js): comissão = taxa_plataforma;
  // pagamento online = comissao_app; outras taxas = outros_perc (somadas ao
  // pagamento online: o engine trata as duas como % sobre o preço).
  const comissaoPerc = safe(plat?.taxa_plataforma) / 100;
  const taxaOnlinePerc = safe(plat?.comissao_app) / 100;
  const outrosPerc = safe(plat?.outros_perc) / 100;
  const porUn = custosPorUnidadeDaPlataforma(plat);
  const r = _engCalcDelivery({
    cmv,
    lucroPerc: safe(contexto?.lucroPerc),
    fixoPerc: safe(contexto?.fixoPerc),
    impostoPerc: safe(contexto?.impostoPerc),
    comissaoPerc,
    taxaPagamentoOnlinePerc: taxaOnlinePerc + outrosPerc,
    cupomR: porUn.cupomR,
    freteSubsidiadoR: porUn.freteR,
    mensalidadeR: porUn.mensalidadeR,
    margemSegurancaPerc: safe(contexto?.margemSegurancaPerc),
    fixoReais: fixoReaisPorUnidade({ precoBalcao, contexto }),
  });
  if (comissaoPendente(plat)) {
    // Comissão em branco (Keeta, plataforma desconhecida): sem 0% silencioso.
    return {
      ...r,
      preco: 0,
      comissaoPendente: true,
      validacao: { ok: false, nivel: 'inviavel', mensagem: 'Preencha a comissão da plataforma para calcular.' },
    };
  }
  return r;
}

/**
 * Preço delivery que entrega o MESMO LUCRO LÍQUIDO em R$ por venda que o balcão.
 *
 * MOTIVAÇÃO (Sessão 28.34 — bug reportado pelo usuário):
 * O card/coluna "MESMO LUCRO" antes passava o lucro % do balcão como `lucroPerc`
 * alvo no delivery (via calcSugestaoDeliveryCompleta). Isso preserva a MARGEM %,
 * NÃO o R$. Como o delivery tem custos variáveis diferentes do balcão (entra
 * comissão da plataforma, sai a maquininha), o R$ resultante não batia com o do
 * balcão — o usuário via "Pra ter R$ 1,83 de lucro" mas o preço só rendia R$ 1,39.
 *
 * Aqui invertemos a fórmula para fixar o LUCRO EM R$ (não a margem %):
 *   lucro = preco − cmv×(1 + perdas) − fixoR$ − custosAbsolutos − preco×variavel%
 *   custosAbsolutos = cupom e entrega por unidade (por pedido ÷ itens_por_pedido)
 *                   + mensalidade por unidade (÷ unidades_mes)
 *   ⟹ preco = (lucroAlvoR$ + cmv×(1 + perdas) + fixoR$ + custosAbsolutos) / (1 − variavel%)
 * (perdas = contexto.margemSegurancaPerc — calcPrecoParaLucroReais em breakeven.js)
 *
 * fixoR$ = fixo% × preço do BALCÃO (fixoReaisPorUnidade): a unidade carrega no
 * delivery o mesmo R$ de contas do mês que carrega no balcão. Bug 12/2026:
 * antes o fixo era % do preço do delivery (divisor 1 − fixo% − variavel%) e,
 * com 61% de contas do mês + iFood, o preço explodia (Beijinho R$ 2,65 → R$ 11,16).
 * Sem `precoBalcao` cai no fixo % legado.
 *
 * onde variavel% = imposto(+desconto) + comissão + outros (mesma base que o
 * delivery usa em calcSugestaoDeliveryCompleta), garantindo que o preço gerado
 * renda exatamente `lucroAlvoReais` de lucro líquido por venda.
 *
 * @param {object} params
 * @param {number} params.cmv            - CMV em R$ (insumos + embalagem)
 * @param {number} params.lucroAlvoReais - Lucro líquido em R$ que se quer igualar (o do balcão)
 * @param {object} params.plat           - row delivery_config
 * @param {object} params.contexto       - { fixoPerc, impostoPerc, margemSegurancaPerc } em decimal
 * @param {number} [params.precoBalcao]  - preço no balcão (contas do mês em R$ por unidade)
 * @returns {{ preco:number, lucroReais:number, fixoReais:number, divisor:number, inviavel:boolean, validacao:{ok:boolean, nivel:string, mensagem:string} }}
 */
export function calcPrecoMesmoLucroReais({ cmv, lucroAlvoReais, plat, contexto, precoBalcao }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const impostoPerc = safe(contexto?.impostoPerc);
  const comissaoPerc = (safe(plat?.taxa_plataforma) + safe(plat?.comissao_app)) / 100;
  const outrosPerc = safe(plat?.outros_perc) / 100;
  const fixoR = fixoReaisPorUnidade({ precoBalcao, contexto });
  // Fixo em R$ do balcão (numerador); sem preço de balcão, o % legado (divisor).
  const fixoPerc = fixoR === null ? safe(contexto?.fixoPerc) : 0;
  // Cupom/entrega por pedido ÷ unidades no pedido; mensalidade ÷ unidades no mês.
  const { cupomR, freteR, mensalidadeR } = custosPorUnidadeDaPlataforma(plat);

  const variavelPerc = impostoPerc + comissaoPerc + outrosPerc;
  const custosAbsolutos = cupomR + freteR + mensalidadeR + (fixoR ?? 0);
  const divisor = 1 - fixoPerc - variavelPerc;
  const lucroAlvo = safe(lucroAlvoReais);
  const cmvR = safe(cmv);

  if (comissaoPendente(plat)) {
    return {
      preco: 0, lucroReais: 0, fixoReais: fixoR ?? 0, divisor, inviavel: true, comissaoPendente: true,
      validacao: { ok: false, nivel: 'inviavel', mensagem: 'Preencha a comissão da plataforma para calcular.' },
    };
  }

  if (!(divisor > 0)) {
    return {
      preco: 0,
      lucroReais: 0,
      fixoReais: fixoR ?? 0,
      divisor,
      inviavel: true,
      validacao: {
        ok: false,
        nivel: 'inviavel',
        mensagem: fixoR !== null
          ? `Comissão + taxas + imposto (${formatPercentBR((1 - divisor) * 100, 1)}) já consomem 100% ou mais do preço.`
          : `Custos fixos + variáveis (${formatPercentBR((1 - divisor) * 100, 1)}) já consomem 100% ou mais do preço.`,
      },
    };
  }

  // Perdas: o custo pesa (1 + perdas), igual ao preço sugerido e ao lucro
  // (calcLucroDeliveryLiquido). Antes ficavam de fora e o preço "mesmo lucro"
  // rendia menos que o lucro prometido.
  const preco = calcPrecoParaLucroReais({
    lucroReais: lucroAlvo,
    custo: cmvR,
    fixasPerc: fixoPerc,
    variaveisPerc: variavelPerc,
    perdasPerc: perdasDoContexto(contexto),
    custosAbsolutos,
  });
  const inviavel = !(preco > 0);
  const precoFinal = Number.isFinite(preco) ? preco : 0;
  return {
    preco: precoFinal,
    lucroReais: lucroAlvo, // por construção, o preço rende exatamente esse R$
    // Contas do mês em R$ que esta unidade carrega (mesmo R$ do balcão).
    fixoReais: fixoR !== null ? fixoR : precoFinal * safe(contexto?.fixoPerc),
    divisor,
    inviavel,
    validacao: { ok: !inviavel, nivel: inviavel ? 'inviavel' : 'ok', mensagem: '' },
  };
}

/**
 * Tour desktop final (067–068): preço MÍNIMO no delivery = o que paga todos
 * os custos (ingredientes + perdas, contas do mês em R$ do balcão, comissão,
 * pagamento online, imposto, cupom/entrega) com lucro ZERO. Abaixo dele,
 * cada venda dá prejuízo. Antes a coluna "Mínimo" mostrava o preço da meta
 * de lucro do Financeiro (maior que o "mesmo lucro do balcão").
 * @returns {{ preco:number, ok:boolean, resultado:object }}
 */
export function calcPrecoMinimoDelivery({ cmv, plat, contexto, precoBalcao }) {
  const r = calcPrecoMesmoLucroReais({ cmv, lucroAlvoReais: 0, plat, contexto, precoBalcao });
  const ok = !!(r && !r.inviavel && Number.isFinite(r.preco) && r.preco > 0);
  return { preco: ok ? r.preco : 0, ok, resultado: r };
}

/**
 * Situação do preço que a pessoa cobra no delivery (cor da célula "Meu preço"):
 *  - 'prejuizo': abaixo do mínimo (cada venda perde dinheiro) → vermelho;
 *  - 'abaixoDoBalcao': dá lucro, mas menos que no balcão → sem cor de erro;
 *  - 'ok': ganha pelo menos o mesmo que no balcão (ou, sem balcão para
 *    comparar, acima do mínimo) → verde;
 *  - null: sem preço ou sem mínimo calculável.
 * Centavo a centavo (empatar no mínimo não é prejuízo).
 */
export function situacaoDoMeuPrecoDelivery({ meuPreco, minimo, mesmoLucro } = {}) {
  const c = (v) => Math.round(Number(v) * 100);
  const meu = Number(meuPreco);
  if (!(meu > 0) || !(Number(minimo) > 0)) return null;
  if (c(meu) < c(minimo)) return 'prejuizo';
  if (Number(mesmoLucro) > 0 && c(meu) < c(mesmoLucro)) return 'abaixoDoBalcao';
  return 'ok';
}

/**
 * Lucro LÍQUIDO de vender `precoVenda` numa plataforma — a mesma conta da
 * composição de "Simulação no <plataforma>" (SimulacaoProdutoScreen) e a
 * inversa exata de calcPrecoMesmoLucroReais:
 *
 *   lucro = preco − cmv×(1 + perdas) − preco×(fixo% + imposto% + comissão% + online% + outros%)
 *           − cupom e entrega por unidade − mensalidade por unidade
 *
 * Auditoria 12/2026: as perdas (margem_seguranca) entram no preço do delivery
 * mas não saíam do lucro — o delivery sobrava mais que a conta do preço.
 *
 * Bug 2026-11-11: "Preços do Delivery" mostrava calcResultadoDelivery (sem
 * custos do mês nem imposto) — hambúrguer a R$ 30 no iFood 27% aparecia com
 * R$ 5,85 de lucro quando dava −R$ 3,45.
 *
 * @param {object} params
 * @param {number} params.precoVenda
 * @param {number} params.cmv        - custo no delivery (CMV + embalagem de delivery)
 * @param {object} params.plat       - row delivery_config
 * @param {object} params.contexto   - { fixoPerc, impostoPerc, margemSegurancaPerc } em decimal
 * @param {number} [params.precoBalcao] - preço no balcão: as contas do mês saem em R$
 *   (fixo% × preço do balcão, fixoReaisPorUnidade), o mesmo R$ que a unidade carrega
 *   no balcão. Sem ele, fixo% × preço do delivery (legado).
 */
export function calcLucroDeliveryLiquido({ precoVenda, cmv, plat, contexto, precoBalcao }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const preco = safe(precoVenda);
  const custo = safe(cmv);
  const fixoR = fixoReaisPorUnidade({ precoBalcao, contexto });
  const fixoPerc = fixoR === null ? safe(contexto?.fixoPerc) : 0;
  const impostoPerc = safe(contexto?.impostoPerc);
  const comissaoPerc = (safe(plat?.taxa_plataforma) + safe(plat?.comissao_app) + safe(plat?.outros_perc)) / 100;
  // R$ por unidade: cupom/entrega do pedido ÷ unidades no pedido; mensalidade ÷ unidades no mês.
  const { cupomR, freteR, mensalidadeR } = custosPorUnidadeDaPlataforma(plat);
  const pendente = comissaoPendente(plat);

  const perdasPerc = perdasDoContexto(contexto);
  if (!(preco > 0)) {
    return {
      preco: 0, cmv: custo, fixoPerc, impostoPerc, comissaoPerc, perdasPerc, cupomR, freteR, mensalidadeR,
      comissaoPendente: pendente,
      valorFixos: 0, valorImposto: 0, valorComissao: 0, valorPerdas: 0,
      lucro: 0, margem: 0, margemParaMeta: 0, inviavel: true,
    };
  }

  const valorFixos = fixoR !== null ? fixoR : preco * fixoPerc;
  const valorImposto = preco * impostoPerc;
  const valorComissao = preco * comissaoPerc;
  // Mesma conta do balcão (calcLucroPorVenda) + cupom/frete (e o fixo do balcão) em R$.
  const v = calcLucroVendaDelivery({
    preco,
    custo,
    fixasPerc: fixoPerc,
    variaveisPerc: impostoPerc + comissaoPerc,
    perdasPerc,
    custosAbsolutos: cupomR + freteR + mensalidadeR + (fixoR ?? 0),
  });
  return {
    preco, cmv: custo, fixoPerc, impostoPerc, comissaoPerc, perdasPerc, cupomR, freteR, mensalidadeR,
    // Comissão em branco: o lucro sai sem comissão — a tela avisa para preencher.
    comissaoPendente: pendente,
    valorFixos, valorImposto, valorComissao, valorPerdas: v.valorPerdas,
    lucro: v.lucro, margem: v.margem, margemParaMeta: v.margemParaMeta,
    // Inviável = os % sobre o preço já comem 100% dele (nenhum preço resolve).
    // Prejuízo comum (lucro < 0) NÃO é inviável — a tela mostra o valor em vermelho.
    inviavel: fixoPerc + impostoPerc + comissaoPerc >= 1,
    // fixoPerc devolvido acima = fatia % do preço do delivery (0 quando o fixo é em R$).
  };
}

/**
 * Lucro líquido em R$ que o produto rende HOJE no balcão — a conta da Home
 * (calcLucroPorVenda):
 *   preço − custo do balcão × (1 + perdas) − preço × (custos do mês % + custos por venda %)
 * Nunca negativo (balcão no prejuízo → 0, e quem chama cai no fallback por margem %).
 * O custo é o do BALCÃO (sem a embalagem de delivery) — é o lucro que o
 * delivery tenta igualar.
 */
export function calcLucroLiquidoBalcao({ precoBalcao, cmvBalcao, contexto }) {
  const { lucro } = calcLucroPorVenda({
    preco: precoBalcao,
    custo: cmvBalcao,
    fixasPerc: contexto?.fixoPerc,
    variaveisPerc: contexto?.variavelPerc,
    perdasPerc: perdasDoContexto(contexto),
  });
  return Math.max(0, lucro);
}

/**
 * "Mesmo lucro do balcão": preço nesta plataforma que rende o MESMO lucro
 * líquido em R$ que o produto rende hoje no balcão. Conta única usada pela
 * Visão Geral (SimuladorLoteScreen), pela janela "Quanto cobro" do Hub e pelo
 * "Sugerido" de Preços do Delivery — antes cada tela montava os parâmetros à
 * mão e Preços do Delivery usava o custo NO DELIVERY também no lucro do balcão
 * (produto com embalagem de delivery mostrava outro número que a Visão Geral).
 *
 * @param {object} p
 * @param {number} p.precoBalcao
 * @param {number} p.cmvBalcao   - custo sem embalagem de delivery (lucro do balcão)
 * @param {number} [p.cmvDelivery] - custo no delivery (cmv + embalagem de delivery); padrão = cmvBalcao
 * @param {object} p.plat        - row delivery_config
 * @param {object} p.contexto    - { fixoPerc, impostoPerc, variavelPerc } em decimal
 * @returns {{ preco:number|null, lucroAlvo:number, resultado:object|null }}
 *   preco null = sem lucro no balcão para igualar ou conta inviável.
 */
export function calcPrecoMesmoLucroDoBalcao({ precoBalcao, cmvBalcao, cmvDelivery, plat, contexto }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const lucroAlvo = calcLucroLiquidoBalcao({ precoBalcao, cmvBalcao, contexto });
  if (!(lucroAlvo > 0)) return { preco: null, lucroAlvo: 0, resultado: null };
  const cmv = cmvDelivery == null || !Number.isFinite(Number(cmvDelivery)) ? safe(cmvBalcao) : safe(cmvDelivery);
  const r = calcPrecoMesmoLucroReais({ cmv, lucroAlvoReais: lucroAlvo, plat, contexto, precoBalcao });
  const ok = r && !r.inviavel && Number.isFinite(r.preco) && r.preco > 0;
  return { preco: ok ? r.preco : null, lucroAlvo, resultado: r };
}

/**
 * Maior comissão da plataforma (taxa_plataforma, em %) que ainda deixa lucro
 * líquido >= 0 vendendo a `precoVenda` (mesma conta de calcLucroDeliveryLiquido).
 * Usado na dica "Negocie a taxa". null se preço <= 0; 0 se nem com taxa 0 fecha.
 */
export function calcTaxaMaximaPlataforma({ precoVenda, cmv, plat, contexto, precoBalcao }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const preco = safe(precoVenda);
  if (!(preco > 0)) return null;
  const semTaxa = calcLucroDeliveryLiquido({ precoVenda: preco, cmv, plat: { ...plat, taxa_plataforma: 0 }, contexto, precoBalcao });
  return Math.max(0, (semTaxa.lucro / preco) * 100);
}

/**
 * Linhas do "Comparativo Canal vs Delivery" (ComparativoCanaisScreen): balcão +
 * cada plataforma, todas em lucro LÍQUIDO.
 *   balcão:   preço − custo×(1 + perdas) − preço×(fixos% + variáveis%)
 *   delivery: preço que rende o MESMO lucro do balcão (calcPrecoMesmoLucroDoBalcao,
 *             a mesma conta da Visão Geral e de Preços do Delivery), sem arredondar.
 *             Balcão sem lucro → preço que empata (lucro 0).
 * Auditoria 12/2026: antes era preço do balcão ÷ (1 − taxas) arredondado de
 * R$ 0,50 em R$ 0,50 (calcPrecoBreakEven) — outros números que as outras telas.
 *
 * @param {object} params
 * @param {object} params.item        - { precoVenda, custoUnitario, custoDelivery? }
 * @param {Array}  params.plataformas - rows delivery_config ativas
 * @param {object} params.contexto    - { fixoPerc, impostoPerc, variavelPerc, margemSegurancaPerc } em decimal
 * @returns {{ canais: Array, melhorIdx:number, piorIdx:number, temPrejuizo:boolean }}
 */
export function montarCanaisComparativo({ item, plataformas, contexto }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const custo = safe(item?.custoUnitario);
  // Plataformas usam o custo NO DELIVERY (ingredientes + embalagem de delivery).
  const custoDeliveryCanal = safe(item?.custoDelivery ?? item?.custoUnitario);
  const precoBalcao = safe(item?.precoVenda);

  const canais = [];
  const lucroBalcao = calcLucroPorVenda({
    preco: precoBalcao,
    custo,
    fixasPerc: contexto?.fixoPerc,
    variaveisPerc: contexto?.variavelPerc,
    perdasPerc: perdasDoContexto(contexto),
  }).lucro;
  canais.push({
    key: 'balcao',
    nome: 'Balcão',
    icon: 'shopping-bag',
    preco: precoBalcao,
    lucro: lucroBalcao,
    margem: precoBalcao > 0 ? (lucroBalcao / precoBalcao) * 100 : 0,
    inviavel: precoBalcao <= 0,
  });

  for (const plat of plataformas || []) {
    const mesmo = calcPrecoMesmoLucroDoBalcao({
      precoBalcao, cmvBalcao: custo, cmvDelivery: custoDeliveryCanal, plat, contexto,
    });
    let precoSugerido = mesmo.preco;
    if (precoSugerido === null && !(mesmo.lucroAlvo > 0) && precoBalcao > 0) {
      const empate = calcPrecoMesmoLucroReais({ cmv: custoDeliveryCanal, lucroAlvoReais: 0, plat, contexto, precoBalcao });
      precoSugerido = empate.inviavel ? null : empate.preco;
    }
    const inviavelPreco = precoSugerido === null || !(precoSugerido > 0);
    const preco = inviavelPreco ? 0 : precoSugerido;
    const r = calcLucroDeliveryLiquido({ precoVenda: preco, cmv: custoDeliveryCanal, plat, contexto, precoBalcao });
    const inviavel = inviavelPreco || r.inviavel;
    canais.push({
      key: `plat-${plat.id}`,
      nome: plat.plataforma,
      icon: 'smartphone',
      preco,
      lucro: inviavel ? 0 : r.lucro,
      margem: inviavel ? 0 : r.margem * 100,
      inviavel,
    });
  }

  // Melhor / pior margem (ignora inviáveis)
  let melhorIdx = -1;
  let piorIdx = -1;
  let melhorMargem = -Infinity;
  let piorMargem = Infinity;
  canais.forEach((c, i) => {
    if (c.inviavel) return;
    if (c.margem > melhorMargem) { melhorMargem = c.margem; melhorIdx = i; }
    if (c.margem < piorMargem) { piorMargem = c.margem; piorIdx = i; }
  });
  const temPrejuizo = canais.some(c => !c.inviavel && c.lucro < 0);
  return { canais, melhorIdx, piorIdx, temPrejuizo };
}

/**
 * Insight "Delivery vs Balcão" do Relatório: o produto que mais perde lucro
 * no delivery, comparando o lucro por venda no balcão com o lucro no preço
 * SALVO de cada plataforma ativa.
 *
 * Fonte dos dados (auditoria 12/2026): o Relatório lia `delivery_produtos`
 * (produtos só de delivery: nome + preco_venda) procurando `produto_id`,
 * `preco_delivery` e `comissao_percent` — colunas que não existem. O insight
 * nunca aparecia e a comissão nunca era contada. Os preços de delivery dos
 * produtos ficam em `produto_preco_delivery` (produto × plataforma) e a
 * comissão na plataforma (`delivery_config.taxa_plataforma` + `comissao_app`
 * + `outros_perc`). O lucro no delivery é o de "Preços do Delivery"
 * (calcLucroDeliveryLiquido: perdas, custos do mês, imposto, comissão, cupom, frete).
 *
 * @param {object} p
 * @param {Array<{id:any, nome:string, lucro:number, custoDelivery:number, precoBalcao?:number}>} p.produtos
 *   lucro = lucro de uma venda no balcão; custoDelivery = custo com a embalagem de delivery;
 *   precoBalcao = preço no balcão (contas do mês em R$ por unidade, fixoReaisPorUnidade)
 * @param {Array<{produto_id:any, plataforma_id:any, preco_venda:number}>} p.precosDelivery
 * @param {Array} p.plataformas - rows delivery_config ATIVAS
 * @param {object} p.contexto   - { fixoPerc, impostoPerc, margemSegurancaPerc } em decimal
 * @returns {{ produto:string, plataforma:string, diffPercent:number, lucroBalcao:number, lucroDelivery:number } | null}
 */
export function piorProdutoNoDelivery({ produtos, precosDelivery, plataformas, contexto }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const platPorId = {};
  (plataformas || []).forEach((pl) => { if (pl && pl.id != null) platPorId[String(pl.id)] = pl; });
  const prodPorId = {};
  (produtos || []).forEach((pr) => { if (pr && pr.id != null) prodPorId[String(pr.id)] = pr; });

  let pior = null;
  for (const row of precosDelivery || []) {
    const prod = prodPorId[String(row?.produto_id)];
    const plat = platPorId[String(row?.plataforma_id)];
    const preco = safe(row?.preco_venda);
    if (!prod || !plat || !(preco > 0)) continue;
    const lucroBalcao = safe(prod.lucro);
    if (!(lucroBalcao > 0)) continue;
    const r = calcLucroDeliveryLiquido({ precoVenda: preco, cmv: prod.custoDelivery, plat, contexto, precoBalcao: prod.precoBalcao });
    const diffPercent = ((lucroBalcao - r.lucro) / lucroBalcao) * 100;
    if (!(diffPercent > 0)) continue;
    if (!pior || diffPercent > pior.diffPercent) {
      pior = { produto: prod.nome, plataforma: plat.plataforma, diffPercent, lucroBalcao, lucroDelivery: r.lucro };
    }
  }
  return pior;
}

/**
 * Item de "Preços do Delivery" que é combo (id "combo-5"). Combos ficam em
 * delivery_combos; produto_preco_delivery.produto_id é BIGINT com chave para
 * `produtos` — gravar "combo-5" ali falhava. O preço do combo se ajusta na
 * tela Combos, então essas linhas são só simulação.
 */
export function isItemComboDelivery(item) {
  return item?.tipo === 'combo' || String(item?.id ?? '').startsWith('combo-');
}

export const compararDeliveryVsBalcao = _engCompara;

/**
 * Tudo o que a janela "Preço no <plataforma>" (SimulacaoProdutoContent, aberta
 * pela Visão Geral do Delivery) mostra, numa conta só. Rodada 5 (H40): os
 * números da janela saem daqui e os testes conferem com o Beijinho/Brigadeiro
 * de referência (__tests__/deliverySimulacaoJanela.test.mjs).
 *
 * @param {object} p
 * @param {number} p.cmv           - custo no balcão (ingredientes + embalagem do produto)
 * @param {number} [p.cmvDelivery] - custo no delivery (cmv + embalagem de entrega); padrão = cmv
 * @param {number} p.precoBalcao   - preço vendendo direto
 * @param {object} p.plat          - row delivery_config
 * @param {object} p.contexto      - buildContextoFinanceiro
 * @param {number} [p.precoEscolhido] - preço digitado para a plataforma
 * @returns {{
 *   lucroBalcao:number, lucroPercBalcao:number,
 *   sugerido:object, mesmoLucro:object|null,
 *   resultado:object|null,
 *   partes:Array<{chave:string, perc?:number, valor:number}>,
 * }}
 *   partes = o que sai do preço escolhido (valores positivos); preço − Σ partes = lucro.
 */
export function simularPrecoNaPlataforma({ cmv, cmvDelivery, precoBalcao, plat, contexto, precoEscolhido }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const custo = safe(cmv);
  const custoDel = cmvDelivery == null || !Number.isFinite(Number(cmvDelivery)) ? custo : safe(cmvDelivery);
  const balcao = safe(precoBalcao);
  const lucroBalcao = calcLucroLiquidoBalcao({ precoBalcao: balcao, cmvBalcao: custo, contexto });
  // Tour desktop final (069): o lucro de verdade no balcão (pode ser negativo).
  // lucroBalcao acima é o ALVO do "mesmo lucro" (nunca negativo).
  const lucroBalcaoReal = balcao > 0
    ? calcLucroPorVenda({
        preco: balcao, custo, fixasPerc: contexto?.fixoPerc, variaveisPerc: contexto?.variavelPerc, perdasPerc: perdasDoContexto(contexto),
      }).lucro
    : 0;
  const minimo = calcPrecoMinimoDelivery({ cmv: custoDel, plat, contexto, precoBalcao: balcao });
  const lucroPercBalcao = balcao > 0 ? lucroBalcao / balcao : 0;
  const sugerido = calcSugestaoDeliveryCompleta({ cmv: custoDel, plat, contexto, precoBalcao: balcao });
  const mesmoLucro = balcao > 0 && lucroBalcao > 0
    ? calcPrecoMesmoLucroReais({ cmv: custoDel, lucroAlvoReais: lucroBalcao, plat, contexto, precoBalcao: balcao })
    : null;

  const preco = safe(precoEscolhido);
  const resultado = preco > 0
    ? calcLucroDeliveryLiquido({ precoVenda: preco, cmv: custoDel, plat, contexto, precoBalcao: balcao })
    : null;

  const partes = [];
  if (resultado) {
    const comissao = safe(plat?.taxa_plataforma) / 100;
    const online = safe(plat?.comissao_app) / 100;
    const outros = safe(plat?.outros_perc) / 100;
    const { cupomR: cupom, freteR: frete, mensalidadeR: mensalidade } = custosPorUnidadeDaPlataforma(plat);
    partes.push({ chave: 'custo', valor: custoDel });
    if (resultado.valorPerdas > 0) partes.push({ chave: 'perdas', perc: resultado.perdasPerc, valor: resultado.valorPerdas });
    partes.push({ chave: 'contas', valor: resultado.valorFixos });
    if (resultado.valorImposto > 0) partes.push({ chave: 'imposto', perc: resultado.impostoPerc, valor: resultado.valorImposto });
    partes.push({ chave: 'comissao', perc: comissao, valor: preco * comissao });
    if (online > 0) partes.push({ chave: 'online', perc: online, valor: preco * online });
    if (outros > 0) partes.push({ chave: 'outros', perc: outros, valor: preco * outros });
    if (cupom > 0) partes.push({ chave: 'cupom', valor: cupom });
    if (frete > 0) partes.push({ chave: 'frete', valor: frete });
    if (mensalidade > 0) partes.push({ chave: 'mensalidade', valor: mensalidade });
  }
  return { lucroBalcao, lucroBalcaoReal, lucroPercBalcao, sugerido, mesmoLucro, minimo, resultado, partes };
}

/**
 * Tour desktop final (069): o que o produto rende hoje no balcão, em palavras
 * simples. Prejuízo é "perde", nunca "ganha R$ 0,00".
 */
export function fraseDoBalcao({ precoBalcao, lucro } = {}) {
  const p = Number(precoBalcao);
  if (!(p > 0)) return 'Este produto ainda não tem preço de venda direta.';
  const l = Math.round((Number(lucro) || 0) * 100) / 100;
  const por = `No balcão, por ${formatCurrency(p)}, você`;
  if (l > 0) return `${por} ganha ${formatCurrency(l)} em cada um.`;
  if (l < 0) return `${por} perde ${formatCurrency(-l)} em cada um.`;
  return `${por} empata: não sobra lucro.`;
}

/**
 * Tour v6 (item 10, final-desktop 065): dica de cada produto em "Quanto você
 * cobra no <plataforma>" (Delivery Hub). Com lucro no balcão: "ganha o mesmo
 * com R$ X". Produto em PREJUÍZO no balcão não tem lucro para igualar e ficava
 * sem dica nenhuma: agora mostra o mínimo (preço que paga todos os custos no
 * delivery, lucro zero).
 * @returns {{ tipo:'mesmoLucro'|'minimo'|null, preco:number|null }}
 */
export function dicaPrecoNaPlataforma({ precoBalcao, cmvBalcao, cmvDelivery, plat, contexto }) {
  const mesmo = calcPrecoMesmoLucroDoBalcao({ precoBalcao, cmvBalcao, cmvDelivery, plat, contexto });
  if (mesmo.preco != null) return { tipo: 'mesmoLucro', preco: mesmo.preco };
  const cmv = cmvDelivery == null || !Number.isFinite(Number(cmvDelivery)) ? Number(cmvBalcao) || 0 : Number(cmvDelivery);
  if (!(cmv > 0)) return { tipo: null, preco: null };
  const min = calcPrecoMinimoDelivery({ cmv, plat, contexto, precoBalcao });
  return min.ok ? { tipo: 'minimo', preco: min.preco } : { tipo: null, preco: null };
}

/**
 * Tour v7 mobile: na Visão geral (celular), sem o preço de "mesmo lucro" (ex.:
 * produto em prejuízo no balcão) a linha dizia só "No iFood Entrega", enquanto a
 * aba Plataformas mostra "sem prejuízo a partir de R$ X". Agora as duas dizem o
 * mesmo. Retorna o texto antes do preço e o preço (null = sem valor).
 */
export function fraseDaPlataformaSemMesmoLucro({ plataforma, pendente = false, minimo } = {}) {
  const nome = String(plataforma || '').trim() || 'delivery';
  if (pendente) return { texto: ` · No ${nome}: falta a comissão`, preco: null };
  const p = Number(minimo?.preco);
  if (minimo?.ok && Number.isFinite(p) && p > 0) return { texto: ` · No ${nome}, sem prejuízo a partir de `, preco: p };
  return { texto: ` · No ${nome}`, preco: null };
}
