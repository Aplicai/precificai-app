/**
 * Tour v6 (240): item recém-salvo entra na lista agrupada (SectionList) na
 * hora, antes de a releitura do servidor voltar (~3 s no celular). A releitura
 * depois põe na ordem e com a categoria certa.
 * Puro (testado em __tests__/tourV6FinalA.test.mjs).
 *
 * @param {Array<{ catId: any, data: object[], totalCount?: number }>} secoes
 * @param {{ id: any, categoria_id?: any }} linha
 * @returns a mesma lista se não muda nada; senão uma cópia.
 */
export function inserirLinhaNaSecao(secoes, linha) {
  const lista = Array.isArray(secoes) ? secoes : [];
  if (!linha || linha.id == null) return lista;
  if (lista.some((s) => (s.data || []).some((x) => x && x.id === linha.id))) return lista;
  const cat = linha.categoria_id == null ? null : linha.categoria_id;
  let i = lista.findIndex((s) => s.catId === cat);
  if (i < 0) i = lista.findIndex((s) => s.catId == null);
  if (i < 0) {
    return [...lista, { title: 'Sem categoria', catId: null, data: [linha], totalCount: 1 }];
  }
  return lista.map((s, k) => (k === i
    ? { ...s, data: [...(s.data || []), linha], totalCount: (Number(s.totalCount) || (s.data || []).length) + 1 }
    : s));
}
