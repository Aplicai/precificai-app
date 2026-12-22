# Precí cabaça: a versão que vai para o app (22/12/2026)

> Decisão do Erick: **crista de acento** ("a 1"), por enquanto. Ela entra no app **antes** de mandar para a Play Store.
> A enquete dos stories (acento × 3 bolinhas) continua rodando; se as 3 bolinhas ganharem depois, basta gerar de novo com `python3 cabaca.py bolinhas`.
> Esta versão **substitui** o desenho de perfil do esboço 1 (`gen.py`) como a Precí do app.

## O que é
Galinha-d'angola no formato de galinha de cabaça/cerâmica pintada à mão:
- corpo de cabaça (uma silhueta só, pescoço comprido que abre num corpo redondo);
- olhos grandes e saltados no alto da cabeça;
- crista no formato do acento, amarela: é o "í" de Precificaí;
- bico amarelo, papo (barbela) coral, pezinhos amarelos redondos;
- asinhas pequenas no traço da oficial (verde, contorno claro, 3 penas redondas);
- pintas creme no estilo da oficial.

## Cores (fixas)
| Parte | Cor |
|---|---|
| Corpo e asinhas | `#004d47` |
| Contorno das asinhas | `#1d716a` |
| Pintas | `#F6F5F1` |
| Crista, bico e pés | `#e3b842` |
| Papo e bochechas | `#e3704d` |
| Contorno do corpo no fundo escuro | `#39948d` |
| Olhos | branco, contorno e pupila `#1B2A27` |

Recusado: trocar as cores (crista e bico coral, papo amarelo).

## Regras das pintas (o Erick cobrou cada uma)
- Soltas pelo corpo todo, sem formar grade nem coluna, sem juntar no meio.
- Nada no pescoço: só do ponto em que o corpo abre para baixo.
- Folga da borda: nenhuma pinta vaza nem encosta no contorno, em nenhuma pose ou vista.
- Nenhuma encostada no brilho verde-claro nem nas asinhas.
- Nenhuma pintinha solta lá embaixo perto dos pés, nem voando fora do corpo (nem no "Opa, prejuízo!").

## Arquivos
- Gerador: `cabaca.py` (`python3 cabaca.py` = acento; `python3 cabaca.py bolinhas`).
- SVGs prontos em `cabaca-svg/`, cada um com a versão `-escuro`:

| Arquivo | Uso no app (poses da spec de fase A) |
|---|---|
| `preci-frente-comadre` | parada (padrão) |
| `preci-frente-acena` | acenando (volta à Home, oi) |
| `preci-frente-falando` | falando (balão da companheira) |
| `preci-frente-pensa` | pensando (passo de conta, dúvida) |
| `preci-frente-feliz` | comemorando (preço certo, missão concluída) |
| `preci-frente-fraco` | "Opa, prejuízo!" (só fase B) |
| `preci-tres-quartos` | companheira no canto, virada para o conteúdo |
| `preci-lado`, `preci-lado-falando` | vídeos e anúncios |

- Quadros para conferir: canvas da mascote, "Precí cabaça B — reações e vistas" (acento) e "Precí cabaça — 3 bolinhas na cabeça".
- Story da enquete: `story-qual-preci.png`.

## O que muda no app
- `PreciSvg` passa a desenhar esta Precí (de frente), não a de perfil. As partes animáveis são as pupilas (piscar e olhar), o bico (falar), as asinhas (acenar e comemorar), a crista (balançar no pulinho) e o corpo inteiro (pulinho e respiração).
- O resto da fase A (onde ela aparece, falas, regras de presença) não muda.
- Mantém a Precí decorativa para leitor de tela e parada com "reduzir movimento".
- Prints sempre em fundo claro e escuro.
