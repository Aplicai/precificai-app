/**
 * authLink — leitura pura dos links de autenticação que chegam ao site
 * (e-mail de redefinir senha, confirmação de cadastro, troca de e-mail,
 * volta do login com Google).
 *
 * Desde dez/2026 o client do Supabase usa o fluxo PKCE em todas as
 * plataformas. No fluxo implícito o auth-js aceitava QUALQUER
 * `#access_token=…&refresh_token=…` na URL e trocava a sessão aberta por ela:
 * bastava alguém mandar um link com os tokens da própria conta para a vítima
 * passar a trabalhar (e cadastrar dados) na conta do atacante.
 *
 * Formatos aceitos:
 *  - `?token_hash=…&type=recovery|signup|email|email_change|magiclink|invite`
 *    (templates de e-mail novos) → verifyOtp. Funciona em qualquer aparelho,
 *    não depende de verificador PKCE guardado no navegador.
 *  - `?code=…` → troca PKCE feita pelo próprio auth-js (só no navegador que
 *    iniciou o fluxo: login com Google, ou e-mail pedido no mesmo navegador).
 *  - `#access_token=…&refresh_token=…&type=recovery` SOMENTE em
 *    /reset-password: links de redefinir senha enviados antes da troca dos
 *    templates.
 *    TODO(2027-01-15): remover o formato legado. Ele reabre a troca de sessão
 *    por link nesta única rota; os links antigos vencem em 1 hora, então em
 *    janeiro já não existe nenhum válido.
 *  - `error`/`error_code`/`error_description` → link vencido ou já usado.
 */

export const RESET_PASSWORD_PATH = '/reset-password';

export const OTP_TYPES = ['recovery', 'signup', 'email', 'email_change', 'magiclink', 'invite'];

// Parâmetros que só servem para autenticar e devem sair da barra de endereço.
const AUTH_QUERY_PARAMS = ['token_hash', 'type', 'code', 'error', 'error_code', 'error_description'];
const AUTH_FRAGMENT_HINTS = ['access_token', 'refresh_token', 'error', 'error_code', 'error_description', 'type', 'token_hash'];

function splitHref(href) {
  const hashAt = href.indexOf('#');
  const beforeHash = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const fragment = hashAt >= 0 ? href.slice(hashAt + 1) : '';
  const queryAt = beforeHash.indexOf('?');
  const base = queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash;
  const query = queryAt >= 0 ? beforeHash.slice(queryAt + 1) : '';
  return { base, query, fragment };
}

function pathOf(base) {
  // https://host/caminho → /caminho ; sem esquema → o próprio texto
  const m = base.match(/^[a-z][a-z0-9+.-]*:\/\/[^/]*(\/.*)?$/i);
  const path = m ? (m[1] || '/') : (base || '/');
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

function params(text) {
  try { return new URLSearchParams(text || ''); } catch { return new URLSearchParams(); }
}

const EMPTY = Object.freeze({
  kind: 'none',
  type: null,
  tokenHash: null,
  code: null,
  accessToken: null,
  refreshToken: null,
  errorCode: null,
  errorDescription: null,
  path: '/',
  isRecovery: false,
});

/**
 * @param {string} href URL completa (window.location.href)
 * @returns {{
 *   kind: 'none'|'otp'|'code'|'legacy-recovery'|'rejected-fragment'|'error',
 *   type: string|null, tokenHash: string|null, code: string|null,
 *   accessToken: string|null, refreshToken: string|null,
 *   errorCode: string|null, errorDescription: string|null,
 *   path: string, isRecovery: boolean,
 * }}
 */
export function parseAuthLink(href) {
  if (typeof href !== 'string' || !href) return { ...EMPTY };
  const { base, query, fragment } = splitHref(href);
  const path = pathOf(base);
  const q = params(query);
  const f = params(fragment);
  const get = (k) => q.get(k) || f.get(k) || null;
  const onResetPath = path === RESET_PASSWORD_PATH;
  const out = { ...EMPTY, path };

  const errorCode = get('error_code');
  const errorDescription = get('error_description');
  const error = get('error');
  if (error || errorCode || errorDescription) {
    const type = get('type');
    const blob = `${query}&${fragment}`;
    return {
      ...out,
      kind: 'error',
      type,
      errorCode: errorCode || error || null,
      errorDescription,
      // Link gasto/vencido de redefinir senha: o usuário precisa ver "link
      // inválido, peça outro" em vez de cair no login sem explicação.
      isRecovery: onResetPath || type === 'recovery' || /recovery/i.test(blob),
    };
  }

  const tokenHash = q.get('token_hash');
  const qType = q.get('type');
  if (tokenHash && qType && OTP_TYPES.includes(qType)) {
    return { ...out, kind: 'otp', type: qType, tokenHash, isRecovery: qType === 'recovery' };
  }

  const accessToken = f.get('access_token');
  if (accessToken) {
    const refreshToken = f.get('refresh_token');
    const type = f.get('type');
    if (type === 'recovery' && onResetPath && refreshToken) {
      return { ...out, kind: 'legacy-recovery', type, accessToken, refreshToken, isRecovery: true };
    }
    // Tokens na URL fora do único caso legado: nunca viram sessão. Um link de
    // recuperação antigo que caiu fora de /reset-password ainda leva à tela
    // de "link inválido, peça outro".
    return { ...out, kind: 'rejected-fragment', type, isRecovery: type === 'recovery' };
  }

  const code = q.get('code');
  if (code) {
    return { ...out, kind: 'code', code, isRecovery: onResetPath };
  }

  // `?type=recovery` sem token (link mutilado por cliente de e-mail).
  if (qType === 'recovery' || f.get('type') === 'recovery') {
    return { ...out, type: 'recovery', isRecovery: true };
  }
  return out;
}

/** true se a URL é a volta de um link de redefinir senha. */
export function isRecoveryLink(href) {
  return parseAuthLink(href).isRecovery;
}

/**
 * A mesma URL sem os parâmetros de autenticação (token, código, erro). O
 * caminho fica — o React Navigation ainda precisa dele para abrir a tela
 * certa. Devolve null se não há nada para limpar.
 */
export function stripAuthParams(href) {
  if (typeof href !== 'string' || !href) return null;
  const { base, query, fragment } = splitHref(href);
  const q = params(query);
  let changed = false;
  for (const k of AUTH_QUERY_PARAMS) {
    if (q.has(k)) { q.delete(k); changed = true; }
  }
  const f = params(fragment);
  const fragmentIsAuth = AUTH_FRAGMENT_HINTS.some((k) => f.has(k));
  if (fragmentIsAuth) changed = true;
  if (!changed) return null;
  const qs = q.toString();
  const keepFragment = fragment && !fragmentIsAuth ? `#${fragment}` : '';
  return `${base}${qs ? `?${qs}` : ''}${keepFragment}`;
}

/** Mensagem em PT-BR para um link que não pôde ser usado. */
export function authLinkErrorMessage(link, err) {
  const code = String(err?.code || link?.errorCode || '');
  const desc = String(err?.message || link?.errorDescription || '');
  const expired = /otp_expired|expired|invalid|already|used|not found|flow_state/i.test(`${code} ${desc}`);
  if (link?.isRecovery) {
    return expired
      ? 'Este link de redefinir senha venceu ou já foi usado. Peça um novo.'
      : 'Não foi possível abrir este link de redefinir senha. Peça um novo.';
  }
  if (link?.type === 'signup' || link?.type === 'email') {
    return expired
      ? 'Este link de confirmação venceu ou já foi usado. Tente entrar; se o e-mail ainda não estiver confirmado, peça outro link.'
      : 'Não foi possível confirmar o e-mail por este link. Tente entrar ou peça outro link.';
  }
  if (link?.type === 'email_change') {
    return 'Este link de troca de e-mail venceu ou já foi usado. Peça a troca de novo em Conta e segurança.';
  }
  if (link?.kind === 'code') {
    return 'Não foi possível concluir o login por este link neste navegador. Entre de novo.';
  }
  return expired
    ? 'Este link de acesso venceu ou já foi usado. Entre com seu e-mail e senha.'
    : 'Não foi possível entrar por este link. Entre com seu e-mail e senha.';
}
