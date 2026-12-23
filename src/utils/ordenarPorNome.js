/**
 * Ordem alfabética estável para listas montadas na hora (ex.: Combos).
 *
 * Tour v6 (item 9): o combo recém-salvo entrava no TOPO da lista (atualização
 * otimista) e ~0,7 s depois o recarregamento do banco (ORDER BY nome) o levava
 * para o lugar alfabético: a lista "pulava". Ordenando sempre no cliente, as
 * duas versões da lista têm a mesma ordem. Sem acento/caixa influenciando
 * ("ágata" junto de "agenda"); empate por id para não trocar de lugar.
 */
export function compararPorNome(a, b) {
  const na = String(a?.nome ?? '');
  const nb = String(b?.nome ?? '');
  const c = na.localeCompare(nb, 'pt-BR', { sensitivity: 'base', numeric: true });
  if (c !== 0) return c;
  return (Number(a?.id) || 0) - (Number(b?.id) || 0);
}

export function ordenarPorNome(lista) {
  return Array.isArray(lista) ? [...lista].sort(compararPorNome) : [];
}

/**
 * Tour v6 (item 11): ordem dos grupos de categoria igual à tela Produtos
 * (alfabética pt-BR, "Sem categoria" no fim). Recebe [nome, itens][] (o
 * Object.entries de um agrupamento) e devolve uma cópia ordenada.
 */
export const SEM_CATEGORIA = 'Sem categoria';
export function ordenarSecoesCategoria(entradas) {
  if (!Array.isArray(entradas)) return [];
  return [...entradas].sort(([a], [b]) => {
    if (a === b) return 0;
    if (a === SEM_CATEGORIA) return 1;
    if (b === SEM_CATEGORIA) return -1;
    return String(a || '').localeCompare(String(b || ''), 'pt-BR');
  });
}
