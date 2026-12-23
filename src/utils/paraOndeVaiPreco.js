/**
 * "Para onde vai o preço" (modal do produto). Tour desktop v6 (014): com
 * prejuízo, o "Prejuízo R$ 0,27" aparecia como mais uma fatia do preço e a
 * conta não fechava (0,48 + 0,24 + 0,01 + 0,04 + 0,27 = 1,04, preço 0,50).
 *
 * Agora:
 * - com lucro: partes + lucro = preço;
 * - com prejuízo: partes = custo total; e, à parte, "o preço não cobre:
 *   faltam R$ X" (preço + falta = custo total).
 *
 * @param {object} p
 * @param {number} p.ingredientes  custo dos itens por unidade (CMV)
 * @param {number} p.contas        contas do mês e salário (por unidade)
 * @param {number} p.taxas         impostos e taxas da venda
 * @param {number} p.perdas
 * @param {number} p.lucro         lucro líquido (negativo = prejuízo)
 * @param {number} p.preco         preço usado na conta
 * @param {boolean} [p.temEmbalagem]
 */
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function paraOndeVaiPreco({ ingredientes, contas, taxas, perdas, lucro, preco, temEmbalagem = false }) {
  const partes = [
    { k: 'ing', rotulo: temEmbalagem ? 'Ingredientes e embalagem' : 'Ingredientes', valor: r2(ingredientes) },
    { k: 'fix', rotulo: 'Contas do mês e seu salário', valor: r2(contas) },
    { k: 'var', rotulo: 'Taxas', valor: r2(taxas) },
    { k: 'per', rotulo: 'Perdas', valor: r2(perdas) },
  ].filter((l) => l.k === 'ing' || l.valor > 0);
  const precoR = r2(preco);
  const lucroR = r2(lucro);
  const custoTotal = r2(precoR - lucroR);
  const prejuizo = lucroR < 0;
  return {
    partes,
    preco: precoR,
    custoTotal,
    prejuizo,
    lucro: prejuizo ? 0 : lucroR,
    falta: prejuizo ? r2(-lucroR) : 0,
  };
}
