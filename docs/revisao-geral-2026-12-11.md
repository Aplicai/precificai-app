# Revisão geral do app — 11/12/2026

Quatro revisões paralelas (servidor, app/segurança, cálculos, app instalado), só leitura. Achados graves conferidos à mão e com contagens agregadas em produção.

## P0 — dinheiro errado ou cliente prejudicado (corrigir primeiro)

| # | Problema | Evidência | Correção |
|---|---|---|---|
| 1 | Financeiro lê "1.200" como 1,20 (ponto de milhar vira decimal) em custos fixos, faturamento e no modal de valor | `parseDecimalBR('1.200') = 1.2` (conferido). Produção: 9 custos fixos entre R$1 e R$5 (ex.: 2,125 → era 2.125) em 9 contas; faturamentos mensais de R$1–50 em ~6 contas | Usar `parseValorBR` nos campos de dinheiro. Dados já gravados: decidir (avisar a pessoa ou corrigir ×1000) |
| 2 | Recalcular em cascata zera o custo de receitas base sem itens (custo digitado à mão) e quando a leitura falha | `cascadeRecalc.js:50-98` grava 0 sem checar erro (conferido). Produção: 5 receitas sem itens, todas já com custo 0 | Cascata usar `sincronizarCustosPreparos` (já tem as proteções) |
| 3 | Reembolso / contestação no cartão (Asaas) não tira o plano | `asaas-webhook` ignora PAYMENT_REFUNDED / CHARGEBACK | Tratar esses eventos (reconciliados) e assinar no painel do Asaas |
| 4 | Nota fiscal: unidade "LT" (lata) lida como litro | "LEITE COCO 200ML" 24 LT → 24 L (5× mais barato) | LT inteiro + medida na descrição = contagem |

## P1 — segurança

| # | Problema | Correção |
|---|---|---|
| 5 | Login no formato implícito: link montado troca a conta logada no site; no Android outro app pode interceptar o retorno do Google | PKCE no site e no app + e-mail de "esqueci a senha" com `token_hash` (muda modelo de e-mail no Supabase — precisa OK) |
| 6 | 3 funções de estoque ignoram o "só leitura" do fim do teste | `pode_gravar` dentro delas (migration) |
| 7 | `ia_uso_reservar` chamável direto: ~40 contas esgotam a cota diária de todos | Chamar só pelo servidor (service role) e revogar do usuário |
| 8 | Webhook Asaas: eventos de atraso/cancelamento não conferidos; id da assinatura vem do corpo | Conferir todo evento na API do Asaas (só importa se o token vazar) |
| 9 | Rascunhos ficam no navegador após sair por inatividade | Limpeza única em todas as saídas |

## P1 — app instalado (antes da Google Play)

| # | Problema |
|---|---|
| 10 | App abre checkout do Asaas e mostra preços — **proibido pela Google**. Trocar por aviso neutro até o RevenueCat |
| 11 | Telas sem cabeçalho ficam sob a hora/bateria: Login, Cadastro, Esqueci senha, Montar receita, Importar nota, Preço rápido, Primeiro preço, Tabela de preços |
| 12 | Botão "voltar" do Android não fecha 31 janelas (modais); teclado cobre campos em várias |
| 13 | PDF, impressão e CSV não funcionam no app (expo-print e expo-sharing já instalados) |
| 14 | Notificações não funcionam no Android (falta Firebase); links de e-mail falham no Android 11+ |

## P2 — menores

- Margem de lucro 0% vira 15% numa tela e 0% em outras (3 preços diferentes).
- Ficha do produto pode salvar preço sugerido sem custos do mês se a leitura falhar.
- `getFirstAsync` perde o sinal de erro (vira "não achou").
- Sentry pode receber filtros de consulta; CSP com `unsafe-inline`; Android `allowBackup`.
- Cupom de cadastro/captcha desligado; teste grátis renovável apagando e recriando a conta.
- App: combo descartado sem perguntar, "Ver como funciona" não abre, "Copiar" abre compartilhar, fonte Courier.

## Já está OK (conferido)

RLS em todas as 52 tabelas; ninguém dá plano a si mesmo; regra do teste grátis no servidor; nenhum segredo no app nem no git; sem XSS; tradutor SQL seguro; pixel/CAPI só com consentimento; fórmula de preço sem dupla contagem do salário; unidades g/kg/ml/L/un, DZ, CX 12, C/30 corretas.
