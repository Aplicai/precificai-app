/**
 * Escolhe a dica da vez sem repetir até passar por todas (pedido do Erick,
 * 23/12/2026: "preciso de muitas pro user nunca achar que elas repetem").
 * Puro: o contador vem de fora (AsyncStorage por tela, ver useDicaDaVez).
 *
 * A ordem é embaralhada uma vez por tela com semente fixa (a mesma sempre),
 * e o contador anda 1 a cada visita: n dicas → n visitas sem repetir.
 */
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function ordemEmbaralhada(n, semente) {
  const idx = Array.from({ length: n }, (_, i) => i);
  let s = hash(String(semente)) || 1;
  for (let i = n - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

/** Índice (na lista original) da dica da visita `contador`. */
export function indiceDaVez(n, contador, semente = '') {
  if (!n) return -1;
  const ordem = ordemEmbaralhada(n, semente);
  const c = Number.isFinite(Number(contador)) && Number(contador) >= 0 ? Math.floor(Number(contador)) : 0;
  return ordem[c % n];
}

export const PREFIXO_CONTADOR = 'preci_dica_vez_';
