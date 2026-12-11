/**
 * Testes: src/utils/authLink.js — leitura dos links de autenticação (PKCE +
 * token_hash) e src/services/authLinkHandler.js — consumo do link com um
 * client falso.
 *
 * Origem (dez/2026): no fluxo implícito o auth-js aceitava qualquer
 * `#access_token&refresh_token` na URL e trocava a sessão aberta (login CSRF).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  parseAuthLink,
  stripAuthParams,
  authLinkErrorMessage,
  OTP_TYPES,
} from '../src/utils/authLink.js';
import {
  startAuthLinkProcessing,
  authLinkReady,
  getAuthLinkResult,
  takeAuthLinkNotice,
  __resetAuthLinkHandler,
} from '../src/services/authLinkHandler.js';

const BASE = 'https://app.precificaiapp.com';

// --- parseAuthLink -----------------------------------------------------------

test('token_hash de recuperação → otp', () => {
  const l = parseAuthLink(`${BASE}/reset-password?token_hash=pkce_123&type=recovery`);
  assert.equal(l.kind, 'otp');
  assert.equal(l.type, 'recovery');
  assert.equal(l.tokenHash, 'pkce_123');
  assert.equal(l.path, '/reset-password');
  assert.equal(l.isRecovery, true);
});

test('token_hash de cadastro na raiz → otp signup', () => {
  const l = parseAuthLink(`${BASE}/?token_hash=abc&type=signup`);
  assert.equal(l.kind, 'otp');
  assert.equal(l.type, 'signup');
  assert.equal(l.isRecovery, false);
});

test('todos os tipos de OTP de e-mail são aceitos; tipo desconhecido não', () => {
  for (const t of OTP_TYPES) {
    assert.equal(parseAuthLink(`${BASE}/?token_hash=x&type=${t}`).kind, 'otp', t);
  }
  assert.equal(parseAuthLink(`${BASE}/?token_hash=x&type=sms`).kind, 'none');
  assert.equal(parseAuthLink(`${BASE}/?token_hash=x`).kind, 'none');
});

test('token_hash no fragmento não é aceito (só query)', () => {
  assert.equal(parseAuthLink(`${BASE}/#token_hash=x&type=signup`).kind, 'none');
});

test('legado: #access_token&type=recovery SÓ em /reset-password', () => {
  const ok = parseAuthLink(`${BASE}/reset-password#access_token=AT&refresh_token=RT&expires_in=3600&token_type=bearer&type=recovery`);
  assert.equal(ok.kind, 'legacy-recovery');
  assert.equal(ok.accessToken, 'AT');
  assert.equal(ok.refreshToken, 'RT');
  assert.equal(ok.isRecovery, true);
  // barra final também
  assert.equal(parseAuthLink(`${BASE}/reset-password/#access_token=AT&refresh_token=RT&type=recovery`).kind, 'legacy-recovery');
});

test('tokens no fragmento fora do caso legado são recusados', () => {
  // Raiz com type=recovery: recusado, mas leva à tela "link inválido".
  const raiz = parseAuthLink(`${BASE}/#access_token=AT&refresh_token=RT&type=recovery`);
  assert.equal(raiz.kind, 'rejected-fragment');
  assert.equal(raiz.isRecovery, true);
  // Ataque clássico: tokens do atacante sem type, em qualquer página.
  const ataque = parseAuthLink(`${BASE}/produtos#access_token=AT&refresh_token=RT&expires_in=3600&token_type=bearer`);
  assert.equal(ataque.kind, 'rejected-fragment');
  assert.equal(ataque.isRecovery, false);
  // /reset-password com tipo diferente de recovery
  assert.equal(parseAuthLink(`${BASE}/reset-password#access_token=AT&refresh_token=RT&type=signup`).kind, 'rejected-fragment');
  // recovery sem refresh token
  assert.equal(parseAuthLink(`${BASE}/reset-password#access_token=AT&type=recovery`).kind, 'rejected-fragment');
  // outro caminho que só começa com /reset-password
  assert.equal(parseAuthLink(`${BASE}/reset-password-x#access_token=AT&refresh_token=RT&type=recovery`).kind, 'rejected-fragment');
  // tokens na query nunca viram sessão
  assert.notEqual(parseAuthLink(`${BASE}/reset-password?access_token=AT&refresh_token=RT&type=recovery`).kind, 'legacy-recovery');
});

test('?code= → code; recuperação só em /reset-password', () => {
  const raiz = parseAuthLink(`${BASE}/?code=abc`);
  assert.equal(raiz.kind, 'code');
  assert.equal(raiz.isRecovery, false);
  assert.equal(parseAuthLink(`${BASE}/reset-password?code=abc`).isRecovery, true);
});

test('erro no link (vencido/usado)', () => {
  const l = parseAuthLink(`${BASE}/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`);
  assert.equal(l.kind, 'error');
  assert.equal(l.errorCode, 'otp_expired');
  assert.equal(l.isRecovery, false);
  assert.equal(parseAuthLink(`${BASE}/reset-password?error=access_denied&error_code=otp_expired`).isRecovery, true);
});

test('URL comum e entrada inválida', () => {
  for (const u of [`${BASE}/`, `${BASE}/login`, `${BASE}/?assinatura=ok`, undefined, null, '', 42]) {
    const l = parseAuthLink(u);
    assert.equal(l.kind, 'none');
    assert.equal(l.isRecovery, false);
  }
});

// --- stripAuthParams ---------------------------------------------------------

test('stripAuthParams tira token/código/erro e mantém caminho e outros parâmetros', () => {
  assert.equal(stripAuthParams(`${BASE}/reset-password?token_hash=x&type=recovery`), `${BASE}/reset-password`);
  assert.equal(stripAuthParams(`${BASE}/?code=abc&utm_source=x`), `${BASE}/?utm_source=x`);
  assert.equal(stripAuthParams(`${BASE}/reset-password#access_token=AT&refresh_token=RT&type=recovery`), `${BASE}/reset-password`);
  assert.equal(stripAuthParams(`${BASE}/#error=access_denied&error_code=otp_expired`), `${BASE}/`);
  assert.equal(stripAuthParams(`${BASE}/?assinatura=ok`), null);
  assert.equal(stripAuthParams(`${BASE}/#secao`), null);
  assert.equal(stripAuthParams(''), null);
});

test('authLinkErrorMessage: textos por tipo de link', () => {
  const venc = { code: 'otp_expired', message: 'Email link is invalid or has expired' };
  assert.match(authLinkErrorMessage(parseAuthLink(`${BASE}/reset-password?token_hash=x&type=recovery`), venc), /redefinir senha venceu/);
  assert.match(authLinkErrorMessage(parseAuthLink(`${BASE}/?token_hash=x&type=signup`), venc), /confirmação venceu/);
  assert.match(authLinkErrorMessage(parseAuthLink(`${BASE}/?code=x`), null), /neste navegador/);
});

// --- authLinkHandler ---------------------------------------------------------

function fakeWin(href) {
  const win = {
    location: { href },
    history: {
      state: null,
      replaceState: (_s, _t, url) => { win.location.href = url; },
    },
  };
  return win;
}

function fakeClient(over = {}) {
  const calls = [];
  return {
    calls,
    auth: {
      initialize: async () => { calls.push(['initialize']); return { error: null }; },
      verifyOtp: async (p) => {
        calls.push(['verifyOtp', p]);
        return over.verifyOtp ? over.verifyOtp(p) : { data: { session: { access_token: 'S' } }, error: null };
      },
      setSession: async (p) => {
        calls.push(['setSession', p]);
        return over.setSession ? over.setSession(p) : { data: {}, error: null };
      },
    },
  };
}

async function processa(href, over) {
  __resetAuthLinkHandler();
  const win = fakeWin(href);
  const client = fakeClient(over);
  startAuthLinkProcessing(client, win, parseAuthLink(href));
  const r = await authLinkReady();
  return { r, win, client };
}

test('handler: token_hash de recuperação → verifyOtp depois do initialize, URL limpa', async () => {
  const { r, win, client } = await processa(`${BASE}/reset-password?token_hash=h1&type=recovery`);
  assert.deepEqual(client.calls.map((c) => c[0]), ['initialize', 'verifyOtp']);
  assert.deepEqual(client.calls[1][1], { token_hash: 'h1', type: 'recovery' });
  assert.equal(r.ok, true);
  assert.equal(win.location.href, `${BASE}/reset-password`);
  assert.equal(getAuthLinkResult(), r);
  assert.equal(takeAuthLinkNotice(), null);
});

test('handler: token_hash vencido → erro amigável, sem setSession', async () => {
  const { r, client } = await processa(`${BASE}/reset-password?token_hash=h1&type=recovery`, {
    verifyOtp: () => ({ data: { session: null, user: null }, error: { code: 'otp_expired', message: 'Token has expired or is invalid' } }),
  });
  assert.equal(r.ok, false);
  assert.match(r.message, /venceu ou já foi usado/);
  assert.equal(client.calls.some((c) => c[0] === 'setSession'), false);
  // Recuperação mostra o erro na própria tela, não em toast.
  assert.equal(takeAuthLinkNotice(), null);
});

test('handler: confirmação de cadastro → verifyOtp signup', async () => {
  const { r, client, win } = await processa(`${BASE}/?token_hash=h2&type=signup`);
  assert.deepEqual(client.calls[1][1], { token_hash: 'h2', type: 'signup' });
  assert.equal(r.ok, true);
  assert.equal(win.location.href, `${BASE}/`);
});

test('handler: troca de e-mail pela metade avisa que falta o outro link', async () => {
  const { r } = await processa(`${BASE}/?token_hash=h3&type=email_change`, {
    verifyOtp: () => ({ data: { session: null, user: { msg: 'Confirmation link accepted' } }, error: null }),
  });
  assert.equal(r.tone, 'info');
  assert.match(takeAuthLinkNotice().message, /outro e-mail/);
  assert.equal(takeAuthLinkNotice(), null); // uma vez só
});

test('handler: legado de recuperação em /reset-password usa setSession', async () => {
  const { r, client, win } = await processa(`${BASE}/reset-password#access_token=AT&refresh_token=RT&type=recovery`);
  assert.deepEqual(client.calls[1], ['setSession', { access_token: 'AT', refresh_token: 'RT' }]);
  assert.equal(r.ok, true);
  assert.equal(win.location.href, `${BASE}/reset-password`);
});

test('handler: tokens no fragmento fora do legado NUNCA viram sessão', async () => {
  const { r, client, win } = await processa(`${BASE}/#access_token=AT&refresh_token=RT&expires_in=3600&token_type=bearer`);
  assert.equal(client.calls.some((c) => c[0] === 'setSession' || c[0] === 'verifyOtp'), false);
  assert.equal(r.ok, false);
  assert.equal(win.location.href, `${BASE}/`);
  assert.ok(takeAuthLinkNotice().message);
});

test('handler: link antigo de confirmação de cadastro só avisa para entrar', async () => {
  const { r, client } = await processa(`${BASE}/#access_token=AT&refresh_token=RT&type=signup`);
  assert.equal(client.calls.some((c) => c[0] === 'setSession'), false);
  assert.equal(r.tone, 'info');
  assert.match(r.message, /E-mail confirmado/);
});

test('handler: ?code= que o auth-js não trocou (outro navegador) vira erro e sai da URL', async () => {
  const { r, win } = await processa(`${BASE}/?code=abc`);
  assert.equal(r.ok, false);
  assert.match(r.message, /neste navegador/);
  assert.equal(win.location.href, `${BASE}/`);
});

test('handler: ?code= trocado pelo auth-js (sumiu da URL) é sucesso', async () => {
  __resetAuthLinkHandler();
  const href = `${BASE}/?code=abc`;
  const win = fakeWin(href);
  const client = fakeClient();
  client.auth.initialize = async () => { win.location.href = `${BASE}/`; return { error: null }; };
  startAuthLinkProcessing(client, win, parseAuthLink(href));
  const r = await authLinkReady();
  assert.equal(r.ok, true);
  assert.equal(takeAuthLinkNotice(), null);
});

test('handler: URL sem link não chama nada', async () => {
  const { r, client } = await processa(`${BASE}/produtos`);
  assert.equal(r, null);
  assert.equal(client.calls.length, 0);
});

test('handler: exceção do client não derruba o carregamento', async () => {
  const { r } = await processa(`${BASE}/?token_hash=h&type=signup`, {
    verifyOtp: () => { throw new Error('rede'); },
  });
  assert.equal(r.ok, false);
  assert.ok(r.message);
});
