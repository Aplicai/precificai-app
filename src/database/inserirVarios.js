/**
 * Tour 11 (velocidade): grava várias linhas do mesmo INSERT numa ida só ao
 * servidor quando o banco sabe (supabaseDb.insertManyAsync); senão, uma por
 * vez, na ordem (bancos de teste e o SQLite antigo).
 *
 * @param {object} db wrapper (getAllAsync/runAsync[/insertManyAsync])
 * @param {string} sql INSERT INTO t (cols) VALUES (?, ...)
 * @param {Array<Array<any>>} listaParams parâmetros de cada linha, na ordem
 * @returns {Promise<Array<{ lastInsertRowId: any }>>} na ordem das linhas
 */
export async function inserirVarios(db, sql, listaParams) {
  const lista = Array.isArray(listaParams) ? listaParams : [];
  if (!lista.length) return [];
  if (lista.length > 1 && db && typeof db.insertManyAsync === 'function') {
    return db.insertManyAsync(sql, lista);
  }
  const out = [];
  for (const params of lista) out.push(await db.runAsync(sql, params));
  return out;
}
