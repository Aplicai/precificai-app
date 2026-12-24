/**
 * Menu "Mais" com menos escolhas (Lei de Hick, UX 1.0.1): ficam à vista só os
 * itens mais usados e o resto vai para o grupo recolhível "Mais opções".
 * Nenhum destino some: cada item fica em exatamente um dos dois lugares.
 *
 * Embalagens segue em 1º por decisão do dono (16/12/2026). "Perfil do
 * negócio" não é item do Mais (fica em Configurações e no menu da conta).
 */
export const PRINCIPAIS_DO_MAIS = ['embalagens', 'financeiro', 'delivery', 'listacompras', 'relatorio', 'suporte'];

export const MAX_PRINCIPAIS_DO_MAIS = 6;

/**
 * @param grupos já filtrados (flags, plano, desktop) — [{ key, groupColor, items }]
 * @returns {{ principais: Array, outros: Array }} principais na ordem de
 *   `chaves` (com a cor do grupo de origem); outros = grupos originais sem os
 *   principais, na ordem original, sem grupos vazios.
 */
export function separarMenuMais(grupos, chaves = PRINCIPAIS_DO_MAIS, max = MAX_PRINCIPAIS_DO_MAIS) {
  const lista = Array.isArray(grupos) ? grupos : [];
  const porChave = new Map();
  for (const g of lista) {
    for (const it of g.items || []) {
      if (!porChave.has(it.key)) porChave.set(it.key, { ...it, groupColor: it.groupColor || g.groupColor });
    }
  }
  const principais = [];
  for (const k of chaves) {
    if (principais.length >= max) break;
    if (porChave.has(k)) principais.push(porChave.get(k));
  }
  const usados = new Set(principais.map((i) => i.key));
  const outros = lista
    .map((g) => ({ ...g, items: (g.items || []).filter((it) => !usados.has(it.key)) }))
    .filter((g) => g.items.length > 0);
  return { principais, outros };
}
