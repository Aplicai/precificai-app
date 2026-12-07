// E-mail "o pagamento não passou" (07/12/2026).
//
// Quando uma cobrança vence (PAYMENT_OVERDUE), o asaas-webhook manda à pessoa
// um e-mail do Precificaí com o link da fatura no Asaas, para ela pagar e
// voltar ao plano. O Asaas também manda o aviso dele; este é o nosso, com a
// marca e dizendo que os dados continuam salvos.
//
// Segurança: valor, vencimento e link vêm da API do Asaas (GET /payments/{id}),
// nunca do body do webhook. Se o token do webhook vazasse, um body forjado não
// conseguiria mandar e-mail nosso com link de terceiro. O link só passa se for
// https em asaas.com.
// Melhor esforço: nunca derruba nem atrasa a atualização do plano.
// Secret: RESEND_API_KEY (o mesmo do email-ciclo-vida). Sem ele, não faz nada.

const FROM = 'Precificaí <noreply@precificaiapp.com>';
const REPLY_TO = 'contato@precificaiapp.com';
const APP = 'https://app.precificaiapp.com/';
const FONTE = "'DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const VERDE = '#004d47';
const CORPO = '#3d4a48';
const SUAVE = '#6b7d7b';

const NOME_PLANO: Record<string, string> = { pro: 'Pro', ilimitado: 'Ilimitado' };

/** Só aceita o link da fatura se for https num domínio do Asaas. */
export function linkFaturaSeguro(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    if (u.hostname !== 'asaas.com' && !u.hostname.endsWith('.asaas.com')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function reais(v: number): string {
  return `R$ ${v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/** "2026-12-01" → "01/12". */
export function diaMes(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}` : '';
}

export type DadosCobranca = {
  valor: number;
  plano: string; // pro | ilimitado
  ciclo: string; // mensal | anual
  vencimento: string; // YYYY-MM-DD
  link: string; // fatura no Asaas (já validada)
  cartao: boolean;
};

export function montarEmailCobranca(d: DadosCobranca): { assunto: string; html: string; texto: string } {
  const plano = NOME_PLANO[d.plano] || 'pago';
  const ciclo = d.ciclo === 'anual' ? 'anual' : 'mensal';
  const venc = diaMes(d.vencimento);
  const assunto = d.cartao ? 'O pagamento do Precificaí não passou no cartão' : 'Sua cobrança do Precificaí venceu';

  const linhas = [
    `A cobrança de ${reais(d.valor)} do plano ${plano} (${ciclo})${venc ? `, com vencimento em ${venc},` : ''} não foi paga.`,
    d.cartao
      ? 'No cartão, isso costuma ser cartão vencido, trocado ou sem limite. Pelo link abaixo você paga com o cartão que preferir.'
      : 'Pelo link abaixo você paga e o plano volta na hora.',
    'Seus ingredientes, produtos e preços continuam salvos.',
  ];
  const fim = 'Se já resolveu, pode ignorar este e-mail. Ficou com dúvida? É só responder.';

  const p = (t: string, cor = CORPO, tam = 16) =>
    `<p style="margin:0 0 16px 0;font-family:${FONTE};font-size:${tam}px;line-height:${tam + 10}px;color:${cor};">${t}</p>`;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${assunto}</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f5;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f6f5;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#ffffff;border-radius:12px;">
<tr><td style="padding:28px 28px 8px 28px;">
${p('Oi!', VERDE, 20)}
${linhas.map((l) => p(l)).join('\n')}
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px 0;"><tr><td style="border-radius:8px;background-color:${VERDE};">
<a href="${d.link}" style="display:inline-block;padding:14px 28px;font-family:${FONTE};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;">Pagar e voltar ao ${plano}</a>
</td></tr></table>
${p(fim, SUAVE, 14)}
</td></tr>
<tr><td style="padding:0 28px 24px 28px;">${p(`<a href="${APP}" style="color:${VERDE};">Abrir o Precificaí</a>`, SUAVE, 14)}</td></tr>
</table></td></tr></table></body></html>`;

  const texto = ['Oi!', '', ...linhas, '', `Pagar: ${d.link}`, '', fim, '', `Precificaí: ${APP}`].join('\n');
  return { assunto, html, texto };
}

/**
 * Manda o e-mail da cobrança vencida. Devolve o que aconteceu (para log).
 */
export async function avisarCobrancaVencida(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  args: { userId: string; paymentId: string; apiKey: string; baseUrl: string; plano: string; ciclo: string; cartao: boolean },
): Promise<string> {
  const resendKey = (Deno.env.get('RESEND_API_KEY') || '').trim();
  if (!resendKey) return 'sem_resend';
  try {
    const r = await fetch(`${args.baseUrl}/payments/${encodeURIComponent(args.paymentId)}`, {
      headers: { access_token: args.apiKey, 'User-Agent': 'PrecificaiApp' },
    });
    if (!r.ok) return `asaas_http_${r.status}`;
    const pay = await r.json().catch(() => null);
    if (!pay || pay.id !== args.paymentId) return 'asaas_sem_pagamento';
    if (pay.status !== 'OVERDUE') return `nao_vencida:${pay.status}`;
    if (String(pay.externalReference || '').split('|')[0] !== args.userId) return 'outro_usuario';
    const link = linkFaturaSeguro(pay.invoiceUrl);
    const valor = Number(pay.value);
    if (!link || !Number.isFinite(valor)) return 'sem_link';

    const { data, error } = await supabase.auth.admin.getUserById(args.userId);
    const para = (data?.user?.email || '').trim();
    if (error || !para) return 'sem_email';

    const email = montarEmailCobranca({
      valor, plano: args.plano, ciclo: args.ciclo, vencimento: String(pay.dueDate || ''), link,
      cartao: typeof pay.billingType === 'string' && pay.billingType ? pay.billingType === 'CREDIT_CARD' : args.cartao,
    });
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM, to: [para], reply_to: REPLY_TO, subject: email.assunto, html: email.html, text: email.texto,
        tags: [{ name: 'tipo', value: 'cobranca-vencida' }],
      }),
    });
    if (!res.ok) return `resend_http_${res.status}`;
    return 'enviado';
  } catch (e) {
    return `erro:${String((e as Error)?.message || e).slice(0, 120)}`;
  }
}
