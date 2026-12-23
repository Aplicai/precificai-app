-- Teste da regra do reinício (rodar DENTRO de begin ... rollback, depois da migration
-- 20261223150000). Usa contas reais só dentro da transação; nada fica gravado.
-- Resultado esperado: todas as linhas com ok = true.
create temp table t_res (caso text, ok boolean) on commit drop;
do $t$
declare
  livre uuid; pago uuid; vencido uuid; r record;
begin
  select user_id into livre from teste_reinicios where not pode_gravar(user_id) limit 1;
  select user_id into pago from subscriptions where tem_plano_pago(user_id) and expires_at is null limit 1;
  select user_id into vencido from subscriptions where status = 'past_due' and not tem_plano_pago(user_id) limit 1;
  insert into t_res values
    ('nenhum pagante na lista', not exists (select 1 from teste_reinicios where tem_plano_pago(user_id))),
    ('todos os outros na lista', not exists (select 1 from auth.users u where not tem_plano_pago(u.id)
       and not exists (select 1 from teste_reinicios x where x.user_id = u.id)
       and not exists (select 1 from subscriptions s where s.user_id = u.id and s.status = 'past_due'))),
    ('prazo parado antes de voltar', (select inicio is null from teste_reinicios where user_id = livre)),
    ('email: pendente', email_acesso(livre) = 'pendente'),
    ('email: vitalicio livre', email_acesso(pago) = 'livre');

  perform set_config('request.jwt.claims', json_build_object('sub', livre, 'role', 'authenticated')::text, true);
  select * into r from meu_acesso();
  insert into t_res values ('ao abrir: pode gravar', r.pode_gravar), ('ao abrir: 7 dias', r.teste_ate = now() + interval '7 days'), ('ao abrir: nao vira pago', not r.pago);
  update teste_reinicios set inicio = now() - interval '3 days' where user_id = livre;
  select * into r from meu_acesso();
  insert into t_res values ('abrir de novo nao renova', r.teste_ate = now() + interval '4 days');
  update teste_reinicios set inicio = now() - interval '8 days' where user_id = livre;
  select * into r from meu_acesso();
  insert into t_res values ('depois de 7 dias: leitura', not r.pode_gravar);

  perform set_config('request.jwt.claims', json_build_object('sub', pago, 'role', 'authenticated')::text, true);
  select * into r from meu_acesso();
  insert into t_res values ('vitalicio continua', r.pago and r.pode_gravar);
  if vencido is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', vencido, 'role', 'authenticated')::text, true);
    select * into r from meu_acesso();
    insert into t_res values ('pagamento vencido fica fora', not r.pode_gravar);
  end if;
  perform set_config('request.jwt.claims', '', true);
  insert into t_res values
    ('email: acabou = leitura', email_acesso(livre) = 'leitura'),
    ('aviso antigo nao sai para quem reiniciou', not exists (select 1 from email_teste_candidatos('teste_fim') c join teste_reinicios x on x.user_id = c.user_id)),
    ('aviso novo so para quem voltou', not exists (select 1 from email_teste_candidatos('reinicio_fim') c join teste_reinicios x on x.user_id = c.user_id where x.inicio is null)),
    ('usuario nao le nem grava a tabela', not has_table_privilege('authenticated', 'public.teste_reinicios', 'select,insert,update,delete')),
    ('anonimo nao chama', not has_function_privilege('anon', 'public.meu_acesso()', 'execute'));
end $t$;
