-- 2026-12-10 — E-mails do teste grátis de 7 dias (função email-teste).
--
--   teste_d5  → faltam 2 dias (só cadastros feitos DEPOIS do lançamento: quem já
--               tinha conta recebe o aviso da mudança, que já diz a data)
--   teste_fim → o teste acabou: conta só leitura, dados salvos, assine
--   aviso-teste-2026-12 → campanha única para quem já tinha conta antes do
--               lançamento (enviada à mão, com simulação antes)
-- Fora: quem paga, e-mail não confirmado, contas internas/de teste e quem pediu
-- para não receber e-mails (email_optout). Cada etapa uma vez por pessoa
-- (email_envios, unique user_id + campanha).
-- Depende de 20261210120000_teste_gratis.sql (teste_ate / tem_plano_pago).

create or replace function public.email_teste_candidatos(p_etapa text)
returns table (user_id uuid, email text, teste_ate timestamptz)
language sql stable security definer
set search_path = public, pg_catalog
as $$
  with base as (
    select u.id, u.email, u.created_at, public.teste_ate(u.id) as fim
      from auth.users u
     where u.email is not null
       and u.email_confirmed_at is not null
       and u.email !~* '(teste|e2e|exemplo|\.test$|erick|aplicai|precificai|esali)'
       and not public.tem_plano_pago(u.id)
       and not exists (select 1 from email_optout o where o.user_id = u.id)
       and not exists (select 1 from email_envios e where e.user_id = u.id and e.campanha = p_etapa)
  )
  select id, email, fim
    from base b
   where case p_etapa
           when 'teste_d5' then created_at >= timestamptz '2026-12-10 16:00:00-03'
                            and now() >= fim - interval '2 days' and now() < fim
           when 'teste_fim' then now() >= fim and now() < fim + interval '7 days'
           when 'aviso-teste-2026-12' then created_at < timestamptz '2026-12-10 16:00:00-03'
                            and now() < fim
           else false
         end
   -- Quem usou o app mais recentemente primeiro (a fila respeita o limite diário do Resend).
   order by (select max(a.aberto_em) from app_aberturas a where a.user_id = b.id) desc nulls last,
            b.created_at desc;
$$;
revoke all on function public.email_teste_candidatos(text) from public, anon, authenticated;
grant execute on function public.email_teste_candidatos(text) to service_role;

-- De hora em hora no minuto 47 (longe do :07 do email-ciclo-vida e do :37 do
-- lembrete-confirmacao). Só envia d5 e fim; a campanha de aviso é manual.
select cron.schedule(
  'email-teste-hora',
  '47 * * * *',
  $job$
  select net.http_post(
    url := 'https://lwznqpxzmqptrpbifvka.supabase.co/functions/v1/email-teste',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'email_cron_secret')
    ),
    body := '{"automatico": true}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);
