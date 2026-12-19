/**
 * Tour 12: "Sem vendas: 1 produtos", "Ver os 1 produtos" nos rótulos de
 * acessibilidade. Número + palavra no singular ou no plural.
 *   contagem(1, 'produto') → '1 produto'; contagem(2, 'produto') → '2 produtos'
 *   contagem(3, 'venda no mês', 'vendas no mês')
 */
export function plural(n, singular, pluralForma) {
  const num = Number(n);
  return Math.abs(num) === 1 ? singular : (pluralForma || `${singular}s`);
}

export function contagem(n, singular, pluralForma) {
  const num = Number.isFinite(Number(n)) ? Number(n) : 0;
  return `${num} ${plural(num, singular, pluralForma)}`;
}
