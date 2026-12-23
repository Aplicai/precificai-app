# Achados da passada final no celular (APK v6b = commit 1e630c4, ANTES de d39c3a3)
Prints: /Users/erick/dev/precificai-builds/tour-v6/final-mobile/NNN-*.png (+ manifest.src.json)

## A — dados/funcionamento
- 075/077/079 Entrada: faixa verde "Preço agora R$ X, igual ao de antes" não acompanha o cartão do topo (topo R$ 38,32, faixa R$ 36,49) na taxa do Pix e nas perdas.
- 108 Ingrediente: depois de "Usar" na sugestão, campos preenchidos mas continuam vermelhos "Diga quanto comprou/pagou" e a Precí diz que faltou; valor aparece "5,5" (formatar 5,50).
- 137 "2 produtos com preço certo!" com o Pudim vendido ABAIXO do preço certo (só conta como certo se o preço cobrado ≥ preço certo).
- 171 Relatórios reaberto com filtro "Bolos" salvo: chip e "Filtrando: Bolos" aparecem mas os números são da loja toda (R$ 1.050; o filtro de verdade dá R$ 1.390).
- 337 Estado vaza entre contas: busca "xyz" de Atualizar preços da conta A continua na conta B. Conferir TODO estado de módulo/cache (stores, caches de leitura, filtros salvos em memória) limpo no logout/troca de conta — risco de mostrar dado de outra conta.
- 269 "Salvar combo" com tudo vazio não faz nada (sem aviso/Precí). 271 Ao salvar combo, folha parada 7+ s sem "salvando".
- 342 "Suas contas já estão salvas" numa conta cujo Financeiro ainda pede o imposto.
- 083 Primeiro "Ver meu preço" mostra "conexão lenta" 6–30 s (segunda vez <5 s) — achar o que é lento na primeira (cold queries? sequencial?).
- 277 Fichas técnicas: 1ª vez ~45 s "Gerando PDF…" e não abriu nada; 2ª normal (prazo/erro com Precí "Tentar de novo"; ver pdfNativo comPrazoPdf).
- 240 Embalagem nova só aparece na lista ~3 s depois de salvar (inserir na lista na hora); toast cobre o +.
- 088 "Quanto cada resposta somou" x detalhamento (lucro +16,08 x 8,33): explicação longa e técnica → 1 frase da Precí simples, ou mostrar o mesmo número.
- 210 "Contas do mês e seu salário" R$ 0,71 na explicação x R$ 0,24 nos detalhes do produto sem dizer por quê → rótulo explícito "sobre o preço sugerido R$ 1,50" / "sobre o seu preço R$ 0,50".

## B — Precí/visual/texto
- Precí faltando: 017/019 folhas de Termos e Privacidade do CADASTRO; 248/255 folhas do Financeiro (vendas, custos, imposto, pagamentos, outros custos, perdas, lucro); 286 janela de preço no Delivery; 265 Lista de compras (e o botão fixo "Gerar lista" cobre "Exportar PDF"); 316/318 sem conexão no Início e Ingredientes ainda caixa vermelha (Produtos/Atualizar já usam a Precí: padronizar); 334 Ranking vazio sem botão de ação.
- 322/339 Conta vazia recebe dicas que não servem ("toque no olhinho" sem olho, "abra a lista de compras") → condicionar (requer); subtítulo cortado "0 de 1 par…".
- 313 Cartão da trilha "3 de 4 paradas" e logo abaixo "parada 1 de 4": confuso → uma só contagem clara.
- 327 Embalagens vazia ainda tem o + flutuante junto do "Cadastre sua primeira embalagem".
- 139 "Receita do Torta de limão" (artigo).
- Textos: "email" → "e-mail" (012/003); "Salvar Receita base" → "Salvar receita base" (118); "Remover categoria"/"Remover plataforma" → "Excluir…" (183, 282); custo com 3 casas "R$ 0,483 × 2" (270) → 2 casas; "X-Bacon" exemplo em conta de confeitaria (290) → exemplos pelo segmento; "Baixar planilha (Excel)" gera .csv (305) → "Baixar planilha" (abre no Excel) ou gerar .xlsx? manter csv e texto honesto: "Baixar planilha (abre no Excel)"; 231 "+ Ingrediente" no Novo produto abre cadastro em vez do seletor → abrir o seletor com opção "Cadastrar novo".
