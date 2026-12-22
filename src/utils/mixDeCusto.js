/**
 * Quanto do preço vai para ingredientes e embalagens "na média do negócio"
 * (o CMV médio da Home, dos Relatórios e da Meta do Simulador).
 *
 * Tour v5b (prints 047, 065): era Σ custo ÷ Σ preço de UM de cada produto. Um
 * produto de teste com prejuízo grande (Beijinho: custo R$ 5,20, preço R$ 2,50)
 * levava a média a 142% → "-R$ 81 a cada R$ 100" e "Modelo financeiro inviável",
 * mesmo com o Brigadeiro dando lucro.
 *
 * Agora:
 *  - com vendas anotadas: pesa cada produto pelo que vendeu (Σ custo×qtd ÷
 *    Σ preço×qtd) — se o que dá prejuízo vende muito, a média mostra isso;
 *  - sem vendas: um de cada, mas produto que custa MAIS que o preço fica fora da
 *    média (ele já aparece sozinho em "Revise estes preços"/margem baixa) e é
 *    devolvido em `foraDaMedia` para a tela avisar. Se TODOS custam mais que o
 *    preço, a conta é com todos (não esconde o prejuízo).
 *
 * @param {{id:any, nome?:string, custo:number, preco:number}[]} itens produtos com receita e preço > 0
 * @param {Record<string, number>} vendas qtd vendida por id de produto
 * @returns {{custo:number, preco:number, perc:number, base:'vendas'|'cardapio', foraDaMedia:string[]}}
 */
export function mixDeCusto(itens, vendas = {}) {
  const lista = (Array.isArray(itens) ? itens : []).filter(
    (p) => p && Number(p.preco) > 0 && Number.isFinite(Number(p.custo)),
  );
  const q = (p) => Math.max(0, Number((vendas || {})[p.id]) || 0);

  let custo = 0;
  let preco = 0;
  for (const p of lista) { custo += Number(p.custo) * q(p); preco += Number(p.preco) * q(p); }
  if (preco > 0) return { custo, preco, perc: custo / preco, base: 'vendas', foraDaMedia: [] };

  const comLucroPossivel = lista.filter((p) => Number(p.custo) < Number(p.preco));
  const usados = comLucroPossivel.length > 0 ? comLucroPossivel : lista;
  const foraDaMedia = usados === lista ? [] : lista.filter((p) => !usados.includes(p)).map((p) => p.nome || '');
  custo = usados.reduce((a, p) => a + Number(p.custo), 0);
  preco = usados.reduce((a, p) => a + Number(p.preco), 0);
  return { custo, preco, perc: preco > 0 ? custo / preco : 0, base: 'cardapio', foraDaMedia };
}

/** Soma a quantidade vendida por produto (linhas da tabela `vendas`). */
export function vendasPorProduto(linhas) {
  const out = {};
  for (const v of Array.isArray(linhas) ? linhas : []) {
    if (!v || v.produto_id == null) continue;
    out[v.produto_id] = (out[v.produto_id] || 0) + (Number(v.quantidade) || 0);
  }
  return out;
}
