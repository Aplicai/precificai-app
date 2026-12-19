/**
 * Tour 20 (rodada 21): Atualizar preços e Financeiro abertos sem internet
 * depois de reabrir o app não mostravam os últimos dados (a memória do app
 * some ao fechar). Mesma regra do cache de Produtos/Home: guardado no
 * aparelho POR CONTA, ignorado para outra conta, apagado no logout e na troca
 * de conta (logoutCleanup). Puro (sem AsyncStorage): rodada21.test.mjs.
 */
import { serializarCacheHome, lerCacheHome } from './cacheHome';

export const CHAVE_CACHE_PRECOS = 'precos_ultima_carga_v1';
export const CHAVE_CACHE_FINANCEIRO = 'financeiro_ultima_carga_v1';

// Lista enorme não vai para o aparelho (AsyncStorage no web tem limite).
export const MAX_ITENS_CACHE_ABA = 800;

/** Junta a lista desta aba ao que já estava guardado (outras abas ficam). → texto ou null. */
export function serializarCachePrecos(userId, rawAntigo, aba, lista, at = Date.now()) {
  if (!userId || !aba || !Array.isArray(lista) || lista.length > MAX_ITENS_CACHE_ABA) return null;
  const antigo = lerCacheHome(rawAntigo, userId);
  const abas = { ...((antigo && antigo.abas) || {}), [aba]: lista };
  return serializarCacheHome(userId, { abas }, at);
}

/** Lista guardada da aba, da MESMA conta → array ([] sem cache). */
export function listaDoCachePrecos(raw, userId, aba) {
  const p = lerCacheHome(raw, userId);
  const l = p && p.abas && p.abas[aba];
  return Array.isArray(l) ? l : [];
}

/** Linhas lidas do Financeiro (já normalizadas) → texto ou null. */
export function serializarCacheFinanceiro(userId, linhas, at = Date.now()) {
  if (!linhas || !Array.isArray(linhas.fixas) || !Array.isArray(linhas.variaveis) || !Array.isArray(linhas.fat)) return null;
  return serializarCacheHome(userId, linhas, at);
}

/** → { config, fixas, variaveis, fat, segmento, ajustes } da MESMA conta, ou null. */
export function lerCacheFinanceiro(raw, userId) {
  const p = lerCacheHome(raw, userId);
  return p && Array.isArray(p.fixas) && Array.isArray(p.variaveis) && Array.isArray(p.fat) ? p : null;
}
