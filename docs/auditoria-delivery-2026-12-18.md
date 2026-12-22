# Auditoria das contas de delivery — Precificaí (18/12/2026)

Código auditado: worktree `wt-ux` (branch atual). Nenhum arquivo do app foi alterado.
Script de conferência: `/private/tmp/claude-501/s/124618717735/scratchpad/delivery-audit/calc.mjs`.
Para rodar: `cd wt-ux && node --import ./__tests__/loader.mjs <script>`.

## Resumo

- **A conta do "mesmo lucro" está certa.** O app e a conta feita à mão dão o mesmo valor, centavo por centavo, em todas as plataformas e nos dois cenários (MEI e Simples).
- **O maior erro está nos padrões de taxa (presets).**
  - iFood: o app grava 27%, mas a página oficial diz 23% no Plano Entrega e 12% no Básico.
  - 99Food: o app grava 22%. O mercado hoje fala em 8,9% ou 10,9%, ou 0% para quem entrou na promoção.
  - Rappi: o app grava 25%. Desde 05/2025 a Rappi anuncia taxa zero.
  - Uber Eats: continua na lista, mas parou de entregar comida de restaurante no Brasil em 03/2022.
  - Keeta e Aiqfome não têm padrão nenhum e são gravadas com 0% de comissão.
- **Erro de conta sério:** "cupom recorrente (R$)" e "frete subsidiado (R$)" são custos **por pedido**, mas o app os soma **em cada unidade** do produto. Num brigadeiro, R$ 5 de frete levam o "mesmo lucro" de R$ 4,34 para cerca de R$ 11,50.
- **Erro na leitura do imposto:** a regra que procura imposto nas despesas casa a palavra "das" (preposição). Uma despesa chamada "Taxa das maquininhas" entra como imposto no delivery. Testado: devolve 0,021.
- **Mensalidade da plataforma não existe no app.** No iFood são R$ 110 ou R$ 150 por mês. Num doce de R$ 3, isso pesa de R$ 0,15 a R$ 0,50 por unidade.

---

## Parte 1 — Taxas do mercado (dezembro de 2026)

| Plataforma / plano | Comissão | Pagamento online | Mensalidade | Quem entrega | Fonte e data |
|---|---|---|---|---|---|
| **iFood Básico** | 12% | 3,2% | R$ 110 por mês, só acima de R$ 1.800 de faturamento no iFood; 1º mês grátis | A loja | **Oficial**: parceiros.ifood.com.br/restaurante/planos (consultado em 18/12/2026, © 2026) |
| **iFood Entrega** | 23% | 3,2% | R$ 150 por mês, mesma regra | Entregadores do iFood | Oficial, mesma página |
| iFood Entrega Flex | 12% na área da loja e 23% na área do iFood | 3,2% | R$ 150 | Misto | foodyos.com/br/blog/taxa-do-ifood-2026 (12/10/2026) |
| **99Food**, novos cadastros | 8,9% com entrega da 99, mais um custo de logística por distância (valor não publicado); 10,9% com entrega própria | cerca de 3,2% | cerca de R$ 150 depois da promoção (estimativa) | 99 ou a loja | donosderestaurante.com.br (25/08/2026, atualizado em 15/10/2026), que cita O Globo (02/2026) e a confirmação da empresa em 07/2026 |
| 99Food, quem assinou até 08/2025 | 0% por 24 meses | cerca de 3,2% | 0 | — | Mesma fonte; a taxa zero acabou para novos cadastros sem anúncio oficial |
| **Keeta** (Meituan) | **Não publicada.** Relatos falam em 2 a 3 pontos abaixo do iFood. Entrega dividida, taxa de distância e taxa mensal, sem valores | Não publicada | Não publicada | Proposta | capturama.com.br (05/10/2026: "nada oficial") e brendi.com.br/comparativo-ifood-99food-keeta. Repasse em cerca de 7 dias, sem antecipação, segundo blogs |
| **Rappi** | Taxa zero desde 05/05/2025, prometida por 3 anos; em troca, ofertas exclusivas no app | Não confirmado | 0 | — | Bloomberg Línea e Meio & Mensagem (05/2025). Há divergência de prazo: 2 anos, 3 anos ou indeterminado |
| Uber Eats | **Parou de entregar comida de restaurante no Brasil em 03/2022.** Desde 2025 a aba Delivery do app Uber mostra o iFood | — | — | — | Freightwaves e Diário do Comércio (2022); newsroom da Uber (05/2025) |
| Aiqfome | Sem dados públicos encontrados | — | — | — | — |

Outros pontos do mercado:

- **Taxa de serviço ao cliente no iFood:** de R$ 0,99 a R$ 2,49, paga pelo cliente e não descontada do restaurante (foodyos, 10/2026). O app faz certo em ignorar.
- **Repasse do iFood:** semanas fechadas de segunda a domingo, pagas na quarta, 4 semanas depois do fechamento no plano padrão. A antecipação tem taxa, cujo percentual não é publicado.
- **Cupons:** os cupons bancados pela loja são definidos por campanha, em valor fixo ou em %, quase sempre **por pedido**. As regras oficiais não foram encontradas.
- **Divergência no pagamento online:** blogs de terceiros (Brendi, Bling 02/2026) dizem 3,5% no Plano Entrega. A página oficial do iFood diz 3,2% nos dois planos.
- **Pedido mínimo:** em 02/2025 a Justiça de Goiás proibiu o iFood de exigir valor mínimo de pedido, com redução gradual. O iFood recorreu. Não confirmei a situação atual.

---

## Parte 2 — Conferência das fórmulas

### Fórmula do app (`calcPrecoMesmoLucroReais`, deliveryPricing.js:304)

```
preço = (custo_delivery × (1 + perdas) + fixo% × preço_balcão + lucro_R$_balcão + cupom_R$ + frete_R$)
        ÷ (1 − comissão − pagamento_online − outros% − imposto%)
```

- Aqui, `custo_delivery` é o custo dos ingredientes mais a embalagem de entrega.
- O lucro no delivery (`calcLucroDeliveryLiquido`, :385) é a conta inversa exata. A janela de simulação, a Visão Geral, a tela Preços do Delivery e o "Quanto cobro" do Hub usam a mesma função, `calcPrecoMesmoLucroDoBalcao` ou `simularPrecoNaPlataforma`.
- **Veredito: a matemática está correta e é a mesma em todas as telas principais.**

Respostas às perguntas sobre a fórmula:

| Pergunta | Veredito |
|---|---|
| O imposto (Simples) incide sobre o preço cheio? | **Sim, e está certo.** No Simples Nacional a receita bruta é o valor total da venda; a comissão do app é despesa, não reduz a base. **MEI** paga o DAS fixo por mês: o certo é lançá-lo em contas do mês, com imposto% = 0, e é assim que o caso de referência faz. |
| O pagamento online incide sobre o total do pedido, com a taxa de entrega? | **Provavelmente sim** ("taxa para pedidos pagos via iFood"). Ninguém publica a base exata. O app não modela a taxa de entrega paga pelo cliente no Plano Básico. Esse frete é receita da loja, sujeita a imposto e aos 3,2%, e serve para pagar o motoboy. O efeito é pequeno e vale **por pedido**. Recomendo explicar no texto, sem criar campo novo. |
| A mensalidade do plano deveria entrar como custo fixo? | **Sim, e hoje não entra em lugar nenhum.** Pôr em "contas do mês" espalha o custo também nos produtos do balcão: com R$ 150, o fixo sobe de 61,05% para 64,8%. O certo é um campo de mensalidade por plataforma, dividido pela quantidade de unidades ou pedidos por mês naquela plataforma. Na prática são R$ 0,15 a R$ 0,50 por doce. |
| A maquininha não entra no delivery? | **Certo para iFood, 99, Keeta e Rappi**, porque o pagamento é online. **Errado para "Site Próprio / WhatsApp"**: lá o cliente paga por Pix, link ou maquininha, e o padrão grava 0%. Por isso o "mesmo lucro" no WhatsApp sai **mais barato que o balcão** (R$ 3,20 contra R$ 3,27). Também vale no Plano Básico quando o cliente paga na entrega com a maquininha da loja. |
| Embalagem de entrega e perdas estão tratadas certo? | Embalagem: sim, entra no custo do delivery e não no lucro do balcão. Mas é **por unidade**: a caixa de 25 brigadeiros precisa ser lançada como 0,04 unidade. Perdas: incidem também sobre a embalagem de entrega, o que exagera um pouco, mas o efeito é desprezível. |
| As contas do mês em R$ do balcão estão certas? | É uma escolha conservadora e coerente: cada unidade carrega o mesmo R$ de custo fixo em qualquer canal. Se o delivery for venda **a mais**, o lucro real de cada venda extra é maior que o mostrado, porque o custo fixo já estaria pago. Vale uma frase explicando na tela. |
| E o sugerido de 15%? | É 15% do **preço do delivery**, com o fixo em R$. Por isso dá mais R$ de lucro que o balcão: R$ 0,74 contra R$ 0,49 no Brigadeiro no iFood. Está correto como "meta". Só confunde se não ficar claro que o mínimo é o "mesmo lucro". |

### Números: o app comparado com a conta certa

Cenário MEI: contas do mês de 61,05% sobre R$ 4.000, maquininha de 2,1% só no balcão, perdas de 5%, lucro de 15%, imposto de 0%.

- Brigadeiro: custo de R$ 0,6796, balcão de R$ 3,27, lucro no balcão de R$ 0,49.
- Beijinho: custo de R$ 0,55, balcão de R$ 2,65, lucro no balcão de R$ 0,40.

A coluna "Manual" é a fórmula acima, feita à parte. Ela bateu com o app em todas as linhas.

**Brigadeiro (balcão R$ 3,27, lucro R$ 0,49)**

| Plataforma | Lucrar o mesmo (app = manual) | Lucro cobrando R$ 3,27 | Sugerido 15% | Lucro no sugerido | Comparativo de Canais (preço / lucro) |
|---|---|---|---|---|---|
| **Padrão do app "iFood" (27% + 3,2%)** | **4,59** | −0,43 | 4,95 | 0,74 | 5,00 / 0,78 |
| iFood Entrega real (23% + 3,2%) | **4,34** | −0,30 | 4,61 | 0,69 | 4,50 / 0,61 |
| iFood Básico real (12% + 3,2%) | **3,78** | +0,06 | 3,88 | 0,58 | 4,00 / 0,68 |
| 99Food, entrega da 99 (8,9% + 3,2%), sem a logística | 3,64 | +0,16 | 3,72 | 0,56 | 4,00 / 0,81 |
| 99Food, entrega própria (10,9% + 3,2%) | 3,73 | +0,10 | 3,82 | 0,57 | 4,00 / 0,73 |
| 99Food ou Rappi com taxa zero (0% + 3,2%) | 3,31 | +0,46 | 3,31 | 0,50 | 3,50 / 0,68 |
| Keeta, estimativa (20% + 3,2%) | 4,17 | −0,20 | 4,38 | 0,66 | 4,50 / 0,75 |
| Padrão do app "Rappi" (25% + 3%) | 4,45 | −0,36 | 4,75 | 0,71 | 5,00 / 0,89 |
| Padrão do app "Site/WhatsApp" (0%) | 3,20 (**menor que o balcão**) | +0,56 | 3,19 | 0,48 | 3,50 / 0,79 |

**Beijinho (balcão R$ 2,65, lucro R$ 0,40)**

| Plataforma | Lucrar o mesmo | Lucro cobrando R$ 2,65 | Sugerido 15% | Lucro no sugerido |
|---|---|---|---|---|
| Padrão do app "iFood" (27%) | 3,72 | −0,35 | 4,01 | 0,60 |
| iFood Entrega real (23%) | **3,52** | −0,24 | 3,73 | 0,56 |
| iFood Básico real (12%) | **3,06** | +0,05 | 3,15 | 0,47 |
| 99Food, entrega da 99 | 2,95 | +0,13 | 3,01 | 0,45 |
| Taxa zero | 2,68 | +0,37 | 2,68 | 0,40 |
| Keeta, estimativa | 3,38 | −0,16 | 3,55 | 0,53 |

O cenário Simples 6% está no script. Lá o lucro no balcão cai para R$ 0,30 no Brigadeiro e o "mesmo lucro" no iFood Entrega fica em R$ 4,43.

O que os números mostram:

- **O padrão de 27% cobra demais.** Quem está no iFood Entrega vê R$ 4,59 em vez de R$ 4,34 no Brigadeiro (+5,8%). Quem está no Básico vê R$ 4,59 em vez de R$ 3,78 (+21%).
- **Custos por pedido, diluídos numa caixa de 25 brigadeiros:**
  - iFood Entrega com caixa de R$ 4 (0,16 por unidade): "mesmo lucro" de R$ 4,57 por unidade, R$ 114 a caixa.
  - 99Food com caixa de R$ 4 e logística estimada de R$ 5 (0,36 por unidade): R$ 4,07 por unidade, R$ 102 a caixa.
  - Lançando os mesmos R$ 5 no campo "frete" do app, o valor entraria em cada unidade: Brigadeiro no iFood Entrega a cerca de R$ 11,50.
- **A tela Comparativo de Canais**, que saiu do menu mas ainda abre por link antigo, usa outra conta: preço do balcão ÷ (1 − taxas), arredondado para cima de R$ 0,50 em R$ 0,50. Por isso mostra R$ 4,50 ou R$ 5,00 e lucros maiores que as outras telas.

---

## Correções recomendadas, por importância

1. **Atualizar os padrões de taxa** — `src/utils/deliveryPlataformasPadrao.js:17-21`
   - iFood → 23% + 3,2%, ou separar "iFood Entrega" (23%) e "iFood Básico" (12%).
   - 99Food → 10,9% ou 8,9% + 3,2%, com aviso de que pode ser 0% para quem entrou na promoção.
   - Rappi → 0% + pagamento online, com aviso de "taxa zero promocional, confirme no seu contrato".
   - Remover "Uber Eats" e incluir Keeta, sem número oficial: deixar em branco e obrigar a pessoa a preencher, ou usar cerca de 20% + 3,2% marcado como estimativa.
   - Mostrar a data da tabela ("taxas de dez/2026, confira no seu contrato").
   - Hoje "iFood Básico" casa com o padrão de 27% pela primeira palavra (`plataformaPadraoPorNome`, :34-41).
2. **Cupom e frete são por pedido, não por unidade**
   - Onde: `deliveryPricing.js:312-316` (mesmo lucro), :393-394 e :415 (lucro), :264-265 (sugerido); rótulos em `DeliveryPlataformasScreen.js:453-466`.
   - Correção: pedir "itens por pedido" ou o ticket médio e dividir. No mínimo, mudar o rótulo para "por unidade vendida" e dar um exemplo.
3. **Regra do imposto casando "das"** — `src/utils/deliveryAdapter.js:80`
   - "Taxa das maquininhas" e "Comissão das vendedoras" viram imposto no delivery, e a maquininha volta a ser cobrada no iFood.
   - Correção: tirar `das` da lista, ou exigir `\bdas\b` só no início do texto ou junto de "simples" ou "mei".
4. **Plataformas desconhecidas entram com 0%** — `deliveryPlataformasPadrao.js:24,48`
   - Ao adicionar Keeta ou Aiqfome, a plataforma aparece como a mais lucrativa.
   - Correção: avisar "preencha a comissão" quando a plataforma não for conhecida, ou bloquear o "Quanto cobro" com comissão em branco. O Hub também lista "Uber Eats" e não lista Keeta (`DeliveryHubScreen.js:113-119`).
5. **Mensalidade da plataforma**: criar o campo "Mensalidade (R$)" em `delivery_config` e um "pedidos ou unidades por mês" para dividir. Enquanto isso não existir, avisar na tela de plataformas que ela não está na conta.
6. **Site Próprio / WhatsApp sem taxa de recebimento** — `deliveryPlataformasPadrao.js:21`
   - Correção: usar como padrão de "pagamento online" a maquininha média do Financeiro (2,1%).
   - Mudar o texto "substitui a maquininha do balcão" (`DeliveryPlataformasScreen.js:419`), que é verdade no app de delivery mas não na venda própria nem no pagamento na entrega do Plano Básico.
7. **Fórmula mostrada nas dicas está desatualizada** — `DeliveryPrecosScreen.js:848` e `:1038`
   - Mostra "÷ (1 − fixos% − …)", mas o fixo agora é em R$ no numerador. Também faltam perdas e embalagem de entrega.
   - Correção: "Sugerido = (lucro do balcão + custo × 1,05 + embalagem de entrega + contas do mês em R$ do balcão + cupom + frete) ÷ (1 − comissão − pagamento online − outros − imposto)".
8. **Comparativo de Canais com outra conta** — `deliveryPricing.js:527`, com `calcPrecoBreakEven` e arredondamento de R$ 0,50
   - Correção: usar `calcPrecoMesmoLucroDoBalcao`, ou apagar a rota, que já está fora do menu (`AppNavigator.js:508`).
9. **Comentários contraditórios**
   - `deliveryPricing.js:258-262` diz "taxaPagamentoOnline desativada", mas a linha 263 a usa.
   - O cabeçalho de `precificacao.js` e o `normalizePlatform` antigo (:54-67) seguem modelos diferentes do canônico.
   - Não muda número, mas engana quem for mexer no código.
10. **Código morto**: `seedData.js:367-375` grava iFood com `taxa_plataforma 0.12` e `comissao_app 0.27` (escala e semântica erradas). `seedDatabase` não é chamado em lugar nenhum: apagar ou corrigir.
11. **Dica opcional:** explicar na tela que a antecipação de repasse tem custo e deve ser lançada em "Outras taxas %", e que os cupons em % de campanha não são modelados (o `descontoPct` foi fixado em 0, `deliveryPricing.js:63`).

---

## O que é incerto

- **Keeta:** nenhuma condição é publicada. O cenário de 20% + 3,2% é estimativa a partir de relatos de "2 a 3 pontos abaixo do iFood".
- **99Food:** 8,9% e 10,9% vêm da imprensa e de blogs (07 a 10/2026), não de uma tabela oficial. O custo de logística por km da entrega da 99 não é publicado. As condições variam por cidade e contrato.
- **Rappi:** a duração e as regras da taxa zero de 2025 têm versões diferentes (2 anos, 3 anos ou indeterminado). Não achei o valor da taxa de pagamento.
- **Aiqfome:** sem dados encontrados.
- **iFood:** a página oficial não diz se a comissão e os 3,2% incidem sobre a taxa de entrega paga pelo cliente. Também não publica a taxa de antecipação nem o pedido mínimo atual. O 3,5% no Plano Entrega aparece só em blogs de terceiros.
- **Imposto:** "imposto sobre o preço cheio" vale para o Simples. Em casos específicos, como o regime de marketplace ou ISS municipal, o contador da pessoa deve confirmar.
- **Datas:** os blogs consultados são de 07 a 12/2026. Só a página do iFood foi lida diretamente no site oficial (18/12/2026).

## Fontes

- iFood (oficial): https://parceiros.ifood.com.br/restaurante/planos
- https://foodyos.com/br/blog/taxa-do-ifood-2026
- https://brendi.com.br/blog/planos-ifood-taxas-2026/
- https://donosderestaurante.com.br/delivery/taxa-zero-da-99food-acabou-quem-entra-agora-ja-paga-comissao/
- https://www.chejefe.com/pt-br/blog/comissao-99food-restaurantes
- https://capturama.com.br/restaurantes/ifood/keeta-para-restaurantes/
- https://brendi.com.br/comparativo-ifood-99food-keeta
- https://www.bloomberglinea.com.br/negocios/guerra-do-delivery-rappi-aposta-em-taxa-zero-e-novo-app-para-ganhar-mercado/
- https://www.meioemensagem.com.br/marketing/taxa-zero-e-beneficios-plano-do-rappi-para-restaurantes
- https://www.freightwaves.com/news/uber-eats-will-no-longer-deliver-for-brazilian-restaurants
- https://www.uber.com/pt-BR/newsroom/uber-e-ifood-anunciam-parceria-no-brasil
- https://www.metropoles.com/negocios/justica-proibe-ifood-de-cobrar-valor-minimo-para-pedidos
