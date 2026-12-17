/**
 * Roda gravações independentes ao mesmo tempo (cada uma é uma ida ao
 * Supabase; uma atrás da outra, 30 gravações levavam 15 s no celular).
 *
 * - `limite` tarefas por vez (não abre 30 conexões de uma vez).
 * - Espera TODAS terminarem, mesmo quando uma falha: quem chama pode desfazer
 *   o que foi gravado sem uma gravação atrasada chegar depois do desfazer.
 * - Falhou alguma: lança o 1º erro (na ordem das tarefas), com
 *   `erro.resultados` = [{ ok, valor | erro }] de todas.
 *
 * @param {Array<() => Promise<any>>} tarefas
 * @param {number} [limite=6]
 * @returns {Promise<any[]>} valores na ordem das tarefas
 */
export async function emParalelo(tarefas, limite = 6) {
  const lista = Array.isArray(tarefas) ? tarefas : [];
  const resultados = new Array(lista.length);
  let proxima = 0;
  const trabalhador = async () => {
    while (proxima < lista.length) {
      const i = proxima;
      proxima += 1;
      try {
        resultados[i] = { ok: true, valor: await lista[i]() };
      } catch (erro) {
        resultados[i] = { ok: false, erro };
      }
    }
  };
  const n = Math.max(1, Math.min(Math.floor(Number(limite)) || 1, lista.length));
  await Promise.all(Array.from({ length: lista.length ? n : 0 }, trabalhador));
  const falha = resultados.find((r) => !r.ok);
  if (falha) {
    const erro = falha.erro instanceof Error ? falha.erro : new Error(String(falha.erro));
    try { erro.resultados = resultados; } catch (_) { /* erro congelado */ }
    throw erro;
  }
  return resultados.map((r) => r.valor);
}
