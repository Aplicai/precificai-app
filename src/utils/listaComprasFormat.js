/**
 * Quantidade da lista de compras em PT-BR: inteiro sem casas ("810"), fração
 * com 2 casas e vírgula ("1,27", "3,70"). Antes saía `toFixed(2)` com ponto
 * ("1.27 kg") na tela e no PDF.
 */
import { formatDecimalBR } from './insumoFormHelpers';

export function formatQtdLista(qtd) {
  const n = Number(qtd);
  if (!Number.isFinite(n)) return '0';
  if (Number.isInteger(n)) return String(n);
  return formatDecimalBR(n, 2);
}

/**
 * Título da lista gerada (tour 9): "6 ingredientes e 1 embalagem". Antes a
 * forminha entrava na conta como "7 ingredientes". Embalagem = mp_id "emb-…".
 */
export function contagemDaLista(items) {
  const lista = Array.isArray(items) ? items : [];
  const emb = lista.filter((i) => String(i?.mp_id || '').startsWith('emb-')).length;
  const ing = lista.length - emb;
  const parte = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  if (ing && emb) return `${parte(ing, 'ingrediente', 'ingredientes')} e ${parte(emb, 'embalagem', 'embalagens')}`;
  if (emb) return parte(emb, 'embalagem', 'embalagens');
  return parte(ing, 'ingrediente', 'ingredientes');
}
