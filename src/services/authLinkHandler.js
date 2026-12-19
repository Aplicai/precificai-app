/**
 * authLinkHandler — consome, uma única vez por carregamento do site, o link de
 * autenticação que está na URL (ver src/utils/authLink.js para os formatos).
 *
 * Roda logo depois de criar o client do Supabase (src/config/supabase.js).
 * O AuthContext e a tela de redefinir senha esperam `authLinkReady()` antes de
 * ler a sessão, para não mostrar "link inválido" ou o login enquanto o
 * verifyOtp ainda está em andamento.
 *
 * Client e window chegam por parâmetro: dá para testar em Node sem Expo.
 */
import { stripAuthParams, authLinkErrorMessage } from '../utils/authLink';

let _promise = null;
let _result = null;
let _noticeTaken = false;

function cleanUrl(win, href) {
  try {
    const clean = stripAuthParams(href);
    if (clean && win?.history?.replaceState) {
      win.history.replaceState(win.history.state ?? null, '', clean);
    }
  } catch {}
}

function currentHref(win) {
  try { return String(win.location.href); } catch { return ''; }
}

async function run(client, win, link) {
  const result = { kind: link.kind, type: link.type, isRecovery: link.isRecovery, ok: true, message: null, tone: null };
  // O auth-js também olha a URL no `_initialize()` (troca o `?code=` quando o
  // verificador está neste navegador; recusa `#access_token` por causa do
  // PKCE). Esperar ele terminar evita duas operações de sessão ao mesmo tempo.
  try { await client.auth.initialize(); } catch {}

  const fail = (err) => {
    result.ok = false;
    result.tone = 'error';
    result.message = authLinkErrorMessage(link, err);
  };

  try {
    switch (link.kind) {
      case 'otp': {
        const { data, error } = await client.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type });
        if (error) { fail(error); break; }
        if (link.type === 'email_change') {
          result.tone = 'info';
          result.message = data?.session
            ? 'E-mail alterado com sucesso.'
            : 'Confirmação recebida. Falta confirmar pelo link enviado ao outro e-mail.';
        } else if (!data?.session) {
          fail(null);
        }
        break;
      }
      case 'legacy-recovery': {
        // TODO(2027-01-15): remover junto com o formato legado (ver utils/authLink.js).
        const { error } = await client.auth.setSession({
          access_token: link.accessToken,
          refresh_token: link.refreshToken,
        });
        if (error) fail(error);
        break;
      }
      case 'code': {
        // Sucesso: o auth-js já trocou o código e o tirou da URL. Se ele
        // continua lá, a troca não aconteceu (outro navegador, verificador
        // ausente ou código vencido).
        const still = new URLSearchParams(currentHref(win).split('#')[0].split('?')[1] || '').get('code');
        if (still) fail(null);
        break;
      }
      case 'error':
        fail(null);
        break;
      case 'rejected-fragment':
        // Tokens na URL nunca viram sessão. Link antigo de confirmação de
        // cadastro (antes da troca dos templates): o e-mail já foi confirmado
        // pelo servidor antes do redirecionamento — basta entrar.
        if (link.type === 'signup' || link.type === 'email') {
          result.ok = false;
          result.tone = 'info';
          result.message = 'E-mail confirmado. Entre com seu e-mail e senha.';
        } else {
          fail(null);
        }
        break;
      default:
        break;
    }
  } catch (e) {
    fail(e);
  }

  cleanUrl(win, currentHref(win));
  return result;
}

/**
 * Começa a processar o link (no máximo uma vez). `link` é o resultado de
 * parseAuthLink lido ANTES de criar o client.
 */
export function startAuthLinkProcessing(client, win, link) {
  if (_promise) return _promise;
  if (!client || !win || !link || (link.kind === 'none' && !link.isRecovery)) {
    _promise = Promise.resolve(null);
    return _promise;
  }
  _promise = acompanhar(run(client, win, link)
    .catch(() => null)
    .then((r) => { _result = r; return r; }));
  return _promise;
}

// Tour 20 (rodada 21): app instalado aberto por um link de entrada (APK de
// teste, `precificai://auth?token_hash=…`). Enquanto o link não vira sessão,
// o AuthContext não mostra a sessão guardada (a Home da conta ANTERIOR, com o
// nome do negócio dela, aparecia por 0,3–2,5 s). Ver utils/linkInicial.js.
let _nativePromise = null;
let _pendentes = 0;

function acompanhar(p) {
  _pendentes += 1;
  let feito = false;
  const fim = () => { if (!feito) { feito = true; _pendentes = Math.max(0, _pendentes - 1); } };
  p.then(fim, fim);
  return p;
}

/**
 * Registra o tratamento do link com que o app instalado abriu (promise que
 * resolve quando a sessão do link foi gravada ou falhou).
 */
export function registrarLinkInicialNativo(promise) {
  if (_nativePromise || !promise) return _nativePromise;
  _nativePromise = acompanhar(Promise.resolve(promise).catch(() => null));
  return _nativePromise;
}

/** true enquanto um link de entrada ainda está sendo tratado. */
export function authLinkPendente() {
  return _pendentes > 0;
}

/** Resolve quando o link da URL (se havia) já foi tratado. */
export function authLinkReady() {
  if (_nativePromise && _promise) return Promise.all([_promise, _nativePromise]).then(([r]) => r);
  return _promise || _nativePromise || Promise.resolve(null);
}

/** Resultado do link tratado neste carregamento (ou null). */
export function getAuthLinkResult() {
  return _result;
}

/**
 * Aviso a mostrar ao usuário (uma vez só). Links de redefinir senha ficam com
 * a própria tela, que mostra o erro no lugar do formulário.
 */
export function takeAuthLinkNotice() {
  if (_noticeTaken || !_result || !_result.message || _result.isRecovery) return null;
  _noticeTaken = true;
  return { message: _result.message, tone: _result.tone };
}

/** Só para testes. */
export function __resetAuthLinkHandler() {
  _promise = null;
  _result = null;
  _noticeTaken = false;
  _nativePromise = null;
  _pendentes = 0;
}
