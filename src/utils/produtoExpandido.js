/**
 * Lista de produtos: o toque abre os números do produto no próprio cartão
 * ("expandir no lugar", UX 1.0.1) em vez de uma janela por cima.
 */
import { formatCurrency, formatMargem } from './calculations';

/** Só um produto aberto por vez; tocar no mesmo fecha. */
export function alternarExpandido(atual, id) {
  return atual === id ? null : id;
}

/**
 * Linhas do cartão aberto: custo, preço, lucro por venda e lucro (%).
 * margem -2 = falta a receita; -1 = sem preço de venda (convenção da lista).
 */
export function linhasDoProdutoExpandido(item) {
  const p = item || {};
  const preco = Number(p.precoVenda ?? p.preco_venda) || 0;
  const semReceita = !!p.semReceita || p.margem === -2;
  const semPreco = !semReceita && (p.margem === -1 || !(preco > 0));
  const lucro = Number(p.lucro);
  const margem = Number(p.margem);
  const lucroNegativo = !semReceita && !semPreco && Number.isFinite(lucro) && lucro < 0;
  const margemNegativa = !semReceita && !semPreco && Number.isFinite(margem) && margem < 0;
  return [
    { label: 'Custo dos itens', valor: semReceita ? 'Falta a receita' : formatCurrency(p.custoTotal), negativo: false },
    { label: 'Preço de venda', valor: preco > 0 ? formatCurrency(preco) : 'Sem preço', negativo: false },
    {
      label: 'Lucro por venda',
      valor: semReceita ? 'Falta a receita' : semPreco ? 'Sem preço' : formatCurrency(lucro),
      negativo: lucroNegativo,
    },
    {
      label: 'Lucro (%)',
      valor: semReceita ? 'Falta a receita' : semPreco ? 'Sem preço' : Number.isFinite(margem) ? formatMargem(margem) : '-',
      negativo: margemNegativa,
    },
  ];
}
