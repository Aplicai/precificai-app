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
import { parseDecimalBR, parseMoneyBR, formatNumberBR } from './calculations';

export const CAMPOS_TAXA_PLATAFORMA = Object.freeze({
  taxa_plataforma: 'percentual',
  comissao_app: 'percentual',
  taxa_entrega: 'dinheiro',
  desconto_promocao: 'dinheiro',
});

/** Valor gravado → texto do campo ("12,5", "0", "3,50"). */
export function textoDaTaxa(valor, campo) {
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
 * Campo vazio vale 0 (a pessoa apagou a taxa).
 */
export function lerTaxaDigitada(campo, texto) {
  const tipo = CAMPOS_TAXA_PLATAFORMA[campo];
  if (!tipo) return { ok: false, erro: 'Campo desconhecido.' };
  const t = String(texto ?? '').replace(/[%\s]/g, '');
  if (t === '') return { ok: true, valor: 0 };
  const n = tipo === 'dinheiro' ? parseMoneyBR(t) : parseDecimalBR(t);
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, erro: 'Digite um valor numérico válido (0 ou maior).' };
  }
  if (tipo === 'percentual' && n >= 100) {
    return { ok: false, erro: 'A taxa precisa ser menor que 100%.' };
  }
  return { ok: true, valor: n };
}
