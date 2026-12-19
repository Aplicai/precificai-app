-- Segurança: referência a item de OUTRA conta (auditoria de segurança 18/12/2026, item 4b).
--
-- Problema: a checagem de FK ignora o RLS. Uma conta conseguia gravar uma
-- linha DELA (produto_ingredientes etc.) apontando para o id (BIGINT
-- sequencial) do insumo de OUTRA conta. No app não aparece (a leitura passa
-- pelo RLS), mas public.email_dados (SECURITY DEFINER) seguia essa FK e punha
-- o nome do insumo da outra pessoa no e-mail da régua.
--
-- (a) email_dados: só insumos e ligações da própria conta.
-- (b) Trigger BEFORE INSERT OR UPDATE nas tabelas de ligação: o item
--     referenciado tem de ser da mesma user_id da linha; senão, exceção
--     (SQLSTATE 42501). Só confere a coluna que mudou (UPDATE de quantidade
--     numa ligação antiga não quebra) e só cria o trigger em tabela/coluna que
--     existir neste banco (o schema base foi criado fora das migrations).
--
-- Idempotente: create or replace + drop trigger if exists.
--
-- ANTES DE APLICAR, rode a consulta de verificação (só leitura) que está no
-- fim deste arquivo, comentada. Linhas cruzadas que já existem NÃO são
-- apagadas nem bloqueiam a migration; elas só passam a falhar se alguém
-- trocar a referência delas.

-- ============================================================
-- (a) email_dados filtrando o dono
-- ============================================================
create or replace function public.email_dados(uid uuid)
returns jsonb
language sql stable security definer
set search_path = public, pg_catalog
as $$
  select jsonb_build_object(
    'negocio', (select nullif(trim(nome_negocio), '') from perfil where user_id = uid limit 1),
    'segmento', (select nullif(trim(segmento), '') from perfil where user_id = uid limit 1),
    'insumos', (select count(*) from materias_primas where user_id = uid),
    'insumos_com_preco', (select count(*) from materias_primas where user_id = uid and coalesce(preco_por_kg, 0) > 0),
    'produtos', (select count(*) from produtos where user_id = uid),
    'produtos_com_preco', (select count(*) from produtos where user_id = uid and coalesce(preco_venda, 0) > 0),
    -- Produto sem preço com mais ingredientes (no kit, o "carro-chefe" do segmento).
    'produto_foco', (
      select jsonb_build_object(
        'nome', p.nome,
        'ingredientes', (select count(*) from produto_ingredientes pi where pi.produto_id = p.id and pi.user_id = uid),
        'ingredientes_sem_preco', (select count(*) from produto_ingredientes pi
                                     join materias_primas m on m.id = pi.materia_prima_id
                                    where pi.produto_id = p.id and pi.user_id = uid and m.user_id = uid
                                      and coalesce(m.preco_por_kg, 0) = 0),
        'exemplos', (select coalesce(jsonb_agg(t.nome), '[]') from (
                       select m.nome from produto_ingredientes pi
                         join materias_primas m on m.id = pi.materia_prima_id
                        where pi.produto_id = p.id and pi.user_id = uid and m.user_id = uid
                          and coalesce(m.preco_por_kg, 0) = 0
                        order by pi.quantidade_utilizada desc nulls last limit 3) t)
      )
      from produtos p
      where p.user_id = uid and coalesce(p.preco_venda, 0) = 0
      order by (select count(*) from produto_ingredientes pi where pi.produto_id = p.id and pi.user_id = uid) desc, p.id
      limit 1
    ),
    'insumos_recentes', (select coalesce(jsonb_agg(t.nome), '[]') from (
        select nome from materias_primas
         where user_id = uid and coalesce(preco_por_kg, 0) > 0
         order by coalesce(updated_at, created_at) desc nulls last limit 3) t),
    'produtos_sem_preco', (select coalesce(jsonb_agg(t.nome), '[]') from (
        select nome from produtos
         where user_id = uid and coalesce(preco_venda, 0) = 0
         order by coalesce(updated_at, created_at) desc nulls last limit 3) t),
    'ultimo_produto', (select jsonb_build_object('nome', nome, 'preco', preco_venda) from produtos
         where user_id = uid and coalesce(preco_venda, 0) > 0
         order by coalesce(updated_at, created_at) desc nulls last limit 1),
    'dias_sem_atualizar_precos', (
      select floor(extract(epoch from (now() - greatest(
        (select max(data) from historico_precos where user_id = uid),
        (select max(coalesce(updated_at, created_at)) from materias_primas where user_id = uid and coalesce(preco_por_kg, 0) > 0)
      ))) / 86400)::int)
  );
$$;

revoke all on function public.email_dados(uuid) from public, anon, authenticated;
grant execute on function public.email_dados(uuid) to service_role;

-- ============================================================
-- (b1) Trigger genérico: pares (coluna, tabela referenciada) em TG_ARGV
-- ============================================================
create or replace function public.conferir_dono_ligacao()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  i int := 0;
  col text;
  tab text;
  novo jsonb := to_jsonb(NEW);
  velho jsonb := case when TG_OP = 'UPDATE' then to_jsonb(OLD) else null end;
  v_id bigint;
  ok boolean;
begin
  while i + 1 < TG_NARGS loop
    col := TG_ARGV[i];
    tab := TG_ARGV[i + 1];
    i := i + 2;
    if (novo ->> col) is null then
      continue;
    end if;
    -- UPDATE que não mexe na referência nem no dono: nada a conferir.
    if TG_OP = 'UPDATE'
       and (velho ->> col) is not distinct from (novo ->> col)
       and (velho ->> 'user_id') is not distinct from (novo ->> 'user_id') then
      continue;
    end if;
    v_id := (novo ->> col)::bigint;
    execute format('select exists (select 1 from public.%I where id = $1 and user_id = $2)', tab)
      into ok
      using v_id, (novo ->> 'user_id')::uuid;
    if not ok then
      raise exception 'referencia_de_outra_conta: %.% = % não pertence a esta conta', TG_TABLE_NAME, col, v_id
        using errcode = '42501';
    end if;
  end loop;
  return NEW;
end;
$$;

-- ============================================================
-- (b2) Itens de delivery (tipo + item_id, sem FK)
-- ============================================================
-- tipos: src/utils/combosCusto.js. Tipo desconhecido passa (o app não
-- resolve, então não vaza nada).
create or replace function public.conferir_dono_item_delivery()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  tab text;
  ok boolean;
begin
  if TG_OP = 'UPDATE'
     and NEW.tipo is not distinct from OLD.tipo
     and NEW.item_id is not distinct from OLD.item_id
     and NEW.user_id is not distinct from OLD.user_id then
    return NEW;
  end if;
  tab := case NEW.tipo
    when 'produto' then 'produtos'
    when 'delivery_produto' then 'delivery_produtos'
    when 'materia_prima' then 'materias_primas'
    when 'embalagem' then 'embalagens'
    when 'preparo' then 'preparos'
    when 'adicional' then 'delivery_adicionais'
    else null
  end;
  if tab is null or NEW.item_id is null or to_regclass('public.' || tab) is null then
    return NEW;
  end if;
  execute format('select exists (select 1 from public.%I where id = $1 and user_id = $2)', tab)
    into ok
    using NEW.item_id, NEW.user_id;
  if not ok then
    raise exception 'referencia_de_outra_conta: %.item_id = % (%) não pertence a esta conta', TG_TABLE_NAME, NEW.item_id, NEW.tipo
      using errcode = '42501';
  end if;
  return NEW;
end;
$$;

revoke execute on function public.conferir_dono_ligacao() from public, anon, authenticated;
revoke execute on function public.conferir_dono_item_delivery() from public, anon, authenticated;

-- ============================================================
-- (b3) Liga os triggers onde tabela e coluna existem
-- ============================================================
do $$
declare
  -- tabela, coluna, tabela referenciada
  pares text[][] := array[
    ['produto_ingredientes',       'produto_id',            'produtos'],
    ['produto_ingredientes',       'materia_prima_id',      'materias_primas'],
    ['produto_embalagens',         'produto_id',            'produtos'],
    ['produto_embalagens',         'embalagem_id',          'embalagens'],
    ['produto_preparos',           'produto_id',            'produtos'],
    ['produto_preparos',           'preparo_id',            'preparos'],
    ['preparo_ingredientes',       'preparo_id',            'preparos'],
    ['preparo_ingredientes',       'materia_prima_id',      'materias_primas'],
    ['preparo_embalagens',         'preparo_id',            'preparos'],
    ['preparo_embalagens',         'embalagem_id',          'embalagens'],
    ['preparo_subpreparos',        'preparo_id',            'preparos'],
    ['preparo_subpreparos',        'sub_preparo_id',        'preparos'],
    ['produto_preco_delivery',     'produto_id',            'produtos'],
    ['produto_preco_delivery',     'plataforma_id',         'delivery_config'],
    ['embalagem_categoria_padrao', 'embalagem_id',          'embalagens'],
    ['embalagem_categoria_padrao', 'categoria_id',          'categorias_produtos'],
    ['produtos',                   'embalagem_delivery_id', 'embalagens'],
    ['vendas',                     'produto_id',            'produtos'],
    ['vendas_combos',              'combo_id',              'delivery_combos'],
    ['delivery_combo_itens',       'combo_id',              'delivery_combos'],
    ['delivery_produto_itens',     'delivery_produto_id',   'delivery_produtos']
  ];
  tabelas text[] := array[]::text[];
  t text;
  args text;
  k int;
begin
  for k in 1 .. array_length(pares, 1) loop
    if not (pares[k][1] = any (tabelas)) then
      tabelas := tabelas || pares[k][1];
    end if;
  end loop;

  foreach t in array tabelas loop
    if to_regclass('public.' || t) is null then
      raise notice 'conferir_dono: tabela % não existe, pulada', t;
      continue;
    end if;
    args := '';
    for k in 1 .. array_length(pares, 1) loop
      if pares[k][1] = t
         and to_regclass('public.' || pares[k][3]) is not null
         and exists (select 1 from information_schema.columns
                      where table_schema = 'public' and table_name = t and column_name = pares[k][2])
         and exists (select 1 from information_schema.columns
                      where table_schema = 'public' and table_name = pares[k][3] and column_name = 'user_id') then
        args := args || case when args = '' then '' else ', ' end
                     || quote_literal(pares[k][2]) || ', ' || quote_literal(pares[k][3]);
      end if;
    end loop;
    execute format('drop trigger if exists conferir_dono on public.%I', t);
    if args <> '' and exists (select 1 from information_schema.columns
                               where table_schema = 'public' and table_name = t and column_name = 'user_id') then
      execute format(
        'create trigger conferir_dono before insert or update on public.%I for each row execute function public.conferir_dono_ligacao(%s)',
        t, args);
    end if;
  end loop;

  -- Itens de delivery (polimórficos)
  foreach t in array array['delivery_combo_itens', 'delivery_produto_itens'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format('drop trigger if exists conferir_dono_item on public.%I', t);
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'tipo')
       and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'item_id') then
      execute format(
        'create trigger conferir_dono_item before insert or update on public.%I for each row execute function public.conferir_dono_item_delivery()',
        t);
    end if;
  end loop;
end;
$$;

-- ============================================================
-- Consulta de verificação (SÓ LEITURA) — rodar ANTES de aplicar
-- ============================================================
-- Conta ligações que já apontam para item de outra conta. Esperado: 0 em
-- todas. Se der > 0, investigar antes (é tentativa de ataque ou bug de
-- cópia de dados). preparo_subpreparos fica numa consulta à parte porque a
-- tabela pode não existir.
--
-- select 'produto_ingredientes.materia_prima_id' as ligacao, count(*) from produto_ingredientes x join materias_primas r on r.id = x.materia_prima_id where r.user_id <> x.user_id
-- union all select 'produto_ingredientes.produto_id', count(*) from produto_ingredientes x join produtos r on r.id = x.produto_id where r.user_id <> x.user_id
-- union all select 'produto_embalagens.embalagem_id', count(*) from produto_embalagens x join embalagens r on r.id = x.embalagem_id where r.user_id <> x.user_id
-- union all select 'produto_embalagens.produto_id', count(*) from produto_embalagens x join produtos r on r.id = x.produto_id where r.user_id <> x.user_id
-- union all select 'produto_preparos.preparo_id', count(*) from produto_preparos x join preparos r on r.id = x.preparo_id where r.user_id <> x.user_id
-- union all select 'produto_preparos.produto_id', count(*) from produto_preparos x join produtos r on r.id = x.produto_id where r.user_id <> x.user_id
-- union all select 'preparo_ingredientes.materia_prima_id', count(*) from preparo_ingredientes x join materias_primas r on r.id = x.materia_prima_id where r.user_id <> x.user_id
-- union all select 'preparo_ingredientes.preparo_id', count(*) from preparo_ingredientes x join preparos r on r.id = x.preparo_id where r.user_id <> x.user_id
-- union all select 'preparo_embalagens.embalagem_id', count(*) from preparo_embalagens x join embalagens r on r.id = x.embalagem_id where r.user_id <> x.user_id
-- union all select 'preparo_embalagens.preparo_id', count(*) from preparo_embalagens x join preparos r on r.id = x.preparo_id where r.user_id <> x.user_id
-- union all select 'produto_preco_delivery.produto_id', count(*) from produto_preco_delivery x join produtos r on r.id = x.produto_id where r.user_id <> x.user_id
-- union all select 'produto_preco_delivery.plataforma_id', count(*) from produto_preco_delivery x join delivery_config r on r.id = x.plataforma_id where r.user_id <> x.user_id
-- union all select 'embalagem_categoria_padrao.embalagem_id', count(*) from embalagem_categoria_padrao x join embalagens r on r.id = x.embalagem_id where r.user_id <> x.user_id
-- union all select 'embalagem_categoria_padrao.categoria_id', count(*) from embalagem_categoria_padrao x join categorias_produtos r on r.id = x.categoria_id where r.user_id <> x.user_id
-- union all select 'produtos.embalagem_delivery_id', count(*) from produtos x join embalagens r on r.id = x.embalagem_delivery_id where r.user_id <> x.user_id
-- union all select 'vendas.produto_id', count(*) from vendas x join produtos r on r.id = x.produto_id where r.user_id <> x.user_id
-- union all select 'vendas_combos.combo_id', count(*) from vendas_combos x join delivery_combos r on r.id = x.combo_id where r.user_id <> x.user_id
-- union all select 'delivery_combo_itens.combo_id', count(*) from delivery_combo_itens x join delivery_combos r on r.id = x.combo_id where r.user_id <> x.user_id
-- union all select 'delivery_produto_itens.delivery_produto_id', count(*) from delivery_produto_itens x join delivery_produtos r on r.id = x.delivery_produto_id where r.user_id <> x.user_id
-- union all select 'delivery_*_itens.item_id (tipo)', count(*) from (
--     select user_id, tipo, item_id from delivery_combo_itens union all select user_id, tipo, item_id from delivery_produto_itens) x
--   where (x.tipo = 'produto'          and exists (select 1 from produtos r          where r.id = x.item_id and r.user_id <> x.user_id))
--      or (x.tipo = 'delivery_produto' and exists (select 1 from delivery_produtos r where r.id = x.item_id and r.user_id <> x.user_id))
--      or (x.tipo = 'materia_prima'    and exists (select 1 from materias_primas r   where r.id = x.item_id and r.user_id <> x.user_id))
--      or (x.tipo = 'embalagem'        and exists (select 1 from embalagens r        where r.id = x.item_id and r.user_id <> x.user_id))
--      or (x.tipo = 'preparo'          and exists (select 1 from preparos r          where r.id = x.item_id and r.user_id <> x.user_id))
--      or (x.tipo = 'adicional'        and exists (select 1 from delivery_adicionais r where r.id = x.item_id and r.user_id <> x.user_id));
--
-- select 'preparo_subpreparos' as ligacao, count(*) from preparo_subpreparos x
--   join preparos r on r.id in (x.preparo_id, x.sub_preparo_id) where r.user_id <> x.user_id;
--
-- Depois de aplicar, conferir os triggers criados:
-- select event_object_table, trigger_name, action_statement from information_schema.triggers
--  where trigger_name in ('conferir_dono', 'conferir_dono_item') order by 1;
