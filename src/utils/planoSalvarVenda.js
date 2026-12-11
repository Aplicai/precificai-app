/**
 * Plano para gravar a venda do mês de um produto/combo (Matriz BCG / Ranking).
 *
 * Antes: apagava e depois inseria — se o INSERT falhasse, o número antigo
 * já tinha ido embora (e nos combos o erro era engolido). Agora:
 *  - já existe linha  → UPDATE na primeira (e só depois apaga duplicadas antigas)
 *  - não existe       → INSERT
 *  - quantidade 0     → DELETE (não há número a preservar)
 *
 * @param {Array<{id:any}>} existentes linhas atuais (produto + mês)
 * @param {number} qty quantidade digitada
 * @returns {{ tipo: 'update', id: any, apagarIds: any[] } | { tipo: 'insert' } | { tipo: 'delete' } | { tipo: 'nada' }}
 */
export function planoSalvarVenda(existentes, qty) {
  const linhas = (existentes || []).filter((r) => r && r.id != null);
  const q = Number(qty);
  if (!Number.isFinite(q) || q <= 0) {
    return linhas.length ? { tipo: 'delete' } : { tipo: 'nada' };
  }
  if (linhas.length) {
    const [primeira, ...resto] = linhas;
    return { tipo: 'update', id: primeira.id, apagarIds: resto.map((r) => r.id) };
  }
  return { tipo: 'insert' };
}
