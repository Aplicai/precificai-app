/**
 * Regras do cache de leituras do supabaseDb (puro, testado em
 * __tests__/uxDoherty.test.mjs).
 *
 * Rodada UX 1.0.1 (24/12/2026, docs/carga-e-indices-2026-12-24.md): o TTL era
 * 2 s e cada volta ao Início repetia ~15 leituras (Produtos ~12). Agora 45 s:
 * seguro no mesmo aparelho porque toda gravação pelo wrapper invalida as
 * leituras da tabela (e as RPCs de estoque limpam o cache inteiro). Mudança
 * feita em OUTRO aparelho aparece em até 45 s, ou na hora ao puxar para
 * atualizar (que limpa o cache).
 */
export const CACHE_TTL = 120000; // 1.0.2: 2 min (era 45 s; app lento ao voltar para as telas)

/** A entrada guardada ainda vale agora? */
export function entradaValida(entry, agora = Date.now()) {
  return !!entry && Number.isFinite(entry.time) && agora - entry.time < CACHE_TTL;
}

/**
 * Tabelas que o PRÓPRIO banco muda quando se apaga/grava na tabela da chave
 * (FKs ON DELETE CASCADE / SET NULL em src/database/supabase-schema.sql e
 * supabase/migrations). Sem isto, apagar uma embalagem deixava no cache o
 * produto com embalagem_delivery_id antigo por até 45 s (revisão UX 1.0.1, #4).
 * Um nível basta: SET NULL é UPDATE (não apaga mais nada adiante).
 */
export const CASCATAS = {
  // produtos.embalagem_delivery_id SET NULL; produto/preparo_embalagens e
  // embalagem_categoria_padrao CASCADE
  embalagens: ['produtos', 'produto_embalagens', 'preparo_embalagens', 'embalagem_categoria_padrao'],
  produtos: ['produto_preco_delivery', 'produto_ingredientes', 'produto_embalagens', 'produto_preparos', 'vendas'],
  materias_primas: ['produto_ingredientes', 'preparo_ingredientes', 'historico_precos'],
  // preparo_subpreparos: a FK foi criada fora do repo (seguranca_dono a trata
  // como referência a preparos); invalidar a mais é inofensivo.
  preparos: ['produto_preparos', 'preparo_ingredientes', 'preparo_embalagens', 'preparo_subpreparos'],
  categorias_insumos: ['materias_primas'],
  categorias_embalagens: ['embalagens'],
  categorias_preparos: ['preparos'],
  categorias_produtos: ['produtos', 'embalagem_categoria_padrao'],
  delivery_config: ['produto_preco_delivery'],
  delivery_produtos: ['delivery_produto_itens'],
  delivery_combos: ['delivery_combo_itens', 'vendas_combos'],
  // loja_id ON DELETE SET NULL (migration-multi-loja.sql)
  lojas: ['produtos', 'materias_primas', 'preparos', 'embalagens', 'vendas', 'despesas_fixas',
    'despesas_variaveis', 'faturamento_mensal', 'delivery_config', 'delivery_combos',
    'produto_preco_delivery', 'configuracao'],
};

/** A tabela gravada + as que o banco muda junto. */
export function tabelasAfetadas(tabela) {
  const t = String(tabela || '').toLowerCase();
  return [t, ...(CASCATAS[t] || [])];
}

/**
 * A gravação em `tabela` invalida a leitura com esta chave? Sem tabela (SQL
 * que não deu para entender): invalida tudo. A chave tem o SQL inteiro, então
 * a tabela juntada num JOIN também conta, e as cascatas do banco também.
 */
export function deveInvalidar(chave, tabela) {
  if (!tabela) return true;
  const k = String(chave || '').toLowerCase();
  return tabelasAfetadas(tabela).some((t) => k.includes(t));
}
