/**
 * Tour 16 (rodada 17): campos de quantidade centralizados (Qtd da receita,
 * passo a passo das embalagens) são de várias linhas no Android para a página
 * rolar quando o arraste começa neles (PROPS_ARRASTE_ROLA_PAGINA, rodada 16).
 * Com fonte grande "0,395" quebrava em duas linhas. Aqui: a escala da fonte do
 * sistema fica limitada nesses campos e, se mesmo assim o texto não couber na
 * largura, a fonte diminui o suficiente; campo sem largura fixa ganha a
 * largura mínima para o texto. Puro (testado em __tests__/rodada17.test.mjs).
 */

/** Escala máxima da fonte do sistema nesses campos (maxFontSizeMultiplier). */
export const ESCALA_MAX_QTD = 1.3;
/** Largura média de um algarismo em relação ao tamanho da fonte (com folga). */
export const LARGURA_POR_CARACTERE = 0.62;
const FOLGA = 2;

function escalaUsada(escala) {
  const e = Number(escala);
  return Math.min(Math.max(Number.isFinite(e) ? e : 1, 1), ESCALA_MAX_QTD);
}

function caracteres(texto) {
  return Math.max(1, String(texto ?? '').length);
}

/**
 * Tamanho de fonte (antes da escala do sistema) para `texto` caber numa linha
 * em `largura` (px), com padding horizontal e borda. Nunca maior que `fonte`.
 */
export function fonteQtdSemQuebra(texto, { largura, fonte, padding = 4, borda = 1, escala = 1, minimo = 8 } = {}) {
  const f = Number(fonte) || 14;
  const l = Number(largura);
  if (!(l > 0)) return f;
  const util = l - 2 * (Number(padding) || 0) - 2 * (Number(borda) || 0) - FOLGA;
  const porFonte = caracteres(texto) * LARGURA_POR_CARACTERE * escalaUsada(escala);
  if (porFonte * f <= util) return f;
  return Math.max(minimo, Math.floor((util / porFonte) * 10) / 10);
}

/** Largura mínima (px) para `texto` caber numa linha com a fonte `fonte`. */
export function larguraQtdSemQuebra(texto, { fonte, padding = 4, borda = 1, escala = 1 } = {}) {
  const f = Number(fonte) || 14;
  return Math.ceil(caracteres(texto) * LARGURA_POR_CARACTERE * f * escalaUsada(escala)
    + 2 * (Number(padding) || 0) + 2 * (Number(borda) || 0) + FOLGA);
}

/**
 * Tour 19 (rodada 20): nome do ingrediente na tabela do produto com fonte
 * grande quebrava no meio da palavra e cortava ("Chocolat|e em p…"). Quebra só
 * entre palavras (estratégia simples, sem hifenização no Android), até 2
 * linhas, e corta só depois disso; a escala da fonte fica limitada como nas
 * outras células, para a palavra caber na coluna.
 */
export const NOME_DUAS_LINHAS = Object.freeze({
  numberOfLines: 2,
  ellipsizeMode: 'tail',
  textBreakStrategy: 'simple',
  android_hyphenationFrequency: 'none',
  maxFontSizeMultiplier: ESCALA_MAX_QTD,
});

/**
 * Tour 20 (rodada 21): com fonte Grande/máxima o nome ainda cortava no meio
 * da palavra na 2ª linha ("Leite condensa…"). Acima de 115% de fonte o nome
 * ganha uma 3ª linha (as palavras inteiras cabem na coluna estreita).
 */
export const ESCALA_NOME_TRES_LINHAS = 1.15;
export function linhasDoNome(escala) {
  return Number(escala) > ESCALA_NOME_TRES_LINHAS ? 3 : 2;
}
export function propsNomeIngrediente(escala) {
  return { ...NOME_DUAS_LINHAS, numberOfLines: linhasDoNome(escala) };
}
