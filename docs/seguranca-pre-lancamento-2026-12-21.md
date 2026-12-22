# Checkup de segurança pré-lançamento — Precificaí (21/12/2026)

Escopo: worktree `wt-ux` (HEAD `14fe6bf` = origin/master), landing `/Users/erick/Documents/precificai-site`, **produção conferida ao vivo**: banco `lwznqpxzmqptrpbifvka` (só SELECT em catálogos), Management API (só GET), headers via `curl`, edge functions chamadas sem login, e o app web aberto uma vez para ver o console.
Base: auditoria de 18/12 (`scratchpad/auditoria-seguranca.md`). Nada foi alterado: nem código, nem banco, nem config, nem deploy. O único arquivo escrito foi este. Nenhum valor de segredo aparece aqui.

## Resumo

- **Nada crítico nem alto.** O que ficou "NÃO VERIFICÁVEL" em 18/12 foi conferido em prod e está OK:
  - RLS em 53 de 53 tabelas;
  - todas as 196 policies usam `auth.uid()`;
  - `subscriptions`, `beta_features` e `email_optout` estão só leitura;
  - as funções SECURITY DEFINER estão fechadas;
  - o cron de expurgo está ativo;
  - os segredos do cron estão no Vault.
- **As correções de 18/12 estão no ar:**
  - a migration de dono está aplicada (15 triggers `conferir_dono`, e `email_dados` filtra `m.user_id = uid`). Conferi: **0 ligações cruzadas** já existentes;
  - a CSP estrita está ativa, sem `unsafe-inline`/`unsafe-eval` em `script-src`, sem nenhuma violação no console;
  - HSTS com `includeSubDomains`;
  - CORS sem localhost (o secret `ALLOW_LOCALHOST_CORS` não existe em prod);
  - e-mail confirmado exigido nas funções de IA e no link do computador;
  - o descadastro rejeita link forjado (400);
  - o Sentry limpa `token_hash`;
  - `tests/globalSetup.js` não tem mais senha padrão.
- **Ainda abertos (MÉDIA):**
  - CAPTCHA desligado no Auth;
  - leaked password protection desligado;
  - `www.precificaiapp.com` com certificado inválido.
- **Ainda abertos (BAIXA):**
  - grants de tabela sobrando (o RLS cobre);
  - SSL não obrigatório nas conexões diretas ao Postgres;
  - landing sem CSP;
  - dependências.

## Tabela dos 20 itens

| # | Item | Status | Evidência curta |
|---|------|--------|-----------------|
| 1 | Chaves escondidas | **OK** | O bundle web ao vivo (3 JS) só tem JWT `role=anon`. Nenhum valor não-`EXPO_PUBLIC` do `.env.local` aparece no bundle. `eas.json` limpo. `EXPO_PUBLIC_TEST_LINK_LOGIN` só no perfil `preview`, e não está no `.env.local`. |
| 2 | Segredos no histórico | **OK** | gitleaks não está instalado; fiz varredura por regex em 651 commits do app e no histórico da landing. Achei só a anon key (5 ocorrências). Os valores literais do `.env.local` (service role, senha do banco, access token, Resend, Gemini, OIDC, senha demo) têm 0 ocorrências nos dois repositórios. |
| 3 | Só anon key no cliente | **OK** | `createClient(url, anonKey)`. O JWT do bundle decodifica `anon`. |
| 4 | RLS por usuário (prod) | **OK** | 53/53 tabelas com RLS. 196 policies, todas com `auth.uid()`, nenhuma `true` permissiva. As 12 tabelas de sistema não têm policy (negam tudo). 63 policies RESTRICTIVE com `pode_gravar`. Triggers de dono ativos. Sem views e sem buckets. Ressalva BAIXA: grants sobrando, ver correção 5. |
| 5 | Dados sensíveis | **OK / BAIXA** | Sem CPF/cartão no banco (checkout hospedado pelo Asaas). Telefone em texto puro sob RLS. Meta CAPI com hash e consentimento. **BAIXA:** "Enforce SSL" do Postgres desligado e banco aberto a `0.0.0.0/0` (padrão). |
| 6 | Auth no servidor | **OK** | Sem token, as 16 functions deployadas respondem 401. Com só a anon key: 401 (`meta-evento` devolve 403 por consentimento antes do `getUser`, depois exige JWT). `asaas-create-checkout` e `asaas-cancel-subscription` com `verify_jwt=true`; as demais validam com `auth.getUser`, segredo em tempo constante ou HMAC. `send-push` e `suggest-price` **não estão deployadas** (404) e o app não as chama. |
| 7 | Logs | **OK** | Sentry: `beforeSend` + `beforeBreadcrumb` limpam `token_hash`, `access_token`, `code` e outros (`src/utils/urlSensivel.js`). As functions não logam e-mail, token nem corpo. Logs do Supabase/Sentry só para membros da organização. |
| 8 | Adulteração de campos | **OK** | `subscriptions`: só SELECT, sem grant de escrita, nem por coluna. O teste grátis vem de `auth.users.created_at`. `plan_limit`/`pode_gravar`/`tem_plano_pago`/`teste_ate` só respondem para o próprio `auth.uid()`. As RPCs de estoque conferem `user_id = auth.uid()` e `pode_gravar`. O preço do checkout é calculado no servidor. |
| 9 | Sessão/tokens | **OK / BAIXA** | Rotação de refresh token ligada (reuse 10 s), JWT de 1 h, PKCE, `allowBackup=false`. Web: sessão no `localStorage`, risco que a CSP estrita reduz. Mobile: AsyncStorage sem cifra (BAIXA). |
| 10 | Hash de senha | **OK / PENDENTE-ERICK** | bcrypt do Supabase. Mínimo de 8 caracteres com minúscula, maiúscula e dígito. Reautenticação exigida para trocar senha; troca de e-mail segura ligada. **Leaked password protection (HIBP) desligado**: o advisor reclama. |
| 11 | Rate limit login | **OK** | Limites do Auth no padrão: `rate_limit_verify` 30, `rate_limit_otp` 30, refresh 150 (por 5 min por IP); e-mail 30/h via SMTP próprio (Resend). O app ainda tem contagem própria (só cliente). |
| 12 | Bots/CAPTCHA | **CORRIGIR (PENDENTE-ERICK)** | `security_captcha_enabled=false`. Atenuado desde 18/12: e-mail confirmado nas IAs e metade da cota de `ler-*` nas primeiras 24 h. Mas os tetos diários do **projeto** ainda podem ser esgotados por contas com e-mail descartável. `send-feedback-email` limita em memória. |
| 13 | Queries parametrizadas | **OK** | Sem mudança: PostgREST via supabase-js; RPCs com `format('%I')`/`USING`. |
| 14 | Validação de entradas | **OK / BAIXA** | Limites de corpo, MIME e assinatura nas functions. Tabelas sem `CHECK` de tamanho (BAIXA). |
| 15 | XSS/escape | **OK** | Sem mudança: `escapeHtml` nos PDFs, `esc()` nos e-mails, iframe sandbox. CSP estrita em prod. |
| 16 | Uploads | **OK** | Prod sem buckets de Storage. Os uploads de IA são validados e não ficam guardados. |
| 17 | Respostas enxutas | **OK** | PostgREST `max_rows=1000`, só tabelas do dono. O `result` bruto do `send-push` deixou de existir (função não deployada). |
| 18 | Headers | **OK (app) / BAIXA (landing)** | App ao vivo: CSP estrita, HSTS 2 anos com `includeSubDomains`, XFO DENY, nosniff, Referrer, Permissions com `payment=()`. Landing: sem CSP, Permissions sem `payment=()`, HSTS sem `includeSubDomains`. |
| 19 | HTTPS | **CORRIGIR (PENDENTE-ERICK)** | http responde 308 para https nos 3 nomes. Mas **`https://www.precificaiapp.com` falha no TLS**: o certificado só cobre `precificaiapp.com`, e o `http://www` redireciona para esse https quebrado. |
| 20 | Dependências | **BAIXA** | `npm audit --omit=dev`: 43 achados (2 críticos, 30 altos, 10 moderados, 1 baixo). Os críticos (`shell-quote`, `cross-spawn`) e quase todos os altos são da cadeia de build do Expo (config-plugins, xmldom, tar, postcss, ws do metro). Só `@react-navigation/*` 6 → `query-string`/`decode-uri-component` chega ao app (DoS local por URL malformada). Não rodar `npm audit fix --force` (faz downgrade). Saída: `scratchpad/npm-audit-1221.json`. |

## Correções, por severidade

### MÉDIA

1. **CAPTCHA no Auth** (signup, login, esqueci a senha) — **precisa de OK/ação do Erick**.
   - Painel: Supabase > Auth > Bot protection (Turnstile é grátis).
   - O app precisa mandar `captchaToken`: no web, widget Turnstile; no Android, Turnstile em WebView. A CSP precisa liberar `challenges.cloudflare.com` em `script-src` e `frame-src`.
   - Ligar no painel **antes** do app mandar o token quebra o login de todo mundo. A ordem é: código → deploy → ligar no painel.
2. **`www.precificaiapp.com` com certificado inválido** — **precisa de ação do Erick (painel da Vercel, sem custo)**. Adicionar `www.precificaiapp.com` ao projeto da landing, com redirect 308 para o apex. Quem digita `www` hoje vê um aviso de segurança.
3. **Leaked password protection (HIBP)** — **precisa de OK do Erick**. Painel > Auth > Password security. É recurso do plano Pro: confirmar se o plano atual inclui.
4. **Teto diário de IA do projeto inteiro esgotável por contas em massa** — **seguro aplicar agora (código das functions e RPC)**, mas mexe em regra de produto. Reservar parte do teto do projeto para pagantes e contas com mais de 24 h (por exemplo, contas novas só usam até 50% do teto do projeto). O CAPTCHA (item 1) reduz bastante esse risco.

### BAIXA

5. **Grants sobrando em tabelas de sistema** — **seguro aplicar agora (migration)**. Hoje o RLS sem policy já nega tudo, então isso é só defesa em profundidade.
   - `email_config`, `email_envios`, `email_eventos` e `confirmacao_lembretes` dão SELECT/INSERT/UPDATE/DELETE para `anon` e `authenticated`.
   - `account_deletion_requests` e `feedback` dão o mesmo para `anon`.
   - Migration: `REVOKE ALL ON public.email_config, public.email_envios, public.email_eventos, public.confirmacao_lembretes FROM anon, authenticated;` e `REVOKE ALL ON public.account_deletion_requests, public.feedback FROM anon;`.
6. **`search_path` mutável** em `set_updated_at`, `email_regua_motivo` e `email_regua_fase` (advisor WARN) — **seguro aplicar agora (migration)**: `ALTER FUNCTION ... SET search_path = public, pg_catalog`.
7. **SSL obrigatório no Postgres** — **precisa de OK do Erick (painel > Database > SSL enforcement)**. Restringir IPs é opcional. Antes de ligar, conferir que as conexões do CLI/pooler usam SSL (o padrão usa).
8. **CSP na landing**, mais `payment=()` e HSTS com `includeSubDomains` no apex — **seguro aplicar agora (`precificai-site/vercel.json`), testando antes em Report-Only**.
   - A landing tem um `<script>` inline (`index.html:694`), que vai precisar de hash.
   - Também carrega `pcf-tracking.js` e o pixel do Meta.
9. **Limite em memória no `send-feedback-email`** (zera a cada cold start) — **seguro aplicar agora**: mover para tabela/RPC, como `link_acesso_reservar`.
10. **Código morto `send-push` e `suggest-price`** (não deployados, não chamados pelo app) — **seguro aplicar agora**: remover do repo ou marcar como não-deployar, para ninguém subir sem revisão.
11. **Dependências** — **depois do lançamento**:
    - `npx expo install --check` para alinhar os patches do SDK 54;
    - planejar React Navigation 7.
12. **Sessão no mobile em SecureStore** — **depois do lançamento** (dependência nova).
13. **Operacional** — **ação do Erick**:
    - o `.env.local` com service role, senha do banco e access token está copiado em várias worktrees de `/private/tmp`. Apagar as worktrees antigas e guardar esses segredos fora do projeto;
    - conferir no painel do EAS que o ambiente `production` não define `EXPO_PUBLIC_TEST_LINK_LOGIN` (aqui não deu para ver: CLI `eas` não instalado).

## Conferido e sem ação

- Edge functions: todas com status ACTIVE.
  - 13 redeployadas hoje.
  - `asaas-admin`, `asaas-webhook` e `lembrete-confirmacao` ficaram com as versões de 11 e 16/12.
  - Os secrets necessários estão definidos: `EMAIL_OPTOUT_SECRET`, `ASAAS_WEBHOOK_TOKEN`, `REVENUECAT_WEBHOOK_AUTH`, `EMAIL_CRON_SECRET` e `RESEND_WEBHOOK_SECRET`.
- Cron: `purge-deleted-accounts-daily` ativo.
  - Os jobs de e-mail leem o segredo do Vault (nenhum JWT literal no `cron.job`).
  - `anon` e `authenticated` não têm USAGE em `cron` nem em `vault`.
- Auth:
  - `site_url` e allow-list restritos ao domínio do app e a `precificai://**` (o PKCE neutraliza o sequestro do esquema);
  - login anônimo e por telefone desligados;
  - confirmação de e-mail ligada (`mailer_autoconfirm=false`): 18 de 452 contas não confirmadas.
- CORS das functions: uma origem desconhecida recebe `Access-Control-Allow-Origin: https://app.precificaiapp.com`.
- Android: `allowBackup=false`, sem `usesCleartextTraffic`. A pasta `android/` é gerada e ignorada pelo Git; a assinatura de release é do EAS.
