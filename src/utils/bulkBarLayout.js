/**
 * Tour v5 (Android, 360 dp): a barra de ações em massa (Ingredientes,
 * Produtos, Receitas base, Embalagens) punha tudo numa linha só e cortava
 * "Duplicar", "Favoritar", "Reajustar" e o "Excluir" para fora da tela, sem
 * rolagem. No celular as ações extras vão para linhas de botões iguais
 * (ícone em cima, nome embaixo) que sempre cabem.
 *
 * Puro: testado em __tests__/tourV5Lote2.test.mjs.
 */

/** Largura a partir da qual cabe tudo numa linha (barra tem no máximo 540). */
export const LARGURA_UMA_LINHA = 600;
/** Botões por linha no celular (~105 dp cada em 360 dp de tela). */
export const MAX_POR_LINHA = 3;

/**
 * Quantas ações vão em cada linha. Linhas equilibradas: 4 → [2, 2],
 * 5 → [3, 2], 6 → [3, 3]. Tela larga → uma linha só.
 */
export function dividirAcoesBulk(n, { largura = 0 } = {}) {
  const total = Math.max(0, Math.floor(Number(n) || 0));
  if (!total) return [];
  if (largura >= LARGURA_UMA_LINHA) return [total];
  const linhas = Math.ceil(total / MAX_POR_LINHA);
  const base = Math.floor(total / linhas);
  let sobra = total % linhas;
  const out = [];
  for (let i = 0; i < linhas; i++) {
    out.push(base + (sobra > 0 ? 1 : 0));
    if (sobra > 0) sobra--;
  }
  return out;
}
