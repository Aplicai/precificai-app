# Ficha da loja e questionários — Google Play

> Preparado em 11/12/2026. Textos prontos para colar no Play Console. Revise o que estiver marcado com ⚠️.

## 1. Detalhes do app (Presença na loja → Ficha principal)

**Nome do app** (até 30): `Precificaí: preço certo`

**Descrição curta** (até 80): `Saiba o preço certo de cada produto, com todos os custos do seu negócio na conta.`

**Descrição completa** (até 4.000):

```
Você está cobrando certo? O Precificaí calcula o preço de venda de cada produto do seu negócio de alimentação, com ingredientes, embalagens, receitas base, custos do mês, impostos e o lucro que você quer ter.

Feito para confeitaria, hamburgueria, marmitaria, padaria, açaí, pizzaria, cafeteria, salgados e quem vende comida.

COMO FUNCIONA
• Mande a foto do cardápio ou escolha o seu segmento e comece com exemplos prontos.
• Ajuste o preço que você paga nos ingredientes (dá para subir a foto da nota fiscal).
• Veja o preço certo de cada produto e quanto sobra em cada venda.

O QUE VOCÊ TEM
• Ficha técnica de cada produto e de receitas base (massas, recheios, caldas).
• Preço sugerido com custos do mês, custos por venda e impostos.
• Preço para iFood, Rappi e outros apps de delivery, já com a comissão.
• Combos e kits.
• Lista de compras automática.
• Atualização rápida de preços quando o fornecedor muda.
• Tabela de preços pronta para mandar no WhatsApp.
• Fichas técnicas em PDF.
• Ranking dos produtos que mais vendem e mais dão lucro.

7 DIAS GRÁTIS, SEM CARTÃO
Crie a conta e use tudo liberado por 7 dias. A mesma conta funciona no celular e no computador (app.precificaiapp.com).

Dúvidas: contato@precificaiapp.com
```

**Categoria:** Negócios · **Tags sugeridas:** Negócios, Produtividade, Finanças
**E-mail de contato:** contato@precificaiapp.com · **Site:** https://precificaiapp.com
**Política de privacidade:** https://app.precificaiapp.com/privacy

**Recursos gráficos**
- Ícone 512×512: `public/icon-512.png` (já existe).
- Imagem de destaque 1024×500: `docs/play-store/destaque-1024x500.png` (pronta).
- Prints do celular (mín. 2, recomendado 4–8, 9:16): ⚠️ falta — o Claude tira do emulador numa conta de demonstração com dados bonitos (Início, ficha técnica, Delivery, Lista de compras, Tabela de preços).

## 2. Exclusão de conta (Política do app → Exclusão de dados)

- **Link para pedir a exclusão:** https://app.precificaiapp.com/excluir-conta (no ar depois da próxima publicação do site)
- **Dentro do app:** Mais → Configurações → Senha, plano e excluir conta → Excluir minha conta.
- **O que é apagado / prazo:** todos os dados da conta; mantidos 30 dias para desistência e depois apagados (rotina diária `purge-deleted-accounts-daily` ativa no banco); backups em até 90 dias; registros fiscais de pagamento até 5 anos quando exigido por lei.
- ⚠️ Na página prometemos responder pedidos por e-mail em até 5 dias úteis — confirme se está ok.

## 3. Segurança dos dados (Data safety)

- **Coleta ou compartilha dados?** Sim.
- **Dados criptografados em trânsito?** Sim (HTTPS).
- **O usuário pode pedir exclusão?** Sim (link acima).

| Tipo de dado (Play) | Coletado | Compartilhado | Obrigatório? | Finalidade |
|---|---|---|---|---|
| Informações pessoais → Nome | Sim | Não | Opcional | Funcionalidade do app, gerenciamento da conta |
| Informações pessoais → Endereço de e-mail | Sim | Não | Obrigatório | Gerenciamento da conta, comunicações (e-mails do app) |
| Informações pessoais → Número de telefone | Sim | Não | Opcional | Funcionalidade do app |
| Fotos e vídeos → Fotos | Sim, **processamento temporário** (foto do cardápio/nota lida pela IA e descartada) | Não | Opcional | Funcionalidade do app |
| Atividade no app → Outro conteúdo gerado pelo usuário (ingredientes, produtos, preços) | Sim | Não | Obrigatório | Funcionalidade do app |
| Informações financeiras → Histórico de compras | Sim (assinatura) | Não | Opcional | Funcionalidade do app, gerenciamento da conta |
| Informações e desempenho do app → Registros de falhas / Diagnóstico | Sim (Sentry, com id da conta) | Não | Obrigatório | Análise, funcionalidade |

Observações:
- "Compartilhado" = Não: Supabase (banco), Sentry (erros), Google Gemini (leitura de foto) e Resend (e-mail) atuam como **prestadores de serviço** em nosso nome, o que a Google não conta como compartilhamento.
- No app instalado **não** há Pixel da Meta nem anúncios (o Pixel só existe no site, com aceite de cookies).

## 4. Classificação de conteúdo (questionário IARC)

- Categoria: **Utilitário, produtividade, comunicação ou outro**.
- Violência, sexo, linguagem imprópria, drogas, jogos de azar: **Não** para todos.
- Usuários interagem entre si / compartilham conteúdo? **Não**.
- Compartilha localização? **Não**. Compras digitais? **Sim** (assinatura).
- Resultado esperado: **Livre**.

## 5. Público-alvo e conteúdo

- Faixa etária: **18 anos ou mais** (termos exigem 18+).
- Atrai crianças? **Não**. Anúncios no app? **Não**.
- Acesso ao app para revisão: **conta de teste** — criar uma conta só para a Google (e-mail + senha, sem 2 etapas) e informar no Play Console. ⚠️ Não usar a conta pessoal.

## 6. Permissões que o app pede

- **Câmera e fotos** (expo-image-picker): para fotografar o cardápio ou a nota fiscal. Textos de permissão já configurados.
- Sem localização, contatos, SMS ou microfone.

## 7. Arquivo para o primeiro envio

- `.aab` de produção gerado pela Expo (perfil `production`, versionCode 1). Link do build no Memory Bank/no chat.
- Envio manual em Testes → **Teste interno** → Criar versão → enviar o `.aab`.
