-- Reforço de segurança (checkup pré-lançamento 21/12/2026, itens 5 e 6).
-- O RLS já bloqueava; isto só tira permissões de tabela que o cliente não usa.
-- Aplicada em produção em 21/12/2026 com OK do Erick.

-- Tabelas internas de e-mail/lembrete: só service_role.
revoke all on table public.email_config, public.email_envios, public.email_eventos, public.confirmacao_lembretes
  from anon, authenticated;

-- feedback e account_deletion_requests: o app (logado) só insere e lê os próprios.
revoke all on table public.feedback, public.account_deletion_requests from anon;
revoke update, delete, truncate, references, trigger on table public.feedback, public.account_deletion_requests
  from authenticated;

-- search_path fixo.
alter function public.set_updated_at() set search_path = public, pg_catalog;
alter function public.email_regua_fase(integer) set search_path = public, pg_catalog;
alter function public.email_regua_motivo(integer, date, numeric, date, date, boolean) set search_path = public, pg_catalog;
