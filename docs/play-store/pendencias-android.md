# Pendências — app Android na Google Play (com RevenueCat)

> Criado em 10/12/2026. Para retomar, peça: "me mostra as pendências do Android".
> Código: tudo no `master` (656628a, 11/12). Pacote `com.precificaiapp.app`.
> Decidido: cobrança pela Google Play, via RevenueCat. Mesma conta no app e no computador.

## Com o Erick

- [ ] **1. Conta no Play Console** — play.google.com/console, US$ 25 (taxa única).
  - Conta de **organização**: D-U-N-S **761904993** (APLICAI CONSULTORIA E TREINAMENTO LTDA, Juiz de Fora/MG). Cadastro D&B sem telefone: informar o da empresa no Google.
  - Pessoal (CPF): exige teste fechado com 12 pessoas por 14 dias seguidos antes de publicar.
  - Organização (CNPJ): sem essa exigência; pede número D-U-N-S (grátis, sai em alguns dias). **Recomendado se houver CNPJ.**
  - Verificação de identidade pode levar dias.
- [ ] **2. Perfil de pagamentos** — Play Console → Configuração → Perfil de pagamentos (conta bancária que recebe).
- [ ] **3. Criar o app no Play Console** — nome Precificaí, português (Brasil), App, Gratuito.
- [x] **4. Conta no RevenueCat** — criada (16/12). Projeto "Precificaí" (id c1512af1), app Play Store `com.precificaiapp.app`, entitlement `pro`. Chave pública goog_ já em EAS env (production + preview). Falta: chave secreta sk_ (Erick cria em API keys › New secret API key e cola no .env.local como REVENUECAT_SECRET_KEY), credenciais da Google (depois do Play Console), produtos/oferta e webhook.
  - Projeto "Precificaí" → app Android `com.precificaiapp.app`.
  - Mandar a chave pública do Android (`goog_…`).
- [ ] **5. Ligar RevenueCat ↔ Google** (passo a passo do Claude):
  - Google Cloud: conta de serviço + ativar APIs; Play Console: dar acesso a ela.
  - Enviar o JSON da conta de serviço **direto** no painel do RevenueCat (nunca pelo chat).
  - Avisos em tempo real da Google (Pub/Sub) — o RevenueCat guia.
- [ ] **6. Preço no app** — igual ao site ou maior (Google fica com 15%)? Ver também a decisão mensal × anual abaixo.
- [ ] **7. Primeiro envio** — subir à mão o .aab que o Claude gerar em Testes → Teste interno. Cadastrar e-mails como testadores de licença (compra de teste sem cobrança).
- [ ] **8. Criar as assinaturas no Play Console** (só depois do passo 7) com os IDs que o Claude passar.
  - Dá para ter mensal e anual: 1 assinatura (`pro`) com 2 planos básicos (`mensal`, `anual`). Ilimitado é legado desde 13/10 (não vende). **Sem teste grátis da Google** (decidido 11/12: o teste de 7 dias é o nosso, sem cartão).
- [ ] **9. Questionários da Google** — segurança dos dados, classificação etária, público-alvo (respostas prontas pelo Claude).
- [ ] **10. Testadores** — se a conta for pessoal: juntar 12 pessoas para o teste fechado de 14 dias.

## Com o Claude

- [x] Integrar RevenueCat no app (`react-native-purchases` 11.1, compatível com o Expo 54): tela de assinatura da Google Play (preço vindo da loja, anual em destaque, Restaurar compras, Termos/Privacidade, aviso de renovação automática), cancelar/ver pela Play Store, cobrança recusada manda para a Play Store. Branch `feat/revenuecat` (ee9d3c3), **não publicado**. Só liga com a chave `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (goog_…) no build.
  - Modelo decidido (11/12): 7 dias grátis pela nossa conta, sem cartão e sem escolher plano. Botão "Assinar" disponível durante o teste; no fim, tela "Escolha seu plano" (mensal/anual, anual marcado). Sem assinar → só leitura. Avisos no 5º e 7º dia (e-mail já existe; push depende do FCM).
- [x] Função `revenuecat-webhook` no Supabase (branch `feat/revenuecat`, ccc56bd, **não publicada**): recebe os avisos do RevenueCat, confere a assinatura na API dele e grava em `subscriptions` (renovação, cancelamento, reembolso, cobrança falhou). Nunca derruba assinatura do site. Migração `20261212120000_assinatura_loja.sql` (coluna `origem` + dedupe) — aplicar ANTES de publicar o asaas-webhook novo.
- [x] Servidor do RevenueCat publicado (16/12): migração origem + revenuecat_eventos aplicada, funções revenuecat-webhook e asaas-webhook (master ada77f5) publicadas, segredos REVENUECAT_SECRET_KEY e REVENUECAT_WEBHOOK_AUTH no Supabase (cópia no .env.local). Testado: sem código 401, TEST 200, compra simulada sem assinatura real não altera nada.
- [x] Webhook do RevenueCat ligado (16/12): "Supabase Precificaí", Production + Sandbox, eventos recomendados; evento de teste respondeu 200.
- **No RevenueCat (passo 5):** entitlement `pro`; produtos `pro:mensal` e `pro:anual`; oferta padrão com os pacotes Mensal e Anual; webhook `https://lwznqpxzmqptrpbifvka.supabase.co/functions/v1/revenuecat-webhook` com o cabeçalho Authorization que o Claude gerar.
- [x] Página de exclusão de conta: `public/excluir-conta` (branch `feat/play-store-prep`, 71cea24) → https://app.precificaiapp.com/excluir-conta **depois de publicar o site**. Rotina diária de apagamento (`purge-deleted-accounts-daily`) confirmada ativa.
- [x] Ficha da loja: textos, Data safety, classificação e público-alvo prontos em `docs/play-store/ficha-da-loja.md`; ícone 512, destaque 1024×500 e 6 prints do celular (1080×2160) em `docs/play-store/prints/` (conta de demonstração "Doces da Ana").
- [x] Conta de demonstração / revisão da Google: demo@precificaiapp.com, Pro vitalício. Senha no `.env.local` (DEMO_ACCOUNT_PASSWORD) — colar em Play Console → Conteúdo do app → Acesso ao app.
- [x] Build de produção (.aab) pronto (11/12, master 656628a, versão 1.0.0 / versionCode 1): página https://expo.dev/accounts/precificai/projects/PrecificaApp/builds/137d7f4e-bcdf-40ec-8d9d-40ea08e523d4 (botão Download). Usar no passo 7.
- [x] Build de produção NOVA (16/12, master ada77f5: cardápio + Início enxuto + RevenueCat, sem a chave goog_ ainda): https://expo.dev/accounts/precificai/projects/PrecificaApp/builds/5e72ff02-a9db-4cda-9a08-3e2782b18589 — usar ESTA no 1º envio (substitui a de 11/12).
- [ ] Envio automático (`eas submit`) depois do primeiro envio manual.
- [ ] Testar compra com testador de licença no emulador/celular.
- [ ] Depois do Android: Sign in with Apple + conta Apple Developer (US$ 99/ano) para o iOS.

## Já feito (10/12)

- App nativo Android gerado pela Expo (APK de teste) e testado no emulador: login e-mail, login Google (volta ao app logado), jornada, importar cardápio pela galeria com IA.
- Correções nativas: abas acima da barra de gestos, hora visível na entrada, "Lembrar de mim" escondido, avisos acima das abas.
- Supabase: `precificai://**` na lista de retornos do login.
- Expo: projeto `@precificai/PrecificaApp`, variáveis públicas em preview e production, keystore Android na nuvem.
