// Campanha de apresentação da Precí (uma vez por pessoa, em levas pequenas).
// Quem recebe e quantos por dia: public.email_preci_candidatos + LEVAS (index.ts).
// Tudo o que ela promete aqui existe no app: trilha da Início, alerta "Opa, prejuízo!"
// em Produtos, lembrete em Ingredientes e a comemoração dos primeiros preços.

import { APP, COR, esc, FONTE, htmlAcesso, montar, par, preci } from './layout.ts';
import type { Acesso, Pose } from './layout.ts';

export const CAMPANHA_PRECI = 'apresenta-preci';

/** Quantos e-mails saem em cada dia de envio: começa pequeno e só cresce se correr bem. */
export const LEVAS = [15, 25, 40, 50];
/** Teto de todos os nossos e-mails somados no dia (cota do Resend, com folga). */
export const TETO_DIA = 95;

/** Quantos mandar hoje. `diasEnviados` = dias em que a campanha já saiu; `hoje` = total enviado hoje. */
export function tamanhoDaLeva(diasEnviados: number, hoje: number): number {
  return Math.max(0, Math.min(LEVAS[Math.min(diasEnviados, LEVAS.length - 1)], TETO_DIA - hoje));
}

/** Freio: motivo para parar a campanha, ou null. Só conta depois de 15 enviados. */
export function motivoParaParar(r: { enviados: number; devolvidos: number; spam: number; sairam: number }): string | null {
  if (r.spam >= 1) return `${r.spam} marcou como spam`;
  if (r.enviados < 15) return null;
  if (r.devolvidos / r.enviados > 0.05) return `${r.devolvidos} de ${r.enviados} voltaram`;
  if (r.sairam / r.enviados > 0.08) return `${r.sairam} de ${r.enviados} pediram para sair`;
  return null;
}

function linha(pose: Pose, titulo: string, texto: string): string {
  return `<tr>
    <td width="104" align="center" valign="middle" style="padding:8px 14px 8px 0;">${preci(pose, 0.58, 'margin:0 auto;')}</td>
    <td valign="middle" style="padding:8px 0;font-family:${FONTE};font-size:16px;line-height:24px;color:${COR.corpo};"><b style="font-size:18px;color:${COR.verdeEscuro};">${titulo}</b><br>${texto}</td>
  </tr>`;
}

export function montarApresentacao(p: { negocio?: string | null; acesso: Acesso; linkSair: string }) {
  const nome = (p.negocio || '').trim();
  return montar({
    formato: 'passo',
    assunto: 'Oi, eu sou a Precí',
    previa: p.acesso === 'pendente' ? 'E a sua conta ganhou 7 dias com tudo liberado.' : 'A galinha-d\'angola que não deixa você vender no prejuízo.',
    selo: 'Novidade no Precificaí',
    titulo: 'Prazer, eu sou a Precí!',
    pose: 'acena',
    escalaPreci: 1.2,
    fala: 'Vim morar no Precificaí e já tô de olho nos seus preços.',
    corpo: [
      par(nome ? `Olá, ${esc(nome)}!` : 'Olá!'),
      par('Sou uma galinha-d\'angola de cozinha, e meu nome vem de Precificaí. Reparou na minha crista amarela? É o acento do "í" da nossa logo.'),
      par('Agora eu acompanho você dentro do app. É isso que eu faço:'),
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;">
      ${linha('aponta', 'Mostro o próximo passo', 'Na tela Início tem uma trilha. Eu digo o que fazer agora, uma coisa de cada vez.')}
      ${linha('uau', 'Grito "Opa, prejuízo!"', 'Se um produto custa mais do que você cobra, eu não fico quieta.')}
      ${linha('lembrete', 'Lembro dos preços', 'Ingrediente sem o preço que você paga? Eu mostro quais são.')}
      ${linha('trofeu', 'Comemoro com você', 'Cada um dos seus primeiros preços vira festa.')}
      </table>`,
      htmlAcesso(p.acesso),
      par('Agora me conta: <b>o que mais sai aí na sua cozinha?</b> É só responder este e-mail.'),
    ].join(''),
    link: `${APP}?utm_source=email&utm_medium=email&utm_campaign=${CAMPANHA_PRECI}`,
    cta: p.acesso === 'pendente' ? 'Começar meus 7 dias' : 'Conhecer a Precí no app',
    linkSair: p.linkSair,
    convite: false,
  });
}
