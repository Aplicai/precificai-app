# Plano de crescimento do Instagram @precificai.app

Escrito em 12/11/2026. Ponto de partida: **117 seguidores**.

Objetivo:
- Liberar os **reels de teste** (trial reels) o mais rápido possível.
- Depois, seguir rumo a 1.000 seguidores.

Este documento é só pesquisa e plano. Nada foi publicado, nenhum anúncio foi mexido e nenhuma configuração foi alterada.

---

## 1. Resumo

1. **O mínimo para uma conta profissional é de 200 seguidores, não 1.000.** É o que dizem duas fontes de outubro de 2026 que citam a Central de Ajuda do Instagram. Os 1.000 valem para conta pessoal. Faltam cerca de **83 seguidores**.
2. **`share_to_feed=false` não esconde o reel.** Pela documentação da Meta, o reel "só pode aparecer na aba Reels" e fica fora do feed. Ele continua sendo um reel normal: seguidores e não seguidores podem vê-lo. Não é um reel de teste.
3. **Ritmo:** 1 reel por dia no feed às 19h, que é a agenda já aprovada. Somam-se 1 Short antigo por dia às 12h, só na aba Reels, mais Stories diários e 1 carrossel salvável por semana.
4. **O que mais acelera:**
   - um anúncio pequeno de "visitas ao perfil" (estimativa: R$ 25 por dia durante 7 dias);
   - collabs com 3 a 5 perfis de confeitaria e alimentação;
   - isca "comente PREÇO";
   - link do Instagram no app e nos e-mails.
5. **Prazo estimado:** de 7 a 14 dias para chegar a 200 seguidores com anúncio. Só no orgânico, é incerto. Os 1.000 seguidores são meta de 2 a 3 meses, não de 3 semanas (também é estimativa).

---

## 2. Requisito dos reels de teste: o que foi confirmado

| Item | O que encontramos | Grau de certeza |
|---|---|---|
| Seguidores, conta **profissional** (comercial ou criador) | **200** | Alto. Planoly (23/10/2026) e SuperProfile (atualizado em 30/10/2026) citam a mesma página da Central de Ajuda. Não conseguimos abrir essa página direto, porque ela só carrega com JavaScript. |
| Seguidores, conta **pessoal** | 1.000 | Mesmas fontes |
| Conta **pública** | Obrigatória | Mesmas fontes |
| **Elegível para recomendação** | Obrigatório. Se a conta perder a elegibilidade, perde também os reels de teste. | Mesmas fontes. Para conferir: Configurações > Status da conta. |
| Idade da conta ou região | Nenhuma fonte cita esse requisito | — |
| Pela API | Basta `media_type=REELS` + `trial_params.graduation_strategy` (`MANUAL` ou `SS_PERFORMANCE`). A documentação não fala de seguidores, mas a API aplica a mesma regra: foi o erro 2207081. | Documentação oficial da Meta |

Atenção: alguns blogs (Publer, PostFast, Storrito, RecurPost) falam em 1.000 seguidores para conta profissional. Outros (SocialBee, TechCrunch 2024) dizem que não há mínimo nenhum. As duas fontes mais recentes e que citam a Ajuda oficial dizem 200. **Plano:** ao chegar a 200, testar na hora com `ig_publicar.py` (sem `--normal`). Se a API ainda recusar, a próxima meta passa a ser 1.000.

Antes de tudo, o dono confere em **Configurações > Status da conta** se o perfil está "elegível para recomendação". Se não estiver, os reels de teste não liberam nem com 200 seguidores.

Como funciona um reel de teste (Meta, dez/2024):
- vai primeiro só para não seguidores;
- as métricas aparecem em cerca de 24 h;
- pode "subir" para os seguidores na mão ou sozinho, pelo desempenho nas primeiras 72 h.

---

## 3. Publicar sem aparecer no feed

### `share_to_feed=false` (API)

Texto da documentação oficial (IG User Media): `true` = "pode aparecer nas abas **Feed** e **Reels**"; `false` = "só pode aparecer na aba **Reels**". A própria documentação avisa que nenhum dos dois valores garante que o reel apareça na aba Reels, porque continuam valendo as regras de elegibilidade e o algoritmo.

O que isso significa na prática:
- O reel **não** entra no feed dos seguidores como post.
- Ele **fica** na aba Reels do perfil (a de ícone de claquete). **Não** é invisível e **não** é reel de teste: seguidores ainda podem vê-lo na aba Reels.
- Fontes terceiras divergem sobre o que acontece quando o parâmetro é omitido e sobre a grade. Antes de publicar em série, **vale fazer 1 post de teste** e conferir onde ele aparece.

### Pelo app

Antes de publicar, dá para desligar "Mostrar na grade do perfil", nas opções avançadas do reel. Depois de tirado da grade, o reel não volta para lá (segundo um guia de terceiros, sem confirmação oficial).

### Efeito no alcance

A Meta não publica números sobre isso. Nossa leitura: o alcance para **não seguidores** vem da recomendação na aba Reels e no Explorar, e essa recomendação não depende do feed. Quem perde é a parcela de **seguidores** que veria o post no feed. Com 117 seguidores, essa perda é pequena.

### Recomendação

- Reel novo do dia (10 a 29): **com feed** (`share_to_feed=true`). É o melhor conteúdo e deve ficar na grade.
- Shorts antigos (17 a 36): **sem feed** (`share_to_feed=false`). Ficam na aba Reels sem poluir a grade nem cansar os poucos seguidores.

---

## 4. Frequência e risco

- **Limites da API** (documentação oficial):
  - **100 posts publicados pela API em 24 h móveis**, com 400 contêineres por dia;
  - a página de carrossel cita 50; a própria Meta não esclarece a diferença;
  - para consultar o uso: `GET /<IG_ID>/content_publishing_limit` (o `ig_publicar.py --conta` já faz isso).

  O limite técnico não é o problema. O problema é parecer spam.
- **Quantos por dia:**
  - Mosseri (chefe do Instagram) diz que, em geral, postar mais traz mais alcance, com o cuidado de não perder qualidade nem esgotar o criador. Ele não dá um número.
  - Blogs sugerem de 1 a 2 reels por dia para crescer.
  - **Nossa escolha:** 2 por dia (1 no feed e 1 só na aba Reels), com 6 a 7 h de intervalo. Mais que isso não tem base em dados para um perfil pequeno e aumenta o risco de os vídeos competirem entre si.
- **Conteúdo repetido e originalidade:**
  - Desde 2024, os Reels sofrem penalidade de originalidade.
  - Em 30/04/2026, a regra foi ampliada para fotos e carrosséis. Contas que mais repostam do que criam podem ficar **inelegíveis para recomendação**. Isso derrubaria os reels de teste.
  - Se houver cópia idêntica de um conteúdo, o Instagram recomenda o original no lugar dela.
  - Os Shorts são **nossos** e inéditos no Instagram, então contam como originais.
  - **Não** repostar o mesmo vídeo duas vezes no Instagram trocando só a legenda. A Meta não publica uma regra exata para repost da própria conta, mas é o tipo de sinal que o sistema de duplicatas pega. Sem ganho que justifique o risco.
  - Nunca subir vídeo com marca d'água do YouTube ou do TikTok. Usar sempre o MP4 original do render.
- **Hashtags:** desde dez/2025, o limite é de **5 por post**. Mosseri diz que hashtag ajuda na busca, mas não aumenta o alcance sozinha. Usar de 3 a 5 específicas: `#confeitaria #precificacao #docesparavender #empreendedorismofeminino #marmitaria`, conforme o segmento. A documentação da API ainda fala em 30, mas a regra do app vale.

---

## 5. Plano dia a dia (3 semanas: 13/11 a 03/12)

Premissas:
- **Feed às 19h:** reels 10 a 29, na ordem já aprovada. O 11 (Black Friday) sai em 24/11.
- Os reels 26 a 29 ainda estão em produção. Se atrasarem, o espaço fica com um tutorial curto, um edu (`edu-01..06`) ou o reel do dia anterior que foi melhor como carrossel.
- **Aba Reels às 12h (`share_to_feed=false`):** Shorts 17 a 36, 1 por dia. Antes, conferir que nenhum já saiu no Instagram.
- **Stories:** todo dia, de 2 a 3 telas. Uma delas é sempre interativa (enquete ou caixinha).
- **Horários:**
  - 12h e 19h são a hipótese inicial: almoço, e noite depois da produção.
  - Na semana 2, ajustar pelo gráfico "Seguidores ativos" em Insights.
  - Os horários genéricos de blogs não valem para este público. Os dados da própria conta mandam.

### Semana 1: preparar e destravar (13/11 a 19/11)

| Dia | 12h aba Reels (sem feed) | 19h feed | Extra |
|---|---|---|---|
| Sex 13/11 | Short 17 | Reel 10 (panetone) | Fixar no topo do perfil os 3 melhores reels já publicados. Bio com CTA "Planilha grátis: comente PREÇO". |
| Sáb 14/11 | Short 18 | Reel 12 (marmita/fogão) | Story com enquete "Você coloca o gás no preço?" |
| Dom 15/11 | Short 19 | Reel 13 (salário na coxinha) | — |
| Seg 16/11 | Short 20 | Reel 14 (pizza P/M/G) | **Início do anúncio de visitas ao perfil** (seção 6), se o dono aprovar. Convites de collab enviados. |
| Ter 17/11 | Short 21 | Reel 15 (combo) | **Carrossel 1:** "5 custos que você esquece no preço". Feito para ser salvo e enviado. Isca: "comente PREÇO". |
| Qua 18/11 | Short 22 | Reel 16 (açaí/granola) | Story com caixinha "Qual produto você não sabe precificar?" |
| Qui 19/11 | Short 23 | Reel 17 (sinal do bolo) | Balanço da semana. Se passar de 200, testar o reel de teste na hora. |

### Semana 2: collabs e iscas (20/11 a 26/11)

| Dia | 12h aba Reels (sem feed) | 19h feed | Extra |
|---|---|---|---|
| Sex 20/11 | Short 24 | Reel 18 (pão raio-x) | **Collab 1:** reel com uma confeiteira parceira, `collaborators` na API, que ela aceita no app. |
| Sáb 21/11 | Short 25 | Reel 19 (cafezinho) | — |
| Dom 22/11 | Short 26 | Reel 20 (espetinho) | — |
| Seg 23/11 | Short 27 | Reel 21 (bolo de pote) | **Live de 20 min** (ou Q&A nos Stories): "Precificando sua encomenda de Natal ao vivo". Avisar 2 dias antes nos Stories. |
| Ter 24/11 | Short 28 | **Reel 11 (Black Friday)** | **Carrossel 2:** "Desconto de Black Friday: até quanto dá sem prejuízo". Isca "comente PREÇO". |
| Qua 25/11 | Short 29 | Reel 22 (brigadeiro 4,90) | **Collab 2.** |
| Qui 26/11 | Short 30 | Reel 23 (óleo do pastel) | Balanço. Se a meta de 200 já bateu: **primeiros reels de teste** (seção 9). |

### Semana 3: testar e escalar (27/11 a 03/12)

| Dia | 12h | 19h feed | Extra |
|---|---|---|---|
| Sex 27/11 (Black Friday) | Short 31 | Reel 24 (cookie) | Story: "Fez promoção hoje? Fez a conta?" |
| Sáb 28/11 | Short 32 | Reel 25 (maquininha) | — |
| Dom 29/11 | Short 33 | Reel 26 (atacado x varejo) | — |
| Seg 30/11 | Short 34 | Reel 27 (kit festa) | **Collab 3.** Repetir o anúncio se o custo por seguidor ficou dentro da meta. |
| Ter 01/12 | Short 35 | Reel 28 (frango subiu) | **Carrossel 3:** "Ficha técnica em 4 passos". |
| Qua 02/12 | Short 36 | Reel 29 (no olho x ficha) | — |
| Qui 03/12 | — | Melhor reel da série, como **carrossel** com as contas | Balanço das 3 semanas e plano do mês seguinte. |

**Depois de liberar os reels de teste:** os Shorts que ainda não saíram e os ganchos alternativos dos reels passam a ir como **reel de teste** (`--normal` desligado e `SS_PERFORMANCE`), no lugar de `share_to_feed=false`. É exatamente para isso que o recurso existe: testar com não seguidores sem cansar quem já segue.

---

## 6. Collabs, iscas e conversão

### Collabs (maior alavanca orgânica)

- **Como funciona:** o post aparece nos dois perfis e para os dois públicos. Pela API dá para convidar até 3 coautores por reel (`collaborators`). O convidado aceita no app.
- **Quem convidar:**
  - de 10 a 15 perfis de confeiteiras e salgadeiras com 2 mil a 30 mil seguidores, que ensinam e vendem;
  - professoras de confeitaria;
  - contadoras de MEI de alimentação.

  Perfil menor responde mais.
- **O que oferecer:** "a gente monta o reel com as contas reais do seu produto, você só aprova". A parceira não tem trabalho e recebe conteúdo de graça. Opcional: um código de desconto da assinatura para os seguidores dela.
- **Meta:** de 3 a 5 collabs em 3 semanas, com de 10 a 15 convites (estimativa de 30% de aceite).

### Isca "comente PREÇO"

- **A entrega:** um material simples que realmente ajude, como uma ficha técnica em PDF ou um "checklist dos 12 custos esquecidos". Precisa terminar com o link do app.
- **DM automática, caminhos oficiais:**
  1. **ManyChat**, que usa a API oficial da Meta. O plano grátis mudou em 2026 e as fontes divergem sobre os limites (fala-se em 25 contatos ativos e 3 palavras-chave). O plano pago custa de US$ 14 a 19 por mês. Conferir o preço no site deles antes.
  2. **Própria API:**
     - o app "Precificai Reels" pode responder por DM a comentários com a permissão `instagram_manage_comments` / *private replies*;
     - exige permissões a mais e, fora do modo desenvolvimento, revisão do app;
     - dá para estudar, mas o ManyChat sai mais rápido.
- **Sem automação:** o dono responde as DMs na mão. Com o volume atual, é viável.
- Em toda isca, pedir para **seguir** antes de mandar ("segue o perfil e comenta PREÇO"). É prática comum. O Instagram não proíbe pedir; o que ele proíbe é comprar ou trocar engajamento.

### Carrosséis salváveis

Um por semana, com lista ou passo a passo. Mosseri apontou os **envios por DM** como o sinal mais forte de alcance para não seguidores. Conteúdo que a confeiteira manda para a amiga funciona melhor.

### Stories

Todo dia. Não trazem seguidores novos, mas aquecem quem já segue e quem chega pelo anúncio. Usar enquetes, caixinhas e bastidores das contas.

### Converter cadastros do app em seguidores

É a base mais qualificada que existe. Tarefas de código e de e-mail, a fazer depois de aprovadas:
- e-mail de boas-vindas e e-mails do ciclo de vida (`docs/marketing/emails-ciclo-vida.md`): um bloco "Dicas de preço todo dia no Instagram: @precificai.app";
- no app: um link "Siga no Instagram" no menu ou perfil e no fim do onboarding;
- na landing (precificaiapp.com): ícone do Instagram no topo e no rodapé;
- na assinatura de e-mail e no WhatsApp de suporte.

---

## 7. Orçamento de anúncio (seguidores pagos legítimos)

**Recomendo**, com orçamento pequeno e por tempo limitado, só até destravar os reels de teste.

- **Formato:**
  - **opção A:** campanha **Tráfego** com destino **"Perfil do Instagram"** (visitas ao perfil) no Gerenciador de Anúncios;
  - **opção B:** **Turbinar** um reel no app com a meta **"Mais visitas ao perfil"**.

  O criativo é o melhor reel orgânico dos primeiros dias, sem CTA de cadastro.
- **Separado da campanha de cadastro** que já está no ar (conta 1820789509058628). Uma campanha nova, para não mexer na que está aprendendo. **Quem cria é o dono.**
- **Medição:** a coluna **"Seguidores no Instagram"** existe no relatório desde 07/07/2025. A Meta ainda não deixa otimizar a campanha para seguidores, só medir.
- **Custo por seguidor:**
  - **não existe número oficial da Meta para o Brasil**;
  - blogs de América Latina falam de US$ 0,05 a US$ 2 por seguidor;
  - no Brasil, o CPC fica entre R$ 0,40 e R$ 6 e o CPM entre R$ 8 e R$ 50 (2026);
  - **estimativa nossa para este nicho B2B segmentado** (confeiteiras e donos de pequenos negócios de comida): **R$ 1 a R$ 3 por seguidor**;
  - a isso somam-se os impostos que a Meta repassa no Brasil (cerca de 12%).
- **Meta diária:** **R$ 25 por dia durante 7 dias (R$ 175 no total)**.
  - Expectativa estimada: de 60 a 170 seguidores, ou seja, cerca de **8 a 25 por dia**. Junto com o orgânico, isso deve bastar para passar de 200.
  - Se, depois de 3 dias, o custo por seguidor passar de R$ 4, pausar e trocar o criativo.
- **Público:**
  - Brasil, de 22 a 55 anos;
  - interesses: confeitaria, doces, culinária para vender, empreendedorismo, MEI;
  - posicionamentos manuais, só Instagram: Reels, Feed e Explorar. Sem Audience Network e sem Messenger, como já é padrão nas campanhas.

---

## 8. Métricas para acompanhar

| Métrica | Onde | Meta e uso |
|---|---|---|
| Seguidores (total e líquido por dia) | `ig_publicar.py --conta` (`followers_count`), todo dia às 21h | 200 até 26/11. Depois, mais 15 a 20 por dia. |
| Seguidores por reel (*follows*) | Insights do reel | Mostra qual gancho converte em seguidor, além de visualização. |
| Retenção nos 3 primeiros segundos e tempo médio assistido | Insights do reel | Compara os "tipos" de gancho do plano 10 a 29. |
| Envios e salvamentos por alcance | Insights | Sinal mais forte de alcance para não seguidores. |
| % de alcance em não seguidores | Insights da conta | Mostra se o perfil está sendo recomendado. |
| Custo por seguidor | Gerenciador, coluna "Seguidores no Instagram" | Abaixo de R$ 3 (estimativa de corte: R$ 4). |
| Comentários "PREÇO" e DMs | Caixa de entrada | Volume da isca. |
| Status da conta | Configurações > Status da conta | Precisa estar sempre "elegível para recomendação". |
| Cotas da API | `content_publishing_limit` | Nunca chegar perto de 100. |

---

## 9. Riscos

1. **O mínimo pode não ser 200.** Algumas fontes falam em 1.000.
   - Mitigação: testar a API assim que passar de 200.
   - Se recusar, seguir o plano até 1.000 e manter `share_to_feed=false` nos Shorts enquanto isso.
2. **Perder a elegibilidade para recomendação** por violação, conteúdo repostado ou marca d'água. Isso tira os reels de teste e o alcance de não seguidores. Mitigação: só conteúdo original e checagem semanal do Status da conta.
3. **Parecer spam:** 2 posts por dia com o mesmo formato e a mesma voz. Mitigação: os Shorts vão sem feed, e os reels 10 a 29 variam de estética e de gancho.
4. **Seguidor de anúncio com pouco engajamento** derruba a taxa de engajamento por seguidor. Mitigação: público segmentado, orçamento curto e criativo que é conteúdo, não oferta.
5. **Collabs que não respondem.** Mitigação: convidar 3 vezes mais perfis do que o número de collabs desejado.
6. **Atraso na produção dos reels 26 a 29** (cota da voz). Mitigação: tapar a agenda com edu e tutoriais.
7. **Republicação no Facebook:** pela API, o post não vai sozinho para a Página. Confirmar se o *crosspost* automático do app está ligado, ou publicar no Facebook pela Graph API da Página.

### O que NÃO fazer e por quê

- **Comprar seguidores, curtidas ou comentários.**
  - O Instagram proíbe, e a regra de "comportamento inautêntico" da Meta veta "impulsionar artificialmente a popularidade" de contas e conteúdo.
  - O resultado é seguidor-robô que não assiste, o que derruba o desempenho dos reels.
  - Há risco de limpeza de seguidores, checagem de segurança e perda de recomendação, ou seja, perda dos reels de teste.
- **Follow/unfollow em massa:** o Instagram detecta o padrão e bloqueia ações temporariamente. Também queima a imagem da marca no nicho.
- **Grupos de engajamento** (pods, "curte que eu curto"):
  - são engajamento combinado, que a Meta trata como inautêntico mesmo vindo de contas reais;
  - entregam o vídeo para quem não é público-alvo, o que ensina o algoritmo errado.
- **Automação não oficial** (bots, apps que pedem sua senha, extensões que seguem, curtem ou mandam DM):
  - violam os termos do Instagram;
  - pedem a senha da conta;
  - podem levar a bloqueio ou suspensão.

  Só usar ferramentas oficiais: a API da Meta e parceiros como o ManyChat.

---

## 10. O que eu (Claude) consigo automatizar e o que depende do dono

**Consigo fazer pela API ou no código, sempre depois da sua aprovação:**
- Agendar e publicar os reels:
  - reels 10 a 29 com feed às 19h;
  - Shorts 17 a 36 com `share_to_feed=false` às 12h.

  Para os Shorts falta uma flag no `ig_publicar.py`: hoje ele faz reel de teste por padrão ou reel normal com `--normal`.
- Legendas com gancho, CTA "comente PREÇO" e de 3 a 5 hashtags. Capa (`cover_url`) e convite de collab (`collaborators`, até 3 por post).
- Publicar carrosséis pela API.
- Relatório diário: seguidores (`followers_count`), insights de cada reel e cota da API. Pode ir num arquivo de acompanhamento, como `acompanhamento-r1.md`.
- Testar sozinho a liberação dos reels de teste assim que `followers_count` passar de 200, e depois publicar com `trial_params`.
- Montar o PDF da isca (ficha técnica ou checklist) e os carrosséis.
- No app e nos e-mails: link "Siga no Instagram" no app, na landing e nos e-mails de boas-vindas.
- Responder comentários pela API (se a permissão `instagram_manage_comments` estiver ativa). A DM automática depende de mais permissões e da revisão do app.

**Depende do dono:**
- Conferir **Status da conta** (elegibilidade para recomendação) e se o perfil está **público** e **profissional**.
- **Criar a campanha de visitas ao perfil** e definir o orçamento. Eu não mexo em anúncios.
- **Chamar as parceiras para collab** por DM e **aceitar ou recusar** convites. Mandar mensagens em nome da marca precisa da sua mão ou da sua aprovação, texto a texto.
- Fazer **lives** e Stories com enquete. Stories até dá pela API, mas enquete e caixinha só no app.
- Ligar o ManyChat, se quiser DM automática por palavra-chave.
- Aprovar cada lote de vídeos antes de agendar, que é a regra atual.
- Confirmar o *crosspost* para o Facebook.

---

## Fontes

- Instagram Help Center: Sobre os reels de teste: https://help.instagram.com/1013292530224018/ (citada pelas duas fontes abaixo; não abriu sem JavaScript)
- Planoly: How to Post a Trial Reel on Instagram (23/10/2026): https://www.planoly.com/blog/how-to-post-a-trial-reel-on-instagram
- SuperProfile: Instagram trial reels, who can use them (atualizado em 30/10/2026): https://superprofile.bio/guides/instagram-trial-reels
- Meta Newsroom: Trial Reels (dez/2024): https://about.fb.com/news/2024/12/trial-reels-try-content-non-followers/
- Instagram for Creators: Trial reels: https://creators.instagram.com/blog/instagram-trial-reels
- Meta for Developers: IG User Media (`share_to_feed`, `trial_params`, `collaborators`, `cover_url`): https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
- Meta for Developers: Content Publishing (limite de 100 posts em 24 h, `content_publishing_limit`, reels de teste): https://developers.facebook.com/docs/instagram-platform/content-publishing
- Meta Transparency Center: Comportamento inautêntico: https://transparency.meta.com/policies/community-standards/inauthentic-behavior/
- Tubefilter: Instagram removes recommendations for aggregators (30/04/2026): https://tubefilter.com/2026/04/30/instagram-removes-algorithm-recommendations-repost-content-aggregator
- PetaPixel: New Instagram policies target reposted content (30/04/2026): https://petapixel.com/2026/04/30/new-instagram-policies-target-reposted-content/
- Social Media Today: limite de hashtags (dez/2025): https://www.socialmediatoday.com/news/instagram-implements-new-limits-on-hashtag-use/808309/
- Business Today: Instagram limita a 5 hashtags (19/12/2025): https://www.businesstoday.in/technology/news/story/no-more-hashtag-stuffing-instagram-limits-hashtag-usage-to-just-5-per-reel-and-post-507444-2025-12-19
- RouteNote: Mosseri, com que frequência postar: https://routenote.com/blog/how-often-you-should-post-on-instagram/
- Lindsey Gamble: Mosseri, *send rate* é o sinal mais importante: https://www.lindseygamble.com/blog/instagram-head-says-send-rate-is-more-important-than-watch-time-likes-and-comments-for-reach
- PPC Land: métrica "Instagram follows" nos anúncios (07/07/2025): https://ppc.land/meta-introduces-instagram-follows-metric-for-ads-reporting/
- Felipe Vergara: custo por seguidor com Meta Ads (América Latina): https://felipevergara.co/blogs/meta-ads/aumentar-seguidores-instagram-meta-ads/
- Influee: custos de anúncio no Instagram em 2026 (CPC e CPM): https://influee.co/br/blog/how-much-do-instagram-ads-cost
- Tecnoblog: Meta repassa impostos no Brasil: https://tecnoblog.net/noticias/meta-decide-repassar-os-custos-com-impostos-no-brasil-para-os-anunciantes/
- Featurebase: ManyChat review 2026 (preços e limites do plano grátis): https://www.featurebase.app/blog/manychat-review
