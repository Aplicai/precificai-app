-- 2026-12-11 — Revisão de segurança do backend.
--
-- 1. Estoque respeita o modo só leitura: registrar_entrada_estoque,
--    baixar_estoque e estornar_estoque_por_venda são SECURITY DEFINER (passam
--    por cima do RLS) e não conferiam public.pode_gravar. Conta com o teste
--    vencido ainda mexia em materias_primas/embalagens/estoque_movimentos pela
--    API. Corpos idênticos aos do banco (pg_get_functiondef em 11/12), só com
--    a checagem no começo. Mesmo search_path e mesmas permissões.
-- 2. ia_uso_reservar só pela service role: com `authenticated` podendo chamar,
--    qualquer conta gastava o teto diário do PROJETO (200 cardápios / 500
--    notas) chamando direto pela API e travava a leitura com IA para todos.
--    Nova assinatura recebe o id da pessoa (validado pela edge function a
--    partir do JWT), igual a ia_uso_devolver. A antiga é removida.
--    ORDEM DE DEPLOY: aplicar esta migration e, logo em seguida, publicar
--    ler-cardapio e ler-nota. No intervalo a leitura com IA responde erro
--    (falha fechada: não chama o Google, não gasta nada).
-- 3. Defesa em profundidade: o app não grava subscriptions, beta_features nem
--    email_optout (só webhook/edge functions com service role e funções
--    SECURITY DEFINER). O RLS já barrava (só há policy de SELECT); agora o
--    GRANT também.
-- 4. Funções de trigger fora do alcance de anon/authenticated (o EXECUTE só é
--    conferido ao criar o trigger, não ao disparar: os triggers seguem iguais).
--
-- Idempotente: CREATE OR REPLACE / DROP ... IF EXISTS / REVOKE / GRANT.
-- Não altera nenhuma linha.

-- ============================================================
-- 1. Estoque: checagem de só leitura
-- ============================================================
CREATE OR REPLACE FUNCTION public.registrar_entrada_estoque(p_entidade_tipo text, p_entidade_id bigint, p_quantidade numeric, p_custo_unitario numeric, p_motivo text DEFAULT NULL::text, p_origem_tipo text DEFAULT 'recebimento'::text, p_origem_id bigint DEFAULT NULL::bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_saldo_atual NUMERIC;
  v_custo_atual NUMERIC;
  v_novo_saldo NUMERIC;
  v_novo_custo NUMERIC;
  v_mov_id BIGINT;
  v_nome TEXT;
  v_tipo TEXT;
BEGIN
  -- Só leitura (fim do teste / pagamento vencido): mesma regra das policies
  -- pode_gravar_* (20261210120000). O app traduz 42501 na mensagem de assinar.
  IF NOT public.pode_gravar(auth.uid()) THEN
    RAISE EXCEPTION 'somente_leitura' USING ERRCODE = '42501';
  END IF;

  IF p_quantidade IS NULL OR p_quantidade <= 0 THEN
    RAISE EXCEPTION 'Quantidade deve ser positiva (recebido: %)', p_quantidade
      USING ERRCODE = '22023';
  END IF;

  IF p_custo_unitario IS NULL OR p_custo_unitario < 0 THEN
    RAISE EXCEPTION 'Custo unitário inválido (recebido: %)', p_custo_unitario
      USING ERRCODE = '22023';
  END IF;

  IF p_entidade_tipo = 'materia_prima' THEN
    SELECT quantidade_estoque, COALESCE(custo_medio, 0), nome
      INTO v_saldo_atual, v_custo_atual, v_nome
      FROM materias_primas
     WHERE id = p_entidade_id AND user_id = v_user_id;
  ELSIF p_entidade_tipo = 'embalagem' THEN
    SELECT quantidade_estoque, COALESCE(custo_medio, 0), nome
      INTO v_saldo_atual, v_custo_atual, v_nome
      FROM embalagens
     WHERE id = p_entidade_id AND user_id = v_user_id;
  ELSE
    RAISE EXCEPTION 'entidade_tipo inválido: %', p_entidade_tipo
      USING ERRCODE = '22023';
  END IF;

  IF v_nome IS NULL THEN
    RAISE EXCEPTION 'Item não encontrado: % #%', p_entidade_tipo, p_entidade_id
      USING ERRCODE = 'P0002';
  END IF;

  v_saldo_atual := COALESCE(v_saldo_atual, 0);
  v_novo_saldo := v_saldo_atual + p_quantidade;

  -- Ajuste com custo 0: preserva custo_medio (não contamina).
  IF p_origem_tipo = 'ajuste' AND p_custo_unitario = 0 THEN
    v_novo_custo := v_custo_atual;
    v_tipo := 'ajuste';
  ELSE
    -- Custo médio ponderado padrão
    IF v_novo_saldo > 0 THEN
      v_novo_custo := ((v_saldo_atual * v_custo_atual) + (p_quantidade * p_custo_unitario)) / v_novo_saldo;
    ELSE
      v_novo_custo := p_custo_unitario;
    END IF;
    v_tipo := CASE WHEN p_origem_tipo = 'ajuste' THEN 'ajuste' ELSE 'entrada' END;
  END IF;

  IF p_entidade_tipo = 'materia_prima' THEN
    UPDATE materias_primas
       SET quantidade_estoque = v_novo_saldo, custo_medio = v_novo_custo
     WHERE id = p_entidade_id AND user_id = v_user_id;
  ELSE
    UPDATE embalagens
       SET quantidade_estoque = v_novo_saldo, custo_medio = v_novo_custo
     WHERE id = p_entidade_id AND user_id = v_user_id;
  END IF;

  INSERT INTO estoque_movimentos (
    user_id, entidade_tipo, entidade_id, tipo, quantidade,
    custo_unitario, motivo, origem_tipo, origem_id,
    saldo_apos, custo_medio_apos
  ) VALUES (
    v_user_id, p_entidade_tipo, p_entidade_id, v_tipo, p_quantidade,
    p_custo_unitario, p_motivo, p_origem_tipo, p_origem_id,
    v_novo_saldo, v_novo_custo
  ) RETURNING id INTO v_mov_id;

  RETURN v_mov_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.baixar_estoque(p_entidade_tipo text, p_entidade_id bigint, p_quantidade numeric, p_motivo text DEFAULT NULL::text, p_origem_tipo text DEFAULT 'venda'::text, p_origem_id bigint DEFAULT NULL::bigint, p_permitir_negativo boolean DEFAULT false)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_saldo_atual NUMERIC;
  v_custo_atual NUMERIC;
  v_novo_saldo NUMERIC;
  v_mov_id BIGINT;
  v_nome TEXT;
BEGIN
  -- Só leitura (fim do teste / pagamento vencido): mesma regra das policies
  -- pode_gravar_* (20261210120000). O app traduz 42501 na mensagem de assinar.
  IF NOT public.pode_gravar(auth.uid()) THEN
    RAISE EXCEPTION 'somente_leitura' USING ERRCODE = '42501';
  END IF;

  IF p_quantidade IS NULL OR p_quantidade <= 0 THEN
    RAISE EXCEPTION 'Quantidade deve ser positiva (recebido: %)', p_quantidade
      USING ERRCODE = '22023';
  END IF;

  IF p_entidade_tipo = 'materia_prima' THEN
    SELECT quantidade_estoque, COALESCE(custo_medio, 0), nome
      INTO v_saldo_atual, v_custo_atual, v_nome
      FROM materias_primas
     WHERE id = p_entidade_id AND user_id = v_user_id;
  ELSIF p_entidade_tipo = 'embalagem' THEN
    SELECT quantidade_estoque, COALESCE(custo_medio, 0), nome
      INTO v_saldo_atual, v_custo_atual, v_nome
      FROM embalagens
     WHERE id = p_entidade_id AND user_id = v_user_id;
  ELSE
    RAISE EXCEPTION 'entidade_tipo inválido: %', p_entidade_tipo
      USING ERRCODE = '22023';
  END IF;

  IF v_nome IS NULL THEN
    RAISE EXCEPTION 'Item não encontrado: % #%', p_entidade_tipo, p_entidade_id
      USING ERRCODE = 'P0002';
  END IF;

  v_novo_saldo := COALESCE(v_saldo_atual, 0) - p_quantidade;

  IF v_novo_saldo < 0 AND NOT p_permitir_negativo THEN
    RAISE EXCEPTION 'Saldo insuficiente de "%": disponível %, solicitado %',
      v_nome, COALESCE(v_saldo_atual, 0), p_quantidade
      USING ERRCODE = 'P0001';
  END IF;

  IF p_entidade_tipo = 'materia_prima' THEN
    UPDATE materias_primas SET quantidade_estoque = v_novo_saldo
     WHERE id = p_entidade_id AND user_id = v_user_id;
  ELSE
    UPDATE embalagens SET quantidade_estoque = v_novo_saldo
     WHERE id = p_entidade_id AND user_id = v_user_id;
  END IF;

  INSERT INTO estoque_movimentos (
    user_id, entidade_tipo, entidade_id, tipo, quantidade,
    custo_unitario, motivo, origem_tipo, origem_id,
    saldo_apos, custo_medio_apos
  ) VALUES (
    v_user_id, p_entidade_tipo, p_entidade_id, 'saida', p_quantidade,
    v_custo_atual, p_motivo, p_origem_tipo, p_origem_id,
    v_novo_saldo, v_custo_atual
  ) RETURNING id INTO v_mov_id;

  RETURN v_mov_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.estornar_estoque_por_venda(p_venda_id bigint)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_count INTEGER := 0;
  v_mov RECORD;
BEGIN
  -- Só leitura (fim do teste / pagamento vencido): mesma regra das policies
  -- pode_gravar_* (20261210120000). O app traduz 42501 na mensagem de assinar.
  IF NOT public.pode_gravar(auth.uid()) THEN
    RAISE EXCEPTION 'somente_leitura' USING ERRCODE = '42501';
  END IF;

  IF p_venda_id IS NULL THEN
    RAISE EXCEPTION 'ID da venda não informado';
  END IF;

  FOR v_mov IN
    SELECT id, entidade_tipo, entidade_id, quantidade
      FROM estoque_movimentos
     WHERE user_id = v_user_id
       AND origem_tipo = 'venda'
       AND origem_id = p_venda_id
       AND tipo = 'saida'
  LOOP
    -- Reverte como entrada com custo 0 + origem_tipo='estorno' (preserva custo_medio).
    PERFORM registrar_entrada_estoque(
      v_mov.entidade_tipo,
      v_mov.entidade_id,
      v_mov.quantidade,
      0,
      'Estorno venda #' || p_venda_id,
      'estorno',
      p_venda_id
    );

    -- Marca o movimento original como estornado pra evitar dupla reversão
    UPDATE estoque_movimentos
       SET origem_tipo = 'venda_estornada'
     WHERE id = v_mov.id;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_entrada_estoque(text, bigint, numeric, numeric, text, text, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_entrada_estoque(text, bigint, numeric, numeric, text, text, bigint) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.baixar_estoque(text, bigint, numeric, text, text, bigint, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.baixar_estoque(text, bigint, numeric, text, text, bigint, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.estornar_estoque_por_venda(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estornar_estoque_por_venda(bigint) TO authenticated, service_role;

-- ============================================================
-- 2. ia_uso_reservar: só service role, com o id da pessoa
-- ============================================================
-- Mesma lógica de 20261211120000 (tetos fixos, pessoa antes do projeto,
-- devolve a unidade da pessoa se o projeto estiver cheio). Muda só a origem do
-- id: parâmetro em vez de auth.uid().
DROP FUNCTION IF EXISTS public.ia_uso_reservar(text, integer, integer);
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

REVOKE ALL ON FUNCTION public.ia_uso_reservar(uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ia_uso_reservar(uuid, text, integer, integer) TO service_role;

-- ============================================================
-- 3. Tabelas que o app só lê
-- ============================================================
REVOKE INSERT, UPDATE, DELETE ON TABLE public.subscriptions FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.beta_features FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.email_optout FROM anon, authenticated;

-- ============================================================
-- 4. Funções de trigger
-- ============================================================
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.limite_plano_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.feedback_force_email() FROM PUBLIC, anon, authenticated;
