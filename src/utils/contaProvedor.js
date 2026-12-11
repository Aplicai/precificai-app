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
