/**
 * pricingSuggestion service (M1-23 — versão local sem IA)
 *
 * Sugestão de preço 100% local, sem chamada externa, sem custo.
 * Mesma conta do resto do app (calculations.buildPricingConfig +
 * calcPrecoSugerido):
 *   preço = CMV × (1 + margem_seguranca) / (1 − despVar% − despFix% − margem_alvo)
 * Lucro padrão 15% (não 30%). Soma ≥ 100% → erro claro, sem preço enganoso.
 *
 * Também devolve:
 *   - preço psicológico (arredondado pra ,90 / ,99)
 *   - faixa recomendada (±10%)
 *   - margem resultante real
 *   - racional em pt-BR explicando o cálculo
 *   - alertas (margem inviável, acima/abaixo da média da categoria, etc.)
 *
 * Mantém a mesma assinatura do antigo wrapper IA pra UI não precisar mudar.
 */
import { resolverMargemMeta, isMargemBaixa } from '../utils/margemMeta';
import {
  formatPercentBR, buildPricingConfig, calcMarkup, calcPrecoSugerido, lucroOuPadrao,
} from '../utils/calculations';
import { arredondarPrecoSugerido } from '../utils/breakeven';

// Mesmo padrão de buildPricingConfig (lucro_desejado vazio → 15%).
const LUCRO_PADRAO = 0.15;
export const MSG_SOMA_INVIAVEL =
  'A soma de gastos, taxas e lucro passou de 100% do preço. Revise o Financeiro.';
const CONTEXTO_VAZIO = Object.freeze({
  despesas_fixas_pct: 0, despesas_variaveis_pct: 0, margem_alvo: LUCRO_PADRAO, margem_seguranca: 0,
});

/**
 * Coleta contexto financeiro do usuário (despesas, lucro alvo).
 * `margem_meta` = meta de margem da conta (utils/margemMeta: lucro_desejado,
 * 15% se vazio) — usada só pro alerta de "margem baixa".
 */
export async function gatherFinancialContext(db) {
  if (!db) return { ...CONTEXTO_VAZIO };

  try {
    const [config, fixas, variaveis, fatRows] = await Promise.all([
      db.getFirstAsync('SELECT * FROM configuracao LIMIT 1').catch(() => null),
      db.getAllAsync('SELECT * FROM despesas_fixas').catch(() => []),
      db.getAllAsync('SELECT * FROM despesas_variaveis').catch(() => []),
      db.getAllAsync('SELECT valor FROM faturamento_mensal').catch(() => []),
    ]);

    // Fonte única: buildPricingConfig (faturamento = média dos meses > 0,
    // fixos% = total fixas / faturamento, lucro vazio → 15%, margem de
    // segurança da configuracao). Sem clamp em 95%: soma ≥ 100% é tratada em
    // suggestPrice com aviso, nunca escondendo custo.
    const cfg = buildPricingConfig({
      cfgs: config ? [config] : [],
      fixas: Array.isArray(fixas) ? fixas : [],
      vars: Array.isArray(variaveis) ? variaveis : [],
      fat: Array.isArray(fatRows) ? fatRows : [],
    });

    return {
      margem_alvo: cfg.lucroDesejado,
      margem_meta: resolverMargemMeta(config?.lucro_desejado),
      margem_seguranca: Math.max(0, cfg.margemSeguranca || 0),
      despesas_fixas_pct: Math.max(0, cfg.despFixasPerc || 0),
      despesas_variaveis_pct: Math.max(0, cfg.despVarPerc || 0),
    };
  } catch {
    return { ...CONTEXTO_VAZIO };
  }
}

/**
 * Busca preço médio dos outros produtos da mesma categoria (referência).
 */
export async function getCategoriaMedia(db, categoriaId, excludeProdutoId = null) {
  if (!db || !categoriaId) return null;
  try {
    // AUDITORIA: precisa do `id` no SELECT, senão `r.id` é undefined e o filtro
    // de exclusão nunca remove o próprio produto da média da categoria.
    const rows = await db.getAllAsync(
      'SELECT id, preco_venda FROM produtos WHERE categoria_id = ? AND preco_venda > 0',
      [categoriaId],
    );
    const filtered = (rows || []).filter(
      (r) => excludeProdutoId == null || r.id !== excludeProdutoId,
    );
    if (!filtered.length) return null;
    const total = filtered.reduce((s, r) => s + Number(r.preco_venda || 0), 0);
    return total / filtered.length;
  } catch {
    return null;
  }
}

/**
 * Busca histórico recente de vendas (últimas 5).
 */
export async function getHistoricoVendas(db, produtoId) {
  if (!db || !produtoId) return [];
  try {
    const rows = await db.getAllAsync(
      'SELECT data, quantidade FROM vendas WHERE produto_id = ? ORDER BY data DESC',
      [produtoId],
    );
    return (rows || []).slice(0, 5).map((r) => ({
      data: r.data,
      preco: 0,
      vendas: Number(r.quantidade) || 0,
    }));
  } catch {
    return [];
  }
}

/**
 * Sugere preço de venda usando fórmula local (sem IA, sem chamada externa).
 *
 * Fórmula (igual a calcPrecoSugerido): preço = CMV × (1 + margem_seguranca) /
 *   (1 − despVar% − despFix% − margem_alvo). Soma ≥ 100% → throw MSG_SOMA_INVIAVEL.
 *
 * @param {Object} input
 * @param {string} input.produto_nome
 * @param {string} [input.categoria]
 * @param {number} input.cmv
 * @param {number} [input.preco_atual]
 * @param {number} [input.margem_alvo]            (0..1, ex: 0.15 = 15%); vazio → 15%
 * @param {number} [input.margem_seguranca]       (0..1) perdas, infla o CMV (configuracao.margem_seguranca)
 * @param {number} [input.margem_meta]            meta de margem da conta (0..1); vazio → 15%
 * @param {number} [input.despesas_fixas_pct]     (0..1)
 * @param {number} [input.despesas_variaveis_pct] (0..1)
 * @param {number} [input.preco_medio_categoria]
 * @param {Array}  [input.historico]
 * @returns {Promise<{preco_sugerido, preco_psicologico, faixa_recomendada, margem_resultante, racional, alertas}>}
 */
export async function suggestPrice(input) {
  const cmv = Math.max(0, Number(input?.cmv) || 0);
  const despVar = Math.max(0, finite(input?.despesas_variaveis_pct));
  const despFix = Math.max(0, finite(input?.despesas_fixas_pct));
  // 0% é escolha (igual buildPricingConfig); só vazio/inválido vira 15%.
  const margemAlvo = clamp(lucroOuPadrao(input?.margem_alvo, LUCRO_PADRAO), 0, 0.9);
  const margemSeg = Math.max(0, finite(input?.margem_seguranca));
  const precoMedioCat = Number(input?.preco_medio_categoria) || 0;
  const precoAtual = Number(input?.preco_atual) || 0;
  const nome = (input?.produto_nome || 'este produto').trim();
  const categoria = (input?.categoria || '').trim();

  const alertas = [];

  // Validações
  if (cmv <= 0) {
    throw new Error('Adicione os ingredientes do produto antes de calcular a sugestão.');
  }

  // Mesma conta do app: calcMarkup devolve 0 quando gastos + taxas + lucro
  // somam 100% ou mais. Nesse caso não existe preço que cubra tudo: avisamos
  // em vez de inventar um número que esconde custo.
  const markup = calcMarkup(despFix, despVar, margemAlvo);
  if (!(markup > 0)) {
    throw new Error(MSG_SOMA_INVIAVEL);
  }
  const somaPerc = despVar + despFix + margemAlvo;
  if (somaPerc >= 0.7) {
    alertas.push(
      `Gastos, taxas e lucro somam ${pct(somaPerc)} do preço. ` +
      'Sobra pouco para pagar os ingredientes. Vale revisar o Financeiro.',
    );
  }

  const cmvProtegido = cmv * (1 + margemSeg);
  let precoSugerido = calcPrecoSugerido(cmv, markup, margemSeg);

  // Arredondamento — teto no centavo (o mesmo sugerido da ficha e da Entrada)
  precoSugerido = arredondarPrecoSugerido(precoSugerido);

  // Preço arredondado: o final mais perto, igual ou acima (nunca abaixo do sugerido)
  const precoPsicologico = precoArredondado(precoSugerido);

  // Faixa recomendada — ±10% do sugerido
  const faixaMin = Math.round(precoSugerido * 0.9 * 100) / 100;
  const faixaMax = Math.round(precoSugerido * 1.1 * 100) / 100;

  // Margem resultante sobre o preço arredondado (custo já com a margem de
  // segurança, como no resto do app).
  const margemFinal =
    (precoSugerido - cmvProtegido - (despVar + despFix) * precoSugerido) / precoSugerido;

  // Racional em pt-BR
  const racional = montarRacional({
    nome,
    categoria,
    cmv,
    despVar,
    despFix,
    margemAlvo,
    margemSeg,
    precoSugerido,
    margemFinal,
  });

  // Alertas adicionais
  // "Margem baixa" = abaixo da meta da conta (fonte única: utils/margemMeta).
  if (isMargemBaixa(margemFinal, input?.margem_meta)) {
    alertas.push(
      `Lucro de ${pct(margemFinal)} por venda: pouca folga pra imprevistos. ` +
      'Considere subir o lucro desejado no Financeiro ou reduzir custos.',
    );
  }
  if (margemAlvo > 0.5) {
    alertas.push(
      `Lucro desejado alto (${pct(margemAlvo)}). Confirme se os clientes aceitam esse preço.`,
    );
  }
  if (precoMedioCat > 0) {
    const ratio = precoSugerido / precoMedioCat;
    if (ratio > 1.3) {
      alertas.push(
        `Preço sugerido está ${pct(ratio - 1)} acima da média da categoria ` +
        `(${formatBRL(precoMedioCat)}). Verifique posicionamento.`,
      );
    } else if (ratio < 0.7) {
      alertas.push(
        `Preço sugerido está ${pct(1 - ratio)} abaixo da média da categoria ` +
        `(${formatBRL(precoMedioCat)}). Pode ser oportunidade ou margem apertada.`,
      );
    }
  }
  if (precoAtual > 0) {
    const diff = (precoSugerido - precoAtual) / precoAtual;
    if (Math.abs(diff) > 0.15) {
      alertas.push(
        diff > 0
          ? `Sugerido ${pct(diff)} acima do preço atual (${formatBRL(precoAtual)}).`
          : `Sugerido ${pct(-diff)} abaixo do preço atual (${formatBRL(precoAtual)}).`,
      );
    }
  }

  return {
    preco_sugerido: precoSugerido,
    preco_psicologico: precoPsicologico,
    faixa_recomendada: { min: faixaMin, max: faixaMax },
    margem_resultante: Math.max(0, margemFinal),
    racional,
    alertas,
  };
}

// === Helpers ==============================================================

function finite(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
}

function clamp(n, lo, hi) {
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function pct(n) {
  return formatPercentBR(Number(n) * 100, 1);
}

function formatBRL(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Preço "arredondado" (psicológico): o final mais PERTO, igual ou acima do
 * sugerido (nunca abaixo: tour v5b, print 060).
 * Finais: ,49 / ,50 / ,90 / ,99; abaixo de R$ 10, também qualquer ,X9
 * (tour v6, print 211: sugerido R$ 1,50 virava "R$ 1,90", 27% a mais).
 * Ex.: 1,34 → 1,39 ; 1,50 → 1,50 ; 1,51 → 1,59 ; 12,85 → 12,90 ;
 *      13,05 → 13,49 ; 1,99 → 1,99.
 */
const FINAIS_ARREDONDADO = [49, 50, 90, 99];
const FINAIS_ATE_10 = [9, 19, 29, 39, 49, 50, 59, 69, 79, 89, 90, 99];
export function precoArredondado(preco) {
  const p = Number(preco);
  if (!(p > 0)) return 0;
  const centavos = Math.round(p * 100);
  const inteiro = Math.floor(centavos / 100);
  for (const base of [inteiro, inteiro + 1]) {
    const finais = base < 10 ? FINAIS_ATE_10 : FINAIS_ARREDONDADO;
    for (const fim of finais) {
      const c = base * 100 + fim;
      if (c >= centavos) return c / 100;
    }
  }
  return centavos / 100;
}

// Tour v5 (print 190): a explicação falava "CMV", "despesas variáveis",
// "despesas fixas" e "margem alvo". Agora com as palavras do resto do app
// (Relatórios: "Ingredientes e embalagens", "Contas do mês e seu salário",
// "Imposto e taxas da venda", "Lucro do negócio").
function montarRacional({ nome, categoria, cmv, despVar, despFix, margemAlvo, margemSeg = 0, precoSugerido, margemFinal }) {
  const partes = [];
  partes.push(
    `Pra ${nome}${categoria ? ` (${categoria})` : ''} com custo de ${formatBRL(cmv)} ` +
    `(ingredientes e embalagem), o preço sugerido é ${formatBRL(precoSugerido)}.`,
  );
  partes.push(
    (margemSeg > 0 ? `A conta: o custo mais ${pct(margemSeg)} de perdas, ` : 'A conta: o custo ') +
    'dividido pelo que sobra do preço depois de ' +
    `imposto e taxas da venda (${pct(despVar)}), ` +
    `contas do mês e seu salário (${pct(despFix)}) e o seu lucro (${pct(margemAlvo)}).`,
  );
  partes.push(
    `Resultado: lucro de ${pct(margemFinal)} sobre o preço de venda, ` +
    'com tudo isso já pago.',
  );
  return partes.join(' ');
}

/**
 * Tour v5 (print 190): "Usar psicológico (R$ 1,99)" aparecia igual ao
 * "Aplicar R$ 1,99". O botão só aparece quando o preço psicológico é outro.
 */
export function mostrarBotaoPsicologico(result) {
  const psico = Number(result?.preco_psicologico) || 0;
  const sug = Number(result?.preco_sugerido) || 0;
  // Tour v5b: nunca oferece um "arredondado" abaixo do sugerido.
  return psico > 0 && psico - sug >= 0.005;
}
