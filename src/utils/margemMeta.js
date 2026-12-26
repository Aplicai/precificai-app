/**
 * Meta de margem — fonte única do que é "margem baixa" no app.
 *
 * Antes cada tela tinha o seu corte: 10% no card de status da Home, 20%
 * (lucro_desejado da conta) em "Margem Baixa", 15% fixo em "Carteira
 * saudável"/"Quanto sobra por venda", e a lista de Produtos mostrava 15% até
 * a configuração chegar. Agora a meta é a margem de lucro do Financeiro
 * (`configuracao.lucro_desejado`), com 15% só quando ela não foi preenchida.
 *
 * Faixas (as mesmas do semáforo da lista de Produtos):
 *   'acima'  → margem ≥ meta                     (verde)
 *   'medio'  → meta − 10 pontos ≤ margem < meta  (amarelo)
 *   'abaixo' → margem < meta − 10 pontos          (vermelho)
 * "Margem baixa" = qualquer coisa abaixo da meta ('medio' ou 'abaixo').
 *
 * Todos os percentuais são decimais (0.15 = 15%). Puro, testado em
 * `__tests__/margemMeta.test.mjs`.
 */

export const MARGEM_META_PADRAO = 0.15;
export const FAIXA_ATENCAO_MARGEM = 0.10;

function num(v) {
  if (v == null || v === '') return NaN;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : NaN;
}

/** Meta de margem da conta: lucro_desejado válido (0 < x < 1) ou 15%. */
export function resolverMargemMeta(lucroDesejado) {
  const n = num(lucroDesejado);
  return n > 0 && n < 1 ? n : MARGEM_META_PADRAO;
}

/**
 * Margem usada para o preço sugerido de UM produto.
 *
 * `margem_lucro_produto` 0 ou vazio = "usar a margem da conta": o Kit de
 * Início, o cadastro rápido (modal) e o Preço rápido gravam 0 sem mostrar
 * campo nenhum, então 0 nunca significou "vender sem lucro". Só um valor
 * positivo digitado na ficha completa vira margem própria.
 */
export function margemDoProduto(margemProduto, lucroDesejadoConta) {
  const n = num(margemProduto);
  if (n > 0 && n < 1) return n;
  return resolverMargemMeta(lucroDesejadoConta);
}

/** Faixa da margem em relação à meta, ou null quando a margem não existe. */
export function classificarMargem(margem, meta) {
  const m = num(margem);
  if (!Number.isFinite(m)) return null;
  const alvo = resolverMargemMeta(meta);
  if (m >= alvo) return 'acima';
  if (m >= alvo - FAIXA_ATENCAO_MARGEM) return 'medio';
  return 'abaixo';
}

/** true quando a margem está abaixo da meta (a mesma regra em todas as telas). */
export function isMargemBaixa(margem, meta) {
  const c = classificarMargem(margem, meta);
  return c === 'medio' || c === 'abaixo';
}

/**
 * Status do Painel para os produtos abaixo da meta. Tour v6 (001): dizia
 * "1 produto com lucro baixo" para um produto com lucro NEGATIVO, enquanto a
 * lista logo abaixo dizia prejuízo. Prejuízo = margem < 0 (a mesma régua da
 * lista de pendências da Home).
 * @param {{ margem:number }[]} produtos
 */
export function textoStatusMargemBaixa(produtos) {
  const lista = produtos || [];
  const neg = lista.filter((p) => num(p && p.margem) < 0).length;
  const baixo = lista.length - neg;
  const plural = (n) => (n === 1 ? 'produto' : 'produtos');
  if (neg > 0 && baixo > 0) return `${neg} ${plural(neg)} com prejuízo e ${baixo} com lucro baixo`;
  if (neg > 0) return `${neg} ${plural(neg)} com prejuízo`;
  if (baixo > 0) return `${baixo} ${plural(baixo)} com lucro baixo`;
  return '';
}

/**
 * Rodada 2 Android: "% de lucro só deste produto" aceitava 150 e 99999999 e o
 * autosave gravava. Acima de 100% o lucro não cabe no preço: mostra um aviso
 * e grava a margem que já estava salva. Vazio = usar a do Financeiro (null).
 * `percentual` vem em pontos (15 = 15%); devolve a fração (0.15).
 */
export const MARGEM_PRODUTO_MAX = 100;
const numBR = (v) => (typeof v === 'number' ? num(v) : num(String(v ?? '').trim().replace(/\./g, '').replace(',', '.')));
export function margemAcimaDoLimite(percentual) {
  const n = numBR(percentual);
  return Number.isFinite(n) && n > MARGEM_PRODUTO_MAX;
}
export function margemProdutoParaGravar(texto, gravada = null) {
  const t = String(texto ?? '').trim();
  if (t === '') return null;
  const n = numBR(t);
  if (!Number.isFinite(n) || n < 0) return gravada ?? null;
  if (n > MARGEM_PRODUTO_MAX) return gravada ?? null;
  return n / 100;
}
