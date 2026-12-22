# Cardápio com IA — ideia em STANDBY (2026-12-17)

> Status: **standby até o lançamento do Precificaí (Play Store) estabilizar.** Brainstorm parcial, não é spec de implementação.

## Ideia
A pessoa fotografa o cardápio antigo (ou começa do zero) e os produtos; a IA ajuda a montar um cardápio **digital (link público editável)** e **impresso (PDF)**, escolhendo entre vários modelos editáveis.

## Decisões tomadas
- **Uma marca só (Precificaí).** Nada de segunda marca agora: dobraria redes, pixel, loja, verba. Separar só se o cardápio crescer com público próprio.
- **Mesmo app, mesma conta e base.** Ponte natural: cardápio tem preços → "esse preço dá lucro?" → Precificaí já com os produtos cadastrados.
- **Começar como extra dentro do Precificaí, sem cobrar a mais.** Botão "Gerar meu cardápio" a partir dos produtos já cadastrados. Onboarding próprio / porta de entrada (`/cardapio`, campanha própria) só se os dados mostrarem demanda.
- **Divisão grátis × pago:**
  - Todos (inclusive teste grátis): leitura da foto, modelos, link e PDF, com "feito com Precificaí" (marketing via clientes da pessoa).
  - Só pagantes: fotos melhoradas com Nano Banana, com limite mensal (ex.: 30/mês), igual à cota do `ler-cardapio`. Talvez 2–3 fotos grátis de amostra.
- **IA melhora a foto real** (fundo, luz, enquadramento); não inventa o prato (propaganda enganosa / regra do iFood).
- **Modelos de cardápio = templates nossos (código), não gerados por IA.**

## Custo estimado de IA (dez/2026, ~R$ 5,50/US$ — conferir ai.google.dev/gemini-api/docs/pricing)
- Ler cardápio / textos (Flash-Lite): ~R$ 0,01 cada.
- Foto Nano Banana barato (2.1/3, 1K): ~R$ 0,19–0,28; Pro: ~R$ 0,74 (desnecessário).
- Cardápio de 20 itens: sem fotos ~R$ 0,05; com fotos R$ 4–6; com regenerações R$ 8–11. Gasto único; edições depois ~R$ 0.

## Já existe no app
- `supabase/functions/ler-cardapio` (Gemini lê foto/PDF → itens, tamanho, preço, categoria; cota 5/conta/dia).
- `src/utils/cardapio.js` e o botão "Tenho cardápio" em `EntradaScreen` (fila de itens para precificar).

## Ao retomar
1. Opcional: teste de demanda (landing + lista de espera + anúncio ~R$ 100–150) e comparar custo por interessado com R$ 1,67/cadastro da rodada 1.
2. Definir escopo da v1: digital, impresso ou os dois.
3. Seguir o brainstorm (arquitetura, link público, editor, cota de fotos).
