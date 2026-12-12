// Regras puras do revenuecat-webhook (12/12/2026). Sem dependências do Deno:
// testadas no node (__tests__/revenuecatRegras.test.mjs).
//
// Fonte da verdade = GET /v1/subscribers/{id} da API do RevenueCat (nunca o
// corpo do webhook). Daqui sai o estado da assinatura da loja; decidirGravacao
// junta com a linha atual de `subscriptions` sem derrubar assinatura do Asaas
// (navegador) nem acesso concedido à mão.

import { segredoConfere } from '../_shared/segredo.ts';

export type Ciclo = 'mensal' | 'anual';
export type Origem = 'google_play' | 'app_store' | 'loja_promo';

export interface EstadoLoja {
  plan: 'pro';
  ciclo: Ciclo;
  status: 'active' | 'past_due' | 'canceled';
  expires_at: string | null;
  origem: Origem;
  produto: string | null;
}

export interface LinhaAtual {
  plan?: string | null;
  status?: string | null;
  expires_at?: string | null;
  asaas_subscription_id?: string | null;
  origem?: string | null;
}

export const ORIGENS_LOJA = new Set<string>(['google_play', 'app_store', 'loja_promo']);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function data(v: unknown): Date | null {
  if (typeof v !== 'string' || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "pro:anual" → anual; "pro:mensal" → mensal. Aceita annual/yearly/ano/12m. Padrão mensal. */
export function cicloDoProduto(productId: unknown): Ciclo {
  const p = String(productId || '').toLowerCase();
  if (/(anual|annual|yearly|year|\bano\b|12m|p1y)/.test(p)) return 'anual';
  return 'mensal';
}

function origemDaLoja(store: unknown): Origem {
  const s = String(store || '').toLowerCase();
  if (s === 'app_store' || s === 'mac_app_store') return 'app_store';
  if (s === 'promotional') return 'loja_promo';
  return 'google_play';
}

// Assinatura do produto do entitlement. No Google o id tem o base plan
// ("pro:anual"); se a chave exata não existir, usa a do mesmo produto-base
// que vence por último.
function assinaturaDoProduto(subs: Record<string, any> | undefined, produto: string | null): any | null {
  if (!subs || typeof subs !== 'object') return null;
  if (produto && subs[produto]) return subs[produto];
  const base = produto ? produto.split(':')[0] : null;
  let melhor: any = null;
  let melhorFim = -Infinity;
  for (const [k, v] of Object.entries(subs)) {
    if (base && k.split(':')[0] !== base) continue;
    const fim = data((v as any)?.expires_date)?.getTime() ?? Infinity;
    if (fim > melhorFim) { melhor = v; melhorFim = fim; }
  }
  return melhor;
}

/**
 * Estado da assinatura da loja a partir do `subscriber` da API v1.
 * null = o entitlement nunca existiu para essa pessoa (não mexe em nada).
 */
export function estadoDaLoja(subscriber: any, agora: Date, entitlementId = 'pro'): EstadoLoja | null {
  const ent = subscriber?.entitlements?.[entitlementId];
  if (!ent || typeof ent !== 'object') return null;
  const produto: string | null = typeof ent.product_identifier === 'string' ? ent.product_identifier : null;
  const sub = assinaturaDoProduto(subscriber?.subscriptions, produto);
  const base = { plan: 'pro' as const, ciclo: cicloDoProduto(produto), origem: origemDaLoja(sub?.store), produto };

  const reembolso = data(sub?.refunded_at);
  if (reembolso) return { ...base, status: 'canceled', expires_at: reembolso.toISOString() };

  // expires_date null no entitlement = vitalício (compra única / promo sem fim).
  const fimRaw = 'expires_date' in ent ? ent.expires_date : sub?.expires_date;
  if (fimRaw === null || fimRaw === undefined) return { ...base, status: 'active', expires_at: null };
  const fim = data(fimRaw);
  if (!fim) return { ...base, status: 'active', expires_at: null };

  const carencia = data(ent.grace_period_expires_date) || data(sub?.grace_period_expires_date);
  const fimEfetivo = carencia && carencia > fim ? carencia : fim;
  if (fimEfetivo <= agora) return { ...base, status: 'canceled', expires_at: fimEfetivo.toISOString() };

  const problemaCobranca = !!data(sub?.billing_issues_detected_at);
  if (fim <= agora || problemaCobranca) {
    return { ...base, status: 'past_due', expires_at: fimEfetivo.toISOString() };
  }
  if (data(sub?.unsubscribe_detected_at)) return { ...base, status: 'canceled', expires_at: fim.toISOString() };
  return { ...base, status: 'active', expires_at: fim.toISOString() };
}

/** Mesma regra do usePlan: active/past_due até expires_at (null = sem fim); canceled até expires_at futuro. */
export function liberado(status: string | null | undefined, expiresAt: string | null | undefined, agora: Date): boolean {
  const fim = data(expiresAt ?? undefined);
  if (status === 'active' || status === 'past_due') return !expiresAt || (!!fim && fim > agora);
  if (status === 'canceled') return !!fim && fim > agora;
  return false;
}

export interface Decisao {
  gravar: boolean;
  linha?: Record<string, unknown>;
  motivo: string;
}

/**
 * Junta o estado da loja com a linha atual de `subscriptions`.
 * - Loja liberada → grava, exceto se a linha atual NÃO é da loja (Asaas ou
 *   manual), está viva e vale por mais tempo (ou é vitalícia): fica a atual.
 * - Loja não liberada → só grava se a linha atual é da loja (encerra o acesso
 *   que ela deu). Nunca derruba Asaas/manual por causa da loja.
 * Nunca escreve colunas asaas_*.
 */
export function decidirGravacao(userId: string, atual: LinhaAtual | null, estado: EstadoLoja | null, agora: Date): Decisao {
  if (!estado) return { gravar: false, motivo: 'sem_entitlement' };
  const linha = {
    user_id: userId,
    plan: estado.plan,
    ciclo: estado.ciclo,
    status: estado.status,
    expires_at: estado.expires_at,
    origem: estado.origem,
  };
  const atualDaLoja = !!atual?.origem && ORIGENS_LOJA.has(atual.origem);
  const lojaLiberada = liberado(estado.status, estado.expires_at, agora);

  if (lojaLiberada) {
    if (atual && !atualDaLoja && liberado(atual.status, atual.expires_at, agora)
        && (atual.status === 'active' || atual.status === 'past_due')) {
      const fimAtual = data(atual.expires_at ?? undefined);
      const fimLoja = data(estado.expires_at ?? undefined);
      const atualVaiMaisLonge = !atual.expires_at || (!!fimLoja && !!fimAtual && fimAtual > fimLoja);
      if (atualVaiMaisLonge) return { gravar: false, motivo: 'mantem_assinatura_atual' };
    }
    return { gravar: true, linha, motivo: 'loja_liberada' };
  }

  if (atualDaLoja) return { gravar: true, linha, motivo: 'loja_encerrada' };
  return { gravar: false, motivo: 'loja_encerrada_sem_linha_da_loja' };
}

/** UUIDs (ids do Supabase) citados no evento. Ids anônimos do RevenueCat ficam de fora. */
export function userIdsDoEvento(event: any): string[] {
  const candidatos: unknown[] = [
    event?.app_user_id,
    event?.original_app_user_id,
    ...(Array.isArray(event?.aliases) ? event.aliases : []),
    ...(Array.isArray(event?.transferred_from) ? event.transferred_from : []),
    ...(Array.isArray(event?.transferred_to) ? event.transferred_to : []),
  ];
  const vistos = new Set<string>();
  for (const c of candidatos) {
    if (typeof c === 'string' && UUID_RE.test(c)) vistos.add(c.toLowerCase());
  }
  return [...vistos];
}

/**
 * Header Authorization do webhook confere com o segredo (tempo constante).
 * Aceita o valor puro ou "Bearer <segredo>" (o painel manda o que for digitado).
 * Segredo vazio/ausente = ninguém passa.
 */
export async function autorizacaoConfere(header: string | null | undefined, segredo: string | null | undefined): Promise<boolean> {
  if (typeof segredo !== 'string' || !segredo) return false;
  const h = typeof header === 'string' ? header.trim() : '';
  const semBearer = /^bearer\s+/i.test(h) ? h.replace(/^bearer\s+/i, '') : h;
  const [a, b] = await Promise.all([segredoConfere(h, segredo), segredoConfere(semBearer, segredo)]);
  return a || b;
}
