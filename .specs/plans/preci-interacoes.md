# Precí no app: inventário das interações (22/12/2026, versão da Play Store)

Base: `mascote-preci.design.md`, `preci-no-app.design.md`, `trilha-home.design.md`.
Regras de presença: dentro do conteúdo (nunca cobre botão nem campo); decorativa para o leitor de tela (lê só o balão); "reduzir movimento" = parada e sem confete; fora de pagamento/assinatura e de erro técnico; vermelho só no balão do "Opa, prejuízo!".

## Onde ela aparece

| Tela / momento | Forma | Pose | Chave de fala | Status |
|---|---|---|---|---|
| Entrada (1º preço), cada passo | companheira (base no celular, lado no computador) | por passo (`poseDaEntrada`), pulinho ao somar | `entrada.<fase>.<passo>` | já existia |
| Entrada, receita pronta | companheira + confete | comemorando | `entrada.receita.receitaPronta` | já existia |
| Entrada, 1º preço (resultado) | companheira + confete | comemorando | `entrada.vendas.resultado` | já existia (conferido: a companheira continua até o fim) |
| Home, trilha: parada da vez | inline no mapa + cartão com a fala | acenando (volta), pulando (parada feita), comemorando (etapa) | `trilha.<parada>`, `trilha.etapa` | já existia |
| Home, trilha: parada concluída | junto do mapa | pulando / comemorando | `trilha.etapa` | **novo: confete** (não tinha) |
| Home, fechamento do mês | cartão do fechamento | falando | `trilha.fechamento` | já existia |
| Home, mês em dia | no mapa | parada | `trilha.em_dia` | já existia |
| 2º e 3º preço (ComemoracaoProduto) | comemoração em tela cheia + confete | comemorando (parada se o produto ficou no prejuízo) | (textos próprios da tela) | **novo: a Precí no lugar do selo** |
| Jornada (cartão de missão) | inline | acenando / comemorando + confete | `jornada.<missao>` | existe no código, mas a Home usa só `Jornada linhas soFila` (a trilha substituiu). Confete agora respeita "reduzir movimento" |
| Produtos, produto no prejuízo | **alerta "Opa, prejuízo!"** (cabeçalho da lista) | fraco | `fraco.produto` + título `TITULO_FRACO` | **novo (fase B)** |
| Ingredientes, preços faltando/estimados | lembrete inline (antes faixa amarela) | falando (parada) | `lembrete.precos` | **novo (fase B)** |

## Telas vazias (EmptyState `comPreci`)

| Tela | `comPreci` | Status |
|---|---|---|
| Ingredientes, Receitas base, Embalagens, Produtos | `ingredientes`, `receitas`, `embalagens`, `produtos` | já existia |
| Atualizar preços (sem itens / sem combos) | `atualizar_precos`, `combos` | novo |
| Combos | `combos` | novo |
| Delivery: preços / sem plataforma | `delivery_precos`, `plataformas` | novo |
| Delivery: produtos | `delivery_produtos` | novo |
| Comparativo de canais / sem plataforma | `comparativo`, `plataformas` | novo |
| Entrada de estoque | `estoque` | novo |
| Fluxo de caixa | `caixa` | novo |
| Fornecedores | `fornecedores` | novo |
| Lista de compras | `lista_compras` | novo |
| Relatório (sem produto / sem preço / sem vendas) | `relatorio`, `relatorio_sem_preco`, `relatorio_sem_vendas` | novo |
| Simulador | `simulador` | novo |

**Sem a Precí, de propósito:**
- Busca sem resultado e filtro vazio (todas as listas): o ícone de lupa/filtro já diz tudo; a Precí ali seria ruído a cada letra digitada.
- "Sem conexão agora" (Atualizar preços) e faixas de erro de carga: erro técnico.
- Estados vazios compactos dentro de modais (itens do produto, combo vazio, item de delivery): pouco espaço e a pessoa está no meio do cadastro.
- Paywall, assinatura, plano vencendo, checkout: telas de pagamento.

## "Opa, prejuízo!" (fase B)

- **Regra** (`toFracoAgora` em `src/components/preci/regras.js`): produto com receita, com preço e lucro por venda abaixo de -R$ 0,005 (o mesmo da linha vermelha "Prejuízo de" da lista); mostra o que mais perde. Nunca: já mostrou nesta sessão (flag do módulo), carregando, erro de carga, lista do cache (sem conexão), seleção em massa, busca, filtro, conta só leitura.
- **Onde: lista de Produtos** (cabeçalho rolável, acima dos itens). Por quê lá e não na Home: a Home já tem a Precí guiando a trilha (duas Precís na mesma tela e o alerta brigaria com a parada da vez); em Produtos a pessoa está olhando os preços, sem tarefa aberta, e o produto em vermelho aparece logo abaixo.
- **Botão único**: "Acertar o preço" abre o produto (celular: ficha; computador: edição). X fecha. Some ao sair da tela ou quando o preço deixa de dar prejuízo.
- **Vermelho**: borda e título "Opa, prejuízo!" do balão (`tom="alerta"`, só usado em `PreciToFraco`, conferido em teste).

## Lembrete de atualizar preços (fase B)

- A faixa amarela "N ingredientes sem o seu preço" (`PrecosZeradosBanner`) só aparece na lista de Ingredientes e virou fala da Precí. Botão "Ver quais são" liga o filtro "Só estimados" (antes o toque levava para a própria tela). Dispensa por 24 h mantida.
- Não duplica a trilha: as paradas "Conferir preços" e "Ingredientes sem preço" falam na Home; o lembrete fica na tela onde se resolve. Na Home não há outro aviso de preço velho (o import do banner na Home não é usado).

## Conferido (item 7)

- Balão nunca por cima de campo: companheira só na Entrada (faixa no fluxo / ao lado); o resto é inline.
- Botão do balão com área de toque maior (hitSlop 8).
- Confete da Jornada sem "reduzir movimento": corrigido (os outros já respeitavam).
- `fundoEscuro`: o app é só claro; trilha e cartões já passam; PreciInline agora aceita a prop.
- Acessibilidade: a Precí é `accessible={false}`; o balão lê "Precí: <título> <fala>"; alerta e companheira anunciam (`polite`).
