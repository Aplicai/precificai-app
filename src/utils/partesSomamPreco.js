/**
 * Partes de uma conta exibidas em centavos que SOMAM exatamente o total.
 *
 * Tour 7 (E03/H45): cada parte era arredondada sozinha e a soma das partes
 * mostradas dava 1 centavo a mais ou a menos que o preço (0,55 + 0,03 + 1,62 +
 * 0,06 + 0,40 = 2,66 para um preço de 2,65). Aqui cada parte é arredondada para
 * centavos e a diferença que sobrar vai para a MAIOR parte ajustável (a que
 * menos muda em proporção). Partes marcadas `fixo` (ex.: o lucro, que aparece
 * em destaque em outro lugar da tela) nunca são mexidas.
 *
 * @param {Array<{valor:number, fixo?:boolean}>} partes
 * @param {number} total  o preço exibido
 * @returns {number[]} valores em centavos (reais com 2 casas), na mesma ordem
 */
export function centavos(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Math.sign(n) * Number.EPSILON) * 100);
}

export function partesQueSomamOTotal(partes, total) {
  const lista = Array.isArray(partes) ? partes : [];
  const cents = lista.map((p) => centavos(p && p.valor));
  const alvo = centavos(total);
  const diff = alvo - cents.reduce((a, b) => a + b, 0);
  if (diff !== 0) {
    let idx = -1;
    lista.forEach((p, i) => {
      if (p && p.fixo) return;
      if (idx < 0 || Math.abs(cents[i]) > Math.abs(cents[idx])) idx = i;
    });
    // Só corrige diferença de arredondamento (alguns centavos); diferença grande
    // é sinal de conta incompleta e não deve ser escondida numa parte.
    if (idx >= 0 && Math.abs(diff) <= Math.max(2, lista.length)) cents[idx] += diff;
  }
  return cents.map((c) => c / 100);
}
