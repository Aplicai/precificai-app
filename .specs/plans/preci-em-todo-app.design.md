# Precí em todo o app + comentários do Tour v5 (23/12/2026)

Aprovado pelo Erick: "Faça as alterações primeiro e verifique as novas reações
da Precí e onde colocarmos. Já quero subir a nova versão pra Play Store
completamente nova e atualizada." Comentários: `tour-v5-comentarios.md` (cada
um com o print em /Users/erick/dev/precificai-builds/tour-v5/).

## Regras do Erick (valem para tudo)
1. **A Precí é a carinha e a porta-voz do app.** Toda dica, aviso, explicação,
   ajuda e confirmação fala pela Precí. Texto de ajuda solto (caixa cinza, "i",
   folha de ajuda) vira a Precí falando.
2. **No máximo UMA Precí por tela.** Nunca "too much": se a tela já tem faixa,
   a ajuda vira texto do balão dela, não outra Precí.
3. **Reação certa para o momento**, das 80 aprovadas
   (`docs/marketing/mascote/PRECI-REACOES.md`, seção "Como escolher").
   Use `reacaoDe(momento)` de `src/components/preci/reacoes.js`; se faltar um
   momento, acrescente em REACAO_DO_MOMENTO. Prejuízo de verdade é só `fraco`.
4. **Muitas dicas, sem repetir**: onde não há nada urgente a dizer, a Precí dá
   uma dica da vez (`useDicaDaVez(tela)` + catálogo `src/data/dicas/<área>.js`,
   mínimo 20 por tela). Modelo que o Erick elogiou: faixa de Receitas, de
   Embalagens e de Lista de compras.
5. **Voz**: comadre do ramo, "você", sem jargão (CMV, markup, margem), sem
   travessão, até 96 caracteres. **Nunca duas frases curtas separadas por
   ponto** ("cara de ChatGPT"): uma frase, ou ligar com vírgula/"e"/"que".
   O teste `__tests__/preciReacoes.test.mjs` confere o catálogo.
6. Mudança do Erick sobre a regra antiga: agora a Precí APARECE também em
   busca sem resultado (decepcionada: `ops`), no Plano/Assinar (explicando as
   vantagens) e em erro de câmera. Continua fora só de erro técnico de servidor.
7. **Telas limpas**: menos texto, menos caixas, hierarquia clara. Explicação
   longa vira 1 fala curta da Precí + "Ver detalhes" se precisar.
8. **Excluir/descartar/sair padronizado**: sempre `ConfirmDeleteModal`
   (já com a Precí triste, prop `reacao`; `reacao="descartar"`, `"sair"`,
   `"excluirConta"`), nunca Alert.alert com 2 botões nem modal próprio.
9. Identidade: `src/utils/theme.js`, DM Sans, ícones do app (Icon). Nada genérico.

## Peças prontas (commit 4f4083e)
- `PreciReacao` ({reacao, tamanho, fundoEscuro, espelhar}): desenho estático.
- `PreciDica` ({texto, reacao, titulo, layout:'lado'|'cima', botao, tom}):
  Precí + balão, para formulário, folha de ajuda, aviso de validação, modal.
- `PreciFaixa` (listas): agora aceita `reacao` e usa a dica da vez do catálogo.
- `useDicaDaVez(tela)` → {texto, reacao} ou null.
- `ConfirmDeleteModal` com a Precí (prop `reacao`, default 'excluir').
- As 7 poses animadas (`PreciSvg`) seguem na companheira, comemorações e
  "Opa, prejuízo!".

## Como trabalhar (vários agentes na MESMA worktree)
- Só mexa nos arquivos da sua área. Arquivo compartilhado (AppNavigator,
  preciFalas, reacoes.js, theme): só com Edit pontual, nunca reescrever inteiro.
- NÃO faça commit, NÃO rode emulador/simulador nem deploy. O líder verifica no
  emulador e commita.
- Testes: `npm test` (node --test). Escreva testes para regras puras novas.
  Testes antigos que checam texto/estrutura que você mudou de propósito: ajuste.
- Responda no fim: arquivos mexidos, o que fez por comentário (número do
  print), o que não fez e por quê, e resultado do npm test.
