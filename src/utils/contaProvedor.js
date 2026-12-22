/**
 * Como a pessoa entra na conta (e-mail+senha ou só Google).
 *
 * Conta criada com o Google não tem senha: pedir a "senha atual" para alterar
 * a senha ou excluir a conta deixava essas ações impossíveis (exigência da
 * Google Play: excluir a conta tem que funcionar dentro do app).
 *
 * Fontes, em ordem: `user.identities` (o que o Supabase realmente vinculou),
 * depois `app_metadata.providers` / `app_metadata.provider`. Sem nenhuma
 * informação, assume que TEM senha (mantém o comportamento antigo).
 */

function listaProvedores(user) {
  if (!user || typeof user !== 'object') return [];
  const ids = Array.isArray(user.identities) ? user.identities : [];
  const deIdentidades = ids.map((i) => String(i?.provider || '').toLowerCase()).filter(Boolean);
  if (deIdentidades.length) return deIdentidades;
  const meta = user.app_metadata || {};
  if (Array.isArray(meta.providers) && meta.providers.length) {
    return meta.providers.map((p) => String(p || '').toLowerCase()).filter(Boolean);
  }
  if (meta.provider) return [String(meta.provider).toLowerCase()];
  return [];
}

/** true se a conta tem login por e-mail+senha (ou não dá para saber). */
export function contaTemSenha(user) {
  const provs = listaProvedores(user);
  if (!provs.length) return true;
  return provs.includes('email');
}

/** true se a conta entra pelo Google e não tem e-mail+senha vinculado. */
export function contaSoGoogle(user) {
  const provs = listaProvedores(user);
  return provs.length > 0 && !provs.includes('email') && provs.includes('google');
}

/** Janela de "entrou agora há pouco" para ações destrutivas sem senha. */
export const SESSAO_RECENTE_MS = 10 * 60 * 1000;

/**
 * true se o último login (`last_sign_in_at`) foi há no máximo `limiteMs`.
 * Data ausente/ inválida → false (pede para entrar de novo, lado seguro).
 */
export function sessaoRecente(user, agoraMs = Date.now(), limiteMs = SESSAO_RECENTE_MS) {
  const iso = user?.last_sign_in_at;
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return false;
  const idade = agoraMs - t;
  // Tolera relógio do aparelho um pouco adiantado/atrasado (até 2 min no futuro).
  return idade <= limiteMs && idade >= -2 * 60 * 1000;
}

/**
 * Tour v5 (print 296): quem entrou pelo link mágico também tem a identidade
 * "email" (igual a quem tem senha), e "Alterar senha" pedia uma "Senha atual"
 * que a pessoa nunca criou. O jeito do login DESTA sessão vem no token
 * (`amr`, do Supabase): password, otp/magiclink (link do e-mail), oauth
 * (Google), recovery (link de nova senha)...
 */
function base64UrlParaTexto(b64url) {
  const b64 = String(b64url).replace(/-/g, '+').replace(/_/g, '/');
  const completo = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  if (typeof globalThis.atob === 'function') {
    const bin = globalThis.atob(completo);
    try {
      // UTF-8 (nomes com acento no token não quebram a leitura).
      return decodeURIComponent(Array.from(bin, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
    } catch (_) {
      return bin;
    }
  }
  if (typeof Buffer !== 'undefined') return Buffer.from(completo, 'base64').toString('utf8');
  throw new Error('sem decodificador base64');
}

/** Método do login mais recente da sessão (amr do access_token), ou null. */
export function metodoLoginDaSessao(accessToken) {
  if (!accessToken || typeof accessToken !== 'string') return null;
  const partes = accessToken.split('.');
  if (partes.length < 2) return null;
  try {
    const payload = JSON.parse(base64UrlParaTexto(partes[1]));
    const amr = Array.isArray(payload?.amr) ? payload.amr : [];
    let melhor = null;
    for (const a of amr) {
      const metodo = typeof a === 'string' ? a : a?.method;
      if (!metodo) continue;
      const ts = Number(a?.timestamp) || 0;
      if (!melhor || ts >= melhor.ts) melhor = { metodo: String(metodo).toLowerCase(), ts };
    }
    return melhor ? melhor.metodo : null;
  } catch (_) {
    return null;
  }
}

/**
 * "Alterar senha" pede a senha atual? Só quando esta sessão entrou COM senha.
 * Link do e-mail, Google ou link de nova senha já provam que a pessoa é dona
 * do e-mail: ela cria a senha direto (supabase.auth.updateUser). Sem o token,
 * vale a regra antiga (identidade e-mail = tem senha).
 */
export function pedeSenhaAtual(user, accessToken) {
  const metodo = metodoLoginDaSessao(accessToken);
  if (metodo) return metodo === 'password';
  return contaTemSenha(user);
}
