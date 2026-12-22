/**
 * Falas da Precí, fase A (guia até o primeiro preço):
 * .specs/plans/preci-no-app.design.md e .specs/plans/mascote-preci.design.md.
 *
 * Contextos: `entrada.<fase>.<passo>` (fase = receita | custos | vendas, os
 * passos de src/screens/onboarding/entradaHelpers.js), `entrada.<fase>.geral`
 * (passo sem fala própria), `jornada.<missao>`, `trilha.<parada>` (trilha da Home,
 * .specs/plans/trilha-home.design.md), `vazio.<tela>`, `comemora.*`,
 * `fraco.*` (fase B: o alerta "Opa, prejuízo!", com {produto}), `lembrete.*`
 * (fase B e faixa com dica: avisos na voz dela, com {qtd}/{dias}) e `dica.<tela>`
 * (faixa com dica no topo das listas, src/components/preci/faixa.js).
 * 2 ou 3 variações cada (dica.*: 2 a 4).
 *
 * Voz: comadre do ramo, "você", frases curtas, sem travessão, sem jargão
 * (nunca CMV, markup, margem). Se tiver escândalo, é contra o preço, nunca
 * contra a pessoa. O "Opa, prejuízo!" é o título do balão de alerta (TITULO_FRACO),
 * nunca vai dentro de uma fala.
 * Regras conferidas em __tests__/preci.test.mjs.
 */

/** Tamanho máximo de uma fala (cabe no balão em 3 linhas no celular). */
export const MAX_BALAO = 96;

/** Título do balão de alerta (fase B). Vermelho só nele. */
export const TITULO_FRACO = 'Opa, prejuízo!';

/** Nome de produto mais longo que isso vai cortado com "…" na fala. */
export const NOME_MAX_FALA = 28;

/**
 * Telas vazias com a Precí (EmptyState comPreci="<tela>"). Fora: telas de
 * pagamento/assinatura, erro técnico (sem conexão), busca sem resultado e
 * filtro vazio (ver .specs/plans/preci-interacoes.md).
 */
export const TELAS_VAZIAS = [
  'ingredientes', 'receitas', 'embalagens', 'produtos',
  'atualizar_precos', 'combos', 'delivery_precos', 'delivery_produtos', 'plataformas', 'comparativo',
  'estoque', 'caixa', 'fornecedores', 'lista_compras', 'relatorio', 'relatorio_sem_preco',
  'relatorio_sem_vendas', 'simulador',
];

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

  // ── Home, trilha (fase A2): a fala da parada da vez ──────────────────
  'trilha.primeiro_preco': [
    'Vamos começar pelo seu primeiro preço? Eu vou junto.',
    'Escreva o que você mais vende e o preço sai com tudo dentro.',
  ],
  'trilha.faturamento': [
    'Quanto o seu negócio vende num mês normal?',
    'Primeiro as vendas do mês. Um valor aproximado já serve.',
    'Pense num mês comum. Quanto entra de vendas?',
  ],
  'trilha.contas': [
    'Agora as contas fixas. Aluguel, luz, gás... O que você paga todo mês?',
    'Quais contas chegam todo mês? Coloque a parte do negócio.',
  ],
  'trilha.salario': [
    'Agora o seu salário. Quanto você quer tirar por mês?',
    'Seu trabalho também tem preço. Quanto você quer ganhar no mês?',
    'Sem o seu salário no preço, você trabalha de graça. Quanto vai ser?',
  ],
  'trilha.taxas': [
    'Maquininha, imposto, app... Quanto sai de cada venda?',
    'Seus clientes pagam no cartão? Bora ver as taxas.',
  ],
  'trilha.lucro': [
    'Quanto de lucro você quer além do seu salário?',
    'Lucro é o que deixa o negócio de pé. Quanto você quer?',
  ],
  'trilha.conferir': [
    'Alguns preços vieram da média do mercado. Bora pôr o que você paga?',
    'Pegue a última nota e confira os preços do seu primeiro produto.',
  ],
  'trilha.sem_preco': [
    'Tem ingrediente sem preço. Assim o custo fica menor do que é.',
    'Faltam uns preços de ingrediente. Vamos completar?',
  ],
  'trilha.nota': [
    'Tem uma nota de compra aí? Ela atualiza vários preços de uma vez.',
    'Suba a foto da nota e eu acerto os preços para você.',
  ],
  'trilha.receita_base': [
    'Faz massa, recheio ou calda? Cadastre uma vez e use em tudo.',
    'Receita base é aquela que entra em vários produtos. Bora criar a primeira?',
  ],
  'trilha.cardapio': [
    'Tem cardápio? Tire uma foto e eu cadastro seus produtos.',
    'Com a foto do cardápio, seus produtos entram todos de uma vez.',
  ],
  'trilha.tres_precos': [
    'Mais preços prontos e sua tabela para o WhatsApp fica completa.',
    'Bora para o próximo produto? Agora vai mais rápido.',
  ],
  'trilha.embalagens': [
    'Caixinha, pote, sacola... Embalagem também entra no preço.',
    'Quanto você paga nas embalagens? Eu calculo cada uma.',
  ],
  'trilha.delivery': [
    'Vende por app de entrega? O preço lá precisa cobrir a taxa.',
    'No iFood o preço é outro. Vamos acertar o seu?',
  ],
  'trilha.whatsapp': [
    'Coloque o nome do negócio e o WhatsApp. A tabela sai com o seu nome.',
    'Sua tabela de preços fica mais bonita com o seu nome nela.',
  ],
  'trilha.combos': [
    'Que tal um combo? Kit bem montado vende mais.',
    'Junte produtos num kit e veja se o preço fecha.',
  ],
  'trilha.lista_compras': [
    'Veja quanto comprar de cada ingrediente e quanto vai gastar.',
    'Com a lista pronta, você não esquece nada no mercado.',
  ],
  'trilha.vendas': [
    'Quanto saiu de cada produto no mês passado? Anote comigo.',
    'Anote as vendas do mês que fechou. Eu monto o ranking.',
  ],
  'trilha.ranking': [
    'Bora ver qual produto dá mais lucro?',
    'O ranking mostra o que vale empurrar e o que vale rever.',
  ],
  'trilha.fechamento': [
    'Mês novo! Bora fechar o mês que passou? São 4 coisinhas.',
    'Dia de fechamento. Confira comigo e seus preços ficam certos.',
    'Virou o mês! Vamos conferir os números antes de seguir?',
  ],
  'trilha.em_dia': [
    'Tudo em dia! No dia 1º eu volto com o fechamento.',
    'Seu mês está em ordem. Bom trabalho!',
  ],
  'trilha.etapa': [
    'Etapa fechada! Bora para a próxima?',
    'Isso aí! Mais uma etapa pronta.',
  ],
  'trilha.completa': [
    'Tudo em dia! No dia 1º eu volto com o fechamento.',
    'Tudo em dia por aqui. No dia 1º a gente fecha o mês.',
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

  'vazio.atualizar_precos': [
    'Aqui você troca os preços de tudo de uma vez. Primeiro cadastre o que você compra.',
    'Cadastre ingredientes e embalagens. Depois é só voltar aqui quando o mercado subir.',
  ],
  'vazio.combos': [
    'Junte produtos num kit, tipo 4 brigadeiros e 2 beijinhos. Kit bem montado vende mais.',
    'Que tal um combo? Eu mostro se o preço do kit fecha.',
  ],
  'vazio.delivery_precos': [
    'Cadastre produtos ou combos e eu mostro o preço certo para cada app de entrega.',
    'Com seus produtos aqui, eu calculo o preço que cobre a taxa do app.',
  ],
  'vazio.delivery_produtos': [
    'Monte um produto só do delivery, com embalagem e extras. Eu calculo o preço.',
    'No delivery vai caixinha, sachê, talher... Monte o produto de entrega aqui.',
  ],
  'vazio.plataformas': [
    'Vende no iFood ou em outro app? Ative ele em Plataformas que eu faço a conta.',
    'Ative pelo menos um app de entrega em Plataformas e eu comparo com o balcão.',
  ],
  'vazio.comparativo': [
    'Cadastre produtos ou combos e eu mostro onde cada venda rende mais.',
    'Com produtos cadastrados, eu comparo o balcão com os apps de entrega.',
  ],
  'vazio.estoque': [
    'Cadastre ingredientes ou embalagens primeiro. Depois você anota as entradas aqui.',
    'Sem ingrediente cadastrado não tem o que entrar no estoque. Bora cadastrar?',
  ],
  'vazio.caixa': [
    'Anote o que entra e o que sai do caixa. Toque em Adicionar para começar.',
    'Vendeu ou pagou uma conta? Anote aqui e o seu mês fica claro.',
  ],
  'vazio.fornecedores': [
    'Cadastre o mesmo ingrediente com marcas diferentes e eu mostro qual sai mais barato.',
    'Compra a mesma coisa em lugares diferentes? Cadastre as marcas que eu comparo.',
  ],
  'vazio.lista_compras': [
    'Cadastre seus produtos com a receita e eu monto a lista do mercado.',
    'Com a receita dos produtos, eu calculo quanto comprar de cada ingrediente.',
  ],
  'vazio.relatorio': [
    'Cadastre seus produtos e eu monto o relatório do negócio.',
    'Ainda sem produto. Cadastre o primeiro e o relatório aparece aqui.',
  ],
  'vazio.relatorio_sem_preco': [
    'Coloque o preço de venda em pelo menos um produto e o relatório aparece.',
    'Falta preço nos produtos. Com um preço já dá para ver o relatório.',
  ],
  'vazio.relatorio_sem_vendas': [
    'Falta quanto você vende no mês. Coloque no Financeiro e o relatório sai.',
    'Quanto você vende por mês? Coloque no Financeiro e o relatório fecha.',
  ],
  'vazio.simulador': [
    'Coloque preço em um produto e simule: e se o ingrediente subir?',
    'Com um produto com preço, você testa mudanças antes de mexer de verdade.',
  ],

  // ── Fase B: "Opa, prejuízo!" (produto no prejuízo) ──────────────────────────
  // O alvo é o preço, nunca a pessoa. {produto} = nome (até NOME_MAX_FALA).
  'fraco.produto': [
    'Com esse preço, {produto} tá te custando dinheiro. Bora acertar?',
    'Cada venda de {produto} sai do seu bolso. Esse preço tá baixo!',
    'O preço de {produto} não paga o que custa. Vamos subir?',
  ],

  // ── Fase B: lembretes na voz dela ────────────────────────────────────
  // {qtd} = "1 ingrediente" ou "N ingredientes".
  'lembrete.precos': [
    '{qtd} sem o seu preço. Coloque quanto você paga.',
    '{qtd} sem o seu preço. Comece pelos do que mais vende.',
  ],
  // Faixa com dica (src/components/preci/faixa.js): a linha que sai dos dados
  // da tela. {qtd} = "1 produto"/"N produtos" etc.; {dias} = número de dias.
  'lembrete.preco_velho': [
    'Nenhum preço muda há {dias} dias. Bora conferir com a última nota?',
    'Faz {dias} dias que os preços não mudam. O mercado mudou?',
  ],
  'lembrete.produtos_abaixo': [
    '{qtd} com o preço abaixo do certo. Bora acertar?',
    '{qtd} com o preço baixo demais. Cada venda rende menos.',
  ],
  'lembrete.produtos_sem_preco': [
    '{qtd} sem preço de venda. Sem ele não dá para ver o lucro.',
    '{qtd} ainda sem preço. Coloque e eu mostro quanto sobra.',
  ],
  'lembrete.receitas_sem_rendimento': [
    '{qtd} sem rendimento. Sem ele o custo não divide certo.',
    '{qtd} sem rendimento. Quanto sai de cada receita?',
  ],
  'lembrete.receitas_sem_custo': [
    '{qtd} com custo zerado. Confira os ingredientes.',
    '{qtd} sem custo. Falta ingrediente com preço.',
  ],
  'lembrete.embalagens_sem_preco': [
    '{qtd} sem preço. Embalagem também entra no custo.',
    '{qtd} sem preço. Coloque quanto você paga no pacote.',
  ],
  'lembrete.combos_abaixo_custo': [
    '{qtd} com o preço abaixo do custo dos itens. Bora rever?',
    '{qtd} vendendo por menos do que custa. Esse preço tá baixo!',
  ],
  'lembrete.combos_sem_preco': [
    '{qtd} sem preço. Coloque o preço do kit e eu faço a conta.',
    '{qtd} ainda sem preço de venda. Bora colocar?',
  ],

  // ── Faixa com dica: a dica da tela quando não há nada a resolver ─────
  // 2 a 4 por tela; uma por visita (varia ao voltar para a tela).
  'dica.ingredientes': [
    'Comprou mais caro? Mude o preço aqui e tudo se ajusta.',
    'Coloque o preço do pacote. Eu calculo quanto custa cada grama.',
    'Tem nota de compra? Ela atualiza vários preços de uma vez.',
    'Segure um ingrediente para escolher vários de uma vez.',
  ],
  'dica.receitas': [
    'Massa, recheio, calda... Cadastre uma vez e use em vários produtos.',
    'Mudou um ingrediente? A receita base e os produtos se ajustam.',
    'Conte o rendimento do jeito que você usa, em gramas ou unidades.',
  ],
  'dica.produtos': [
    'Toque no produto para ver quanto sobra em cada venda.',
    'Preço em vermelho é prejuízo. Toque nele para acertar.',
    'Segure um produto para mudar o preço de vários de uma vez.',
  ],
  'dica.embalagens': [
    'Compra em pacote? Coloque o preço e a quantidade que eu divido.',
    'Até a fita e o adesivo entram no preço. Não esqueça deles.',
    'Caixinha, pote, sacola... Embalagem também é custo.',
  ],
  'dica.combos': [
    'Kit bem montado vende mais. Eu mostro se o preço fecha.',
    'O cliente gosta de economizar no kit. Eu mostro quanto.',
    'Seus combos aparecem também nos preços do delivery.',
  ],
  'dica.lista_compras': [
    'Diga quanto vai produzir e eu monto a lista do mercado.',
    'As receitas base entram na lista, ingrediente por ingrediente.',
    'Gere a lista antes de ir ao mercado e não esqueça nada.',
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

/** Nome cortado para caber na fala ("Bolo de cenoura com cobertu…"). */
export function nomeCurto(nome, max = NOME_MAX_FALA) {
  const t = String(nome == null ? '' : nome).replace(/\s+/g, ' ').trim();
  const curto = t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
  // "25 g" não quebra na linha do balão (fica "25" numa e "g" na outra).
  return curto.replace(/(\d) (?=(g|kg|ml|l|un|cm)\b)/gi, '$1\u00a0');
}

/**
 * Fala com valores: troca {chave} pelo valor (fraco.*, lembrete.*). Falta um
 * valor → '' (nunca mostra "{produto}" cru).
 */
export function falaCom(chave, semente = 0, valores = {}) {
  const t = fala(chave, semente);
  if (!t) return '';
  let faltou = false;
  const r = t.replace(/\{(\w+)\}/g, (_, k) => {
    const v = valores && valores[k];
    if (v == null || String(v).trim() === '') { faltou = true; return ''; }
    return String(v);
  });
  return faltou ? '' : r;
}

/** Fala do passo da Entrada; passo sem fala própria → a genérica da fase. */
export function falaDaEntrada(fase, passo, semente = 0) {
  const chave = `entrada.${fase}.${passo}`;
  return FALAS[chave] ? fala(chave, semente) : fala(`entrada.${fase}.geral`, semente);
}
