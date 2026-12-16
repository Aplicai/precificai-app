-- Assinatura pela loja (Google Play via RevenueCat) — 12/12/2026
--
-- subscriptions.origem: de onde veio a linha vigente.
--   'asaas'       → checkout do navegador (asaas-webhook)
--   'google_play' → compra no app Android (revenuecat-webhook)
--   'app_store'   → compra no app iOS (revenuecat-webhook, futuro)
--   'loja_promo'  → acesso promocional concedido pelo painel do RevenueCat
--   NULL          → linhas antigas / concedidas à mão (admin, conta de teste)
-- O revenuecat-webhook usa a origem para nunca derrubar uma assinatura do
-- Asaas (ou concedida à mão) só porque uma assinatura da loja venceu.
--
-- APLICAR ANTES de publicar o asaas-webhook novo: ele passa a gravar `origem`.

alter table public.subscriptions add column if not exists origem text;

comment on column public.subscriptions.origem is
  'Origem da assinatura vigente: asaas | google_play | app_store | loja_promo | NULL (antiga/manual).';

-- Dedupe dos webhooks do RevenueCat (o mesmo event.id pode chegar mais de uma vez).
create table if not exists public.revenuecat_eventos (
  id          text primary key,
  tipo        text,
  user_id     uuid,
  recebido_em timestamptz not null default now()
);

-- Só o service role (edge function) lê e escreve: RLS ligado, nenhuma policy.
alter table public.revenuecat_eventos enable row level security;
revoke all on public.revenuecat_eventos from anon, authenticated;
