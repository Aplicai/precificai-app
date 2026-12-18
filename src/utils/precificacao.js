/**
 * Engine unificada de precificação — APP-19, 20, 21, 22, 25, 26, 27, 27b.
 *
 * Concentra TODA a lógica de cálculo de preço sugerido (balcão, delivery, combo)
 * em um único lugar. Antes, cada tela calculava por conta própria, gerando
 * divergências de nomenclatura ("lucro" significava coisas diferentes em
 * cada lugar) e fórmulas incompletas (custos fixos não entrando no delivery
 * por exemplo).
 *
 * MÉTODO PRECIFICAÍ — markup divisor por percentuais:
 *
 *   Preço = (CMV + CustosAbsolutos) / [1 - (Lucro% + Fixo% + Variavel%...)]
 *
 * Validação obrigatória: soma dos % < 100%, senão retorna { inviavel: true }.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CONVENÇÕES DE NOMENCLATURA (APP-21):
 *
 * Todos os percentuais aqui são DECIMAIS (0.15 = 15%), sempre sobre o
 * preço de venda — nunca sobre custo.
 *
 * - CMV (R$)              = soma dos custos dos insumos + embalagens + preparos
 * - CMV (%)               = CMV(R$) / Preço × 100  (resultado, não input)
 * - Margem de contribuição (R$) = Preço − CMV − CustosVariáveis
 * - Lucro líquido (R$)    = Preço − CMV − CustosVariáveis − CustosFixosDiluidos
 * - Custo Fixo %          = CustosDoMês / FaturamentoMensal
 *
 * ─────────────────────────────────────────────────────────────────────────
 */
import { parseDecimalBR, formatNumberBR, formatPercentBR } from './calculations';
import { arredondarPrecoSugerido } from './breakeven';

/** Soma defensiva: ignora NaN/null/undefined. */
function safe(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

/**
 * Validação canônica do markup divisor.
 *
 * @param {number} somaPerc - Soma de todos os percentuais (decimais, 0-1+)
 * @returns {object} { ok, nivel, mensagem }
 *   - ok: true se a soma é estritamente < 1
 *   - nivel: 'ok' | 'aviso' | 'critico' | 'inviavel'
 *   - mensagem: texto explicativo pra UI
 */
export function validarSomaPercentual(somaPerc) {
  const s = safe(somaPerc);
  if (s >= 1) {
    return {
      ok: false,
      nivel: 'inviavel',
      mensagem: `Seus percentuais somam ${formatPercentBR(s * 100, 1)} do preço, ou seja, é impossível ter lucro com esses parâmetros. Reveja seus custos fixos, variáveis ou margem desejada.`,
    };
  }
  if (s >= 0.85) {
    return {
      ok: true,
      nivel: 'critico',
      mensagem: `Seus custos somados (${formatPercentBR(s * 100, 1)}) deixam apenas ${formatPercentBR((1 - s) * 100, 1)} para os ingredientes. Margem muito apertada: só funciona com produtos de ingredientes muito baratos.`,
    };
  }
  if (s >= 0.7) {
    return {
      ok: true,
      nivel: 'aviso',
      mensagem: `Seus custos + lucro consomem ${formatPercentBR(s * 100, 1)} do preço. Sobra pouco para os ingredientes (${formatPercentBR((1 - s) * 100, 1)}).`,
    };
  }
  return { ok: true, nivel: 'ok', mensagem: '' };
}

/**
 * Calcula preço sugerido pelo método Precificaí (markup divisor).
 *
 * @param {object} params
 * @param {number} params.cmv             - Custo do produto em R$
 * @param {number} params.lucroPerc       - Lucro desejado em decimal (0.15 = 15%)
 * @param {number} params.fixoPerc        - Custos fixos % em decimal
 * @param {number} params.variavelPerc    - Soma dos custos variáveis % em decimal
 * @param {number} [params.custosAbsolutos] - Custos em R$ que somam ao numerador (cupons, frete subsidiado)
 * @returns {object} resultado com preco, composicao e diagnostico
 */
export function calcularPrecoSugerido({ cmv, lucroPerc, fixoPerc, variavelPerc, custosAbsolutos = 0, margemSegurancaPerc = 0, fixoReais = null }) {
  const cmvR = safe(cmv);
  // Margem de segurança (decimal): protege o CMV contra alta de fornecedor —
  // infla o custo usado no PREÇO, mas a composição mostra o CMV real. Default 0.
  const cmvProtegido = cmvR * (1 + safe(margemSegurancaPerc));
  const cAbs = safe(custosAbsolutos);
  const lucro = safe(lucroPerc);
  // Delivery (bug 12/2026): as contas do mês entram em R$ por unidade — o mesmo
  // R$ que a unidade carrega no balcão — e não como % do preço do delivery.
  // Com `fixoReais` informado, o fixo sai do divisor e vai para o numerador.
  const fixoAbs = fixoReais != null && Number.isFinite(Number(fixoReais)) && Number(fixoReais) >= 0 ? Number(fixoReais) : null;
  const fixo = fixoAbs === null ? safe(fixoPerc) : 0;
  const variavel = safe(variavelPerc);
  const somaPerc = lucro + fixo + variavel;

  const validacao = validarSomaPercentual(somaPerc);
  if (!validacao.ok) {
    return {
      preco: 0,
      cmv: cmvR,
      custosAbsolutos: cAbs,
      lucroPerc: lucro,
      fixoPerc: fixo,
      variavelPerc: variavel,
      somaPerc,
      composicao: null,
      validacao,
    };
  }

  const preco = (cmvProtegido + cAbs + (fixoAbs ?? 0)) / (1 - somaPerc);

  // Composição em R$ pra tela de transparência (APP-19, 25)
  const composicao = {
    cmv: cmvR,
    // Perdas em R$ (custo × perdas): com elas a composição fecha no preço.
    perdasR: cmvProtegido - cmvR,
    custosAbsolutos: cAbs,
    lucroR: preco * lucro,
    fixoR: fixoAbs === null ? preco * fixo : fixoAbs,
    variavelR: preco * variavel,
    cmvPercDoPreco: preco > 0 ? cmvR / preco : 0,
  };

  return {
    preco,
    cmv: cmvR,
    custosAbsolutos: cAbs,
    lucroPerc: lucro,
    // Fixo em R$: devolve a fatia efetiva no preço (a composição continua fechando).
    fixoPerc: fixoAbs === null ? fixo : (preco > 0 ? fixoAbs / preco : 0),
    fixoReais: fixoAbs === null ? preco * fixo : fixoAbs,
    variavelPerc: variavel,
    somaPerc,
    composicao,
    validacao,
  };
}

/**
 * Calcula preço sugerido para BALCÃO.
 *
 * @param {object} params
 * @param {number} params.cmv         - CMV do produto em R$
 * @param {number} params.lucroPerc   - Lucro balcão (decimal)
 * @param {number} params.fixoPerc    - Custos fixos do negócio % (decimal)
 * @param {number} params.variavelPerc - Custos variáveis (imposto + maquininha + outros) % (decimal)
 */
export function calcularPrecoBalcao({ cmv, lucroPerc, fixoPerc, variavelPerc, margemSegurancaPerc = 0 }) {
  return calcularPrecoSugerido({ cmv, lucroPerc, fixoPerc, variavelPerc, custosAbsolutos: 0, margemSegurancaPerc });
}

/**
 * O resultado de calcularPrecoBalcao no preço que a ficha mostra e grava: o
 * teto no centavo (arredondarPrecoSugerido, o mesmo da Entrada). Fixas% e
 * variáveis% saem desse preço e o lucro fica com o resto (os centavos do
 * arredondamento são lucro), então a composição continua fechando no preço.
 * Só para exibir ("Como calculamos"); o motor do delivery usa o exato.
 */
export function precoBalcaoNoCentavo(resultado) {
  const r = resultado || {};
  if (!(safe(r.preco) > 0) || !r.composicao) return r;
  const preco = arredondarPrecoSugerido(r.preco);
  const c = r.composicao;
  const fixoR = r.fixoPerc * preco;
  const variavelR = r.variavelPerc * preco;
  const lucroR = preco - c.cmv - c.perdasR - c.custosAbsolutos - fixoR - variavelR;
  return {
    ...r,
    preco,
    fixoReais: fixoR,
    composicao: { ...c, lucroR, fixoR, variavelR, cmvPercDoPreco: c.cmv / preco },
  };
}

/**
 * Calcula preço sugerido para DELIVERY (APP-25).
 *
 * No delivery:
 *  - maquininha tradicional NÃO entra (substituída pela taxa pagamento online)
 *  - imposto CONTINUA somando
 *  - comissão da plataforma soma
 *  - taxa de pagamento online soma (separada da comissão)
 *  - cupom, frete subsidiado e mensalidade entram em R$ POR UNIDADE no numerador
 *    (cupom/frete do pedido ÷ unidades no pedido; mensalidade ÷ unidades no mês)
 *
 * @param {object} params
 * @param {number} params.cmv                  - CMV do produto em R$ (pode incluir embalagem específica de delivery — APP-29c)
 * @param {number} params.lucroPerc            - Lucro desejado delivery (decimal, default = lucro balcão)
 * @param {number} params.fixoPerc             - Custos fixos % (decimal, mesmo do balcão)
 * @param {number} params.impostoPerc          - Imposto % (decimal)
 * @param {number} params.comissaoPerc         - Comissão da plataforma % (decimal)
 * @param {number} params.taxaPagamentoOnlinePerc - Taxa pagamento online % (decimal)
 * @param {number} [params.cupomR]             - Cupom em R$ por unidade (opcional, default 0)
 * @param {number} [params.freteSubsidiadoR]   - Frete subsidiado em R$ por unidade (opcional, default 0)
 * @param {number} [params.mensalidadeR]       - Mensalidade da plataforma em R$ por unidade (opcional, default 0)
 * @param {number} [params.fixoReais]          - Contas do mês em R$ por unidade (fixo% × preço do balcão).
 *   Quando informado, substitui `fixoPerc`: o custo fixo não cresce porque a venda foi pela plataforma.
 */
export function calcularPrecoDelivery({
  cmv,
  lucroPerc,
  fixoPerc,
  impostoPerc,
  comissaoPerc,
  taxaPagamentoOnlinePerc,
  cupomR = 0,
  freteSubsidiadoR = 0,
  mensalidadeR = 0,
  margemSegurancaPerc = 0,
  fixoReais = null,
}) {
  const variavelPerc = safe(impostoPerc) + safe(comissaoPerc) + safe(taxaPagamentoOnlinePerc);
  // cupomR/freteSubsidiadoR/mensalidadeR já vêm POR UNIDADE (custosPorUnidadeDaPlataforma).
  const custosAbsolutos = safe(cupomR) + safe(freteSubsidiadoR) + safe(mensalidadeR);
  const resultado = calcularPrecoSugerido({
    cmv,
    lucroPerc,
    fixoPerc,
    variavelPerc,
    custosAbsolutos,
    margemSegurancaPerc,
    fixoReais,
  });
  // Adiciona breakdown específico de delivery na composição
  if (resultado.composicao) {
    resultado.composicao.delivery = {
      impostoR: resultado.preco * safe(impostoPerc),
      comissaoR: resultado.preco * safe(comissaoPerc),
      taxaPagamentoOnlineR: resultado.preco * safe(taxaPagamentoOnlinePerc),
      cupomR: safe(cupomR),
      freteSubsidiadoR: safe(freteSubsidiadoR),
      mensalidadeR: safe(mensalidadeR),
    };
  }
  return resultado;
}

/**
 * Calcula preço sugerido para COMBO (APP-22).
 *
 * Soma os CMVs dos componentes (insumo/preparo/produto × quantidade),
 * depois aplica markup divisor sobre o total.
 *
 * @param {object} params
 * @param {number} params.cmvCombo        - Soma dos CMVs dos componentes
 * @param {number} params.lucroPerc       - Lucro desejado balcão
 * @param {number} params.fixoPerc        - Custos fixos %
 * @param {number} params.variavelPerc    - Variáveis %
 * @param {number} [params.descontoR]     - Desconto opcional do combo em R$ (subtraído do preço final)
 * @param {number} [params.descontoPerc]  - Desconto opcional do combo em decimal (alternativa a descontoR)
 */
export function calcularPrecoCombo({
  cmvCombo,
  lucroPerc,
  fixoPerc,
  variavelPerc,
  descontoR = 0,
  descontoPerc = 0,
  margemSegurancaPerc = 0,
}) {
  const base = calcularPrecoSugerido({
    cmv: cmvCombo,
    margemSegurancaPerc,
    lucroPerc,
    fixoPerc,
    variavelPerc,
    custosAbsolutos: 0,
  });

  if (!base.validacao.ok) return base;

  // Aplica desconto. Prioridade: descontoR explícito > descontoPerc
  let precoFinal = base.preco;
  const dR = safe(descontoR);
  const dP = safe(descontoPerc);
  if (dR > 0) {
    precoFinal = Math.max(0, base.preco - dR);
  } else if (dP > 0 && dP < 1) {
    precoFinal = base.preco * (1 - dP);
  }

  // Recalcula composição com preço descontado pra refletir margem real
  const composicaoFinal = base.composicao && precoFinal > 0
    ? {
        cmv: base.cmv,
        perdasR: base.cmv * Math.max(0, safe(margemSegurancaPerc)),
        custosAbsolutos: 0,
        // Perdas: o preço cobra cmv × (1 + perdas); o lucro tira o mesmo.
        lucroR: precoFinal - base.cmv * (1 + Math.max(0, safe(margemSegurancaPerc))) - precoFinal * (base.fixoPerc + base.variavelPerc),
        fixoR: precoFinal * base.fixoPerc,
        variavelR: precoFinal * base.variavelPerc,
        cmvPercDoPreco: base.cmv / precoFinal,
      }
    : base.composicao;

  return {
    ...base,
    precoSemDesconto: base.preco,
    preco: precoFinal,
    descontoR: dR,
    descontoPerc: dP,
    composicao: composicaoFinal,
  };
}

/**
 * Compara preço delivery vs balcão (APP-27 — validação automática).
 *
 * @returns {object} { ok, nivel, mensagem }
 */
export function compararDeliveryVsBalcao(precoDelivery, precoBalcao) {
  const d = safe(precoDelivery);
  const b = safe(precoBalcao);
  if (d <= 0 || b <= 0) return { ok: true, nivel: 'ok', mensagem: '' };
  if (d < b) {
    return {
      ok: false,
      nivel: 'critico',
      mensagem: `Erro de cálculo detectado. Preço delivery (R$ ${formatNumberBR(d, 2)}) não pode ser menor que balcão (R$ ${formatNumberBR(b, 2)}). Reveja os custos da plataforma — provavelmente está faltando comissão, imposto ou taxa de pagamento online.`,
    };
  }
  if (Math.abs(d - b) < 0.01) {
    return {
      ok: false,
      nivel: 'aviso',
      mensagem: 'Preço delivery igual ao balcão. Verifique se a plataforma está cadastrada com todas as taxas (comissão + taxa de pagamento online + imposto).',
    };
  }
  const aumento = ((d - b) / b) * 100;
  return {
    ok: true,
    nivel: 'ok',
    mensagem: `Delivery ${aumento.toFixed(0)}% mais caro que balcão (esperado pela soma das taxas da plataforma).`,
  };
}

/**
 * Calcula margem de contribuição (R$ e %).
 *
 * Conceito padronizado (APP-21):
 *   Margem de contribuição (R$) = Preço − CMV − CustosVariáveis(R$)
 *   Margem de contribuição (%)  = MC / Preço × 100
 */
export function calcularMargemContribuicao({ preco, cmv, variavelPerc }) {
  const p = safe(preco);
  const c = safe(cmv);
  const v = safe(variavelPerc);
  const variavelR = p * v;
  const mcR = p - c - variavelR;
  const mcP = p > 0 ? mcR / p : 0;
  return { mcR, mcP, variavelR };
}

/**
 * Calcula lucro líquido (R$ e %).
 *
 * Conceito padronizado (APP-21):
 *   Lucro líquido (R$) = Preço − CMV − Variáveis − Fixos diluídos
 *   Lucro líquido (%)  = LL / Preço × 100
 */
export function calcularLucroLiquido({ preco, cmv, variavelPerc, fixoPerc }) {
  const p = safe(preco);
  const c = safe(cmv);
  const v = safe(variavelPerc);
  const f = safe(fixoPerc);
  const variavelR = p * v;
  const fixoR = p * f;
  const llR = p - c - variavelR - fixoR;
  const llP = p > 0 ? llR / p : 0;
  return { llR, llP, variavelR, fixoR };
}

/**
 * Helper: converte percentual de input do usuário (string ou number) para decimal.
 *
 * Aceita:
 *   "15"   → 0.15
 *   "15,5" → 0.155
 *   0.15   → 0.15  (já decimal)
 *   15     → 0.15  (assume que > 1 é "%" como inteiro)
 */
export function pctToDecimal(input) {
  if (input == null) return 0;
  let n;
  if (typeof input === 'number') {
    n = input;
  } else {
    n = parseDecimalBR(input);
  }
  if (!Number.isFinite(n)) return 0;
  if (n > 1) return n / 100;
  return n;
}

export const PERCS_BALCAO_LABEL = {
  lucroPerc: 'Lucro desejado',
  fixoPerc: 'Custos fixos',
  variavelPerc: 'Custos variáveis (imposto, maquininha, etc.)',
};

export const PERCS_DELIVERY_LABEL = {
  lucroPerc: 'Lucro desejado delivery',
  fixoPerc: 'Custos fixos',
  impostoPerc: 'Imposto',
  comissaoPerc: 'Comissão da plataforma',
  taxaPagamentoOnlinePerc: 'Taxa de pagamento online',
};
