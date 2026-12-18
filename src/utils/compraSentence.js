/**
 * Helpers puros da "frase de compra" do formulário de Ingredientes
 * (MateriaPrimaFormScreen): "Comprei [5] [kg] por R$ [25,00]".
 *
 * Decisão do dono (2026-10): o bloco Unidade / Qtd. Bruta / Valor pago virou
 * uma frase única, a perda (Qtd. Líquida) fica escondida atrás de um toggle e
 * o resultado é lido como "Isso dá R$ 5,00 por kg". As colunas salvas
 * (quantidade_bruta, quantidade_liquida, unidade_medida, valor_pago,
 * fator_correcao, preco_por_kg) NÃO mudam — só a apresentação.
 *
 * Sem React/RN pra rodar em `npm test`.
 */

import { parseQuantidadeBR, getTipoUnidade, formatCurrency, calcPrecoBase } from './calculations';

/** Unidade inicial de um ingrediente NOVO (antes era 'g'). */
export const UNIDADE_PADRAO_NOVO = 'kg';

/** Mensagens de validação alinhadas com a frase. */
export const MSG_QUANTIDADE_OBRIGATORIA = 'Diga quanto você comprou';
export const MSG_VALOR_OBRIGATORIO = 'Diga quanto pagou';

function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = parseQuantidadeBR(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Ao editar: o toggle "Tem perda?" abre sozinho quando a quantidade líquida
 * salva difere da bruta. Aceita number ou string PT-BR. Líquida vazia/0 ou
 * igual à bruta → false (líquida = bruta é a regra quando o toggle está off).
 */
export function deveAbrirPerda(quantidadeBruta, quantidadeLiquida) {
  const qb = toNum(quantidadeBruta);
  const ql = toNum(quantidadeLiquida);
  if (qb == null || ql == null) return false;
  if (qb <= 0 || ql <= 0) return false;
  // Tour 7 (F10): sobra MAIOR ou igual ao comprado não é perda (era um valor
  // velho que não acompanhou o "Comprei") — o toggle fica fechado.
  return ql < qb - 1e-9;
}

/**
 * Tour 7 (F04–F10): quantidade que entra no preço. Sem perda marcada (sobra
 * vazia) = tudo que comprou (aproveitamento 100%). A sobra nunca passa do
 * comprado (valor velho de 1000 g com "Comprei 500 g" virava R$ 18,99/kg).
 * Retorna null se o comprado não for válido.
 */
export function quantidadeAproveitada(quantidadeBruta, quantidadeLiquida, temPerda = true) {
  const qb = toNum(quantidadeBruta);
  if (qb == null || qb <= 0) return null;
  if (!temPerda) return qb;
  const ql = toNum(quantidadeLiquida);
  if (ql == null || ql <= 0) return qb;
  return Math.min(ql, qb);
}

/** true quando a sobra digitada passa do que foi comprado. */
export function sobraMaiorQueCompra(quantidadeBruta, quantidadeLiquida) {
  const qb = toNum(quantidadeBruta);
  const ql = toNum(quantidadeLiquida);
  return qb != null && ql != null && qb > 0 && ql > qb + 1e-9;
}

/**
 * Preço por kg / litro / unidade a partir da frase "Comprei [quantidade]
 * [unidade] por R$ [valor]" (+ sobra, se tiver perda). 0 se faltar dado.
 *   2 kg por 18,99 → 9,495 · 500 g por 18,99 → 37,98 · 12 un por 18 → 1,50
 */
export function precoDaCompra({ quantidade, unidade, valor, sobra = null, temPerda = true }) {
  const q = quantidadeAproveitada(quantidade, sobra, temPerda && unidade !== 'un');
  const v = typeof valor === 'number' ? valor : toNum(valor);
  if (q == null || v == null || v <= 0) return 0;
  return calcPrecoBase(v, q, unidade);
}

/** "por kg" / "por litro" / "por unidade" conforme o tipo da unidade. */
export function sufixoPrecoBase(unidade) {
  const tipo = getTipoUnidade(unidade);
  if (tipo === 'peso') return 'por kg';
  if (tipo === 'volume') return 'por litro';
  return 'por unidade';
}

/**
 * Frase de resultado pra leigo: "R$ 5,00 o kg".
 * precoBase inválido/<= 0 → '' (quem chama decide o que mostrar).
 */
export function fraseCustoResultado(precoBase, unidade) {
  const n = Number(precoBase);
  if (!Number.isFinite(n) || n <= 0) return '';
  // Rodada 4: "R$ 18,99 o kg" (o Erick achou o "Isso dá ... por kg" estranho).
  const tipo = getTipoUnidade(unidade);
  const fim = tipo === 'peso' ? 'o kg' : tipo === 'volume' ? 'o litro' : 'cada unidade';
  return `${formatCurrency(n)} ${fim}`;
}

/**
 * Lista de mensagens pros erros de validação da frase (ordem: quantidade,
 * valor). `errs` é o objeto de validateForm ({ quantidade_bruta, valor_pago }).
 */
export function mensagensErroCompra(errs) {
  const out = [];
  if (!errs) return out;
  if (errs.quantidade_bruta) out.push(MSG_QUANTIDADE_OBRIGATORIA);
  if (errs.valor_pago) out.push(MSG_VALOR_OBRIGATORIO);
  return out;
}
