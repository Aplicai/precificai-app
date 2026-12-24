/**
 * Rodada UX 1.0.1 ("expandir no lugar", 24/12/2026): a caixa que troca de
 * conteúdo (faixa da trilha ↔ trilha inteira) cresce/encolhe da altura antiga
 * para a nova em vez de pular. Puro, testado em __tests__/focoTrilha.test.mjs.
 */
export const DURACAO_CRESCER_MS = 250;

/**
 * → { de, para, duracao } | null (null = troca direta, sem animar):
 * "reduzir movimento", sem altura antiga medida, altura nova inválida ou
 * diferença menor que 1 px.
 */
export function planoDeAltura({ antes, depois, reduzir = false } = {}) {
  if (reduzir) return null;
  const a = Number(antes);
  const d = Number(depois);
  if (!Number.isFinite(a) || !Number.isFinite(d) || a <= 0 || d <= 0) return null;
  if (Math.abs(d - a) < 1) return null;
  return { de: a, para: d, duracao: DURACAO_CRESCER_MS };
}
