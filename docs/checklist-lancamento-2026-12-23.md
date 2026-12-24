# Checklist de lançamento — Precificaí (23/12/2026)

Base: master `650d381`. Só leitura: nada foi editado, publicado nem mudado em painel. Este é o único arquivo escrito. Nenhum valor de segredo aparece aqui.
Relatórios anteriores aproveitados (sem refazer): `docs/seguranca-pre-lancamento-2026-12-21.md`, `docs/seguranca-recheck-2026-12-22.md`, `docs/seguranca-diff-v5-2026-12-22.md`.
**Não deu para conferir:** a consulta só de leitura à Management API do Supabase (backups, plano) foi bloqueada pela checagem do modo automático. Por isso os itens 13, 14 e 15 dependem do painel.

| # | Item | Status | Evidência | Menor correção / quem faz |
|---|------|--------|-----------|---------------------------|
| 1 | CI/CD | **PARCIAL** | Não existe `.github/` nem outro CI. O deploy web é manual (`scripts/deploy-web.sh`, com smoke no fim). O auto-deploy da Vercel pelo GitHub é instável (cache stale, ver skill `vercel-deploy`). Android: EAS manual. | Código: `.github/workflows/test.yml` com `npm ci && npm test` em push/PR. O deploy pode continuar manual. |
| 2 | Testes unitários | **FEITO** | `npm test`: **2090 testes, 2090 passam, 0 falhas** (5 s). 241 arquivos em `__tests__/`. | — |
| 3 | Smoke tests | **FEITO** | `scripts/smoke-test-prod.js` (`npm run smoke:prod`) e o smoke no fim do `deploy-web.sh`. Só conferem o bundle e a chave, não a interface. | — |
| 4 | Testes de regressão | **PARCIAL** | Há 10 specs Playwright em `tests/` (golden path, responsivo, todas as telas), mas não rodam em CI. O memory bank lista "atualizar 11 testes E2E" como pendente. A regressão real foram os tours manuais v1 a v7. | Código: atualizar o golden path e rodar antes de cada release. |
| 5 | SEO/AEO | **PARCIAL** | Landing: `canonical`, OG e JSON-LD (`SoftwareApplication`, `FAQPage`, `Offer`) OK. Mas `https://precificaiapp.com/robots.txt` e `/sitemap.xml` dão **404**. No app, `/robots.txt` devolve o HTML do SPA. | Código: `robots.txt` e `sitemap.xml` no `precificai-site`. `public/robots.txt` no app com `Disallow: /`, liberando `/privacy`, `/terms` e `/excluir-conta`. |
| 6 | Alertas | **PARCIAL / Erick** | O Sentry captura (`src/utils/errorReporter.js:169`). As regras de alerta (e-mail quando surge um erro novo ou há pico) não foram conferidas no painel. As edge functions não mandam nada ao Sentry. | Erick: Sentry > Alerts > "Issue alert: novo issue" e "pico de erros" por e-mail. |
| 7 | Monitoramento de performance | **PARCIAL** | Sentry `tracesSampleRate: 0.1` em produção (`errorReporter.js:173`). Nenhum painel de Web Vitals nem de tempo das functions (só logs `ev:'gemini' ms`). | Opcional pós-lançamento. |
| 8 | Analytics | **PARCIAL** | Só o rastreio de aquisição: Pixel e CAPI do Meta, com consentimento (`src/utils/marketing.js`). Não há analytics de produto (ativação e retenção). | Código: o painel que o coordenador vai montar (cadastros, 1º preço, volta no D1) a partir do banco, filtrando as contas internas. |
| 9 | Auth em todo endpoint | **FEITO** | Recheck de 22/12 ao vivo: as 16 functions deployadas dão 401 sem token e com a anon key (`meta-evento` dá 403). Webhooks usam segredo em tempo constante (`asaas-webhook/index.ts:120`). | Código (BAIXA): remover `send-push` e `suggest-price` (não deployadas). |
| 10 | Auditoria de dependências | **PARCIAL** | `npm audit --omit=dev`: 34 achados (2 críticos, 19 altos, 12 moderados, 1 baixo). Quase todos da cadeia de build do Expo. Só `@react-navigation` 6 → `query-string` chega ao app. | Pós-lançamento: `npx expo install --check` e React Navigation 7. Nunca `audit fix --force`. |
| 11 | Testado em vários aparelhos | **PARCIAL** | Emulador Android, simulador iOS, tours desktop e mobile v7 no navegador. Ainda falta o teste num celular Android real pelo link de teste interno. | Erick: instalar pelo teste interno no próprio celular (passo 2 do Play Console). |
| 12 | Testado em rede lenta | **PARCIAL** | Há tratamento: `cargaSegura`, `CargaErroBanner` com tentar de novo, cache offline da Home, `public/offline.html`. Não há registro de teste com 3G simulado. O bundle principal tem **1,33 MB** (br). | Código: uma rodada no Chrome com "Slow 4G" (login, Home, novo produto). |
| 13 | Teto de gastos e alertas de cobrança | **NÃO VERIFICADO / Erick** | Gemini no grátis (sem faturamento é um teto natural). Resend FREE (100/dia, com reserva no código). Plano e spend cap do Supabase, Vercel e EAS não conferidos. | Erick: Supabase > Billing > Spend cap ligado. Vercel > Usage notifications. Google Cloud > Budget alert antes de ligar o faturamento do Gemini. EAS no plano grátis. |
| 14 | Backup do banco | **NÃO VERIFICADO / Erick** | A consulta à API de backups foi bloqueada. No plano Free do Supabase não há backup baixável nem PITR. | Erick: conferir em Database > Backups. No Free: `supabase db dump` semanal guardado fora do repo. |
| 15 | Restauração testada | **NÃO FEITO** | Só o restore da conta de teste (`video/molde/conta_teste.mjs restore`), não do banco. | Erick/código: restaurar um dump num projeto descartável uma vez e anotar o passo a passo. |
| 16 | Plano de rollback | **PARCIAL** | Web: `vercel alias set <deploy-anterior> app.precificaiapp.com` (`techContext.md:235`). Android: não tem `expo-updates`, então voltar = novo versionCode ou pausar o rollout na Play. **Riscos:** o `deploy.sh` antigo não aplica headers e CSP; a skill `vercel-deploy` (linha 105) aponta o apex `precificaiapp.com`, o que "come" a landing. | Código: apagar ou avisar no `deploy.sh`, corrigir a skill e escrever o rollback em 5 linhas no `scripts/README.md`. Erick: lançar na Play com rollout gradual (ex.: 20%). |
| 17 | Segredos fora do repo | **FEITO** | `.env*` no `.gitignore:63` (só `.env.example` versionado). 0 padrões de segredo nos 52 commits desde 21/12. Varredura completa do histórico em 21/12. `EXPO_PUBLIC_TEST_LINK_LOGIN` já saiu do `.env.local`. O gitleaks não está instalado. | Cuidado: `docs/play-store/builds/*.aab` e `video/` estão sem rastreio; não commitar. |
| 18 | Trocar chaves vazadas | **NÃO SE APLICA** | Nada vazou (21/12 e hoje). | Erick (higiene, pendente de 21/12): apagar as worktrees antigas em `/private/tmp` com cópia do `.env.local`. |
| 19 | Rate limiting | **PARCIAL** | IA com cota por conta e por projeto em RPC (`montar-receita/index.ts:192-197`, `ler-*`). Limites do Auth no padrão. `link-acesso` e e-mail com cota. **CAPTCHA desligado.** `send-feedback-email` limita em memória (`:23`). | Erick + código: CAPTCHA Turnstile (código → deploy → ligar no painel). Código: levar o limite do feedback para RPC. |
| 20 | Rastreio de erros | **FEITO** | Sentry no app com `beforeSend` e limpeza de tokens. `ErrorBoundary` global (`App.js:12`). | (Functions só em log.) |
| 21 | Logging | **FEITO** | Functions com log JSON sem conteúdo nem dados pessoais (`ler-nota/index.ts:178`). Logs do Supabase e do Sentry restritos à organização. | — |
| 22 | Monitoramento de disponibilidade | **NÃO FEITO** | Nada configurado. | Erick (5 min, grátis): UptimeRobot ou Better Stack em `app.precificaiapp.com`, `precificaiapp.com` e uma function, com alerta por e-mail. |
| 23 | Ambiente de staging | **PARCIAL** | Preview da Vercel e perfil `preview` do EAS existem. O backend é um só: o Supabase de produção. | Pós-lançamento: branch ou projeto Supabase de staging (custo; Erick). |
| 24 | Domínio próprio + SSL | **FEITO** | Os 3 nomes com TLS válido (`www` corrigido em 22/12), http → 308, HSTS `includeSubDomains` no app. | Código (BAIXA): `includeSubDomains`/CSP na landing (`precificai-site/vercel.json`). |
| 25 | SPF/DKIM/DMARC | **FEITO** | `resend._domainkey` com chave DKIM. `send.precificaiapp.com`: SPF `amazonses` e MX de feedback do Resend. `_dmarc`: `p=quarantine`. SPF raiz com improvmx e brevo. | — |
| 26 | 404, 500, vazio e carregando reais | **PARCIAL** | App: `EmptyState`, `Skeleton`, `CargaErroBanner`, `ErrorBoundary`. Mas não há rota NotFound: um caminho desconhecido vira login ou Home, com 200. Landing: o 404 é o padrão da Vercel ("NOT_FOUND", texto puro). | Código: `404.html` com a marca no `precificai-site`. |
| 27 | Evals da IA | **PARCIAL** | Testes de parser e sanitização (`iaSanitizar`, `montarReceita*`, `lerVendas`, `notaFiscal*`). Não há conjunto fixo de casos rodado contra o modelo real. | Código: 20 a 30 produtos e notas de referência com a saída esperada, rodados antes de trocar de modelo. |
| 28 | Testes de prompt injection | **PARCIAL** | Defesas: `responseSchema` JSON com enum, entrada cortada (80/160 caracteres, `montar-receita:82-93`), limpeza de dados pessoais e validação no servidor. Não há caso de teste de injeção. | Código: casos como "ignore as instruções…" em nome, descrição e imagem, conferindo que a saída continua no schema. |
| 29 | Fallback com o modelo fora | **FEITO** | Modelo reserva com prazo total e por tentativa (`montar-receita/index.ts:185-231`, `ler-nota:40-41`). Devolve `error:'ia'` (502) ou `limite` (429). Sem chave → 503. | — |
| 30 | Limite de tokens / contexto | **PARCIAL** | Entrada limitada (texto curto, arquivo ≤ 6 MB) e saída limitada pelo schema e por "máx. 15 ingredientes". Nenhum `maxOutputTokens` no `generationConfig`. | Código: `maxOutputTokens` (ex.: 2048 para receita, 8192 para cardápio e nota). |
| 31 | Acessibilidade | **PARCIAL** | Cerca de 600 `accessibilityLabel` e 632 `accessibilityRole`. Mas o HTML do app é `<html lang="en">` e não houve auditoria WCAG formal. | Código: `lang="pt-BR"` no HTML do app. Pós-lançamento: auditoria de contraste e alvos de toque. |
| 32 | Privacidade e termos | **PARCIAL** | `app.precificaiapp.com/privacy`, `/terms` e `/excluir-conta` com 200 e título certo. Telas no app e aceite no cadastro. **Bug:** a landing aponta "Termos" para `https://app.precificaiapp.com/termos`, que abre o SPA (1380 bytes, título "Precificaí"), não os termos. | Código (1 linha): no `precificai-site/index.html`, trocar `/termos` por `/terms`. |
| 33 | Consentimento de cookies | **FEITO** | `pcf_consent_v2` (`precificai-site/pcf-tracking.js:28`) e `askConsent`/`aoResponderCookies` no app. O Pixel só carrega depois do aceite. | — |
| 34 | Excluir conta e dados | **FEITO** | `ContaSegurancaScreen.js:263` com exigência de login recente, página pública `/excluir-conta` (exigida pela Play) e cron `purge-deleted-accounts-daily` ativo. | BAIXA B2 (ver diff v5): conferir o login recente desta sessão. |
| 35 | Recuperar senha funciona | **FEITO (código)** | `ForgotPasswordScreen` → `resetPasswordForEmail` → rota `/reset-password` + `recoveryFlag`. E-mail pelo SMTP do Resend, com reserva diária para e-mails de auth. | Atenção: Auth com 30 e-mails/h e Resend com 100/dia. Rever antes de subir anúncios. |
| 36 | Verificação de e-mail funciona | **FEITO** | `mailer_autoconfirm=false` (22/12), `lembrete-confirmacao`, e as IAs exigem e-mail confirmado. | Mesmo limite de e-mail do item 35. |
| 37 | Imagens OG e favicon | **PARCIAL** | Landing: OG 1200×630 (`og-cover-2026-12.png`, 200, 112 KB), Twitter card e favicon. App: `favicon.ico` OK, mas **sem description nem OG**: link do app compartilhado no WhatsApp aparece sem prévia. | Código: meta description e OG no HTML do app web. |
| 38 | Imagens otimizadas | **FEITO** | Landing: `assets/images` 500 KB no total, Precí em SVG. Maior arquivo do app: `public/videos/como-funciona.mp4` (2,9 MB, carregado sob demanda). | — |
| 39 | Cache | **FEITO** | `_expo/static/js/*`: `public, max-age=31536000, immutable` + brotli. `index.html` e `sw.js`: `max-age=0, must-revalidate`. | — |
| 40 | README | **NÃO FEITO** | `README.txt` está vazio (2 linhas). Só existe `scripts/README.md`. | Código: README curto (stack, como rodar, testes, deploy web e Android, rollback, onde estão os segredos). |

## O que falta, por ordem de importância

### Dá para fazer em código agora
1. **Corrigir o link "Termos" da landing** (`/termos` → `/terms`). Hoje abre o app em vez dos termos, e a Play e o usuário veem isso.
2. **Neutralizar as armadilhas de deploy:** avisar ou remover o `deploy.sh` antigo (sobe sem CSP) e corrigir a skill `vercel-deploy`, que aponta o apex e derruba a landing. Escrever o rollback no `scripts/README.md`.
3. **Painel de uso** (cadastros reais, 1º preço, volta no D1), filtrando as contas internas.
4. **`maxOutputTokens`** nas chamadas ao Gemini, mais casos de prompt injection nos testes.
5. **CI mínimo:** GitHub Actions rodando `npm test` em push/PR.
6. **SEO e prévia:** `robots.txt`, `sitemap.xml` e `404.html` na landing. `robots.txt` (noindex) no app. `lang="pt-BR"`, description e OG no HTML do app.
7. **Rate limit do feedback em RPC** (sai da memória).
8. **README** e rodada rápida com "Slow 4G" no Chrome.
9. Pós-lançamento: conjunto de evals da IA, Playwright atualizado, `expo install --check`, React Navigation 7.

### Precisa do Erick no painel
1. **Spend cap e alertas de cobrança:** Supabase (spend cap ligado), Vercel (usage notifications), Google Cloud (budget alert antes de ligar o faturamento do Gemini).
2. **Backup:** conferir em Database > Backups. No plano Free, combinar um `db dump` semanal fora do repo e **testar uma restauração** num projeto descartável.
3. **Monitoramento de disponibilidade** grátis (UptimeRobot ou Better Stack) no app, na landing e numa function.
4. **Alertas do Sentry** por e-mail (issue novo e pico).
5. **Play Console:** instalar pelo teste interno no celular real, depois produção com **rollout gradual**.
6. **CAPTCHA Turnstile** (depois do código pronto) e **HIBP**, pendentes desde 21/12.
7. Higiene: apagar as worktrees antigas com cópia do `.env.local`.
