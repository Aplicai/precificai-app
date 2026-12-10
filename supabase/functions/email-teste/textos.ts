// Textos dos e-mails do teste grátis de 7 dias (10/12/2026). Puro: roda no
// Node para testes e prévia (__tests__/emailTeste.test.mjs).

export const APP = 'https://app.precificaiapp.com/';
const FONTE = "'DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const VERDE = '#004d47';
const CORPO = '#3d4a48';
const SUAVE = '#6b7d7b';

export type Etapa = 'teste_d5' | 'teste_fim' | 'aviso-teste-2026-12';

/** Data por extenso curto em Brasília: "18/12". */
export function diaMesBrasilia(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(d);
}

function conteudo(etapa: Etapa, fim: string): { assunto: string; linhas: string[]; botao: string } {
  const data = diaMesBrasilia(fim);
  if (etapa === 'teste_d5') {
    return {
      assunto: 'Seu teste grátis do Precificaí acaba em 2 dias',
      linhas: [
        `Seu teste grátis com tudo liberado vai até ${data}.`,
        'Depois disso, a conta fica só para leitura: você continua vendo seus produtos e preços, mas não cria nem edita nada.',
        'Para continuar sem interrupção, assine o Pro: R$ 29,90 por mês ou R$ 322,90 por ano.',
      ],
      botao: 'Assinar o Pro',
    };
  }
  if (etapa === 'teste_fim') {
    return {
      assunto: 'Seu teste grátis do Precificaí acabou',
      linhas: [
        'Seu teste grátis de 7 dias terminou e a conta agora está só para leitura.',
        'Seus ingredientes, produtos e preços continuam salvos. Você pode consultar tudo quando quiser.',
        'Para voltar a criar e editar, assine o Pro: R$ 29,90 por mês ou R$ 322,90 por ano.',
      ],
      botao: 'Assinar e voltar a editar',
    };
  }
  return {
    assunto: 'Mudança no Precificaí: 7 dias com tudo liberado',
    linhas: [
      'O Precificaí mudou: em vez do plano Grátis limitado, agora toda conta tem 7 dias com tudo liberado.',
      `A sua conta já está com tudo liberado até ${data}. Aproveite para cadastrar seus produtos e ver o preço certo de cada um.`,
      'Depois disso, a conta fica só para leitura até você assinar o Pro (R$ 29,90 por mês ou R$ 322,90 por ano). Nada do que você cadastrou é apagado.',
    ],
    botao: 'Abrir o Precificaí',
  };
}

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function montarEmailTeste(etapa: Etapa, fim: string, linkSair: string): { assunto: string; html: string; texto: string } {
  const c = conteudo(etapa, fim);
  const p = (t: string, cor = CORPO, tam = 16) =>
    `<p style="margin:0 0 16px 0;font-family:${FONTE};font-size:${tam}px;line-height:${tam + 10}px;color:${cor};">${t}</p>`;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(c.assunto)}</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f5;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f6f5;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#ffffff;border-radius:12px;">
<tr><td style="padding:28px 28px 8px 28px;">
${p('Oi!', VERDE, 20)}
${c.linhas.map((l) => p(esc(l))).join('\n')}
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px 0;"><tr><td style="border-radius:8px;background-color:${VERDE};">
<a href="${APP}" style="display:inline-block;padding:14px 28px;font-family:${FONTE};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;">${esc(c.botao)}</a>
</td></tr></table>
${p('Ficou com dúvida? É só responder este e-mail.', SUAVE, 14)}
</td></tr>
<tr><td style="padding:0 28px 24px 28px;">${p(`<a href="${linkSair}" style="color:${SUAVE};">Não quero mais receber e-mails</a>`, SUAVE, 12)}</td></tr>
</table></td></tr></table></body></html>`;
  const texto = ['Oi!', '', ...c.linhas, '', `${c.botao}: ${APP}`, '', 'Ficou com dúvida? É só responder este e-mail.', '', `Não quero mais receber e-mails: ${linkSair}`].join('\n');
  return { assunto: c.assunto, html, texto };
}
