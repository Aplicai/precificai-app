// Textos dos e-mails do teste grátis de 7 dias (10/12/2026). Puro: roda no
// Node para testes e prévia (__tests__/emailTeste.test.mjs).

import { APP, esc, htmlDica, htmlPreco, moldura, par } from '../email-ciclo-vida/layout.ts';

export { APP, esc };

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

export function montarEmailTeste(etapa: Etapa, fim: string, linkSair: string): { assunto: string; html: string; texto: string } {
  const c = conteudo(etapa, fim);
  const data = diaMesBrasilia(fim);
  // Mesma moldura colorida da marca dos e-mails de ciclo de vida (cabeçalho verde, logo, rodapé).
  const cab = etapa === 'teste_d5'
    ? { selo: 'Teste grátis', titulo: data ? `Seu teste grátis vai até ${data}` : 'Seu teste grátis acaba em 2 dias' }
    : etapa === 'teste_fim'
      ? { selo: 'Teste grátis', titulo: 'Seu teste grátis acabou' }
      : { selo: 'Novidade no Precificaí', titulo: '7 dias com tudo liberado' };
  const link = `${APP}?utm_source=email&utm_medium=email&utm_campaign=${encodeURIComponent(etapa)}`;
  const corpo = [
    par('Olá!'),
    ...c.linhas.map((l) => par(esc(l))),
    etapa === 'aviso-teste-2026-12' ? '' : htmlPreco(),
    htmlDica('Ficou com dúvida? É só responder este e-mail que a gente ajuda.'),
  ].join('');
  const html = moldura({
    formato: 'passo', assunto: c.assunto, previa: c.linhas[0], selo: cab.selo, titulo: cab.titulo,
    corpo, link, cta: c.botao, linkSair, icone: etapa === 'aviso-teste-2026-12' ? 'gift' : 'time-hourglass-triangle',
  });
  const texto = ['Olá!', '', ...c.linhas, '', `${c.botao}: ${link}`, '', 'Ficou com dúvida? É só responder este e-mail que a gente ajuda.', '', `Não quero mais receber e-mails: ${linkSair}`].join('\n');
  return { assunto: c.assunto, html, texto };
}
