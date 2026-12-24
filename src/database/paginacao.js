/**
 * Leitura paginada (puro, testado em __tests__/paginacaoLeitura.test.mjs).
 *
 * O PostgREST do Supabase devolve no máximo 1000 linhas por pedido. Sem
 * paginar, uma conta com mais de 1000 insumos perdia itens da receita em
 * silêncio (custo menor, lucro inflado). Revisão UX 1.0.1, #2.
 */
export const TAMANHO_PAGINA = 1000;
export const MAX_PAGINAS = 20;

/**
 * Pede páginas [de, ate] (inclusivo, como o .range do supabase-js) até uma
 * vir com menos de `tamanho` linhas. Erro em qualquer página → { data: null,
 * error } (nunca sucesso parcial). No teto de páginas devolve o que leu com
 * `truncado: true`, para quem chama registrar.
 *
 * @param {(de: number, ate: number, pagina: number) => Promise<{data: any[]|null, error: any}>} buscarPagina
 */
export async function lerTodasAsPaginas(buscarPagina, { tamanho = TAMANHO_PAGINA, maxPaginas = MAX_PAGINAS } = {}) {
  const todas = [];
  for (let pagina = 0; pagina < maxPaginas; pagina += 1) {
    const de = pagina * tamanho;
    const { data, error } = (await buscarPagina(de, de + tamanho - 1, pagina)) || {};
    if (error) return { data: null, error, truncado: false };
    const linhas = Array.isArray(data) ? data : [];
    for (const l of linhas) todas.push(l);
    if (linhas.length < tamanho) return { data: todas, error: null, truncado: false };
  }
  return { data: todas, error: null, truncado: true };
}
