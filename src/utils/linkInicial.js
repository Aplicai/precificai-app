/**
 * Tour 20 (rodada 21): abrir o app instalado por um link de entrada mostrava,
 * por 0,3–2,5 s, a Home da conta ANTERIOR (sessão guardada no aparelho, com o
 * nome do negócio dela) antes de trocar para a conta do link. Agora o app
 * segura uma tela neutra até o link virar sessão (ou falhar, com prazo).
 * Puro (testado em __tests__/rodada21.test.mjs).
 */
import { parseAuthLink } from './authLink';

/** Prazo máximo segurando a tela neutra (link lento/servidor fora). */
export const PRAZO_LINK_INICIAL_MS = 8000;

/** O link com que o app abriu vai criar uma sessão (hoje: magic link por token_hash)? */
export function linkCriaSessaoNoApp(url) {
  if (!url) return false;
  let link;
  try { link = parseAuthLink(String(url)); } catch (_) { return false; }
  return link.kind === 'otp' && link.type === 'magiclink' && !!link.tokenHash;
}

/**
 * Evento de sessão chegou: mostra o app com ele agora? Enquanto o link de
 * entrada não terminou, NÃO — a sessão que chega pode ser a guardada (conta
 * anterior). Quando o link termina, a sessão é lida de novo (getSession).
 */
export function mostrarSessaoDoEvento({ linkPendente = false } = {}) {
  return !linkPendente;
}

/** Dado guardado (cache/nome do negócio) é da conta logada agora? */
export function dadoEhDaContaAtual(dono, uidAtual) {
  return !!dono && !!uidAtual && String(dono) === String(uidAtual);
}

/** Promise que resolve com o resultado, ou null depois de `ms` (nunca rejeita). */
export function comPrazo(promise, ms = PRAZO_LINK_INICIAL_MS, agendar = setTimeout) {
  return new Promise((resolve) => {
    let feito = false;
    const fim = (v) => { if (!feito) { feito = true; resolve(v); } };
    agendar(() => fim(null), ms);
    Promise.resolve(promise).then(fim, () => fim(null));
  });
}
