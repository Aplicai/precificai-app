/**
 * Qual estado vazio a lista de produtos mostra.
 *
 * Re-check v3 (web 16): excluir o único produto mostrava "Nenhum produto com
 * esse filtro / Limpar filtros" com o filtro em "Todos" — o total ainda
 * contava o produto escondido pelo desfazer. Só há variante de filtro quando
 * algum filtro está ligado; sem filtro, é o vazio normal.
 *
 * @returns {'busca'|'primeiro'|'filtro'}
 */
export function tipoDeVazio({ busca = '', filtroLucro = null, filtroCategoria = null, totalProdutos = 0, ocultos = 0 } = {}) {
  if (String(busca || '').trim()) return 'busca';
  const restantes = Math.max(0, (Number(totalProdutos) || 0) - (Number(ocultos) || 0));
  const comFiltro = filtroLucro != null || filtroCategoria != null;
  if (restantes === 0 || !comFiltro) return 'primeiro';
  return 'filtro';
}
