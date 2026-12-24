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

/**
 * Tour v8 re-check (web d-25): a contagem da categoria ("DOCES (2)") vinha da
 * leitura e não descontava o item excluído (escondido na janela do desfazer).
 * @param {{ totalCount?: number, data?: object[] }} secao
 * @param {Set<any>} ocultos ids escondidos (undoDelete.hiddenIds)
 */
export function contagemSemOcultos(secao, ocultos) {
  if (!secao) return 0;
  const data = Array.isArray(secao.data) ? secao.data : [];
  const total = Number.isFinite(Number(secao.totalCount)) && secao.totalCount != null ? Number(secao.totalCount) : data.length;
  const fora = ocultos && typeof ocultos.has === 'function' ? data.filter((it) => it && ocultos.has(it.id)).length : 0;
  return Math.max(0, total - fora);
}
