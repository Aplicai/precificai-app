# Carga, índices, cache e alerta de lentidão — 24/12/2026

Baseado no vídeo: medir com k6 (100 → 1000 pessoas), corrigir a consulta sem índice,
cachear o que todo mundo pede igual (Início e lista de Produtos) e alertar quando a
resposta passar de 1 s. **Nada foi rodado contra produção** além de leituras de
metadados/estatísticas (pg_indexes, pg_stat_user_tables, pg_stat_statements, pg_policies).
Estatísticas acumuladas desde 19/12/2026.

## 1. Índices — o que achei

O banco tem 30 MB e a maior tabela ~3,5 mil linhas, mas **23 tabelas com `user_id`
não têm índice que comece por `user_id`**, que é o filtro de
TODA leitura (RLS `auth.uid() = user_id` + `.eq('user_id')` do `supabaseDb.js`).
Resultado: leitura da tabela inteira a cada abertura de tela.

| Tabela | Linhas | Seq scans | Linhas lidas | Idx scans | Consulta do app (média / pico) |
|---|---|---|---|---|---|
| produto_ingredientes | 3.492 | 3.576 | **12,1 mi** | 162 | `user_id=? ORDER BY id`: 1.312× — **32 ms / 825 ms** |
| email_envios | 155 | 1.806 | 5,1 mi | 34.510 | (cron de e-mail; tabela minúscula, ok) |
| historico_precos | 45 | 1.786 | 4,7 mi | 219 | — |
| despesas_fixas | 764 | 5.775 | 4,1 mi | 3 | 1.453× — 6 ms / 217 ms |
| preparo_ingredientes | 43 | 1.185 | 2,4 mi | 78 | 881× — 17 ms / 621 ms |
| produto_preparos / produto_embalagens | 0 / 606 | 2.753 / 2.650 | 1,9 / 1,6 mi | ~100 | 6 ms / ~270 ms |
| despesas_variaveis | 33 | 5.764 | 0,9 mi | 6 | — |

Também: **42 chaves estrangeiras sem índice** (exclusão em cascata / SET NULL varre a
tabela filha inteira ao apagar produto, insumo, preparo, categoria ou conta).

Hoje funciona porque é pouco dado; com 1000 contas, `produto_ingredientes` passa de
centenas de milhares de linhas e cada abertura do Início faria scan completo — é
exatamente o "engasgo" que o vídeo descreve.

**Migration pronta (não aplicada):** `supabase/migrations/20261224090000_indices_desempenho.sql`
— 43 `create index if not exists` (colunas conferidas no schema de produção):
- itens de receita (`produto_*`, `preparo_*`, `delivery_*_itens`): `(user_id, id)` atende
  filtro + `ORDER BY id` sem ordenar; `(produto_id)`/`(preparo_id)`/`(combo_id)` para a
  busca por produto e as FKs; `(materia_prima_id)`/`(embalagem_id)` para "onde é usado" e cascata;
- financeiro e delivery (`despesas_*`, `delivery_config/produtos/adicionais/combos`): `(user_id)`;
- categorias: `(user_id, nome)` (`ORDER BY nome`);
- `vendas (user_id, data)` + `(produto_id)`; `historico_precos (user_id)`;
- FKs restantes (`categoria_id`, `embalagem_delivery_id`, `produto_preco_delivery`, `embalagem_categoria_padrao`, `email_eventos.user_id`).

Trava só a escrita, por milissegundos, em tabelas pequenas. Desfazer: `drop index if exists`.

### Outros pontos (não-índice)
- **RLS sem initplan:** 192 de 196 políticas usam `auth.uid() = user_id` "cru"; o Supabase
  recomenda `(select auth.uid()) = user_id` (avalia uma vez por consulta, não por linha).
  Ganho real só com tabelas grandes — migration separada, pós-lançamento, com teste de RLS.
- **`rpc meu_acesso`**: chamada a cada abertura, 1.118× — **76 ms de média, pico 2,8 s**. É
  `volatile` e faz UPDATE (marca o início do teste) → transação de escrita em toda abertura.
  Sugestão: só chamar o UPDATE quando `teste_reinicios.inicio is null` via função `stable`
  separada, ou cachear o resultado no app por alguns minutos.
- **INSERT em `app_aberturas`**: 25 chamadas, **373 ms de média** (pico 1,3 s) — alto para um
  insert simples; vale olhar gatilhos/políticas dessa tabela.
- `email_candidatos`/`email_teste_candidatos` (130–160 ms): cron, não afeta o cliente.

## 2. Teste de carga (k6) — pronto, não rodado

- `scripts/carga/precificai.js` — cenários `smoke` (1 VU), `c100` (100 VUs, ~10 min),
  `c1000` (1000 VUs, ~13 min). Login **uma vez** no `setup()`; VUs reusam o token.
  Lê exatamente o que Início (15 req), Produtos (12), Insumos (2) e Relatórios (21) pedem,
  mais `rpc/meu_acesso`. Thresholds: `p(95)<1000ms`, erro `<1%`; aborta se erro >5%.
  Trava `K6_CONFIRMO_ALVO` impede rodar no host errado por engano.
- `scripts/carga/README.md` — como rodar e os riscos (60 conexões no Free, CPU compartilhada,
  limite de login do Auth, egress, clientes reais sentem). **Recomendado: branch/staging.**

## 3. Cache — Início e lista de Produtos

O que já existe: cache em memória do `supabaseDb` com **TTL de 2 s** + junção de leituras
em voo + invalidação por tabela ao gravar (`frescorLeitura.js`); cópia da última carga
no aparelho por conta (`cacheHome`, `cacheProdutos`, `cacheTelas`, `trilhaCache`) usada
para desenhar na hora e offline.

O que ainda se repete:
- **Cada foco** do Início dispara ~15 requisições; Produtos ~12; Relatórios ~21. Com TTL de
  2 s, voltar ao Início 10 s depois repete tudo. 8 tabelas são lidas por Início **e** Produtos
  (`produtos`, `despesas_fixas`, `despesas_variaveis`, `faturamento_mensal`, `configuracao`,
  `materias_primas`, `preparos`, `embalagens`).
- O Início lê `produto_ingredientes/embalagens/preparos` com colunas diferentes (JOIN) das que
  Produtos lê (`SELECT *`) → chaves de cache diferentes, sem reaproveitamento.

Mudanças sugeridas (pequenas, **não implementadas** — mexem no comportamento logo após o lançamento):
1. **TTL 2 s → 30–60 s** para leituras (`CACHE_TTL` em `supabaseDb.js`). Seguro no mesmo
   aparelho, porque toda gravação já invalida a tabela e sobe a versão. Efeito colateral:
   mudança feita em OUTRO aparelho aparece até 60 s depois (puxar para atualizar deve chamar
   `clearQueryCache()`). Corta ~70% das requisições de quem navega entre abas.
2. **Unificar as leituras de itens de receita** do Início para `SELECT *` (mesma chave de
   Produtos/Relatórios) e fazer o JOIN em JS — Início→Produtos passa a reusar 6 leituras.
3. **Pós-lançamento, maior ganho em 1000 pessoas:** uma RPC `resumo_inicio()` que devolve
   tudo do Início numa ida só (15 → 1 requisição; cada requisição custa `set_config` +
   checagem de JWT/RLS — 64 mil `set_config` desde 19/12 são o item nº 1 em tempo total).
4. "Cache igual para todo mundo" (CDN) **não se aplica aos dados**: cada conta vê os seus. O
   que é igual para todos (landing, JS/CSS) já sai da CDN da Vercel.

## 4. Alerta de resposta > 1 s

**Código (implementado, testado, não commitado):** `src/database/consultaLenta.js` +
`medirConsulta()` em `supabaseDb.js` (SELECT simples e 1ª perna dos JOINs). Consulta que
demora ≥ 1 s vira evento **"Consulta lenta (>1s)"** no Sentry com tags `db_table` e
`db_tempo` (`1-2s` / `2-5s` / `>5s`) — sem SQL e sem parâmetros. No máximo 1 aviso por
tabela a cada 10 min por aparelho (não estoura a cota). Independe da amostragem de 10%
do tracing. Teste: `__tests__/consultaLenta.test.mjs`; `npm test`: 2095/2095 passando.
Entra em produção só com novo build/deploy.

**Passos no Sentry (dono):**
1. *Alerts → Create Alert → Issues* → **"Issue alert"**.
2. Ambiente: `production`. Quando: *"The issue is seen more than **5** times in **1 hour**"*
   (ou "A new issue is created" para começar).
3. Filtro (*IF*): *"The event's **message** contains `Consulta lenta`"*.
4. Ação (*THEN*): *Send a notification to* → e-mail do dono (ou Slack/Discord se ligado).
   Nome: "Precificaí — consulta > 1 s". Salvar.
5. Opcional (tracing, amostra de 10%): *Alerts → Create Alert → Performance → Transaction
   Duration* → `p95(transaction.duration)` **> 1000 ms** em janela de 10 min, ambiente
   production → e-mail. Só funciona se o SDK estiver gerando transações (confira em
   *Performance/Insights* se aparecem; se não, é preciso habilitar a integração de tracing).

**Supabase:** no Free não há alerta por log; use *Database → Query Performance* (ordenar por
mean time) após cada teste de carga.

## O que precisa do OK do dono
1. Aplicar a migration de índices em produção (madrugada):
   `supabase db push` (ou colar o arquivo no SQL Editor).
2. Rodar o teste de carga — de preferência num branch/staging; em produção só `smoke`/`c100`.
3. Commit + build/deploy do alerta de consulta lenta e criar o alerta no Sentry.
