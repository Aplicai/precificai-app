-- 2026-12-23 — Reserva diária para a confirmação de cadastro (pedido do Erick).
--
-- Confirmação de cadastro e troca de senha saem pela mesma conta do Resend que as
-- campanhas. Se as campanhas gastarem o limite do dia, quem se cadastra não confirma.
-- Todos os envios que podem esperar perguntam email_cota_restante() antes de sair:
--   limite_diario - reserva_diaria - já enviados hoje - cadastros de hoje
-- Assim sobram sempre `reserva_diaria` e-mails ALÉM dos cadastros que já chegaram.
-- O dia é UTC, como a cota do Resend (vira às 21h de Brasília).
--
-- Plano pago no Resend: update public.email_config set valor = '1000' where chave = 'limite_diario';

insert into public.email_config (chave, valor) values ('limite_diario', '100'), ('reserva_diaria', '10')
on conflict (chave) do nothing;

create or replace function public.email_cota_restante()
returns integer
language sql stable security definer
set search_path = public, pg_catalog
as $$
  with dia as (select date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' as inicio)
  select greatest(0,
      coalesce((select (valor #>> '{}')::int from email_config where chave = 'limite_diario'), 100)
    - coalesce((select (valor #>> '{}')::int from email_config where chave = 'reserva_diaria'), 10)
    - (select count(*) from email_envios e, dia where e.enviado_em >= dia.inicio)
    - (select count(*) from auth.users u, dia where u.created_at >= dia.inicio)
  )::int;
$$;
revoke all on function public.email_cota_restante() from public, anon, authenticated;
grant execute on function public.email_cota_restante() to service_role;
