/**
 * Tour v5 (print 194): os chips da Meta de faturamento quebravam o valor em
 * duas linhas ("R$ 3.000 / ,00") em 360 dp. Valor curto: "R$ 3 mil".
 * Puro: testado em __tests__/tourV5Lote2.test.mjs.
 */
function numeroBR(v, casas) {
  const arred = Math.round(v * 10 ** casas) / 10 ** casas;
  return arred.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });
}

export function formatReaisCompacto(valor) {
  const v = Number(valor) || 0;
  const sinal = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 1e6) return `${sinal}R$ ${numeroBR(a / 1e6, 1)} mi`;
  if (a >= 1e3) return `${sinal}R$ ${numeroBR(a / 1e3, 1)} mil`;
  return `${sinal}R$ ${numeroBR(a, 0)}`;
}
