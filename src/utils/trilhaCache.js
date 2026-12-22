/**
 * Abertura do app (22/12/2026): a trilha da Home desenha na hora a partir do
 * último retrato/jornada bons DESTA conta (cache `trilha_ultima_v1`, ver
 * src/services/trilha.js), enquanto a leitura nova corre. Cache de outra
 * conta, vazio ou quebrado → null (a trilha espera a leitura, como antes).
 *
 * Puro: testado em __tests__/trilhaCache.test.mjs.
 */
import { montarTrilha } from './trilha';

/** cache = { u, retrato, jornada: { concluidas: [], dados } } → trilha ou null. */
export function trilhaDoCache(cache, uid, hoje = new Date()) {
  if (!uid || !cache || typeof cache !== 'object' || cache.u !== uid || !cache.retrato) return null;
  try {
    return montarTrilha({ retrato: cache.retrato, jornada: { ...(cache.jornada || {}), erro: false }, hoje }) || null;
  } catch (_) {
    return null;
  }
}
