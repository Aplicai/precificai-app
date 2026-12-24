/**
 * Regras do cache de leituras do supabaseDb (puro, testado em
 * __tests__/uxDoherty.test.mjs).
 *
 * Rodada UX 1.0.1 (24/12/2026, docs/carga-e-indices-2026-12-24.md): o TTL era
 * 2 s e cada volta ao Início repetia ~15 leituras (Produtos ~12). Agora 45 s:
 * seguro no mesmo aparelho porque toda gravação pelo wrapper invalida as
 * leituras da tabela (e as RPCs de estoque limpam o cache inteiro). Mudança
 * feita em OUTRO aparelho aparece em até 45 s, ou na hora ao puxar para
 * atualizar (que limpa o cache).
 */
export const CACHE_TTL = 45000;

/** A entrada guardada ainda vale agora? */
export function entradaValida(entry, agora = Date.now()) {
  return !!entry && Number.isFinite(entry.time) && agora - entry.time < CACHE_TTL;
}

/**
 * A gravação em `tabela` invalida a leitura com esta chave? Sem tabela (SQL
 * que não deu para entender): invalida tudo. A chave tem o SQL inteiro, então
 * a tabela juntada num JOIN também conta.
 */
export function deveInvalidar(chave, tabela) {
  if (!tabela) return true;
  return String(chave || '').toLowerCase().includes(String(tabela).toLowerCase());
}
