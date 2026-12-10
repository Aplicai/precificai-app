-- 2026-12-11 — Subir cardápio e nota fiscal com IA (edge functions
-- `ler-cardapio` e `ler-nota`). Contrato: docs/ia-importar/contrato.md
--
-- Limite diário de uso da IA (Gemini), por tipo de leitura:
--   cardapio: 5 por conta e 200 no projeto inteiro por dia;
--   nota:    15 por conta e 500 no projeto inteiro por dia.
-- O dia vira à meia-noite de Brasília. O projeto inteiro é a linha do UUID
-- zero. Contado de forma atômica ANTES de chamar o Google.
--
-- A função usa auth.uid() (a edge function chama com o JWT da pessoa). Como
-- `authenticated` pode chamar direto, os limites recebidos só podem BAIXAR os
-- tetos fixos abaixo: quem chamar direto só gasta a própria cota (e no máximo
-- o mesmo tanto da cota do projeto). Tabela só da função: RLS ligado, sem
-- política para o app. Nada além do contador é guardado. ia_uso_devolver
-- (fim do arquivo, só service role) devolve a unidade quando o Google falha.
--
-- Idempotente (pode rodar de novo). Mesmo padrão de montar_receita_reservar
-- (20261021120000).

create table if not exists public.ia_uso (
  user_id  uuid    not null,
  tipo     text    not null,
  dia      date    not null,
  contagem integer not null default 0,
  primary key (user_id, tipo, dia)
);
alter table public.ia_uso enable row level security;
revoke all on table public.ia_uso from anon, authenticated;

-- true = pode ler mais um arquivo agora (e já conta); false = passou do limite
-- (ou tipo desconhecido, ou sem login). Conta primeiro a pessoa; o projeto só
-- conta quem ainda tem cota. Se o projeto estiver cheio, devolve a unidade da
-- pessoa (tudo na mesma transação). Upserts únicos: chamadas juntas não furam
-- o limite.
create or replace function public.ia_uso_reservar(p_tipo text, p_limite_conta integer, p_limite_projeto integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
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

  v_teto_conta := case p_tipo when 'cardapio' then 5 when 'nota' then 15 else 0 end;
  v_teto_projeto := case p_tipo when 'cardapio' then 200 when 'nota' then 500 else 0 end;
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

revoke all on function public.ia_uso_reservar(text, integer, integer) from public, anon;
grant execute on function public.ia_uso_reservar(text, integer, integer) to authenticated;

-- Devolve a unidade reservada hoje quando o Google falhou em todas as
-- tentativas (5xx, 429, prazo, rede): a pessoa não recebeu nada. Tira 1 da
-- linha da pessoa e 1 da do projeto, nunca abaixo de 0; só mexe no projeto
-- se havia o que devolver na pessoa.
-- SÓ a service role chama (com o id da pessoa já validado pela edge
-- function). Se `authenticated` pudesse chamar, bastaria ler o arquivo com
-- sucesso e depois devolver a cota direto pela API: uso sem limite.
drop function if exists public.ia_uso_devolver(text);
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
  if p_user_id is null or p_user_id = v_projeto or p_tipo is null or p_tipo not in ('cardapio', 'nota') then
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
