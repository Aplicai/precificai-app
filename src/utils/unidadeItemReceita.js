/**
 * Tour v7 desktop (016): no editor de receita (base ou produto), o chip da
 * unidade do ingrediente alterna g ↔ kg (e mL ↔ L). A quantidade continua
 * gravada na unidade do ingrediente (kg / L); só a exibição muda.
 * Puro (testável em Node).
 */

const PARES = Object.freeze({ kg: 'g', L: 'mL' });

/** Par exibível da unidade gravada ("kg" → { base: 'kg', sub: 'g' }), ou null (g, un…). */
export function parDeUnidade(unidade) {
  const sub = PARES[unidade];
  return sub ? { base: unidade, sub } : null;
}

/** Item com a exibição trocada (sub ↔ base). Sem par, devolve o mesmo item. */
export function alternarExibicaoUnidade(item) {
  if (!item || !parDeUnidade(item.unidade)) return item;
  const { qtdExib, ...resto } = item;
  return { ...resto, sub: !item.sub };
}

/** Unidade mostrada agora e a do toque seguinte (para o rótulo de acessibilidade). */
export function unidadesDoChip(item) {
  const par = item ? parDeUnidade(item.unidade) : null;
  if (!par) return null;
  return item.sub ? { agora: par.sub, proxima: par.base } : { agora: par.base, proxima: par.sub };
}
