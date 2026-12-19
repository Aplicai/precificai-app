// Supabase Edge Function — revenuecat-webhook (assinatura pela Google Play, 12/12/2026)
//
// Mantém `subscriptions` em dia com as compras feitas na loja (RevenueCat).
// Dois jeitos de chamar, ambos POST:
//
//   a) WEBHOOK do RevenueCat — header Authorization = REVENUECAT_WEBHOOK_AUTH
//      (aceita o valor puro ou "Bearer <valor>"). Corpo { api_version, event }.
//      Dedupe por event.id (tabela revenuecat_eventos). TEST → 200.
//   b) APP, logo depois de comprar/restaurar — Authorization: Bearer <JWT do
//      usuário> (supabase.functions.invoke). Sincroniza SÓ o próprio usuário;
//      nenhum id vem do corpo. Resposta { ok, status, plan, expires_at }.
//
// Nos dois casos o estado vem da API do RevenueCat (GET /v1/subscribers/{id},
// chave secreta, só no servidor), nunca do corpo do webhook. Regras puras em
// regras.ts: o estado da loja nunca derruba assinatura do Asaas (navegador)
// nem acesso concedido à mão.
//
// Respostas ao webhook: 200 sempre, menos em falha passageira (API do
// RevenueCat fora, erro de banco) → 500 e o event.id é liberado para o
// RevenueCat reenviar (até 5 vezes em ~80 min). Tudo termina bem antes de 60 s.
//
// Variáveis de ambiente (supabase secrets set ...):
//   REVENUECAT_SECRET_KEY    — chave secreta da API (sk_...), Project settings > API keys
//   REVENUECAT_WEBHOOK_AUTH  — segredo forte; o MESMO valor no campo
//                              "Authorization header value" do webhook no painel
//   REVENUECAT_ENTITLEMENT   — opcional, padrão "pro"
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — automáticas
//
// Deploy (a autenticação é feita aqui no código):
//   supabase functions deploy revenuecat-webhook --no-verify-jwt
//   Antes: aplicar supabase/migrations/20261212120000_assinatura_loja.sql
//
// Painel do RevenueCat:
//   - Entitlement "pro", com os produtos da Google Play pro:mensal e pro:anual
//     (assinatura "pro", base plans "mensal" e "anual"), na offering padrão.
//   - Integrations > Webhooks: URL
//     https://lwznqpxzmqptrpbifvka.supabase.co/functions/v1/revenuecat-webhook
//     Authorization header value = REVENUECAT_WEBHOOK_AUTH.
//   - app_user_id = id do usuário no Supabase (o app faz Purchases.logIn(user.id)).

import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  autorizacaoConfere, decidirGravacao, estadoDaLoja, liberado, userIdsDoEvento,
} from './regras.ts';

const RC_TIMEOUT_MS = 8000;
const MAX_CORPO = 200_000;

// localhost só quando ALLOW_LOCALHOST_CORS=1 (dev); em produção, só os domínios do app.
const ALLOW_LOCALHOST = Deno.env.get('ALLOW_LOCALHOST_CORS') === '1';
const ALLOWED_ORIGINS = new Set<string>([
  'https://app.precificaiapp.com',
  'https://precificaiapp.com',
  ...(ALLOW_LOCALHOST ? ['http://localhost:8081', 'http://localhost:8084', 'http://localhost:19006'] : []),
]);

function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://app.precificaiapp.com';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
  };
}

const json = (body: unknown, status: number, req: Request) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders(req) },
  });

type Sync =
  | { ok: true; status: string | null; plan: string | null; expires_at: string | null; motivo: string }
  | { ok: false; transitorio: boolean; erro: string };

async function buscarAssinante(userId: string, chave: string): Promise<{ ok: true; subscriber: any } | { ok: false; erro: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), RC_TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      signal: ctrl.signal,
    });
    if (res.status !== 200 && res.status !== 201) {
      return { ok: false, erro: `revenuecat_http_${res.status}` };
    }
    const body = await res.json();
    return { ok: true, subscriber: body?.subscriber ?? null };
  } catch (e) {
    return { ok: false, erro: e instanceof Error && e.name === 'AbortError' ? 'revenuecat_timeout' : 'revenuecat_rede' };
  } finally {
    clearTimeout(t);
  }
}

// deno-lint-ignore no-explicit-any
async function sincronizar(supabase: any, userId: string, chave: string, entitlement: string): Promise<Sync> {
  const rc = await buscarAssinante(userId, chave);
  if (!rc.ok) return { ok: false, transitorio: true, erro: rc.erro };

  const { data: atual, error: errAtual } = await supabase
    .from('subscriptions')
    .select('plan, status, expires_at, asaas_subscription_id, origem')
    .eq('user_id', userId)
    .maybeSingle();
  if (errAtual) return { ok: false, transitorio: true, erro: `db_leitura_${errAtual.code || ''}` };

  const agora = new Date();
  const estado = estadoDaLoja(rc.subscriber, agora, entitlement);
  const decisao = decidirGravacao(userId, atual, estado, agora);

  if (decisao.gravar && decisao.linha) {
    const { error } = await supabase.from('subscriptions').upsert(decisao.linha, { onConflict: 'user_id' });
    if (error) return { ok: false, transitorio: true, erro: `db_gravacao_${error.code || ''}` };
    console.log('[revenuecat-webhook] gravado:', userId, decisao.motivo, decisao.linha.status, decisao.linha.expires_at);
    return {
      ok: true,
      status: decisao.linha.status as string,
      plan: decisao.linha.plan as string,
      expires_at: (decisao.linha.expires_at as string | null) ?? null,
      motivo: decisao.motivo,
    };
  }
  console.log('[revenuecat-webhook] sem gravação:', userId, decisao.motivo);
  return {
    ok: true,
    status: atual?.status ?? null,
    plan: atual?.plan ?? null,
    expires_at: atual?.expires_at ?? null,
    motivo: decisao.motivo,
  };
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405, req);

  const chave = Deno.env.get('REVENUECAT_SECRET_KEY') || '';
  const segredoWebhook = Deno.env.get('REVENUECAT_WEBHOOK_AUTH') || '';
  const entitlement = Deno.env.get('REVENUECAT_ENTITLEMENT') || 'pro';
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );
  const auth = req.headers.get('Authorization') || '';

  try {
    // ---------- a) webhook do RevenueCat ----------
    if (await autorizacaoConfere(auth, segredoWebhook)) {
      if (!chave) {
        console.error('[revenuecat-webhook] REVENUECAT_SECRET_KEY ausente');
        return json({ ok: false }, 500, req);
      }
      const texto = await req.text();
      if (texto.length > MAX_CORPO) return json({ ok: true, skipped: 'corpo_grande' }, 200, req);
      // deno-lint-ignore no-explicit-any
      let corpo: any;
      try { corpo = JSON.parse(texto); } catch { return json({ ok: true, skipped: 'json' }, 200, req); }
      const event = corpo?.event;
      const eventId = typeof event?.id === 'string' ? event.id : null;
      const tipo = typeof event?.type === 'string' ? event.type : '';
      if (!eventId) return json({ ok: true, skipped: 'sem_id' }, 200, req);
      if (tipo === 'TEST') {
        console.log('[revenuecat-webhook] TEST recebido');
        return json({ ok: true, test: true }, 200, req);
      }

      const ids = userIdsDoEvento(event);
      if (ids.length === 0) {
        console.log('[revenuecat-webhook] evento sem usuário do Supabase:', tipo, eventId);
        return json({ ok: true, skipped: 'sem_usuario' }, 200, req);
      }

      const { error: dupErr } = await supabase
        .from('revenuecat_eventos')
        .insert({ id: eventId, tipo, user_id: ids[0] });
      if (dupErr && dupErr.code === '23505') return json({ ok: true, skipped: 'duplicate' }, 200, req);
      if (dupErr) console.warn('[revenuecat-webhook] revenuecat_eventos indisponível:', dupErr.code, dupErr.message);
      const liberarChave = async () => {
        if (!dupErr) await supabase.from('revenuecat_eventos').delete().eq('id', eventId);
      };

      for (const uid of ids) {
        const r = await sincronizar(supabase, uid, chave, entitlement);
        if (!r.ok) {
          console.error('[revenuecat-webhook] falha ao sincronizar:', tipo, uid, r.erro);
          await liberarChave();
          return json({ ok: false }, 500, req);
        }
      }
      return json({ ok: true, event: tipo }, 200, req);
    }

    // ---------- b) app, com o JWT do próprio usuário ----------
    const jwt = auth.replace(/^bearer\s+/i, '').trim();
    if (!jwt || jwt === auth.trim()) return json({ ok: false, error: 'unauthorized' }, 401, req);
    const { data: u, error: uErr } = await supabase.auth.getUser(jwt);
    const userId = u?.user?.id;
    if (uErr || !userId) return json({ ok: false, error: 'unauthorized' }, 401, req);
    if (!chave) {
      console.error('[revenuecat-webhook] REVENUECAT_SECRET_KEY ausente');
      return json({ ok: false, error: 'config' }, 500, req);
    }

    const r = await sincronizar(supabase, userId, chave, entitlement);
    if (!r.ok) {
      console.error('[revenuecat-webhook] falha ao sincronizar (app):', userId, r.erro);
      return json({ ok: false, error: 'tente_de_novo' }, 503, req);
    }
    return json({
      ok: true,
      status: r.status,
      plan: r.plan,
      expires_at: r.expires_at,
      liberado: liberado(r.status, r.expires_at, new Date()),
    }, 200, req);
  } catch (e) {
    console.error('[revenuecat-webhook] erro:', e instanceof Error ? e.message : e);
    return json({ ok: false }, 500, req);
  }
});
