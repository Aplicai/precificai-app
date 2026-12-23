# Pendências do Tour v6 — tudo entra ANTES do lançamento (pedido do Erick, 23/12)

Fontes: `.specs/plans/tour-v6-mobile-achados.md`, `.specs/plans/tour-v6-final-mobile-achados.md`,
manifests `/Users/erick/dev/precificai-builds/tour-v6/{conf-mobile,conf-desktop}/manifest.src.json` (campo `observacao`).
Muitos itens já foram corrigidos em 1a3ae03 / e206ce0 / 7004219: **confira no código antes de mexer**; se já está certo, só anote "já ok".

Regras gerais: theme.js + DM Sans + ícones do app; Precí no máximo 1 por tela (palco/usePreciVisivel); "toque"→"clique" no desktop via verboToque;
nada de `tom="alerta"` fora do PreciToFraco; parse numérico com parseDecimalBR; exemplos de texto pelo segmento da conta (já existe helper de exemplos por segmento — reutilize);
"Excluir" (não "Remover"); sentence case (não Title Case); sem caixa alta decorativa nem travessão "—" em frases.

## Frente A — Entrada, produtos, receitas, desempenho
1. **Unificar os dois editores de receita base** (folha/modal x tela cheia, prints 200/205): um só editor, usado por todos os caminhos (trilha, lista de Receitas, seletor do produto). Manter "Descartar?" ao sair com dados (126).
2. **Desempenho:** "Ver meu preço" na 1ª vez e ao "Mudar o lucro" sem mudar nada leva 15–17 s (aviso "conexão lenta"). Medir o que roda (gravações sequenciais? reescrever a receita inteira quando nada mudou?) e corrigir: pular gravação sem mudança, paralelizar, inserir em lote. Também: Importar cardápio skeleton 5–10 s, Delivery visão geral ~5 s, Relatórios ~10 s, Embalagens ~3 s — achar consultas sequenciais/repetidas e paralelizar/cachear.
3. Entrada: "Seu salário" +R$ 8,88 em "Quanto cada resposta somou" x R$ 13,86 na composição — mesma base ou rótulo que explique em 1 frase.
4. Entrada: faixa diz "taxa da maquininha" quando a mudança veio do Pix → texto neutro ("taxas de pagamento") ou o nome certo.
5. Importar cardápio: cabeçalho/título da aba "Novo produto" → "Importar cardápio". Clicar num exemplo da IA não deve disparar a IA direto: preenche o campo para a pessoa revisar. Faixa "Seu preço vai se montar aqui" na largura do resto.
6. Produto (página/modal desktop): "Custo dos itens por unidade" quebrando em 2 linhas; menu lateral marca "Painel geral" na página do produto (deve marcar Produtos); quantidades sem unidade na edição ("50", "395" → "50 g") e coluna "Quantidade"; cartão "Resumo do custo" fica por cima do escurecimento quando abre a ajuda; lápis sem rótulo (acessibilidade/tooltip); preços no seletor de ingredientes sem unidade ("R$ 4,99" → "R$ 4,99/kg"); nome longo cortado com tooltip (title) no web.
7. Botões Duplicar/Excluir do Produto iguais aos do Ingrediente (229). Ingrediente: "Nome do ingrediente" vermelho precisa da própria mensagem embaixo do campo.
8. Receita base: "Quanto a receita rende" começa vazio (não "0"). Exemplos de placeholder pelo segmento ("Massa de pizza", "Marmita 500ml", dica de combo "marmita com bebida" em conta de confeitaria).
9. Embalagens: preço com "cada"/"/un".  Combos: lista não pode reordenar/pular 0,7 s depois de salvar; toast não cobre o +.
10. Delivery: Brigadeiro (em prejuízo no balcão) sem a dica "ganha o mesmo com R$ …" que os outros têm → mostrar a dica certa (mínimo). Conferir "Custo no delivery" (nota truncada no manifest conf-desktop 043; leia a observação inteira).
11. Atualizar preços (aba Produtos): mostrar lucro/prejuízo por item como em Produtos; ordem das categorias igual à tela Produtos.
12. Itens antigos do 1º tour (conferir se ainda existem): toast de erro cortado cobrindo Salvar (104,118,269,282); campos de nome mostrando o FIM do texto longo (198,200,264 — no web/Android o TextInput deve mostrar o início quando não focado); "Nova Categoria"/"Rendimento Total" Title Case; "APROVEITÁVEL" em caixa alta com "—" (110); passos com "OU" em caixa alta (292); "Preço do Torta de limão" (138); "embalagem para pudim com tampa para fazer" (055); delta "(±R$…)" do "Preço agora" comparando com o produto anterior (036/040); “2 itens selecionados” com aspas (193); descartar ingrediente novo diz "Excluir ingrediente" (196); "Ou arredondado R$ 1,90" para preço R$ 1,50 (211); categoria nova não aparece com outro filtro ativo (180); "Sem categoria" na prévia de produto que tem categoria (226); erro da câmera continua na tela seguinte (132).

## Frente B — Início, trilha, Financeiro, Relatórios, Ranking, Lista de compras, Fichas
1. Início desktop: ícones dos atalhos maiores (≥ 24 px, círculo com cor); ao abrir a trilha a rolagem passa 40 px e corta o balão da Precí sob a barra do topo; etapa concluída diz "Feito" e as outras "x de y paradas" → padronizar ("3 de 3 paradas ✓"); cartão da parada atual repetido abaixo do mapa → mostrar uma vez.
2. Trilha: parada 0 mostra o preço que a pessoa cobra hoje e não o preço certo (093); "Isso aí, mais uma etapa pronta!" só de sair do Financeiro sem mudar nada (263); cabeçalho "etapa 1 de 6" x cartão etapa 0 (326); conta sem produtos: "Calcular meu primeiro preço" abre "Qual o próximo produto?" (344). Conferir cada um.
3. Financeiro: lápis de editar pequeno/bege → visível; campo "70%" parecendo texto sublinhado → cara de campo; formatos "5%" x "3,0%" → mesmo formato; ícone de raio sem sentido antes de "Seu preço fica cerca de 3,1 vezes" → tirar ou ícone que faça sentido; janela "Quanto é bom?" com escurecimento quase invisível e "Seu resumo" claro por cima → igual às outras janelas.
4. Relatórios: trocar o chip de categoria não pode voltar a tela inteira para o carregamento (manter conteúdo e mostrar carregando discreto); rótulo "Imposto e taxas da venda" igual ao Financeiro ("Taxas da maquininha e Pix" / imposto separado, use o mesmo termo); nomes cortados na tabela (165); carregamento ~10 s (ver Frente A item 2 — coordene: Frente B cuida das consultas de Relatórios).
5. Ranking: selos Estrela/Aposta/Repensar maiores; "treine a equipe para sugerir" → texto que sirva para quem trabalha sozinha; dois ícones no cabeçalho da janela "Entenda" (estrela + X) → só o X; conta vazia: "Cadastrar produto" como botão, não link no balão.
6. Lista de compras: botão "−" com cara de desabilitado mesmo com quantidade 2 → contraste certo (desabilitado só em 0/1); dizer a unidade ("2 receitas"/"2 vezes a receita"); sem produtos, esconder o "Gerar lista" fixo.
7. Fichas técnicas: "0 de 0" durante o carregamento; "Exportar PDF" desabilitado deve dizer "Marque ao menos uma".
8. Web: ao recarregar a página o app abre no Financeiro (URL sempre "/") → voltar para a tela em que a pessoa estava (persistir o estado da navegação no web em sessionStorage, padrão oficial do React Navigation `initialState`/`onStateChange`; só depois do login; ignorar estado inválido).
9. Títulos da aba do navegador: conferir TODAS as rotas em WebHeader.ROUTE_TITLES/document.title (ex.: Importar cardápio).
10. Login: erro antigo continua depois de voltar de "Esqueci a senha" (010). Cadastro: botão "Ler os termos completos" abaixo da dobra → visível sem rolar. Criar senha usa Alert nativo do Android (303) → padrão do app.
11. Ingredientes vazio: ações repetidas (327). Relatórios/Ranking sem produtos: "Importar vendas / Atualizar análise" (338) → só a ação que faz sentido.

## Frente C — Precí (eu faço)
- Nova reação `chorando` (super triste) para Excluir conta (305) e reações pedidas: 238 descartar produto = triste; 086 reação após a comparação; 207 prejuízo com fala específica; 131 câmera negada no Importar cardápio; 330 dica de Ranking em conta sem produtos. Faltas de Precí: 028, 133–135, 145/098, 155, 192, 209/212, 301, 307, 323/324, 339 (conferir).
