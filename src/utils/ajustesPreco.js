/**
 * Partes do preço que o Financeiro guarda somadas (17/12/2026).
 *
 * O cálculo usa só os totais, nas tabelas de sempre:
 *   - despesas_variaveis "Taxa da maquininha" = a taxa MÉDIA de Pix e cartão
 *     (taxaEfetiva, src/utils/onboardingV2.js);
 *   - configuracao.margem_seguranca = as perdas da produção e de depois de
 *     pronto combinadas ((1 + a)(1 + b) − 1, combinarPerdas).
 * As partes (quanto vem no cartão, as duas taxas, as duas perdas, onde a
 * pessoa produz, como paga imposto) ficam numa linha de jornada_missoes
 * (missao 'ajustes_preco', campo jsonb `dados`; sem migration) só para as
 * telas reabrirem com o que a pessoa respondeu. Leitura/gravação:
 * src/services/ajustesPreco.js.
 *
 * Regra de segurança: as partes só valem se ainda batem com o total gravado.
 * Se o total mudou por outro caminho (Financeiro antigo, outro aparelho), o
 * total manda e as partes são refeitas a partir dele (nunca muda o preço).
 *
 * Puro, sem React/Supabase.
 */
import { taxaEfetiva, combinarPerdas } from './onboardingV2';
import { TAXA_CARTAO_PADRAO } from '../data/contasPadrao';

export const MISSAO_AJUSTES = 'ajustes_preco';
// 'ponto': ponto de venda próprio (loja física, quiosque), conta como espaço do negócio.
export const LOCAIS = ['casa', 'espaco', 'ponto', 'ambos'];
export const REGIMES = ['mei', 'empresa', 'nenhum'];
const TOL = 1e-5;

const n = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

/** { cartao, taxaCartao, taxaPix } válido (frações de 0 a 1) ou null. */
export function pagamentoValido(p) {
  const o = obj(p);
  if (!o) return null;
  const cartao = n(o.cartao);
  const taxaCartao = n(o.taxaCartao);
  const taxaPix = n(o.taxaPix) ?? 0;
  if (cartao == null || taxaCartao == null) return null;
  if (cartao < 0 || cartao > 1 || taxaCartao < 0 || taxaCartao >= 1 || taxaPix < 0 || taxaPix >= 1) return null;
  return { cartao, taxaCartao, taxaPix };
}

/** { producao, depois } válido (frações ≥ 0) ou null. */
export function perdasValidas(p) {
  const o = obj(p);
  if (!o) return null;
  const producao = n(o.producao);
  const depois = n(o.depois);
  if (producao == null || depois == null || producao < 0 || depois < 0 || producao >= 1 || depois >= 1) return null;
  return { producao, depois };
}

/**
 * Partes para as telas, conferidas com os totais gravados.
 * @param ajustes `dados` da linha 'ajustes_preco' (ou null)
 * @param totais { taxaCartao (fração ou null), perdas (fração ou null), mei, impostoPerc }
 *   — o que está no Financeiro (financeiroParaEstado)
 * @returns {{ pagamento: {cartao,taxaCartao,taxaPix}|null,
 *   perdasProducao: number|null, perdasDepois: number|null,
 *   local: 'casa'|'espaco'|'ponto'|'ambos'|null, regime: 'mei'|'empresa'|'nenhum'|null }}
 *   null = não há o que mostrar (a tela pergunta).
 */
export function partesConferidas(ajustes, totais = {}) {
  const a = obj(ajustes) || {};
  const taxa = n(totais.taxaCartao);
  const perdas = n(totais.perdas);

  let pagamento = null;
  const pag = pagamentoValido(a.pagamento);
  if (pag && taxa != null && Math.abs(taxaEfetiva(pag) - taxa) < TOL) pagamento = pag;
  else if (taxa != null && taxa > 0) pagamento = { cartao: 1, taxaCartao: taxa, taxaPix: 0 };
  else if (taxa === 0) pagamento = { cartao: 0, taxaCartao: TAXA_CARTAO_PADRAO, taxaPix: 0 };

  let perdasProducao = null;
  let perdasDepois = null;
  const pp = perdasValidas(a.perdas);
  if (pp && perdas != null && Math.abs(combinarPerdas(pp.producao, pp.depois) - perdas) < TOL) {
    perdasProducao = pp.producao;
    perdasDepois = pp.depois;
  } else if (perdas != null && perdas >= 0) {
    perdasProducao = perdas;
    perdasDepois = 0;
  }

  const local = LOCAIS.includes(a.local) ? a.local : null;
  let regime = null;
  if (totais.mei === true) regime = 'mei';
  else if (n(totais.impostoPerc) > 0) regime = 'empresa';
  else if (a.regime === 'nenhum' || a.regime === 'empresa') regime = a.regime;

  return { pagamento, perdasProducao, perdasDepois, local, regime };
}

/**
 * O que guardar das respostas (só o que foi respondido; o resto fica como
 * estava na linha, pela mescla do serviço).
 * @param estado estado da entrada ({ pagamento, perdasProducao, perdasDepois, local, mei, impostoPerc, _ui.cnpj })
 */
export function partesParaGuardar(estado) {
  const e = estado || {};
  const out = {};
  const pag = pagamentoValido(e.pagamento);
  if (pag) out.pagamento = pag;
  if (e.perdasProducao != null || e.perdasDepois != null) {
    const pp = perdasValidas({ producao: e.perdasProducao ?? 0, depois: e.perdasDepois ?? 0 });
    if (pp) out.perdas = pp;
  }
  if (LOCAIS.includes(e.local)) out.local = e.local;
  const cnpj = e._ui?.cnpj || e.regime;
  if (REGIMES.includes(cnpj)) out.regime = cnpj;
  else if (e.mei === true) out.regime = 'mei';
  return out;
}

/**
 * Tour v5 (22/12/2026): Financeiro › "Como seus clientes pagam" / "Perdas".
 * A pessoa digitava a taxa do Pix, tocava no ✓ do teclado e fechava a folha;
 * o "Salvar" ficava escondido atrás do teclado e a mudança se perdia. Agora,
 * ao fechar, o que mudou e não foi salvo vira resposta (salva igual ao botão).
 * @param secao chave da folha ('pagamento' | 'perdas' | outra)
 * @returns estado para salvarRespostas, ou null (nada pendente)
 */
export function respostaPendenteDaFolha(secao, { edPag, basePag, temPag, edPerdas, basePerdas, temPerdas } = {}) {
  const dif = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) > 1e-9;
  if (secao === 'pagamento' && edPag) {
    const b = basePag || {};
    const mudou = !temPag || dif(edPag.cartao, b.cartao) || dif(edPag.taxaCartao, b.taxaCartao) || dif(edPag.taxaPix, b.taxaPix);
    return mudou ? { pagamento: edPag, taxaCartao: taxaEfetiva(edPag) } : null;
  }
  if (secao === 'perdas' && edPerdas) {
    const b = basePerdas || {};
    const mudou = !temPerdas || dif(edPerdas.producao, b.producao) || dif(edPerdas.depois, b.depois);
    return mudou ? { perdasProducao: edPerdas.producao, perdasDepois: edPerdas.depois, perdas: combinarPerdas(edPerdas.producao, edPerdas.depois) } : null;
  }
  return null;
}
