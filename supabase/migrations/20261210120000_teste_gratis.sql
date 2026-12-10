-- 2026-12-10 — TESTE GRÁTIS DE 7 DIAS + MODO SÓ LEITURA (fim do plano Grátis).
--
-- Antes: plano Grátis = 5 produtos / 5 combos + recursos Pro bloqueados. Quase
-- ninguém passava de 5 produtos (12 de 109 contas ativadas), então quase ninguém
-- pagava (1 pagante em 363 contas).
-- Agora:
--   - Do cadastro até +7 dias: tudo liberado (como Pro), sem cartão.
--   - Depois: SÓ LEITURA até assinar. Vê tudo, apaga o que quiser, mas não
--     cria nem edita. Os dados nunca são apagados.
--   - Contas que já existiam ganham 7 dias a partir do LANÇAMENTO.
--   - Pagamento vencido (past_due com validade passada) também cai no só
--     leitura, porque tem_plano_pago já devolve false nesse caso.
--
-- Uma regra só, espelhada no app (src/utils/acesso.js + usePlan):
--   public.teste_ate(uid)   = greatest(cadastro, LANÇAMENTO) + 7 dias
--   public.pode_gravar(uid) = tem_plano_pago(uid) OR now() < teste_ate(uid)
--   public.meu_acesso()     = o que o app precisa saber (sem duplicar a data)
-- tem_plano_pago continua significando "paga" (e-mails e relatórios usam).
--
-- LANÇAMENTO: data do deploy. Ajustar a constante em teste_ate se o deploy
-- mudar de dia.
--
-- Idempotente: CREATE OR REPLACE / DROP ... IF EXISTS antes de cada CREATE.
-- Não altera nenhuma linha.

-- ============================================================
-- 1. Fim do teste
-- ============================================================
CREATE OR REPLACE FUNCTION public.teste_ate(uid uuid)
RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT greatest(u.created_at, timestamptz '2026-12-11 00:00:00-03') + interval '7 days'
    FROM auth.users u
   WHERE u.id = uid
     AND (auth.uid() IS NULL OR uid = auth.uid());
$$;
REVOKE ALL ON FUNCTION public.teste_ate(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.teste_ate(uuid) TO authenticated, service_role;

-- ============================================================
-- 2. Pode gravar = paga OU está no teste
-- ============================================================
CREATE OR REPLACE FUNCTION public.pode_gravar(uid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT public.tem_plano_pago(uid)
      OR coalesce(now() < public.teste_ate(uid), false);
$$;
REVOKE ALL ON FUNCTION public.pode_gravar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pode_gravar(uuid) TO authenticated, service_role;

-- O que o app lê no syncPlanFromServer.
CREATE OR REPLACE FUNCTION public.meu_acesso()
RETURNS TABLE (pago boolean, teste_ate timestamptz, pode_gravar boolean)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT public.tem_plano_pago(auth.uid()),
         public.teste_ate(auth.uid()),
         public.pode_gravar(auth.uid())
   WHERE auth.uid() IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.meu_acesso() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.meu_acesso() TO authenticated;

-- ============================================================
-- 3. Limite numérico: sem teto enquanto pode gravar
-- ============================================================
-- Sem plano Grátis, não há mais "5 produtos". No só leitura o limite é 0,
-- mas quem barra antes é a política restritiva abaixo.
CREATE OR REPLACE FUNCTION public.plan_limit(uid uuid, kind text)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT CASE WHEN public.pode_gravar(uid) THEN 2147483647 ELSE 0 END;
$$;
REVOKE ALL ON FUNCTION public.plan_limit(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_limit(uuid, text) TO authenticated, service_role;

-- Gatilho anti-corrida de produtos/combos: só a mensagem muda.
CREATE OR REPLACE FUNCTION public.limite_plano_insert()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_kind   text := TG_ARGV[0];
  v_total  bigint;
  v_limite integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF public.pode_gravar(NEW.user_id) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(TG_TABLE_NAME || ':' || NEW.user_id::text, 0));
  EXECUTE format('SELECT count(*) FROM %I.%I WHERE user_id = $1', TG_TABLE_SCHEMA, TG_TABLE_NAME)
     INTO v_total USING NEW.user_id;
  v_limite := public.plan_limit(NEW.user_id, v_kind);
  IF v_total >= v_limite THEN
    RAISE EXCEPTION 'somente_leitura: assine para voltar a cadastrar %', v_kind
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- ============================================================
-- 4. Só leitura: INSERT/UPDATE exigem pode_gravar
-- ============================================================
-- AS RESTRICTIVE soma (AND) com as políticas de dono que já existem.
-- UPDATE com USING (true) + WITH CHECK: a recusa vira erro 42501 em vez de
-- 0 linhas silenciosas (o app mostra a mensagem certa).
-- SELECT e DELETE ficam livres: a pessoa vê e apaga os próprios dados.
-- Continuam graváveis (fora da lista): perfil, app_aberturas, device_tokens,
-- notif_prefs, feedback, account_deletion_requests e as tabelas de sistema.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'produtos', 'preparos', 'materias_primas', 'embalagens',
    'produto_ingredientes', 'produto_embalagens', 'produto_preparos',
    'preparo_ingredientes', 'preparo_subpreparos', 'preparo_embalagens',
    'categorias_produtos', 'categorias_insumos', 'categorias_preparos', 'categorias_embalagens',
    'embalagem_categoria_padrao',
    'delivery_config', 'produto_preco_delivery', 'delivery_produtos', 'delivery_produto_itens',
    'delivery_adicionais', 'delivery_combos', 'delivery_combo_itens',
    'despesas_fixas', 'despesas_variaveis', 'faturamento_mensal', 'historico_precos',
    'vendas', 'vendas_combos', 'fluxo_caixa_movimentos', 'dre_mensal', 'estoque_movimentos'
  ] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      RAISE NOTICE 'tabela public.% não existe — pulando', t;
      CONTINUE;
    END IF;
    -- As 5 de delivery tinham a regra antiga (só pagante). Durante o teste
    -- elas também ficam liberadas.
    EXECUTE format('DROP POLICY IF EXISTS plano_pago_insert ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS plano_pago_update ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS pode_gravar_insert ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY pode_gravar_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated '
      'WITH CHECK ((SELECT public.pode_gravar(auth.uid())))', t);
    EXECUTE format('DROP POLICY IF EXISTS pode_gravar_update ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY pode_gravar_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated '
      'USING (true) WITH CHECK ((SELECT public.pode_gravar(auth.uid())))', t);
  END LOOP;
END $$;

-- configuracao: a linha padrão é criada sozinha ao abrir o Financeiro, então
-- o INSERT continua livre. Mudar markup/despesas (UPDATE) é edição.
DROP POLICY IF EXISTS pode_gravar_update ON public.configuracao;
CREATE POLICY pode_gravar_update ON public.configuracao AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (true) WITH CHECK ((SELECT public.pode_gravar(auth.uid())));
