/**
 * Tour v8 (web d-light-44, m-light-83; Android 37): "Salvar" sem ter mudado
 * nada ficava 2–3 s em "Salvando…" (regravava a ficha e recalculava todos os
 * combos) e fechava sem o "✓ Salvo". Com tudo igual ao que veio do banco, o
 * salvar não grava nada: mostra o "✓ Salvo" na hora e fecha.
 *
 * Puro (testado em __tests__/tourV8.test.mjs). Na dúvida (sem base para
 * comparar), devolve false e o salvar segue normal.
 */

const CENTAVO = 0.005;

function precoIgual(precoResolvido, precoNoForm) {
  if (precoResolvido == null) return true; // nada de preço a resolver (receita base)
  const a = Number(precoResolvido);
  const b = Number(precoNoForm);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) < CENTAVO;
}

/**
 * Ficha aberta como modal (EntityCreateModal): compara o snapshot do formulário.
 * `precoResolvido`: o preço que o salvar gravaria (resolverPrecoAoSalvar — com
 * o campo vazio vira o sugerido, e isso é mudança).
 */
export function nadaMudouNoFormulario({ editando, snapshotPronto, snapshotInicial, snapshotAtual, precoResolvido = null, precoNoForm = null } = {}) {
  if (!editando || !snapshotPronto) return false;
  if (typeof snapshotInicial !== 'string' || !snapshotInicial) return false;
  if (snapshotAtual !== snapshotInicial) return false;
  return precoIgual(precoResolvido, precoNoForm);
}

/**
 * Ficha em tela cheia (ProdutoFormScreen): as pendências do autosave
 * (mudancasPendentesProduto) dizem se a linha do produto ou a composição
 * mudaram desde a última gravação.
 */
export function nadaMudouNaFicha({ editando, pendentes, precoResolvido = null, precoNoForm = null } = {}) {
  if (!editando || !pendentes || typeof pendentes !== 'object') return false;
  if (pendentes.registro !== false || pendentes.composicao !== false) return false;
  return precoIgual(precoResolvido, precoNoForm);
}
