/**
 * Tour 14: última Home boa guardada no aparelho, POR CONTA.
 *
 * Abrindo o app sem internet, a Home mostrava só a faixa "sem conexão": sem o
 * nome do negócio, sem as mini-caixas e sem os produtos. Agora, quando a carga
 * falha, a Home mostra a última carga boa DESTA conta (com a faixa por cima).
 * Cache de outra conta (troca de conta no mesmo aparelho) é ignorado.
 *
 * Puro (sem AsyncStorage): testado em __tests__/tour14.test.mjs.
 */

export const CHAVE_CACHE_HOME = 'home_ultima_carga_v1';
const VERSAO = 1;

export function serializarCacheHome(userId, payload, at = Date.now()) {
  if (!userId || !payload || typeof payload !== 'object') return null;
  try {
    return JSON.stringify({ v: VERSAO, u: String(userId), at, p: payload });
  } catch (_) {
    return null;
  }
}

/** → payload da MESMA conta, ou null (vazio, formato velho, outra conta, JSON quebrado). */
export function lerCacheHome(raw, userId) {
  if (!raw || !userId) return null;
  try {
    const obj = JSON.parse(raw);
    if (!obj || obj.v !== VERSAO || obj.u !== String(userId)) return null;
    return obj.p && typeof obj.p === 'object' ? obj.p : null;
  } catch (_) {
    return null;
  }
}

/**
 * Abertura do app (22/12/2026): a Home desenha a última carga boa desta conta
 * na hora (em vez do esqueleto até a carga terminar) e troca sem aviso quando
 * a carga nova chega. Só se nenhuma carga desta abertura já foi aplicada
 * (`aplicadoSeq` 0) e o cache tem os números (`d`).
 */
export function usarCacheNaAbertura(payload, aplicadoSeq) {
  return !!(payload && payload.d && typeof payload.d === 'object') && !(aplicadoSeq > 0);
}
