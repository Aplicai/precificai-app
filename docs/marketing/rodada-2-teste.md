# Rodada 2 — teste de R$ 300 (proposta, 11/11/2026)

## Por que um teste e não a Rodada 2 cheia

A Rodada 1 (14 a 24/10) gastou R$ 500,75 e trouxe 178 cadastros (R$ 2,81 cada) e 1 assinante. O anúncio funcionou; o que travou foi o que acontece depois do cadastro: só 22% chegaram ao primeiro preço e cerca de 5% ativaram.

Em 31/10 foram publicadas 7 correções no primeiro acesso (Preço Rápido sem exemplo pré-selecionado, perfil "O que você vende?", sessão de 30 dias no celular, aviso de cookies na Home etc.). Desde 23/10 quase não entram cadastros, então ainda não dá para saber se elas funcionaram. O teste serve para isso: trazer gente nova e medir se o pós-cadastro melhorou antes de gastar mais.

## Configuração

- **Verba:** R$ 300 no total, 7 dias (≈ R$ 43/dia), orçamento da campanha (CBO).
- **Objetivo:** Vendas, otimizando para Concluir inscrição (igual à R1; PrimeiroPreco ainda tem volume baixo demais para o Meta aprender).
- **Conjuntos e criativos** (só os vencedores da R1, sem trocar nada):
  - Confeitaria: anuncio-11 (R$ 2,58/cad., 42% dos cadastros da R1) e anuncio-18 (R$ 2,60; trouxe a 1ª assinante).
  - Lanches e delivery: anuncio-07 (R$ 2,32) e anuncio-17 (R$ 2,83).
  - Mínimo de R$ 120 por conjunto para Lanches não ficar sem verba de novo.
- **Públicos:** os mesmos da R1, **excluindo quem já se cadastrou** (público "Site - cadastrados 60d", criado a partir dos eventos Concluir inscrição).
- **Posicionamentos (manuais):** Instagram Reels, Stories, Feed e Explorar; Facebook Reels, Stories e Feed. Desligados Audience Network, Messenger, Marketplace, coluna da direita, busca, in-stream e Threads. Motivo: todos os criativos são verticais 9:16, e Audience Network/Messenger trazem cadastro acidental.
- **Links:** utm_source=meta, utm_campaign=r2-teste, utm_content=anuncio-NN.

## O que medir (contas criadas durante o teste, no Supabase)

| Indicador | R1 | Meta do teste |
|---|---|---|
| Custo por cadastro | R$ 2,81 | até R$ 3,50 |
| Cadastro → primeiro preço com produto próprio | 22% | 35% ou mais |
| Cadastro → ativação (3+ produtos próprios) | ≈ 5% | 10% ou mais |
| Assinantes em até 14 dias | 1 em 178 | pelo menos 1 |

## Decisão ao fim (dia 7, com nova leitura no dia 14 para assinantes)

- **Ativação de 10% ou mais:** o produto melhorou; seguir para a Rodada 2 cheia (R$ 980 em 14 dias, plano em `acompanhamento-r1.md`).
- **Entre 5% e 10%:** manter mídia baixa (R$ 20–30/dia) e continuar corrigindo o primeiro acesso.
- **Abaixo de 5%:** parar a mídia; o problema continua no produto.

Conta de referência: com o Pro a R$ 29,90/mês, um assinante precisa durar cerca de 5 meses para pagar R$ 150 de mídia. Escalar só faz sentido com o custo por assinante abaixo disso, ou seja, cerca de 1 assinante a cada 50 cadastros. A R1 fez 1 em 178.

## Antes de ligar

1. Criar o público de exclusão "Site - cadastrados 60d".
2. Conferir saldo/forma de pagamento da conta de anúncios.
3. Duplicar a campanha da R1, trocar verba, datas e UTM, deixar só os 4 anúncios, revisar posicionamentos.
4. Deixar **pausada** e mostrar ao Erick antes de publicar.

## Montagem (11/11/2026) — rascunho no Gerenciador, NÃO publicado

- Campanha "Precificaí | Aquisição R2 teste | Cadastro" (id 120255675277550709), duplicada da R1 sem as recomendações Advantage+, status **desativado**, em rascunho.
- Orçamento total R$ 300,00 (CBO). Conjuntos: 13/11 00:00 → 20/11 00:00.
  - BR | Lanches e delivery: mínimo R$ 120; anúncios 07 e 17.
  - BR | Confeitaria: sem limite; anúncios 11 e 18.
- Público dos dois conjuntos: salvo "Donos food service BR - sem cadastrados - copiar" = mesma segmentação da R1 + exclusão do público personalizado "Site - cadastrados 60d" (CompleteRegistration, 60 dias, criado hoje).
- Posicionamentos manuais herdados da R1 (Advantage+ desligado; Threads não incluído).
- URLs: https://app.precificaiapp.com/register?utm_source=meta&utm_medium=paid&utm_campaign=r2-teste&utm_content=anuncio-NN (conferidas no 07, 17, 18 e 11).
- **Bloqueio:** a conta de anúncios mostra "Erro no pagamento". Resolver em Cobrança e pagamentos antes de publicar.
- Para ligar: abrir o rascunho, conferir, clicar em Publicar e ativar o botão da campanha. Se publicar depois de 13/11, ajustar as datas dos 2 conjuntos.

## Retomada (10/12/2026)
- Restrição da Meta levantada (Qualidade da Conta limpa). Publicação será feita à mão pelo Erick, sem automação.
- Novas datas sugeridas para os 2 conjuntos: 11/12 00:00 → 18/12 00:00. Leitura de cadastros/ativação em 18/12; assinantes em 25/12.
- Atenção: dezembro tem CPM mais alto e confeitarias ocupadas com encomendas de fim de ano; comparar com a R1 com essa ressalva.
