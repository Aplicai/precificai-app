# Proposta A: "Conversa" (uma pergunta por tela)

Protótipo clicável: `docs/onboarding/proposta-a-conversa.html` (abrir no navegador).

## Objetivo
Levar a pessoa do cadastro ao **primeiro preço certo em menos de 2 minutos**, no dia 1 do teste de 7 dias. Atacar a maior queda do funil (perfil 293 → 1º ingrediente 177): hoje ela cai num formulário longo que pede números que ela não sabe.

**Meta:** quem tem preço próprio em 24 h sobe de 30% (109/363) para 55%.

## Princípios
1. **Uma pergunta por tela.** Pergunta grande, resposta em chips ou num campo só. "Continuar" sempre no polegar.
2. **Nunca uma tela em branco.** A IA monta a receita e sugere os preços. A pessoa **confere**, não digita do zero.
3. **Perguntar só o que muda o 1º preço.** Gastos do mês, nome do negócio e WhatsApp ficam para depois, quando têm um motivo.
4. **Resposta na hora.** Cada resposta ganha uma frase de volta ("Boa! Brigadeiro é campeão de vendas em festa.").
5. **Honestidade.** Toda estimativa aparece como estimativa, com o caminho para trocar.
6. **Zero jargão.** "Custo para fazer", "rende quantos", "lucro". Nunca CMV, markup, margem bruta, rendimento, fator de correção.

## Fluxo, tela a tela
Cadastro igual ao de hoje (Google 1 toque ou e-mail). Barra de progresso: "Passo N de 6".

| # | Tela e copy | Entrada, padrão, validação | Grava no banco |
|---|---|---|---|
| 1 | **"O que você vende?"** Sub: "Em 2 minutos você vai ter seu primeiro preço." Feedback: "Confeitaria! Doce com preço certo vende o ano todo." | 10 chips grandes com ícone (Confeitaria, Salgados, Marmitas, Lanches, Hamburgueria, Pizzaria, Padaria, **Açaí e sorvetes** (novo), Bebidas, Outro). Toque avança sozinho em 0,9 s. "Outro" abre campo de texto. Sem pular (1 toque). | `perfil.segmento` (upsert) |
| 2 | **"Qual doce você quer precificar primeiro?"** (palavra muda pelo ramo: doce, salgado, marmita, lanche...). Feedback: "Boa! Brigadeiro é campeão de vendas em festa." | 6 chips do ramo, todos receitas da biblioteca (Brigadeiro gourmet, Bolo de pote, Brownie, Bolo de chocolate, Trufa, Cento de docinhos) + campo "Outro: digite o nome" (2 a 80 letras). | nada (rascunho local `onb_rascunho` para retomar) |
| 3a | **"Montando sua receita..."** 3 linhas que se completam: "Separando os ingredientes", "Pesando as quantidades", "Buscando preços do mercado". | Automático. Mínimo 1,8 s (dá confiança), máximo 13 s. | nada (IA conta 1 uso só se for chamada) |
| 3b | **"Montei uma receita de brigadeiro gourmet. Parece com a sua?"** Lista: ingrediente + quantidade ("Leite condensado 395 g"). Nota: "Não precisa ser igual. Dá pra ajustar depois." | Botão "Sim, é parecida" ou "Quero mudar algo" (modo edição na mesma tela: tirar, mudar quantidade com − / +, "+ ingrediente"). Mínimo 1 ingrediente. | nada |
| 4 | **"Essa receita rende quantos brigadeiros?"** Dica ao vivo: "Cada um fica com uns 25 g." | Contador grande − / + com o "rende" da receita (22). Atalho por tamanho: chips 15 g, 20 g, 25 g, 30 g (calcula o rende). 1 a 1000. | nada |
| 5 | **"Confira 3 preços. São os que mais pesam no custo."** Cada linha: nome, embalagem ("Lata 395 g"), preço com selo "preço médio" ou "seu preço". Rodapé: "Os outros 3 itens usam o preço médio. Você troca quando quiser." Custo ao vivo: "Custo para fazer 1 brigadeiro: R$ 0,99". | Preço **da embalagem** (como na nota do mercado), não por kg. Teclado numérico, aceita "7,49". Item sem preço médio entra obrigatório nesta lista (máx. 5). Botão "Ver meu preço". | nada |
| 6 | **Celebração: "Seu primeiro preço!"** Confete, preço conta de 0 até "R$ 1,66 por unidade". Abaixo: "Cento: R$ 166,00"; barra "custo para fazer / gastos do mês / seu lucro"; chips "Quanto quer lucrar? 15% · 20% · 30%" (preço muda na hora); nota honesta (abaixo); campo opcional "Você cobra quanto hoje?" com comparação. CTA: **"Fazer o 2º preço (15 s)"**, link "Ir para o início". | Lucro padrão 15% (o de hoje), visível e trocável. | `salvarPrecoMontado`: `configuracao` (lucro, só se vazia), `faturamento_mensal`/`despesas_fixas`/`despesas_variaveis` via `garantirFinanceiro` com a estimativa marcada, `materias_primas` (5, com o pacote: `quantidade_bruta` 395, `valor_pago` 7,49), `embalagens` (1), `produtos` (1, `rendimento_unidades` 22, `preco_venda`), `produto_ingredientes` (5), `produto_embalagens` (1). Trocar lucro: `UPDATE configuracao` + `produtos.preco_venda`. |
| 7 | **Início com a "escada"**: "Preço 1 de 3" e 3 missões. | | |

**Nota honesta da tela 6:** "Usei uma estimativa para os gastos do mês (gás, luz, internet): 25% do que você vende. Coloque os seus em 1 minuto e o preço fica exato."

## Gamificação
- **Progresso:** barra de 6 segmentos + "Passo N de 6". O passo 3 (IA) anda sozinho, então a pessoa sente que "pulou" um passo.
- **Micro-feedback:** bolha do Precificaí depois de cada resposta (frases por ramo e por produto em `onboardingConversa.js`). Nada de "Parabéns!" genérico.
- **Celebração:** confete (canvas no web, ~40 `Animated.View` com `useNativeDriver` no Android), contagem do preço, selo "Seu primeiro preço!". Uma vez só por conta.
- **Depois do 1º preço, escada de 3 (já existe em `escadaPrecos.js`):** 2º e 3º preço reaproveitam os preços já confirmados (2º preço ≈ 3 toques). O 3º libera a **tabela de preços para o WhatsApp**, e só aí perguntamos o nome do negócio ("vai no topo da tabela").
- **Missões no Início** (uma lista só, substitui as 5 listas de passos de hoje): 1) Primeiro preço ✓; 2) Ajustar gastos do mês (1 min, "deixa o preço exato", abre o wizard de `wizardSteps.js`); 3) Mais 2 preços → tabela no WhatsApp.

## IA e plano B
- **Biblioteca primeiro:** os chips da tela 2 são receitas de `receitasSugeridas.js`. Caminho feliz = 0 chamadas de IA, instantâneo, funciona offline.
- **IA só para "Outro":** `buscarSugestao` → edge function `montar-receita` (Gemini, 10/dia por conta, prazo 13 s). A IA não dá preço: preços vêm da conta ou de `precoMedio` (`marketPrices.js`).
- **Falhou ou bateu limite:** 1) receita parecida do mesmo ramo: "Não consegui montar do zero. Usei uma receita parecida: Brigadeiro tradicional. Confira."; 2) lista do ramo em chips: "Toque nos ingredientes que você usa."; 3) saída de emergência: "Já sei quanto gasto na receita" → um campo "R$" (o caminho rápido de hoje, ingrediente "Receita do X").
- **Escolha dos 3 preços:** ordenar itens por custo na receita, pegar os 3 maiores (no brigadeiro, 73% do custo) + qualquer item sem preço médio.

## Teste de 7 dias (com leveza)
- Nada de teste no fluxo até o preço. Na tela 6, uma pílula discreta: "Teste grátis: 7 dias com tudo liberado".
- No Início: "Dia 1 de 7" ao lado do nome (de `acesso.js`, `diasRestantes`).
- Tranquilizar: "Depois dos 7 dias, seus preços continuam aqui para consultar." Aviso de assinatura só a partir do dia 5 (Início + e-mail da régua).

## O que sai ou fica para depois
| Hoje | Agora |
|---|---|
| "Gasto por mês" e "Vendo por mês" obrigatórios | Estimativa de 25% marcada + missão 2 |
| Lucro de 15% escondido | Visível e trocável na tela 6 |
| Nome do negócio na tela de perfil | Pedido no 3º preço (tabela WhatsApp) |
| WhatsApp na tela "Preço salvo" (competia com 3 CTAs) | Folha única ao sair da tela 6 ou depois do 2º preço: "Quer um lembrete amanhã no WhatsApp?" |
| Vídeo / tour | Fora do caminho; "Como funciona (2 min)" no Início |
| "Quanto cobra hoje" no formulário | Opcional, depois do preço, como comparação |
| Flags no aparelho (`perfil_setup_visto`, `preco_rapido_visto`) | Rota pelo banco: tem produto com preço → Início; senão, Conversa (retoma do rascunho) |
| "Abrir no Chrome" (Instagram) como CTA | Faixa no topo depois do preço (lógica atual) |

## Toques até o 1º preço
| | Toques | Números digitados obrigatórios |
|---|---|---|
| Hoje (caminho mais curto) | ≈ 8 | 5 |
| Conversa (aceitando as sugestões) | **5** (ramo, produto, "Sim, é parecida", "Continuar", "Ver meu preço") | **0** (típico: 1 a 3 preços editados) |
| 2º preço | ≈ 3 | 0 |

## Plano de implementação
**Criar**
- `src/screens/OnboardingConversaScreen.js`: uma tela com passos internos (mesmo padrão do wizard do Financeiro).
- `src/components/onboarding/` → `PerguntaLayout.js` (topo com progresso + pergunta + CTA fixo), `ChipsGrandes.js`, `BolhaFeedback.js`, `Confete.js` (sem dependência nova).
- `src/utils/onboardingConversa.js` (puro): passos, frases de feedback, `itensParaConfirmar(itens, 3)`, `rendePorTamanho(g)`, `gramasPorUnidade`, rótulo do progresso. Teste `__tests__/onboardingConversa.test.mjs`.
- `src/data/produtosPorRamo.js`: 6 chips por ramo, todos com receita na biblioteca.

**Mudar**
- `perfilSetup.js` (+ "Açaí e sorvetes"), `initialRoute.js` / `rotaInicialDoPerfil` (rota pelo banco), `AppNavigator.js` + `WebHeader.ROUTE_TITLES`.
- `montarReceitaService.salvarPrecoMontado`: aceitar pacote (`qtdPacote`, `precoPacote`) e `estimativa: true`.
- `precoRapidoService.garantirFinanceiro`: descrição "Estimativa do Precificaí (ajuste)" + flag de estimativa.
- `HomeScreen.js` (missões + escada + "Dia N de 7"), `FinanceiroConfigScreen.js` (faixa "Esses números são uma estimativa").
- `PrimeiroPrecoScreen.js` / `PrecoRapidoScreen.js`: saem do 1º acesso (ficam para "próximo preço" e contas antigas).

**Reusar:** `buscarSugestao`, `salvarPrecoMontado`, `calcularPrecoRapido`, `custoLinha`/`precoMedio`, `sugestoesDeProduto`, `SEGMENTOS_SETUP`, `escadaPrecos.js`, `wizardSteps.js`, `acesso.js`, `trackEvent`, `keyboardInset.js`.

**Esforço:** ≈ 5 dias (utils + testes 1; tela e componentes 2; rota, Início e Financeiro 1; QA web + Android e eventos 1). Lançar com flag 50/50 só para cadastros novos; eventos por passo (`onb_ramo`, `onb_produto`, `onb_receita_ok`, `onb_rende`, `onb_precos`, `onb_preco_visto`, `onb_2o_preco`).

## Riscos e perguntas abertas
1. **Preço baixo para o mercado.** Brigadeiro gourmet sai R$ 1,66 (sem mão de obra, gastos estimados). Quem cobra R$ 3,00 pode desconfiar. Mitigação: comparação "Você cobra quanto hoje?" e lucro trocável. Decidir: incluir "seu trabalho" como gasto do mês padrão?
2. **Estimativa vira número falso no Financeiro.** Gravar 25% como R$ 2.000 / R$ 8.000 (como a tela de receita faz hoje) ou criar `configuracao.gastos_estimados` (migration)? Recomendo a migration.
3. **Confirmação de e-mail** trava quem não usa Google antes do preço. Dá para deixar entrar e confirmar depois?
4. **Lucro global x por produto:** trocar o lucro na tela 6 muda `configuracao` (ok no 1º produto, rever no 2º).
5. **Desempenho no Android simples:** confete leve, sem Lottie.
6. **IA no limite do projeto (800/dia):** só "Outro" chama a IA; monitorar.
