/**
 * Campos de taxa da plataforma editados no Hub do Delivery (aba Plataformas).
 *
 * Bug (auditoria 12/2026): o Hub lia `e.nativeEvent.text` no onBlur. No
 * Android esse evento não traz o texto → nada era salvo e aparecia "Digite um
 * valor numérico válido". Agora o campo guarda o texto digitado (com vírgula)
 * e só converte ao gravar, com o parser certo de cada tipo:
 *   - percentual → parseDecimalBR ("12,5" = 12,5%)
 *   - dinheiro   → parseMoneyBR   ("1.200" = mil e duzentos)
 */
import { parseDecimalBR, parseMoneyBR, parseQuantidadeBR, formatNumberBR } from './calculations';

export const CAMPOS_TAXA_PLATAFORMA = Object.freeze({
  taxa_plataforma: 'percentual',
  comissao_app: 'percentual',
  taxa_entrega: 'dinheiro',
  desconto_promocao: 'dinheiro',
  // 12/2026: cupom/entrega por pedido ÷ itens_por_pedido; mensalidade ÷ unidades_mes.
  itens_por_pedido: 'quantidade',
  mensalidade: 'dinheiro',
  unidades_mes: 'quantidade',
});

/**
 * Campos que ficam EM BRANCO (null) quando vazios: a comissão ainda não
 * preenchida (Keeta, plataforma desconhecida — nunca 0% silencioso) e as
 * unidades opcionais (sem itens_por_pedido vale 1; sem unidades_mes a
 * mensalidade fica fora da conta).
 */
export const CAMPOS_TAXA_EM_BRANCO = Object.freeze(['taxa_plataforma', 'itens_por_pedido', 'unidades_mes']);

/** Valor gravado → texto do campo ("12,5", "0", "3,50"; em branco → ""). */
export function textoDaTaxa(valor, campo) {
  if ((valor === null || valor === undefined || valor === '') && CAMPOS_TAXA_EM_BRANCO.includes(campo)) return '';
  const n = Number(valor);
  if (!Number.isFinite(n)) return '0';
  if (CAMPOS_TAXA_PLATAFORMA[campo] === 'dinheiro' && !Number.isInteger(n)) {
    return formatNumberBR(n, 2);
  }
  // Até 2 casas, sem zeros à direita: 12 → "12", 12.5 → "12,5", 3.25 → "3,25".
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

/**
 * Texto digitado → { ok, valor } ou { ok:false, erro }.
 * Campo vazio vale 0 (a pessoa apagou a taxa) — ou null nos CAMPOS_TAXA_EM_BRANCO.
 */
export function lerTaxaDigitada(campo, texto) {
  const tipo = CAMPOS_TAXA_PLATAFORMA[campo];
  if (!tipo) return { ok: false, erro: 'Campo desconhecido.' };
  const t = String(texto ?? '').replace(/[%\s]/g, '');
  if (t === '') return { ok: true, valor: CAMPOS_TAXA_EM_BRANCO.includes(campo) ? null : 0 };
  const n = tipo === 'dinheiro' ? parseMoneyBR(t) : tipo === 'quantidade' ? parseQuantidadeBR(t) : parseDecimalBR(t);
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, erro: 'Digite um valor numérico válido (0 ou maior).' };
  }
  if (tipo === 'quantidade' && n < 1) {
    return { ok: false, erro: 'Use 1 ou mais unidades.' };
  }
  if (tipo === 'percentual' && n >= 100) {
    return { ok: false, erro: 'A taxa precisa ser menor que 100%.' };
  }
  return { ok: true, valor: n };
}
