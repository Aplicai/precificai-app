# Achados do tour v6 no celular (APK do commit d93c023+desktop, ANTES de cd34350/5e9e8f2)
Prints: /Users/erick/dev/precificai-builds/tour-v6/mobile/NNN-*.png ; notas em manifest.src.json ("observacao").
Já corrigidos depois desse APK (conferir só se ainda aparece no código): crash Relatórios (5e9e8f2); duas Precís (palco, cd34350); toast verde (cd34350); "toque/clique" só desktop.

## Bugs / funcionais
- 126 Nova receita base (pela trilha): ← com formulário preenchido sai sem "Descartar?" e perde dados.
- 282 Combos: após excluir, contador ainda "2 combos"; sair da tela com o toast de desfazer aberto trouxe o combo de volta.
- 132 Erro da câmera "O app não tem acesso à câmera…" continua aparecendo na tela seguinte ("Prefiro escrever").
- 226 Prévia do produto diz "Sem categoria" para Bolo de pote, que a lista mostra em BOLOS.
- 180 Categoria nova não aparece enquanto outro filtro de categoria está ativo.
- 079 Entrada: cartão de preço do topo não atualiza ao escolher as opções de perda.
- 088 "Lucro do negócio" R$ 5,52 no detalhamento x "+R$ 7,86" em "Quanto cada resposta somou".
- 209 Explicação do preço mostra custos fixos R$ 0,71, detalhes do produto dizem R$ 0,24.
- 090 "Mudar o lucro" → "Ver meu preço" levou ~15 s com o aviso de conexão lenta.
- 093 Parada 0 da trilha mostra o preço que a pessoa cobra hoje (R$ 30,00), não o preço certo (R$ 36,79).
- 263 "Isso aí, mais uma etapa pronta!" aparece só de sair do Financeiro sem mudar nada.
- 326 Cabeçalho "etapa 1 de 6" enquanto o cartão mostra etapa 0.
- 344 Conta sem produtos: "Calcular meu primeiro preço" abre "Qual o próximo produto?".
- 146, 218 Produto com prejuízo: Home e Produtos dizem só "lucro baixo"/"preço baixo demais".
- 215 Simulador: Precí diz "1 produto passa a dar prejuízo" mas ele já estava no prejuízo.

## Precí
- Falta: 028 folha do cardápio na Entrada; 133–135 fluxo "Próximo produto"; 145/098 Home sem balão de dica (só a Precí pequena na trilha); 155 busca sem resultado em Atualizar preços; 192 janela Reajustar; 209/212 Sugerir preço ainda técnico (fórmula CMV, parágrafo longo); 301 Conta e segurança; 307 Termos; 323/324 sem conexão; 339 Relatórios vazio sem botão de ação.
- Reação: 238 descartar produto neutra (pedido: triste); 305 excluir conta neutra (pedido: super triste); 086 sem reação após a comparação de preço; 207 produto no prejuízo com fala genérica; 131 câmera negada no Importar cardápio sem reação (Importar nota faz certo); 330 dica sobre Ranking numa conta sem produtos.

## Visual / texto
- Toast de erro cortado e cobrindo o Salvar (104, 118, 269, 282).
- Campos de nome mostram o FIM do texto longo ("alda de caramelo…") 198, 200, 264.
- Nomes cortados na tabela de Relatórios 165.
- Title Case: "Nova Categoria" 179, "Rendimento Total" 119, "Remover Combo"/"Remover" (resto do app: Excluir) 276.
- Cara de IA: "APROVEITÁVEL" em caixa alta com "—" 110; passos começando com "OU" em caixa alta 292.
- Texto: "Preço do Torta de limão" 138; "embalagem para pudim com tampa para fazer" 055; delta "(±R$…)" do "Preço agora" compara com o produto anterior 036/040; excluir “2 itens selecionados” com aspas 193; descartar ingrediente novo diz "Excluir ingrediente" 196; "Ou arredondado R$ 1,90" para preço R$ 1,50 211.
- Inconsistências: cor de categoria muda por tela 296 (corCategoria já criado em cd34350: conferir telas restantes); dois editores de receita base (folha x tela cheia) 200/205; botões Duplicar/Excluir de Produto diferentes de Ingrediente 229; Alert nativo do Android em Criar senha 303; ações repetidas em Ingredientes vazio 327; "Importar vendas / Atualizar análise" sem produtos 338.
- 010 erro antigo do login continua depois de voltar de "Esqueci a senha".
