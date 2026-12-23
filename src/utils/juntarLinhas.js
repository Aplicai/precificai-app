/**
 * Tour v6 (Frente A, item 2): no web cada JOIN do wrapper SQL → PostgREST
 * (supabaseDb.executeJoinQuery) vira DUAS idas ao servidor, uma atrás da
 * outra (a tabela principal e depois a juntada por id). Telas que já leem as
 * duas tabelas inteiras juntam aqui, em memória, numa ida só.
 *
 * INNER JOIN: linha sem par na outra tabela fica de fora (igual ao SQL).
 * @param {Array<object>} linhas  tabela principal
 * @param {string} chave          coluna de `linhas` com o id da outra tabela
 * @param {Array<object>} outras  outra tabela (com `id`)
 * @param {Object<string,string>} campos  { nomeNaSaida: colunaDaOutra }
 */
export function juntarPorId(linhas, chave, outras, campos) {
  const porId = new Map((Array.isArray(outras) ? outras : []).map((o) => [String(o?.id), o]));
  const out = [];
  for (const l of Array.isArray(linhas) ? linhas : []) {
    const o = l && l[chave] != null ? porId.get(String(l[chave])) : null;
    if (!o) continue;
    const r = { ...l };
    for (const [saida, col] of Object.entries(campos || {})) r[saida] = o[col];
    out.push(r);
  }
  return out;
}
