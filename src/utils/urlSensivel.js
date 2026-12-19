/**
 * Tira de URLs (e de textos com URLs) o que dá acesso à conta, antes de ir
 * para o Sentry (src/utils/errorReporter.js).
 *
 * - Audit M4: o link de recovery chega como `#access_token=…`; o fragmento sai inteiro.
 * - Auditoria 18/12/2026: desde o PKCE os links de e-mail chegam com
 *   `?token_hash=…&type=…` (e o OAuth com `?code=…`). Um erro capturado antes
 *   do authLinkHandler limpar a URL levaria o token de uso único.
 *
 * Puro (sem react-native), testado em __tests__/urlSensivel.test.mjs.
 */

export const PARAMS_SENSIVEIS = ['access_token', 'refresh_token', 'token_hash', 'token', 'code', 'type', 'provider_token', 'provider_refresh_token'];

const RE_PARAM = new RegExp(`([?&#])(${PARAMS_SENSIVEIS.join('|')})=[^&#\\s"']*`, 'gi');

/** URL: sem fragmento e com os parâmetros sensíveis trocados por [REDACTED]. */
export function stripSensitiveUrl(u) {
  if (typeof u !== 'string') return u;
  return u
    .replace(/#.*$/, '')
    .replace(RE_PARAM, '$1$2=[REDACTED]');
}

/** Texto livre (mensagem de breadcrumb/erro): troca só os parâmetros sensíveis, inclusive no fragmento. */
export function stripSensitiveText(t) {
  if (typeof t !== 'string') return t;
  return t.replace(RE_PARAM, '$1$2=[REDACTED]');
}
