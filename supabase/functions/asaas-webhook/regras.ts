// Regras puras do asaas-webhook (sem Deno, sem rede): que evento faz o quê,
// como conferir o objeto que a API do Asaas devolveu e que linha gravar em
// `subscriptions`. Testadas em __tests__/asaasWebhookRegras.test.mjs.
//
// Princípio: o corpo do webhook só diz "olhe a cobrança/assinatura X". Quem é
// a pessoa, o plano, o estado, o cliente e a assinatura saem SEMPRE do objeto
// reconciliado (GET /payments/{id} ou /subscriptions/{id} com a ASAAS_API_KEY).
// Se o token do webhook vazar, um corpo forjado não muda nada que o Asaas não
// confirme.

// === Matriz de preços — fonte da verdade: src/config/plans.js, espelhada em
// asaas-create-checkout/index.ts (PRICING). Mantida duplicada porque cada edge
// function é um módulo isolado (Deno deploy). Se mudar o preço, mude nos 3.
export const PRICING: Record<string, Record<string, number>> = {
  pro: { mensal: 29.9, anual: 299 },
  ilimitado: { mensal: 49.9, anual: 538.9 },
};

// Preços antigos que ainda valem: um Pix gerado antes da troca de preço pode
// ser pago depois dela, e quem pagou não pode ficar sem acesso. O Pro anual
// era R$ 322,90 até 11/12/2026.
export const PRECOS_ANTERIORES: Record<string, Record<string, number[]>> = {
  pro: { anual: [322.9] },
};

export function valorConfere(plano: string, ciclo: string, valor: number): boolean {
  const aceitos = [PRICING[plano]?.[ciclo], ...(PRECOS_ANTERIORES[plano]?.[ciclo] ?? [])]
    .filter((v): v is number => typeof v === 'number');
  return aceitos.some((v) => Math.abs(valor - v) <= VALUE_TOLERANCE);
}

export const VALID_PLANOS = new Set(['pro', 'ilimitado']);
export const VALID_CICLOS = new Set(['mensal', 'anual']);

// Status que o Asaas considera efetivamente pago.
export const PAID_STATUSES = new Set(['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH']);

// Status de cobrança estornada ou contestada (estorno/chargeback).
export const STATUS_ESTORNO = new Set([
  'REFUNDED',
  'REFUND_REQUESTED',
  'REFUND_IN_PROGRESS',
  'CHARGEBACK_REQUESTED',
  'CHARGEBACK_DISPUTE',
  'AWAITING_CHARGEBACK_REVERSAL',
]);

// Tolerância de centavos ao comparar valor esperado vs. valor do Asaas.
export const VALUE_TOLERANCE = 0.01;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type Target = { userId: string; plano: string; ciclo: string };

// Resolve { userId, plano, ciclo } a partir de externalReference
// (`${userId}|${plano}|${ciclo}`, gravado pelo asaas-create-checkout).
// Retorna null se faltar ou estiver em formato inválido.
export function resolveTarget(obj: unknown): Target | null {
  const ext = (obj as { externalReference?: unknown } | null | undefined)?.externalReference;
  if (typeof ext !== 'string' || !ext.includes('|')) return null;
  const [userId, plano, ciclo] = ext.split('|');
  if (!userId || !UUID_RE.test(userId)) return null;
  if (!VALID_PLANOS.has(plano)) return null;
  if (!VALID_CICLOS.has(ciclo)) return null;
  return { userId, plano, ciclo };
}

// conceder: libera/renova o plano. atraso: past_due (graça curta no app).
// cancelar: para de renovar, acesso segue até expires_at.
// revogar: estorno/chargeback — tira o acesso na hora (expires_at = agora).
export type Acao = 'conceder' | 'atraso' | 'cancelar' | 'revogar';
export type Regra = { acao: Acao; objeto: 'payment' | 'subscription' };

const REGRAS: Record<string, Regra> = {
  PAYMENT_CONFIRMED: { acao: 'conceder', objeto: 'payment' },
  PAYMENT_RECEIVED: { acao: 'conceder', objeto: 'payment' },
  PAYMENT_OVERDUE: { acao: 'atraso', objeto: 'payment' },
  PAYMENT_DELETED: { acao: 'cancelar', objeto: 'payment' },
  SUBSCRIPTION_DELETED: { acao: 'cancelar', objeto: 'subscription' },
  SUBSCRIPTION_INACTIVATED: { acao: 'cancelar', objeto: 'subscription' },
  PAYMENT_REFUNDED: { acao: 'revogar', objeto: 'payment' },
  PAYMENT_PARTIALLY_REFUNDED: { acao: 'revogar', objeto: 'payment' },
  PAYMENT_REFUND_IN_PROGRESS: { acao: 'revogar', objeto: 'payment' },
  PAYMENT_CHARGEBACK_REQUESTED: { acao: 'revogar', objeto: 'payment' },
  PAYMENT_CHARGEBACK_DISPUTE: { acao: 'revogar', objeto: 'payment' },
};

/** Regra do evento, ou null para evento que não muda nada (ignorado). */
export function regraDoEvento(event: unknown): Regra | null {
  return typeof event === 'string' && Object.prototype.hasOwnProperty.call(REGRAS, event) ? REGRAS[event] : null;
}

/** Id do objeto que o evento aponta (payment.id ou subscription.id), ou null. */
export function idDoCorpo(body: unknown, regra: Regra): string | null {
  const b = body as { payment?: { id?: unknown }; subscription?: { id?: unknown } } | null | undefined;
  const id = regra.objeto === 'payment' ? b?.payment?.id : b?.subscription?.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** Objeto do corpo correspondente à regra (só para comparar e logar). */
export function objetoDoCorpo(body: unknown, regra: Regra): Record<string, unknown> | null {
  const b = body as Record<string, unknown> | null | undefined;
  const o = regra.objeto === 'payment' ? b?.payment : b?.subscription;
  return o && typeof o === 'object' ? (o as Record<string, unknown>) : null;
}

type ObjAsaas = {
  id?: unknown; status?: unknown; deleted?: unknown; value?: unknown;
  customer?: unknown; subscription?: unknown; billingType?: unknown; refunds?: unknown;
  externalReference?: unknown;
};

/** O estado REAL (vindo da API) confirma o que o evento diz? */
export function estadoConfirma(event: string, regra: Regra, data: ObjAsaas): boolean {
  const status = String(data.status ?? '');
  const removido = data.deleted === true;
  switch (regra.acao) {
    case 'conceder':
      return !removido && PAID_STATUSES.has(status);
    case 'atraso':
      return !removido && status === 'OVERDUE';
    case 'cancelar':
      // Cobrança removida fica com deleted=true; assinatura removida ou
      // inativada deixa de estar ACTIVE.
      return regra.objeto === 'payment' ? removido : removido || status !== 'ACTIVE';
    case 'revogar':
      if (STATUS_ESTORNO.has(status)) return true;
      // Estorno parcial pode manter o status RECEIVED/CONFIRMED: conta a
      // lista de estornos da própria cobrança.
      return event === 'PAYMENT_PARTIALLY_REFUNDED' && Array.isArray(data.refunds) && data.refunds.length > 0;
  }
}

export type Conferido =
  | {
    ok: true;
    target: Target;
    status: string;
    value: number | null;
    customerId: string | null;
    subscriptionId: string | null;
    billingType: string | undefined;
  }
  | { ok: false; reason: string };

/**
 * Confere o objeto devolvido pela API do Asaas para o evento: mesmo id, dono
 * no externalReference, estado coerente com o evento e, para conceder, valor
 * igual ao preço do plano. Tudo que o webhook usa depois sai daqui.
 */
export function conferirObjeto(event: string, regra: Regra, idPedido: string, data: unknown): Conferido {
  if (!data || typeof data !== 'object') return { ok: false, reason: 'parse_error' };
  const d = data as ObjAsaas;
  if (d.id !== idPedido) return { ok: false, reason: `id_mismatch:${String(d.id ?? '')}` };

  // Sem externalReference no objeto real não há dono confiável: o corpo do
  // webhook não serve para isso.
  const target = resolveTarget(d);
  if (!target) return { ok: false, reason: 'no_external_ref' };

  const status = String(d.status ?? '');
  if (!estadoConfirma(event, regra, d)) return { ok: false, reason: `state_mismatch:${status}${d.deleted === true ? ':deleted' : ''}` };

  const valor = Number(d.value);
  const value = Number.isFinite(valor) ? valor : null;
  if (regra.acao === 'conceder') {
    // Valor↔plano: bloqueia "pagar barato, pedir caro".
    if (value === null) return { ok: false, reason: 'value_not_numeric' };
    if (!valorConfere(target.plano, target.ciclo, value)) {
      return { ok: false, reason: `value_mismatch:${value}:${PRICING[target.plano][target.ciclo]}` };
    }
  }

  const subscriptionId = regra.objeto === 'subscription'
    ? idPedido
    : (typeof d.subscription === 'string' && d.subscription ? d.subscription : null);
  return {
    ok: true,
    target,
    status,
    value,
    customerId: typeof d.customer === 'string' && d.customer ? d.customer : null,
    subscriptionId,
    billingType: typeof d.billingType === 'string' ? d.billingType : undefined,
  };
}

/**
 * O corpo trouxe um externalReference diferente do real? (Asaas manda o mesmo
 * objeto; divergência = corpo forjado ou adulterado.) Corpo sem
 * externalReference não diverge: o dono já veio da API.
 */
export function corpoDivergente(corpo: Record<string, unknown> | null, target: Target): boolean {
  if (!corpo || corpo.externalReference === undefined || corpo.externalReference === null) return false;
  const t = resolveTarget(corpo);
  return !t || t.userId !== target.userId || t.plano !== target.plano || t.ciclo !== target.ciclo;
}

/** Linha para o upsert em `subscriptions` (conceder: expires_at é somado depois). */
export function linhaDaAcao(acao: Acao, conf: Extract<Conferido, { ok: true }>, agora: Date): Record<string, unknown> {
  const { userId, plano, ciclo } = conf.target;
  switch (acao) {
    case 'conceder':
      return {
        user_id: userId,
        plan: plano,
        ciclo,
        status: 'active',
        asaas_customer_id: conf.customerId,
        asaas_subscription_id: conf.subscriptionId,
        origem: 'asaas',
      };
    case 'atraso':
      return { user_id: userId, status: 'past_due' };
    case 'cancelar':
      return { user_id: userId, status: 'canceled' };
    case 'revogar':
      return { user_id: userId, status: 'canceled', expires_at: agora.toISOString() };
  }
}

/** Nova validade ao conceder: soma ao período vigente (renovação antecipada não perde dias). */
export function novaValidade(ciclo: string, fimAtualIso: string | null | undefined, agora: Date): string {
  const dias = ciclo === 'anual' ? 365 : 30;
  const fimAtual = fimAtualIso ? new Date(fimAtualIso) : null;
  const base = fimAtual && !Number.isNaN(fimAtual.getTime()) && fimAtual > agora ? fimAtual : agora;
  return new Date(base.getTime() + dias * 24 * 60 * 60 * 1000).toISOString();
}

/** Chave da API como o painel às vezes cola (com aspas/espaços). */
export function limparChave(raw: string | null | undefined): string {
  return (raw || '').trim().replace(/^["']|["']$/g, '');
}
