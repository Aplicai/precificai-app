-- 2026-12-18 — Rodada 6 (H33): importar vendas do mês no Ranking com IA
-- (edge function `ler-vendas`: foto de anotações, PDF ou planilha XLSX).
--
-- Só acrescenta o tipo 'vendas' ao limite diário de uso da IA:
--   vendas: 10 por conta e 300 no projeto inteiro por dia.
-- Mesma lógica e mesmas permissões de 20261211130000 (ia_uso_reservar, só
-- service role, id da pessoa por parâmetro) e de 20261211120000
-- (ia_uso_devolver, só service role). Cardápio e nota não mudam.
--
-- Idempotente (create or replace). Aplicar ANTES do deploy de ler-vendas:
-- sem ela, ia_uso_reservar devolve false para 'vendas' e a função responde
-- { error: 'limite' } sempre.

CREATE OR REPLACE FUNCTION public.ia_uso_reservar(p_user_id uuid, p_tipo text, p_limite_conta integer, p_limite_projeto integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare
  v_uid      uuid := p_user_id;
  v_projeto  uuid := '00000000-0000-0000-0000-000000000000';
  v_hoje     date := (now() at time zone 'America/Sao_Paulo')::date;
  v_teto_conta   integer;
  v_teto_projeto integer;
  v_lim_conta    integer;
  v_lim_projeto  integer;
  v_ok boolean;
begin
  if v_uid is null or v_uid = v_projeto then
    return false;
  end if;

  v_teto_conta := case p_tipo when 'cardapio' then 5 when 'nota' then 15 when 'vendas' then 10 else 0 end;
  v_teto_projeto := case p_tipo when 'cardapio' then 200 when 'nota' then 500 when 'vendas' then 300 else 0 end;
  v_lim_conta := least(coalesce(p_limite_conta, 0), v_teto_conta);
  v_lim_projeto := least(coalesce(p_limite_projeto, 0), v_teto_projeto);
  if v_lim_conta <= 0 or v_lim_projeto <= 0 then
    return false;
  end if;

  insert into public.ia_uso as u (user_id, tipo, dia, contagem)
  values (v_uid, p_tipo, v_hoje, 1)
  on conflict (user_id, tipo, dia) do update
    set contagem = u.contagem + 1
    where u.contagem < v_lim_conta
  returning true into v_ok;
  if not coalesce(v_ok, false) then
    return false;
  end if;

  v_ok := null;
  insert into public.ia_uso as u (user_id, tipo, dia, contagem)
  values (v_projeto, p_tipo, v_hoje, 1)
  on conflict (user_id, tipo, dia) do update
    set contagem = u.contagem + 1
    where u.contagem < v_lim_projeto
  returning true into v_ok;
  if not coalesce(v_ok, false) then
    update public.ia_uso
       set contagem = greatest(contagem - 1, 0)
     where user_id = v_uid and tipo = p_tipo and dia = v_hoje;
    return false;
  end if;

  return true;
end;
$$;

REVOKE ALL ON FUNCTION public.ia_uso_reservar(uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ia_uso_reservar(uuid, text, integer, integer) TO service_role;

create or replace function public.ia_uso_devolver(p_tipo text, p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_projeto uuid := '00000000-0000-0000-0000-000000000000';
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ok boolean;
begin
  if p_user_id is null or p_user_id = v_projeto or p_tipo is null or p_tipo not in ('cardapio', 'nota', 'vendas') then
    return false;
  end if;

  update public.ia_uso
     set contagem = contagem - 1
   where user_id = p_user_id and tipo = p_tipo and dia = v_hoje and contagem > 0
  returning true into v_ok;
  if not coalesce(v_ok, false) then
    return false;
  end if;

  update public.ia_uso
     set contagem = contagem - 1
   where user_id = v_projeto and tipo = p_tipo and dia = v_hoje and contagem > 0;
  return true;
end;
$$;

revoke all on function public.ia_uso_devolver(text, uuid) from public, anon, authenticated;
grant execute on function public.ia_uso_devolver(text, uuid) to service_role;
