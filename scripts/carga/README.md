# Teste de carga do Precificaí (k6)

`precificai.js` simula pessoas abrindo **Início → Produtos → Insumos → Relatórios**,
com as mesmas leituras do app (PostgREST, filtro `user_id` da conta, `order=id` nos
itens de receita, `order=nome` nas categorias) e a chamada `rpc/meu_acesso` da abertura.

Metas (thresholds): **p95 < 1000 ms** por requisição e **< 1% de erro**. Se o erro passar
de 5%, o teste para sozinho para não castigar o banco.

## ⚠️ Antes de rodar — riscos no projeto de produção (plano Free)

Rodar 1000 pessoas virtuais contra o projeto de produção **pode deixar o app lento ou
fora do ar para os clientes reais** durante o teste:

- **Conexões:** o Postgres do Free aceita 60 conexões (`max_connections = 60`). O PostgREST
  usa um pool pequeno; com 1000 VUs as requisições fazem fila, e clientes reais entram nela.
- **CPU/memória do Free:** instância compartilhada mínima. Um pico de 1000 VUs × ~50
  requisições por ciclo satura a CPU — é exatamente o que o teste mede, mas quem estiver
  usando o app sente junto.
- **Limites do Supabase Auth:** login por senha tem limite por hora/IP. Por isso o script
  faz **um único login no `setup()`** e todos os VUs reusam o token. Nunca troque para
  login por iteração.
- **Limites de taxa / uso abusivo:** tráfego anormal pode disparar proteção da plataforma.
  O Free também conta **egress** (dados de saída); 1000 VUs por 13 min gera bastante.
- **`meu_acesso` grava:** ela marca o início do teste grátis da conta que chama. Use só a
  conta de teste dedicada (nunca a de um cliente).

**Recomendado:** rodar contra um **branch do Supabase ou um projeto de staging** com o
mesmo schema (aplique as migrations e copie dados fictícios da conta de teste). Se for em
produção, só com o **OK do dono**, de madrugada (menos uso) e começando pelo `smoke` e `c100`.
O `c1000` em produção Free **não é recomendado**.

## Instalar o k6 (máquina do dono, não no projeto)

```bash
brew install k6        # macOS
k6 version
```

## Conta de teste

Crie (ou use) uma conta **só para carga**, com um catálogo realista (≈30 produtos, 100
insumos, receitas montadas). Ela é a mesma para todos os VUs — o teste mede o servidor,
não a separação entre contas (isso o RLS já garante).

## Rodar

Nada de credencial no arquivo: tudo por variável de ambiente.

```bash
export K6_SUPABASE_URL="https://<ref-do-branch>.supabase.co"
export K6_ANON_KEY="<anon key pública DESSE projeto>"
export K6_EMAIL="<conta de teste>"
export K6_PASSWORD="<senha da conta de teste>"
export K6_CONFIRMO_ALVO="<ref-do-branch>.supabase.co"   # trava contra alvo errado

# 1) fumaça — 1 pessoa, 1 min: confere script e conta
K6_CENARIO=smoke k6 run scripts/carga/precificai.js

# 2) 100 pessoas ao mesmo tempo — ~10 min
K6_CENARIO=c100  k6 run --summary-export=/tmp/c100.json scripts/carga/precificai.js

# 3) 1000 pessoas — ~13 min, só se o c100 passou e o alvo NÃO é a produção Free
K6_CENARIO=c1000 k6 run --summary-export=/tmp/c1000.json scripts/carga/precificai.js
```

## Ler o resultado: onde engasgou?

1. No resumo do k6, veja `http_req_duration{name:...}`: cada tabela tem sua tag
   (`produto_ingredientes?order`, `despesas_fixas`, `rpc_meu_acesso`...). A mais lenta é a suspeita.
2. Tempos por tela: `tela_inicio`, `tela_produtos`, `tela_insumos`, `tela_relatorios`.
3. No Supabase (Dashboard → Database → Query Performance / `pg_stat_statements`), ordene
   por *mean time*: consulta lenta com `Seq Scan` = falta índice.
4. `http_req_failed` alto com status 5xx/`timeout` = conexões esgotadas (pool), não índice.

Antes de medir, aplique os índices de `supabase/migrations/20261224090000_indices_desempenho.sql`
no alvo (com o OK do dono, se for produção) e rode o `c100` antes e depois para comparar.
