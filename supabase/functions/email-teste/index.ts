// email-teste — e-mails do teste grátis de 7 dias (10/12/2026).
//
// Quem recebe vem de public.email_teste_candidatos(etapa) (migration
// 20261210121000_email_teste.sql): fora quem paga, quem não confirmou o e-mail,
// contas internas e quem pediu para não receber. Cada etapa uma vez por pessoa
// (email_envios). Textos em ./textos.ts.
//
// Chamadas (POST, header x-cron-secret = EMAIL_CRON_SECRET):
//   { automatico: true }                         → teste_* e reinicio_* (pg_cron de hora em
//                                                   hora; só envia entre 9h e 20h de Brasília)
//   { campanha: 'aviso-teste-2026-12' }          → simulação: só a contagem (não envia)
//   { campanha: 'aviso-teste-2026-12', enviar: true, limite: 50 } → envia de verdade
// Descadastro: o link do rodapé usa o mesmo ?sair= do email-ciclo-vida.
//
// Secrets: RESEND_API_KEY, EMAIL_CRON_SECRET, EMAIL_OPTOUT_SECRET.
// Deploy: supabase functions deploy email-teste --no-verify-jwt

import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cotaRestante } from '../_shared/cotaEmail.ts';
import { segredoConfere } from '../_shared/segredo.ts';
import { montarEmailTeste } from './textos.ts';
import type { Etapa } from './textos.ts';

const FROM = 'Precificaí <noreply@precificaiapp.com>';
const REPLY_TO = 'contato@precificaiapp.com';
const SAIR_URL = `${Deno.env.get('SUPABASE_URL')}/functions/v1/email-ciclo-vida`;
const MAX_AUTOMATICO = 40; // por etapa e por execução
const MAX_CAMPANHA = 200;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

function horaBrasilia(): number {
  return Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
}

// Mesma assinatura do email-ciclo-vida (linkSair): HMAC-SHA256, 16 bytes em hex.
// Sem EMAIL_OPTOUT_SECRET não gera link (falha fechada, auditoria 18/12): o
// envio da etapa para antes de mandar qualquer e-mail.
async function linkSair(uid: string): Promise<string> {
  const segredo = Deno.env.get('EMAIL_OPTOUT_SECRET') || '';
  if (!segredo) throw new Error('EMAIL_OPTOUT_SECRET ausente');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(uid));
  const hex = Array.from(new Uint8Array(sig)).slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${SAIR_URL}?sair=${uid}.${hex}`;
}

async function enviarResend(para: string, email: { assunto: string; html: string; texto: string }, sair: string, etapa: string) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM, to: [para], reply_to: REPLY_TO,
      subject: email.assunto, html: email.html, text: email.texto,
      headers: { 'List-Unsubscribe': `<${sair}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      tags: [{ name: 'campanha', value: etapa.replace(/[^a-zA-Z0-9_-]/g, '_') }],
    }),
  });
  const corpo = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${JSON.stringify(corpo).slice(0, 200)}`);
  return corpo?.id as string | undefined;
}

type Candidato = { user_id: string; email: string; teste_ate: string };

// deno-lint-ignore no-explicit-any
async function enviarEtapa(supabase: any, etapa: Etapa, limite: number) {
  const { data, error } = await supabase.rpc('email_teste_candidatos', { p_etapa: etapa });
  if (error) return { etapa, erro: error.message };
  if (!Deno.env.get('EMAIL_OPTOUT_SECRET')) {
    console.error('[email-teste] EMAIL_OPTOUT_SECRET ausente: nada enviado');
    return { etapa, erro: 'EMAIL_OPTOUT_SECRET ausente: nada enviado' };
  }
  const lista = (data || []) as Candidato[];
  let enviados = 0;
  const falhas: string[] = [];
  const cabem = Math.min(limite, await cotaRestante(supabase)); // o resto sai na próxima rodada
  for (const c of lista.slice(0, cabem)) {
    // Reserva antes (unique user_id + campanha impede envio duplo); falhou → libera.
    const { error: errReserva } = await supabase.from('email_envios').insert({ user_id: c.user_id, campanha: etapa });
    if (errReserva) continue;
    try {
      const sair = await linkSair(c.user_id);
      const id = await enviarResend(c.email, montarEmailTeste(etapa, c.teste_ate, sair), sair, etapa);
      if (id) await supabase.from('email_envios').update({ resend_id: id }).eq('user_id', c.user_id).eq('campanha', etapa);
      enviados++;
    } catch (e) {
      await supabase.from('email_envios').delete().eq('user_id', c.user_id).eq('campanha', etapa);
      falhas.push(String((e as Error)?.message || e).slice(0, 160));
    }
    await espera(600); // Resend: no máximo ~2 por segundo
  }
  return { etapa, candidatos: lista.length, cabem, enviados, falhas };
}

serve(async (req) => {
  if (req.method !== 'POST') return new Response('Not found', { status: 404 });
  if (!(await segredoConfere(req.headers.get('x-cron-secret'), Deno.env.get('EMAIL_CRON_SECRET')))) {
    return json({ ok: false, error: 'unauthorized' }, 401);
  }
  const body = await req.json().catch(() => ({}));
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body?.automatico === true) {
    const h = horaBrasilia();
    if (h < 9 || h >= 20) return json({ ok: true, pulado: 'fora do horário', hora: h });
    const relatorio = [];
    for (const etapa of ['teste_fim', 'reinicio_fim', 'teste_d5', 'reinicio_d5'] as Etapa[]) relatorio.push(await enviarEtapa(supabase, etapa, MAX_AUTOMATICO));
    return json({ ok: true, relatorio });
  }

  if (body?.campanha === 'aviso-teste-2026-12') {
    if (body.enviar !== true) {
      const { data, error } = await supabase.rpc('email_teste_candidatos', { p_etapa: body.campanha });
      if (error) return json({ ok: false, error: error.message }, 500);
      return json({ ok: true, simulacao: true, candidatos: (data || []).length });
    }
    const limite = Math.min(Math.max(Number(body.limite) || 50, 1), MAX_CAMPANHA);
    return json({ ok: true, ...(await enviarEtapa(supabase, body.campanha, limite)) });
  }

  return json({ ok: false, error: 'use { automatico: true } ou { campanha: "aviso-teste-2026-12" }' }, 400);
});
