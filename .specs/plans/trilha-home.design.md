# Trilha da Home, com a Precí como guia (design, 22/12/2026)

> Aprovado pelo Erick em 22/12. Referência visual: `trilha-home-mock.png` e `trilha-home-mock.html` nesta pasta. Entra na versão 4 (vc4).

## Por quê
O Erick caiu na Home e não soube o que fazer. Regra dele: o app sempre mostra uma pendência e, sem pendência, dá algo para fazer. A pessoa precisa de uma trilha para acompanhar o progresso.

A trilha **é o roteiro de montar o app**. Depois do onboarding (Entrada, 1º preço), a pessoa cai na trilha e monta o negócio item por item. Cada parada é uma coisa real feita no app.

## Etapas e paradas (ordem aprovada)
| Etapa | Paradas (cada uma abre a tela certa) | Como o app sabe que está feita |
|---|---|---|
| 0 Primeiro preço | 1º preço | missão `entrada` concluída ou derivada |
| 1 Seu Financeiro | Faturamento do mês · Contas fixas · Seu salário · Taxas · Lucro que você quer | dados do Financeiro (faturamento > 0, ≥1 conta fixa, salário > 0, taxas configuradas ou "não uso", lucro definido) |
| 2 Seus ingredientes | Conferir preços (do 1º produto) · Ingredientes sem preço · Subir uma nota fiscal* | sem ingrediente com valor estimado; nenhum sem preço; nota importada |
| 3 Suas receitas base | Criar a 1ª receita base* | ≥1 preparo |
| 4 Seu cardápio | Importar o cardápio pela foto* · 3 produtos com preço · Embalagens* · Delivery* | importação feita; ≥3 produtos com preço; ≥1 embalagem; delivery configurado |
| 5 Vender | Tabela no WhatsApp · Combos e kits* · Lista de compras | missões atuais `negocio_whatsapp` e `lista_compras`; ≥1 combo |
| 6 Acompanhar (ciclo) | Vendas do mês · Ver o ranking · **Fechamento do mês** | vendas lançadas no mês; ranking aberto; fechamento do mês atual concluído |

`*` = a parada pode ser pulada ("Não uso isso"). Quem pula vê a parada como feita, com outro ícone.

## Regras
- **A conclusão vem dos dados.** Não existe botão "marcar como feito". O que a pessoa fez fora da trilha também conta.
- **Uma parada da vez.** É a primeira não feita na ordem. Etapas futuras ficam bloqueadas visualmente, mas qualquer tela do app continua acessível pelas abas.
- **Pendência fura a fila.** Do dia 1º do mês até o fechamento ser concluído, a parada da vez é o **Fechamento do mês**, com o cartão grande da Precí: "Fechamento de <mês>". O fechamento tem uma lista curta:
  1. vendas do mês passado;
  2. contas do mês;
  3. seu salário;
  4. preços dos ingredientes que mais pesam.
  Depois que a pessoa conclui a etapa 6, a trilha vira um ciclo mensal.
- **Progresso e pulos** ficam na tabela `jornada_missoes`, sem migration: `missao` é texto livre. Linhas novas: `trilha` (dados: `{ pulos: [...] }`) e `fechamento` (dados: `{ ultimo: 'AAAA-MM' }`).
- **Leitura com erro** não mostra a trilha vazia nem regride o progresso. Mostra o último estado guardado por conta, como no cache da Home.

## Visual (aprovado)
- **Estrada** desenhada com react-native-svg:
  - serpenteia de cima para baixo, numa faixa à esquerda;
  - o trecho percorrido fica pintado de verde `#39948d`;
  - o resto tem faixa tracejada.
- **Fundo** verde-claro com as pintas da Precí, sutis.
- **Marco de etapa:** quadradinho levemente inclinado com o número, e o nome da etapa ao lado em DM Sans ExtraBold.
- **Paradas:** discos com "lábio" embaixo:
  - feita: verde `#1d716a` com ✓;
  - atual: amarelo `#e3b842` com halo e o ícone da parada;
  - futura: cinza com o ícone.
  - O texto vai à direita: título e resumo do que foi feito, por exemplo "Faturamento do mês · R$ 12.000".
- **Sem caixas e sem caixa-alta.** Ícones sempre Streamline (`Icon`). Cores sempre do `theme.js`. Tema claro e escuro.
- **A Precí** (PreciSvg aprovada) fica de pé ao lado da parada da vez. O cartão embaixo do mapa é a fala dela, com um botão de ação específico (por exemplo, "Definir meu salário").
- **Mostra o trecho atual:** a etapa anterior, a atual e a próxima. "Ver a trilha inteira" expande.

## A Precí no planejamento
A Precí passa a ser a personagem do app. A fase A (guia até o 1º preço) já está no vc4. A trilha é a **fase A2**:
- **fala** de cada parada, em `preciFalas.js`, `trilha.<parada>`, com 2 ou 3 variações na voz aprovada: "você", frases curtas, sem jargão, sem travessão;
- **acena** quando a pessoa volta à Home;
- **pula** quando uma parada é concluída, e a estrada pinta até a próxima;
- **comemora** ao fechar uma etapa;
- no **fechamento do mês**, ela abre o cartão do dia 1º.

Próximas fases (fora do vc4):
- **B, comadre que reage:** "Opa, prejuízo!" no prejuízo (no máximo 1 vez por sessão, vermelho só nesse balão) e lembrete de atualizar preços.
- **B2:** e-mail do fechamento no dia 1º, pela régua `email-ciclo-vida`.
- **C:** "Pergunte à Precí", com IA.

## Fora do escopo agora
Pontos e XP, ranking entre negócios, temporadas temáticas e notificação push (o FCM não está configurado).

## Testes
- Regras puras em `src/utils/trilha.js`: etapas e paradas, a parada da vez, pulos, o fechamento por mês e o resumo de cada parada.
- Testes `node --test` cobrindo cada etapa, a ordem, os pulos, a virada de mês e leitura com erro.
- Prints no Android em 360dp, claro e escuro.

## Decisões de implementação (22/12/2026)
Código: `src/utils/trilha.js` (regras puras), `src/services/trilha.js` (leitura, cache, gravações), `src/components/trilha/` (`Trilha`, `TrilhaMapa`, `TrilhaCartao`), testes em `__tests__/trilha.test.mjs`.

**Como cada parada sabe que está feita (só dados, nunca "marcar como feito"):**
- *1º preço:* produto com preço **e** receita (ingrediente, receita base ou embalagem), ou missão `entrada` concluída. Produto do cardápio sem receita não conta.
- *Faturamento:* média dos meses com valor > 0 em `faturamento_mensal`.
- *Contas fixas:* ≥ 1 linha de `despesas_fixas` com valor > 0 que não seja o salário da dona nem a "Gastos do mês (estimativa)" do Preço rápido (`categoriaFixa`).
- *Seu salário:* linha de `despesas_fixas` da categoria `salario` com valor > 0 (mesma regra do `temSalario` da Home).
- *Taxas:* qualquer linha em `despesas_variaveis`, **inclusive 0%** (é o "não uso": o Preço rápido grava uma linha de 0% quando a pessoa diz que não tem taxa).
- *Lucro:* `configuracao.lucro_desejado` > 0. Atenção: a coluna nasce com 0,15, então quem tem a linha de configuração já aparece com o lucro feito.
- *Conferir preços:* nenhum ingrediente **do 1º produto** com a marca `MARCA_VALOR_ESTIMADO`, ou a missão `conferir_precos` ("Já conferi").
- *Ingredientes sem preço:* nenhum ingrediente com `valor_pago` ou `preco_por_kg` zerado.
- *Nota fiscal:* **não havia sinal no banco** (a nota só atualiza ingredientes; `historico_precos` também é escrito por outras telas). Agora o `ImportarNotaScreen` grava `trilha.dados.marcas.nota` quando salva ≥ 1 item. Contas antigas não têm a evidência: a parada pode ser pulada.
- *Receita base:* ≥ 1 linha em `preparos`.
- *Cardápio pela foto:* a `EntradaScreen` grava `trilha.dados.marcas.cardapio` ao salvar o cardápio lido; contas antigas com a fila `cardapio` na jornada também contam.
- *3 produtos com preço:* ≥ 3 produtos com preço e receita (mesma regra de `missoesDerivadas`), ou a missão `tres_precos`.
- *Embalagens / Combos:* ≥ 1 linha em `embalagens` / `delivery_combos`.
- *Delivery:* ≥ 1 plataforma ativa em `delivery_config` **com a comissão preenchida** (a plataforma desconhecida nasce com a comissão em branco). Proxy honesto: abrir as Plataformas grava as conhecidas com a taxa de referência, e isso conta como configurado.
- *Tabela no WhatsApp:* missão `negocio_whatsapp` (nome do negócio + telefone com DDD no Perfil). O botão abre o Perfil.
- *Lista de compras:* missão `lista_compras`, concluída ao abrir a lista pela trilha (como fazia a Jornada).
- *Vendas do mês:* unidades anotadas no Ranking (`vendas` + `vendas_combos`) **do mês que fechou** (o Ranking sempre anota o último mês fechado; `faturamento_mensal` não tem ano e não serve de prova).
- *Ver o ranking:* `trilha.dados.ranking = 'AAAA-MM'`, gravado quando o Ranking é aberto pela trilha.
- *Fechamento:* `fechamento.dados.ultimo = 'AAAA-MM'` do mês atual.

**Fechamento do mês:**
- O mês fechado é o anterior ("Fechamento de novembro" no dia 1º de dezembro).
- Fura a fila do dia 1º até concluir **quando a etapa 1 (Financeiro) está feita e a trilha começou num mês anterior** (`trilha.dados.inicio`, gravado na 1ª leitura boa). Assim quem acabou de pôr os números não é mandado fechar o mês no mesmo dia. Chegar à parada pela ordem da trilha também abre o cartão.
- Os 4 itens são marcados quando a pessoa abre cada um pelo cartão (`fechamento.dados = { mes, itens }`, recomeça a cada mês). Não existe prova melhor: `faturamento_mensal` e `despesas_fixas` não têm data de alteração. Exceção: "preços dos ingredientes" também conta se algum ingrediente teve o preço mexido no mês (`materias_primas.updated_at`).
- Com os 4 feitos, o serviço grava `ultimo` sozinho (a conclusão vem dos dados, sem botão "concluir").
- Ciclo mensal: etapas 0 a 5 feitas (ou puladas) e o fechamento já feito uma vez. Aí a parada da vez fica só na etapa 6: fechamento (do dia 1º até concluir), vendas do mês que fechou e o ranking do mês. Tudo feito: cartão "em dia".

**Pulos:** `trilha.dados.pulos`, só para as paradas com `*`. O dado de verdade vence o pulo (a parada aparece feita, não pulada).

**Leitura com erro:** cada leitura que falha vira `null` (nunca lista vazia). `juntarRetrato` completa com o último retrato bom da conta (memória + AsyncStorage `trilha_ultima_v1`, por conta, limpo no logout e na troca de conta); sem o essencial (produtos e Financeiro) e sem retrato guardado, a Home mostra o lugar da trilha vazio, nunca a trilha do zero.

**Tela e navegação:**
- O Financeiro aceita `params.secao` (`vendas`, `custos`, `pagamento`, `lucro`) e abre a folha certa. Nenhuma rota nova (todas já estavam no `WebHeader.ROUTE_TITLES`; um teste confere).
- A trilha substitui a Jornada no topo da Home (modo começo e Home completa). Da Jornada fica só a linha "Falta a receita" (produtos do cardápio) e a comemoração do 2º/3º produto. Saíram da Home: o banner "Configuração do app", a linha "Configuração pendente/Base incompleta" e, das pendências do sino, "Complete o Financeiro", "Atualize o faturamento do mês" e "Revise seus custos do mês" (viraram paradas e o fechamento).
- Topo: "Bom dia, <negócio>" e "Sua trilha, etapa X de 6" (no ciclo: "Seu mês…"). O raio com pontos do mock ficou de fora (pontos e XP estão fora do escopo).
- Cores da trilha em `theme.js` (`trilhaCores.claro` e `.escuro`). O app hoje é só claro (`userInterfaceStyle: light`); a trilha aceita `escuro` e o tema escuro do mock está pronto para quando o app tiver tema escuro.
- A Precí fica ao lado da parada da vez (acena a cada volta à Home, pula quando a parada da vez muda, comemora ao fechar uma etapa; a estrada pinta o último trecho em ~0,7 s). No fechamento ela vai para o cartão do fechamento. "Reduzir movimento": parada.
- Ícones das paradas (Streamline): tag, trending-up, home, dollar-sign, percent, target, check-square, shopping-bag, file-text, pot, camera, list, package, moped, whatsapp, gift, shopping-cart, clipboard, award, calendar. Parada pulada: chevrons-right.

## Ajustes depois do teste no celular (22/12/2026, decisão do Erick)
O mapa tomava a tela inteira e ninguém percebia que precisava rolar.

- **Trilha compacta na Home.** O padrão agora é a **faixa baixa** (`TrilhaFaixa`, ~116dp): o marco da etapa atual com o nome, "Etapa 1 de 6 · 2 de 5 paradas", uma estradinha na horizontal com um disco por parada da etapa (feita, da vez, futura; trecho percorrido em verde) e a Precí de pé no fim da estradinha. Logo embaixo, o mesmo cartão da parada da vez (fala, porquê, botão, "Não uso isso"). Faixa + cartão + link ≈ 300 a 340dp: num celular de 360x800 o cartão do lucro aparece logo abaixo, sem rolar. "Ver a trilha inteira" abre o mapa completo (o `TrilhaMapa` com todas as etapas); "Fechar a trilha inteira" volta à faixa. Regra pura: `faixaDaTrilha(trilha)`.
- **Trilha completa sai da Home.** `completa` = etapas 0 a 5 feitas (ou puladas) e o 1º fechamento feito (é o mesmo `ciclo`). Aí a Home mostra só o cartão pequeno "Tudo em dia" (Precí, uma linha da fala `trilha.completa`, link "Ver a trilha"; se a parada do mês, vendas ou ranking, estiver aberta, o link dela vem antes). Do dia 1º até concluir, o **fechamento** continua furando a fila com o cartão de sempre. Regra pura: `modoNaHome(trilha)` → `'faixa' | 'fechamento' | 'em_dia'`. A etapa 6 ainda andando (antes do 1º fechamento) continua na faixa.
- **Fechamento na Home:** só o cartão do fechamento (sem o mapa), com "Ver a trilha inteira" embaixo.
- **Abas na ordem da trilha:** Início, Ingredientes, Receitas, Produtos, Mais (Embalagens depois das Receitas no computador; no celular segue no Mais). O menu do computador (Cadastro) já seguia: Painel geral, Ingredientes, Receitas base, Embalagens, Produtos, Combos. Um teste confere as duas ordens.
