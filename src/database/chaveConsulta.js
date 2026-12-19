/**
 * Chave do cache de leituras e das leituras em voo do supabaseDb.
 *
 * Tour 19 (rodada 20): a chave era só SQL + parâmetros. Abrindo o app a frio
 * pelo link mágico de uma conta NOVA, a conta anterior (que já tinha "Seu
 * negócio") abria primeiro e começava a ler; a conta nova pedia a mesma SQL
 * (`SELECT nome_negocio FROM perfil LIMIT 1`) enquanto a leitura da anterior
 * ainda estava em voo e recebia a resposta dela — com nome — e pulava "Seu
 * negócio". Com o id da conta na chave, a leitura de uma conta nunca responde
 * para outra. Puro (testado em __tests__/rodada20.test.mjs).
 */
export function chaveDaConsulta(userId, sql, params = []) {
  return `${userId ? String(userId) : '-'}|${sql}|${JSON.stringify(params ?? [])}`;
}
