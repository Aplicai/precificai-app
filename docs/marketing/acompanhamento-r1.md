# Acompanhamento — Meta Rodada 1 (Precificai | Aquisicao R1 | Cadastro)

Registro diário automático (tarefa `meta-r1-varredura-diaria`). Só leitura; propostas precisam de ok do Erick.

---

## 15/10/2026 (leitura às 09:23) — dia 1

**Ritmo de gasto**
- Ontem (14/10, ~9h20 de veiculação): R$ 42,87 vs. esperado ≈ R$ 22,05 (+94%).
- Acumulado (Máximo, até 09:23 de hoje): R$ 64,53 vs. esperado ≈ R$ 44,20 (18,7 h × R$ 56,70/dia) → **+46%, acima da faixa ±30%**. Orçamento total é teto (R$ 566,99), então risco é só distribuição irregular / terminar antes. Sem ação (aprendizado).
- Campanha: 2.632 impressões, 2.279 alcance, freq. 1,15, 89 cliques no link, CPC link R$ 0,73, CPM R$ 24,52, **16 cadastros (R$ 4,03/cadastro)**.

**Conjuntos — ontem / acumulado**

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | LPV | Cad. ontem | CPA ontem | Cad. acum. | CPA acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | R$ 33,75 | 1.411 | 51 | 3,61% | 15 | 7 | R$ 4,82 | 12 | R$ 4,00 | 1,17 |
| Lanches e delivery | Ativo | R$ 9,12 | 348 | 8 | 2,30% | 3 | 1 | R$ 9,12 | 4 | R$ 4,12 | 1,12 |

**Anúncios — ontem (14/10)** (todos "Ativo", nenhum reprovado)

| Anúncio | Conj. | Gasto | Impr. | Cliques link | CTR link | Cad. | CPA | Freq. |
|---|---|---|---|---|---|---|---|---|
| anuncio-13 | Conf. | R$ 13,08 | 717 | 20 | 2,79% | 2 | R$ 6,54 | 1,10 |
| anuncio-11 | Conf. | R$ 11,75 | 349 | 20 | 5,73% | 3 | R$ 3,92 | 1,06 |
| anuncio-14 | Conf. | R$ 7,41 | 298 | 9 | 3,02% | 2 | R$ 3,71 | 1,07 |
| anuncio-04 | Lanches | R$ 3,38 | 160 | 3 | 1,88% | 0 | — | 1,16 |
| anuncio-07 | Lanches | R$ 1,41 | 51 | 2 | 3,92% | 1 | R$ 1,41 | 1,11 |
| anuncio-10 | Lanches | R$ 1,29 | 45 | 2 | 4,44% | 0 | — | 1,05 |
| anuncio-09 | Lanches | R$ 1,27 | 49 | 0 | — | 0 | — | 1,07 |
| anuncio-16 | Conf. | R$ 1,23 | 39 | 2 | 5,13% | 0 | — | 1,03 |
| anuncio-03 | Lanches | R$ 0,88 | 34 | 0 | — | 0 | — | 1,03 |
| anuncio-08 | Lanches | R$ 0,74 | 1 | 1 | — | 0 | — | 1,00 |
| anuncio-12 | Conf. | R$ 0,28 | 8 | 0 | — | 0 | — | 1,00 |
| anuncio-02 | Lanches | R$ 0,15 | 8 | 0 | — | 0 | — | 1,14 |
| anuncio-15 | Conf. | R$ 0,00 | 0 | 0 | — | 0 | — | — |

Observações:
- Meta concentrou a entrega em 13/11/14 (Confeitaria). Lanches recebeu só ~21% do gasto ontem.
- Confeitaria ontem: 7 cadastros para 15 visualizações de página de destino — atribuição inclui visualização de 1 dia; parte pode ser cadastro orgânico/view-through. Conferir no Supabase quantos cadastros reais de 14-15/10 (e se algum é conta interna/teste).

**Gerenciador de Eventos (dataset 1416674450624075)**
- PageView 111 (último há 24 min), CompleteRegistration 25 (último há 1 h, usado por 2 conjuntos), Ativacao 2 (há 17 h), AssistiuTutorial 1 (há 17 h). InitiateCheckout/Purchase: nenhum ainda (esperado).
- Diagnóstico: nenhum erro ativo.

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum anúncio.
- CPA conjunto > R$ 25 após R$ 100: não se aplica (nenhum conjunto chegou a R$ 100).
- Frequência > 3: não.
- Primeiros cadastros vindos dos anúncios: **sim (16 atribuídos)** → gatilho para propor públicos.

**Propostas (aguardam ok)**
1. Após confirmar no Supabase que os cadastros são reais: criar públicos "Site - cadastrados 60d" (CompleteRegistration), "Site - compradores 180d" (Purchase), "Iniciou checkout 30d" e "Vídeo 50% 30d". Criar público não mexe na veiculação.
2. Adicionar exclusão de cadastrados + compradores nos 2 conjuntos **só depois de 17/10 14:40** (fim das 72 h de aprendizado) — edição de público reinicia aprendizado.
3. Ritmo +46%: só observar; reavaliar amanhã.

---

## 16/10/2026 (leitura às 09:23) — dia 2

**Ritmo de gasto**
- Ontem (15/10, dia cheio): R$ 70,87 vs. esperado R$ 56,70 (+25%, dentro da faixa).
- Acumulado (14/10–16/10 09:23): R$ 135,03 vs. esperado ≈ R$ 100,93 (1,78 dia × R$ 56,70) → **+34%, acima da faixa ±30%** (ontem +46%, tendência caindo). Orçamento total é teto; restam R$ 431,96 para ~8,6 dias (≈ R$ 50/dia) — Meta deve desacelerar sozinha. Sem ação.
- Campanha acumulada: 6.351 impressões, 202 cliques no link, **34 cadastros (R$ 3,97/cadastro)**.

**Conjuntos — ontem / acumulado**

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | LPV | Cad. ontem | CPA ontem | Gasto acum. | Cad. acum. | CPA acum. | CTR acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | R$ 49,59 | 2.516 | 67 | 2,66% | 25 | 11 | R$ 4,51 | R$ 93,69 | 19 | R$ 4,93 | 3,15% | 1,32 |
| Lanches e delivery | Ativo | R$ 21,28 | 1.008 | 42 | 4,17% | 19 | 10 | R$ 2,13 | R$ 41,34 | 15 | R$ 2,76 | 3,25% | 1,17 |

**Anúncios — ontem (15/10)** (todos "Ativo", nenhum reprovado/com problema)

| Anúncio | Conj. | Gasto | Impr. | Cliques link | CTR link | Cad. | CPA | Freq. | Gasto acum. | Cad. acum. |
|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-11 | Conf. | R$ 21,19 | 942 | 35 | 3,72% | 5 | R$ 4,24 | 1,06 | R$ 36,81 | 8 |
| anuncio-07 | Lanches | R$ 16,93 | 796 | 30 | 3,77% | 8 | R$ 2,12 | 1,13 | R$ 28,41 | 13 |
| anuncio-14 | Conf. | R$ 14,20 | 557 | 10 | 1,80% | 1 | R$ 14,20 | 1,07 | R$ 23,17 | 3 |
| anuncio-13 | Conf. | R$ 13,13 | 968 | 21 | 2,17% | 5 | R$ 2,63 | 1,10 | R$ 30,15 | 7 |
| anuncio-04 | Lanches | R$ 3,28 | 170 | 7 | 4,12% | 1 | R$ 3,28 | 1,09 | R$ 7,06 | 1 |
| anuncio-16 | Conf. | R$ 0,91 | 36 | 1 | 2,78% | 0 | — | 1,13 | R$ 2,62 | 0 |
| anuncio-09 | Lanches | R$ 0,46 | 21 | 3 | 14,29% | 1 | R$ 0,46 | 1,11 | R$ 2,06 | 1 |
| anuncio-03 | Lanches | R$ 0,36 | 13 | 1 | 7,69% | 0 | — | 1,08 | R$ 1,38 | 0 |
| anuncio-02 | Lanches | R$ 0,24 | 7 | 1 | 14,29% | 0 | — | 1,17 | R$ 0,39 | 0 |
| anuncio-12 | Conf. | R$ 0,16 | 13 | 0 | — | 0 | — | 1,18 | R$ 0,94 | 1 |
| anuncio-15 / 10 / 08 | — | ~R$ 0 | 0 | 0 | — | 0 | — | — | R$ 0,09 / 1,29 / 0,75 | 0 |

Observações:
- Lanches reagiu: subiu de 21% para 30% do gasto, com CPA ontem R$ 2,13 (melhor que Confeitaria). anuncio-07 virou o principal (13 cadastros acum.).
- Meta concentra em 4 anúncios (11, 07, 13, 14); os outros 9 quase sem entrega — normal nesta fase.
- anuncio-14: CTR 1,80% e CPA ontem R$ 14,20 — mais fraco dos que recebem verba; observar.

**Gerenciador de Eventos (dataset 1416674450624075)**
- PageView 210, CompleteRegistration 45 (último há 29 min), AbrirNoChrome 9, PrecoRapido 3, **Ativacao 2 (último há 1 dia — não subiu desde ontem)**, AssistiuTutorial 1, InstalouApp 1, AssistiuComoFunciona 1. InitiateCheckout/Purchase: nenhum.
- Diagnóstico — 2 avisos ativos (novos):
  1. "Envie informações de preço e moeda válidas para eventos de CompleteRegistration do site" — 100% dos CompleteRegistration sem value/currency (2 conjuntos afetados). Não bloqueia; melhoria opcional.
  2. "Confirme o domínio que pertence a você" — precificaiapp.com começou a enviar dados (detectado 16/10); pede adicionar à lista de permissões.

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum (11 e 13 passaram de R$ 30, ambos com cadastros).
- CPA conjunto > R$ 25 após R$ 100: não (Confeitaria R$ 93,69 gastos, CPA R$ 4,93).
- Frequência > 3: não (máx. 1,32).
- Ainda dentro das 72 h de aprendizado (até 17/10 14:40) — nenhuma edição.

**Propostas (aguardam ok)**
1. (repete) Criar públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d", "Vídeo 50% 30d" — não mexe na veiculação.
2. (repete) Exclusão de cadastrados + compradores nos 2 conjuntos só após 17/10 14:40.
3. Diagnóstico: confirmar domínio precificaiapp.com na lista de permissões do dataset (Configurações > Domínios). É configuração de conta — precisa de ok.
4. Opcional (código): enviar `value: 0, currency: 'BRL'` no CompleteRegistration (pixel + CAPI) para limpar o aviso.
5. **Ativação travada em 2 com ~34 cadastros atribuídos**: conferir no Supabase se os cadastros de 14–16/10 cadastram insumos/produtos (problema de produto/onboarding ou do disparo do evento `Ativacao`).

---

## 17/10/2026 (leitura às 09:25) — dia 3

**Ritmo de gasto**
- Ontem (16/10, dia cheio): R$ 48,74 vs. esperado R$ 56,70 (−14%, dentro da faixa).
- Acumulado (14/10–17/10 09:25): R$ 172,05 vs. esperado ≈ R$ 157,69 (2,78 dias × R$ 56,70) → **+9%, dentro da faixa** (dia 1 +46%, dia 2 +34%; Meta já compensou). Restam R$ 394,94 para ~7,6 dias (≈ R$ 52/dia).
- Campanha acumulada: **46 cadastros (R$ 3,74/cadastro)**; ontem 13 cadastros (R$ 3,75), 71 cliques no link, CTR link 2,39%.

**Conjuntos — ontem / acumulado**

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | LPV | Cad. ontem | CPA ontem | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | Cad. acum. | CPA acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | R$ 29,39 | 1.911 | 55 | 2,88% | 14 | 8 | R$ 3,67 | R$ 118,10 | 6.100 | 181 | 2,97% | 27 | R$ 4,37 | 1,38 |
| Lanches e delivery | Ativo | R$ 19,35 | 1.058 | 16 | 1,51% | 8 | 5 | R$ 3,87 | R$ 53,95 | 2.627 | 70 | 2,66% | 19 | R$ 2,84 | 1,18 |

**Anúncios — ontem (16/10) e acumulado** (todos "Ativo", nenhum reprovado/com problema)

| Anúncio | Conj. | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | Freq. | Gasto acum. | Cad. acum. | CPA acum. | CTR acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-07 | Lanches | R$ 16,53 | 913 | 15 | 1,64% | 5 | R$ 3,31 | 1,07 | R$ 37,55 | 16 | R$ 2,35 | 2,58% |
| anuncio-11 | Conf. | R$ 12,57 | 667 | 25 | 3,75% | 3 | R$ 4,19 | 1,10 | R$ 48,73 | 12 | R$ 4,06 | 4,07% |
| anuncio-13 | Conf. | R$ 11,91 | 999 | 20 | 2,00% | 4 | R$ 2,98 | 1,12 | R$ 39,94 | 11 | R$ 3,63 | 2,21% |
| anuncio-14 | Conf. | R$ 3,26 | 176 | 5 | 2,84% | 0 | — | 1,04 | R$ 25,21 | 3 | R$ 8,40 | 2,40% |
| anuncio-04 | Lanches | R$ 2,25 | 120 | 1 | 0,83% | 0 | — | 1,10 | R$ 10,02 | 2 | R$ 5,01 | 2,56% |
| anuncio-12 | Conf. | R$ 0,89 | 39 | 2 | 5,13% | 1 | R$ 0,89 | 1,18 | R$ 1,35 | 1 | R$ 1,35 | 3,28% |
| anuncio-16 | Conf. | R$ 0,67 | 29 | 3 | 10,34% | 0 | — | 1,04 | R$ 2,89 | 0 | — | 6,48% |
| anuncio-09 | Lanches | R$ 0,43 | 20 | 0 | — | 0 | — | 1,18 | R$ 2,61 | 1 | R$ 2,61 | 2,88% |
| anuncio-03 | Lanches | R$ 0,14 | 5 | 0 | — | 0 | — | 1,25 | R$ 1,38 | 0 | — | 1,92% |
| anuncio-15 | Conf. | R$ 0,09 | 1 | 0 | — | 0 | — | 1,00 | R$ 0,09 | 0 | — | — |
| anuncio-02 / 08 / 10 | Lanches | R$ 0,00 | 0 | 0 | — | 0 | — | — | R$ 0,42 / 0,75 / 1,29 | 0 | — | — |

Observações:
- Gasto ontem caiu (R$ 48,74) — Meta reequilibrando após o excesso dos dias 1–2. Normal.
- Lanches: CTR caiu para 1,51% ontem (anuncio-07 1,64%, vs 3,77% em 15/10), mas CPA segue bom (R$ 3,87).
- anuncio-14 perdeu entrega (R$ 3,26 ontem) e é o pior CPA acumulado (R$ 8,40); não bate regra de pausa (tem 3 cadastros).
- Entrega ainda concentrada em 07, 11, 13 (73% do gasto acumulado).

**Gerenciador de Eventos (dataset 1416674450624075; período padrão da tela 19/09–16/10)**
- PageView 259 (último há 39 min), CompleteRegistration 57 (último há 44 min, 2 conjuntos), AbrirNoChrome 18, AssistiuTutorial 3, InstalouApp 2. InitiateCheckout/Purchase: nenhum.
- **Ativacao não aparece na lista** (busca por "Ativ" retornou vazio; ontem mostrava 2). Pode ser só o recorte de período/listagem — conferir.
- Diagnóstico — 3 avisos ativos:
  1. "Envie informações de preço e moeda válidas para eventos de CompleteRegistration do site" (100% sem value/currency) — já registrado.
  2. **Novo (17/10):** "Improve your rate of Meta Pixel events covered by Conversions API" — servidor enviou 234 eventos a menos que o pixel nos últimos 7 dias (PageView). Opcional.
  3. "Confirme o domínio que pertence a você" — precificaiapp.com (redetectado 17/10).

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum.
- CPA conjunto > R$ 25 após R$ 100: Confeitaria passou de R$ 100 (R$ 118,10) com CPA R$ 4,37 — ok.
- Frequência > 3: não (máx. 1,38).
- Fim das 72 h de aprendizado hoje, 17/10 14:40.

**Propostas (aguardam ok)**
1. (repete) Criar públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d", "Vídeo 50% 30d".
2. (repete) Exclusão de cadastrados + compradores nos 2 conjuntos — liberado a partir de hoje 14:40. Obs.: reinicia aprendizado; dado o CPA bom (R$ 3,74), dá para esperar a troca em lote de 19/10 e fazer tudo junto.
3. (repete) Confirmar domínio precificaiapp.com na lista de permissões do dataset.
4. (repete, código) `value: 0, currency: 'BRL'` no CompleteRegistration.
5. Ativação: conferir no Supabase quantos dos ~46 cadastros atribuídos criaram insumo/produto, e checar no Gerenciador de Eventos (período "Últimos 7 dias") se o evento `Ativacao` sumiu ou só não listou.
6. Troca em lote 19/10: nenhum anúncio bate a regra hoje. Candidatos fracos se quiser abrir espaço para reservas: anuncio-14 (CPA R$ 8,40, perdendo entrega) e anúncios sem entrega (02, 08, 10, 15).

---

## 18/10/2026 (leitura às 09:24) — dia 4

**Ritmo de gasto**
- Ontem (17/10, dia cheio): R$ 49,20 vs. esperado R$ 56,70 (−13%, dentro da faixa).
- Acumulado (14/10–18/10 09:24): R$ 219,99 vs. esperado ≈ R$ 214,38 (3,78 dias × R$ 56,70) → **+3%, dentro da faixa**. Restam R$ 347,00 para ~6,6 dias (≈ R$ 52,50/dia).
- Campanha acumulada: **59 cadastros (R$ 3,73/cadastro)**; ontem 14 cadastros (R$ 3,51), 79 cliques no link.
- Obs.: gasto por anúncio/conjunto calculado como impressões × CPM (coluna "Valor gasto" fica fora da área renderizada da tabela); bate com resultados × custo por resultado.

**Conjuntos — ontem / acumulado**

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | Freq. ontem | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | Cad. acum. | CPA acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | R$ 28,90 | 1.746 | 53 | 3,04% | 9 | R$ 3,21 | 1,09 | R$ 145,34 | 7.751 | 232 | 2,99% | 36 | R$ 4,04 |
| Lanches e delivery | Ativo | R$ 20,30 | 1.105 | 26 | 2,35% | 5 | R$ 4,06 | 1,08 | R$ 74,65 | 3.755 | 100 | 2,66% | 23 | R$ 3,25 |

**Anúncios — ontem (17/10) e acumulado** (todos "Ativo", nenhum reprovado/com problema)

| Anúncio | Conj. | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | Freq. | Gasto acum. | Cad. acum. | CPA acum. | CTR acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-11 | Conf. | R$ 17,69 | 870 | 34 | 3,91% | 6 | R$ 2,95 | 1,07 | R$ 65,79 | 17 | R$ 3,87 | 3,97% | 1,21 |
| anuncio-07 | Lanches | R$ 13,97 | 744 | 18 | 2,42% | 3 | R$ 4,66 | 1,05 | R$ 52,27 | 18 | R$ 2,90 | 2,63% | 1,19 |
| anuncio-13 | Conf. | R$ 9,73 | 818 | 16 | 1,96% | 2 | R$ 4,87 | 1,07 | R$ 48,65 | 14 | R$ 3,48 | 2,27% | 1,25 |
| anuncio-04 | Lanches | R$ 5,59 | 326 | 8 | 2,45% | 2 | R$ 2,80 | 1,09 | R$ 15,60 | 4 | R$ 3,90 | 2,59% | 1,25 |
| anuncio-14 | Conf. | R$ 1,04 | 46 | 1 | 2,17% | 0 | — | 1,10 | R$ 25,98 | 3 | R$ 8,66 | 2,31% | 1,15 |
| anuncio-09 | Lanches | R$ 0,70 | 31 | 0 | — | 0 | — | 1,07 | R$ 2,93 | 1 | R$ 2,93 | 2,44% | 1,15 |
| anuncio-16 | Conf. | R$ 0,42 | 11 | 2 | 18,18% | 1 | R$ 0,42 | 1,00 | R$ 3,23 | 1 | R$ 3,23 | 6,96% | 1,12 |
| anuncio-02 | Lanches | R$ 0,04 | 4 | 0 | — | 0 | — | 1,00 | R$ 0,43 | 0 | — | 5,26% | 1,12 |
| anuncio-12 | Conf. | R$ 0,02 | 1 | 0 | — | 0 | — | 1,00 | R$ 1,60 | 1 | R$ 1,60 | 3,23% | 1,19 |
| anuncio-03 / 15 / 10 / 08 | — | R$ 0,00 | 0 | 0 | — | 0 | — | — | R$ 1,38 / 0,09 / 1,29 / 0,75 | 0 | — | — | — |

Observações:
- anuncio-11 voltou a liderar (6 cadastros ontem, CTR 3,91%). Meta segue concentrando em 11/07/13 (76% do gasto acumulado) + 04 subindo.
- anuncio-14 praticamente parou de entregar (R$ 1,04 ontem) e continua com o pior CPA acumulado (R$ 8,66).
- Lanches teve CPA ontem pior que Confeitaria pela primeira vez (R$ 4,06 vs 3,21), mas no acumulado Lanches segue melhor (R$ 3,25).

**Gerenciador de Eventos (dataset 1416674450624075; período padrão da tela 20/09–17/10)**
- PageView 346, Concluir inscrição 71 (último há 1 h, 2 conjuntos), AbrirNoChrome 31, PrecoRapido 7, PrecoRapidoVisto 6, AssistiuTutorial 5, AbrirNoSafari 5, AssistiuComoFunciona 3, PrecoRapidoPulou 3, InstalouApp 2. InitiateCheckout/Purchase: nenhum.
- **Ativacao: 2, último há 3 dias** — evento existe (ontem só não apareceu na busca), mas não subiu com ~59 cadastros atribuídos / 71 CompleteRegistration.
- Qualidade de correspondência PageView/AssistiuTutorial: 6.1/10 ("Atualização recomendada").
- Diagnóstico: 3 avisos ativos (mesma contagem de ontem — provavelmente value/currency no CompleteRegistration, cobertura CAPI e confirmação de domínio; não reabertos em detalhe).

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum.
- CPA conjunto > R$ 25 após R$ 100: Confeitaria R$ 145,34 com CPA R$ 4,04 — ok. Lanches < R$ 100.
- Frequência > 3: não (máx. 1,25).
- Aprendizado (72 h) terminou 17/10 14:40 — edições liberadas, preferencialmente em lote amanhã (19/10).

**Propostas (aguardam ok)**
1. (repete) Criar públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d", "Vídeo 50% 30d".
2. (repete) Troca em lote 19/10 + exclusão de cadastrados/compradores nos 2 conjuntos, tudo na mesma edição (reinicia aprendizado uma vez só). Nenhum anúncio bate a regra de pausa; se quiser abrir espaço para reservas 05/06/01: pausar anuncio-14 (CPA R$ 8,66, sem entrega) e anúncios sem entrega (03, 08, 10, 15).
3. (repete) Confirmar domínio precificaiapp.com no dataset; `value: 0, currency: 'BRL'` no CompleteRegistration (código).
4. **Ativação travada em 2 há 3 dias** com ~59 cadastros: prioridade investigar no Supabase se os cadastros criam insumo/produto (onboarding) ou se o disparo do `Ativacao` está quebrado. Sem isso, a campanha gera cadastro mas não sabemos se gera uso.

---

## 19/10/2026 (leitura às 09:23) — dia 5

**Ritmo de gasto**
- Ontem (18/10, dia cheio): R$ 59,19 vs. esperado R$ 56,70 (+4%, dentro da faixa).
- Acumulado (14/10–19/10 09:23): R$ 287,58 vs. esperado ≈ R$ 271,06 (4,78 dias × R$ 56,70) → **+6%, dentro da faixa**. Restam R$ 279,41 para ~5,6 dias (≈ R$ 49,80/dia).
- Campanha acumulada: **83 cadastros (R$ 3,46/cadastro)**; ontem 19 cadastros (R$ 3,12) — melhor dia até agora.
- Obs.: gasto calculado como impressões × CPM (confere com resultados × custo por resultado).

**Conjuntos — ontem / acumulado**

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | Freq. ontem | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | Cad. acum. | CPA acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | R$ 38,43 | 2.466 | 68 | 2,76% | 7 | R$ 5,49 | 1,09 | R$ 190,62 | 10.643 | 316 | 2,97% | 46 | R$ 4,14 | 1,43 |
| Lanches e delivery | Ativo | R$ 20,77 | 1.282 | 34 | 2,65% | 12 | R$ 1,73 | 1,12 | R$ 96,96 | 5.160 | 135 | 2,62% | 37 | R$ 2,62 | 1,27 |

**Anúncios — ontem (18/10) e acumulado**

| Anúncio | Conj. | Status | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | Freq. | Gasto acum. | Cad. acum. | CPA acum. | CTR acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-11 | Conf. | Ativo | R$ 27,84 | 1.556 | 55 | 3,53% | 4 | R$ 6,96 | 1,08 | R$ 100,11 | 24 | R$ 4,17 | 3,87% | 1,24 |
| anuncio-07 | Lanches | Ativo | R$ 14,48 | 739 | 20 | 2,71% | 8 | R$ 1,81 | 1,09 | R$ 67,34 | 26 | R$ 2,59 | 2,54% | 1,25 |
| anuncio-13 | Conf. | Ativo | R$ 9,42 | 871 | 13 | 1,49% | 3 | R$ 3,14 | 1,03 | R$ 58,56 | 17 | R$ 3,45 | 2,07% | 1,29 |
| anuncio-04 | Lanches | Ativo | R$ 5,97 | 518 | 13 | 2,51% | 3 | R$ 1,99 | 1,07 | R$ 22,68 | 9 | R$ 2,52 | 2,58% | 1,26 |
| anuncio-09 | Lanches | Ativo | R$ 0,31 | 24 | 1 | 4,17% | 1 | R$ 0,31 | 1,09 | R$ 3,27 | 2 | R$ 1,64 | 3,33% | 1,19 |
| anuncio-12 | Conf. | Ativo | R$ 0,29 | 6 | 0 | — | 0 | — | 1,00 | R$ 1,64 | 1 | R$ 1,64 | 2,99% | 1,18 |
| anuncio-16 | Conf. | Ativo | R$ 0,08 | 4 | 0 | — | 0 | — | 1,00 | R$ 3,45 | 1 | R$ 3,45 | 6,56% | 1,13 |
| anuncio-02 | Lanches | Ativo | ~R$ 0 | 1 | 0 | — | 0 | — | 1,00 | R$ 0,44 | 0 | — | 4,55% | 1,16 |
| anuncio-14 | Conf. | **Desativado** | ~R$ 0,80 | — | — | — | 0 | — | — | ≈ R$ 26,82 | 3 | R$ 8,94 | — | 1,14 |
| anuncio-03 / 08 / 10 / 15 | — | Ativo | ~R$ 0 | ~0 | 0 | — | 0 | — | — | ≈ R$ 1,38 / 0,75 / 1,29 / 0,09 | 0 | — | — | — |

Observações:
- **anuncio-14 está "Desativado"** — pausa feita fora desta tarefa (não foi pela varredura). Nenhuma reserva (05/06/01) apareceu na conta (continuam 13 anúncios). Nenhum reprovado/com problema.
- Lanches teve o melhor dia (12 cadastros, CPA R$ 1,73), puxado por anuncio-07 (8 cad.). Confeitaria piorou ontem (CPA R$ 5,49; anuncio-11 R$ 6,96 e anuncio-13 CTR 1,49%), mas acumulado segue bom.
- anuncio-11 passou de R$ 100 acumulados (24 cad., CPA R$ 4,17). Entrega segue concentrada em 11/07/13/04 (87% do gasto acumulado).

**Gerenciador de Eventos (dataset 1416674450624075; período padrão 21/09–18/10)**
- PageView 471 (último há 25 min), Concluir inscrição 96 (último há 30 min, 2 conjuntos), AbrirNoChrome 46, PrecoRapidoVisto 30, PrecoRapido 15, PrecoRapidoPulou 15, AbrirNoSafari 9, AbriuPeloApp 7, AssistiuTutorial 7, AssistiuComoFunciona 5, PrecoRapidoProximo 4, InstalouApp 3, **Ativacao 3 (último há 22 h — subiu de 2)**, TabelaPrecosEnviada 2, TabelaPrecosPronta 1. InitiateCheckout/Purchase: nenhum.
- Diagnóstico — 4 avisos ativos:
  1. **Novo (19/10):** "AssistiuTutorial — Os eventos do servidor não são desduplicados": pixel + servidor sem `event_id`; evento contado em dobro.
  2. CompleteRegistration sem value/currency (100%, 2 conjuntos) — já registrado.
  3. Cobertura CAPI baixa em PageView (servidor enviou 399 eventos a menos que o pixel em 7 dias).
  4. Confirmar domínio precificaiapp.com na lista de permissões.

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum.
- CPA conjunto > R$ 25 após R$ 100: Confeitaria R$ 190,62 com CPA R$ 4,14 — ok. Lanches R$ 96,96 (quase R$ 100), CPA R$ 2,62 — ok.
- Frequência > 3: não (máx. 1,43).
- Hoje (19/10) é a data sugerida para troca em lote.

**Propostas (aguardam ok)**
1. Troca em lote hoje (opcional — nenhum anúncio bate a regra de pausa): com anuncio-14 já desativado, subir reserva **anuncio-05** em Confeitaria? Obs.: 05/06/01 — conferir em textos-rodada-1.md a qual conjunto cada uma pertence. Anúncios sem entrega (02, 03, 08, 10, 15) não custam nada; pausar é só limpeza.
2. Na mesma edição: exclusão de cadastrados + compradores nos 2 conjuntos (reinicia aprendizado uma vez só). Com CPA R$ 3,46 e 5,6 dias restantes, também é razoável **não mexer** e deixar rodar até o fim.
3. (repete) Criar públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d", "Vídeo 50% 30d" (não afeta veiculação).
4. (código) `event_id` compartilhado pixel/CAPI no AssistiuTutorial (novo aviso); `value: 0, currency: 'BRL'` no CompleteRegistration; confirmar domínio precificaiapp.com.
5. Ativação ainda baixa (3 vs. ~83 cadastros atribuídos / 96 CompleteRegistration): investigar no Supabase uso real dos cadastros de 14–19/10.

---

## 19/10/2026 (10:07) — REVISÃO DE CORTE (dia 5)

Período 14/10–19/10 (Máximo). Campanha: R$ 288,93 gastos, 83 cadastros, R$ 3,48/cadastro. Restam R$ 278,06 para ~5,6 dias (≈ R$ 49,80/dia).

**Mudança já feita hoje (fora desta tarefa, antes das 10:07):** desligados 02, 03, 08, 10 (Lanches) e 14, 15 (Confeitaria); criados **anuncio-17** (Quiz da marmita) e **anuncio-19** (Seu preço em 30 s) — "Preparando" — e **anuncio-18** (Quiz do brownie) — "Em análise". Conjunto de cada um segundo `video/entregas/anuncios-17-19-textos.md` (17 e 19 → Lanches, 18 → Confeitaria); não conferido na tela. Reservas 05/06/01 não foram usadas. Agora: Lanches = 04, 07, 09, 17, 19; Confeitaria = 11, 12, 13, 16, 18.

**Por anúncio (Máximo)** — vídeo: "3s/impr." = reproduções de 3 s ÷ impressões (gancho); "50%/3s" = reproduções de 50% ÷ de 3 s (retenção); "100%" = reproduções completas.

| Anúncio | Conj. | Argumento | Status | Gasto | Impr. | CTR link | Cad. | CPA | Freq. | 3s/impr. | 50%/3s | 100% |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-07 | Lanches | curiosidade (quiz) | Ativo | R$ 67,44 | 3.475 | 2,53% | 26 | R$ 2,59 | 1,25 | 25% | 68% | 302 |
| anuncio-04 | Lanches | ingrediente subiu | Ativo | R$ 22,78 | 1.447 | 2,56% | 9 | R$ 2,53 | 1,26 | 37% | 44% | 116 |
| anuncio-09 | Lanches | facilidade (sem planilha) | Ativo | R$ 3,27 | 150 | 3,33% | 2 | R$ 1,64 | 1,19 | 16% | 29% | 3 |
| anuncio-03 | Lanches | delivery | Desligado | R$ 1,38 | 52 | 1,92% | 0 | — | 1,08 | 27% | 79% | 5 |
| anuncio-10 | Lanches | meta diária | Desligado | R$ 1,29 | 45 | 4,44% | 0 | — | 1,05 | 24% | 36% | 2 |
| anuncio-08 | Lanches | demonstração | Desligado | R$ 0,76 | 3 | — | 0 | — | 1,00 | — | — | — |
| anuncio-02 | Lanches | prejuízo | Desligado | R$ 0,44 | 22 | 4,55% | 0 | — | 1,16 | 50% | 73% | 5 |
| anuncio-17 / 19 | Lanches | marmita (quiz) / preço em 30 s | Preparando | R$ 0 | — | — | — | — | — | — | — | — |
| anuncio-11 | Conf. | bolo | Ativo | R$ 100,95 | 4.919 | 3,82% | 24 | R$ 4,21 | 1,24 | 34% | 60% | 547 |
| anuncio-13 | Conf. | cento | Ativo | R$ 58,61 | 4.490 | 2,07% | 17 | R$ 3,45 | 1,29 | 26% | 67% | 397 |
| anuncio-14 | Conf. | kit | Desligado | R$ 26,81 | 1.113 | 2,25% | 3 | R$ 8,94 | 1,14 | 38% | 53% | 51 |
| anuncio-16 | Conf. | receitas base prontas | Ativo | R$ 3,45 | 122 | 6,56% | 1 | R$ 3,45 | 1,13 | 29% | 57% | 12 |
| anuncio-12 | Conf. | receita base | Ativo | R$ 1,64 | 67 | 2,99% | 1 | R$ 1,64 | 1,18 | 40% | 37% | 5 |
| anuncio-15 | Conf. | cupcake | Desligado | R$ 0,09 | 1 | — | 0 | — | 1,00 | — | — | — |
| anuncio-18 | Conf. | brownie (quiz) | Em análise | R$ 0 | — | — | — | — | — | — | — | — |

Classificação de qualidade "Abaixo da média (últimos 20%)" em 11, 13, 07 e 14; engajamento e conversão "Acima da média" nos quatro.

**Por conjunto (Máximo)**

| Conjunto | Gasto | Impr. | Alcance | CTR link | Cad. | CPA | Freq. | 3s/impr. | 50%/3s | 100%/impr. | Mín. R$ 200 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | R$ 191,55 | 10.712 | 7.472 | 2,95% | 46 | R$ 4,16 | 1,43 | 31% | 61% | 9,4% | ok (passa de R$ 200 hoje) |
| Lanches e delivery | R$ 97,38 | 5.198 | 4.085 | 2,60% | 37 | R$ 2,63 | 1,27 | 29% | 59% | 8,3% | no limite: faltam R$ 102,62 em ~5,6 dias (R$ 18,40/dia); média dos últimos 4 dias R$ 20,40/dia. Fecha em ≈ R$ 210, com folga de ~R$ 10. |

**LISTA DE CORTE (regras: gasto > R$ 30 e 0 cadastros; ou CPA > 2× média do conjunto com gasto > R$ 40)**
- Lanches (limite 2 × R$ 2,63 = R$ 5,26): nenhum anúncio.
- Confeitaria (limite 2 × R$ 4,16 = R$ 8,32): nenhum. O anuncio-14 (CPA R$ 8,94) passou do limite de CPA, mas gastou só R$ 26,81. Já estava desligado.
- **Resultado: lista vazia.** Nenhuma reserva (05/06/01) precisa entrar. A troca de hoje já cobriu os candidatos fracos (14) e os anúncios sem entrega.
- Observação: Lanches tem agora 2 anúncios novos em aprendizado. Se 17/19 não entregarem até 21/10, a reserva 05 (Achômetro) é a próxima opção para Lanches. Confeitaria não tem reserva.

**Públicos de remarketing/exclusão**
- Hoje existem só "FB - engajou Pagina 60d", "IG - engajou 60d" e "Site - visitantes 30d" (todos criados em 14/10, abaixo de 1.000 pessoas).
- Pixel: ~96 CompleteRegistration em 28 dias, 83 atribuídos aos anúncios. Já dá para criar os públicos e usá-los para **exclusão**. Para **remarketing** ainda é pouco: o mínimo útil fica em torno de 100 pessoas que deram match.
- Proposta: criar "Site - cadastrados 60d" (CompleteRegistration), "Site - compradores 180d" (Purchase, vazio por enquanto), "Iniciou checkout 30d" e "Vídeo 50% 30d" (cerca de 2.900 reproduções de 50% somando os dois conjuntos; é o único público com tamanho para remarketing na R2). Criar um público não mexe na veiculação.
- Exclusão de cadastrados nos 2 conjuntos: o aprendizado já reiniciou hoje com os anúncios novos, então se for fazer, que seja **hoje**, na mesma janela. Com frequência entre 1,27 e 1,43, o desperdício com quem já se cadastrou é pequeno. Não fazer também é razoável.

**Leitura**
- **Nicho:** Lanches e delivery ganha no custo: R$ 2,63 contra R$ 4,16, 37% mais barato, e também leva mais gente ao primeiro preço (≈ 30% segundo a análise de 19/10 em `anuncios-17-19-roteiros.md`). O evento `Ativacao` está em 3 no total e não serve para comparar os nichos. Confeitaria tem mais volume: o Meta põe 66% da verba nela, com CTR um pouco maior (2,95% contra 2,60%).
- **Argumentos que estão vencendo:**
  - **curiosidade/quiz** (07): melhor volume de Lanches, CPA R$ 2,59 e a melhor retenção (68% de 50%/3s). Isso apoia os quizzes novos 17 e 18.
  - **ingrediente** (04): CPA R$ 2,53, o melhor gancho de Lanches (37%), mas a retenção cai (44%).
  - **cento** (13): R$ 3,45, mais barato que o bolo, apesar do CTR menor.
  - **bolo** (11): maior volume e maior CTR (3,82%), mas R$ 4,21.
- **Perdeu:** kit (14), com R$ 8,94.
- **Sem dado (o Meta quase não entregou):** prejuízo, delivery, demonstração, meta diária, cupcake. Facilidade (09), receita base (12) e receitas prontas (16) têm 1 ou 2 cadastros cada, sem significância.
- **Qualidade:** 11, 13 e 07 estão nos "últimos 20%" de qualidade, mesmo convertendo bem. Vale observar se o CPM sobe; hoje está entre R$ 13 e R$ 21.

**Decisão pedida ao Erick (nada executado):**
1. Lista de corte vazia: confirmar que não entra nenhuma reserva agora.
2. Ok para criar os 4 públicos (sem impacto na veiculação)?
3. Exclusão de cadastrados nos 2 conjuntos hoje (mesma janela de aprendizado) ou deixar para a R2?

---

## 20/10/2026 (leitura às 09:32) — dia 6

**Ritmo de gasto**
- Ontem (19/10, dia cheio): ≈ R$ 56,3 (soma dos anúncios R$ 56,27; conjuntos 19 × R$ 1,90 + 14 × R$ 1,44) vs. esperado R$ 56,70 (−1%, dentro da faixa).
- Acumulado (14/10 14:40 – 20/10 09:32, 5,79 dias): ≈ R$ 342 (campanha 112 × R$ 3,06; soma dos anúncios R$ 341,77) vs. esperado ≈ R$ 328 → **+4%, dentro da faixa**. Restam ≈ R$ 225 para ~4,6 dias (≈ R$ 49/dia).
- Campanha acumulada: **112 cadastros (R$ 3,06/cadastro)**, alcance 13.153, freq. 1,47, tag "Alto desempenho", "2 recomendações" (não abertas). Ontem **33 cadastros (R$ 1,71)** — melhor dia da campanha (anterior: 19 em 18/10).
- Obs.: a coluna "Valor gasto" dos conjuntos/campanha não rolou na tela; gasto = resultados × custo por resultado (confere com a soma dos anúncios).

**Conjuntos — ontem / acumulado** (impressões/cliques/CTR = soma dos anúncios de cada conjunto)

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | Alcance ontem | Freq. ontem | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | Cad. acum. | CPA acum. | Alcance acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | ≈ R$ 36,1 | 2.508 | 89 | 3,55% | 19 | R$ 1,90 | 2.263 | 1,11 | ≈ R$ 224,3 | 12.961 | 392 | 3,02% | 63 | R$ 3,56 | 8.823 | 1,47 |
| Lanches e delivery | Ativo | ≈ R$ 20,2 | 1.211 | 48 | 3,96% | 14 | R$ 1,44 | 1.044 | 1,16 | ≈ R$ 118,1 | 6.359 | 189 | 2,97% | 49 | R$ 2,41 | 4.845 | 1,31 |

Lanches passou do mínimo de R$ 200? **Não** — ≈ R$ 118 acumulados; faltam ≈ R$ 82 em 4,6 dias (R$ 17,8/dia; ontem fez R$ 20,2). Fecha perto do mínimo, sem folga.

**Anúncios — ontem (19/10) e acumulado.** Agora são 20 anúncios: entraram **anuncio-20** (pizza, Lanches), **anuncio-21** (bolo de chocolate, Confeitaria), **anuncio-12-v2** e **anuncio-13-v2** (Confeitaria, versões com rendimento corrigido); 12 e 13 originais foram desativados. Todos os ativos estão "Ativo" (18 saiu de "Em análise"); nenhum reprovado ou com problema.

| Anúncio | Conj. | Status | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | Freq. | Gasto acum. | Impr. acum. | Cad. acum. | CPA acum. | CTR acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-11 | Conf. | Ativo | R$ 28,99 | 1.893 | 71 | 3,75% | 15 | R$ 1,93 | 1,06 | R$ 125,35 | 6.525 | 37 | R$ 3,39 | 3,79% | 1,24 |
| anuncio-17 | Lanches | Ativo | R$ 9,70 | 535 | 27 | 5,05% | 6 | R$ 1,62 | 1,24 | R$ 13,76 | 709 | 8 | R$ 1,72 | 4,80% | 1,25 |
| anuncio-07 | Lanches | Ativo | R$ 5,93 | 350 | 8 | 2,29% | 4 | R$ 1,48 | 1,05 | R$ 70,56 | 3.671 | 29 | R$ 2,43 | 2,59% | 1,26 |
| anuncio-18 | Conf. | Ativo | R$ 3,43 | 257 | 10 | 3,89% | 2 | R$ 1,72 | 1,18 | R$ 5,42 | 376 | 3 | R$ 1,81 | 3,19% | 1,25 |
| anuncio-04 | Lanches | Ativo | R$ 3,21 | 249 | 7 | 2,81% | 3 | R$ 1,07 | 1,07 | R$ 23,96 | 1.577 | 9 | R$ 2,66 | 2,54% | 1,29 |
| anuncio-13 | Conf. | **Desativado** | R$ 1,43 | 129 | 3 | 2,33% | 1 | R$ 1,43 | 1,02 | R$ 58,71 | 4.503 | 17 | R$ 3,45 | 2,07% | 1,29 |
| anuncio-21 | Conf. | Ativo (novo) | R$ 1,26 | 129 | 3 | 2,33% | 0 | — | 1,04 | R$ 1,53 | 160 | 0 | — | 1,88% | 1,07 |
| anuncio-20 | Lanches | Ativo (novo) | R$ 0,96 | 52 | 5 | 9,62% | 1 | R$ 0,96 | 1,04 | R$ 2,32 | 112 | 1 | R$ 2,32 | 8,93% | 1,09 |
| anuncio-13-v2 | Conf. | Ativo (novo) | R$ 0,60 | 76 | 2 | 2,63% | 1 | R$ 0,60 | 1,07 | R$ 0,61 | 78 | 1 | R$ 0,61 | 2,56% | 1,08 |
| anuncio-16 | Conf. | Ativo | R$ 0,27 | 9 | 0 | — | 0 | — | 1,00 | R$ 3,58 | 128 | 1 | R$ 3,58 | 6,25% | 1,13 |
| anuncio-19 | Lanches | Ativo | R$ 0,20 | 16 | 0 | — | 0 | — | 1,00 | R$ 0,21 | 17 | 0 | — | — | 1,00 |
| anuncio-09 | Lanches | Ativo | R$ 0,11 | 6 | 1 | 16,67% | 0 | — | 1,00 | R$ 3,28 | 151 | 2 | R$ 1,64 | 3,31% | 1,20 |
| anuncio-14 | Conf. | Desativado | R$ 0,11 | 7 | 0 | — | 0 | — | 1,00 | R$ 26,81 | 1.113 | 3 | R$ 8,94 | 2,25% | 1,14 |
| anuncio-12 | Conf. | **Desativado** | R$ 0,03 | 2 | 0 | — | 0 | — | 1,00 | R$ 1,67 | 69 | 1 | R$ 1,67 | 2,90% | 1,17 |
| anuncio-12-v2 | Conf. | Ativo (novo) | R$ 0,02 | 6 | 0 | — | 0 | — | 1,20 | R$ 0,04 | 8 | 0 | — | — | 1,14 |
| anuncio-02 / 08 | Lanches | Desativado | R$ 0,01 cada | 2 / 1 | 0 | — | 0 | — | 1,00 | R$ 0,44 / 0,76 | 22 / 3 | 0 | — | — | — |
| anuncio-03 / 10 / 15 | — | Desativado | R$ 0 | 0 | 0 | — | 0 | — | — | R$ 1,38 / 1,29 / 0,09 | 52 / 45 / 1 | 0 | — | — | — |

Observações:
- O Meta concentrou ontem 51% do gasto no anuncio-11 (15 cadastros, R$ 1,93 — melhor dia dele). anuncio-17 (quiz da marmita) estreou bem: 6 cadastros a R$ 1,62 e CTR 5,05%, o maior entre os que entregam.
- Novos com pouca entrega: anuncio-19 (R$ 0,21 acumulados), anuncio-12-v2 (R$ 0,04), anuncio-21 (R$ 1,53, 0 cadastros). Ainda sem leitura; 72 h de aprendizado contam a partir de 19/10.
- Classificação de qualidade "Abaixo da média": 11 e 13 (últimos 20%), 07 e 14 (últimos 35%); engajamento e conversão "Acima da média" nos quatro. CPM dos principais: 11 R$ 19,21, 07 R$ 19,22, 17 R$ 19,41, 04 R$ 15,19, 13 R$ 13,04 — estável.
- Desativação de 12/13 e criação de 20/21/12-v2/13-v2 foram feitas fora desta tarefa (19/10, tarde). Reservas 05/06/01 continuam não usadas.

**Gerenciador de Eventos (dataset 1416674450624075; período padrão 22/09–19/10)**
- PageView 582 (há 39 min), **Concluir inscrição 148** (há 59 min, 2 conjuntos; era 96 ontem), AbrirNoChrome 59, PrecoRapidoVisto 58, PrecoRapido 25, **PrimeiroPreco 22 (novo, 7,7/10)**, PrecoRapidoPulou 22, AbriuPeloApp 17, PrimeiroPrecoVisto 10 (novo), AbrirNoSafari 10, InstalouApp 10 (era 3), AssistiuComoFunciona 9, AssistiuTutorial 7, PrecoRapidoProximo 6, WhatsAppLembretesOk 6 (novo), **Ativacao 5 (há 21 h; era 3)**, TabelaPrecosEnviada 3, TabelaPrecosPronta 2. InitiateCheckout/Purchase: nenhum.
- Atividade diária (gráfico): 19/10 teve 289 eventos, recorde (18/10: 183).
- Diagnóstico — **3 avisos ativos** (o de desduplicação do AssistiuTutorial sumiu da lista):
  1. Cobertura CAPI baixa agora apontada em **CompleteRegistration**: servidor enviou 97 eventos a menos que o pixel nos últimos 7 dias (detectado 16/10).
  2. CompleteRegistration sem value/currency (100%, 2 conjuntos).
  3. Confirmar domínio precificaiapp.com na lista de permissões.

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum.
- CPA conjunto > R$ 25 após R$ 100: Confeitaria R$ 3,56, Lanches R$ 2,41 — ok.
- Frequência > 3: não (máx. 1,47).
- 72 h de aprendizado dos novos (17/18/19 de 19/10; 20/21/12-v2/13-v2 de 19/10 à tarde) terminam em 22/10.

**Propostas (aguardam ok)**
1. Nenhum corte. Se 19, 21 e 12-v2 continuarem sem entrega em 22/10, a reserva **anuncio-05** (Achômetro) segue como próxima para Lanches; Confeitaria não tem reserva.
2. (repete) Criar os públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d" e "Vídeo 50% 30d" — com 148 CompleteRegistration já servem para exclusão; não afetam veiculação.
3. (código) `value: 0, currency: 'BRL'` no CompleteRegistration; enviar CompleteRegistration também pelo servidor com `event_id` igual ao do pixel (cobertura CAPI); confirmar domínio precificaiapp.com.
4. Ativação continua baixa (5 contra 112 cadastros atribuídos): seguir a investigação no Supabase; o evento novo PrimeiroPreco (22) é o melhor sinal intermediário até lá.
5. Campanha termina 25/10 00:00 com ≈ R$ 225 por gastar; ritmo atual (R$ 56/dia) deixa ≈ R$ 0–30 sobrando — ok.

---

## 21/10/2026 (leitura às 09:31) — dia 7

**Ritmo de gasto**
- Ontem (20/10, dia cheio): **R$ 52,80** (campanha 15 × R$ 3,52; soma dos anúncios R$ 52,84) vs. esperado R$ 56,70 (−7%, dentro da faixa).
- Acumulado (14/10 14:40 – 21/10 09:31, 6,79 dias): **≈ R$ 390,5** (campanha 128 × R$ 3,05; 22.492 impr. × CPM R$ 17,37; soma dos anúncios R$ 390,5) vs. esperado ≈ R$ 385 → **+1%, dentro da faixa**. Restam ≈ R$ 176 para 3,6 dias (≈ R$ 49/dia).
- Campanha acumulada: **128 cadastros (R$ 3,05/cadastro)**, 22.492 impressões, 684 cliques no link, CTR link 3,04%, CPC R$ 0,57, alcance 15.014, freq. 1,50, tag "Alto desempenho", "2 recomendações" (não abertas). Ontem **15 cadastros (R$ 3,52)**, alcance 2.987, freq. 1,11, 106 cliques, CTR 3,19% — queda forte frente a 19/10 (33 cad., R$ 1,71); CTR e CPC seguiram iguais, caiu a conversão pós-clique.
- Obs.: coluna "Valor gasto" do anuncio-20 ontem não renderizou (≈ R$ 6,84 por impressões × CPM); demais valores lidos direto.

**Conjuntos — ontem / acumulado**

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | LPV | Cad. ontem | CPA ontem | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | LPV acum. | Cad. acum. | CPA acum. | Alcance acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | R$ 31,43 | 2.073 | 73 | 3,52% | 19 | 10 | R$ 3,14 | ≈ R$ 253,5 | 14.983 | 468 | 3,12% | 157 | 75 | R$ 3,38 | 9.934 | 1,51 |
| Lanches e delivery | Ativo | R$ 21,41 | 1.250 | 33 | 2,64% | 11 | 5 | R$ 4,28 | ≈ R$ 137,3 | 7.505 | 216 | 2,88% | 92 | 53 | R$ 2,59 | 5.499 | 1,36 |

Lanches passou do mínimo de R$ 200? **Não** — ≈ R$ 137; faltam ≈ R$ 63 em 3,6 dias (R$ 17,5/dia; ontem fez R$ 21,4). Fecha perto do mínimo, sem folga (igual a ontem).

**Anúncios — ontem (20/10) e acumulado.** 20 anúncios; 11 ativos, 9 desativados (02, 03, 08, 10, 12, 13, 14, 15; 12 e 13 originais desligados em 19/10). Nenhum reprovado, "Em análise" ou com problema. anuncio-16 ativo mas sem entrega ontem.

| Anúncio | Conj. | Status | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | Freq. | Gasto acum. | Impr. acum. | Cad. acum. | CPA acum. | CTR acum. | Alcance acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-11 | Conf. | Ativo | R$ 18,24 | 1.129 | 45 | 3,99% | 7 | R$ 2,61 | 1,06 | R$ 140,86 | 7.573 | 46 | R$ 3,06 | 3,86% | 6.005 | 1,26 |
| anuncio-18 | Conf. | Ativo | R$ 11,42 | 772 | 26 | 3,37% | 2 | R$ 5,71 | 1,15 | R$ 17,53 | 1.191 | 5 | R$ 3,51 | 3,44% | 959 | 1,24 |
| anuncio-17 | Lanches | Ativo | R$ 8,86 | 421 | 12 | 2,85% | 5 | R$ 1,77 | 1,17 | R$ 20,29 | 1.032 | 11 | R$ 1,84 | 3,97% | 788 | 1,31 |
| anuncio-20 | Lanches | Ativo | ≈ R$ 6,84 | 413 | 12 | 2,91% | 0 | — | 1,10 | R$ 9,09 | 526 | 1 | R$ 9,09 | 3,61% | 460 | 1,14 |
| anuncio-07 | Lanches | Ativo | R$ 4,12 | 265 | 5 | 1,89% | 0 | — | 1,05 | R$ 74,80 | 3.927 | 30 | R$ 2,49 | 2,60% | 3.068 | 1,28 |
| anuncio-04 | Lanches | Ativo | R$ 1,56 | 146 | 4 | 2,74% | 0 | — | 1,09 | R$ 25,75 | 1.724 | 9 | R$ 2,86 | 2,55% | 1.328 | 1,30 |
| anuncio-21 | Conf. | Ativo | R$ 1,49 | 140 | 2 | 1,43% | 1 | R$ 1,49 | 1,04 | R$ 2,93 | 284 | 1 | R$ 2,93 | 1,76% | 257 | 1,11 |
| anuncio-13-v2 | Conf. | Ativo | R$ 0,25 | 27 | 0 | — | 0 | — | 1,08 | R$ 0,89 | 108 | 1 | R$ 0,89 | 1,85% | 90 | 1,20 |
| anuncio-12-v2 | Conf. | Ativo | R$ 0,03 | 5 | 0 | — | 0 | — | 1,00 | R$ 0,07 | 13 | 0 | — | — | 11 | 1,18 |
| anuncio-19 | Lanches | Ativo | R$ 0,02 | 2 | 0 | — | 0 | — | 1,00 | R$ 0,28 | 20 | 0 | — | — | 19 | 1,05 |
| anuncio-09 | Lanches | Ativo | R$ 0,01 | 3 | 0 | — | 0 | — | 1,00 | R$ 3,29 | 154 | 2 | R$ 1,65 | 3,25% | 129 | 1,19 |
| anuncio-16 | Conf. | Ativo | R$ 0 | 0 | 0 | — | 0 | — | — | R$ 3,58 | 128 | 1 | R$ 3,58 | 6,25% | 113 | 1,13 |
| anuncio-13 | Conf. | Desativado | R$ 0 | 0 | 0 | — | 0 | — | — | R$ 58,71 | 4.503 | 17 | R$ 3,45 | 2,07% | 3.488 | 1,29 |
| anuncio-14 | Conf. | Desativado | R$ 0 | 0 | 0 | — | 0 | — | — | R$ 26,81 | 1.113 | 3 | R$ 8,94 | 2,25% | 975 | 1,14 |
| anuncio-12 | Conf. | Desativado | R$ 0 | 0 | 0 | — | 0 | — | — | R$ 1,67 | 69 | 1 | R$ 1,67 | 2,90% | 59 | 1,17 |
| anuncio-03 / 10 / 08 / 02 / 15 | — | Desativado | R$ 0 | 0 | 0 | — | 0 | — | — | R$ 1,38 / 1,29 / 0,76 / 0,44 / 0,09 | 52 / 45 / 3 / 22 / 1 | 0 | — | — | — | — |

Observações:
- Meta concentrou ontem 35% do gasto no anuncio-11 (7 cad., R$ 2,61) e 22% no anuncio-18 (2 cad., R$ 5,71 — pior dia dele; acumulado R$ 3,51 ainda ok). anuncio-17 segue o mais eficiente entre os que entregam (5 cad., R$ 1,77; acum. R$ 1,84, CTR 3,97%).
- anuncio-20 (pizza): R$ 9,09 acumulados, 1 cadastro, CTR 3,61% bom mas conversão fraca — ainda abaixo do gatilho de R$ 30. anuncio-21: R$ 2,93, 1 cad. anuncio-19 (R$ 0,28) e anuncio-12-v2 (R$ 0,07) continuam sem entrega real.
- anuncio-07 e 04 (Lanches) tiveram 0 cadastro ontem com R$ 5,7 somados; nada a fazer.
- Classificação de qualidade "Abaixo da média (últimos 35%)" em 11, 07 e 13; engajamento e conversão "Acima da média" nos três. CPM: 11 R$ 18,60, 07 R$ 19,05, 17 R$ 19,66, 18 R$ 14,72, 04 R$ 14,94, 20 R$ 17,28 — estável.
- Reservas 05/06/01 continuam não usadas.

**Gerenciador de Eventos (dataset 1416674450624075; período padrão 23/09–20/10)**
- PageView 648 (há 50 min), **Concluir inscrição 177** (há 1 h, 2 conjuntos, 7,7/10; era 148 ontem → +29, enquanto os anúncios atribuíram 15), PrecoRapidoVisto 73, AbrirNoChrome 65, **PrimeiroPreco 34** (era 22), PrecoRapido 30, AbriuPeloApp 28, PrecoRapidoPulou 26, PrimeiroPrecoVisto 15, AssistiuComoFunciona 11, AbrirNoSafari 11, InstalouApp 10, PrecoRapidoProximo 8, WhatsAppLembretesOk 7, AssistiuTutorial 7, **Ativacao 7 (há 4 h; era 5)**, TabelaPrecosEnviada 3, TabelaPrecosPronta 3. InitiateCheckout/Purchase: nenhum.
- Atividade diária (gráfico): 20/10 teve 179 eventos (19/10: 289, recorde).
- Diagnóstico — **5 avisos ativos (eram 3; 2 novos detectados hoje, 21/10)**:
  1. **NOVO** `pixel_aam_or_mam_not_setup`: correspondência avançada (manual ou automática) não habilitada — "pode afetar negativamente a atribuição e os resultados".
  2. **NOVO** `s2s_redundant_events_not_deduped` em **PrimeiroPreco**: evento enviado pelo pixel E pelo servidor sem `event_id` → contado em dobro.
  3. CompleteRegistration sem value/currency (100%, 2 conjuntos) — repete.
  4. Cobertura CAPI baixa, agora apontada em **PageView**: servidor enviou 589 eventos a menos que o pixel nos últimos 7 dias (detectado 16/10) — repete (ontem estava em CompleteRegistration).
  5. Confirmar domínio precificaiapp.com na lista de permissões — repete.
- Reprovações / avisos de política: nenhum.

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum.
- CPA conjunto > R$ 25 após R$ 100: Confeitaria R$ 3,38, Lanches R$ 2,59 — ok.
- Frequência > 3: não (máx. 1,51).
- 72 h de aprendizado dos novos (17/18/19 de 19/10 manhã; 20/21/12-v2/13-v2 de 19/10 à tarde) terminam amanhã, 22/10.

**Propostas (aguardam ok)**
1. Nenhum corte hoje. Em 22/10 (fim das 72 h): se anuncio-19 e anuncio-12-v2 seguirem sem entrega, propor desligar os dois e subir a reserva **anuncio-05** (Achômetro) no Lanches; anuncio-20 fica em observação (1 cad. em R$ 9,09). Com só 3,6 dias restantes, trocas valem pouco — alternativa é não mexer e deixar o Meta terminar.
2. (repete) Criar os públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d" e "Vídeo 50% 30d" — 177 CompleteRegistration já servem para exclusão; úteis para a Rodada 2 mesmo que a R1 acabe.
3. (código) **Novo:** mandar `event_id` igual no pixel e no servidor para **PrimeiroPreco** (ou enviar só por um canal) — hoje está contando em dobro. Repete: `value: 0, currency: 'BRL'` no CompleteRegistration; cobertura CAPI (PageView 589 a menos em 7 d); confirmar domínio precificaiapp.com.
4. (configuração, precisa de ok) Ligar **correspondência avançada automática** no Gerenciador de Eventos (Configurações do dataset) — novo aviso; melhora atribuição sem mexer na campanha.
5. Ativação segue baixa (7 contra 128 cadastros atribuídos; PrimeiroPreco 34): manter investigação no Supabase.
6. Campanha termina 25/10 00:00 com ≈ R$ 176 por gastar; ritmo atual (R$ 53/dia) deixa ≈ R$ 0 sobrando — ok. Lanches deve fechar em ≈ R$ 200 (no limite do mínimo).

---

## 22/10/2026 (leitura às 09:40) — dia 8

**Ritmo de gasto**
- Ontem (21/10, dia cheio): **R$ 45,86** (soma dos conjuntos; soma dos anúncios R$ 45,80) vs. esperado R$ 56,70 (−19%, dentro da faixa). Queda frente a 20/10 (R$ 52,80) — 3 anúncios do Lanches foram desativados ao longo do dia (ver abaixo).
- Acumulado (14/10 14:40 – 22/10 09:40, 7,79 dias): **R$ 436,58** (Confeitaria 281,02 + Lanches 155,56) vs. esperado ≈ R$ 441,8 → **−1%, dentro da faixa**. Restam ≈ R$ 130 para 2,6 dias (≈ R$ 50/dia); ritmo de ontem (R$ 46) deixaria ≈ R$ 10-15 sem gastar.
- Campanha acumulada (soma dos conjuntos): **147 cadastros (R$ 2,97/cadastro)**, 25.180 impressões, 775 cliques no link, CTR link 3,08%, CPC R$ 0,56, CPM R$ 17,34. Ontem **20 cadastros (R$ 2,29)**, 2.764 impr., 96 cliques, CTR 3,47% — recuperou frente a 20/10 (15 cad., R$ 3,52).
- Método de leitura hoje: colunas definidas via parâmetro `columns=` da URL do Gerenciador (tabela virtualizada não rola); linhas 10-11 do acumulado (anuncio-21 e anuncio-09) não renderizaram em nenhuma ordenação — valores estimados a partir de ontem (≈ R$ 3,24 e ≈ R$ 3,29).

**Conjuntos — ontem / acumulado**

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | LPV | Cad. ontem | CPA ontem | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | Cad. acum. | CPA acum. | Alcance acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | R$ 27,83 | 1.720 | 59 | 3,43% | 19 | 15 | R$ 1,86 | R$ 281,02 | 16.664 | 525 | 3,15% | 88 | R$ 3,19 | 10.698 | 1,56 |
| Lanches e delivery | Ativo | R$ 18,03 | 1.044 | 37 | 3,54% | 11 | 5 | R$ 3,61 | R$ 155,56 | 8.516 | 250 | 2,94% | 59 | R$ 2,64 | 6.132 | 1,39 |

Lanches passou do mínimo de R$ 200? **Não** — R$ 155,56; faltam R$ 44,4 em 2,6 dias (R$ 17/dia; ontem fez R$ 18,0). **No limite**, e agora com só 2 anúncios entregando (07 e 17).

**Anúncios — ontem (21/10) e acumulado.** 20 anúncios; **9 ativos, 11 desativados**. Mudança desde ontem: **anuncio-04, anuncio-19 e anuncio-20 (Lanches) foram desativados em 21/10** (não registrado aqui; não constava da proposta de ontem, que era desligar 19 e 12-v2). Nenhuma reserva (05/06/01) foi adicionada. Nenhum reprovado, "Em análise" ou com problema. anuncio-09 e anuncio-16 ativos sem entrega.

| Anúncio | Conj. | Status | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | CPM | LPV | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | Cad. acum. | CPA acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-11 | Conf. | Ativo | R$ 19,20 | 1.181 | 42 | 3,56% | 11 | R$ 1,75 | R$ 16,26 | 13 | R$ 162,33 | 8.847 | 337 | 3,81% | 56 | R$ 2,90 | 1,29 |
| anuncio-17 | Lanches | Ativo | R$ 9,66 | 536 | 18 | 3,36% | 1 | R$ 9,66 | R$ 18,02 | 5 | R$ 31,71 | 1.617 | 60 | 3,71% | 13 | R$ 2,44 | 1,31 |
| anuncio-18 | Conf. | Ativo | R$ 7,78 | 471 | 17 | 3,61% | 4 | R$ 1,95 | R$ 16,52 | 6 | R$ 23,23 | 1.544 | 53 | 3,43% | 8 | R$ 2,90 | 1,31 |
| anuncio-07 | Lanches | Ativo | R$ 4,08 | 246 | 13 | 5,28% | 4 | R$ 1,02 | R$ 16,59 | 3 | R$ 79,08 | 4.185 | 114 | 2,72% | 34 | R$ 2,33 | 1,28 |
| anuncio-20 | Lanches | **Desativado 21/10** | R$ 3,41 | 189 | 3 | 1,59% | 0 | — | R$ 18,04 | 2 | R$ 11,22 | 655 | 20 | 3,05% | 1 | R$ 11,22 | 1,17 |
| anuncio-04 | Lanches | **Desativado 21/10** | R$ 0,82 | 71 | 3 | 4,23% | 0 | — | R$ 11,55 | 1 | R$ 26,05 | 1.760 | 46 | 2,61% | 9 | R$ 2,89 | 1,30 |
| anuncio-13-v2 | Conf. | Ativo | R$ 0,47 | 31 | 0 | — | 0 | — | R$ 15,16 | 0 | R$ 1,39 | 138 | — | — | 1 | R$ 1,39 | 1,16 |
| anuncio-21 | Conf. | Ativo | R$ 0,31 | 30 | 0 | — | 0 | — | R$ 10,33 | 0 | ≈ R$ 3,24 | ≈ 314 | — | — | 1 | ≈ R$ 3,24 | — |
| anuncio-12-v2 | Conf. | Ativo | R$ 0,07 | 7 | 0 | — | 0 | — | R$ 10,00 | 0 | R$ 0,12 | 18 | — | — | 0 | — | 1,20 |
| anuncio-09 | Lanches | Ativo | R$ 0 | 0 | 0 | — | 0 | — | — | — | ≈ R$ 3,29 | 154 | — | — | 2 | ≈ R$ 1,65 | — |
| anuncio-16 | Conf. | Ativo | R$ 0 | 0 | 0 | — | 0 | — | — | — | R$ 3,58 | 128 | 8 | 6,25% | 1 | R$ 3,58 | 1,13 |
| anuncio-19 | Lanches | **Desativado 21/10** | R$ 0 | 0 | 0 | — | 0 | — | — | — | R$ 0,28 | 20 | — | — | 0 | — | 1,05 |
| anuncio-13 | Conf. | Desativado | R$ 0 | — | — | — | 0 | — | — | — | R$ 58,71 | 4.503 | 93 | 2,07% | 17 | R$ 3,45 | 1,29 |
| anuncio-14 | Conf. | Desativado | R$ 0 | — | — | — | 0 | — | — | — | R$ 26,81 | 1.113 | 25 | 2,25% | 3 | R$ 8,94 | 1,14 |
| anuncio-12 | Conf. | Desativado | R$ 0 | — | — | — | 0 | — | — | — | R$ 1,67 | 69 | — | — | 1 | R$ 1,67 | 1,17 |
| anuncio-03 / 10 / 08 / 02 / 15 | — | Desativado | R$ 0 | — | — | — | 0 | — | — | — | R$ 1,38 / 1,29 / 0,76 / 0,44 / 0,09 | 52 / 45 / 3 / 22 / 1 | — | — | 0 | — | — |

Observações:
- Meta concentrou ontem 42% do gasto no anuncio-11 (11 cad., R$ 1,75 — melhor dia dele) e 21% no anuncio-17 (1 cad., R$ 9,66 — pior dia dele; acumulado R$ 2,44 segue bom). anuncio-07 voltou a converter (4 cad., R$ 1,02, CTR 5,28%). anuncio-18 estável (4 cad., R$ 1,95).
- anuncio-13-v2 fez o 1º cadastro (R$ 1,39 acumulado). anuncio-12-v2 continua sem entrega (R$ 0,12 em 3 dias). anuncio-21 sem cadastro ontem.
- Classificação de qualidade: anuncio-11 e anuncio-07 subiram de "Abaixo da média" para **"Média"** (engajamento e conversão seguem "Acima da média"). 13/14/04 (desligados) seguem "Abaixo da média".
- CPM ontem: 11 R$ 16,26, 17 R$ 18,02, 18 R$ 16,52, 07 R$ 16,59 — levemente abaixo dos dias anteriores.
- Reservas 05/06/01 continuam não usadas.

**Gerenciador de Eventos (dataset 1416674450624075; período padrão 24/09–21/10)**
- PageView 731 (há 36 min; era 648 → +83), **Concluir inscrição 214** (há 36 min, 2 conjuntos, 7,7/10; era 177 → **+37**, enquanto os anúncios atribuíram 20), PrecoRapidoVisto 94, AbrirNoChrome 81, **PrimeiroPreco 46** (era 34 → +12), AbriuPeloApp 37, PrecoRapido 35, PrecoRapidoPulou 30, PrimeiroPrecoVisto 20, AbrirNoSafari 13, AssistiuComoFunciona 12, InstalouApp 12, WhatsAppLembretesOk 9, PrecoRapidoProximo 8, AssistiuTutorial 7, **Ativacao 7 (há 1 dia; sem mudança)**, TabelaPrecosPronta 3, TabelaPrecosEnviada 3. **Novos eventos aparecendo:** MontarReceitaVisto 5, MontarReceitaSugestao 5, MontarReceitaAbriu 5, MontarReceitaPrimeiroIngrediente 4, MontarReceitaUsada 3 (feature "montar receita" já está emitindo). InitiateCheckout/Purchase: nenhum.
- Atividade diária (gráfico): 21/10 teve 193 eventos (20/10: 179; 19/10: 289).
- Diagnóstico — **4 avisos ativos (eram 5)**: sumiu o `s2s_redundant_events_not_deduped` de PrimeiroPreco (não aparece mais em "Ativos").
  1. `pixel_aam_or_mam_not_setup`: correspondência avançada não habilitada — repete (redetectado 22/10).
  2. `pixel_placeholder_value_single_event`: CompleteRegistration web com mesmo preço em 100% dos eventos, 2 conjuntos; Meta estima "ROAS 5% mais alto" — repete (redetectado 22/10).
  3. Cobertura CAPI baixa em PageView: servidor enviou **591** eventos a menos que o pixel nos últimos 7 dias (era 589) — repete.
  4. Confirmar domínio precificaiapp.com — repete.
- Reprovações / avisos de política: nenhum.

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum (anuncio-20 parou em R$ 11,22 / 1 cad. e já foi desligado).
- CPA conjunto > R$ 25 após R$ 100: Confeitaria R$ 3,19, Lanches R$ 2,64 — ok.
- Frequência > 3: não (máx. 1,56).
- 72 h de aprendizado dos novos (17/18/19/20/21/12-v2/13-v2) terminam hoje, 22/10.

**Propostas (aguardam ok)**
1. **Nenhum corte ou troca.** Faltam 2,6 dias; subir reserva agora não sai do aprendizado antes do fim. Deixar o Meta terminar. Registrar: 04/19/20 foram desligados em 21/10 (fora da proposta de ontem) — com isso Lanches depende de 07 e 17 para chegar ao mínimo de R$ 200 (faltam R$ 44,4; ontem fez R$ 18,0). Se amanhã (23/10) Lanches gastar < R$ 15, considerar religar anuncio-04 (R$ 2,89/cad acumulado, melhor que 20) só para cumprir o mínimo.
2. (repete) Criar os públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d" e "Vídeo 50% 30d" — 214 CompleteRegistration já servem; prioridade para a Rodada 2.
3. (código, repete) `value: 0, currency: 'BRL'` no CompleteRegistration (Meta agora estima +5% ROAS); cobertura CAPI do PageView (591 a menos em 7 d); confirmar domínio precificaiapp.com. O aviso de duplicidade do PrimeiroPreco sumiu — conferir se foi corrigido ou só expirou (se não houve mudança no código, deve voltar).
4. (configuração, repete) Ligar correspondência avançada automática no dataset.
5. Ativação parada em 7 há 1 dia (147 cadastros atribuídos; PrimeiroPreco 46) — gargalo segue entre cadastro e primeiro preço. Eventos MontarReceita* começaram a chegar (5 aberturas, 3 usos).
6. Campanha termina 25/10 00:00 com ≈ R$ 130 por gastar em 2,6 dias; ritmo de ontem (R$ 46) deixaria ≈ R$ 10-15 na mesa — aceitável. Lembrar da tarefa de fechamento em 25/10.

---

## 23/10/2026 (leitura às 09:23) — dia 9

**Ritmo de gasto**
- Ontem (22/10, dia cheio): **R$ 38,91** (Lanches 21,68 + Confeitaria 17,23; soma dos anúncios R$ 38,91) vs. esperado R$ 56,70 → **−31%, fora da faixa**. Terceira queda seguida (20/10 R$ 52,80 → 21/10 R$ 45,86 → 22/10 R$ 38,91). Lanches gastou mais que Confeitaria pela 1ª vez.
- Acumulado (14/10 14:40 – 23/10 09:23, 8,78 dias): **R$ 473,27** (Confeitaria 295,29 + Lanches 177,98) vs. esperado ≈ R$ 497,8 → **−5%, dentro da faixa**. Restam **R$ 93,72 para 1,6 dia** (precisaria R$ 58/dia); no ritmo de ontem (R$ 39) sobram ≈ **R$ 30 sem gastar** no fim da campanha.
- Campanha acumulada (soma dos conjuntos): **163 cadastros (R$ 2,90/cadastro)**, 27.389 impressões, 854 cliques no link, CTR link 3,12%, CPC R$ 0,55, CPM R$ 17,28. Ontem **17 cadastros (R$ 2,29)**, 2.287 impr., 77 cliques, CTR 3,37% — mesmo CPA de anteontem com menos gasto.
- Método de leitura: colunas via `columns=` na URL, duas passagens por tabela (métricas principais / cliques+alcance+frequência). Linhas sem gasto ontem (12-v2, 12, 03, 10, 08, 02) não renderizaram no acumulado em nenhuma ordenação — valores repetidos de 22/10.

**Conjuntos — ontem / acumulado**

| Conjunto | Status | Gasto ontem | Impr. | Cliques link | CTR link | LPV | Cad. ontem | CPA ontem | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | LPV acum. | Cad. acum. | CPA acum. | CPM acum. | Alcance acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | Ativo | R$ 17,23 | 1.080 | 37 | 3,43% | 17 | 9 | R$ 1,91 | R$ 295,29 | 17.557 | 557 | 3,17% | 190 | 97 | R$ 3,04 | R$ 16,82 | 11.072 | 1,59 |
| Lanches e delivery | Ativo | R$ 21,68 | 1.207 | 40 | 3,31% | 13 | 8 | R$ 2,71 | R$ 177,98 | 9.832 | 297 | 3,02% | 118 | 66 | R$ 2,70 | R$ 18,10 | 6.951 | 1,41 |

Lanches passou do mínimo de R$ 200? **Ainda não** — R$ 177,98; faltam R$ 22 em 1,6 dia (ontem fez R$ 21,68) → deve fechar em ≈ R$ 210, cumprindo o mínimo por pouco.

**Anúncios — ontem (22/10) e acumulado.** 20 anúncios; **9 ativos, 11 desativados** (sem mudança de status desde ontem). Nenhum reprovado, "Em análise" ou com problema. Nenhuma reserva (05/06/01) adicionada. Ativos sem entrega real: 09, 16, 12-v2, 13-v2, 21.

| Anúncio | Conj. | Status | Gasto ontem | Impr. | Cliques link | CTR link | Cad. ontem | CPA ontem | CPM | LPV | Alcance | Freq. | Gasto acum. | Impr. acum. | Cliques acum. | CTR acum. | Cad. acum. | CPA acum. | Alcance acum. | Freq. acum. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| anuncio-17 | Lanches | Ativo | R$ 15,70 | 812 | 25 | 3,08% | 3 | R$ 5,23 | R$ 19,33 | 8 | 749 | 1,08 | R$ 46,87 | 2.451 | 89 | 3,63% | 15 | R$ 3,12 | 1.857 | 1,32 |
| anuncio-11 | Conf. | Ativo | R$ 14,97 | 909 | 32 | 3,52% | 9 | R$ 1,66 | R$ 16,47 | 16 | 844 | 1,08 | R$ 174,89 | 9.608 | 364 | 3,79% | 65 | R$ 2,69 | 7.217 | 1,33 |
| anuncio-07 | Lanches | Ativo | R$ 5,95 | 393 | 15 | 3,82% | 5 | R$ 1,19 | R$ 15,14 | 5 | 374 | 1,05 | R$ 86,47 | 4.670 | 132 | 2,83% | 39 | R$ 2,22 | 3.553 | 1,31 |
| anuncio-18 | Conf. | Ativo | R$ 2,13 | 156 | 5 | 3,21% | 0 | — | R$ 13,65 | 1 | 141 | 1,11 | R$ 24,91 | 1.669 | 58 | 3,48% | 8 | R$ 3,11 | 1.242 | 1,34 |
| anuncio-13-v2 | Conf. | Ativo | R$ 0,07 | 6 | 0 | — | 0 | — | R$ 11,67 | 0 | 6 | 1,00 | R$ 1,39 | 140 | 2 | 1,43% | 1 | R$ 1,39 | — | 1,17 |
| anuncio-21 | Conf. | Ativo | R$ 0,06 | 9 | 0 | — | 0 | — | R$ 6,67 | 0 | 9 | 1,00 | R$ 3,12 | 308 | 5 | 1,62% | 1 | R$ 3,12 | — | 1,16 |
| anuncio-09 | Lanches | Ativo | R$ 0,03 | 2 | 0 | — | 0 | — | R$ 15,00 | 0 | 2 | 1,00 | R$ 3,32 | ≈ 156 | — | — | 2 | R$ 1,66 | — | — |
| anuncio-16 | Conf. | Ativo | R$ 0 | 0 | 0 | — | 0 | — | — | — | — | — | R$ 3,58 | 128 | 8 | 6,25% | 1 | R$ 3,58 | 113 | 1,13 |
| anuncio-12-v2 | Conf. | Ativo | R$ 0 | 0 | 0 | — | 0 | — | — | — | — | — | ≈ R$ 0,12 | ≈ 18 | — | — | 0 | — | — | 1,20 |
| anuncio-13 | Conf. | Desativado | R$ 0 | — | — | — | 0 | — | — | — | — | — | R$ 58,71 | 4.503 | 93 | 2,07% | 17 | R$ 3,45 | 3.488 | 1,29 |
| anuncio-14 | Conf. | Desativado | R$ 0 | — | — | — | 0 | — | — | — | — | — | R$ 26,81 | 1.113 | 25 | 2,25% | 3 | R$ 8,94 | 975 | 1,14 |
| anuncio-04 | Lanches | Desativado | R$ 0 | — | — | — | 0 | — | — | — | — | — | R$ 26,05 | 1.760 | 46 | 2,61% | 9 | R$ 2,89 | 1.353 | 1,30 |
| anuncio-20 | Lanches | Desativado | R$ 0 | — | — | — | 0 | — | — | — | — | — | R$ 11,22 | 655 | 20 | 3,05% | 1 | R$ 11,22 | 560 | 1,17 |
| anuncio-19 | Lanches | Desativado | R$ 0 | — | — | — | 0 | — | — | — | — | — | R$ 0,28 | 20 | — | — | 0 | — | — | 1,05 |
| anuncio-15 | Conf. | Desativado | R$ 0 | — | — | — | 0 | — | — | — | — | — | R$ 0,09 | 1 | — | — | 0 | — | — | 1,00 |
| anuncio-12 / 03 / 10 / 08 / 02 | — | Desativado | R$ 0 | — | — | — | 0 | — | — | — | — | — | R$ 1,67 / 1,38 / 1,29 / 0,76 / 0,44 | 69 / 52 / 45 / 3 / 22 | — | — | 1 / 0 / 0 / 0 / 0 | — | — | — |

Observações:
- Meta inverteu a distribuição: **anuncio-17 levou 40% do gasto** (R$ 15,70) e teve seu pior dia (3 cad., R$ 5,23; acumulado subiu de R$ 2,44 para R$ 3,12). anuncio-11 ficou com 38% e segue o melhor (9 cad., R$ 1,66; acum. R$ 2,69). anuncio-07 continua eficiente com pouca entrega (5 cad., R$ 1,19, CTR 3,82%; acum. R$ 2,22 — melhor CPA entre os grandes).
- anuncio-18 ficou sem cadastro ontem e com só R$ 2,13 (Meta cortou a entrega dele; acumulado R$ 3,11 ainda ok).
- 13-v2 / 21 / 09 / 16 / 12-v2: entrega residual (R$ 0,16 somados). anuncio-21 subiu de ≈ R$ 3,24 para R$ 3,12 real (estimativa de ontem estava alta).
- Frequência de ontem em todos ≤ 1,11; acumulada máx. 1,59 (conjunto Confeitaria). Sem fadiga.
- Reservas 05/06/01 continuam não usadas.

**Gerenciador de Eventos (dataset 1416674450624075; período padrão 25/09–22/10)**
- PageView 839 (há 1 h; era 731 → +108), **Concluir inscrição 243** (há 3 h, 2 conjuntos, 7,7/10; era 214 → **+29**, enquanto os anúncios atribuíram 17), PrecoRapidoVisto 114, AbrirNoChrome 89, **PrimeiroPreco 52** (era 46 → +6; 7,7/10), AbriuPeloApp 44, PrecoRapido 38, PrecoRapidoPulou 33, **MontarReceitaSugestao 31, MontarReceitaAbriu 31, MontarReceitaVisto 30, MontarReceitaPrimeiroIngrediente 26, MontarReceitaUsada 19** (eram 5/5/5/4/3 ontem — salto grande), PrimeiroPrecoVisto 23, AbrirNoSafari 17, InstalouApp 14, AssistiuComoFunciona 12, WhatsAppLembretesOk 11, PrecoRapidoProximo 10, **Ativacao 9 (há 20 h; era 7 → +2)**, AssistiuTutorial 7, TabelaPrecosPronta 4, TabelaPrecosEnviada 4. InitiateCheckout/Purchase: nenhum.
- Atividade diária (gráfico): **22/10 teve 340 eventos — recorde** (21/10: 193; 19/10: 289). Boa parte vem dos eventos MontarReceita*.
- PageView com qualidade de correspondência 6,1/10 ("Atualização recomendada"); Concluir inscrição 7,7/10.
- Diagnóstico — **4 avisos ativos (mesmos de ontem)**:
  1. `pixel_aam_or_mam_not_setup`: correspondência avançada não habilitada — repete (detectado 21/10).
  2. `pixel_placeholder_value_single_event`: CompleteRegistration web com mesmo preço em 100% dos eventos, 2 conjuntos; "ROAS 5% mais alto" — redetectado 23/10.
  3. Cobertura CAPI baixa em PageView: servidor enviou **590** eventos a menos que o pixel nos últimos 7 dias (era 591) — repete.
  4. Confirmar domínio precificaiapp.com — repete.
- Aviso informativo novo no topo: "Em 12 de novembro de 2026, todos os pixels qualificados começarão a mensurar conversões em dispositivos de clientes" (opt-out nas configurações). Só informativo.
- Reprovações / avisos de política: nenhum.

**Regras de decisão**
- Gasto > R$ 30 sem cadastro: nenhum.
- CPA conjunto > R$ 25 após R$ 100: Confeitaria R$ 3,04, Lanches R$ 2,70 — ok.
- Frequência > 3: não (máx. 1,59).
- Ritmo ±30%: **ontem −31% (fora)**; acumulado −5% (ok).

**Propostas (aguardam ok)**
1. **Nenhum corte ou troca** — campanha termina em 1,6 dia (25/10 00:00). Subentrega de ontem (R$ 39) vai deixar ≈ R$ 30 do orçamento total sem gastar; não compensa mexer agora (qualquer edição reinicia aprendizado e o Meta já está pacing para o fim). Aceitar.
2. Lanches deve cruzar o mínimo de R$ 200 amanhã (faltam R$ 22; ontem fez R$ 21,68). Se hoje à noite estiver abaixo de R$ 190, religar anuncio-04 não faz mais diferença — deixar.
3. (repete) Criar os públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d" e "Vídeo 50% 30d" — 243 CompleteRegistration disponíveis; prioridade para a Rodada 2.
4. (código, repete) `value: 0, currency: 'BRL'` no CompleteRegistration; cobertura CAPI do PageView (590 a menos em 7 d); confirmar domínio precificaiapp.com. Aviso de duplicidade do PrimeiroPreco não voltou (2º dia).
5. (configuração, repete) Ligar correspondência avançada automática no dataset.
6. Ativação 9 (+2 em 2 dias) contra 163 cadastros atribuídos; PrimeiroPreco 52. Eventos MontarReceita* explodiram (31 aberturas, 19 usos em 1 dia) — a feature está sendo usada, mas ainda não vira Ativacao; vale conferir no Supabase se "usou Montar Receita" deveria contar como produto próprio.
7. **Lembrete: tarefa de fechamento em 25/10** — resumo final com 24/10 incluído, comparativo Confeitaria × Lanches, ranking de criativos (11 > 07 > 17 > 18) e insumos para a Rodada 2.

---

## 24/10/2026 (tentativa às 09:4x) — dia 10 — SEM LEITURA

**Não foi possível ler o Gerenciador de Anúncios nem o Gerenciador de Eventos hoje.**
- Extensão Claude in Chrome desconectada (`list_connected_browsers` retornou lista vazia em 3 tentativas ao longo de ~2 min; Chrome estava em processo de reinício `--restart`, provável atualização para 155.0.8059.85).
- Navegador embutido do app: cai na tela de login do Meta (não logado; senha não pode ser digitada por regra).
- Computer-use sobre a janela do Chrome: aprovação não pode ser concedida em execução agendada.
- Sem token da Marketing API local (CAPI fica em segredo do Supabase e é só de envio).

**Sem números de 23/10.** Último dado válido: 23/10 09:23 — acumulado R$ 473,27 (Confeitaria 295,29 + Lanches 177,98), 163 cadastros (R$ 2,90), restavam R$ 93,72 para 1,6 dia.
Projeção (sem leitura): se 23/10 seguiu o ritmo de 22/10 (≈ R$ 39), acumulado hoje ≈ R$ 512 e Lanches ≈ R$ 200 (no limite do mínimo). Campanha termina 25/10 00:00.

**Ação necessária antes da tarefa de fechamento (25/10):** reconectar a extensão Claude in Chrome (abrir painel lateral do Claude no Chrome do Precificaí e entrar com a mesma conta). Sem isso o fechamento também falha.

**Propostas:** nenhuma nova; valem as de 23/10 (sem cortes; públicos para R2; `value/currency` no CompleteRegistration; cobertura CAPI; correspondência avançada; domínio).

---

## 25/10/2026 (leitura às 09:5x) — dia 11 — CAMPANHA ENCERRADA — resumo final (23/10 + 24/10)

**Acesso:** extensão Claude in Chrome voltou a conectar assim que uma janela do perfil "Precificaí" (Profile 3) foi aberta (`open -na "Google Chrome" --args --profile-directory="Profile 3"`). A causa da falha de 24/10 era essa: o perfil não estava aberto, só os outros perfis. Leitura via `columns=` + `date=` na URL (chave de gasto é `spend`, não `spent`).

**Status.** Campanha "Precificai | Aquisicao R1 | Cadastro" aparece com veiculação **"Erro no pagamento"** (campanha e os 2 conjuntos); anúncios ativos aparecem como **"Concluídos"**. Causa: **saldo pré-pago da conta chegou a R$ 0,00** (Cobrança e pagamentos → Atividade de pagamento). A campanha parou de entregar no fim de 23/10, ≈ 1 dia antes do término programado (25/10 00:00). Na página de cobrança apareceu ainda um modal **"Verificação necessária — verifique sua conta antes de prosseguir"** (não clicado).

**Ritmo de gasto**
- 23/10 (dia cheio): **R$ 35,71** (Confeitaria 19,37 + Lanches 16,34) vs. esperado R$ 56,70 → −37%. **18 cadastros, R$ 1,98 — melhor CPA diário da campanha.** 2.370 impr., 74 cliques, CTR 3,12%, CPM R$ 15,07.
- 24/10: **R$ 0,00**, 13 impressões (3 + 10), 0 cadastros — sem saldo.
- **Total final (14/10 14:40 – 24/10): R$ 500,75 de R$ 566,99 (88%); R$ 66,24 não gastos.** 178 cadastros, **R$ 2,81/cadastro**, 29.347 impr., alcance 19.126, frequência 1,53, 910 cliques no link, CTR 3,10%, CPC R$ 0,55, CPM R$ 17,06, 326 LPV.
- Débitos do saldo pré-pago (19–24/10): 67,40 / 63,96 / 60,26 / 52,23 / 44,36 / 40,78 + 0,01 (24/10, zerou). Soma R$ 329,00.

**Conjuntos — final**

| Conjunto | Gasto | Cad. | CPA | Impr. | Cliques link | CTR link | CPM | Alcance | Freq. | LPV | 23/10: gasto / cad / CPA |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Confeitaria | R$ 312,28 | 108 | R$ 2,89 | 18.807 | 594 | 3,16% | R$ 16,60 | 11.986 | 1,57 | 204 | R$ 19,37 / 13 / R$ 1,49 |
| Lanches e delivery | R$ 188,47 | 70 | R$ 2,69 | 10.540 | 316 | 3,00% | R$ 17,88 | 7.394 | 1,43 | 122 | R$ 16,34 / 5 / R$ 3,27 |

Lanches **não atingiu o mínimo de R$ 200** (parou em R$ 188,47). Confeitaria gastou 62% do total e trouxe 61% dos cadastros; Lanches teve CPA 7% menor. Taxa LPV→cadastro: Confeitaria 53%, Lanches 57%.

**Anúncios — ranking final (acumulado)**

| # | Anúncio | Conj. | Status | Gasto | Cad. | CPA | Impr. | Cliques | CTR link | CPM | 23/10: gasto / cad / CPA |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | anuncio-11 | Conf. | Concluído | R$ 190,83 | 74 | R$ 2,58 | 10.782 | 396 | 3,67% | R$ 17,70 | R$ 18,19 / 11 / R$ 1,65 |
| 2 | anuncio-07 | Lanches | Concluído | R$ 92,69 | 40 | R$ 2,32 | 5.108 | 140 | 2,74% | R$ 18,15 | R$ 9,25 / 2 / R$ 4,63 |
| 3 | anuncio-13 | Conf. | Desativado | R$ 58,71 | 17 | R$ 3,45 | 4.503 | 93 | 2,07% | R$ 13,04 | — |
| 4 | anuncio-17 | Lanches | Concluído | R$ 51,01 | 18 | R$ 2,83 | 2.716 | 100 | 3,68% | R$ 18,78 | R$ 7,06 / 3 / R$ 2,35 |
| 5 | anuncio-14 | Conf. | Desativado | R$ 26,81 | 3 | R$ 8,94 | 1.113 | 25 | 2,25% | R$ 24,09 | — |
| 6 | anuncio-04 | Lanches | Desativado | R$ 26,05 | 9 | R$ 2,89 | 1.760 | 46 | 2,61% | R$ 14,80 | — |
| 7 | anuncio-18 | Conf. | Concluído | R$ 25,95 | 10 | R$ 2,60 | 1.741 | 63 | 3,62% | R$ 14,91 | R$ 1,17 / 2 / R$ 0,59 |
| 8 | anuncio-20 | Lanches | Desativado | R$ 11,22 | 1 | R$ 11,22 | 655 | 20 | 3,05% | R$ 17,13 | — |
| 9 | anuncio-16 | Conf. | **Desativado** (novo) | R$ 3,58 | 1 | R$ 3,58 | 128 | 8 | 6,25% | R$ 27,97 | — |
| 10 | anuncio-09 | Lanches | Concluído | R$ 3,35 | 2 | R$ 1,68 | 159 | 5 | — | R$ 21,07 | R$ 0,03 / 0 |
| 11+ | 21 / 13-v2 / 12 / 03 / 10 / 08 / 02 / 19 / 12-v2 / 15 | — | 21, 13-v2, 19 Desativados; 12-v2 Concluído | R$ 3,12 / 1,39 / 1,67 / 1,38 / 1,29 / 0,76 / 0,44 / 0,28 / 0,13 / 0,09 (soma 10,55) | 1 / 1 / 1 / 0… | — | — | — | — | — | 12-v2: R$ 0,01 / 0 |

Conferência: soma dos anúncios = R$ 500,75 e 178 cadastros (bate com campanha).
Mudança de status não registrada: **anuncio-16, anuncio-21 e anuncio-13-v2 foram desativados** entre 23/10 09:23 e hoje (não constavam das propostas). Reservas 05/06/01 nunca foram usadas.

**Leituras para a Rodada 2**
- Vencedores claros: **anuncio-11** (confeitaria; 42% dos cadastros, CPA R$ 2,58, CTR 3,67%) e **anuncio-07** (lanches; melhor CPA entre os grandes, R$ 2,32). anuncio-17 e anuncio-18 são bons secundários (R$ 2,83 / R$ 2,60, CTR > 3,6%). 13, 14, 20 descartar.
- CPM médio R$ 17 e frequência final 1,53 — sem fadiga; há espaço para gastar mais nos mesmos públicos.
- CPA de conjunto ficou 8–9× abaixo do teto de R$ 25. Gargalo não é o anúncio, é o pós-cadastro (ver eventos).

**Gerenciador de Eventos (dataset 1416674450624075; período 27/09–24/10)**
- PageView 909 (era 839 → +70; há 23 h), **Concluir inscrição 272** (era 243 → **+29**; anúncios atribuíram 18 em 23/10 e 0 em 24/10; 7,7/10), PrecoRapidoVisto 133, AbrirNoChrome 95, **PrimeiroPreco 60** (era 52 → +8), MontarReceitaAbriu 56 / Sugestao 55 / Visto 54 / PrimeiroIngrediente 45 / **Usada 33** (eram 31/31/30/26/19), AbriuPeloApp 53, PrecoRapidoPulou 40, PrecoRapido 39, PrimeiroPrecoVisto 24, AbrirNoSafari 18, AssistiuComoFunciona 15, InstalouApp 14, PrecoRapidoProximo 12, WhatsAppLembretesOk 12, **Ativacao 9 (sem mudança; há 2 dias)**, AssistiuTutorial 7, TabelaPrecosPronta 4, TabelaPrecosEnviada 4. InitiateCheckout/Purchase: nenhum.
- Atividade diária: 23/10 teve 317 eventos (22/10: 340).
- Diagnóstico — **4 avisos ativos, os mesmos**: correspondência avançada não habilitada (21/10); CompleteRegistration com mesmo preço em 100% dos eventos (22/10, "ROAS +5%"); cobertura CAPI do PageView — servidor enviou **547** eventos a menos que o pixel em 7 d (era 590); confirmar domínio precificaiapp.com (16/10).
- Reprovações / política: nenhuma.

**Funil final da R1:** R$ 500,75 → 29.347 impr. → 910 cliques → 326 LPV → 178 cadastros atribuídos (272 no pixel) → 60 PrimeiroPreco → **9 Ativacao** (≈ 5% dos cadastros atribuídos) → 0 checkout → 0 compra. Custo por ativação ≈ R$ 55.

**Propostas (aguardam ok)**
1. **Fechamento da R1:** a campanha já parou; não há nada a pausar. Opcional: desativar a campanha para ela não voltar a rodar se o saldo for recarregado antes de a R2 estar pronta (o término 25/10 00:00 já passou, então não deve voltar — mas conferir).
2. **Antes da Rodada 2:** recarregar o saldo pré-pago com o orçamento inteiro da rodada (+ folga) e resolver o modal "Verificação necessária" na página de cobrança — senão a R2 trava do mesmo jeito. R$ 66,24 da R1 não foram gastos por falta de saldo.
3. (repete) Criar os públicos "Site - cadastrados 60d", "Site - compradores 180d", "Iniciou checkout 30d" e "Vídeo 50% 30d" — 272 CompleteRegistration disponíveis — e excluir cadastrados nos conjuntos da R2.
4. (código, repete) `value: 0, currency: 'BRL'` no CompleteRegistration; cobertura CAPI do PageView (547 a menos); confirmar domínio; ligar correspondência avançada automática.
5. R2 — criativos: partir de 11 e 07; manter 17 e 18; testar reservas 05/06/01 que nunca rodaram. Orçamento: Confeitaria absorve mais verba com CPA igual; Lanches precisa de orçamento mínimo garantido (ficou abaixo de R$ 200 na R1).
6. Produto: ativação parada em 9 há 2 dias, enquanto cadastros e MontarReceita* crescem. Prioridade de produto antes de escalar mídia: converter cadastro → primeiro preço → ativação.
7. **Tarefa de fechamento (25/10):** este registro já contém o resumo final; usar como base. Esta varredura diária pode ser desligada após hoje.

---

## 25/10/2026 (fechamento, leitura às 10:2x) — FECHAMENTO DA RODADA 1 (tarefa `meta-r1-fechamento`)

Período lido no Gerenciador: **14/10 a 24/10/2026** (filtro `date=2026-10-14_2026-10-25` na URL; a tela mostra "14 de out a 24 de out"). Métricas de vídeo via preset "Colunas: Engajamento com o vídeo" (`column_preset=VIDEO_ENGAGEMENT`), que as chaves `video_*` na URL não aceitam. Só leitura; nada editado.

### 1. Totais

| Nível | Gasto | Impr. | Alcance | Freq. | Cliques link | CTR link | CPM | Cadastros | Custo/cadastro |
|---|---|---|---|---|---|---|---|---|---|
| **Campanha** | **R$ 500,75** de R$ 566,99 (88%; R$ 66,24 não gastos por saldo zerado em 23/10) | 29.347 | 19.126 | 1,53 | 910 | 3,10% | R$ 17,06 | **178** | **R$ 2,81** |
| Confeitaria | R$ 312,28 (62%) | 18.807 | 11.986 | 1,57 | 594 | 3,16% | R$ 16,60 | 108 (61%) | R$ 2,89 |
| Lanches e delivery | R$ 188,47 (38%) | 10.540 | 7.394 | 1,43 | 316 | 3,00% | R$ 17,88 | 70 (39%) | R$ 2,69 |

Status: campanha e os 2 conjuntos em "Erro no pagamento" (saldo pré-pago R$ 0,00); Lanches fechou abaixo do mínimo de R$ 200. Cadastros por 1.000 impressões: Confeitaria 5,7, Lanches 6,6. Cadastro por clique: Confeitaria 18%, Lanches 22%.

### 2. Gerenciador de Eventos (14/10–24/10, dataset 1416674450624075)

| Evento | Total no período | Observação |
|---|---|---|
| CompleteRegistration ("Concluir inscrição") | **272** | 178 atribuídos aos anúncios; ≈ 94 de outras origens ou sem atribuição. Qualidade 7,7/10 |
| PrimeiroPreco | 60 | ≈ 22% dos cadastros do pixel |
| **Ativacao** (3 produtos próprios) | **9** | último há 2 dias; ≈ 3% dos cadastros do pixel, ≈ 5% dos atribuídos |
| InitiateCheckout | **0** | nunca disparou |
| Purchase | **0** | nunca disparou |
| PageView | 905 | qualidade 6,1/10 |

Eventos por dia (todos os tipos): 14/10 90 · 15 102 · 16 109 · 17 126 · 18 183 · 19 289 · 20 179 · 21 193 · 22 340 · 23 317. Diagnóstico: os mesmos 4 avisos (correspondência avançada desligada; CompleteRegistration sem `value`; cobertura CAPI do PageView; domínio não confirmado).

### 3. Anúncios — ranking por custo por cadastro (mínimo R$ 20 gastos)

Vídeo: "3s/impr." = reproduções de 3 s ÷ impressões (gancho); "50%/3s" = reproduções de 50% ÷ de 3 s (retenção); "100%/3s" = completas ÷ de 3 s; "ThruPlay/impr." = ThruPlays de 15 s ÷ impressões.

| # | Anúncio | Conj. | Argumento | Gasto | Cad. | **CPA** | CTR link | Cad./clique | Impr. | 3s/impr. | 50%/3s | 100%/3s | ThruPlay/impr. | Qualidade / Engaj. / Conv. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | anuncio-07 | Lanches | curiosidade (quiz do preço do lanche) | R$ 92,69 | 40 | **R$ 2,32** | 2,74% | 29% | 5.108 | 26% | **69%** | **34%** | 10% | Média / Acima / Acima |
| 2 | anuncio-11 | Conf. | quanto cobrar no bolo | R$ 190,83 | 74 | **R$ 2,58** | 3,67% | 19% | 10.782 | 34% | 58% | 30% | **19%** | Acima / Acima / Acima |
| 3 | anuncio-18 | Conf. | curiosidade (quiz do brownie) | R$ 25,95 | 10 | R$ 2,60 | 3,62% | 16% | 1.741 | 28% | 49% | 20% | 11% | Abaixo (35%) / Acima / Acima |
| 4 | anuncio-17 | Lanches | curiosidade (quiz da marmita) | R$ 51,01 | 18 | R$ 2,83 | 3,68% | 18% | 2.716 | 31% | 53% | 27% | 15% | Média / Acima / Acima |
| 5 | anuncio-04 | Lanches | ingrediente subiu | R$ 26,05 | 9 | R$ 2,89 | 2,61% | 20% | 1.760 | **38%** | 43% | 21% | 11% | Abaixo (35%) / Acima / Acima |
| 6 | anuncio-13 | Conf. | preço do cento | R$ 58,71 | 17 | R$ 3,45 | 2,07% | 18% | 4.503 | 26% | 67% | 34% | 15% | Abaixo (35%) / Acima / Acima |
| 7 | anuncio-14 | Conf. | kit de quem vende doce | R$ 26,81 | 3 | R$ 8,94 | 2,25% | 12% | 1.113 | 38% | 53% | 12% | 7% | Abaixo (35%) / Acima / Acima |

Abaixo de R$ 20 (fora do ranking): anuncio-20 pizza filmado na mão R$ 11,22 / 1 cad. (gancho 47%, mas retenção 26% e 100% em 12%: a pessoa para de ver); anuncio-16 R$ 3,58 / 1; anuncio-09 R$ 3,35 / 2; anuncio-21 bolo filmado na mão R$ 3,12 / 1 (retenção 14%); anuncio-12 R$ 1,67 / 1; anuncio-13-v2 R$ 1,39 / 1; anuncio-03 R$ 1,38 / 0; anuncio-10 R$ 1,29 / 0; anuncio-08 R$ 0,76 / 0; anuncio-02 R$ 0,44 / 0; anuncio-19 R$ 0,28 / 0; anuncio-12-v2 R$ 0,13 / 0; anuncio-15 R$ 0,09 / 0. Soma dos 20 anúncios = R$ 500,75 e 178 cadastros (bate com a campanha).

### 4. Ranking por argumento do vídeo

| Argumento | Anúncios | Gasto | Cad. | CPA | Leitura |
|---|---|---|---|---|---|
| **Curiosidade / quiz** ("quanto custa? quanto cobrar?") | 07, 17, 18 | R$ 169,65 | 68 | **R$ 2,49** | Funciona nos dois nichos. Melhor retenção da rodada (07: 69% chegam à metade, 34% ao fim). É o formato a repetir. |
| **Pergunta de preço do produto-ícone** ("quanto cobrar no bolo") | 11 | R$ 190,83 | 74 | R$ 2,58 | Maior volume e melhor ThruPlay por impressão (19%); o Meta entregou mais nele que em qualquer outro. Classificação de qualidade subiu para "Acima da média". |
| Ingrediente subiu | 04 | R$ 26,05 | 9 | R$ 2,89 | Melhor gancho (38% passam de 3 s), mas perde a pessoa no meio (43%). Vale uma versão para confeitaria (chocolate/manteiga subiu) com o meio mais curto. |
| Preço do cento (encomenda) | 13 | R$ 58,71 | 17 | R$ 3,45 | Retém bem (67%/34%) mas CTR baixo (2,07%): o vídeo prende, o texto/CTA não leva ao clique. |
| Kit de produtos prontos | 14 | R$ 26,81 | 3 | R$ 8,94 | Perdeu. Benefício de app, não dor de preço. |
| **Filmado na mão** (pizza 20, bolo 21) | 20, 21 | R$ 14,34 | 2 | R$ 7,17 | Pouca verba, mas sinal ruim: gancho forte (47%) e retenção péssima (26% / 14%). Não repetir nesse corte. |
| Sem dado (Meta não entregou) | 02 prejuízo, 03 delivery, 08 demonstração, 09 facilidade, 10 meta diária, 12/12-v2 receita base, 15 cupcake, 16 receitas prontas, 19 preço em 30 s | R$ 13,15 | 5 | — | Nenhum passou de R$ 4. O leilão interno do conjunto concentrou tudo em 2–3 anúncios; argumento não foi testado. |

### 5. Custo por ativação e por assinante

- **Custo por ativação (teto):** R$ 500,75 ÷ 9 Ativacao = **≈ R$ 55,64**, assumindo que as 9 vieram dos anúncios (o pixel não separa origem; 272 cadastros no pixel contra 178 atribuídos). Se metade for orgânica, passa de R$ 100.
- **Custo por assinante:** **indefinido** — 0 Purchase e 0 InitiateCheckout no pixel no período. Sem venda, custo por assinante = ∞; a R1 não paga a mídia ainda.
- Consulta sugerida no SQL Editor do Supabase (produção; **só contagens, o Erick roda**; a atribuição fica em `auth.users.raw_user_meta_data->'attribution'`, gravada no cadastro, e os links dos anúncios usam `utm_source=meta`, `utm_campaign=aquisicao-r1`, `utm_content=anuncio-NN`):

```sql
-- Cadastros, ativações (>= 3 produtos próprios) e pagantes por origem, contas criadas na R1
with contas as (
  select u.id,
         coalesce(u.raw_user_meta_data->'attribution'->>'utm_source', '(sem utm)') as origem,
         coalesce(u.raw_user_meta_data->'attribution'->>'utm_content', '(sem anuncio)') as anuncio
  from auth.users u
  where u.created_at >= '2026-10-14 14:40-03' and u.created_at < '2026-10-25 00:00-03'
),
proprios as (
  select user_id, count(*) as n
  from produtos
  where coalesce(observacoes, '') not like 'Exemplo do Kit de Início%'   -- KIT_OBS_PREFIXO em src/utils/marketing.js
  group by user_id
)
select c.origem, c.anuncio,
       count(*)                                                        as cadastros,
       count(*) filter (where coalesce(p.n, 0) >= 1)                   as com_produto_proprio,
       count(*) filter (where coalesce(p.n, 0) >= 3)                   as ativados,
       count(*) filter (where s.status = 'active' and s.plan <> 'free') as pagantes
from contas c
left join proprios p on p.user_id = c.id
left join subscriptions s on s.user_id = c.id
group by 1, 2
order by cadastros desc;
```

Com o resultado: custo por ativação real = R$ 500,75 ÷ `ativados` (origem meta); custo por assinante = R$ 500,75 ÷ `pagantes` (origem meta). O prefixo do Kit vem de `KIT_OBS_PREFIXO` em `src/utils/marketing.js`.

### 6. Resumo (veredito por nicho)

1. R1 gastou R$ 500,75 (88% do planejado) e trouxe 178 cadastros a R$ 2,81, 9× abaixo do teto de R$ 25; a campanha parou 1 dia antes por saldo pré-pago zerado.
2. **Confeitaria: aprovado.** 62% da verba, 108 cadastros a R$ 2,89, CTR 3,16%, qualidade "Acima da média" no anúncio 11. É o nicho de volume: o Meta entrega mais e o custo não sobe.
3. **Lanches e delivery: aprovado, com ressalva de verba.** 70 cadastros a R$ 2,69 (7% mais barato) e melhor conversão clique → cadastro (22%), mas o Meta só lhe deu 38% da verba e o conjunto ficou abaixo do mínimo de R$ 200.
4. Nenhum nicho mostrou venda: 0 Purchase, 0 InitiateCheckout. A diferença entre os nichos só vai aparecer no custo por assinante, que ainda não existe.
5. Argumento vencedor: **curiosidade/quiz** (R$ 2,49) nos dois nichos; o 11 (pergunta "quanto cobrar no bolo") é o campeão de volume.
6. Argumentos perdedores: kit de produtos (R$ 8,94) e formato filmado na mão (retenção 26%/14%). Cento retém mas não clica; ingrediente subiu ganha o gancho e perde o meio.
7. 9 vídeos não foram testados de verdade (menos de R$ 4 cada): o leilão interno concentra a verba em 2–3 anúncios por conjunto. Testar mais de 4 vídeos por conjunto com R$ 30/dia é desperdício.
8. Frequência 1,53 e CPM R$ 17: nenhum sinal de fadiga, há espaço para gastar mais nos mesmos públicos sem trocar criativo.
9. Gargalo é o pós-cadastro: 272 cadastros → 60 primeiro preço (22%) → 9 ativações (3%) → 0 checkout. Cada ativação custou ≈ R$ 56; escalar mídia antes de melhorar isso multiplica o custo por assinante.
10. Pixel: 94 cadastros sem atribuição (35%) e PageView 6,1/10. Antes da R2 corrigir `value/currency`, correspondência avançada e domínio, senão a R2 otimiza com dado ruim.

### 7. Proposta para a Rodada 2 (nada executado)

**Criativos**
- **Manter:** 11 (bolo), 07 (quiz do lanche), 17 (quiz da marmita), 18 (quiz do brownie). 04 (ingrediente subiu) como terceiro de Lanches.
- **Aposentar:** 13, 14, 20, 21 e todos os sem entrega (02, 03, 08, 09, 10, 12, 12-v2, 13-v2, 15, 16, 19). Reservas 05/06/01 não entram: 05 e 01 repetem o lanche do 07, e a R1 mostrou que mais de 4 vídeos por conjunto não roda.
- **Produzir (3 vídeos, formato quiz, molde do 07/17/18):**
  1. **Quiz do bolo** (Confeitaria): o argumento do 11 no formato que mais retém. "Quanto custa fazer este bolo? R$ 18? R$ 26? R$ 34?" → preço sugerido.
  2. **Quiz do hambúrguer/pizza** (Lanches): mesmo molde, produto diferente do 07 para não canibalizar; pizza aproveita os números já conferidos do 20.
  3. **Chocolate subiu** (Confeitaria): o gancho do 04 (melhor da rodada) com o meio encurtado para segurar a retenção; testa "ingrediente subiu" no nicho que ainda não viu.
- Regra: no máximo 4 anúncios ativos por conjunto; novo anúncio só substituindo um.

**Estrutura e verba**
- Mesma campanha (Vendas, 2 conjuntos por nicho, mesmos públicos), **orçamento total R$ 980 em 14 dias (R$ 70/dia)**: Confeitaria R$ 490 (50%), Lanches R$ 340 (35%), remarketing R$ 150 (15%). Mínimo por conjunto R$ 300 para Lanches não ficar sem verba de novo. Se o produto (ativação) não melhorar antes, versão enxuta: R$ 560 em 14 dias (R$ 40/dia) só com 11, 07, 17, 18 e os 3 novos.
- **Antes de ligar:** recarregar o saldo pré-pago com o valor inteiro + R$ 100 de folga e resolver o modal "Verificação necessária" na cobrança (a R1 morreu por isso).

**Evento de otimização**
- **Ativacao: ainda não.** 9 em 10 dias ≈ 6/semana; o mínimo útil é ~30/semana e o ideal 50. Ficar em `CompleteRegistration`.
- PrimeiroPreco (60 em 10 dias ≈ 42/semana somando os 2 conjuntos) é o próximo candidato: ainda abaixo do ideal por conjunto, mas dá para colocá-lo como coluna de leitura na R2 e, se a R2 passar de 30/semana por conjunto, testar um conjunto otimizando por ele na R3.

**Remarketing**
- Criar agora os públicos: "Vídeo 50% 30d" (≈ 5.200 reproduções de 50% na R1), "Site - visitantes 30d" (já existe), "Site - cadastrados 60d" (272), "Site - compradores 180d" (vazio). Criar público não mexe na veiculação.
- **Ligar o B1** (viu 50% do vídeo + visitou e não cadastrou, excluindo cadastrados) com R$ 10/dia e os mesmos 11/07: é o único público com tamanho (milhares).
- **Não ligar o B2** (cadastrou e não comprou): 272 pessoas é pouco para o Meta entregar; esse grupo é da régua de e-mail e do aviso no app, não de anúncio.
- Nos 2 conjuntos de aquisição da R2, excluir "cadastrados 60d" e "compradores 180d" desde o dia 1.

**Produto e medição (antes da R2 ou junto)**
- `value: 0, currency: 'BRL'` no CompleteRegistration; correspondência avançada automática; confirmar domínio precificaiapp.com; cobertura CAPI do PageView.
- Rodar a consulta da seção 5 para saber ativações e pagantes reais de origem meta antes de decidir a verba.
- Ativação em 3% é o problema a atacar: cadastro → primeiro preço → 3º produto. A rodada de mídia mais barata não compensa isso.

**Decisão pedida ao Erick:** (1) ok para criar os 4 públicos; (2) verba da R2 (R$ 980 cheia ou R$ 560 enxuta); (3) produzir os 3 quizzes novos; (4) recarregar saldo e verificar a conta. Tarefa `meta-r1-varredura-diaria` pode ser desligada.
