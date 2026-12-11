// Supabase Edge Function — asaas-webhook (Fase 1 — Planos/Asaas)
//
// Recebe os eventos de pagamento do Asaas e atualiza a tabela `subscriptions`
// (plano/status do usuário). O app (usePlan) lê essa tabela e libera/bloqueia
// features conforme o plano.
//
// Variáveis de ambiente (configurar no Supabase Dashboard / CLI):
//   SUPABASE_URL                — injetada automaticamente
//   SUPABASE_SERVICE_ROLE_KEY   — injetada automaticamente (ignora RLS p/ escrever)
//   ASAAS_WEBHOOK_TOKEN         — segredo compartilhado; o Asaas envia no header
//                                  "asaas-access-token". Defina o MESMO valor aqui
//                                  e no painel do Asaas (Configurações > Webhooks).
//   ASAAS_API_KEY              — MESMA chave usada em asaas-create-checkout. Usada
//                                  para RECONCILIAR todo evento direto na API do
//                                  Asaas antes de mexer na assinatura (defesa M-1).
//                                  Prefixo define o ambiente (sandbox/prod).
//
// Deploy:
//   supabase functions deploy asaas-webhook --no-verify-jwt
//   supabase secrets set ASAAS_WEBHOOK_TOKEN=<um_token_aleatorio_forte>
//   supabase secrets set ASAAS_API_KEY=<a mesma chave do create-checkout>
//   (--no-verify-jwt porque o Asaas não manda JWT do Supabase; a auth é via token)
//
// No Asaas (sandbox e produção): Configurações > Integrações > Webhooks
//   URL: https://<seu-projeto>.supabase.co/functions/v1/asaas-webhook
//   Token de autenticação: o mesmo ASAAS_WEBHOOK_TOKEN
//   Eventos: PAYMENT_CONFIRMED, PAYMENT_RECEIVED, PAYMENT_OVERDUE, PAYMENT_DELETED,
//            PAYMENT_REFUNDED, PAYMENT_PARTIALLY_REFUNDED, PAYMENT_REFUND_IN_PROGRESS,
//            PAYMENT_CHARGEBACK_REQUESTED, PAYMENT_CHARGEBACK_DISPUTE,
//            SUBSCRIPTION_DELETED, SUBSCRIPTION_INACTIVATED
//
// LIGAÇÃO user_id <-> Asaas:
//   No checkout (asaas-create-checkout), ao criar o paymentLink no Asaas, define
//   externalReference = `${userId}|${plano}|${ciclo}`  (ex: "uuid|pro|anual").
//   O webhook lê isso — do objeto RECONCILIADO na API, nunca do corpo — pra
//   saber de quem é e qual plano aplicar.
//
// SEGURANÇA (M-1, revisão 11/12):
//   O header asaas-access-token sozinho NÃO basta: se vazar, dá pra forjar
//   eventos. Por isso TODO evento que muda estado:
//     1) RECONCILIAÇÃO — GET /payments/{id} ou /subscriptions/{id} na API do
//        Asaas (ASAAS_API_KEY, server-side). O estado real tem que confirmar o
//        evento (pago, vencido, removido, estornado).
//     2) DONO — userId/plano/ciclo, cliente e assinatura saem do objeto
//        reconciliado. Sem externalReference nele: não mexe em nada.
//     3) VALOR↔PLANO (conceder) — o `value` reconciliado tem que bater com
//        PRICING[plano][ciclo].
//   Regras puras em regras.ts (testadas). Em qualquer dúvida -> não mexe.
//   Respondemos 200 (evita retry storm e pausa da fila no Asaas) mas logamos.
//
// ESTORNO / CHARGEBACK: tira o acesso na hora (status canceled, expires_at =
// agora). Regra simples e segura: não há controle de período por cobrança.

import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { ehCartao, silenciarAvisosCartao } from './avisosCartao.ts';
import { sendMetaPurchase } from './metaCompra.ts';
import { avisarCobrancaVencida } from './cobrancaVencida.ts';
import { segredoConfere } from '../_shared/segredo.ts';
import {
  conferirObjeto, corpoDivergente, idDoCorpo, limparChave, linhaDaAcao, novaValidade,
  objetoDoCorpo, regraDoEvento,
} from './regras.ts';

// Timeout defensivo p/ a chamada de reconciliação na API do Asaas.
const RECONCILE_TIMEOUT_MS = 8000;

function asaasBaseUrl(apiKey: string): string {
  // Sandbox keys começam com $aact_hmlg_; produção com $aact_prod_.
  // (mesma lógica de asaas-create-checkout / asaas-cancel-subscription)
  return apiKey.includes('_hmlg_')
    ? 'https://api-sandbox.asaas.com/v3'
    : 'https://api.asaas.com/v3';
}

const resposta = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status });

// Busca o objeto (cobrança ou assinatura) direto na API do Asaas. Qualquer
// erro (rede/timeout/HTTP/parse) -> ok=false. A conferência fica em regras.ts.
async function buscarNoAsaas(
  apiKey: string,
  objeto: 'payment' | 'subscription',
  id: string,
): Promise<{ ok: true; data: unknown } | { ok: false; reason: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RECONCILE_TIMEOUT_MS);
  const caminho = objeto === 'payment' ? 'payments' : 'subscriptions';
  try {
    const res = await fetch(`${asaasBaseUrl(apiKey)}/${caminho}/${encodeURIComponent(id)}`, {
      method: 'GET',
      headers: {
        access_token: apiKey,
        'Content-Type': 'application/json',
        'User-Agent': 'PrecificaiApp',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, reason: `http_${res.status}:${txt.slice(0, 200)}` };
    }
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') return { ok: false, reason: 'parse_error' };
    return { ok: true, data };
  } catch (e) {
    return { ok: false, reason: `fetch_error:${String((e as Error)?.message || e)}` };
  } finally {
    clearTimeout(timer);
  }
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  // Auth via token compartilhado (o Asaas envia no header configurado).
  // Comparação em tempo constante; secret ausente = ninguém passa.
  if (!(await segredoConfere(req.headers.get('asaas-access-token'), Deno.env.get('ASAAS_WEBHOOK_TOKEN')))) {
    return new Response('Unauthorized', { status: 401 });
  }

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  const event: string = typeof body?.event === 'string' ? body.event : '';
  const regra = regraDoEvento(event);
  if (!regra) {
    console.log('[asaas-webhook] evento ignorado:', event);
    return resposta({ ok: true, ignored: event });
  }

  // O corpo só aponta QUAL objeto olhar. O resto vem da API.
  const objId = idDoCorpo(body, regra);
  const corpoObj = objetoDoCorpo(body, regra);
  if (!objId) {
    console.warn('[asaas-webhook] evento sem id do objeto; não reconciliável. event:', event);
    return resposta({ ok: true, skipped: 'no_object_id' });
  }

  const apiKey = limparChave(Deno.env.get('ASAAS_API_KEY'));
  if (!apiKey) {
    // Sem chave não há como reconciliar -> não mexe (fail closed).
    console.error('[asaas-webhook] ASAAS_API_KEY ausente; não é possível reconciliar. event:', event);
    return resposta({ ok: true, skipped: 'no_api_key' });
  }

  const busca = await buscarNoAsaas(apiKey, regra.objeto, objId);
  if (!busca.ok) {
    console.warn('[asaas-webhook] reconciliação FALHOU; não mexe. event:', event, 'id:', objId, 'reason:', busca.reason);
    return resposta({ ok: true, skipped: 'reconcile_failed' });
  }
  const conf = conferirObjeto(event, regra, objId, busca.data);
  if (!conf.ok) {
    // Inclui "no_external_ref": sem dono no objeto real, o corpo não decide.
    console.warn('[asaas-webhook] objeto reconciliado não confirma o evento; não mexe. event:', event, 'id:', objId, 'reason:', conf.reason);
    return resposta({ ok: true, skipped: conf.reason.split(':')[0] });
  }

  // SEGURANÇA (auditoria 25/06, vetor 9a): corpo com externalReference diferente
  // do real = forjado/adulterado (ex.: payment.id legítimo de terceiro com outro
  // dono no corpo). Não mexe.
  if (corpoDivergente(corpoObj, conf.target)) {
    console.warn(
      '[asaas-webhook] externalReference do body ≠ reconciliado da API; não mexe. id:',
      objId,
      'body:',
      corpoObj?.externalReference,
    );
    return resposta({ ok: true, skipped: 'extref_mismatch' });
  }

  const { userId, plano, ciclo } = conf.target;
  const isGrant = regra.acao === 'conceder';
  const now = new Date();
  const row = linhaDaAcao(regra.acao, conf, now);
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  try {
    // Audit M5: idempotência — o Asaas reenvia eventos (retry/reenvio manual).
    // Sem isto, cada reentrega de PAYMENT_CONFIRMED recalculava expires_at a
    // partir de "agora" e estendia o plano de graça. Chave = id do objeto + event.
    const eventKey = `${objId}:${event}`;
    // Chaves gravadas nesta execução. Se a gravação do plano falhar adiante, elas
    // são desfeitas — senão a retentativa do Asaas cairia em "duplicado" e um
    // pagamento real nunca seria aplicado.
    const chavesGravadas: string[] = [];
    const desfazerChaves = async () => {
      if (!chavesGravadas.length) return;
      const { error: undoErr } = await supabase.from('asaas_events').delete().in('payment_id', chavesGravadas);
      if (undoErr) console.error('[asaas-webhook] não desfez chaves de idempotência:', chavesGravadas, undoErr.code, undoErr.message);
    };
    {
      const { data: inserted, error: evErr } = await supabase
        .from('asaas_events')
        .insert({ payment_id: eventKey, event, user_id: userId })
        .select('payment_id')
        .maybeSingle();
      if (evErr && evErr.code === '23505') {
        console.log('[asaas-webhook] evento duplicado ignorado:', eventKey);
        return resposta({ ok: true, skipped: 'duplicate' });
      }
      if (evErr) {
        // Tabela ausente/erro: segue sem idempotência mas loga (não bloqueia cobrança).
        console.warn('[asaas-webhook] asaas_events indisponível:', evErr.code, evErr.message);
      } else if (!inserted) {
        return resposta({ ok: true, skipped: 'duplicate' });
      } else {
        chavesGravadas.push(eventKey);
      }
    }

    // Estado atual da assinatura do usuário (uma leitura só).
    const { data: cur, error: curErr } = await supabase
      .from('subscriptions')
      .select('expires_at, asaas_subscription_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (curErr) {
      // Sem o estado atual não dá para somar a validade nem saber qual assinatura
      // é a vigente. Devolve 500 para o Asaas reenviar em vez de decidir no escuro.
      console.error('[asaas-webhook] erro lendo assinatura atual:', curErr.code, curErr.message);
      await desfazerChaves();
      return resposta({ ok: false }, 500);
    }
    const curSubId: string | null = cur?.asaas_subscription_id || null;
    // Assinatura do objeto reconciliado (cobrança: payment.subscription; evento
    // de assinatura: o próprio id).
    const eventSubId: string | null = conf.subscriptionId;
    let subscriptionToRemove: string | null = null;

    if (isGrant) {
      // Um pagamento concede UMA vez. No cartão o Asaas manda PAYMENT_CONFIRMED
      // na cobrança e PAYMENT_RECEIVED ~32 dias depois, quando o dinheiro cai.
      // A chave por evento (acima) deixava os dois passarem; como agora a
      // validade soma em cima do período vigente, o segundo daria um ciclo grátis.
      const { data: granted, error: grantErr } = await supabase
        .from('asaas_events')
        .insert({ payment_id: `${objId}:GRANT`, event: 'GRANT', user_id: userId })
        .select('payment_id')
        .maybeSingle();
      if ((grantErr && grantErr.code === '23505') || (!grantErr && !granted)) {
        console.log('[asaas-webhook] pagamento já concedido, ignorado:', objId, event);
        return resposta({ ok: true, skipped: 'already_granted' });
      }
      if (grantErr) console.warn('[asaas-webhook] asaas_events indisponível (GRANT):', grantErr.code, grantErr.message);
      else chavesGravadas.push(`${objId}:GRANT`);

      // Renovação antecipada soma ao período já pago em vez de recomeçar de hoje:
      // quem paga 9 dias antes do vencimento não perde esses 9 dias. Consequência:
      // a validade nunca é reduzida (substitui a antiga checagem "nunca REDUZ").
      row.expires_at = novaValidade(ciclo, cur?.expires_at, now);

      // Cobrança sem assinatura (avulsa) não apaga o vínculo que já existe.
      if (!row.asaas_subscription_id && curSubId) row.asaas_subscription_id = curSubId;

      // Um usuário, uma assinatura viva no Asaas. Se este pagamento veio de uma
      // assinatura NOVA (renovou pelo app, trocou de anual pra mensal), a antiga
      // é removida depois do upsert — senão ela continua gerando cobrança.
      if (curSubId && row.asaas_subscription_id && row.asaas_subscription_id !== curSubId) {
        subscriptionToRemove = curSubId;
      }
    } else if (curSubId && eventSubId && eventSubId !== curSubId) {
      // Atraso/cancelamento/estorno de uma assinatura que NÃO é a vigente (a
      // antiga, recém-substituída). Aplicar tiraria o acesso de quem acabou de
      // pagar a nova (ex.: pediu estorno da mensal ao trocar pela anual).
      console.log('[asaas-webhook] evento de assinatura antiga ignorado:', event, eventSubId);
      return resposta({ ok: true, skipped: 'stale_subscription' });
    }

    const { error } = await supabase
      .from('subscriptions')
      .upsert(row, { onConflict: 'user_id' });

    if (error) {
      console.error('[asaas-webhook] erro upsert:', error);
      await desfazerChaves();
      return resposta({ ok: false }, 500);
    }

    if (regra.acao === 'revogar') {
      console.log('[asaas-webhook] acesso revogado por estorno/chargeback:', event, objId, 'status:', conf.status);
    }

    if (isGrant && conf.value !== null) {
      await sendMetaPurchase(supabase, { userId, paymentId: objId, value: conf.value, plano, ciclo });
    }

    // Cartão cobra sozinho: sem lembrete de vencimento do Asaas (avisosCartao.ts).
    const cartao = ehCartao({ billingType: conf.billingType }, ciclo);
    if (isGrant && conf.customerId && cartao) {
      await silenciarAvisosCartao(asaasBaseUrl(apiKey), apiKey, conf.customerId);
    }

    // Cobrança vencida: e-mail nosso com o link da fatura (cobrancaVencida.ts).
    // A chave de idempotência acima garante um e-mail por cobrança.
    if (regra.acao === 'atraso') {
      const r = await avisarCobrancaVencida(supabase, {
        userId, paymentId: objId, apiKey, baseUrl: asaasBaseUrl(apiKey), plano, ciclo, cartao,
      });
      console.log('[asaas-webhook] e-mail de cobrança vencida:', objId, r);
    }

    // Só depois de gravar o vínculo novo: o Asaas vai responder a esta remoção
    // com SUBSCRIPTION_DELETED, e o filtro acima precisa já enxergar a nova.
    // O id removido é o vínculo que JÁ estava no banco (gravado por um
    // pagamento reconciliado), nunca um id vindo do corpo.
    if (subscriptionToRemove) {
      try {
        const res = await fetch(`${asaasBaseUrl(apiKey)}/subscriptions/${encodeURIComponent(subscriptionToRemove)}`, {
          method: 'DELETE',
          headers: { access_token: apiKey, 'User-Agent': 'PrecificaiApp' },
        });
        if (!res.ok && res.status !== 404) {
          console.error('[asaas-webhook] não removeu assinatura antiga:', subscriptionToRemove, res.status, await res.text().catch(() => ''));
        } else {
          console.log('[asaas-webhook] assinatura antiga removida:', subscriptionToRemove);
        }
      } catch (e) {
        console.error('[asaas-webhook] erro de rede ao remover assinatura antiga:', subscriptionToRemove, e);
      }
    }

    return resposta({ ok: true, event, userId, plano });
  } catch (e) {
    console.error('[asaas-webhook] erro:', e);
    return resposta({ ok: false }, 500);
  }
});
