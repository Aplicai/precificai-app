/**
 * Alvo de toque (Lei de Fitts, UX 1.0.1): todo botão tocável tem pelo menos
 * 48×48 dp de área. Quando o desenho é menor (✕ de 24, pílula de 32), o
 * `hitSlop` completa a diferença sem mudar o visual.
 *
 * Puro (sem React Native) para ser testado em __tests__/uxFittsHick.test.mjs.
 */
export const ALVO_MINIMO = 48;

/** Altura mínima de um chip tocável (o hitSlop completa até 48). */
export const CHIP_TOCAVEL_MINIMO = 40;

function folga(tamanho) {
  const n = Number(tamanho);
  if (!Number.isFinite(n) || n <= 0) return ALVO_MINIMO / 2;
  return Math.max(0, Math.ceil((ALVO_MINIMO - n) / 2));
}

/**
 * hitSlop que leva um alvo de `largura`×`altura` até 48×48.
 * `hitSlopPara(24)` → 12 de cada lado; `hitSlopPara(120, 32)` → só 8 em cima/baixo.
 */
export function hitSlopPara(largura, altura = largura) {
  const v = folga(altura);
  const h = folga(largura);
  return { top: v, bottom: v, left: h, right: h };
}

/**
 * Altura e hitSlop de um Chip. Só de leitura: mantém a altura da densidade.
 * Tocável: no mínimo 40 de altura e hitSlop vertical até 48 (a largura do
 * chip já vem do texto).
 */
export function alvoDoChip(chipHeight, tocavel) {
  const base = Number(chipHeight) > 0 ? Number(chipHeight) : 0;
  if (!tocavel) return { minHeight: base, hitSlop: undefined };
  const minHeight = Math.max(base, CHIP_TOCAVEL_MINIMO);
  const { top, bottom } = hitSlopPara(ALVO_MINIMO, minHeight);
  return { minHeight, hitSlop: { top, bottom, left: 0, right: 0 } };
}
