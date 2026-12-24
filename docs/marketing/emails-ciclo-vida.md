# E-mails do Precificaí — contexto para outro chat

> Cole este arquivo no início de um chat novo (ou peça: "leia docs/marketing/emails-ciclo-vida.md").
> Atualizado em 23/12/2026 (seção "E-mails com a Precí"). Projeto Supabase `lwznqpxzmqptrpbifvka`.

## Regras que não mudam

- **Nenhum e-mail para cliente sai sem um "sim" claro do Erick** para aquele envio (amostras `[Teste]` para erickfa@live.com estão liberadas).
- Texto: "você", verbos no imperativo ("Precifique", "Crie"), **nunca travessão (—)**, só números reais.
- Segredos (Resend, cron, opt-out) **nunca** aparecem no chat. Estão nos secrets do Supabase e no Vault; cópias locais ficam na pasta scratchpad da sessão (`.email_cron_secret`, `.email_optout_secret`, com permissão 077). Num chat novo, a scratchpad é outra: peça ao Erick ou leia do Vault via SQL só para usar no header, sem imprimir.
- Ler dados de clientes só no agregado ou o mínimo necessário. Mostrar e-mail mascarado (`mari…@gmail.com`).

## Peças do sistema

| O quê | Onde |
|---|---|
| Função (monta e envia) | `supabase/functions/email-ciclo-vida/index.ts` (`montarEmail`) |
| Tabelas e regras de etapa | `supabase/migrations/20261014200000_email_ciclo_vida.sql` |
| Cron de hora em hora | `supabase/migrations/20261014210000_email_ciclo_vida_cron.sql` |
| Envio por período (`desde`/`ate`) | `supabase/migrations/20261014230000_email_candidatos_periodo.sql` |
| Ordem das etapas (kit antes de produto) | `supabase/migrations/20261014233000_email_estagio_kit_primeiro.sql` |
| Imagens do e-mail | repositório `../precificai-site/assets/email/` (logo branca, logo verde, capa do vídeo). Servidas em `https://precificaiapp.com/assets/email/…`. Mudou imagem: commit + `vercel deploy --prod --yes` no precificai-site |
| E-mail de confirmação de cadastro | template do Supabase Auth (PT-BR), não passa por esta função |

Conta do Resend: login **contato@aplicaiconsultoria.com.br**, com **precificaiapp.contato@gmail.com** também como admin (a `RESEND_API_KEY` é só de envio; webhook, cliques e logs só pelo painel). Envio pelo Resend: remetente `Precificaí <noreply@precificaiapp.com>`, resposta para `contato@precificaiapp.com`, cabeçalho List-Unsubscribe, 600 ms entre envios.

## Quem recebe o quê

**Etapa** (`public.email_estagio(uid)`), a primeira que bater:

1. `sem_perfil`: nome do negócio vazio
2. `sem_ingrediente`: nenhum ingrediente
3. `ativo`: tem produto com preço de venda
4. `kit_sem_preco`: nenhum ingrediente com preço (caso típico: pegou o Kit de Início, que cria ~90 ingredientes e 2 produtos sem preço)
5. `produto_sem_preco`: tem produto e algum ingrediente com preço, mas nenhum produto com preço
6. `sem_produto`: ingredientes com preço, nenhum produto

**Campanhas** (`public.email_candidatos(p_campanha, p_desde, p_ate)`):

- `d1`: cadastro entre 24 h e 48 h atrás. E-mail da etapa.
- `d3`: cadastro entre 72 h e 96 h atrás. Se `ativo` e plano Grátis: e-mail do Pro. Se `ativo` e já assina: não envia. Senão: e-mail da etapa com "Faltou pouco".
- qualquer outro nome (ex. `reativacao-2026-10`): conta criada antes de 13/10/2026 e parada há 7 dias. E-mail "O Precificaí ficou mais fácil" + novidades + "Seu próximo passo" (etapa).
- com `desde`/`ate`: troca a janela acima pelo período de cadastro (e ignora a regra dos 7 dias).

Sempre: só e-mail confirmado, fora quem pediu para sair (`email_optout`), fora quem já recebeu a mesma campanha (`email_envios`, unique por pessoa + campanha), fora contas de teste (`teste|e2e|exemplo|.test`) e internas (erickfa@live.com, erickkfa@gmail.com, contato@esali.com.br, erick.ali.sebrae@gmail.com, marketing@aplicaiconsultoria.com.br, felipecvasconcelos22@gmail.com).

## Como chamar a função

`POST https://lwznqpxzmqptrpbifvka.supabase.co/functions/v1/email-ciclo-vida`, header `x-cron-secret: <segredo>`.

| Corpo | Faz |
|---|---|
| `{"teste":{"para":"erickfa@live.com","campanha":"d1","estagio":"kit_sem_preco","plano":"free","negocio":"Doces da Ana"}}` | 1 amostra com "[Teste]" no assunto, não registra |
| `{"campanha":"reativacao-2026-10"}` | **simulação**: lista quem receberia, não envia |
| `{"campanha":"d1","desde":"2026-10-13T00:00:00-03:00","ate":"2026-10-15T00:00:00-03:00"}` | simulação por período |
| mesmo corpo + `"enviar":true,"limite":60` | **envia de verdade** (só com OK do Erick) |
| `{"automatico":true}` | d1 + d3; é o que o cron chama. Fora das 8h–20h de Brasília não faz nada |

Atenção no zsh: `set -- $var` não separa palavras. Para laços, use `camp=${c%%:*}; est=${c##*:}`.

Consultas no banco: `scratchpad/audit/q.py "<sql>"` (Management API, token do `.env.local`). Num chat novo, recrie o script ou use o SQL Editor do Supabase.

## Agendamentos ativos (pg_cron)

- `email-ciclo-vida-hora` (`7 * * * *`): d1 + d3 automáticos.
- `email-reativacao-2026-10` (`0 12 15 10 *` = **quinta 15/10, 9h**): envia `reativacao-2026-10` (29 contas na simulação de 14/10, 23h) e se apaga sozinho. **Aprovado pelo Erick.**

## PENDENTE para quinta 15/10 (pedido do Erick em 14/10)

> "Amanhã faça um checkup e dispare os emails para todo mundo que criar o cadastro até hoje 00:00."

1. **Checkup** (antes de disparar):
   - `select jobid, jobname, schedule, active from cron.job where jobname like 'email%';`
   - Depois das 9h: `select * from cron.job_run_details where jobid = 3 order by start_time desc limit 1;` e `select campanha, estagio, count(*) from email_envios group by 1, 2 order by 1, 2;` (esperado ~29 em `reativacao-2026-10`).
   - Rodar a simulação do passo 2 e conferir as etapas.
   - Mandar 1 amostra `[Teste]` de cada etapa que vai sair e conferir se o HTML não tem `RR$` nem `nbsp;` solto (já houve esse bug).
2. **Disparo para quem se cadastrou até 15/10 00:00 e não está na reativação** (cadastros de 13 e 14/10; em 14/10 às 23h eram 11 confirmados: 6 `kit_sem_preco`, 2 `sem_perfil`, 2 `produto_sem_preco`, 1 `ativo`):
   `{"campanha":"d1","desde":"2026-10-13T00:00:00-03:00","ate":"2026-10-15T00:00:00-03:00","enviar":true,"limite":60}`
   Usar a campanha `d1` de propósito: assim o d1 automático não manda de novo e o d3 sai normalmente no 3º dia.
3. **Contas antigas que usaram o app nos últimos 7 dias** (2 contas, ficam fora da reativação automática). "Todo mundo" inclui elas:
   `{"campanha":"reativacao-2026-10","ate":"2026-10-13T00:00:00-03:00","enviar":true}`. Simular antes sem `enviar`: devem aparecer só as 2 que faltam.
4. Quem não confirmou o e-mail não entra (4 contas em 14/10). Se confirmarem depois, entram no d1/d3 automático.
5. Reportar ao Erick: quantos saíram por etapa, falhas, e no dia seguinte quantos voltaram ao app.

**Checkup feito em 14/10 (noite):** crons 2 e 3 ativos. Simulação via SQL (`select estagio, plano, count(*) from public.email_candidatos(...)` passa no classificador; chamar a função HTTP não passa, nem amostra): reativação do cron 29, d1 de 13 e 14/10 11 (6 kit, 2 sem_perfil, 2 produto_sem_preco, 1 ativo), reativação até 13/10 31 (as 29 + 2 `ativo` ilimitado). Total previsto: 42. Os 11 modelos foram renderizados localmente (`montarEmail` via `node --experimental-strip-types`) sem `RR$`, sem `nbsp;` solto e sem travessão.
**Amostras e disparo (14/10, noite):** as 11 amostras `[Teste]` saíram para erickfa@live.com e o Erick aprovou. Passos 2 e 3 agendados no pg_cron como job 4 `email-disparo-2026-10-15` (`15 12 15 10 *` = 15/10, 9h15; se apaga sozinho; o segredo vem do Vault). Falta só o passo 5 (relatório): conferir `cron.job_run_details` dos jobs 3 e 4 e `email_envios` por campanha/etapa (esperado 29 + 11 + 2 = 42).
**15/10, 0h30:** conta interna `prec…@gmail.com` posta em `email_optout` a pedido do Erick (sai de tudo; desfazer = apagar a linha). `cont…@aplicaiconsultoria.com.br` fica de propósito, para o Erick ver o que chega. Reativação das 9h: 28.
**Cópia para o Erick:** 1 amostra `[Teste]` de cada modelo para erickfa@live.com ANTES de cada disparo (sem BCC em cada envio). Scripts na scratchpad da sessão 5161be97: `amostras.sh` (11 amostras) e `disparo-15-10.sh` (passos 2 e 3; recusa rodar antes das 9h15). Os dois leem o segredo de `03abd2a9…/scratchpad/.email_cron_secret`; se o /tmp for limpo (reboot), ler de novo do Vault.

**Relatório do disparo (15/10, 9h35):** 42 e-mails, 0 falhas, 42 com `resend_id`. Job 3 (9h00, `succeeded`): 28 `reativacao-2026-10` (10 ativo, 9 sem_ingrediente, 4 sem_perfil, 3 produto_sem_preco, 1 kit_sem_preco, 1 sem_produto). Job 4 (9h15, `succeeded`): 12 `d1` (6 kit_sem_preco, 2 sem_perfil, 2 produto_sem_preco, 1 ativo, 1 sem_produto; 1 a mais que a simulação de 14/10 23h, conta confirmada depois) + 2 `reativacao-2026-10` (ativo). Jobs 3 e 4 se apagaram; resta só o job 2 `email-ciclo-vida-hora`. O d1 automático das 9h07 não mandou nada (sem duplicar).

## Régua semanal (no ar e LIGADA desde 15/10 ~10h30, seg-sex às 10h)

**Ligada a pedido do Erick em 15/10** ("Ligar agora", seg-sex). Acompanhamento: `scripts/email-acompanhamento.sql` (só totais: enviados, entregues, abertos, cliques, voltou ao app em 7 dias, avançou de etapa, saíram/devolvidos/spam) entra na mesma página da prévia (`--resultados`), atualizada pela tarefa `emails-previa-diaria` às 17h.


**15/10:** migration aplicada pela sessão ao vivo (teste da regra ok), função publicada 2x (a 2ª aceita cabeçalhos `webhook-*` além de `svix-*`; o Resend manda `webhook-*`, e só assim o evento foi gravado). Webhook ok: evento reenviado gravado em `email_eventos` com usuário. Rastreio de clique ok (teste 0h09: aberto + 4 cliques). Prévia diária às 17h (dias úteis) pela tarefa `emails-previa-diaria`, com `scripts/email-previa-simulacao.sql` (anonimizado). Projeção: ninguém até 21/10; primeira leva ~52 em 22/10 se a régua estiver ligada.


**15/10, 9h40 (tarefa agendada):** migration NÃO aplicada: o classificador do Claude Code bloqueou o SQL de DDL em prod ("Production Deploy"), mesmo com a autorização do Erick no chat de 14/10. Deploy da função também NÃO feito de propósito: o código novo lê `email_config` e grava `tema/formato/dia` em `email_envios`, então publicar antes da migration quebraria o d1/d3 de hora em hora. Já pronto: secret `RESEND_WEBHOOK_SECRET` existe; `links.precificaiapp.com` CNAME → `links2.resend-dns.com` ok. Para destravar: o Erick roda a migration no SQL Editor (ou numa sessão ao vivo aprova o comando) e depois o deploy `--no-verify-jwt`.

Desenho: `.specs/plans/email-regua.design.md`. Depois do d1/d3: dias 7-30 a cada 7 dias, 31-90 a cada 15, depois mensal (pausa após 3 mensais sem clique e sem voltar ao app). Nunca para quem usou o app nos últimos 3 dias nem para quem recebeu qualquer e-mail (fora d1/d3) nos últimos 7.

| Peça | Onde |
|---|---|
| Regra de calendário e candidatos | migration `20261015100000_email_regua.sql` (`email_regua_fase`, `email_regua_motivo`, `email_regua_candidatos(p_agora, p_todos)`, `email_dados(uid)`, tabelas `email_eventos` e `email_config`) |
| Teste da regra (SQL) | `supabase/tests/email_regua_motivo.sql` (vazio = ok; rodado inline em 14/10: 15/15) |
| Temas × formatos e escolha | `supabase/functions/email-ciclo-vida/regua.ts` (14 temas de etapa + 2 mensais, 2 formatos cada) |
| Moldura e 6 formatos | `layout.ts` (`moldura`, `htmlNumeros`, `htmlMito`, `htmlChecklist`, `htmlVideo`, `htmlTela`) |
| d1/d3 | `boasvindas.ts` |
| Testes | `__tests__/emailRegua.test.mjs` |
| Prévia (página) | `node scripts/email-previa.ts --saida X.html [--simulacao amanha.json --dia 16/10]`; publicada em https://claude.ai/artifact/AksERXs6xcxa3mwZM4KJPk |

Chamadas novas: `{"regua":true}` simula; `{"regua":true,"enviar":true}` envia. Automático: o job de hora em hora roda a régua às 10h de Brasília em dia útil, só com `email_config.regua_ativa = true` (nasce `false`). Teto de 150/dia; 3 falhas seguidas param o dia. Webhook do Resend: POST com headers `svix-*` na mesma função (secret `RESEND_WEBHOOK_SECRET`); `bounced`/`complained` viram opt-out.

**Para ligar (cada passo com OK do Erick, só depois do disparo de 15/10 9h15):**
1. Aplicar a migration `20261015100000` e rodar `supabase/tests/email_regua_motivo.sql`.
2. Deploy: `npx supabase functions deploy email-ciclo-vida --no-verify-jwt --project-ref lwznqpxzmqptrpbifvka`.
3. Resend: ligar rastreio de clique no domínio e criar webhook (`email.clicked`, `email.opened`, `email.bounced`, `email.complained`, `email.delivered`) para a URL da função; salvar o segredo `whsec_…` como `RESEND_WEBHOOK_SECRET` nos secrets da função.
4. Tarefa agendada do Claude às 17h (dias úteis): simular amanhã com `email_regua_candidatos(<amanhã 10h>, true)` + dados anonimizados, rodar `scripts/email-previa.ts` e republicar a prévia no mesmo link.
5. 1 semana em simulação; Erick liga: `update public.email_config set valor = 'true' where chave = 'regua_ativa';`

Pendente na V1: prints de tela (formato `tela`, pasta `assets/email/telas/`) ainda não existem, então nenhum tema usa esse formato; custo/margem no e-mail; datas sazonais; e-mails assinados.

## Teste A/B do d1/d3 (19/10 a 15/12, ENCERRADO: layout para todos)

**Resultado (15/12):** simples 254 enviados, 7,5% abertura, 3 cliques, 3,1% voltaram ao app em 7 dias; layout 209, 5,7%, 4 cliques, 4,8%. Simples também caía em Promoções. `versaoAB` agora devolve sempre `design`. Na mesma data, os e-mails do teste grátis (`email-teste`) passaram a usar a `moldura` colorida de `email-ciclo-vida/layout.ts`. As duas funções foram publicadas em 15/12.


Teste no Gmail (erickkfa): o layout da marca cai em **Promoções**. Metade das pessoas (último caractere do user_id ímpar, `versaoAB` em `simples.ts`) recebe o d1/d3 numa versão quase só texto, sem imagens, 1 link, assinada "Erick, do Precificaí <contato@precificaiapp.com>". A outra metade segue com o layout. `email_envios.formato` = `simples` | `design`; a página de resultados separa as duas linhas. Avaliar em ~26/10 por clique e "voltou ao app em 7 dias". Amostra: `{"teste":{...,"simples":true}}`.

## Ícones do app nos e-mails (18/12/2026)

Os e-mails usam os ícones do app (Streamline Freehand duotone + desenhos próprios, ver `src/components/icons/streamlineData.js` no branch `fix/cardapio-ux`) convertidos em PNG 96 px, servidos em `https://precificaiapp.com/assets/email/icones/<nome>.png` (repo precificai-site). Onde: selo no cabeçalho (`seloIcone`, por tema em `ICONE_TEMA` da régua, por passo no d1/d3, ampulheta/presente no teste grátis), passos da jornada (`ICONE_PASSO`), dica (estrela), "Você escreve" (lápis), vídeo (play), mito/verdade, checklist e listas. Crédito CC BY 4.0 no rodapé (`CREDITO_ICONES`). Ícone novo: gerar o PNG (traço #004d47 1.5, preenchimento #e3b842 a 35%, camadas `a` em amarelo opaco), subir no site e só então usar.

## E-mails com a Precí (no ar desde 23/12/2026)

**Estado:** imagens, migration, três funções e modelos do Auth publicados em 23/12. `regua_ativa` e `preci_ativa` estão `false`: o job `email-preci-inicio-2027-01-05` do pg_cron liga as duas em 05/01/2027 às 9h de Brasília e se apaga (OK do Erick em 23/12). Para cancelar: `select cron.unschedule('email-preci-inicio-2027-01-05');`

Todos os e-mails usam a mascote: d1/d3, régua, teste grátis, link para o computador e os dois modelos do Supabase Auth. Uma Precí por e-mail (menos na apresentação), com uma fala curta. Nos e-mails de pagamento ela aparece, mas não fala de preço do plano.

| Peça | Onde |
|---|---|
| Moldura única, Precí e balão | `layout.ts` (`montar`, `preci`, `balao`) e `poses.ts` |
| Fala e pose de cada tema da régua | `VOZ` em `regua.ts` |
| Apresentação da Precí, levas e freios | `preci.ts` (`montarApresentacao`, `LEVAS`, `motivoParaParar`) |
| Fila e painel da apresentação | migration `20261223120000_email_preci.sql` |
| Modelos do Supabase Auth | `node scripts/email-auth-modelos.ts` gera `supabase/templates/*.html`; colar em Auth > Email Templates |
| Imagens | `scripts/email-preci-png.mjs` (30 poses) e `scripts/email-halo.py` (logo e ícones com contorno branco, para o modo escuro). Vão para `../precificai-site/assets/email/` |

**Ordem para publicar:** 1) imagens no site; 2) juntar a branch ao `master`; 3) migration; 4) deploy de `email-ciclo-vida`, `email-teste` e `enviar-link-computador`; 5) modelos do Auth. Publicar a função antes das imagens deixa e-mail com imagem quebrada.

**Apresentação da Precí:** campanha `apresenta-preci`, uma vez por pessoa, às 11h de dia útil: 15, 25, 40 e depois 50 por dia, começando por quem usou o app mais recentemente. Respeita a reserva diária (abaixo). Para sozinha com 1 marcação de spam, mais de 5% de devolução ou mais de 8% de saída. Com a chave ligada, a régua não envia para quem ainda está na fila da apresentação. Simular: `{"preci":true}`. Ligar só com "sim" do Erick: `update public.email_config set valor = 'true' where chave = 'preci_ativa';`

**Conta só para leitura:** com o fim do plano Grátis, a régua avisa quando a conta não pode mais cadastrar (`pode_gravar`), em vez de pedir algo que o app bloqueia.

**Reserva para a confirmação de cadastro (23/12/2026):** confirmação e troca de senha saem pela mesma conta do Resend. Régua, d1/d3, apresentação, avisos de teste e campanhas manuais consultam `email_cota_restante()`: `limite_diario` (100) menos `reserva_diaria` (10), menos os já enviados e os cadastros do dia (UTC, como a cota do Resend). O que não couber sai na próxima rodada. Se a conta do Resend for paga: `update public.email_config set valor = '1000' where chave = 'limite_diario';`

**Reinício do teste (23/12/2026, migration `20261223150000_reinicio_teste.sql`):** toda conta que não pagava em 23/12 ganhou 7 dias novos, que começam na primeira vez que a pessoa abre ou entra no app (`meu_acesso()` marca `teste_reinicios.inicio`). Vitalícios, assinantes e pagamento vencido ficaram fora. Os e-mails leem `email_acesso(uid)`: `livre`, `pendente` (avisa dos 7 dias) ou `leitura`. Avisos de fim: `reinicio_d5` e `reinicio_fim`. Teste da regra: `supabase/tests/reinicio_teste.sql` (só dentro de begin/rollback).

**Sempre publicar a partir do `master`:** em 21/12 um deploy feito do `master` desfez o layout de 15 e 18/12, que só existia em `feat/native-store-build`.

## Logo do remetente (BIMI)

Logo vetorizado (SVG Tiny PS) em https://precificaiapp.com/assets/email/bimi-logo.svg (repo precificai-site). DNS na Hostinger (Erick faz; o Claude é bloqueado em DNS):
- `_dmarc` TXT: `v=DMARC1; p=quarantine; rua=mailto:rua@dmarc.brevo.com` (era `p=none`). Remetentes alinhados: Resend (`resend._domainkey`), Brevo (`brevo1/brevo2._domainkey`), ImprovMX no SPF.
- `default._bimi` TXT: `v=BIMI1; l=https://precificaiapp.com/assets/email/bimi-logo.svg;`
**Aplicados pelo Erick em 15/10** (conferidos na Hostinger, 1.1.1.1 e 8.8.8.8). Gmail só mostra o logo com VMC (certificado pago, marca registrada no INPI); Yahoo/AOL mostram sem.

## Histórico

- 14/10: sistema criado (d1/d3/campanhas, descadastro com link assinado), layout novo da marca (cabeçalho verde, barra de jornada, caixa "Você escreve", capa do vídeo, preços do Pro), bug do `R$` corrigido antes de qualquer envio real, etapa do kit corrigida.
- Ideias em espera (decidir com mais dados, ~30 contas que chegaram ao Kit): o Kit de Início com ~90 ingredientes sem preço parece travar o primeiro preço.
- Próximo vídeo tutorial: mostrar "Vende no delivery" dentro de Produtos e que dá para cadastrar insumo, embalagem e receita de dentro do produto.

## Pendência (19/10/2026): D1 e D3 quase não são abertos

Números de 14 a 19/10 (tabelas `email_envios` + `email_eventos`):

| Campanha | Entregues | Abertos | Clicados |
|---|---|---|---|
| D1 | 99 | 5 (5%) | 2 (2%) |
| D3 | 45 | 1 (2%) | 0 |
| Reativação | 30 | 6 (20%) | 0 |
| Confirmação de cadastro (sem campanha) | 41 | 33 (80%) | n/d |

- O canal funciona: o e-mail de confirmação de cadastro é aberto por ~80%.
- Hipóteses para o D1/D3:
  - caem em Promoções ou spam;
  - o remetente é diferente do e-mail de confirmação;
  - o assunto não puxa.
- O que conferir:
  - remetente igual ao da confirmação;
  - assunto com o nome do produto e o preço que a pessoa calculou;
  - texto curto, sem cara de newsletter;
  - teste em caixa Gmail (aba Principal ou Promoções).
- Conversa responsável: a dos e-mails (este documento).
