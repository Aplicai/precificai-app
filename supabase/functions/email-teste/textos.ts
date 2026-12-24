// Textos dos e-mails do teste grátis de 7 dias (10/12/2026). Puro: roda no
// Node para testes e prévia (__tests__/emailTeste.test.mjs).

import { APP, esc, htmlPreco, montar, par } from '../email-ciclo-vida/layout.ts';

export { APP, esc };

/** reinicio_*: mesmos textos, para quem ganhou 7 dias novos em 23/12 (contados da volta ao app). */
export type Etapa = 'teste_d5' | 'teste_fim' | 'reinicio_d5' | 'reinicio_fim' | 'aviso-teste-2026-12';
const BASE: Partial<Record<Etapa, Etapa>> = { reinicio_d5: 'teste_d5', reinicio_fim: 'teste_fim' };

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
        'Para continuar sem interrupção, assine o Pro: R$ 29,90 por mês ou R$ 299,00 por ano.',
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
        'Para voltar a criar e editar, assine o Pro: R$ 29,90 por mês ou R$ 299,00 por ano.',
      ],
      botao: 'Assinar e voltar a editar',
    };
  }
  return {
    assunto: 'Mudança no Precificaí: 7 dias com tudo liberado',
    linhas: [
      'O Precificaí mudou: em vez do plano Grátis limitado, agora toda conta tem 7 dias com tudo liberado.',
      `A sua conta já está com tudo liberado até ${data}. Aproveite para cadastrar seus produtos e ver o preço certo de cada um.`,
      'Depois disso, a conta fica só para leitura até você assinar o Pro (R$ 29,90 por mês ou R$ 299,00 por ano). Nada do que você cadastrou é apagado.',
    ],
    botao: 'Abrir o Precificaí',
  };
}

export function montarEmailTeste(campanha: Etapa, fim: string, linkSair: string): { assunto: string; html: string; texto: string } {
  const etapa = BASE[campanha] || campanha;
  const c = conteudo(etapa, fim);
  const data = diaMesBrasilia(fim);
  // A Precí fala dos dados da pessoa, nunca do pagamento (.specs/plans/preci-interacoes.md).
  const cab = etapa === 'teste_d5'
    ? { selo: 'Teste grátis', titulo: data ? `Seu teste grátis vai até ${data}` : 'Seu teste grátis acaba em 2 dias', pose: 'lembrete' as const, fala: 'Passei para lembrar, para ninguém ser pego de surpresa.' }
    : etapa === 'teste_fim'
      ? { selo: 'Teste grátis', titulo: 'Seu teste grátis acabou', pose: 'certo' as const, fala: 'Tudo o que você cadastrou está bem guardado. Eu tomo conta.' }
      : { selo: 'Novidade no Precificaí', titulo: '7 dias com tudo liberado', pose: 'presente' as const, fala: 'Tem novidade! Abri todas as portas do app para você.' };
  return montar({
    formato: 'passo', assunto: c.assunto, previa: c.linhas[0], ...cab,
    corpo: [par('Olá!'), ...c.linhas.map((l) => par(esc(l))), etapa === 'aviso-teste-2026-12' ? '' : htmlPreco()].join(''),
    link: `${APP}?utm_source=email&utm_medium=email&utm_campaign=${encodeURIComponent(campanha)}`,
    cta: c.botao, linkSair,
  });
}
