/**
 * Tour 12 (H10j): servidor fora do ar = usuário deslogado.
 *
 * O auth-js só mantém a sessão quando a falha do refresh é "AuthRetryableFetchError"
 * (fetch lançou, ou HTTP 502/503/504). Qualquer outra resposta — 500, 520/521/522
 * do proxy, 429, uma página HTML de "fora do ar" (vira AuthUnknownError ao ler o
 * JSON) — é tratada como token inválido: ele APAGA a sessão do aparelho e emite
 * SIGNED_OUT. Na volta, o app abre no login.
 *
 * Regra: só sai da conta com erro DEFINITIVO de token (4xx do servidor de auth
 * com JSON: refresh_token_not_found, refresh_token_already_used, session_not_found,
 * user_not_found…). Falha de rede/infra mantém a sessão local e tenta de novo.
 *
 * Módulo puro (sem Supabase) para teste.
 */

const STATUS_DE_REDE = new Set([0, 408, 425, 429]);

/** Falha de rede/infra (não diz nada sobre o token): manter a sessão. */
export function ehFalhaDeRede(error) {
  if (!error) return false;
  const name = String(error.name || '');
  if (name === 'AuthRetryableFetchError' || name === 'AbortError' || name === 'AuthUnknownError') return true;
  const status = Number(error.status);
  if (Number.isFinite(status) && (STATUS_DE_REDE.has(status) || status >= 500)) return true;
  const msg = String(error.message || '').toLowerCase();
  return /network request failed|failed to fetch|networkerror|network error|timeout|timed out|aborted|load failed|prazo/.test(msg);
}

/**
 * Erro definitivo do token (o servidor respondeu e recusou): sair da conta.
 * Sem erro, ou falha de rede → false.
 */
export function ehErroDefinitivoDeToken(error) {
  if (!error || ehFalhaDeRede(error)) return false;
  const status = Number(error.status);
  if (Number.isFinite(status) && status >= 400 && status < 500) return true;
  const code = String(error.code || '');
  if (/refresh_token_not_found|refresh_token_already_used|session_not_found|session_expired|user_not_found|user_banned|bad_jwt|invalid_grant/.test(code)) return true;
  // AuthSessionMissingError e afins: não há token para renovar.
  return /session.?missing|refresh token not found|invalid refresh token|already used/i.test(String(error.message || '') + ' ' + String(error.name || ''));
}

/**
 * Wrapper de fetch: respostas do servidor de auth que NÃO são uma recusa do
 * token viram "falha de rede" (o auth-js então mantém a sessão).
 * url: string; status: número; contentType: header Content-Type.
 */
export function respostaAuthEhFalhaDeRede({ url, status, contentType } = {}) {
  if (!/\/auth\/v1\//.test(String(url || ''))) return false;
  const s = Number(status);
  if (!Number.isFinite(s) || s < 400) return false;
  if (s >= 500 || STATUS_DE_REDE.has(s)) return true;
  // 4xx sem JSON = página de proxy/manutenção, não o GoTrue respondendo.
  return !/json/i.test(String(contentType || ''));
}

/** Prazo (ms) de cada ida ao servidor por tipo de URL; null = sem prazo. */
export const PRAZO_REST_MS = 15000;
export const PRAZO_AUTH_MS = 15000;
export function prazoDaRequisicao(url) {
  const u = String(url || '');
  if (/\/rest\/v1\//.test(u)) return PRAZO_REST_MS;
  if (/\/auth\/v1\//.test(u)) return PRAZO_AUTH_MS;
  // Storage (upload de foto/nota) e Edge Functions (IA) podem demorar mais.
  return null;
}

/**
 * SIGNED_OUT que a pessoa não pediu. Depois de tentar renovar com o último
 * refresh token conhecido:
 *  - renovou → 'manter-nova'
 *  - falha de rede → 'manter-offline' (fica logado com a sessão local e tenta de novo)
 *  - erro definitivo, ou não há sessão anterior → 'sair'
 */
export function decidirSaidaEspuria({ temSessaoAnterior, sessaoNova, erro } = {}) {
  if (sessaoNova) return 'manter-nova';
  if (!temSessaoAnterior) return 'sair';
  if (erro && ehFalhaDeRede(erro)) return 'manter-offline';
  return 'sair';
}

/** Lê a sessão salva pelo auth-js (JSON) — usada só com falha de rede na abertura. */
export function sessaoDoArmazenamento(texto) {
  if (!texto) return null;
  try {
    const s = typeof texto === 'string' ? JSON.parse(texto) : texto;
    const sessao = s && s.currentSession ? s.currentSession : s;
    if (sessao && sessao.access_token && sessao.refresh_token && sessao.user && sessao.user.id) return sessao;
  } catch (_) { /* corrompida */ }
  return null;
}

/**
 * Tour desktop final (112–113): o auth-js emite eventos (SIGNED_OUT de um
 * refresh que falhou, TOKEN_REFRESHED…) DENTRO da trava da sessão e espera os
 * callbacks do onAuthStateChange. Um callback que chama o auth
 * (refreshSession, getSession) entra na fila atrás dessa mesma operação:
 * deadlock — toda leitura seguinte fica presa (skeleton eterno) e, ao
 * recarregar, a sessão já foi apagada.
 *
 * Embrulha o tratamento: o callback devolve na hora (nada para o auth-js
 * esperar) e o trabalho roda depois que a trava solta, um evento por vez, na
 * ordem de chegada. Erro num evento não para os seguintes.
 * @param {(event: string, session: object|null) => any} tratar
 */
export function foraDaTravaDoAuth(tratar) {
  let fila = Promise.resolve();
  return (event, session) => {
    fila = fila
      .then(() => new Promise((r) => setTimeout(r, 0)))
      .then(() => tratar(event, session))
      .catch((e) => {
        if (typeof console !== 'undefined' && console.error) console.error('[auth] evento', event, e);
      });
  };
}
