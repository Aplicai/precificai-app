# Proposta B: "Missões" (jornada de 7 dias)

Protótipo clicável: `docs/onboarding/proposta-b-missoes.html` (abrir no navegador).

## 1. Objetivo e princípios

**Objetivo:** primeiro preço certo no dia 1 (hoje 109 de 363 chegam lá) e volta diária nos 7 dias do teste, para a pessoa chegar ao fim do teste com 3+ preços, gastos do mês reais e uma tabela no WhatsApp.

1. **Uma lista só.** A jornada na Home é a única fonte de "o que fazer agora". Saem as 5 listas que se contradizem.
2. **Valor antes de pergunta.** Cada missão termina num ganho que a pessoa vê (um preço, uma tabela, uma lista de compras), nunca num "configure".
3. **≤ 3 telas por missão, 1 pergunta por tela.** Toda pergunta tem resposta padrão ou chips.
4. **Padrão honesto em vez de campo obrigatório.** A missão 1 não pergunta gastos nem vendas do mês: usa uma estimativa dita em voz alta ("25% do que você vende vai para os gastos do mês") e marca o preço como **provisório** até a missão 3.
5. **Jogo leve, sem castigo.** Nível, selos e dias de uso. Perder um dia não apaga nada.
6. **Teste grátis visível, nunca no caminho.** Contagem discreta; nenhuma missão é bloqueada durante o teste.
7. **Progresso por conta, no banco.** Nada de flag em AsyncStorage (troca de aparelho = recomeço hoje).

## 2. Missões

Sem trava de tempo: a próxima missão libera ao concluir a anterior. O "dia" é a sugestão usada nos lembretes.

| # | Dia | Missão (título na Home) | Telas | Recompensa | O que grava |
|---|-----|-----|-----|-----|-----|
| 1 | 1 | **Seu primeiro preço em 2 minutos** | 3 | Preço salvo + selo "Primeiro preço" + Nível 2 | `perfil.segmento`, `materias_primas` + `embalagens` (receita da IA), `produtos` (+ ligações), `configuracao` (lucro 15%, `gastos_perc_estimado` 0,25) |
| 2 | 1-2 | **Sua tabela de preços** (mais 2 produtos) | 3 por produto, ~40 s | Tabela pronta para o WhatsApp (TabelaPrecosScreen) + selo "Cardápio na mão" | `produtos` |
| 3 | 2 | **Deixe o preço exato: seus números do mês** | 2 | Antes/depois dos 3 preços; some o "provisório" + Nível 3 | `faturamento_mensal` (12 meses), `despesas_fixas` |
| 4 | 3 | **Quanto você quer ganhar** | 1 | "Em 100 brigadeiros, sobram R$ 17 pra você" + selo "Lucro no bolso" | `configuracao.lucro_desejado` |
| 5 | 4 | **Preço do delivery** | 2 | Preço no iFood/app de cada produto, sem prejuízo + selo + Nível 4 | `despesas_variaveis`, plataforma de delivery |
| 6 | 5 | **Lista de compras da semana** | 2 | Lista com quantidades e custo total, para compartilhar | lista (ListaComprasScreen) |
| 7 | 6 | **Raio-x: quanto você cobra hoje** | 2 | "Você deixa R$ 180 na mesa por mês" (soma das diferenças) + Nível 5 | `produtos.preco_venda` atual |

### Missão 1 (copy exata)

Antes: cadastro (Google 1 toque) → **"O que você vende?"** (chips, agora com **Açaí**; nome do negócio opcional) → Home com a jornada, missão 1 em destaque.

- **Tela 1 "Qual produto vamos precificar?"** Sub: "Comece pelo que você mais vende." Chips do segmento (Confeitaria: Brigadeiro, Bolo de pote, Bolo de chocolate, Beijinho, Brownie) + "Outro". Botão: **"Montar a receita"**. *Grava nada ainda.*
- *Carregando (≤ 11 s, `buscarSugestao`):* "Montando sua receita de brigadeiro… Usamos preços médios do mercado. Você confere em seguida."
- **Tela 2 "Sua receita de brigadeiro"** Rende: **25 unidades** (− / +). Bloco **"Confira os 3 preços que mais pesam"**: Leite condensado 395 g R$ 8,49 · Chocolate granulado 150 g R$ 6,50 · Chocolate em pó 200 g R$ 11,90, cada um com "Certo ✓" / toque para mudar. Recolhido: "+ 2 itens com preço médio (manteiga, forminhas)". Rodapé: "Custo da receita: R$ 17,10 · R$ 0,68 cada". Botão: **"Ver meu preço"**. *Aqui grava tudo (`salvarPrecoMontado` com padrão de gastos).*
- **Tela 3 "Seu preço"** Grande: **R$ 1,14 por brigadeiro**. Barra: custo R$ 0,68 · gastos do mês R$ 0,29 · seu lucro R$ 0,17. Selo "Provisório": "Usamos uma estimativa: 25% do que você vende vai para aluguel, gás, luz e seu salário. Na missão 3 você troca pelo seu número." Opcional: "Quanto você cobra hoje?" chips R$ 1,00 / R$ 1,50 / R$ 2,00 → "A R$ 1,00 sobram só R$ 0,07 por brigadeiro." Botão: **"Pegar meu selo"** → celebração (selo + Nível 2 + "Próxima: sua tabela de preços").

**Toques até o 1º preço:** hoje ≈ 8 toques + 5 números obrigatórios. Proposta: **5 toques, 0 números** (segmento, Continuar, Começar missão, Montar a receita, Ver meu preço). Com Google: +1 toque de cadastro nos dois casos.

## 3. Sistema de jogo

- **Níveis** (anel de progresso em volta do número do nível, X de 7 missões): 1 Começando (0) · 2 Precificador (1) · 3 Dono do preço (3) · 4 Estrategista (5) · 5 Mestre do lucro (7).
- **Selos:** um por missão, com nome e ícone ("Primeiro preço", "Cardápio na mão", "Conta certa", "Lucro no bolso", "Delivery sem prejuízo", "Compra certa", "Olho no lucro"). Tela "Meus selos" a partir do avatar.
- **Dias de uso (streak leve):** 7 bolinhas = 7 dias do teste. Abriu o app, a bolinha do dia acende. Dia perdido fica vazio, sem zerar nada. Copy: "Você usou o app em 3 dos 7 dias." Sem chamas, sem "não perca sua sequência".
- **Celebração:** ao concluir missão, cartão em tela cheia por 2 s: confete em CSS/Animated (sem lib), selo girando, vibração curta (Android), "+1 nível" quando sobe. Uma vez por missão (`celebrada_em`).
- **Contagem do teste:** chip neutro no topo "Teste grátis · 6 dias". Dias 1-4: só o chip. Dia 5+: cartão no fim da jornada (amarelo claro): "Seu teste termina em 2 dias. Tudo o que você fez fica salvo. Para continuar criando preços, assine o Pro: R$ 29,90/mês." Botão secundário "Ver planos". Missão 7 concluída mostra o resumo "R$ X a mais por mês" junto da oferta.

**Persistência (Supabase, por conta):**

```sql
create table public.jornada_missoes (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  missao text not null,              -- 'primeiro_preco', 'tabela', 'numeros_mes', 'lucro', 'delivery', 'lista_compras', 'raio_x'
  concluida_em timestamptz not null default now(),
  celebrada_em timestamptz,          -- celebração mostrada (uma vez, em qualquer aparelho)
  dados jsonb not null default '{}', -- ex.: {"produto_id": 12, "preco": 1.14}
  primary key (user_id, missao)
);
create table public.jornada_dias (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  dia date not null default (now() at time zone 'America/Sao_Paulo')::date,
  primary key (user_id, dia)
);
alter table public.configuracao add column gastos_perc_estimado numeric; -- 0.25 até a missão 3
-- RLS: select/insert/update só user_id = auth.uid(). Fora da política "só leitura" do teste
-- (registrar dia de uso depois do teste é inofensivo e alimenta o e-mail de volta).
```

Nível e selos são calculados (`src/utils/jornada.js`), não gravados. **A missão também conclui pelo dado:** 3 produtos com preço feitos à mão concluem a missão 2; a tabela só registra quando e celebra uma vez.

## 4. Home

Topo: "Olá, Doces da Ana!" + chip "Teste grátis · 6 dias". Cartão **Nível** (anel 1/7, "Nível 2 · Precificador", "Faltam 2 missões para Dono do preço") + 7 bolinhas de dias. **Missão atual** em destaque (verde, botão grande, "~1 min"). Abaixo, a trilha vertical das 7 missões (feita ✓ com o resultado: "Brigadeiro R$ 1,14"; próxima com cadeado leve "libera ao concluir a anterior"; cada uma mostra a recompensa). Depois da jornada completa, a Home volta ao painel normal, com a jornada recolhida em "Seus selos".

**Saem:** `OnboardingChecklist`, `MobileOnboardingOverlay`, trilha `PASSOS_COMECO` e `EscadaSimples`/`CartaoEscada` do `InicioSimples`, bloco "Como começar a precificar" (Home), `OnboardingScreen`/`WelcomeTourScreen` da rota inicial, `PrimeiroPrecoScreen` (vira celebração; o pedido de WhatsApp vai para o lembrete da missão 2), o formulário de 4 seções do `PrecoRapidoScreen` (vira `MissaoPrecoScreen`), flags `onboarding_done`/`preco_rapido_visto`/`perfil_setup_visto`.

## 5. Lembretes (máx. 1 por dia, só se a missão do dia não foi feita; 9h-20h)

| Dia | Push (app Android) | E-mail (email-ciclo-vida) |
|---|---|---|
| 0 (+2 h sem missão 1) | n/a (permissão só depois da missão 1) | "Quanto custa seu brigadeiro? A receita já está pronta, falta conferir 3 preços." |
| 1 | "Missão 2: mais 2 preços e sua tabela vai pro WhatsApp." | "Sua tabela de preços está a 2 produtos." |
| 2 | "Seu preço ainda é provisório. 2 perguntas deixam ele exato." | (só push; e-mail se sem push) |
| 3 | "Quanto você quer ganhar em cada brigadeiro? 1 pergunta." | d3 atual vira resumo: nível, selos, próxima missão |
| 4 | "Vende no iFood? Veja o preço que não dá prejuízo." | n/a |
| 5 | "Lista de compras da semana em 1 minuto." | d5 do teste: "Faltam 2 dias. Tudo fica salvo." + progresso |
| 6 | "Raio-x: veja quanto você deixa na mesa por mês." | n/a |
| 7 | "Hoje é o último dia do teste." | "fim": resumo da jornada + planos |

Permissão de push pedida na celebração da missão 1 ("Quer um lembrete amanhã para a missão 2?"), nunca no boot. Web: só e-mail.

## 6. Plano de implementação

**Criar:** `supabase/migrations/2026121x_jornada.sql`; `src/utils/jornada.js` (MISSOES, estado, nível, dias, contagem do teste) + `__tests__/jornada.test.mjs`; `src/services/jornadaService.js`; `src/hooks/useJornada.js` (store de módulo + listeners, como `useListDensity`); `src/components/jornada/` (`JornadaHome`, `NivelAnel` com react-native-svg, `MissaoItem`, `Celebracao`, `Selo`, `TesteChip`); `src/screens/missoes/` (`MissaoPrecoScreen` para 1 e 2, `MissaoMesScreen`, `MissaoLucroScreen`, `MissaoDeliveryScreen`, `MissaoRaioXScreen`; missão 6 abre `ListaComprasScreen` com preset).

**Mudar:** `HomeScreen.js` (trocar InicioSimples/Escada/Checklist/Overlay pela jornada); `perfilSetup.js` (chip Açaí, rota inicial sem flags locais); `precoRapido.js` (`GASTOS_PERC_PADRAO = 0.25`, aceitar `fixosPerc`); `precoRapidoService.garantirFinanceiro` + `calculations.buildPricingConfig` + `financeiroStatus.js` (gastos estimados = "provisório", não "pendente"); `AppNavigator.js` + **`WebHeader.ROUTE_TITLES`**; `email-ciclo-vida/regua.ts` (e-mails por missão); `push.js` (agendar lembretes).

**Reusar:** `buscarSugestao`/`salvarPrecoMontado` (IA + biblioteca de 142 receitas + preços médios), `calcularPrecoRapido`, `produtoDoSegmento`/`sugestoesDeProduto`, `wizardSteps.js` (copy de faturamento/fixas/lucro), `escadaPrecos.textoTabelaPrecos` + `TabelaPrecosScreen`, `deliveryPricing.js`, `ListaComprasScreen`, `acesso.js`/`usePlan` (data do fim do teste).

**Esforço:** ~8-10 dias. Banco + utils + testes 1,5 d; Home da jornada + nível + celebração 2 d; missão 1/2 (adaptar MontarReceita) 2 d; missões 3-7 (telas curtas sobre lógica existente) 2,5 d; lembretes 1 d; QA web/Android 1 d. Entregar em 2 ondas: (1) missões 1-3 + Home + banco; (2) missões 4-7 + lembretes.

## 7. Riscos e perguntas

- **Padrão de 25%:** honesto, mas pode errar muito (marmita com aluguel alto). Por segmento? (confeitaria em casa 20%, loja 30%). Precisa da decisão do Erick.
- **Preço baixo assusta:** brigadeiro a R$ 1,14 parece barato para quem cobra R$ 2,00. A tela 3 deve dizer "é o mínimo para ter lucro", e o chip "Quanto você cobra hoje?" vira boa notícia.
- **IA lenta/falha:** cair na biblioteca (já faz) e, se nada, na forma antiga "a receita custa R$ / rende".
- **Gamificação infantil?** Público adulto e prático: tom de conquista de negócio, sem mascote, sem pontos.
- **Quem já tem conta:** calcular missões pelo dado; quem já fez tudo vê "Jornada completa" e nunca a trilha.
- **`buildPricingConfig` com estimativa** muda a conta de todas as telas: precisa de teste de regressão das fórmulas.
- **Web sem push:** o e-mail carrega os lembretes; medir clique (hoje 0,9%).
- **Métrica de sucesso:** % cadastro → missão 1 no dia 0 (meta 60%), % com 3 preços até o dia 3, % com 3+ dias de uso, conversão no fim do teste.
