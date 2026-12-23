// Gera os modelos de e-mail do Supabase Auth (confirmação e troca de senha) com a moldura
// dos outros e-mails. Saída: supabase/templates/*.html, para colar em Authentication ›
// Email Templates (ou PATCH /config/auth). Rodar de novo quando a moldura mudar.
//   node scripts/email-auth-modelos.ts
import { writeFileSync } from 'node:fs';
import { COR, FONTE, htmlDica, moldura, par } from '../supabase/functions/email-ciclo-vida/layout.ts';

const APP = 'https://app.precificaiapp.com';
const copiar = (link: string) =>
  `<p style="margin:0;font-family:${FONTE};font-size:13px;line-height:20px;color:${COR.suave};">O botão não abriu? Copie este link e cole no navegador:<br><a href="${link}" style="color:${COR.verde};word-break:break-all;">${link}</a></p>`;

const confirmar = `${APP}/?token_hash={{ .TokenHash }}&type=signup`;
const senha = `${APP}/reset-password?token_hash={{ .TokenHash }}&type=recovery`;
const saida = new URL('../supabase/templates/', import.meta.url);

writeFileSync(new URL('confirmacao.html', saida), moldura({
  formato: 'passo', assunto: 'Confirme seu e-mail para começar no Precificaí',
  previa: 'Um toque e você já entra no app.',
  selo: 'Boas-vindas', titulo: 'Falta só confirmar seu e-mail',
  pose: 'acena', fala: 'Oi, eu sou a Precí! Confirma aí que eu já te espero lá dentro.',
  corpo: par('Sua conta foi criada, com 7 dias de tudo liberado e sem cartão.')
    + par('Toque no botão para confirmar que este e-mail é seu. Você já entra direto no app.'),
  link: confirmar, cta: 'Confirmar e entrar', depois: copiar(confirmar)
    + `<p style="margin:14px 0 0 0;font-family:${FONTE};font-size:13px;line-height:20px;color:${COR.suave};">O link vale por 1 hora. Se vencer, entre no app com seu e-mail e senha e toque em <b>Reenviar e-mail de confirmação</b>.</p>`,
  motivo: 'Não criou essa conta? Pode ignorar este e-mail.',
}));

writeFileSync(new URL('recuperar-senha.html', saida), moldura({
  formato: 'passo', assunto: 'Redefinir sua senha do Precificaí',
  previa: 'Crie uma senha nova. O link vale por 1 hora.',
  selo: 'Sua conta', titulo: 'Crie uma senha nova',
  pose: 'pisca', fala: 'Esqueceu a senha? Acontece. Bora fazer outra.',
  corpo: par('Recebemos um pedido para trocar a senha da sua conta no Precificaí. Toque no botão para criar uma nova.')
    + htmlDica('Não foi você quem pediu? Pode ignorar este e-mail. Sua senha continua a mesma.'),
  link: senha, cta: 'Criar senha nova', depois: copiar(senha)
    + `<p style="margin:14px 0 0 0;font-family:${FONTE};font-size:13px;line-height:20px;color:${COR.suave};">O link vale por 1 hora.</p>`,
  motivo: 'Você recebeu este e-mail porque alguém pediu para trocar a senha desta conta.',
}));
console.log('modelos em supabase/templates/');
