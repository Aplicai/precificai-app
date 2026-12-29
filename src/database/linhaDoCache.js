/**
 * Abrir para editar sem ida ao servidor (1.0.2, "app lento ao tocar").
 *
 * `SELECT * FROM t WHERE id = ?` é o que os formulários leem ao abrir um item;
 * a lista que a pessoa acabou de ver já leu `SELECT * FROM t [ORDER BY ...]`
 * com a linha inteira. Se essa lista está no cache (válida: toda gravação na
 * tabela a invalida), a linha sai dela na hora. Puro, testado em
 * __tests__/linhaDoCache.test.mjs.
 */
const RE_POR_ID = /^\s*SELECT \* FROM ([a-z_]+) WHERE id = \?\s*$/i;
const RE_LISTA = /^\s*SELECT \* FROM ([a-z_]+)(\s+ORDER BY [^;]*)?\s*$/i;

/** Tabela de `SELECT * FROM t WHERE id = ?`, ou null. */
export function tabelaPorId(sql) {
  const m = RE_POR_ID.exec(String(sql || ''));
  return m ? m[1].toLowerCase() : null;
}

/**
 * Procura a linha `id` nas listas inteiras de `tabela` guardadas.
 * @param {Iterable<[string, any]>} entradas pares [chave, entrada] do cache
 * @param {(entrada) => boolean} valida
 * @returns a linha, ou undefined quando nenhuma lista válida a tem.
 */
export function acharLinhaNasListas(entradas, { userId, tabela, id, valida }) {
  if (id == null || !tabela) return undefined;
  const prefixo = `${userId ? String(userId) : '-'}|`;
  for (const [chave, entrada] of entradas) {
    if (!chave.startsWith(prefixo) || !chave.endsWith('|[]')) continue;
    const sql = chave.slice(prefixo.length, -3);
    const m = RE_LISTA.exec(sql);
    if (!m || m[1].toLowerCase() !== tabela) continue;
    if (!valida(entrada) || !Array.isArray(entrada.data)) continue;
    const linha = entrada.data.find((r) => r && String(r.id) === String(id));
    if (linha) return linha;
  }
  return undefined;
}
