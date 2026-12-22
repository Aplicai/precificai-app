/**
 * Falas da Precí, fase A (guia até o primeiro preço):
 * .specs/plans/preci-no-app.design.md e .specs/plans/mascote-preci.design.md.
 *
 * Contextos: `entrada.<fase>.<passo>` (fase = receita | custos | vendas, os
 * passos de src/screens/onboarding/entradaHelpers.js), `entrada.<fase>.geral`
 * (passo sem fala própria), `jornada.<missao>`, `vazio.<tela>`, `comemora.*`.
 * 2 ou 3 variações cada.
 *
 * Voz: comadre do ramo, "você", frases curtas, sem travessão, sem jargão
 * (nunca CMV, markup, margem). Se tiver escândalo, é contra o preço, nunca
 * contra a pessoa. O "TÔ FRACO" fica para a fase B.
 * Regras conferidas em __tests__/preci.test.mjs.
 */

/** Tamanho máximo de uma fala (cabe no balão em 3 linhas no celular). */
export const MAX_BALAO = 96;

/** Telas vazias com a Precí (EmptyState comPreci="<tela>"). */
export const TELAS_VAZIAS = ['ingredientes', 'receitas', 'embalagens', 'produtos'];

export const FALAS = {
  // ── Entrada, parte 1: a receita ──────────────────────────────────────
  'entrada.receita.inicio': [
    'Oi, eu sou a Precí! Vou com você até o seu primeiro preço.',
    'Oi! Sou a Precí. Uma pergunta por vez e o seu preço sai prontinho.',
    'Oi, eu sou a Precí. Bora descobrir quanto cobrar? É rapidinho.',
  ],
  'entrada.receita.pedido': [
    'Comece pelo que mais sai. O bolo, a coxinha, a marmita...',
    'Escreva do jeito que você fala, tipo "bolo de cenoura". Eu entendo.',
    'Escolha o seu carro chefe. Depois os outros vão mais rápido.',
  ],
  'entrada.receita.buscando': [
    'Tô montando a receita para você. Só um instante.',
    'Já já a receita aparece. Depois você ajeita do seu jeito.',
  ],
  'entrada.receita.receita': [
    'Confira os ingredientes. Tire o que não usa e ponha o que falta.',
    'Cada cozinha tem seu jeito. Deixe essa receita igual à sua.',
    'Viu algo que você não usa? Pode tirar sem dó.',
  ],
  'entrada.receita.custo': [
    'Sem receita na mão? Coloque quanto você gasta para fazer.',
    'Um valor aproximado já ajuda. Depois você acerta.',
  ],
  'entrada.receita.rende': [
    'Quanto sai dessa receita? É isso que divide o custo.',
    'Conte do jeito que você vende: unidade, fatia ou pote.',
    'Quanto mais rende, menos custa cada um.',
  ],
  'entrada.receita.precos': [
    'Coloque o preço que você paga. A média do mercado é só o começo.',
    'Olhe a nota ou lembre do último preço que pagou. Fica certinho.',
    'Não lembra o preço? Deixe a média e confira depois.',
  ],
  'entrada.receita.receitaPronta': [
    'Receita pronta! Agora vamos ver as contas do mês.',
    'Primeira parte feita! Você tá indo muito bem.',
    'Isso! Agora entram as contas, que quase todo mundo esquece.',
  ],
  'entrada.receita.geral': [
    'Vamos montar a receita, um passo de cada vez.',
    'Sem pressa. Tudo aqui dá para mudar depois.',
  ],

  // ── Entrada, parte 2: seus custos ────────────────────────────────────
  'entrada.custos.salario': [
    'Seu trabalho também tem preço. Quanto você quer tirar por mês?',
    'Sem o seu salário no preço, você trabalha de graça.',
    'Pense no que você precisa para viver bem todo mês.',
  ],
  'entrada.custos.local': [
    'Você faz em casa ou tem um espaço? Isso muda as contas.',
    'Se é em casa, eu pulo a parte do aluguel.',
  ],
  'entrada.custos.aluguel': [
    'O aluguel entra um pouquinho em cada coisa que você vende.',
    'Quanto você paga de aluguel no mês? Valor aproximado serve.',
    'Divide o espaço com a casa? Coloque só a parte do negócio.',
  ],
  'entrada.custos.contas': [
    'Luz, gás, internet... Coloque a parte que vai para o negócio.',
    'Não sabe certinho? Um valor aproximado já ajuda muito.',
    'Essas contas comem o lucro escondidas. Bora trazer para a conta.',
  ],
  'entrada.custos.mei': [
    'Paga imposto? MEI, empresa ou ainda sem CNPJ, tudo bem.',
    'Imposto também sai do preço. Escolha o seu caso.',
    'Se é MEI, o boleto do mês entra aqui.',
  ],
  'entrada.custos.imposto': [
    'Quanto de imposto sai de cada venda? Seu contador sabe.',
    'Não sabe agora? Coloque um valor aproximado e acerte depois.',
  ],
  'entrada.custos.geral': [
    'Agora as contas do mês. Cada uma entra um pouquinho no preço.',
    'Uma conta de cada vez, sem pressa.',
  ],

  // ── Entrada, parte 3: vendas e lucro ─────────────────────────────────
  'entrada.vendas.faturamento': [
    'Quanto você vende num mês normal? É isso que divide as contas.',
    'Pense num mês comum, nem o melhor nem o pior.',
    'Quanto mais você vende, menos as contas pesam em cada produto.',
  ],
  'entrada.vendas.pagamento': [
    'Seus clientes pagam mais no Pix ou no cartão?',
    'O cartão cobra taxa. Por isso quero saber como te pagam.',
  ],
  'entrada.vendas.maquininha': [
    'Quanto a maquininha cobra? Tá no app dela ou no extrato.',
    'Não sabe a taxa? Deixe a média e confira depois.',
  ],
  'entrada.vendas.perdas': [
    'Sempre perde um pouco, né? Massa que gruda, doce que não vende.',
    'Perda também custa. Coloque o que costuma sobrar ou estragar.',
    'Se quase não perde nada, pode deixar baixinho.',
  ],
  'entrada.vendas.lucro': [
    'Agora o lucro do negócio. É o que sobra para crescer.',
    'Lucro não é ganância. É o que deixa o negócio de pé.',
    'Sem lucro, qualquer imprevisto vira aperto.',
  ],
  'entrada.vendas.resultado': [
    'Olha aí o seu primeiro preço! Compare com o que você cobra.',
    'Preço pronto, com tudo dentro e nada esquecido!',
    'Conseguimos! Esse preço paga tudo e ainda sobra.',
  ],
  'entrada.vendas.geral': [
    'Falta pouco! Agora as vendas e o lucro.',
    'Reta final. Mais umas perguntinhas e o preço sai.',
  ],

  // ── Home, cartão da próxima missão da Jornada ────────────────────────
  'jornada.entrada': [
    'Bora fazer seu primeiro preço? Eu vou junto, passo a passo.',
    'Escreva o que você vende que eu te ajudo a montar o preço.',
    'Seu primeiro preço sai em poucos minutos. Vamos?',
  ],
  'jornada.tres_precos': [
    'Agora vai mais rápido: as contas do mês já estão aqui.',
    'Mais preços prontos e sua tabela para o WhatsApp fica completa.',
    'Bora para o próximo produto? É só a receita.',
  ],
  'jornada.conferir_precos': [
    'Alguns preços são a média do mercado. Troque pelo que você paga.',
    'Com o preço que você paga de verdade, o seu preço fica exato.',
    'Pegue a última nota de compra e confira comigo?',
  ],
  'jornada.negocio_whatsapp': [
    'Coloque o nome do negócio e o WhatsApp. A tabela sai com o seu nome.',
    'Sua tabela de preços fica mais bonita com o seu nome nela.',
  ],
  'jornada.lista_compras': [
    'Veja quanto comprar de cada ingrediente e quanto vai gastar.',
    'Com a lista pronta, você não esquece nada no mercado.',
  ],

  // ── Telas vazias ─────────────────────────────────────────────────────
  'vazio.ingredientes': [
    'Comece pelo que você mais usa: farinha, açúcar, ovo...',
    'Cadastre o ingrediente com o preço que você pagou. Eu faço as contas.',
    'Pegue a última nota do mercado. Fica mais rápido.',
  ],
  'vazio.receitas': [
    'Massa, recheio, calda... O que entra em vários produtos fica aqui.',
    'Cadastre a receita base uma vez e use em quantos produtos quiser.',
  ],
  'vazio.embalagens': [
    'Caixinha, pote, sacola... Embalagem também entra no preço.',
    'Coloque quanto você paga no pacote. Eu calculo cada uma.',
  ],
  'vazio.produtos': [
    'Cadastre o que você vende e eu mostro quanto sobra em cada venda.',
    'Comece pelo produto que mais sai. Depois os outros vão rapidinho.',
  ],

  // ── Comemorações ─────────────────────────────────────────────────────
  'comemora.missao': [
    'Isso aí! Mais uma missão feita.',
    'Mandou bem! Seu preço tá cada vez mais certo.',
    'Arrasou! Bora para a próxima?',
  ],
  'comemora.varias': [
    'Quanta coisa feita! Você tá voando.',
    'Olha só quanta missão pronta!',
  ],
};

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Uma variação da fala, estável para a mesma semente (a fala não troca a
 * cada render). Chave desconhecida → '' (o componente não desenha balão).
 */
export function fala(chave, semente = 0) {
  const lista = chave ? FALAS[chave] : null;
  if (!lista || !lista.length) return '';
  const n = Number.isFinite(Number(semente)) ? Math.abs(Math.floor(Number(semente))) : 0;
  return lista[(hash(chave) + n) % lista.length];
}

/** Fala do passo da Entrada; passo sem fala própria → a genérica da fase. */
export function falaDaEntrada(fase, passo, semente = 0) {
  const chave = `entrada.${fase}.${passo}`;
  return FALAS[chave] ? fala(chave, semente) : fala(`entrada.${fase}.geral`, semente);
}
