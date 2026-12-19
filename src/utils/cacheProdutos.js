/**
 * Tour 18 (rodada 19): última lista de Produtos boa guardada no aparelho, POR
 * CONTA (mesmo formato e regra do cache da Home, utils/cacheHome.js).
 *
 * Abrindo Produtos sem internet (app frio), a lista vinha vazia com o erro.
 * Agora, quando a carga falha e nada carregou nesta abertura, a tela mostra a
 * última lista boa DESTA conta com o aviso de sem conexão. Sai no logout
 * (logoutCleanup). Puro (sem AsyncStorage): testado em __tests__/rodada19.
 */
import { serializarCacheHome, lerCacheHome } from './cacheHome';

export const CHAVE_CACHE_PRODUTOS = 'produtos_ultima_carga_v1';

// Lista enorme não vai para o aparelho (AsyncStorage no web tem limite).
const MAX_PRODUTOS_CACHE = 500;

/** Só guarda a lista completa (sem busca nem filtro de categoria). */
export function podeGuardarCacheProdutos({ busca, filtroCategoria, total }) {
  return !String(busca || '').trim() && filtroCategoria == null && Number(total) <= MAX_PRODUTOS_CACHE;
}

export function serializarCacheProdutos(userId, payload, at = Date.now()) {
  if (!payload || !Array.isArray(payload.sections)) return null;
  return serializarCacheHome(userId, payload, at);
}

/** → { sections, categorias, catColorMap, config, totalProdutos, totalSemReceita } da MESMA conta, ou null. */
export function lerCacheProdutos(raw, userId) {
  const p = lerCacheHome(raw, userId);
  return p && Array.isArray(p.sections) ? p : null;
}

/** Filtro de categoria escolhido depois: aplica à lista guardada. */
export function secoesDoCacheProdutos(p, filtroCategoria) {
  const secs = Array.isArray(p?.sections) ? p.sections : [];
  return filtroCategoria == null ? secs : secs.filter((s) => s && s.catId === filtroCategoria);
}

/** Tour 19 (rodada 20): aviso da lista guardada (abaixo de "Sem conexão agora"), curto para não cortar. */
export const TEXTO_PRODUTOS_OFFLINE = 'Mostrando a última lista que carregou.';
