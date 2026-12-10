-- 2026-12-10 — Pagamento vencido não ganha o teste grátis.
--
-- O teste de 7 dias é para conta nova (e para quem já tinha conta grátis no
-- lançamento). Quem era pagante e deixou de pagar (subscriptions.status =
-- 'past_due' com a validade passada) vai direto para o só leitura: sem isto, o
-- lançamento dava 7 dias de edição de graça a quem estava com a cobrança vencida.
-- Ainda dentro do período pago, tem_plano_pago continua true (nada muda).

CREATE OR REPLACE FUNCTION public.teste_ate(uid uuid)
RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT greatest(u.created_at, timestamptz '2026-12-10 16:00:00-03') + interval '7 days'
    FROM auth.users u
   WHERE u.id = uid
     AND (auth.uid() IS NULL OR uid = auth.uid())
     AND NOT EXISTS (
       SELECT 1 FROM public.subscriptions s
        WHERE s.user_id = uid AND s.status = 'past_due'
     );
$$;
REVOKE ALL ON FUNCTION public.teste_ate(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.teste_ate(uuid) TO authenticated, service_role;
