# Contrato do novo onboarding (v2) — interfaces entre as 3 frentes

Plano aprovado: /Users/erick/.claude/plans/magical-greeting-harp.md (pilha do preço, 5 fases).
Copy: PT-BR, "você", frases curtas, SEM travessão (—), sem jargão (nunca CMV/markup/margem bruta).

## Estado da entrada (objeto `estado`, serializável em JSON)
```js
{
  pedido: 'brigadeiro gourmet de 25 g',   // texto livre da pessoa
  nicho: 'confeitaria',                    // chave de NICHOS do montar-receita
  produto: 'Brigadeiro gourmet',           // nome do produto
  receita: {
    rende: 25,                              // unidades por receita
    ingredientes: [{ nome, quantidade, unidade: 'g'|'ml'|'un',
                     precoCompra, qtdCompra, unidadeCompra: 'kg'|'L'|'un'|'g'|'ml',
                     fonte: 'mercado'|'usuario' }],
    embalagem: { nome, preco, quantidade } | null,   // preco do pacote, quantidade no pacote
  },
  salario: 2000 | null,                     // R$/mês que a pessoa quer ganhar (Fase 2)
  contas: { aluguel, energia, agua, gas, internet } | null,  // R$/mês, 0 = não tem (Fase 3)
  mei: true|false|null, das: 82 | null,      // MEI: DAS fixo R$/mês (vai em despesas fixas)
  faturamento: 6000 | null,                 // R$/mês somando tudo (Fase 4)
  taxaCartao: 0.035 | 0 | null,             // fração; 0 = só Pix/dinheiro
  impostoPerc: 0.06 | 0 | null,             // fração; Simples. MEI = 0 aqui (DAS já é fixo)
  perdas: 0.05 | null,                      // fração → configuracao.margem_seguranca
  lucro: 0.15 | null,                       // fração → configuracao.lucro_desejado
}
```
`null` = ainda não respondido (a camada correspondente fica "pendente" na pilha).

## src/utils/onboardingV2.js (frente 1, puro, testado)
- `FASES` → `[{ chave: 'receita'|'salario'|'contas'|'vendas'|'lucro', titulo, passos: [...] }]` (5 fases).
- `entenderPedido(texto)` → `{ produto, nicho, porcao: { valor, unidade } | null }` (sem IA).
- `valoresPadrao(nicho)` → `{ salarioOpcoes, contas, das, faturamentoOpcoes, taxaCartao, impostoSimples, perdasOpcoes, lucroOpcoes }`.
- `custoUnitario(estado)` → `{ ingredientes, embalagem }` em R$ por unidade.
- `pilhaDoPreco(estado)` → `{ camadas: [{ chave: 'ingredientes'|'embalagem'|'perdas'|'salario'|'contas'|'impostos_taxas'|'lucro', rotulo, valor, pendente }], preco, avisos: [] }`.
  - Fórmula = a do app (`src/utils/calculations.js` calcPrecoSugerido/buildPricingConfig):
    `preco = custo × (1 + perdas) / (1 − (salario+contas+das)/faturamento − (taxaCartao+impostoPerc) − lucro)`.
  - Camadas em R$ somam exatamente `preco`. Camadas de fases não respondidas: `pendente: true`, valor 0, e o preço parcial usa só o que já foi respondido.
  - Aviso (sem esconder custo) se a soma dos percentuais ≥ 70% / bloqueio ≥ 100%.
- `montarFinanceiro(estado)` → `{ despesasFixas: [{ descricao, valor }], despesasVariaveis: [{ descricao, percentual }], faturamentoMensal, configuracao: { lucro_desejado, margem_seguranca } }`.
  - Descrições fixas: 'Seu salário', 'Aluguel', 'Energia', 'Água', 'Gás', 'Internet e celular', 'MEI (DAS)'; variáveis: 'Taxa da maquininha', 'Impostos'. Valores 0 não viram linha.

## src/services/onboardingV2Service.js (frente 1)
- `salvarEntrada(db, estado, { financeiroJaFeito })` → `{ produtoId, preco }`. Grava receita via `salvarPrecoMontado` (src/services/montarReceitaService.js) e, se `!financeiroJaFeito`, o financeiro de `montarFinanceiro` (padrão de `garantirFinanceiro` em src/services/precoRapidoService.js, sem duplicar linhas existentes) + `perfil.segmento`.
- `financeiroCompleto(db)` → boolean (2º/3º produto pulam as fases 2 a 5).

## src/services/jornada.js (frente 3; tabela `jornada_missoes`)
- Tabela: `jornada_missoes (user_id uuid, missao text, concluida_em timestamptz null, dados jsonb, atualizado_em timestamptz, primary key (user_id, missao))`, RLS dono.
- `lerJornada()` → `{ concluidas: Set<string>, entrada: { fase, estado } | null }`.
- `salvarEntradaParcial(fase, estado)` → grava a linha `missao='entrada'` (concluida_em null) com `dados = { fase, estado }`.
- `concluirMissao(chave)` → upsert com `concluida_em = now()`. Chaves: 'entrada' (= 1º preço), 'tres_precos', 'conferir_precos', 'delivery', 'negocio_whatsapp', 'lista_compras'.
- Falhas nunca quebram a tela (try/catch, devolve vazio).

## Rotas (frente 2)
- Nova rota raiz `Entrada` (src/screens/onboarding/EntradaScreen.js). Conta sem ingrediente e sem a missão 'entrada' concluída vai para `Entrada`; continua da fase salva em `jornada_missoes`.
- Param `{ modo: 'proximo' }` = 2º/3º produto (só Fase 1 + resultado).
