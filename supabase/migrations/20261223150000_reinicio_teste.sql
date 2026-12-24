-- 2026-12-23 — Reinício do teste grátis: 7 dias novos para todas as contas que não pagam,
-- contados do momento em que a pessoa volta ao app (pedido do Erick em 23/12).
--
--   public.teste_reinicios: uma linha por conta que ganhou o reinício.
--     inicio NULL     = ainda não voltou; o prazo não corre
--     inicio definido = voltou; tudo liberado até inicio + 7 dias
--   Quem marca o início é meu_acesso(), que o app chama toda vez que abre ou faz login.
--   Assim vale também para quem nunca saiu da conta, e sem versão nova do app.
--
-- Fora: vitalícios e assinantes (tem_plano_pago) e pagamento vencido (past_due), que já
-- não tinha teste. Contas criadas depois desta migration seguem a regra normal.
-- Idempotente. Desfazer: delete from public.teste_reinicios;

create table if not exists public.teste_reinicios (
  user_id uuid primary key references auth.users(id) on delete cascade,
  liberado_em timestamptz not null default now(),
  inicio timestamptz
);
alter table public.teste_reinicios enable row level security;
-- Sem política de propósito: só as funções abaixo e a service role leem ou gravam.
revoke all on table public.teste_reinicios from public, anon, authenticated;

create or replace function public.teste_ate(uid uuid)
returns timestamptz
language sql stable security definer
set search_path = public, pg_catalog
as $$
  select greatest(
           u.created_at + interval '7 days',
           timestamptz '2026-12-10 16:00:00-03' + interval '7 days',
           (select r.inicio + interval '7 days' from public.teste_reinicios r where r.user_id = u.id)
         )
    from auth.users u
   where u.id = uid
     and (auth.uid() is null or uid = auth.uid())
     and not exists (
       select 1 from public.subscriptions s
        where s.user_id = uid and s.status = 'past_due'
     );
$$;
revoke all on function public.teste_ate(uuid) from public, anon;
grant execute on function public.teste_ate(uuid) to authenticated, service_role;

-- Deixa de ser STABLE: a primeira chamada depois do reinício começa os 7 dias.
create or replace function public.meu_acesso()
returns table (pago boolean, teste_ate timestamptz, pode_gravar boolean)
language plpgsql volatile security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  begin
    update public.teste_reinicios r set inicio = now()
     where r.user_id = v_uid and r.inicio is null
       and not public.tem_plano_pago(v_uid)
       and not exists (select 1 from public.subscriptions s where s.user_id = v_uid and s.status = 'past_due');
  exception when read_only_sql_transaction then
    null; -- cache antigo da API: responde o acesso e começa na próxima abertura
  end;
  return query select public.tem_plano_pago(v_uid), public.teste_ate(v_uid), public.pode_gravar(v_uid);
end;
$$;
revoke all on function public.meu_acesso() from public, anon;
grant execute on function public.meu_acesso() to authenticated;

-- Situação para os e-mails: 'livre' | 'pendente' (7 dias esperando a pessoa entrar) | 'leitura'.
create or replace function public.email_acesso(uid uuid)
returns text
language sql stable security definer
set search_path = public, pg_catalog
as $$
  select case
    when public.pode_gravar(uid) and not exists (select 1 from teste_reinicios r where r.user_id = uid and r.inicio is null) then 'livre'
    when public.tem_plano_pago(uid) then 'livre'
    when exists (select 1 from subscriptions s where s.user_id = uid and s.status = 'past_due') then 'leitura'
    when exists (select 1 from teste_reinicios r where r.user_id = uid and r.inicio is null) then 'pendente'
    else 'leitura' end;
$$;
revoke all on function public.email_acesso(uuid) from public, anon, authenticated;
grant execute on function public.email_acesso(uuid) to service_role;

-- Avisos de fim do teste. Quem ganhou o reinício sai das etapas do cadastro (a data mudou)
-- e recebe reinicio_d5 / reinicio_fim, contados da volta. Quem ainda não voltou não recebe.
create or replace function public.email_teste_candidatos(p_etapa text)
returns table (user_id uuid, email text, teste_ate timestamptz)
language sql stable security definer
set search_path = public, pg_catalog
as $$
  with base as (
    select u.id, u.email, u.created_at, public.teste_ate(u.id) as fim,
           r.user_id is not null as reiniciou, r.inicio
      from auth.users u
      left join teste_reinicios r on r.user_id = u.id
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
           when 'teste_d5' then not reiniciou and created_at >= timestamptz '2026-12-10 16:00:00-03'
                            and now() >= fim - interval '2 days' and now() < fim
           when 'teste_fim' then not reiniciou and now() >= fim and now() < fim + interval '7 days'
           when 'reinicio_d5' then inicio is not null and now() >= fim - interval '2 days' and now() < fim
           when 'reinicio_fim' then inicio is not null and now() >= fim and now() < fim + interval '7 days'
           when 'aviso-teste-2026-12' then not reiniciou and created_at < timestamptz '2026-12-10 16:00:00-03'
                            and now() < fim
           else false
         end
   order by (select max(a.aberto_em) from app_aberturas a where a.user_id = b.id) desc nulls last,
            b.created_at desc;
$$;
revoke all on function public.email_teste_candidatos(text) from public, anon, authenticated;
grant execute on function public.email_teste_candidatos(text) to service_role;

-- Apresentação da Precí: devolve a situação (antes só dizia se era leitura).
drop function if exists public.email_preci_candidatos(int);
create function public.email_preci_candidatos(p_limite int default 1000)
returns table (user_id uuid, email text, estagio text, negocio text, acesso text, ultimo_uso timestamptz)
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
         public.email_acesso(b.id), b.uso
    from base b
   order by (lower(b.email) = 'contato@aplicaiconsultoria.com.br') desc, b.uso desc nulls last
   limit greatest(p_limite, 0);
$$;

revoke all on function public.email_preci_candidatos(int) from public, anon, authenticated;
grant execute on function public.email_preci_candidatos(int) to service_role;

-- O reinício: todas as contas de hoje que não pagam.
insert into public.teste_reinicios (user_id)
select u.id from auth.users u
 where not public.tem_plano_pago(u.id)
   and not exists (select 1 from public.subscriptions s where s.user_id = u.id and s.status = 'past_due')
on conflict (user_id) do nothing;

notify pgrst, 'reload schema';
