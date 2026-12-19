/**
 * Tour 12 (H10a–H10g, H10j): fetch do cliente Supabase com prazo e com a
 * leitura certa das falhas do servidor de auth.
 *
 * - Prazo: com o servidor fora, uma ida ao PostgREST podia ficar pendurada
 *   para sempre ("Carregando preços…" sem fim, Home no esqueleto). Passado o
 *   prazo, a requisição é abortada e a tela cai no próprio estado de erro.
 * - Auth: resposta de infra (5xx, 429, HTML de proxy) vira erro de rede, para
 *   o auth-js não apagar a sessão (ver authRede.js).
 *
 * Puro (recebe o fetch base) para teste.
 */
import { prazoDaRequisicao, respostaAuthEhFalhaDeRede } from './authRede';

function urlDe(input) {
  if (typeof input === 'string') return input;
  if (input && typeof input.url === 'string') return input.url;
  return String(input || '');
}

function headerDe(headers, nome) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(nome);
  const k = Object.keys(headers).find((h) => h.toLowerCase() === nome.toLowerCase());
  return k ? headers[k] : null;
}

/**
 * Leitura de dados (PostgREST) indo com a chave anônima enquanto o app acha
 * que há alguém logado: o refresh do token falhou e o supabase-js caiu na
 * chave pública. O RLS devolveria `[]` (lista vazia de verdade, sem erro) e a
 * tela mostraria "conta vazia". Melhor falhar como rede.
 */
export function leituraSemSessao({ url, authorization, anonKey, usuarioLogado }) {
  if (!usuarioLogado || !anonKey) return false;
  if (!/\/rest\/v1\//.test(String(url || ''))) return false;
  return String(authorization || '').trim() === `Bearer ${anonKey}`;
}

export function criarFetchComPrazo(fetchBase, { prazo = prazoDaRequisicao, anonKey = null, usuarioLogado = () => false } = {}) {
  return async function fetchComPrazo(input, init = {}) {
    const url = urlDe(input);
    if (leituraSemSessao({ url, authorization: headerDe(init && init.headers, 'Authorization'), anonKey, usuarioLogado: usuarioLogado() })) {
      throw new TypeError('Network request failed (sessão sem token válido)');
    }
    const ms = prazo(url);
    let timer = null;
    let opcoes = init || {};
    let estourou = false;
    if (ms && typeof AbortController !== 'undefined') {
      const ctrl = new AbortController();
      const externo = opcoes.signal;
      if (externo) {
        if (externo.aborted) ctrl.abort();
        else if (typeof externo.addEventListener === 'function') externo.addEventListener('abort', () => ctrl.abort(), { once: true });
      }
      timer = setTimeout(() => { estourou = true; ctrl.abort(); }, ms);
      opcoes = { ...opcoes, signal: ctrl.signal };
    }
    try {
      const resp = await fetchBase(input, opcoes);
      const contentType = resp && resp.headers && typeof resp.headers.get === 'function' ? resp.headers.get('content-type') : '';
      if (resp && respostaAuthEhFalhaDeRede({ url, status: resp.status, contentType })) {
        throw new TypeError(`Network request failed (auth ${resp.status})`);
      }
      return resp;
    } catch (e) {
      if (estourou) {
        const err = new TypeError('Network request failed (prazo esgotado)');
        err.name = 'TypeError';
        throw err;
      }
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}
