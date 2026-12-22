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
| Ingredientes, Receitas base, Produtos, Embalagens, Combos, Lista de compras: topo da lista | **faixa com dica** (`PreciFaixa`): Precí 44 px + 1 linha + link opcional; minimiza para o rostinho | falando (lembrete) / parada (dica) | `lembrete.*` da tela ou `dica.<tela>` | **novo (22/12)**; em Ingredientes substitui o lembrete acima (mesma fala) |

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

> 22/12/2026: na lista de Ingredientes o lembrete virou a 1ª linha da faixa com dica (ver acima). O texto abaixo é o histórico da fase B.

- A faixa amarela "N ingredientes sem o seu preço" (`PrecosZeradosBanner`) só aparece na lista de Ingredientes e virou fala da Precí. Botão "Ver quais são" liga o filtro "Só estimados" (antes o toque levava para a própria tela). Dispensa por 24 h mantida.
- Não duplica a trilha: as paradas "Conferir preços" e "Ingredientes sem preço" falam na Home; o lembrete fica na tela onde se resolve. Na Home não há outro aviso de preço velho (o import do banner na Home não é usado).

## Faixa com dica no topo das listas (22/12/2026)

Decisão do Erick: a Precí sempre presente nas telas principais, não só na tela vazia. Regras puras em `src/components/preci/faixa.js` (testes em `__tests__/preciFaixa.test.mjs`), componente `src/components/preci/PreciFaixa.js`.

- **Forma:** Precí pequena (44 px, parada: `animar={false}`, a lista re-renderiza muito) + balão compacto com UMA linha (até `MAX_FAIXA` = 72 caracteres com os valores, ~2 linhas num celular de 360 px) + no máximo um link, só quando leva ao conserto. Fica no cabeçalho rolável da lista (celular) ou no topo do conteúdo (computador): nunca por cima de botão ou campo. Largura máxima 720 no computador.
- **Minimizar:** a seta do balão vira o rostinho (`PreciRosto` 32 px); tocar no rostinho reabre. Lembrado **por tela** no aparelho (`preci_faixa_minimizada_<tela>`, AsyncStorage), lido uma vez por sessão (não pisca ao voltar). Não mistura com a minimizada da companheira da Entrada.
- **Quando some** (`faixaVisivel`): carregando, erro de carga ou lista do cache (sem conexão), busca, filtro (categoria, faixa de lucro, "Só estimados"), seleção em massa, tela vazia (o EmptyState já tem a Precí) e outro aviso da Precí na mesma tela.
- **Dica:** varia a cada volta à tela (as abas ficam montadas; a semente muda no foco).

| Tela | Linha (a 1ª que valer) | Link |
|---|---|---|
| Ingredientes | 1. "N ingredientes sem o seu preço" (sem preço ou estimado do kit: `lembrete.precos`) 2. último preço mexido há 30+ dias (`lembrete.preco_velho`, {dias}) 3. `dica.ingredientes` | 1: "Ver quais são" (liga "Só estimados", só se há estimado) · 2: "Subir uma nota" (Importar nota) |
| Produtos | 1. "N produtos com o preço abaixo do certo" (faixa vermelha de lucro, prejuízo incluído) 2. "N produtos sem preço de venda" 3. `dica.produtos`. "Falta a receita" não entra: a lista já tem o chip | "Ver quais são" liga o filtro da faixa de lucro (só com meta de lucro) |
| Receitas base | 1. "N receitas base sem rendimento" 2. "N receitas base com custo zerado" 3. `dica.receitas` | sem link (não há filtro para isso) |
| Embalagens | 1. "N embalagens sem preço" 2. `dica.embalagens` | sem link |
| Combos | 1. "N combos com o preço abaixo do custo dos itens" 2. "N combos sem preço" (com itens) 3. `dica.combos` | sem link |
| Lista de compras | `dica.lista_compras` (no lugar do cartão de explicação; buscando/carregando/erro/sem produto volta o cartão) | sem link |

**Sem empilhar:**
- Ingredientes: o `PrecosZeradosBanner` saiu da tela; a faixa diz a mesma coisa (mesma chave `lembrete.precos`, mesmo botão). A dispensa de 24 h virou o minimizar. O componente ficou sem uso.
- Produtos: com o "Opa, prejuízo!" aberto, a faixa não aparece (`outroAviso`); fechou o alerta, a faixa volta (com "N produtos com o preço abaixo do certo").
- Combos: com o aviso de erro de gravação na tela, a faixa some.

**Fora, de propósito:**
- Delivery (hub): já tem o aviso do plano Pro e um cartão de explicação por aba (com a data das taxas de referência); uma terceira faixa empilharia.
- Relatórios (hub): cada aba é um relatório com os próprios números e telas vazias com a Precí; a dica ali seria ruído.
- Financeiro: é formulário (campos de valor); a faixa ficaria entre campos. A trilha da Home já guia o Financeiro.
- Home: a Precí já guia a trilha.

## Conferido (item 7)

- Balão nunca por cima de campo: companheira só na Entrada (faixa no fluxo / ao lado); o resto é inline.
- Botão do balão com área de toque maior (hitSlop 8).
- Confete da Jornada sem "reduzir movimento": corrigido (os outros já respeitavam).
- `fundoEscuro`: o app é só claro; trilha e cartões já passam; PreciInline agora aceita a prop.
- Acessibilidade: a Precí é `accessible={false}`; o balão lê "Precí: <título> <fala>"; alerta e companheira anunciam (`polite`).
