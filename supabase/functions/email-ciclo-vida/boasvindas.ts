// E-mails de 1 dia (d1) e 3 dias (d3) depois do cadastro, pela etapa em que a pessoa parou.
// Nessa hora a conta ainda está no teste de 7 dias, com tudo liberado. A Precí se apresenta
// no d1 (é o primeiro e-mail dela) e no d3 lembra de onde a pessoa parou.
// Textos: "você", imperativo, frases curtas, sem travessão, só números que fecham.

import { APP, esc, htmlDica, htmlExemplo, htmlJornada, htmlLista, htmlVideo, montar, par, VIDEO } from './layout.ts';
import type { Estagio, Pose } from './layout.ts';

interface Bloco {
  assunto: string;
  previa: string;
  selo: string;
  titulo: string;
  pose: Pose;
  fala: string;
  corpo: string[];
  cta: string;
  passo: number;
  video?: { t: number; titulo: string };
}

const MONTA = htmlExemplo({
  frase: '<b>Bolo de cenoura</b>',
  resultado: 'O app monta a receita com os ingredientes e um preço médio de mercado. Você confere e deixa igual à sua.',
});

const ETAPAS: Record<Estagio, Bloco> = {
  sem_perfil: {
    assunto: 'Falta 1 minuto para começar no Precificaí',
    previa: 'Conte o que você vende e o app monta a receita com você.',
    selo: 'Passo 1 de 4',
    titulo: 'Falta só 1 minuto para começar',
    pose: 'acena',
    fala: 'Oi, eu sou a Precí! Vou com você até o seu primeiro preço.',
    corpo: [par('Você criou sua conta, mas ainda não contou sobre o seu negócio. Depois disso, é só escrever o nome de um produto que você vende:'), MONTA],
    cta: 'Continuar de onde parei',
    passo: 0,
  },
  sem_ingrediente: {
    assunto: 'Seu primeiro preço começa com 1 produto',
    previa: 'Escreva "bolo de cenoura" e o app monta a receita com você.',
    selo: 'Passo 2 de 4',
    titulo: 'Qual é o seu carro-chefe?',
    pose: 'lista',
    fala: 'Oi, eu sou a Precí! Comece pelo que mais sai: o bolo, a coxinha, a marmita.',
    corpo: [par('Escreva o nome do produto do jeito que você fala, sem fazer conta nenhuma:'), MONTA],
    cta: 'Descobrir meu preço',
    passo: 1,
  },
  kit_sem_preco: {
    assunto: 'Seus ingredientes estão sem preço',
    previa: 'Coloque o preço que você paga e o preço sugerido aparece.',
    selo: 'Passo 2 de 4',
    titulo: 'Seus ingredientes já estão lá. Falta o preço.',
    pose: 'lupa',
    fala: 'Oi, eu sou a Precí! Procurei os preços dos seus ingredientes e não achei nenhum.',
    corpo: [
      par('Sem o preço que você paga, o app não consegue calcular quanto cobrar.'),
      htmlDica('Comece pelos ingredientes do produto que você mais vende. Com o preço deles, o preço sugerido já aparece.'),
    ],
    cta: 'Colocar meus preços',
    passo: 1,
    video: { t: 173, titulo: 'Cadastrando o primeiro ingrediente' },
  },
  sem_produto: {
    assunto: 'Falta pouco: monte seu primeiro produto',
    previa: 'Seus ingredientes já têm preço. Veja o custo e o preço sugerido na hora.',
    selo: 'Passo 3 de 4',
    titulo: 'Agora monte seu primeiro produto',
    pose: 'cozinha',
    fala: 'Oi, eu sou a Precí! Os ingredientes já têm preço. Bora para a receita?',
    corpo: [
      par('Escolha os ingredientes que vão no produto e diga quanto rende. O custo e o preço sugerido aparecem na hora.'),
      htmlDica('Não sabe quanto cobrar? Tudo bem: o app sugere um preço com o seu custo.'),
    ],
    cta: 'Montar meu produto',
    passo: 2,
    video: { t: 211, titulo: 'Montando o produto e vendo o preço sugerido' },
  },
  produto_sem_preco: {
    assunto: 'Seu produto ainda está sem preço',
    previa: 'Um toque em "Usar sugerido" e o preço aparece.',
    selo: 'Passo 4 de 4',
    titulo: 'Seu produto está quase pronto',
    pose: 'dica',
    fala: 'Oi, eu sou a Precí! Falta só o preço de venda. Eu te mostro onde.',
    corpo: [
      par('Abra o produto e toque em <b>Usar sugerido</b>. O preço sai calculado com o seu custo.'),
      htmlDica('O sugerido aparece zerado? Coloque o preço que você paga nos ingredientes dele e o valor aparece.'),
    ],
    cta: 'Ver meus produtos',
    passo: 3,
    video: { t: 211, titulo: 'Montando o produto e vendo o preço sugerido' },
  },
  ativo: {
    assunto: 'Seu primeiro preço está pronto. E agora?',
    previa: 'Três passos para deixar o seu preço ainda mais certo.',
    selo: 'Primeiro preço feito',
    titulo: 'Seu primeiro preço está pronto!',
    pose: 'festa',
    fala: 'Oi, eu sou a Precí! Vi que o seu primeiro preço saiu. Que orgulho!',
    corpo: [
      par('Três passos deixam esse preço ainda mais certo:'),
      htmlLista([
        'Confira as contas do mês no <b>Financeiro</b>: aluguel, luz, o seu salário.',
        'Cadastre os produtos que você <b>mais vende</b>.',
        'Veja no <b>Delivery</b> quanto cobrar em cada aplicativo.',
      ], true),
    ],
    cta: 'Abrir o Precificaí',
    passo: 4,
  },
};

const D3_FALA: Record<Estagio, string> = {
  sem_perfil: 'Guardei o seu lugar. Bora terminar? Falta bem pouquinho.',
  sem_ingrediente: 'Tô esperando você me contar o que vende. O resto a gente faz junto.',
  kit_sem_preco: 'Pega a última nota do mercado e bora preencher. É rapidinho.',
  sem_produto: 'Os ingredientes já estão prontos. Agora é só montar a receita.',
  produto_sem_preco: 'Seu produto tá pronto e sem preço. Bora resolver isso hoje?',
  ativo: 'Um preço já foi! Bora fazer o do segundo que mais sai?',
};

interface Pedido { campanha: string; estagio: Estagio; plano: string; negocio?: string | null; linkSair: string }

/** null = campanha desconhecida (nada sai com texto errado). */
export function montarBoasVindas(p: Pedido): { assunto: string; html: string; texto: string } | null {
  if (p.campanha !== 'd1' && p.campanha !== 'd3') return null;
  const b = ETAPAS[p.estagio] ?? ETAPAS.sem_perfil;
  const nome = (p.negocio || '').trim();
  const ola = par(nome ? `Olá, ${esc(nome)}!` : 'Olá!');
  const link = `${APP}?utm_source=email&utm_medium=email&utm_campaign=${p.campanha}&utm_content=preci`;
  const jornada = b.passo < 4 ? htmlJornada(b.passo) : '';
  const video = b.video ? htmlVideo(`${VIDEO}?t=${b.video.t}`, b.video.titulo, '5 min') : '';
  const comum = { formato: 'passo' as const, selo: b.selo, link, linkSair: p.linkSair };

  if (p.campanha === 'd3' && p.estagio === 'ativo') {
    return montar({
      ...comum,
      assunto: 'Já fez um preço. Qual é o próximo?',
      previa: 'Com os ingredientes no app, o segundo produto sai bem mais rápido.',
      titulo: 'Qual é o próximo preço?',
      pose: 'bora',
      fala: D3_FALA.ativo,
      corpo: ola
        + par('Comece pelos produtos que você mais vende: são eles que pagam as contas do mês. Os ingredientes que já estão no app servem para os próximos.')
        + htmlDica('Em <b>Produtos</b>, crie um produto novo e toque em <b>Montar com IA</b>: o app monta a receita e você confere.'),
      cta: 'Fazer o próximo preço',
    });
  }
  if (p.campanha === 'd3') {
    return montar({
      ...comum,
      assunto: 'Faltou pouco para o seu primeiro preço',
      previa: b.previa,
      titulo: 'Faltou pouco para o seu primeiro preço',
      pose: 'bora',
      fala: D3_FALA[p.estagio] ?? D3_FALA.sem_perfil,
      corpo: ola + jornada + b.corpo.join('') + video,
      cta: b.cta,
    });
  }
  return montar({
    ...comum, assunto: b.assunto, previa: b.previa, titulo: b.titulo, pose: b.pose, fala: b.fala,
    corpo: ola + jornada + b.corpo.join('') + video, cta: b.cta,
  });
}
