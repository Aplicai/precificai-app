# Auditoria pré-Google Play — 11/12/2026

Escopo: todas as ~55 telas do app, foco no app nativo Android (celular ~360 dp, público leigo).
Método: 3 leituras de código por grupo de telas + passada visual no emulador Android (APK EAS 53ae005b) e no simulador iOS (build c2a16344).

## Política da Play Store (cobrança)
OK. Nenhum preço, Pix, cartão ou checkout aparece no app instalado: `UpgradeModal`, `checkout.startCheckout`, `AcessoAviso`, faixas de plano, `planGate` e "Meu plano" respeitam `podeVenderNoApp()`.
Pendente: a página `/terms` (aberta por "Ler completo") mostra preços — avaliar versão sem preços para o app.

## P0 — bloqueia loja / perde dado / cálculo errado
| # | Onde | Problema | Frente |
|---|------|----------|--------|
| 1 | Conta e Segurança | Conta criada com Google não consegue excluir a conta (pede senha que não existe). A Play exige exclusão dentro do app. | conta |
| 2 | Ficha técnica (Produto) | Vírgula some na quantidade: "1,5" vira 15; "0,5" impossível. | calc |
| 3 | Ficha técnica | Editar preço do ingrediente pela ficha gravava só `preco_por_kg`; ao abrir o ingrediente o preço antigo voltava. | **corrigido** (ficha) + calc (auto-save) |
| 4 | Ficha técnica | Janela pedia "preço por g" mas gravava como preço por kg (erro de 1000×). | **corrigido** |
| 5 | Receita base | Vírgula some na quantidade de receita base dentro de outra. | calc |
| 6 | Ingrediente (form) | Auto-save dispara ao abrir, sem mudança, e regrava o preço a partir do valor pago. | calc |
| 7 | Delivery Hub | No Android, editar taxas da plataforma nunca salva (`onBlur` sem texto). | delivery |
| 8 | Delivery Plataformas | Vírgula some: "3,2%" grava 32%; "R$ 5,50" grava 550. | calc |
| 9 | Delivery Hub — Visão geral | Cupom contado 2×, sem taxa online/outras taxas, sem custos do mês e imposto. | delivery |
| 10 | Pagamento (web) | Tela quebra logo após confirmar pagamento (`showToast` com objeto). | conta |

## P1 — atrito alto
- Teclado cobrindo campos no Android: onboarding (Entrada), Ficha técnica, Combos, Produtos Delivery, Plataformas, Financeiro, Atualizar preços, Ranking, Simulador, Conta e Segurança, Perfil.
- Voltar do Android fecha o onboarding em vez de voltar um passo.
- "1.000 g" lido como 1 g (onboarding e cadastro de ingrediente).
- Dinheiro lido com parser de quantidade: preço de combo, preço de venda do Delivery, custo no estoque.
- FAB alto demais no app e cobre a última linha das listas.
- Produtos/Receitas/Embalagens: cabeçalho fixo grande no celular (aplicar padrão de Ingredientes).
- Importar nota: voltar perde a leitura da IA sem perguntar; botão Salvar sob a barra do Android.
- Lista de compras: resultado aparece no fim da tela sem rolar.
- Atualizar preços: "valor pago" sem dizer de quanto; prévia diferente do que é salvo; aceita 0.
- Perfil perde a última edição ao sair.
- Cadastro: textos de Termos/Privacidade antigos contradizem a política real.
- Sobre: no app abre o site com planos.
- Notificações prometem avisos que ainda não chegam no Android (push sem Firebase).
- Delivery: "Sugerido" com margem fixa de 30% escondida (0% vira 30%); janela "Quanto cobro" ilegível em 360 dp; salvar preço de combo dá erro.

## P2/P3 (resumo)
Alvos de toque pequenos (ícones de duplicar/excluir, "?", +/−, links), logo do cabeçalho cortando títulos, mensagens de erro técnicas, jargão (CMV, markup, DRE, Matriz BCG), janelas sem voltar do Android na Home, rota "Onboarding" inexistente para contas novas, erro tardio da rota inicial derrubando o app, Kit "Começar do zero" em conta só leitura, vendas do Ranking podem sumir, "economia por kg" somando unidades diferentes.

## Correção
4 frentes paralelas (`fix/aud-calc`, `fix/aud-layout`, `fix/aud-conta`, `fix/aud-delivery`) juntadas em `fix/auditoria-pre-play` (worktree scratchpad/wt-native). 1102 testes passando. **Ainda não publicado.**

Todos os P0 e P1 acima foram corrigidos. Extras achados no emulador/navegador e corrigidos:
- Janela de editar produto: quantidade aparecia como "pontinho" no Android (campo baixo) e rodapé ficava sob a barra de gestos.
- "Margem média" em Produtos sempre 0,0% (lia campo inexistente); sem produto com preço mostra "—".
- Faixa "Deixe seu preço mais certo" fixa em todas as telas: agora dispensável por 24 h e compacta no celular.
- Delivery: margem de lucro gravada como texto caía para 15%.
- Janela de produto: preço de venda lido como dinheiro e quantidades/rendimentos com milhar ("1.000 g").
- Termos: no app (`?app=1`) sem preços nem link do site; texto do teste grátis de 7 dias e modo só leitura (revisar texto jurídico).
- Navegação: depois do prazo de 5 s só erro tardio é ignorado (resultado tardio volta a valer).

Conferido no navegador local (Chrome do Precificaí): "1.000" g = 1 kg; "1,5" un mantém a vírgula; cabeçalho de Produtos no celular; navegação lateral.

Pendências para depois da loja: push (Firebase), Sign in with Apple (iOS), versão sem preços de páginas web abertas pelo app além dos termos, revisar jargão restante em telas menos usadas.
