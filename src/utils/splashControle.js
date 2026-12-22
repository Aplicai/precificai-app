/**
 * Abertura do app (22/12/2026): a tela de abertura nativa (fundo branco com o
 * "p" da marca, app.json → expo-splash-screen) fica na tela até a 1ª tela de
 * verdade desenhar (Home com o cache, Login, Entrada...). Antes ela sumia
 * sozinha e vinham 3 telas de carregamento diferentes (bege "Carregando...",
 * verde com spinner, bege com spinner).
 *
 * Puro (sem React Native): testado em __tests__/splashControle.test.mjs.
 * A ligação com o expo-splash-screen fica em src/utils/splashApp.js.
 */

/** Prazo máximo segurando a abertura: nunca fica presa, mesmo se ninguém liberar. */
export const PRAZO_SPLASH_MS = 6000;

/**
 * @param {object} o
 * @param {() => any} o.esconder        esconde a abertura nativa (pode devolver promessa)
 * @param {Function} [o.agendar]        setTimeout
 * @param {Function} [o.cancelar]       clearTimeout
 * @param {number} [o.prazoMs]
 * → { segurar, liberar, liberado }
 */
export function criarControleSplash({
  esconder,
  agendar = setTimeout,
  cancelar = clearTimeout,
  prazoMs = PRAZO_SPLASH_MS,
} = {}) {
  let feito = false;
  let timer = null;

  /** Esconde a abertura (só a 1ª chamada vale). → true se escondeu agora. */
  function liberar() {
    if (feito) return false;
    feito = true;
    if (timer != null) { try { cancelar(timer); } catch (_) { /* nada */ } timer = null; }
    try {
      const r = esconder && esconder();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch (_) { /* abertura já escondida: segue */ }
    return true;
  }

  /** Começa a contar o prazo de segurança (idempotente). */
  function segurar() {
    if (feito || timer != null) return;
    timer = agendar(() => { timer = null; liberar(); }, prazoMs);
  }

  return { segurar, liberar, liberado: () => feito };
}
