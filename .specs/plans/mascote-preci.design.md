# Mascote Precí — design (2026-12-21)

> Status: **visual aprovado pelo Erick** (versão "esboço 1 retocado" com a asa "3 + 5"). Ainda falta: Precí realista, busca do nome no INPI e entrada no app depois do lançamento na Play Store.
> Prancha: https://claude.ai/artifact/63AGB5a9HQRbxNN8SGuVGY (quadro **Main**; o resto é histórico).
> Desenho: `docs/marketing/mascote/gen.py` (SVG gerado em Python) + `asa.py` / `asas_opcoes.py`.

## Nome
- **Precí**, com acento no "í" e força no final (pre-CÍ), como o "í" de aplicaí e Precificaí. A crista amarela da personagem **é** esse acento: nome e desenho contam a mesma coisa. Decidido pelo Erick em 22/12; antes era "Precí", sem acento.

## Quem é
- **Precí**, "a Precí": uma galinha-d'angola de cozinha, no traço do porta-ovos de cerâmica pintado à mão que tem em tanta cozinha brasileira.
- Mora no quintal de quem cozinha para vender. Sabe quanto custa cada ovo, grama de farinha e hora de forno. Não é contadora nem consultora: é a comadre que aprendeu na prática.
- Escolhida porque é rara em marcas (capivara e galinha comum já são muito usadas), tem bordão pronto ("tô fraco!") e um padrão visual próprio (as pintas).

## Visual (aprovado)
- **Traço:** chapado, geométrico e arredondado como a logo. Sem gradiente, sem sombreado realista. Uma versão "acabada" com gradientes e texturas foi recusada.
- **Corpo:** oval de porta-ovos, verde `#004d47`, com pintas creme `#F6F5F1` levemente irregulares e um reflexo de esmalte branco (35%) nas costas.
- **Cabeça:** disco verde-água `#bfeee9` encaixado no corpo, sem pescoço separado: pescoço e corpo formam uma silhueta só, sem pontas no contorno.
- **Rosto:** olho branco com pupila `#1B2A27` e brilho, bochecha coral `#e3704d` a 35%, bico e barbela no amarelo `#e3b842`.
- **Crista:** é o **acento da logo** (a mesma folha amarela inclinada do "í"). É o elo entre mascote e marca.
- **Asa ("3 + 5"):** só um contorno `#1d716a` desenhado por cima, como pintura de louça, com a ponta em três penas redondas. As pintas continuam por baixo e nenhuma encosta na linha. Quando a asa levanta (gesto), ela é preenchida no verde do corpo com o mesmo contorno.
- **Pés:** traço amarelo simples.
- **Fundo escuro:** contorno `#39948d` só na silhueta de fora.
- **Vermelho fora do corpo:** no app, vermelho significa prejuízo. Ele só aparece no balão do "TÔ FRACO!".
- **Sempre mostrar** em fundo claro e escuro.

## Personalidade e voz
| | Modo comadre (padrão) | Modo "TÔ FRACO!" (alerta) | Preço certo (comemoração) |
|---|---|---|---|
| Quando | Boas-vindas, telas vazias, dicas, e-mails | Produto no prejuízo, margem abaixo do custo, quiz com preço errado | Depois que o dono acerta o preço |
| Fala | "Bora ver quanto sobra desse bolo?" | "TÔ FRACO! Esse brigadeiro tá te custando dinheiro!" | Alívio, comemoração curta |
| Corpo | Parada, olhar tranquilo | Asa erguida, penas arrepiadas, pintas pulando, gota de suor | Olhos fechados, etiqueta com o preço certo |

**Regras de voz:**
- Fala como gente do ramo ("massa", "fornada", "cento de salgado"), sem jargão financeiro. Português do Brasil, frases curtas.
- O alvo do escândalo é **o preço**, nunca a pessoa: "esse preço tá fraco", e não "você errou".

## Limites
- No app, o "TÔ FRACO!" aparece no máximo 1 vez por sessão. É raro de propósito, para ter impacto.
- A Precí não aparece em telas de pagamento nem de erro técnico.
- Sem elementos religiosos. A galinha-d'angola tem ligação com o candomblé, então a Precí fica no universo da cozinha e do quintal, sem caricatura.
- Sem história inventada: não afirmar uma "origem" do porta-ovos, porque não achamos fonte.

## Onde entra (ordem sugerida)
1. **Marketing primeiro:** reels e quizzes (o "TÔ FRACO!" vira gancho), foto de perfil, padrão de pintas em posts e capas, e-mails da régua.
2. **App depois** (pós-Play Store, quando estabilizar): telas vazias, alerta de prejuízo, comemoração do primeiro preço certo, onboarding.
3. Avatares testados em 72, 48, 32 e 24 px.

## Pendências
- [~] **Segunda versão da Precí:** a realista vetorial (quadro Realista) foi **recusada** em 22/12. Agora o pedido é uma Precí **mais cartum**, com cara de desenho animado. Três direções estão no quadro **Cartum** (`docs/marketing/mascote/cartoon.py`): 1 com contorno, 2 fofinha, 3 de animação. Aguardando escolha.
- [ ] Busca do nome "Precí" no INPI, no segmento de software e alimentação, antes de divulgar.
- [ ] Kit final: SVGs separados por pose (comadre, TÔ FRACO!, preço certo), avatar e padrão de pintas, exportados também em PNG.
- [ ] Poses extras se precisar: apontando, segurando celular, de frente.

## Histórico de decisões
- Tucano, capivara e galinha comum descartados: óbvios demais ou muito usados por outras marcas.
- Cabeça: entre "atual", A (fiel à ave), B (peça única) e C (de frente), o Erick preferiu manter o disco do esboço 1, só encaixado no corpo.
- Variações de corpo (rechonchuda, elegante, porta-ovos, pintas grandes, rabo, avental) foram vistas e não escolhidas.
- Asa: a dobrada com pontas afiadas foi recusada. Entre 6 estilos, a escolha foi a mistura "só o contorno + penas redondas".

## Versão 3D (22/12)
- A Precí aprovada é a **oficial**. As fofinhas (fofa2/fofa3) foram recusadas.
- A 3D é a mesma Precí com volume de brinquedo de vinil, em vetor (`docs/marketing/mascote/preci3d.py`, quadro **Preci3D**): gradientes de luz, pintas em bolinha com brilho, asa em relevo, oclusão sob a cabeça e sombra de contato. Uso: posts, anúncios, capas e site. A plana continua no app e nos ícones.
- Se for preciso, dá para fazer um modelo girável em three.js (precisa baixar a biblioteca).

## Precí no app (22/12)
Desenho da fase A (guia até o primeiro preço) em `.specs/plans/preci-no-app.design.md`.
