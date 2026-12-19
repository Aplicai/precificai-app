// Sessão 28.7 — Edge Function: envia email com a sugestão do usuário
// para o email configurado em FEEDBACK_TO_EMAIL via Resend.
//
// ENV vars necessárias (configurar no Supabase Dashboard → Functions → Secrets):
//   RESEND_API_KEY     — chave da API Resend (https://resend.com)
//   FEEDBACK_TO_EMAIL  — email destino (ex: contato@precificaiapp.com, que o ImprovMX repassa para o Gmail)
//   FEEDBACK_FROM_EMAIL — remetente verificado no Resend
//
// Se RESEND_API_KEY não estiver setada, a function APENAS confirma que recebeu
// (a sugestão já foi salva na tabela `feedback` pelo client). Nunca falha o
// fluxo do user — o email é "best effort".
//
// Deploy: `supabase functions deploy send-feedback-email`

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Audit A3 — o gateway (`verify_jwt`) aceita a anon key pública como JWT
// válido; a autenticação REAL tem de ser feita aqui (mesmo padrão das
// funções asaas-* / suggest-price). Sem usuário → 401.
const MAX_MENSAGEM = 5000;
const RATE_LIMIT_PER_HOUR = 5;
const _rate = new Map<string, { count: number; resetAt: number }>();
function rateLimited(userId: string): boolean {
  const now = Date.now();
  const cur = _rate.get(userId);
  if (!cur || cur.resetAt < now) {
    _rate.set(userId, { count: 1, resetAt: now + 60 * 60 * 1000 });
    return false;
  }
  cur.count += 1;
  return cur.count > RATE_LIMIT_PER_HOUR;
}

// === Sessão 28.68 — security hardening (L-2) ===
// CORS whitelist explícita. Antes era 'Access-Control-Allow-Origin: *'.
// localhost só quando ALLOW_LOCALHOST_CORS=1 (dev); em produção, só os domínios do app.
const ALLOW_LOCALHOST = Deno.env.get('ALLOW_LOCALHOST_CORS') === '1';
const ALLOWED_ORIGINS = new Set<string>([
  'https://app.precificaiapp.com',
  'https://precificaiapp.com',
  ...(ALLOW_LOCALHOST ? ['http://localhost:8081', 'http://localhost:19006'] : []),
]);

function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://app.precificaiapp.com';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

// Domínio verificado no Resend. Remetente/destino fora dele = configuração
// errada (ex.: onboarding@resend.dev, que só entrega ao dono da conta Resend).
export const REMETENTE_PADRAO = 'Precificaí <noreply@precificaiapp.com>';
export const DESTINO_PADRAO = 'contato@precificaiapp.com';
function enderecoDe(v: string): string {
  const m = String(v || '').match(/<([^>]+)>/);
  return (m ? m[1] : String(v || '')).trim().toLowerCase();
}
export function remetenteSeguro(v?: string | null): string {
  return /@precificaiapp\.com$/.test(enderecoDe(v || '')) ? String(v).trim() : REMETENTE_PADRAO;
}
export function destinoSeguro(v?: string | null): string {
  const e = enderecoDe(v || '');
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && !/resend\.dev$/.test(e) ? e : DESTINO_PADRAO;
}

interface FeedbackPayload {
  mensagem: string;
  user_email?: string;
  nome_negocio?: string;
  segmento?: string;
  app_versao?: string;
  plataforma?: string;
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
    });
  }

  try {
    const authed = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
    );
    const { data: { user } } = await authed.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    if (rateLimited(user.id)) {
      return new Response(JSON.stringify({ error: 'rate_limited' }), {
        status: 429,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const payload = (await req.json()) as FeedbackPayload;
    if (!payload?.mensagem || typeof payload.mensagem !== 'string' || !payload.mensagem.trim()) {
      return new Response(JSON.stringify({ error: 'mensagem é obrigatória' }), {
        status: 400,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    if (payload.mensagem.length > MAX_MENSAGEM) {
      return new Response(JSON.stringify({ error: 'mensagem_too_long' }), {
        status: 400,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    // Remetente SEMPRE do JWT (o body não é confiável).
    payload.user_email = user.email ?? undefined;

    const apiKey = Deno.env.get('RESEND_API_KEY');
    // 18/12/2026: o secret FEEDBACK_FROM_EMAIL estava com o remetente de TESTE
    // do Resend (onboarding@resend.dev), que só entrega para o dono da conta:
    // todo e-mail de suporte era recusado (403) sem ninguém saber. Agora o
    // remetente e o destino só valem se forem do domínio verificado; qualquer
    // outra coisa cai no padrão. Ver remetenteSeguro/destinoSeguro.
    const toEmail = destinoSeguro(Deno.env.get('FEEDBACK_TO_EMAIL'));
    const fromEmail = remetenteSeguro(Deno.env.get('FEEDBACK_FROM_EMAIL'));

    if (!apiKey) {
      // Sem API key — feedback só ficou na tabela. Retorna sucesso "soft".
      return new Response(JSON.stringify({ ok: true, emailSent: false, reason: 'RESEND_API_KEY not configured' }), {
        status: 200,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const userEmail = payload.user_email || 'anônimo';
    const nomeNegocio = payload.nome_negocio || '(sem nome de negócio)';
    const segmento = payload.segmento || '';
    const appVersao = payload.app_versao || '';
    const plataforma = payload.plataforma || '';

    // H54/H56: o "Enviar e-mail" da Ajuda manda tipo 'suporte' (pedido de ajuda, não sugestão).
    const ehSuporte = (payload as { tipo?: unknown }).tipo === 'suporte';
    const subject = `[Precificaí] ${ehSuporte ? 'Suporte' : 'Sugestão'} de ${nomeNegocio}`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #004d47;">${ehSuporte ? 'Novo pedido de suporte' : 'Nova sugestão recebida'}</h2>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
          <tr><td style="padding: 6px 0; color: #6b7280;">De:</td><td style="padding: 6px 0;"><b>${escapeHtml(userEmail)}</b></td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Negócio:</td><td style="padding: 6px 0;">${escapeHtml(nomeNegocio)}</td></tr>
          ${segmento ? `<tr><td style="padding: 6px 0; color: #6b7280;">Segmento:</td><td style="padding: 6px 0;">${escapeHtml(segmento)}</td></tr>` : ''}
          ${plataforma ? `<tr><td style="padding: 6px 0; color: #6b7280;">Plataforma:</td><td style="padding: 6px 0;">${escapeHtml(plataforma)}</td></tr>` : ''}
          ${appVersao ? `<tr><td style="padding: 6px 0; color: #6b7280;">Versão:</td><td style="padding: 6px 0;">${escapeHtml(appVersao)}</td></tr>` : ''}
        </table>
        <div style="background: #f9fafb; padding: 16px; border-radius: 8px; border-left: 4px solid #004d47;">
          <div style="white-space: pre-wrap; color: #111827; line-height: 1.5;">${escapeHtml(payload.mensagem)}</div>
        </div>
        <p style="margin-top: 24px; font-size: 12px; color: #9ca3af;">
          Enviado pela Central de Suporte do app Precificaí.
        </p>
      </div>
    `;

    const text = `${ehSuporte ? 'Novo pedido de suporte' : 'Nova sugestão recebida'}

De: ${userEmail}
Negócio: ${nomeNegocio}
${segmento ? `Segmento: ${segmento}\n` : ''}${plataforma ? `Plataforma: ${plataforma}\n` : ''}${appVersao ? `Versão: ${appVersao}\n` : ''}
---
${payload.mensagem}
---
Enviado pela Central de Suporte do app Precificaí.`;

    // Até 3 tentativas (a 3ª sempre com o remetente/destino padrão), com pausa
    // curta entre elas. Erro de configuração (4xx) ou instabilidade (5xx/rede)
    // não pode fazer o pedido de suporte sumir.
    const tentativas: Array<{ from: string; to: string }> = [
      { from: fromEmail, to: toEmail },
      { from: fromEmail, to: toEmail },
      { from: REMETENTE_PADRAO, to: DESTINO_PADRAO },
    ];
    let data: { id?: string } | null = null;
    let ultimoStatus = 0;
    let ultimoErro = '';
    for (let i = 0; i < tentativas.length && !data; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 600 * i));
      try {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: tentativas[i].from,
            to: [tentativas[i].to],
            reply_to: payload.user_email || undefined,
            subject,
            html,
            text,
          }),
        });
        if (resendRes.ok) {
          data = await resendRes.json();
        } else {
          ultimoStatus = resendRes.status;
          ultimoErro = await resendRes.text();
          console.error('[send-feedback-email] Resend error (tentativa ' + (i + 1) + '):', ultimoStatus, ultimoErro);
        }
      } catch (e) {
        ultimoErro = String(e);
        console.error('[send-feedback-email] Resend fetch error (tentativa ' + (i + 1) + '):', e);
      }
    }

    if (!data) {
      // O app avisa a pessoa (mensagem guardada + e-mail de contato); a linha
      // continua na tabela `feedback`.
      return new Response(JSON.stringify({ ok: false, emailSent: false, resendStatus: ultimoStatus }), {
        status: 502,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: true, emailSent: true, id: data.id }), {
      status: 200,
      headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[send-feedback-email]', e);
    return new Response(JSON.stringify({ error: 'internal' }), {
      status: 500,
      headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
