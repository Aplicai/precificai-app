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
  'relatorio_sem_vendas', 'simulador', 'sem_conexao',
];

export const FALAS = {
  // ── Entrada, parte 1: a receita ──────────────────────────────────────
  // Tour v5 (23/12/2026, #037/#041/#056): toda tela da Entrada tem uma dica
  // útil dela, numa frase só (nada de duas frases curtas separadas por ponto).
  'entrada.receita.inicio': [
    'Oi, eu sou a Precí e vou com você até o seu primeiro preço!',
    'Oi, eu sou a Precí, e com uma pergunta por vez o seu preço sai prontinho.',
    'Oi, eu sou a Precí e vou ajudar você a descobrir quanto cobrar.',
  ],
  'entrada.receita.pedido': [
    'Escreva do seu jeito, tipo brigadeiro de 25 g, que eu monto a receita com preços do mercado.',
    'Escreva o produto com o tamanho, como bolo de 1 kg, que eu monto a receita com as quantidades.',
    'Comece pelo que mais sai e escreva do seu jeito, que eu monto a receita para você.',
  ],
  'entrada.receita.buscando': [
    'Tô montando a receita com os preços do mercado, só um instantinho.',
    'Já já a receita aparece, e depois você ajeita do seu jeito.',
  ],
  'entrada.receita.receita': [
    'Rende é quantos você vende dessa receita, contando em unidade, fatia ou pote.',
    'Tire o que você não usa e ponha o que falta, que a receita fica igual à sua.',
    'Confira as quantidades, que um ovo a mais já muda o custo de cada um.',
  ],
  'entrada.receita.custo': [
    'Sem receita na mão, coloque quanto você gasta para fazer uma fornada.',
    'Um valor aproximado já ajuda, e depois você acerta com calma.',
  ],
  'entrada.receita.rende': [
    'Conte quantos saem dessa receita do jeito que você vende, em unidade, fatia ou pote.',
    'Se você vende por fatia, conte as fatias, e se vende inteiro, rende 1.',
    'Quanto mais rende, menos custa cada um, então conte direitinho.',
  ],
  'entrada.receita.precos': [
    'Coloque o preço que você paga, porque a média do mercado é só um ponto de partida.',
    'Pegue a última nota de compra, que o preço dela deixa a conta igual à sua.',
    'Se não lembrar o preço, deixe a média e confira na próxima compra.',
  ],
  'entrada.receita.receitaPronta': [
    'Receita pronta, e agora vamos ver as contas do mês!',
    'Primeira parte feita, você está indo muito bem!',
    'Agora entram as contas do mês, que quase todo mundo esquece no preço.',
  ],
  // Telas de "como vende" (prato de dividir), "o que vai nele" (produto que
  // a IA não conhece) e "é receita base?" do 1º preço.
  'entrada.receita.comoVende': [
    'Se o cliente leva o prato todo, é inteiro, e se você vende em pedaço, conte as porções.',
    'Na dúvida, pense em como você cobra hoje, pelo prato ou pelo pedaço.',
  ],
  'entrada.receita.descrever': [
    'Conte o que vai nele em poucas palavras, como você falaria para uma cliente.',
    'Só os ingredientes principais já bastam, que eu monto o resto.',
  ],
  'entrada.receita.receitaBase': [
    'Na dúvida, pense no que o cliente leva para casa, porque isso é o produto.',
    'Receita base entra em outros produtos, e produto é o que você vende pronto.',
  ],
  'entrada.receita.geral': [
    'Vamos montar a receita um passo de cada vez, sem pressa.',
    'Tudo aqui dá para mudar depois, então vá no seu ritmo.',
  ],

  // ── Entrada, parte 2: seus custos ────────────────────────────────────
  'entrada.custos.salario': [
    'Seu trabalho também tem preço, então pense quanto quer tirar por mês.',
    'Sem o seu salário no preço, você trabalha de graça.',
    'Pense no que você precisa para viver bem todo mês.',
  ],
  'entrada.custos.local': [
    'Se você faz em casa, eu pulo a parte do aluguel.',
    'Fazer em casa ou num espaço próprio muda as contas do mês.',
  ],
  'entrada.custos.aluguel': [
    'O aluguel entra um pouquinho em cada coisa que você vende.',
    'Se divide o espaço com a casa, coloque só a parte do negócio.',
    'Um valor aproximado do aluguel já serve, e depois você acerta.',
  ],
  'entrada.custos.contas': [
    'Luz, gás e internet entram só na parte que vai para o negócio.',
    'Um valor aproximado das contas já ajuda muito.',
    'Essas contas comem o lucro escondidas, por isso elas entram no preço.',
  ],
  'entrada.custos.mei': [
    'MEI, empresa ou ainda sem CNPJ, tudo bem, é só escolher o seu caso.',
    'Se você é MEI, o boleto do mês entra aqui.',
    'Imposto também sai do preço, então vale escolher com calma.',
  ],
  'entrada.custos.imposto': [
    'Seu contador sabe quanto de imposto sai de cada venda.',
    'Se não souber agora, coloque um valor aproximado e acerte depois.',
  ],
  'entrada.custos.geral': [
    'Agora as contas do mês, que entram um pouquinho em cada preço.',
    'Uma conta de cada vez, sem pressa.',
  ],

  // ── Entrada, parte 3: vendas e lucro ─────────────────────────────────
  'entrada.vendas.faturamento': [
    'Pense num mês comum, nem o melhor nem o pior.',
    'Quanto mais você vende, menos as contas pesam em cada produto.',
    'O que você vende num mês normal divide as contas entre os produtos.',
  ],
  'entrada.vendas.pagamento': [
    'Seus clientes pagam mais no Pix ou no cartão?',
    'O cartão cobra taxa, por isso quero saber como pagam você.',
  ],
  'entrada.vendas.maquininha': [
    'A taxa da maquininha está no app dela ou no extrato.',
    'Se não souber a taxa, deixe a média e confira depois.',
  ],
  'entrada.vendas.perdas': [
    'Sempre se perde um pouco, como massa que gruda ou doce que sobra.',
    'Perda também custa, então coloque o que costuma sobrar ou estragar.',
    'Se quase não perde nada, pode deixar baixinho.',
  ],
  'entrada.vendas.lucro': [
    'O lucro é o que sobra para o negócio crescer.',
    'Lucro não é ganância, é o que deixa o negócio de pé.',
    'Sem lucro, qualquer imprevisto vira aperto.',
  ],
  'entrada.vendas.resultado': [
    'Olha aí o seu primeiro preço, compare com o que você cobra hoje!',
    'Preço pronto, com tudo dentro e nada esquecido!',
    'Conseguimos, esse preço paga tudo e ainda sobra!',
  ],
  // Tour v6 (086): depois de comparar com o que a pessoa cobra hoje.
  'entrada.vendas.resultadoGanha': [
    'Isso aí, cobrando assim você paga tudo e ainda sobra lucro!',
    'Que beleza, o seu preço de hoje já cobre tudo e dá lucro!',
  ],
  'entrada.vendas.resultadoApertado': [
    'Seu preço de hoje está abaixo do certo, e cada venda deixa um pouco de lucro na mesa.',
    'Cobrando assim sobra menos do que devia, vale chegar perto do preço certo.',
  ],
  'entrada.vendas.resultadoPerde': [
    'Opa, cobrando assim você perde em cada venda, e o preço certo resolve isso.',
    'Com esse preço a conta não fecha e você paga para vender, bora acertar?',
  ],
  // Tour v6 (133–135): "Próximo produto", a companheira acompanha também.
  'entrada.receita.proximoPronto': [
    'Receita pronta, e como as contas do mês já estão salvas o preço sai agora!',
    'Pronto, as suas contas já estão aqui, então é só ver o preço!',
  ],
  'entrada.vendas.proximoResultado': [
    'Mais um preço pronto, com tudo dentro e nada esquecido!',
    'Olha aí mais um preço, compare com o que você cobra hoje!',
  ],
  'entrada.vendas.geral': [
    'Falta pouco, agora são as vendas e o lucro!',
    'Reta final, mais umas perguntinhas e o preço sai.',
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
  // Tour v5 (23/12/2026): uma frase só por fala (nada de duas frases curtas
  // separadas por ponto), a Precí pedindo a parada da vez.
  'trilha.primeiro_preco': [
    'Vamos começar pelo seu primeiro preço, que eu vou junto com você?',
    'Escreva o que você mais vende e o preço sai com tudo dentro.',
  ],
  'trilha.faturamento': [
    'Quanto o seu negócio vende num mês normal?',
    'Primeiro as vendas do mês, e um valor aproximado já serve.',
    'Pense num mês comum e me diga quanto entra de vendas.',
  ],
  'trilha.contas': [
    'Agora as contas fixas, aluguel, luz, gás, o que você paga todo mês?',
    'Quais contas chegam todo mês? Coloque só a parte do negócio.',
  ],
  'trilha.salario': [
    'Agora o seu salário, quanto você quer tirar por mês?',
    'Seu trabalho também tem preço, quanto você quer ganhar no mês?',
    'Sem o seu salário no preço você trabalha de graça, quanto vai ser?',
  ],
  'trilha.taxas': [
    'Maquininha, imposto e app de entrega, quanto sai de cada venda?',
    'Seus clientes pagam no cartão? Bora ver as taxas que saem de cada venda.',
  ],
  'trilha.lucro': [
    'Quanto de lucro você quer além do seu salário?',
    'Lucro é o que deixa o negócio de pé, quanto você quer?',
  ],
  'trilha.conferir': [
    'Alguns preços vieram da média do mercado, bora pôr o que você paga?',
    'Pegue a última nota e confira os preços do seu primeiro produto.',
  ],
  'trilha.sem_preco': [
    'Tem ingrediente sem preço e assim o custo fica menor do que é.',
    'Faltam uns preços de ingrediente, vamos completar?',
  ],
  'trilha.cinco_ingredientes': [
    'Cadastre os ingredientes que você mais usa, que o próximo produto sai voando.',
    'Com uns 5 ingredientes cadastrados o resto do cardápio fica bem mais rápido.',
  ],
  'trilha.nota': [
    'Tem uma nota de compra aí? Ela atualiza vários preços de uma vez.',
    'Suba a foto da nota que eu acerto os preços para você.',
  ],
  'trilha.receita_base': [
    'Faz massa, recheio ou calda? Cadastre uma vez e use em tudo.',
    'Receita base é aquela que entra em vários produtos, bora criar a primeira?',
  ],
  'trilha.cardapio': [
    'Tem cardápio? Tire uma foto que eu cadastro seus produtos.',
    'Com a foto do cardápio seus produtos entram todos de uma vez.',
  ],
  'trilha.tres_precos': [
    'Mais preços prontos e sua tabela para o WhatsApp fica completa.',
    'Bora para o próximo produto, que agora vai mais rápido?',
  ],
  'trilha.embalagens': [
    'Caixinha, pote e sacola também entram no preço, bora cadastrar?',
    'Quanto você paga nas embalagens? Eu calculo cada uma.',
  ],
  'trilha.delivery': [
    'Vende por app de entrega? O preço lá precisa cobrir a taxa dele.',
    'No iFood o preço é outro, vamos acertar o seu?',
  ],
  'trilha.whatsapp': [
    'Coloque o nome do negócio e o WhatsApp que a tabela sai com o seu nome.',
    'Sua tabela de preços fica mais bonita com o seu nome nela.',
  ],
  'trilha.combos': [
    'Que tal um combo? Kit bem montado vende mais.',
    'Junte produtos num kit e veja se o preço fecha.',
  ],
  'trilha.lista_compras': [
    'Veja quanto comprar de cada ingrediente e quanto vai gastar.',
    'Com a lista pronta você não esquece nada no mercado.',
  ],
  'trilha.vendas': [
    'Quanto saiu de cada produto no mês passado? Anote comigo.',
    'Anote as vendas do mês que fechou que eu monto o ranking.',
  ],
  'trilha.ranking': [
    'Bora ver qual produto dá mais lucro?',
    'O ranking mostra o que vale empurrar e o que vale rever.',
  ],
  'trilha.fechamento': [
    'Mês novo, bora fechar o mês que passou? São 4 coisinhas.',
    'Dia de fechamento, confira comigo que seus preços ficam certos.',
    'Virou o mês, vamos conferir os números antes de seguir?',
  ],
  'trilha.em_dia': [
    'Tudo em dia e no dia 1º eu volto com o fechamento.',
    'Seu mês está em ordem, bom trabalho!',
  ],
  'trilha.etapa': [
    'Etapa fechada, bora para a próxima?',
    'Isso aí, mais uma etapa pronta!',
  ],
  'trilha.completa': [
    'Tudo em dia e no dia 1º eu volto com o fechamento.',
    'Tudo em dia por aqui, no dia 1º a gente fecha o mês.',
  ],

  // ── Telas vazias ─────────────────────────────────────────────────────
  'vazio.ingredientes': [
    'Comece pelo que você mais usa, tipo farinha, açúcar e ovo.',
    'Cadastre o ingrediente com o preço que você pagou que eu faço as contas.',
    'Pegue a última nota do mercado que fica bem mais rápido.',
  ],
  'vazio.receitas': [
    'Massa, recheio e calda que entram em vários produtos ficam aqui.',
    'Cadastre a receita base uma vez e use em quantos produtos quiser.',
  ],
  'vazio.embalagens': [
    'Caixinha, pote e sacola também entram no preço, viu?',
    'Coloque quanto você paga no pacote que eu calculo cada uma.',
  ],
  'vazio.produtos': [
    'Cadastre o que você vende e eu mostro quanto sobra em cada venda.',
    'Comece pelo produto que mais sai que os outros vão rapidinho.',
  ],

  'vazio.atualizar_precos': [
    'Aqui você troca os preços de tudo de uma vez, mas primeiro cadastre o que você compra.',
    'Cadastre ingredientes e embalagens e volte aqui quando o mercado subir.',
  ],
  'vazio.combos': [
    'Junte produtos num kit, tipo 4 brigadeiros e 2 beijinhos, que kit vende mais.',
    'Que tal montar um combo, que eu mostro se o preço do kit fecha.',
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
    'Se você vende no iFood ou em outro app, ative ele em Plataformas que eu faço a conta.',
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
    'Anote o que entra e o que sai do caixa, é só tocar em Adicionar para começar.',
    'Vendeu ou pagou uma conta, anote aqui que o seu mês fica claro.',
  ],
  'vazio.fornecedores': [
    'Cadastre o mesmo ingrediente com marcas diferentes e eu mostro qual sai mais barato.',
    'Compra a mesma coisa em lugares diferentes? Cadastre as marcas que eu comparo.',
  ],
  'vazio.lista_compras': [
    'Cadastre seus produtos com a receita e eu monto a lista do mercado.',
    'Com a receita dos produtos, eu calculo quanto comprar de cada ingrediente.',
  ],
  // Busca sem resultado (Tour v5, comentário 147): a Precí decepcionada ('ops').
  // Tour v6 (323/324): sem internet a Precí explica (não é erro do servidor).
  'vazio.sem_conexao': [
    'Fiquei sem internet agora, e assim que ela voltar eu mostro tudo aqui de novo.',
    'A internet caiu por aqui, e quando ela voltar é só tentar de novo.',
  ],
  'vazio.busca': [
    'Procurei por tudo e não achei, confira se escreveu certinho ou tente outra palavra.',
    'Não achei nada com esse nome, tente só um pedacinho da palavra.',
  ],
  'vazio.relatorio': [
    'Cadastre seus produtos e eu monto o relatório do negócio.',
    'Cadastre o primeiro produto e o relatório já aparece aqui.',
  ],
  'vazio.relatorio_sem_preco': [
    'Coloque o preço de venda em pelo menos um produto e o relatório aparece.',
    'Com um produto com preço já dá para ver o relatório.',
  ],
  'vazio.relatorio_sem_vendas': [
    'Falta quanto você vende no mês, coloque no Financeiro que o relatório sai.',
    'Me conta no Financeiro quanto você vende por mês e o relatório fecha.',
  ],
  'vazio.simulador': [
    'Coloque preço em um produto e simule: e se o ingrediente subir?',
    'Com um produto com preço, você testa mudanças antes de mexer de verdade.',
  ],

  // ── Fase B: "Opa, prejuízo!" (produto no prejuízo) ──────────────────────────
  // O alvo é o preço, nunca a pessoa. {produto} = nome (até NOME_MAX_FALA).
  'fraco.produto': [
    'Com esse preço, {produto} tá te custando dinheiro, bora acertar?',
    'Cada venda de {produto} sai do seu bolso, esse preço tá baixo!',
    'O preço de {produto} não paga o que custa, vamos subir?',
  ],

  // ── Fase B: lembretes na voz dela ────────────────────────────────────
  // {qtd} = "1 ingrediente" ou "N ingredientes".
  'lembrete.precos': [
    '{qtd} sem o seu preço, coloque quanto você paga.',
    '{qtd} sem o seu preço, comece pelos do que mais vende.',
  ],
  // Faixa com dica (src/components/preci/faixa.js): a linha que sai dos dados
  // da tela. {qtd} = "1 produto"/"N produtos" etc.; {dias} = número de dias.
  'lembrete.preco_velho': [
    'Nenhum preço muda há {dias} dias, bora conferir com a última nota?',
    'Faz {dias} dias que os preços não mudam, o mercado mudou?',
  ],
  'lembrete.produtos_abaixo': [
    '{qtd} com o preço abaixo do certo, bora acertar?',
    '{qtd} com o preço baixo demais e cada venda rende menos.',
  ],
  // Tour v6 (146/218): com produto no prejuízo a faixa não diz só "preço baixo".
  'lembrete.produtos_prejuizo': [
    '{qtd} no prejuízo, cada venda tira dinheiro do caixa.',
    '{qtd} vendendo no prejuízo, bora acertar o preço?',
  ],
  'lembrete.produtos_sem_preco': [
    '{qtd} sem preço de venda e sem ele não dá para ver o lucro.',
    '{qtd} ainda sem preço, coloque que eu mostro quanto sobra.',
  ],
  'lembrete.receitas_sem_rendimento': [
    '{qtd} sem rendimento e sem ele o custo não divide certo.',
    '{qtd} sem rendimento, quanto sai de cada receita?',
  ],
  'lembrete.receitas_sem_custo': [
    '{qtd} com custo zerado, confira os ingredientes.',
    '{qtd} sem custo porque falta ingrediente com preço.',
  ],
  'lembrete.embalagens_sem_preco': [
    '{qtd} sem preço e embalagem também entra no custo.',
    '{qtd} sem preço, coloque quanto você paga no pacote.',
  ],
  'lembrete.combos_abaixo_custo': [
    '{qtd} com o preço abaixo do custo dos itens, bora rever?',
    '{qtd} vendendo por menos do que custa, esse preço tá baixo!',
  ],
  'lembrete.combos_sem_preco': [
    '{qtd} sem preço, coloque o preço do kit que eu faço a conta.',
    '{qtd} ainda sem preço de venda, bora colocar?',
  ],

  // ── Faixa com dica: a dica da tela quando não há nada a resolver ─────
  // 2 a 4 por tela; uma por visita (varia ao voltar para a tela).
  'dica.ingredientes': [
    'Comprou mais caro? Mude o preço aqui e tudo se ajusta.',
    'Coloque o preço do pacote que eu calculo quanto custa cada grama.',
    'Tem nota de compra? Ela atualiza vários preços de uma vez.',
    'Segure um ingrediente para escolher vários de uma vez.',
  ],
  'dica.receitas': [
    'Massa, recheio e calda você cadastra uma vez e usa em vários produtos.',
    'Mudou um ingrediente? A receita base e os produtos se ajustam.',
    'Conte o rendimento do jeito que você usa, em gramas ou unidades.',
  ],
  'dica.produtos': [
    'Toque no produto para ver quanto sobra em cada venda.',
    'Preço em vermelho é prejuízo, toque nele para acertar.',
    'Segure um produto para mudar o preço de vários de uma vez.',
  ],
  'dica.embalagens': [
    'Compra em pacote? Coloque o preço e a quantidade que eu divido.',
    'Até a fita e o adesivo entram no preço, não esqueça deles.',
    'Caixinha, pote e sacola também são custo.',
  ],
  'dica.combos': [
    'Kit bem montado vende mais e eu mostro se o preço fecha.',
    'O cliente gosta de economizar no kit e eu mostro quanto.',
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
const COMPARACAO_FALA = { ganha: 'resultadoGanha', apertado: 'resultadoApertado', perde: 'resultadoPerde' };
const PROXIMO_FALA = { receitaPronta: 'receita.proximoPronto', resultado: 'vendas.proximoResultado' };

/**
 * @param {object} [extra]
 * @param {'completo'|'proximo'} [extra.modo]  próximo produto: falas sem "contas do mês"
 * @param {'ganha'|'apertado'|'perde'|null} [extra.comparacao]  resultado já comparado (086)
 */
export function falaDaEntrada(fase, passo, semente = 0, { modo, comparacao } = {}) {
  if (passo === 'resultado' && COMPARACAO_FALA[comparacao]) return fala(`entrada.vendas.${COMPARACAO_FALA[comparacao]}`, semente);
  if (modo === 'proximo' && PROXIMO_FALA[passo]) return fala(`entrada.${PROXIMO_FALA[passo]}`, semente);
  const chave = `entrada.${fase}.${passo}`;
  return FALAS[chave] ? fala(chave, semente) : fala(`entrada.${fase}.geral`, semente);
}
