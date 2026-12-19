/**
 * Tour 14: última aba aberta, guardada POR CONTA.
 *
 * Antes a chave `precificai_last_tab` guardava só o nome da aba ("Mais"). Ao
 * trocar de conta pelo link mágico (sem passar pelo "Sair") ou ao reabrir o
 * app instalado, o app voltava no Mais em vez do Início. Agora:
 *   - a aba vem junto com o id da conta; outra conta (ou formato antigo) → Início;
 *   - só o navegador restaura (F5 numa aba); o app instalado sempre abre no Início.
 *
 * Puro (sem AsyncStorage): testado em __tests__/tour14.test.mjs.
 */

export function codificarAbaSalva(userId, aba) {
  if (!userId || !aba) return null;
  return JSON.stringify({ u: String(userId), t: String(aba) });
}

/**
 * @param {string|null} raw   valor guardado
 * @param {string|null} userId conta que está entrando
 * @param {{ web?: boolean, validas?: string[] }} [opts]
 * @returns {string|null} aba para abrir, ou null (= Início)
 */
export function abaParaRestaurar(raw, userId, { web = false, validas = null } = {}) {
  if (!web || !raw || !userId) return null;
  let obj = null;
  try { obj = JSON.parse(raw); } catch (_) { return null; }
  if (!obj || typeof obj !== 'object' || obj.u !== String(userId) || typeof obj.t !== 'string') return null;
  if (Array.isArray(validas) && !validas.includes(obj.t)) return null;
  return obj.t;
}
