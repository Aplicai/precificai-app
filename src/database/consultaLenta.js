/**
 * Alerta de lentidão (24/12/2026): consulta ao Supabase que demora mais de 1 s
 * vira um evento no Sentry ("Consulta lenta (>1s)"), com a tabela e a faixa de
 * tempo como tags — sem SQL e sem parâmetros (não vaza dado de cliente).
 *
 * Independe da amostragem de 10% do tracing: toda consulta é medida, mas cada
 * tabela avisa no máximo uma vez a cada 10 min por aparelho (não estoura a cota).
 * Puro (sem Sentry/Supabase): testado em __tests__/consultaLenta.test.mjs.
 */

export const LIMITE_LENTO_MS = 1000;
export const INTERVALO_AVISO_MS = 10 * 60 * 1000;

/** → função (tabela, ms) => boolean: true quando este tempo deve virar aviso. */
export function criarAvisoLentidao({
  limiteMs = LIMITE_LENTO_MS,
  intervaloMs = INTERVALO_AVISO_MS,
  agora = () => Date.now(),
} = {}) {
  const ultimoAviso = new Map();
  return function deveAvisar(tabela, ms) {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < limiteMs) return false;
    const chave = String(tabela || 'desconhecida').toLowerCase();
    const t = agora();
    const ultimo = ultimoAviso.get(chave);
    if (ultimo !== undefined && t - ultimo <= intervaloMs) return false;
    ultimoAviso.set(chave, t);
    return true;
  };
}

/** Faixa legível para a tag (agrupar no Sentry sem número exato). */
export function faixaDeTempo(ms) {
  if (ms >= 5000) return '>5s';
  if (ms >= 2000) return '2-5s';
  return '1-2s';
}
