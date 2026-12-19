/**
 * Tour 19 (rodada 20): sair rápido do produto grava a mudança DEPOIS que a
 * Home já releu (a gravação de saída termina com a Home na tela), e a Home
 * mostrava os valores antigos até a próxima visita. A Home agora escuta o
 * aviso de dados (dataSync) dessas tabelas e relê quando está na tela.
 * Puro (testado em __tests__/rodada20.test.mjs).
 */
export const TABELAS_QUE_MUDAM_A_HOME = Object.freeze([
  'produtos', 'produto_ingredientes', 'produto_preparos', 'produto_embalagens',
  'materias_primas', 'preparos', 'embalagens',
]);

/** Releia a Home por causa deste aviso? Só com ela na tela. */
export function homeRecarregaAoMudar(tabela, { focada = false } = {}) {
  return !!focada && TABELAS_QUE_MUDAM_A_HOME.includes(String(tabela || ''));
}

/**
 * Tour 20 (rodada 21): voltou a conexão com a Home na tela — o cartão "Seu
 * próximo passo" (Jornada) só voltava na próxima visita. Relê a Jornada
 * quando a Home sai de "sem conexão" para carregada, estando na tela.
 */
export function releJornadaAoReconectar({ semConexaoAntes = false, semConexaoAgora = false, focada = false } = {}) {
  return !!semConexaoAntes && !semConexaoAgora && !!focada;
}
