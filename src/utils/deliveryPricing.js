/**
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
 * NOMENCLATURA DAS COLUNAS DA TABELA `delivery_plataformas` (idem `plat.*`):
 *   plat.taxa_plataforma   → comissão % (legacy nome — herdado do schema antigo)
 *   plat.comissao_app      → idem (alias usado em algumas telas)
 *   plat.desconto_promocao → desconto % aplicado em campanha
 *   plat.embalagem_extra   → cupom R$ (legacy nome — historicamente era "embalagem")
 *   plat.taxa_entrega      → frete cobrado do cliente em R$
 */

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
 * Normaliza configuração de plataforma para o shape canônico esperado pelas funções.
 * Aceita os múltiplos nomes legacy.
 */
export function normalizePlatform(plat) {
  return {
    nome: plat?.plataforma || plat?.nome || 'Plataforma',
    // Audit (CRÍTICO delivery): semântica CANÔNICA = DeliveryPlataformasScreen /
    // deliveryAdapter — taxa_plataforma = comissão %, comissao_app = taxa de
    // pagamento online %, outros_perc = outras taxas %, desconto_promocao = cupom R$.
    // Somamos os três % (todos são custos reais sobre a venda). `embalagem_extra`
    // era o "Cupom R$" do editor antigo do Hub — mantido como fallback aditivo.
    comissaoPct: (safeNum(plat?.taxa_plataforma) + safeNum(plat?.comissao_app) + safeNum(plat?.outros_perc)) / 100,
    descontoPct: 0,
    cupomR$: safeNum(plat?.desconto_promocao) + safeNum(plat?.embalagem_extra),
    taxaEntregaR$: safeNum(plat?.taxa_entrega),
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
 * Versão "simples" — mantida apenas para preservar compatibilidade com o card
 * "preço sugerido para cobrir taxa" (que NÃO considera margem, só break-even).
 * Equivale a `sugerirPrecoDelivery({ custoUnit: precoVenda, plat, margemAlvo: 0 })`.
 *
 * @deprecated Prefira `sugerirPrecoDelivery` nas novas telas. Mantido para
 *   minimizar diff em DeliveryPrecosScreen + ComparativoCanaisScreen.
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

import { calcularPrecoDelivery as _engCalcDelivery, compararDeliveryVsBalcao as _engCompara } from './precificacao';
import { formatPercentBR } from './calculations';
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
  // Sessão 28.14 + 28.23 — BUG FIX dupla:
  // 1. cupomR (28.14): de desconto_promocao % pra embalagem_extra R$ (alinhar com normalizePlatform)
  // 2. comissão (28.23): UI de plataforma escreve "Comissão" em `comissao_app` (legacy nome).
  //    Engine antes usava só `taxa_plataforma` → mostrava 0%. Agora usa o fallback igual normalizePlatform.
  // Audit: semântica canônica (ver normalizePlatform) — comissão = taxa_plataforma;
  // taxa de pagamento online = comissao_app; cupom R$ = desconto_promocao.
  const impostoComDesconto = safe(contexto?.impostoPerc);
  const comissaoPerc = safe(plat?.taxa_plataforma) / 100;
  const taxaOnlinePerc = safe(plat?.comissao_app) / 100;
  // Sessão 28.27: novo campo "Outros %" pra taxas embutidas (marketing, fundo
  // de propaganda, etc) que o user contrata com a plataforma. Soma como mais
  // um custo variável.
  const outrosPerc = safe(plat?.outros_perc) / 100;
  return _engCalcDelivery({
    cmv,
    lucroPerc: safe(contexto?.lucroPerc),
    fixoPerc: safe(contexto?.fixoPerc),
    impostoPerc: impostoComDesconto,
    comissaoPerc,
    // Sessão 28.23: taxaPagamentoOnline desativada (não tem campo dedicado no schema atual,
    // o `comissao_app` virou o campo de "Comissão" na UI). Deixa em 0 pra não dobrar.
    // Sessão 28.27: usamos esse slot pra "outros %" — engine só somava esse campo
    // como variável, mesmo efeito final. Mantém compatibilidade pra simulações antigas
    // (onde outros_perc não existe → fallback 0).
    taxaPagamentoOnlinePerc: taxaOnlinePerc + outrosPerc,
    cupomR: safe(plat?.desconto_promocao) + safe(plat?.embalagem_extra),
    freteSubsidiadoR: safe(plat?.taxa_entrega),
    margemSegurancaPerc: safe(contexto?.margemSegurancaPerc),
    fixoReais: fixoReaisPorUnidade({ precoBalcao, contexto }),
  });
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
  const cupomR = safe(plat?.desconto_promocao) + safe(plat?.embalagem_extra);
  const freteR = safe(plat?.taxa_entrega);

  const variavelPerc = impostoPerc + comissaoPerc + outrosPerc;
  const custosAbsolutos = cupomR + freteR + (fixoR ?? 0);
  const divisor = 1 - fixoPerc - variavelPerc;
  const lucroAlvo = safe(lucroAlvoReais);
  const cmvR = safe(cmv);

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
 * Lucro LÍQUIDO de vender `precoVenda` numa plataforma — a mesma conta da
 * composição de "Simulação no <plataforma>" (SimulacaoProdutoScreen) e a
 * inversa exata de calcPrecoMesmoLucroReais:
 *
 *   lucro = preco − cmv×(1 + perdas) − preco×(fixo% + imposto% + comissão% + online% + outros%) − cupomR$ − freteR$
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
  const cupomR = safe(plat?.desconto_promocao) + safe(plat?.embalagem_extra);
  const freteR = safe(plat?.taxa_entrega);

  const perdasPerc = perdasDoContexto(contexto);
  if (!(preco > 0)) {
    return {
      preco: 0, cmv: custo, fixoPerc, impostoPerc, comissaoPerc, perdasPerc, cupomR, freteR,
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
    custosAbsolutos: cupomR + freteR + (fixoR ?? 0),
  });
  return {
    preco, cmv: custo, fixoPerc, impostoPerc, comissaoPerc, perdasPerc, cupomR, freteR,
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
 *   delivery: calcLucroDeliveryLiquido no preço que repassa a taxa (calcPrecoBreakEven)
 * Antes (até 2026-11-11) os dois canais eram lucro bruto (sem custos do mês,
 * maquininha nem imposto).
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
    const precoSugerido = calcPrecoBreakEven(precoBalcao, plat);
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
    const cupom = safe(plat?.desconto_promocao) + safe(plat?.embalagem_extra);
    const frete = safe(plat?.taxa_entrega);
    partes.push({ chave: 'custo', valor: custoDel });
    if (resultado.valorPerdas > 0) partes.push({ chave: 'perdas', perc: resultado.perdasPerc, valor: resultado.valorPerdas });
    partes.push({ chave: 'contas', valor: resultado.valorFixos });
    if (resultado.valorImposto > 0) partes.push({ chave: 'imposto', perc: resultado.impostoPerc, valor: resultado.valorImposto });
    partes.push({ chave: 'comissao', perc: comissao, valor: preco * comissao });
    if (online > 0) partes.push({ chave: 'online', perc: online, valor: preco * online });
    if (outros > 0) partes.push({ chave: 'outros', perc: outros, valor: preco * outros });
    if (cupom > 0) partes.push({ chave: 'cupom', valor: cupom });
    if (frete > 0) partes.push({ chave: 'frete', valor: frete });
  }
  return { lucroBalcao, lucroPercBalcao, sugerido, mesmoLucro, resultado, partes };
}
