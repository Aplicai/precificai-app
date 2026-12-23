-- 2026-12-23 — Campanha de apresentação da Precí, em levas (função email-ciclo-vida, preci.ts).
--
-- Uma vez por pessoa. Ordem: quem usou o app mais recentemente primeiro. Só aditivo: duas
-- funções de leitura e uma chave que nasce DESLIGADA. Ligar (só com OK do Erick):
--   update public.email_config set valor = 'true' where chave = 'preci_ativa';
-- O envio roda às 11h de dia útil: 15, 25, 40 e depois 50 por dia, com freio automático
-- (qualquer spam, >5% de devolução ou >8% de saída desligam a chave).

insert into public.email_config (chave, valor) values ('preci_ativa', 'false')
on conflict (chave) do nothing;

create or replace function public.email_preci_candidatos(p_limite int default 1000)
returns table (user_id uuid, email text, estagio text, negocio text, leitura boolean, ultimo_uso timestamptz)
language sql stable security definer
set search_path = public, pg_catalog
as $$
  with base as (
    select u.id, u.email,
      greatest(u.last_sign_in_at, u.created_at,
        (select max(a.aberto_em) from app_aberturas a where a.user_id = u.id)) as uso
    from auth.users u
    where u.email_confirmed_at is not null
      and u.email is not null
      and u.email !~* '(teste|e2e|exemplo|\.test$)'
      -- Equipe e contas de teste fora; contato@aplicai… entra de propósito (o Erick confere por ela).
      and (u.email !~* '(erick|aplicai|precificai|esali)' or lower(u.email) = 'contato@aplicaiconsultoria.com.br')
      and lower(u.email) <> 'felipecvasconcelos22@gmail.com'
      -- Quem ainda está nos primeiros dias conhece a Precí pelo d1.
      and u.created_at < now() - interval '7 days'
      and not exists (select 1 from email_optout o where o.user_id = u.id)
      and not exists (select 1 from email_eventos v where v.user_id = u.id and v.tipo in ('bounced', 'complained'))
      and not exists (select 1 from email_envios e where e.user_id = u.id and e.campanha = 'apresenta-preci')
      -- No máximo 1 e-mail por semana, somando tudo.
      and not exists (select 1 from email_envios e where e.user_id = u.id
                       and e.dia > (now() at time zone 'America/Sao_Paulo')::date - 7)
  )
  select b.id, b.email, public.email_estagio(b.id),
         (select nullif(trim(nome_negocio), '') from perfil where user_id = b.id limit 1),
         not public.pode_gravar(b.id), b.uso
    from base b
   order by (lower(b.email) = 'contato@aplicaiconsultoria.com.br') desc, b.uso desc nulls last
   limit greatest(p_limite, 0);
$$;

create or replace function public.email_preci_painel()
returns jsonb
language sql stable security definer
set search_path = public, pg_catalog
as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  e as (select * from email_envios where campanha = 'apresenta-preci'),
  ev as (select distinct e.user_id, v.tipo from e join email_eventos v on v.resend_id = e.resend_id)
  select jsonb_build_object(
    'enviados', (select count(*) from e),
    'dias_enviados', (select count(distinct dia) from e),
    'ja_saiu_hoje', exists (select 1 from e, hoje where e.dia = hoje.d),
    'total_hoje', (select count(*) from email_envios x, hoje where x.dia = hoje.d),
    'devolvidos', (select count(*) from ev where tipo = 'bounced'),
    'spam', (select count(*) from ev where tipo = 'complained'),
    'abriram', (select count(*) from ev where tipo = 'opened'),
    'clicaram', (select count(*) from ev where tipo = 'clicked'),
    -- Saiu por vontade própria (devolução e spam também entram no optout, mas contam à parte).
    'sairam', (select count(*) from e join email_optout o on o.user_id = e.user_id and o.criado_em > e.enviado_em
                where not exists (select 1 from ev where ev.user_id = e.user_id and ev.tipo in ('bounced', 'complained')))
  );
$$;

revoke all on function public.email_preci_candidatos(int) from public, anon, authenticated;
revoke all on function public.email_preci_painel() from public, anon, authenticated;
grant execute on function public.email_preci_candidatos(int) to service_role;
grant execute on function public.email_preci_painel() to service_role;
