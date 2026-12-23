# Guia de reações da Precí (23/12/2026)

> **Todas aprovadas pelo Erick em 23/12/2026** (as 24 primeiras e as 50 seguintes). Falta definir com ele em que telas e em qual versão do app cada uma entra.

São **80 reações**: 24 da primeira leva, 50 da segunda e as 6 que o app já usa. Complementa a ficha `PRECI-CABACA.md` (cores e regras do desenho).

- **Fonte:** `reacoes.py` (24 novas, usa as formas do `cabaca.py`). `python3 reacoes.py` exporta os SVGs; `python3 reacoes.py quadro` gera o quadro em HTML. As 50 seguintes ficam em `reacoes_mais.py`, com os mesmos comandos.
- **Arquivos:** `cabaca-svg/preci-frente-<chave>.svg` e `preci-frente-<chave>-escuro.svg`.
- **Para ver todas:** `reacoes-claro.png`, `reacoes-escuro.png` e o quadro "Precí: 24 reações novas" no canvas da mascote. As 50: `reacoes-mais-claro.png`, `reacoes-mais-escuro.png` e o quadro "Precí: mais 50 reações".

## Primeira leva (24)

### Comemorar e agradecer
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `festa` | Festa | Conquista grande: 1º preço, trilha completa, fim da Entrada | feliz | sorriso | cima / cima | sim |
| `trofeu` | Campeã | Meta batida, etapa da trilha concluída, produto campeão do ranking | estrela | sorriso | quadril / segura | sim |
| `lucro` | Dinheiro no bolso | Lucro do produto ou do mês no positivo | estrela | sorriso | baixa / segura | não |
| `certo` | Tudo certo | Confirmação: salvo, preço atualizado, mês em dia | feliz | fechado | baixa / segura | não |
| `uau` | Uau! | Número melhor que o esperado: lucro acima da meta, recorde de vendas | uau | o | cima / cima | sim |
| `amor` | Amei | Agradecer: avaliou o app, indicou uma amiga, mandou sugestão | coracao | sorriso | baixa / baixa | sim |
| `presente` | Novidade | Função nova, boas-vindas | feliz | sorriso | baixa / segura | sim |

### Guiar e ensinar
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `bora` | Bora! | Começar uma tarefa: próxima parada da trilha, fechamento do mês | foco | sorriso | quadril / cima | sim |
| `dica` | Tive uma ideia | Dica da tela (`dica.*`), sugestão de preço | direita_cima | sorriso | baixa / segura | sim |
| `pisca` | Piscadinha | Segredinho ou atalho: "sabia que dá pra…" | pisca | sorriso | baixa / quadril | sim |
| `aponta` | Olha aqui | Apontar para o botão ou o campo ao lado dela | direita | falando | baixa / aponta | sim |
| `lembrete` | Lembrete | Preço velho (30 dias), fechamento no dia 1º, notificações | direita | falando | baixa / segura | sim |

### Trabalhar junto
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `calcula` | Fazendo a conta | Ver a conta, custo da receita, Simulador | direita_baixo | fechado | baixa / segura | sim |
| `lista` | Na lista | Lista de compras, ingredientes, passo a passo | direita_baixo | falando | baixa / segura | não |
| `cozinha` | Mão na massa | Receitas base, montar receita, rendimento | direita_baixo | sorriso | baixa / segura | sim |
| `lupa` | Procurando | Conferir preços, revisar a nota importada, item sem preço | olha | fechado | baixa / cima | sim |
| `grafico` | De olho nos números | Relatórios, ranking, comparativo de canais | direita | falando | baixa / segura | não |
| `entrega` | Saiu pra entrega | Delivery, plataformas, combos, embalagens | olha | sorriso | quadril / segura | sim |
| `espera` | Só um minutinho | Espera mais longa: lendo a nota, IA montando a receita, gerando PDF | espera | fechado | baixa / segura | sim |

### Avisar e acolher
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `desconfia` | Hum, sei não | Valor estranho: preço muito baixo ou muito alto, rendimento fora do comum | desconfia | fechado | quadril / quadril | sim |
| `preocupa` | Fiquei preocupada | Lucro apertado, preço abaixo do certo (antes de virar prejuízo) | preocupa | o | baixa / baixa | sim |
| `ops` | Ops! | Faltou preencher algo, desfazer | esquerda | falando | baixa / acena | sim |
| `triste` | Que pena | Despedida: apagar produto, mês no vermelho | triste | fechado | baixa / baixa | sim |
| `chorando` | Chorando | Despedida pesada: excluir a conta (desenhada em 23/12, `reacoes_chorando.py`) | chorando | aberto | baixa / baixa | sim |
| `sono` | Soninho | Nada para fazer agora, notificações pausadas, faz dias que não abre | dorme | fechado | baixa / baixa | não |

## Segunda leva (50)

### Emoções
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `rindo` | Rindo muito | Momento leve: brincadeira, curiosidade do mês | ri | sorriso | quadril / quadril | sim |
| `timida` | Sem jeito | Quando recebe elogio, pedido de avaliação do app | baixo | fechado | baixa / baixa | sim |
| `brava` | Que absurdo! | Brava com o preço, nunca com a pessoa: ingrediente que subiu demais | bravo | aberto | quadril / quadril | sim |
| `tonta` | Tonta de conta | Conta complicada que o app resolve: "deixa que eu faço" | espiral | o | baixa / baixa | sim |
| `cansada` | Ufa, que dia | Fim do dia, muita coisa cadastrada de uma vez | cansado | falando | baixa / baixa | sim |
| `aliviada` | Que alívio | Saiu do prejuízo, preço corrigido | dorme | sorriso | baixa / baixa | sim |
| `emocionada` | Emocionada | Marco importante: 1 ano de app, primeiro mês no lucro | brilho | sorriso | baixa / baixa | sim |
| `curiosa` | Curiosa | Fazer uma pergunta, pedir uma informação | cima | o | baixa / quadril | sim |
| `estilosa` | Toda estilosa | Tudo no azul, cardápio inteiro com preço certo | nada | sorriso | quadril / quadril | sim |
| `estudiosa` | Estudiosa | Explicar de onde vem o preço, Como funciona | olha | falando | baixa / quadril | sim |
| `sapeca` | Sapeca | Dica esperta, novidade divertida | pisca | falando | quadril / baixa | sim |
| `beijo` | Beijinho | Despedida carinhosa, fim da conversa com o suporte | pisca | o | baixa / acena | sim |
| `assustada` | Que susto! | Aumento repentino de custo, valor muito fora | susto | o | baixa / baixa | sim |
| `entediada` | Cadê você? | Saudade: faz tempo que a pessoa não aparece | tedio | fechado | quadril / baixa | sim |
| `obrigada` | De coração | Obrigada por assinar, por responder a pesquisa | feliz | sorriso | baixa / segura | sim |

### Comidas de quem vende
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `bolo` | Bolo de festa | Bolos e confeitaria, aniversário da conta | feliz | sorriso | baixa / segura | sim |
| `cupcake` | Docinho | Doces, produto de confeitaria | olha | sorriso | baixa / segura | sim |
| `pao` | Pão quentinho | Padaria, receita de pão | feliz | fechado | baixa / segura | sim |
| `pizza` | Fatia de pizza | Pizzaria, produto vendido por fatia | direita | sorriso | baixa / segura | sim |
| `coxinha` | Coxinha | Salgados, lanchonete, festa | brilho | sorriso | baixa / segura | sim |
| `marmita` | Marmita | Marmitas, almoço, porções | olha | sorriso | baixa / segura | sim |
| `cafe` | Cafezinho | Bom dia, pausa, cafeteria | dorme | fechado | baixa / segura | sim |
| `suco` | Suco gelado | Bebidas, verão | pisca | sorriso | baixa / segura | sim |

### Cozinha e estoque
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `balanca` | Na balança | Pesar, quantidade e unidade do ingrediente | direita_baixo | fechado | baixa / segura | sim |
| `timer` | No tempo certo | Tempo de preparo, tarefa rápida | direita | falando | baixa / segura | sim |
| `feira` | Voltei da feira | Compras feitas, entrada de estoque, fornecedores | olha | sorriso | quadril / segura | sim |
| `caixa` | Embalando | Embalagens, estoque | direita_baixo | fechado | baixa / segura | sim |

### Negócio
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `anuncia` | Atenção, freguesia! | Divulgar, promoção, aviso para todos | foco | aberto | quadril / segura | sim |
| `nota` | Li a nota | Importar nota, conferir compras | direita_baixo | falando | baixa / segura | sim |
| `celular` | No celular | Instalar o app, pedidos, compartilhar | direita_baixo | sorriso | baixa / segura | sim |
| `cofrinho` | Guardando | Economia, reserva, custo que baixou | feliz | fechado | baixa / segura | não |
| `maquininha` | Vendi! | Registrar venda, taxa do cartão e do Pix | olha | sorriso | baixa / segura | não |
| `calendario` | Dia marcado | Fechamento do mês, contas do mês | direita | falando | baixa / segura | sim |
| `anota` | Anotando | Observações, passo da receita, sugestão recebida | direita_baixo | fechado | baixa / segura | sim |
| `seguro` | Bem guardado | Privacidade, conta e segurança, dados salvos | feliz | fechado | baixa / segura | sim |
| `ajusta` | Ajustando | Configurações, Financeiro | direita | fechado | baixa / segura | sim |
| `nuvem` | Tudo na nuvem | Dados sincronizados, entrar em outro aparelho | direita_cima | fechado | baixa / segura | sim |
| `chegada` | Chegamos! | Último passo da trilha, cadastro completo | feliz | sorriso | cima / segura | sim |
| `meta` | Na mosca | Definir a meta de lucro, preço no ponto | foco | sorriso | baixa / segura | sim |
| `decola` | Decolando | Vendas subindo, começar o plano, versão nova | uau | sorriso | cima / segura | sim |
| `favorita` | A favorita | Produto favorito, pedir nota na loja de apps | brilho | sorriso | baixa / segura | sim |
| `medalha` | Orgulho | Conquista individual, posição no ranking | feliz | sorriso | quadril / segura | sim |
| `cresce` | Crescendo | Melhora aos poucos: lucro maior que o do mês passado | direita | sorriso | baixa / segura | sim |
| `fogo` | Pegando fogo | Dias seguidos de uso, produto que mais sai | foco | sorriso | quadril / segura | sim |
| `atencao` | Atenção | Conferir antes de continuar, sem ser prejuízo | olha | falando | baixa / segura | sim |
| `nao` | Assim não | O que não fazer, preço copiado do concorrente | desconfia | fechado | quadril / segura | sim |

### Datas
| Chave | Nome | Quando usar | Olhos | Bico | Asa esq. / dir. | Pode espelhar |
|---|---|---|---|---|---|---|
| `balao` | Parabéns! | Aniversário da pessoa ou da conta | feliz | sorriso | cima / segura | sim |
| `natal` | Natal | Dezembro: panetone, ceia, encomendas | brilho | sorriso | baixa / segura | sim |
| `pascoa` | Páscoa | Ovos de Páscoa, encomendas | pisca | sorriso | baixa / segura | sim |
| `junina` | Festa junina | Junho e julho: comidas de festa junina | feliz | sorriso | quadril / quadril | sim |

## As 6 que já existem
| SVG | Pose no app | Quando usar |
|---|---|---|
| `comadre` | `parada` / `pulando` | padrão |
| `acena` | `acenando` | oi, volta à Home, tela vazia |
| `falando` | `falando` | balão de fala |
| `pensa` | `pensando` | dúvida, passo de conta |
| `feliz` | `comemorando` | preço certo |
| `fraco` | `fraco` | "Opa, prejuízo!" |

## Como escolher
- **Prejuízo de verdade é só `fraco`.** Lucro apertado é `preocupa`. Valor estranho digitado é `desconfia`.
- **Tamanho da comemoração:** salvou, `certo`; bateu meta ou etapa, `trofeu`; 1º preço ou trilha completa, `festa`. Se tudo for festa, nada é.
- **`triste` é para despedida e mês no vermelho; `chorando` só para excluir a conta.** Nunca culpa a pessoa: o escândalo é contra o preço.
- **Abaixo de uns 72 px** (faixa de 44 px, rostinho) os objetos ficam miúdos. Prefira as que funcionam só com o rosto: `pisca`, `amor`, `uau`, `desconfia`, `preocupa`, `triste`, `bora` e, das 50, quase todo o grupo Emoções (menos `obrigada`).
- Uma Precí por tela, e uma reação por momento.
- **Parecidas, mas não iguais:** `dica` ensina e `lembrete` cobra; `atencao` pede para conferir e `desconfia` estranha um valor; `medalha` é conquista da pessoa e `trofeu` é meta batida; `calendario` é data e `espera` é o app trabalhando.
- **`brava` e `nao` são contra o preço ou a prática, nunca contra a pessoa.**
- **Comidas:** escolher pelo que a pessoa vende. Não mostrar coxinha para quem só faz bolo.
- **Datas:** só na época.
- Continuam valendo as regras de `.specs/plans/preci-interacoes.md`: ela fica fora de pagamento e assinatura, de erro técnico e de busca sem resultado, e nunca cobre botão nem campo.

## Para levar ao `PreciSvg.js`
- Mesmo sistema de coordenadas. Tudo cabe no quadro que o app usa (`-40 -10 320 320`), conferido peça por peça.
- Corpo, pés, crista, brilho e as 22 pintas são **iguais** aos de hoje em todas as reações. Só mudam olhos, bico, asinhas e o objeto.
- Asinhas (`[x, y, giro]`): `segura` é a `tag` que já existe; novas são `aponta: [186, 178, -14]` e `quadril: [172, 206, -62]`.
- Olhos novos das 50: `ri`, `espiral`, `brilho`, `baixo`, `cima`, `susto`, `tedio`, `cansado`, `bravo`. `ri` e `espiral` não têm pupila. Na `estilosa` os olhos ficam cobertos pelos óculos (sem piscada).
- Bicos novos: `sorriso` (papo em y 110) e `o` (papo em y 106).
- Ordem das camadas: corpo, pintas, objeto, asinhas, crista, olhos, bico, papo. O objeto fica **atrás** da asinha, para parecer que ela segura. Exceções, por cima de tudo: a lupa, a lágrima, as bochechas, os óculos, a língua e a fumaça.
- Olhos `dorme`, `coracao`, `estrela` e `feliz` não têm pupila (sem piscada nem olhadinha). `pisca` só tem a esquerda.
- Nenhuma tem texto: a fala vai no balão. As marcadas com "não" em "Pode espelhar" têm sinal que fica ao contrário (cifrão, visto, Z, gráfico).
- Contorno dos objetos: `#003833` no claro e `#39948d` no escuro.

## Movimento sugerido
| Reações | Gesto (já existe no app) |
|---|---|
| `festa`, `trofeu`, `lucro`, `presente`, `chegada`, `decola`, `balao`, `medalha`, `rindo` | pulinho com a crista balançando |
| `uau`, `bora`, `ops`, `brava`, `assustada`, `anuncia` | asinhas agitadas uma vez |
| `aponta`, `lembrete`, `lista`, `grafico` | bico falando |
| `sono`, `espera`, `triste`, `cansada`, `entediada`, `aliviada`, `cafe` | só a respiração |
| as outras | paradas, com piscada quando tiver pupila |

Com "reduzir movimento", todas ficam paradas.
