/**
 * Helpers puros da tela "Atualizar Preços" (AtualizarPrecosScreen).
 *
 * Bug do tutorial: trocar de aba durante o carregamento deixava a lista da aba
 * ANTERIOR com a aba nova ativa (o guard `isLoadingRef` descartava o load
 * novo). Salvar nesse estado gravava valor/id na tabela errada, porque o save
 * escolhia a tabela pela aba ativa e não pela aba de onde a linha veio.
 */

export const TABELA_POR_ABA = {
  insumos: 'materias_primas',
  embalagens: 'embalagens',
  produtos: 'produtos',
  combos: 'delivery_combos',
};

/** Tabela do banco de uma aba; '' para aba desconhecida (nunca chuta). */
export function tabelaDaAba(aba) {
  return TABELA_POR_ABA[aba] || '';
}

/**
 * "Só a última requisição vale": cada load pega um token com next(); ao
 * terminar, só aplica o resultado se isLatest(token). Um load novo nunca é
 * descartado — quem perde é o antigo.
 */
export function createLatestOnly() {
  let atual = 0;
  return {
    next() { atual += 1; return atual; },
    isLatest(token) { return token === atual; },
  };
}

/**
 * Tour v5 (247): tom da "Variação" no modal de Atualizar preço. Antes o aumento
 * do custo de um ingrediente saía verde. Custo (ingredientes, embalagens) que
 * sobe é alerta e que cai é bom; preço de venda (produtos, combos) ao contrário.
 * Variação de 30% ou mais é perigo (confira antes de salvar).
 * @returns {'bom'|'alerta'|'perigo'}
 */
export function tomVariacaoPreco(aba, delta, deltaPerc) {
  if (Math.abs(Number(deltaPerc) || 0) >= 30) return 'perigo';
  const sobe = Number(delta) > 0;
  const ehCusto = aba === 'insumos' || aba === 'embalagens';
  if (ehCusto) return sobe ? 'alerta' : 'bom';
  return sobe ? 'bom' : 'alerta';
}
