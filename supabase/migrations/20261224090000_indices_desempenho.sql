-- Índices de desempenho (24/12/2026) — auditoria em docs/carga-e-indices-2026-12-24.md
--
-- Por quê: quase toda leitura do app é "WHERE user_id = <conta>" (RLS auth.uid() = user_id
-- + o .eq('user_id') do supabaseDb), às vezes com produto_id / preparo_id e "ORDER BY id"
-- (itens de receita, sqlParse.ordemPadraoPorId). Várias tabelas só tinham a chave primária:
-- o Postgres lia a tabela INTEIRA a cada abertura de tela. Medido (stats desde 19/12):
--   produto_ingredientes  3.492 linhas, 3.576 seq scans, 12,1 mi de linhas lidas, 162 idx scans;
--                         "user_id = ? ORDER BY id": 1.312 chamadas, média 32 ms, pico 825 ms
--   preparo_ingredientes  881 chamadas, média 17 ms, pico 621 ms
--   despesas_fixas 5.775 seq scans / 3 idx; despesas_variaveis 5.764 / 6
-- E chaves estrangeiras sem índice: ON DELETE CASCADE / SET NULL varre a tabela filha
-- inteira a cada exclusão de produto, insumo, preparo, categoria ou conta.
--
-- Só "create index if not exists": idempotente, não muda dado nem política.
-- Tabelas pequenas (maior ~3,5 mil linhas, banco de 30 MB): cada CREATE INDEX trava a
-- ESCRITA na tabela por milissegundos (leitura segue). Rodar em horário de pouco uso.
-- Desfazer: drop index if exists public.<nome>;  (nomes abaixo)

-- 1) Itens de receita: lista da conta em ordem de entrada (user_id, id), busca por
--    produto/preparo e FKs de exclusão.
create index if not exists idx_produto_ingredientes_user_id_id on public.produto_ingredientes (user_id, id);
create index if not exists idx_produto_ingredientes_produto   on public.produto_ingredientes (produto_id);
create index if not exists idx_produto_ingredientes_materia   on public.produto_ingredientes (materia_prima_id);

create index if not exists idx_produto_embalagens_user_id_id  on public.produto_embalagens (user_id, id);
create index if not exists idx_produto_embalagens_produto     on public.produto_embalagens (produto_id);
create index if not exists idx_produto_embalagens_embalagem   on public.produto_embalagens (embalagem_id);

create index if not exists idx_produto_preparos_user_id_id    on public.produto_preparos (user_id, id);
create index if not exists idx_produto_preparos_produto       on public.produto_preparos (produto_id);
create index if not exists idx_produto_preparos_preparo       on public.produto_preparos (preparo_id);

create index if not exists idx_preparo_ingredientes_user_id_id on public.preparo_ingredientes (user_id, id);
create index if not exists idx_preparo_ingredientes_preparo    on public.preparo_ingredientes (preparo_id);
create index if not exists idx_preparo_ingredientes_materia    on public.preparo_ingredientes (materia_prima_id);

create index if not exists idx_preparo_embalagens_user_id_id  on public.preparo_embalagens (user_id, id);
create index if not exists idx_preparo_embalagens_embalagem   on public.preparo_embalagens (embalagem_id);
-- (preparo_embalagens.preparo_id já tem índice)

create index if not exists idx_preparo_subpreparos_user_id_id on public.preparo_subpreparos (user_id, id);
-- (preparo_id e sub_preparo_id já têm índice)

create index if not exists idx_delivery_produto_itens_user_id_id on public.delivery_produto_itens (user_id, id);
create index if not exists idx_delivery_produto_itens_produto    on public.delivery_produto_itens (delivery_produto_id);

create index if not exists idx_delivery_combo_itens_user_id_id on public.delivery_combo_itens (user_id, id);
create index if not exists idx_delivery_combo_itens_combo      on public.delivery_combo_itens (combo_id);

-- 2) Financeiro e Delivery: lidos a cada abertura de Início/Produtos/Relatórios, só por user_id.
create index if not exists idx_despesas_fixas_user      on public.despesas_fixas (user_id);
create index if not exists idx_despesas_variaveis_user  on public.despesas_variaveis (user_id);
create index if not exists idx_delivery_config_user     on public.delivery_config (user_id);
create index if not exists idx_delivery_produtos_user   on public.delivery_produtos (user_id);
create index if not exists idx_delivery_adicionais_user on public.delivery_adicionais (user_id);
create index if not exists idx_delivery_combos_user     on public.delivery_combos (user_id);

-- 3) Categorias: "WHERE user_id = ? ORDER BY nome".
create index if not exists idx_categorias_insumos_user_nome    on public.categorias_insumos (user_id, nome);
create index if not exists idx_categorias_produtos_user_nome   on public.categorias_produtos (user_id, nome);
create index if not exists idx_categorias_preparos_user_nome   on public.categorias_preparos (user_id, nome);
create index if not exists idx_categorias_embalagens_user_nome on public.categorias_embalagens (user_id, nome);

-- 4) Vendas e histórico de preços.
create index if not exists idx_vendas_user_data         on public.vendas (user_id, data);
create index if not exists idx_vendas_produto           on public.vendas (produto_id);
create index if not exists idx_historico_precos_user    on public.historico_precos (user_id);
-- (historico_precos (materia_prima_id, data desc) já existe)

-- 5) Demais FKs sem índice (exclusão em cascata / SET NULL e filtros pontuais).
create index if not exists idx_produto_preco_delivery_produto     on public.produto_preco_delivery (produto_id);
create index if not exists idx_produto_preco_delivery_plataforma  on public.produto_preco_delivery (plataforma_id);
create index if not exists idx_embalagem_categoria_padrao_embalagem on public.embalagem_categoria_padrao (embalagem_id);
create index if not exists idx_embalagem_categoria_padrao_categoria on public.embalagem_categoria_padrao (categoria_id);
create index if not exists idx_materias_primas_categoria  on public.materias_primas (categoria_id);
create index if not exists idx_embalagens_categoria       on public.embalagens (categoria_id);
create index if not exists idx_preparos_categoria         on public.preparos (categoria_id);
create index if not exists idx_produtos_categoria         on public.produtos (categoria_id);
create index if not exists idx_produtos_embalagem_delivery on public.produtos (embalagem_delivery_id);
create index if not exists idx_email_eventos_user         on public.email_eventos (user_id);

-- Estatísticas novas para o planejador usar os índices já.
analyze public.produto_ingredientes, public.produto_embalagens, public.produto_preparos,
        public.preparo_ingredientes, public.despesas_fixas, public.despesas_variaveis;
