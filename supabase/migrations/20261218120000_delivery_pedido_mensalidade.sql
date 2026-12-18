-- 2026-12-18 — Auditoria das contas de delivery
-- (scratchpad/delivery-audit/relatorio.md, correções 2, 4 e 5).
--
-- 1. Cupom (desconto_promocao) e entrega (taxa_entrega) que a loja banca são
--    POR PEDIDO. O app agora divide pelo número médio de unidades num pedido.
--    Sem o valor (NULL) vale 1: as linhas já gravadas continuam com a mesma conta.
-- 2. Mensalidade do plano (iFood R$ 110/150 por mês) por plataforma, dividida
--    pelas unidades vendidas por mês nela. Sem unidades_mes, fica fora da conta.
-- 3. taxa_plataforma pode ficar NULL = "comissão ainda não preenchida"
--    (Keeta e plataformas desconhecidas não entram mais com 0% silencioso).
--    A coluna já aceita NULL; nada a mudar além do comentário.
--
-- APLICAR ANTES de publicar o app que grava esses campos: sem as colunas, o
-- PostgREST recusa o UPDATE (PGRST204) e a tela mostra "não foi possível salvar".
-- Idempotente.

ALTER TABLE public.delivery_config ADD COLUMN IF NOT EXISTS itens_por_pedido REAL;
ALTER TABLE public.delivery_config ADD COLUMN IF NOT EXISTS mensalidade REAL DEFAULT 0;
ALTER TABLE public.delivery_config ADD COLUMN IF NOT EXISTS unidades_mes REAL;

COMMENT ON COLUMN public.delivery_config.itens_por_pedido IS
  'Unidades num pedido, em média (NULL = 1). Cupom e entrega por pedido são divididos por ele.';
COMMENT ON COLUMN public.delivery_config.mensalidade IS
  'Mensalidade do plano da plataforma em R$ por mês.';
COMMENT ON COLUMN public.delivery_config.unidades_mes IS
  'Unidades vendidas por mês nessa plataforma (NULL = mensalidade fora da conta).';
COMMENT ON COLUMN public.delivery_config.taxa_plataforma IS
  'Comissão da plataforma em % (0-100). NULL = ainda não preenchida (o app pede antes de calcular).';
COMMENT ON COLUMN public.delivery_config.desconto_promocao IS
  'Cupom que a loja banca, em R$ POR PEDIDO (dividido por itens_por_pedido).';
COMMENT ON COLUMN public.delivery_config.taxa_entrega IS
  'Entrega que a loja banca, em R$ POR PEDIDO (dividido por itens_por_pedido).';
