-- 2026-12-10 — Jornada de missões do novo onboarding (contrato v2).
--
-- Progresso por conta, no banco (não no aparelho): quem troca de aparelho
-- continua de onde parou. Uma linha por missão:
--   'entrada' (1º preço), 'tres_precos', 'conferir_precos', 'delivery',
--   'negocio_whatsapp', 'lista_compras'.
-- concluida_em null = começou e não terminou (ex.: 'entrada' guarda em `dados`
-- a fase e o estado da 1ª entrada). `dados` também guarda se o confete já foi
-- mostrado (uma vez por missão, em qualquer aparelho).
--
-- Fica FORA da lista de tabelas só leitura do teste grátis
-- (20261210120000_teste_gratis.sql): registrar progresso é inofensivo.
-- Idempotente: pode rodar de novo sem erro.

create table if not exists public.jornada_missoes (
  user_id       uuid not null references auth.users(id) on delete cascade,
  missao        text not null,
  concluida_em  timestamptz,
  dados         jsonb,
  atualizado_em timestamptz default now(),
  primary key (user_id, missao)
);

alter table public.jornada_missoes enable row level security;

drop policy if exists jornada_missoes_select on public.jornada_missoes;
create policy jornada_missoes_select on public.jornada_missoes
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists jornada_missoes_insert on public.jornada_missoes;
create policy jornada_missoes_insert on public.jornada_missoes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists jornada_missoes_update on public.jornada_missoes;
create policy jornada_missoes_update on public.jornada_missoes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists jornada_missoes_delete on public.jornada_missoes;
create policy jornada_missoes_delete on public.jornada_missoes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.jornada_missoes from anon;
grant select, insert, update, delete on table public.jornada_missoes to authenticated;
