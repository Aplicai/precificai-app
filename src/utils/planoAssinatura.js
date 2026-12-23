/**
 * planoAssinatura — regra pura do plano a partir da linha de `subscriptions`
 * e do `meu_acesso()` (tour 13, H36).
 *
 * Espelho de public.tem_plano_pago (migration 20261016120000_plano_no_servidor):
 *   - só conta como pago plan IN ('pro','ilimitado');
 *   - active/past_due: vale com expires_at no futuro OU NULL (NULL = acesso sem
 *     prazo concedido à mão, ex.: conta interna; os webhooks do Asaas e do
 *     RevenueCat sempre gravam a validade);
 *   - canceled: só até o fim do período já pago (expires_at no futuro).
 * Linha plan='free' (criada para toda conta nova, status 'active', sem
 * validade) NUNCA é pago, seja qual for o status.
 *
 * Cache local por conta: { v: 2, userId, pagoPlano, pago, testeAte, at }.
 * Guarda o plano PAGO (não o efetivo do teste) e a data do teste, para o app
 * aberto sem internet não confundir "teste" com "pagante sem prazo".
 */

export const PLANOS_PAGOS = ['pro', 'ilimitado'];
const VERSAO_CACHE = 2;

function dataValida(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
}

/** Plano pago da linha de subscriptions: 'pro' | 'ilimitado' | 'free'. */
export function planoPagoDaAssinatura(sub, agora = new Date()) {
  if (!sub) return 'free';
  const plano = PLANOS_PAGOS.includes(sub.plan) ? sub.plan : null;
  if (!plano) return 'free';
  const now = agora instanceof Date ? agora.getTime() : Number(agora);
  const fim = dataValida(sub.expires_at);
  const fimNoFuturo = !!fim && fim.getTime() > now;
  if (sub.status === 'active' || sub.status === 'past_due') {
    return (!sub.expires_at || fimNoFuturo) ? plano : 'free';
  }
  if (sub.status === 'canceled') return fimNoFuturo ? plano : 'free';
  return 'free';
}

/** Ainda no teste grátis? (testeAte undefined = desconhecido → não). */
export function emTeste(testeAte, agora = new Date()) {
  const fim = dataValida(testeAte);
  if (!fim) return false;
  const now = agora instanceof Date ? agora.getTime() : Number(agora);
  return fim.getTime() > now;
}

/**
 * Estado do plano depois de ler o servidor.
 * @param {object} p
 * @param {object|null} p.sub          linha de subscriptions (null = sem linha)
 * @param {{pago:boolean,testeAte:string|null}|undefined} p.acesso  meu_acesso() (undefined = não respondeu)
 * @param {string|null|undefined} p.testeAteAnterior  último testeAte conhecido DESTA conta
 * @returns {{ pagoPlano: string, pago: boolean, testeAte: string|null|undefined, plano: string }}
 */
export function decidirPlano({ sub, acesso, testeAteAnterior, agora = new Date() }) {
  const pagoPlano = planoPagoDaAssinatura(sub, agora);
  const testeAte = acesso ? (acesso.testeAte || null) : testeAteAnterior;
  // `acesso.pago` vem de tem_plano_pago (mesma regra); só soma, nunca tira.
  const pago = pagoPlano !== 'free' || !!(acesso && acesso.pago);
  const plano = pagoPlano !== 'free'
    ? pagoPlano
    : (pago ? 'pro' : (emTeste(testeAte, agora) ? 'pro' : 'free'));
  return { pagoPlano, pago, testeAte, plano };
}

/** Plano efetivo a partir do que está guardado (cache) — sem servidor. */
export function planoEfetivo({ pagoPlano, pago, testeAte }, agora = new Date()) {
  if (PLANOS_PAGOS.includes(pagoPlano)) return pagoPlano;
  if (pago) return 'pro';
  return emTeste(testeAte, agora) ? 'pro' : 'free';
}

export function serializarCache({ userId, pagoPlano, pago, testeAte, at }) {
  const obj = { v: VERSAO_CACHE, userId, pagoPlano, pago: !!pago, at };
  if (testeAte !== undefined) obj.testeAte = testeAte;
  return JSON.stringify(obj);
}

/**
 * Lê o cache. Só vale para a MESMA conta (userId) e no formato novo; cache de
 * outra conta, sem dono ou do formato antigo (que guardava o plano efetivo do
 * teste como 'pro') é descartado.
 */
export function lerCache(raw, userId) {
  if (!raw || !userId) return null;
  try {
    const obj = JSON.parse(raw);
    if (!obj || obj.v !== VERSAO_CACHE || obj.userId !== userId) return null;
    return {
      pagoPlano: PLANOS_PAGOS.includes(obj.pagoPlano) ? obj.pagoPlano : 'free',
      pago: !!obj.pago,
      testeAte: Object.prototype.hasOwnProperty.call(obj, 'testeAte') ? obj.testeAte : undefined,
      at: Number(obj.at) || 0,
    };
  } catch {
    return null;
  }
}

/**
 * Tour desktop final (112): selo "PRO" no menu. Só com o plano CONHECIDO
 * (leitura do servidor ou cache válido desta conta): carregando, com erro ou
 * com a sessão caindo o plano vira 'free' por padrão, e uma conta em teste
 * grátis via selos em Delivery/Ranking/Lista de compras.
 */
export function mostrarSeloPro({ temFeature, temRecurso, planoConhecido } = {}) {
  return !!temFeature && !!planoConhecido && !temRecurso;
}
