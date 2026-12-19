/**
 * Tour 13 (F09b): trocar a unidade da COMPRA no editor de ingrediente
 * (g → kg) deixava "Comprei 1000" igual: virava "1000 kg" e "R$ 0,02 o kg" —
 * salvo assim, o custo de todas as receitas caía a quase zero.
 *
 * Na mesma família (g↔kg, mL↔L) a quantidade digitada é convertida
 * (1000 g → 1 kg; 0,5 L → 500 mL). O valor pago (do pacote) não muda, então o
 * preço por unidade continua o mesmo. Entre famílias (peso ↔ volume ↔ un) não
 * há fator: os campos ficam como estão.
 */
import { parseQuantidadeBR } from './calculations';
import { formatDecimalBR } from './insumoFormHelpers';
import { fatorTrocaUnidade, converterQuantidadeUso } from './conversaoUnidadeUso';

function converterCampo(texto, fator) {
  if (texto == null || String(texto).trim() === '') return texto;
  const n = parseQuantidadeBR(texto);
  if (!Number.isFinite(n)) return texto;
  return formatDecimalBR(converterQuantidadeUso(n, fator));
}

/**
 * @param {{quantidade_bruta?: string, quantidade_liquida?: string}} campos  textos do formulário
 * @returns {{quantidade_bruta?: string, quantidade_liquida?: string, convertido: boolean}}
 */
export function converterCompraNaTroca(campos, de, para) {
  const fator = fatorTrocaUnidade(de, para);
  if (fator == null || fator === 1) return { ...campos, convertido: false };
  return {
    ...campos,
    quantidade_bruta: converterCampo(campos.quantidade_bruta, fator),
    quantidade_liquida: converterCampo(campos.quantidade_liquida, fator),
    convertido: true,
  };
}
