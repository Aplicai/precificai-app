// Supabase Edge Function — send-push (M1-33)
//
// Recebe { user_id, modelo } (usuário) ou { user_id, title, body, data?, channelId? }
// (interno, cron) e despacha via Expo Push API para os tokens registrados em
// `device_tokens` daquele usuário.
//
// Deploy:
//   supabase functions deploy send-push --no-verify-jwt=false
//
// Variáveis de ambiente esperadas:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (auto-injetadas pelo Supabase)
//   SUPABASE_ANON_KEY (auto-injetada — usada para validar JWT do caller)
//   INTERNAL_CRON_TOKEN (opcional — habilita disparos administrativos via header
//     X-Internal-Cron-Token; usado pelo cron de notificações de margem baixa, etc)
//
// Auth (Sessão 28.68 — security hardening C-1):
//   1) Chamadas autenticadas de usuário final: JWT é validado, user_id do payload
//      DEVE bater com o sub do JWT, senão 403.
//   2) Chamadas internas (cron jobs): devem enviar header X-Internal-Cron-Token
//      igual ao secret INTERNAL_CRON_TOKEN. Nesse modo qualquer user_id é aceito
//      e o texto pode ser livre (com teto de tamanho).

import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { segredoConfere } from '../_shared/segredo.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

// === Sessão 28.68 — security hardening (L-2) ===
// CORS whitelist explícita. Antes era 'Access-Control-Allow-Origin: *',
// agora só responde com o Origin se ele estiver na whitelist (senão volta
// o domínio canônico do app — bloqueando requisições de origens não previstas).
// localhost só quando ALLOW_LOCALHOST_CORS=1 (dev); em produção, só os domínios do app.
const ALLOW_LOCALHOST = Deno.env.get('ALLOW_LOCALHOST_CORS') === '1';
const ALLOWED_ORIGINS = new Set<string>([
  'https://app.precificaiapp.com',
  'https://precificaiapp.com',
  ...(ALLOW_LOCALHOST ? ['http://localhost:8081', 'http://localhost:19006'] : []),
]);

// Auditoria de segurança 18/12/2026:
//   - token interno comparado em tempo constante (segredoConfere);
//   - pref_key só da lista PREF_KEYS (antes ia direto para o .select);
//   - chamada de usuário comum NÃO manda texto livre: só um modelo fixo do
//     servidor (MODELOS). Texto livre só na chamada interna (cron), com teto
//     de tamanho;
//   - token Expo cadastrado em mais de uma conta não recebe nada (uma conta
//     não consegue "adotar" o aparelho de outra pessoa e mandar push para ele);
//   - a resposta não devolve o result bruto da Expo nem a mensagem do banco.
const PREF_KEYS = new Set(['estoque_baixo', 'margem_critica', 'resumo_diario']);
const CANAIS = new Set(['default']);
const MAX_TITULO = 80;
const MAX_TEXTO = 240;
const MAX_DATA = 1024; // bytes do JSON de `data`
const MODELOS: Record<string, { title: string; body: string }> = {
  teste: { title: 'Notificações ligadas', body: 'Você vai receber os avisos do Precificaí neste aparelho.' },
};

interface PushPayload {
  user_id: string;
  /** Só na chamada interna (cron). */
  title?: string;
  body?: string;
  /** Chave de MODELOS: obrigatória na chamada de usuário. */
  modelo?: string;
  data?: Record<string, unknown>;
  channelId?: string;
  /** Se true, ignora a preferência do usuário (só na chamada interna). */
  bypass_prefs?: boolean;
  /** Chave da preferência: 'estoque_baixo' | 'margem_critica' | 'resumo_diario'. */
  pref_key?: string;
}

const texto = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405, req);
  }

  let payload: PushPayload;
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400, req);
  }
  if (!payload || typeof payload !== 'object') return json({ error: 'invalid_json' }, 400, req);

  const { user_id } = payload;
  if (!user_id || typeof user_id !== 'string') {
    return json({ error: 'missing_fields' }, 400, req);
  }
  const pref_key = payload.pref_key == null ? null : String(payload.pref_key);
  if (pref_key !== null && !PREF_KEYS.has(pref_key)) {
    return json({ error: 'invalid_pref_key' }, 400, req);
  }
  const channelId = CANAIS.has(String(payload.channelId)) ? String(payload.channelId) : 'default';

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

  // === Sessão 28.68 — security gate (C-1) ===
  // Aceita 1) chamada interna autenticada via X-Internal-Cron-Token (tempo
  // constante; secret vazio = ninguém passa), OU 2) JWT de usuário cujo sub == payload.user_id.
  const isInternal = await segredoConfere(req.headers.get('X-Internal-Cron-Token'), Deno.env.get('INTERNAL_CRON_TOKEN'));

  if (!isInternal) {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader || !SUPABASE_ANON_KEY) {
      return json({ error: 'unauthorized' }, 401, req);
    }
    let authedUserId: string | null = null;
    try {
      const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: u, error: uErr } = await userClient.auth.getUser();
      if (uErr || !u?.user) {
        return json({ error: 'unauthorized' }, 401, req);
      }
      authedUserId = u.user.id;
    } catch {
      return json({ error: 'unauthorized' }, 401, req);
    }
    if (authedUserId !== user_id) {
      return json({ error: 'forbidden' }, 403, req);
    }
  }
  // === fim do security gate ===

  // Texto: usuário comum só com modelo fixo; interno pode mandar texto (com teto).
  let title = '';
  let body = '';
  let data: Record<string, unknown> = {};
  const modelo = payload.modelo ? MODELOS[String(payload.modelo)] : undefined;
  if (modelo) {
    title = modelo.title;
    body = modelo.body;
  } else if (isInternal) {
    title = texto(payload.title, MAX_TITULO);
    body = texto(payload.body, MAX_TEXTO);
    if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
      const bruto = JSON.stringify(payload.data);
      if (bruto.length > MAX_DATA) return json({ error: 'data_too_large' }, 400, req);
      data = payload.data;
    }
  } else {
    return json({ error: 'invalid_modelo' }, 400, req);
  }
  if (!title || !body) return json({ error: 'missing_fields' }, 400, req);
  const bypass_prefs = isInternal && payload.bypass_prefs === true;

  const supa = createClient(SUPABASE_URL, SERVICE_ROLE);

  // 1. Checa preferências (skip se bypass)
  if (!bypass_prefs && pref_key) {
    const { data: prefs } = await supa
      .from('notif_prefs').select(pref_key).eq('user_id', user_id).maybeSingle();
    if (prefs && (prefs as Record<string, unknown>)[pref_key] === false) {
      return json({ skipped: 'user_pref_disabled' }, 200, req);
    }
  }

  // 2. Busca tokens
  const { data: tokensDaConta, error: tokErr } = await supa
    .from('device_tokens').select('expo_push_token, platform').eq('user_id', user_id);
  if (tokErr) {
    console.error('[send-push] tokens', tokErr.message);
    return json({ error: 'erro' }, 500, req);
  }
  if (!tokensDaConta || tokensDaConta.length === 0) return json({ skipped: 'no_tokens' }, 200, req);

  // 2b. O token é do aparelho de quem o cadastrou. Se o mesmo token Expo
  // aparece em OUTRA conta, não manda: não dá para saber de quem é o aparelho.
  const lista = [...new Set(tokensDaConta.map((t) => t.expo_push_token).filter(Boolean))];
  const { data: deOutras, error: outErr } = await supa
    .from('device_tokens').select('expo_push_token').in('expo_push_token', lista).neq('user_id', user_id);
  if (outErr) {
    console.error('[send-push] tokens de outras contas', outErr.message);
    return json({ error: 'erro' }, 500, req);
  }
  const compartilhados = new Set((deOutras ?? []).map((t) => t.expo_push_token));
  if (compartilhados.size) console.warn(JSON.stringify({ ev: 'send-push_token_em_outra_conta', n: compartilhados.size }));
  const tokens = lista.filter((t) => !compartilhados.has(t));
  if (tokens.length === 0) return json({ skipped: 'no_tokens' }, 200, req);

  // 3. Monta mensagens batch p/ Expo Push API
  const messages = tokens.map((to) => ({
    to,
    title, body, data,
    sound: 'default',
    channelId,
    priority: 'high' as const,
  }));

  let result: any = null;
  try {
    const resp = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
    result = await resp.json();
  } catch (e) {
    console.error('[send-push] expo', e instanceof Error ? e.message : e);
    return json({ error: 'envio' }, 502, req);
  }

  // 4. Limpeza: tokens inválidos (DeviceNotRegistered) — remove do DB (só desta conta)
  let falhas = 0;
  if (Array.isArray(result?.data)) {
    const invalidIdx: number[] = [];
    result.data.forEach((r: any, i: number) => {
      if (r?.status === 'error') falhas += 1;
      if (r?.status === 'error' && r.details?.error === 'DeviceNotRegistered') invalidIdx.push(i);
    });
    if (invalidIdx.length) {
      const badTokens = invalidIdx.map((i) => tokens[i]);
      await supa.from('device_tokens').delete().eq('user_id', user_id).in('expo_push_token', badTokens);
    }
  }

  return json({ sent: messages.length - falhas, falhas }, 200, req);
});

function json(obj: unknown, status = 200, req?: Request) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(req) },
  });
}

// Sessão 28.68 (L-2): CORS dinâmico baseado em whitelist.
// Se o Origin não estiver na whitelist (ou for ausente), devolve o domínio
// canônico do app — o browser do atacante não conseguirá ler a resposta.
function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://app.precificaiapp.com';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-internal-cron-token',
    'Vary': 'Origin',
  };
}
