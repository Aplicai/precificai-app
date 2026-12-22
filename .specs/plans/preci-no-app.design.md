# Precí dentro do app: guia até o primeiro preço (fase A) — design (2026-12-22)

> Status: **desenho aprovado pelo Erick** (brainstorm de 22/12). Ainda não implementado.
> Base: mascote em `.specs/plans/mascote-preci.design.md`. Visual: a Precí 2D aprovada (`docs/marketing/mascote/gen.py`); animações iguais às do vídeo (`video/anuncio-22-preci/preci_svg.py` + `cena.js`, helpers `PR.*`).

## Objetivo
A Precí vira o rosto do app (visão: guia + comadre que reage + assistente). Entra **em fases**, e esta spec cobre só a **fase A: guia até o primeiro preço**.
Motivo: a maior perda do funil da rodada 1 está entre cadastrar e chegar ao primeiro preço (326 cadastros → 154 com ingrediente → 91 com preço → 22 com 2 preços → 1 pagante).
Sucesso: subir a taxa cadastro → 1º preço e 1º → 3 preços, medida nos eventos que já existem.

## Onde ela aparece (abordagens 1 + 2 combinadas)
| Momento | Forma | Comportamento |
|---|---|---|
| Entrada (onboarding v2, 5 fases até o 1º preço) | **Companheira no canto**, com balão | Uma fala curta por passo; pulinho quando uma camada entra na pilha do preço; comemora com o confete no preço final |
| Home, cartão da próxima missão da Jornada | **Inline**, dentro do cartão | O texto da missão vira fala dela; acena quando a pessoa volta |
| Telas vazias (Ingredientes, Receitas, Produtos…) | **Inline**, no lugar do ícone | Frase de comadre + o botão de começar |
| Missão concluída | Junto do confete atual | Pulinho + parabéns |

**Regras de presença:**
- A companheira do canto só existe na Entrada e some depois do 1º preço. Fora dali, a Precí fica dentro do conteúdo e nunca cobre botão nem campo.
- A companheira pode ser minimizada (vira o rostinho, que reabre o balão).
- Com a Jornada completa, ela sai da Home e fica só nos estados vazios e nas comemorações, até a fase B.

## Componentes (`src/components/preci/`)
- **PreciSvg**: a Precí 2D em partes (corpo, cabeça, olho, bico de cima/baixo, asa, pés) com `react-native-svg`. Props `tamanho` e `pose` (parada, acenando, pulando, comemorando, falando). Animações com `react-native-reanimated`: piscada e respiração em loop leve.
- **PreciBalao**: balão de fala com rabinho, fundo creme, DM Sans, botão opcional.
- **PreciCompanheira**: versão do canto (só na Entrada); recebe fase/passo e escolhe a fala; estado minimizado.
- **PreciInline**: Precí ao lado de um texto (cartão da Jornada, estados vazios).
- **`src/data/preciFalas.js`**: todas as falas, por contexto (`entrada.<fase>.<passo>`, `jornada.<missao>`, `vazio.<tela>`, `comemora.*`), com 2 ou 3 variações cada. Voz da spec do mascote: "você", frases curtas, sem travessão, sem jargão (nunca CMV/markup/margem), o escândalo é contra o preço e nunca contra a pessoa.

**Pontos de encaixe:** `EntradaScreen` (companheira), `src/components/Jornada.js` (próxima missão vira PreciInline), `src/components/EmptyState.js` (prop `comPreci`), celebração de missão (já existe em Jornada).
**Estado:** minimizado salvo no aparelho. Aparecer ou não depende da missão `entrada` concluída (`src/services/jornada.js` já calcula; contas antigas por `missoesDerivadas`). Sem tabela nova.

## Comportamento e bordas
- A Entrada passa a fase (receita, salário, contas, vendas, lucro) e o passo à companheira; trocou o passo → vira a cabeça e troca o balão.
- Teclado aberto ou tela pequena: a companheira encolhe para o rostinho.
- Passo sem fala: cai na fala genérica da fase (e o teste acusa).
- Conta que já tem preço: sem companheira; vê a Jornada com a Precí.
- Web (computador): a companheira fica ao lado do formulário, não por cima.
- Falha no desenho: o texto aparece sozinho; a Precí nunca trava a Entrada.
- Acessibilidade: a Precí é decorativa (o leitor de tela lê só o balão); com "reduzir movimento", ela fica parada.

## Testes
- Falas: cobertura de toda fase/passo, missão e tela vazia; sem travessão e sem jargão; tamanho máximo do balão.
- Lógica: aparece só sem o 1º preço; o minimizado persiste; some com a Jornada completa.
- Visual: prints claro/escuro, celular/computador; nada coberto.
- Funil: ingrediente → preço → 3 preços, antes e depois.

## Fora desta fase
- **B, comadre que reage:** alerta de prejuízo, lembrete de atualizar preços, avisos atuais com a voz dela.
- **C, "Pergunte à Precí" (IA):** chat com os dados do app; custo por pergunta e risco de resposta errada sobre preço.
- Ideias que não foram escolhidas: tour guiado com escurecimento (costuma ser pulado), primeiro preço em formato de conversa, trilha gamificada, Precí com voz no app (muita gente usa sem som).

## Quando implementar
Depois do lançamento na Play Store estabilizar (decisão registrada na spec do mascote: marketing primeiro, app depois). Pré-requisito técnico: extrair a Precí 2D para `PreciSvg` a partir do SVG de `gen.py`.
