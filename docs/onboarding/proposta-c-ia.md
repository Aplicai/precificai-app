# Proposta C: "A IA monta para você"

Protótipo clicável: `docs/onboarding/proposta-c-ia.html` (abre direto no navegador).

## Objetivo e princípios

**Objetivo:** cadastro → primeiro preço certo em menos de 90 s, sem digitar nenhum número. Hoje 109 de 363 cadastros (30%) chegam a um preço; a maior queda é perfil → 1º ingrediente (293 → 177). Com o teste de 7 dias, quem não vê valor no dia 1 não assina.

1. **Uma pergunta só:** "O que você vende?" em texto livre. O app tira daí o ramo, a porção e a receita.
2. **A pessoa confere, não cadastra:** o app preenche tudo; ela só confirma os 3 itens que mais pesam no custo.
3. **Honestidade:** todo preço que não é dela leva o selo "preço de mercado". O que é estimativa (gastos do mês) aparece escrito.
4. **Nunca trava:** IA lenta, fora do ar ou no limite → biblioteca, lista do ramo ou manual. Sempre há um preço no fim.
5. **Nada é gravado pela metade:** grava tudo de uma vez quando o preço aparece.

## Fluxo, tela a tela

Cadastro (Google ou e-mail) fica como está. A tela de chips "O que você vende?" (ProfileSetup) **sai**: o ramo vem do texto.

| # | Tela | Texto e entradas | Padrões e regras | Grava |
|---|------|------------------|------------------|-------|
| 1 | **O que você vende?** | Título "O que você vende?". Sub "Escreva do seu jeito, com o tamanho se souber. A gente monta a receita e acha o preço." Caixa (até 80 caracteres), placeholder "Ex.: brigadeiro gourmet de 25 g". Botão "Falar (opcional)". Chips: "Brigadeiro gourmet de 25 g", "Marmita fitness 400 g", "Açaí 500 ml com 3 acompanhamentos", "Bolo de pote 250 ml". Nota: "Para montar a receita, só o nome do produto vai para a IA. Seu nome, e-mail e telefone não saem do app." CTA "Montar minha receita". Link "Prefiro pôr o custo da receita eu mesmo". | Chips seguem o ramo do anúncio de origem quando houver (utm). Voz: Web Speech API no navegador; some se não houver suporte. | AsyncStorage `perfil_setup_visto` e `preco_rapido_visto` (evita voltar para cá) |
| 2 | **Montando sua receita** | Orbe animado + 3 etapas com check: "Entendendo o que você vende" (mostra chips do que entendeu: *Brigadeiro gourmet · Confeitaria · Unidade de 25 g*), "Montando a receita e quanto rende", "Buscando preços de mercado". Link "Cancelar". | Biblioteca: ~1,5 s (etapas mínimas para a pessoa ler o que foi entendido). IA: 2 a 8 s. Aos 5 s: "Está demorando um pouco mais. A internet pode estar lenta." Aos 13 s: tela F. | nada (a cota da IA conta no servidor) |
| 3 | **Receita montada** | Selo da fonte: "Receita comum, ajustada para 25 g" ou "Montada pela IA para pote de 250 ml". "Rende 22 brigadeiros de 25 g" com − e +. Lista: nome, quantidade em medida de casa ("1 lata (395 g)", "1 colher de sopa (15 g)"), custo, selo "mercado"/"seu preço", ✕ visível para tirar. "Pôr outro ingrediente". Total "Custo da receita inteira R$ 21,86". Linha de checagem: "Conferido: as quantidades batem com 22 brigadeiros de 25 g." CTA "Está parecida. Conferir preços". | Preço: o da conta > média da base (`precoMedio`). Item sem preço de mercado vira cartão obrigatório na tela 4. | nada |
| 4 | **Conferir preços** (1 cartão por vez) | "Confira só os 3 itens que mais pesam no custo. Quanto você paga?" Cartão: nome, "Na receita: 1 lata (395 g)", barra "34% do custo da receita", preço grande "R$ 7,50 a lata de 395 g" (**na embalagem em que se compra**, nunca por kg), selo "Preço de mercado (média)". Botões "Pago isso mesmo" / "Pago outro valor" (campo R$ grande, "Quanto você paga pela lata de 395 g?"). Rodapé "Custo da receita" ao vivo. Link "Pular e usar o preço de mercado". | Fila: itens mais caros até somar 75% do custo, **no máximo 3**; os que já têm o preço da pessoa não viram cartão. Aviso se o valor for > 3× ou < 1/3 da média: "Bem acima do comum (R$ 7,50 a lata de 395 g). Confira se é o preço da lata de 395 g." Micro feedback "Anotado ✓". | nada (fica em memória) |
| 5 | **Seu preço** | Selo "Salvo no app". Cartão: "Brigadeiro gourmet: venda por **R$ 1,66** por brigadeiro de 25 g". Barra em 3 cores + linhas: "Paga os ingredientes e a embalagem R$ 0,99", "Paga gás, luz, entrega e o resto do mês R$ 0,42", "Fica para você: o lucro R$ 0,25". Nota amarela: "Os gastos do mês ainda são uma estimativa (25% do que você vende). Quando puser os seus, o preço se ajusta sozinho. Pôr meus gastos (2 min)". "Quanto você cobra hoje? (opcional)" → "Cobrando R$ 2,50, você cobre tudo e ganha R$ 0,84 a mais em cada brigadeiro." ou "falta R$ 0,16 em cada brigadeiro. Na receita inteira, são R$ 3,52 a menos." Cards "Vendendo os 22: R$ 36,52" e "Seu lucro na receita: R$ 5,50". CTA "Continuar". | Conta igual ao Preço rápido: markup = 1 / (1 − 25% − 15%). | **tudo aqui**, numa gravação só (abaixo) |
| 6 | **Comemoração** | Confete + troféu. "Seu primeiro preço está pronto!" Escada de 3 espaços (1º preenchido). "Com 3 preços, sua tabela fica pronta para mandar no WhatsApp. Faltam 2." Linha do teste (só aqui na 1ª vez). CTA "Agora o próximo (15 s)". Link "Ver o app primeiro". | Dentro do Instagram/Facebook, mantém o "Salve seu preço fora do Instagram" da PrimeiroPrecoScreen. | evento `PrimeiroPrecoVisto` |
| 7 | **Qual o próximo produto?** | Mesma tela 1, título "Qual o próximo produto?", sub "Escreva do seu jeito. Leva uns 15 segundos." Chips do mesmo ramo. Nota: "Os preços que você conferiu já estão guardados. Se a receita usar algum deles, a gente nem pergunta de novo." | Reuso real: bolo de pote usa o leite condensado já conferido → só 2 cartões. | igual à tela 5 |
| 8 | **Tabela pronta** (após o 3º) | "Pronta para mandar". Imagem da tabela com nome do negócio editável (vazio → "Toque para pôr o nome"), produtos, porções e preços. Chave "Arredondar para cima" (ligada: R$ 1,66 vira R$ 1,70). CTA "Mandar no WhatsApp", link "Baixar como imagem". Próximas missões: "Pôr meus gastos do mês" e "Conferir os outros preços (8 itens com preço de mercado)". Linha do teste. | Reusa TabelaPrecosScreen. | `perfil.nome_negocio` se a pessoa editar |

**Gravação da tela 5** (via `salvarPrecoMontado`, que já grava com rollback): `perfil.segmento` se vazio (do ramo: confeitaria → "Confeitaria", acai_sorvete → "Açaí"); `configuracao` (lucro 15%, margem 0) se vazia; **sem** `faturamento_mensal` nem `despesas_fixas` inventados: uma linha em `despesas_variaveis` "Gastos do mês (estimativa)" = 25% (matematicamente igual ao fixo em %, editável, sem receita falsa nos relatórios); `materias_primas` e `embalagens` (preço conferido ou médio, reaproveitando os da conta pelo nome); `produtos` (por unidade, `rendimento_unidades` = rende, `preco_venda`); `produto_ingredientes` e `produto_embalagens`.

### Tela F: quando a IA não ajuda

| Caso | Título | Caminhos oferecidos |
|------|--------|---------------------|
| Lenta (13 s) ou erro `ia` | "A IA não respondeu a tempo" | 1) "Começar de uma receita parecida" (*mais rápido*): chips da biblioteca do ramo. 2) "Tocar nos ingredientes que você usa": lista do ramo (MontarReceitaScreen de hoje). 3) "Já sei quanto gasto na receita": 2 números (custo e rendimento). Botão "Tentar de novo". |
| Limite (10/dia ou 800 no projeto) | "A IA já montou 10 receitas para você hoje" | Mesmos 3 caminhos + "Escrever outro produto" (a biblioteca não gasta cota). |
| Sem internet | "Sem internet agora" | Biblioteca e lista do ramo funcionam offline; grava quando voltar. |
| Texto vago ("doces", "comida") | "Que doce você vende? Toque no mais parecido" | Chips do ramo + caixa de novo. Sem chamar a IA. |

## Uso da IA

- **Entender o texto sem IA:** novo `entenderPedido(texto)` puro e local: porção (`25 g`, `400 g`, `500 ml`, `pacote com 20`, `cento`), acompanhamentos ("com 3 acompanhamentos"), ramo (`nichoDoProduto`, já existe). Custo zero, instantâneo.
- **Ordem de busca (já existe):** biblioteca (142 receitas) > IA > receita parecida > lista do ramo. Os 4 chips de exemplo caem na biblioteca.
- **Porção na biblioteca:** novo campo `pesoPorcao` nas receitas (ex.: brigadeiro gourmet = 25 g, rende 22). Pedido de 20 g → rende = 22 × 25 / 20 = 27. Sem o campo, mantém o rende e marca "confira".
- **Mudanças na edge function `montar-receita`:** (1) quando vier `porcao` com peso/volume, o prompt diz "cada porção tem 25 g; calcule rende = massa final ÷ 25 g"; (2) schema ganha `nicho` (enum, quando não enviado) e `peso_porcao_g`; (3) limpar o texto antes de ir ao Google: tirar e-mail, sequências de 6+ dígitos (telefone) e nomes após "da/do" com maiúscula ("da Maria") são cortados por `entenderPedido`; (4) prazo, cota e modelo reserva continuam iguais.
- **Custo e limites:** onboarding faz no máximo 3 chamadas (cache por nome); biblioteca não conta. 10/dia por conta e 800/dia no projeto bastam até ~300 cadastros/dia. No plano pago do flash-lite, menos de R$ 0,01 por chamada.
- **Privacidade:** para o Google vai só produto, ramo e porção (regra atual). A IA nunca dá preço.

## Como evitamos preço errado

1. `validarRespostaIA` (existe): unidades g/ml/un, `MAX_QTD`, até 25 itens.
2. **Massa × rende:** soma das massas ÷ rende tem de ficar a ±35% da porção pedida; senão o app corrige o rende e mostra a linha de checagem.
3. **Custo por porção fora do comum:** receita da IA comparada com a da biblioteca mais parecida do mesmo ramo (ajustada pelo peso). Fora de 0,4× a 2,5× → "Custo fora do comum. Confira as quantidades."
4. **Preço digitado:** > 3× ou < 1/3 da média → aviso no cartão (pega R$ 750 no lugar de R$ 7,50 e preço por kg no lugar do pacote). Preço sempre "na embalagem em que você compra".
5. **Selo em tudo:** "mercado" × "seu preço" por item; nota de estimativa nos gastos; tudo editável depois.

## Gamificação leve

Barra de 4 passos por produto · cartões "1 de 3" com "Anotado ✓" · custo ao vivo · confete no 1º e no 3º preço · escada "3 preços = sua tabela pronta" · promessa "Agora o próximo (15 s)" que se cumpre (reuso de preços) · depois da tabela, 2 missões ("Pôr meus gastos do mês", "Conferir os outros preços"). Sem pontos nem medalhas.

## Teste de 7 dias, com jeito

Nada sobre o teste nas telas 1 a 5 (foco no preço). Na comemoração: "Você está no teste grátis: tudo liberado até 17/12." (data de `teste_ate`). Na tabela: "Teste grátis até 17/12. Depois, seus preços continuam aqui para ver. Para criar e mudar, é o Pro." Dia 5: cartão na Início; dia 7: os e-mails de `email-ciclo-vida`. Nunca um paywall antes do 3º preço.

## O que sai ou fica para depois

- **Sai:** tela de chips do segmento (ramo vem do texto; Perfil ganha o chip "Açaí"); gastos do mês e vendas do mês **obrigatórios** (viram estimativa de 25%); "quanto cobra hoje" deixa de ser campo e vira comparação opcional; jargão (CMV, markup, margem, rendimento, fator de correção).
- **Depois:** Financeiro completo (taxas de cartão/app, margem de segurança), fator de correção, opt-in de WhatsApp (vai para depois da tabela).
- **Fica como reserva:** Preço rápido, agora com só 2 números (custo e rendimento), no link "Prefiro pôr o custo da receita eu mesmo" e na tela F.

## Toques até o 1º preço

| | Hoje | Proposta C |
|---|---|---|
| Caminho mais curto | ≈ 8 toques + 5 números obrigatórios | **6 toques, 0 números**: chip → Montar → Conferir preços → 3× "Pago isso mesmo" |
| Caminho típico | 20+ toques (ingredientes à mão) | 1 texto curto + 5 toques (+1 preço digitado se quiser) |
| Mínimo absoluto | | 4 toques (chip → Montar → Conferir → Pular) |
| 2º e 3º preço | ~6 toques + 3 números | 4 a 5 toques, ~15 s |

## Plano de implementação (~7 dias de dev + 1 de QA)

**Criar**
- `src/screens/PrimeiroPrecoIAScreen.js`: telas 1 a 5 como passos internos (modo `proximo`). 2 dias.
- `src/utils/entenderPedido.js` + `__tests__/entenderPedido.test.mjs`: texto → produto, porção, ramo, limpeza de dados pessoais. 0,5 dia.
- `src/utils/conferirPrecos.js` + testes: fila de cartões (75%, máx. 3), `checarPreco`, `checarRendimento`, `custoForaDoComum`. 0,5 dia.
- `src/components/onboarding/` (`PensandoEtapas`, `CartaoPreco`, `BarraDoPreco`, `Confete` com Animated, sem dependência nova). 1 dia.

**Mudar**
- `supabase/functions/montar-receita/index.ts`: prompt da porção, `nicho` e `peso_porcao_g` no schema, limpeza. 0,5 dia + deploy.
- `src/services/montarReceitaService.js` e `src/utils/montarReceita.js`: `porcao` no `buscarSugestao`, ajuste do rende, chave do cache com porção, `salvarPrecoMontado` com gastos estimados e `perfil.segmento`. 1 dia.
- `src/data/receitasSugeridas.js`: `pesoPorcao` nas ~40 receitas mais usadas. 0,5 dia.
- `src/utils/precoRapido.js`: parâmetro `gastosPercEstimado` (0,25) quando faltam os números do mês. `src/services/precoRapidoService.js`: `garantirFinanceiroEstimado`. `src/screens/FinanceiroConfigScreen.js`: ao salvar gastos reais, tira a linha de estimativa (evita contar duas vezes). 0,5 dia.
- `src/utils/initialRoute.js`, `src/utils/perfilSetup.js` (rota nova atrás de flag para teste A/B; chip "Açaí"), `src/navigation/AppNavigator.js` e **`WebHeader.ROUTE_TITLES`**. 0,5 dia.
- `src/screens/PrimeiroPrecoScreen.js`: vira a comemoração com escada e linha do teste. `src/screens/PrecoRapidoScreen.js`: modo de 2 números. 0,5 dia.

**Reusa sem mudar:** biblioteca, `precosReferencia.js`, `marketPrices.js`, `precoMedio`, `validarRespostaIA`, `canonizarReceita`, `embalagemDoNicho`, `garantirOleoFritura`, rollback do `salvarPrecoMontado`, `escadaPrecos.js`, `TabelaPrecosScreen`, cota `montar_receita_uso`.

**Medir:** cadastro → 1º preço (hoje 30%, meta 60%), mediana do tempo até o preço (meta < 90 s), % com 3 preços, % de fallback por motivo, % de preços editados nos cartões.

## Riscos e perguntas abertas

1. **Preço baixo demais?** 25% de gastos + 15% de lucro dá R$ 1,66 no brigadeiro gourmet; o tempo de trabalho da pessoa não entra explicitamente. Para um público que já cobra pouco, isso pode ancorar para baixo. Chamar de "preço mínimo"? Subir o lucro padrão da confeitaria? A comparação "quanto cobra hoje" ajuda, mas é opcional.
2. **Base de preços de nov/2025** e sem região: o selo "média" é honesto, mas o erro pode passar de 20%. Atualizar a base antes do lançamento?
3. **"A IA monta" e a biblioteca:** a maioria dos pedidos comuns sai da biblioteca. O selo diz a fonte; a promessa de marketing deve falar em "o app monta".
4. **Estimativa em `despesas_variaveis`:** se a pessoa cadastrar gastos fixos sem passar pelo fluxo novo, conta duas vezes. Precisa da limpeza no Financeiro e de um aviso.
5. **Marcar preço de mercado no banco:** para a missão "Conferir os outros preços" é preciso saber o que é estimado. Coluna `preco_estimado` em `materias_primas`/`embalagens` (migration) ou lista local?
6. **Voz no Android nativo** precisa de dependência nova (pedir aprovação). Na web, Web Speech funciona no Chrome Android; no navegador do Instagram, não.
7. **Produtos por kg ou cento** (bolo por kg, cento de salgado): v1 trata como unidade "1 kg"/"cento"; validar com dados reais.
8. **Plano grátis do Gemini** pode usar o texto para treino: por isso a limpeza de dados pessoais antes de enviar.
