with u as (
  select id, created_at, (created_at at time zone 'America/Sao_Paulo')::date d0
  from auth.users
  where coalesce(is_anonymous,false) = false
    and email not ilike '%precificaiapp.contato%' and email not ilike '%aplicai%'
    and email not ilike '%esali%' and email not ilike '%example.%' and email not ilike '%teste%'
), p as (
  select user_id, min(created_at) primeiro from public.produtos where coalesce(preco_venda,0) > 0 group by 1
), a as (
  select user_id, (aberto_em at time zone 'America/Sao_Paulo')::date dia, plataforma from public.app_aberturas
), base as (
  select u.id, u.d0, u.created_at, p.primeiro,
    exists(select 1 from a where a.user_id=u.id and a.dia = u.d0+1) d1,
    exists(select 1 from a where a.user_id=u.id and a.dia between u.d0+1 and u.d0+7) w1,
    exists(select 1 from a where a.user_id=u.id and a.dia between u.d0+7 and u.d0+13) d7,
    exists(select 1 from public.subscriptions s where s.user_id=u.id and s.status='active' and s.plan <> 'free'
      and (s.origem in ('google_play','app_store') or s.stripe_subscription_id is not null or s.asaas_subscription_id is not null)) pago,
    exists(select 1 from public.subscriptions s where s.user_id=u.id and s.status='active' and s.plan <> 'free') liberado
  from u left join p on p.user_id=u.id
), hoje as (select (now() at time zone 'America/Sao_Paulo')::date h)
select json_build_object(
 'gerado', now(),
 'total', (select count(*) from base),
 'ult7', (select count(*) from base, hoje where d0 > h-7),
 'ult30', (select count(*) from base, hoje where d0 > h-30),
 'ativados', (select count(*) from base where primeiro is not null),
 'ativ_24h', (select count(*) from base where primeiro < created_at + interval '24 hours'),
 'mediana_min', (select round(extract(epoch from percentile_cont(0.5) within group (order by primeiro-created_at))/60) from base where primeiro is not null),
 'd1_elegiveis', (select count(*) from base, hoje where d0 <= h-2),
 'd1', (select count(*) from base, hoje where d0 <= h-2 and d1),
 'w1_elegiveis', (select count(*) from base, hoje where d0 <= h-8),
 'w1', (select count(*) from base, hoje where d0 <= h-8 and w1),
 'd7_elegiveis', (select count(*) from base, hoje where d0 <= h-14),
 'd7', (select count(*) from base, hoje where d0 <= h-14 and d7),
 'pagantes', (select count(*) from base where pago),
 'liberados', (select count(*) from base where liberado and not pago),
 'serie', (select json_agg(x order by dia) from (
    select g::date dia,
      (select count(*) from base where d0=g::date) cadastros,
      (select count(*) from base where (primeiro at time zone 'America/Sao_Paulo')::date=g::date) primeiros_precos,
      (select count(distinct a.user_id) from a join u on u.id=a.user_id where a.dia=g::date) ativos
    from hoje, generate_series(h-29, h, interval '1 day') g) x),
 'semanas', (select json_agg(x order by semana) from (
    select date_trunc('week', d0)::date semana, count(*) cadastros,
      count(*) filter (where primeiro is not null) ativados,
      count(*) filter (where d1) voltaram_d1, count(*) filter (where w1) voltaram_semana
    from base, hoje where d0 > h-84 group by 1) x),
 'plataformas', (select json_agg(x) from (
    select coalesce(a.plataforma,'?') plataforma, count(distinct a.user_id) pessoas
    from a join u on u.id=a.user_id, hoje where a.dia > h-30 group by 1 order by 2 desc) x)
) r;
