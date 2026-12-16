/**
 * Margem média (em %) dos produtos visíveis na lista de Produtos.
 *
 * Cada item traz `margem` em FRAÇÃO (0,25 = 25%); produto sem preço vem com o
 * sentinela -1 e fica fora da média, assim como -2 (sem receita) e valores não numéricos.
 * Sem nenhum produto com preço → null (a tela mostra "—", não 0%).
 */
export function margemMediaPercent(itens) {
  const margens = (itens || [])
    .filter((it) => it && Number(it.precoVenda ?? it.preco_venda ?? 1) > 0)
    .map((it) => (typeof it.margem === 'number' || typeof it.margem === 'string') && String(it.margem).trim() !== '' ? Number(it.margem) : NaN)
    .filter((m) => Number.isFinite(m) && m !== -1 && m !== -2) // -2 = sem receita
    .map((m) => m * 100);
  if (!margens.length) return null;
  return margens.reduce((a, b) => a + b, 0) / margens.length;
}
