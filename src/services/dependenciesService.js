/**
 * Sprint 2 S5 — Helpers centralizados de DEPENDÊNCIAS antes de exclusão.
 *
 * MOTIVAÇÃO (audit P0-05):
 * Cada tela checava (ou ignorava!) dependências de forma diferente:
 *   - MateriasPrimasScreen: checa preparo_ingredientes ANTES de deletar (✓)
 *   - MateriaPrimaFormScreen: deletava direto, sem aviso → órfãos em 4 tabelas
 *   - EmbalagensScreen: deletava direto → produtos referenciam embalagem morta
 *   - DeliveryCombosScreen: cascade manual em delivery_combo_itens (✓)
 *   - delivery_produtos: nunca verifica se está em algum delivery_combo_itens (órfão)
 *
 * Resultado: produto exibe "categoria desconhecida", custo unitário NaN,
 * relatórios contam itens fantasmas. Sintoma: lista que parece carregada mas
 * cliques abrem tela em branco.
 *
 * USO:
 *   import { contarDependencias, formatarMensagemDeps } from '../services/dependenciesService';
 *
 *   const deps = await contarDependencias(db, 'materia_prima', id);
 *   if (deps.total > 0) {
 *     const msg = formatarMensagemDeps(deps);
 *     // Mostra confirmação destrutiva ou bloqueia exclusão
 *   }
 */

/**
 * Mapeia o tipo de entidade → consultas que verificam onde ela aparece.
 * Cada consulta retorna o COUNT de referências.
 *
 * IMPORTANTE: as queries usam apenas nomes de tabelas e colunas hardcoded
 * (whitelist) — nunca interpolam input do usuário em SQL.
 */
const DEPENDENCY_QUERIES = Object.freeze({
  materia_prima: [
    { tabela: 'preparo_ingredientes', label: 'receitas base', um: 'receita base', sql: 'SELECT COUNT(*) AS n FROM preparo_ingredientes WHERE materia_prima_id = ?' },
    { tabela: 'produto_ingredientes', label: 'produtos (uso direto)', um: 'produto (uso direto)', sql: 'SELECT COUNT(*) AS n FROM produto_ingredientes WHERE materia_prima_id = ?' },
    { tabela: 'historico_precos',     label: 'histórico de preços', sql: 'SELECT COUNT(*) AS n FROM historico_precos WHERE materia_prima_id = ?' },
  ],
  preparo: [
    { tabela: 'produto_preparos', label: 'produtos', um: 'produto', sql: 'SELECT COUNT(*) AS n FROM produto_preparos WHERE preparo_id = ?' },
    // Conta quantas vezes ESTE preparo é usado COMO sub-preparo dentro de OUTROS
    // preparos. A coluna correta é sub_preparo_id em preparo_subpreparos.
    // (Antes: usava preparo_ingredientes WHERE preparo_id = ? — isso contava os
    //  próprios ingredientes internos do preparo, gerando falso positivo de "uso".)
    { tabela: 'preparo_subpreparos', label: 'receitas base que a usam', um: 'receita base que a usa', sql: 'SELECT COUNT(*) AS n FROM preparo_subpreparos WHERE sub_preparo_id = ?' },
  ],
  embalagem: [
    { tabela: 'produto_embalagens', label: 'produtos', um: 'produto', sql: 'SELECT COUNT(*) AS n FROM produto_embalagens WHERE embalagem_id = ?' },
  ],
  produto: [
    // Walkthrough 2026-10: a composição do PRÓPRIO produto (produto_ingredientes /
    // produto_preparos / produto_embalagens) não é dependência: sai junto com ele.
    // Contá-la gerava "1 preparos (linhas)" no aviso de exclusão.
    // FIX (Sentry "query falhou"): delivery_produto_itens NÃO tem coluna produto_id
    // (colunas: id, user_id, delivery_produto_id, tipo, item_id, quantidade). Um
    // produto base é referenciado como ITEM via tipo='produto' + item_id. A query
    // antiga (WHERE produto_id) dava HTTP 400 no Supabase em TODA checagem de
    // dependência de produto → ~dezenas de eventos no Sentry.
    { tabela: 'delivery_produto_itens', label: 'produtos de delivery', um: 'produto de delivery', sql: "SELECT COUNT(*) AS n FROM delivery_produto_itens WHERE item_id = ? AND tipo = 'produto'" },
    // Tour desktop final (015 × 070): cada linha de `vendas` é uma ANOTAÇÃO
    // (data + quantidade), não uma venda. Dizia "1 venda registrada" quando o
    // Ranking mostrava 100 un/mês: agora conta unidades e meses.
    { tabela: 'vendas', label: 'vendas anotadas', um: 'venda anotada', sql: 'SELECT data, quantidade FROM vendas WHERE produto_id = ?', resumir: resumirVendas },
  ],
  delivery_combo: [
    { tabela: 'delivery_combo_itens', label: 'itens', um: 'item', sql: 'SELECT COUNT(*) AS n FROM delivery_combo_itens WHERE combo_id = ?' },
  ],
  delivery_produto: [
    { tabela: 'delivery_combo_itens', label: 'combos delivery', um: 'combo delivery', sql: 'SELECT COUNT(*) AS n FROM delivery_combo_itens WHERE delivery_produto_id = ?' },
  ],
  categoria_insumo: [
    { tabela: 'materias_primas', label: 'ingredientes', um: 'ingrediente', sql: 'SELECT COUNT(*) AS n FROM materias_primas WHERE categoria_id = ?' },
  ],
  categoria_preparo: [
    { tabela: 'preparos', label: 'receitas base', um: 'receita base', sql: 'SELECT COUNT(*) AS n FROM preparos WHERE categoria_id = ?' },
  ],
  categoria_embalagem: [
    { tabela: 'categorias_embalagens', label: 'embalagens', um: 'embalagem', sql: 'SELECT COUNT(*) AS n FROM embalagens WHERE categoria_id = ?' },
  ],
  categoria_produto: [
    { tabela: 'categorias_produtos', label: 'produtos', um: 'produto', sql: 'SELECT COUNT(*) AS n FROM produtos WHERE categoria_id = ?' },
  ],
});

/**
 * Linhas de `vendas` (data, quantidade) → "100 unidades vendidas anotadas em
 * 1 mês". Sem quantidade (linhas antigas): "2 vendas anotadas em 2 meses".
 * Lista que não é array (erro do wrapper) → null (nada a listar).
 */
export function resumirVendas(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const meses = new Set(rows.map((r) => String(r?.data || '').slice(0, 7)).filter(Boolean)).size || 1;
  const emMeses = `em ${meses} ${meses === 1 ? 'mês' : 'meses'}`;
  const unidades = rows.reduce((t, r) => {
    const q = Number(r?.quantidade);
    return t + (Number.isFinite(q) && q > 0 ? q : 0);
  }, 0);
  if (unidades > 0) {
    const u = Math.round(unidades * 100) / 100;
    return { n: u, label: `${u === 1 ? 'unidade vendida anotada' : 'unidades vendidas anotadas'} ${emMeses}` };
  }
  return { n: rows.length, label: `${rows.length === 1 ? 'venda anotada' : 'vendas anotadas'} ${emMeses}` };
}

/**
 * Conta quantas referências existem para uma entidade antes de excluí-la.
 * Retorna shape:
 *   {
 *     total: number,        // soma de todas as referências
 *     porTabela: [{ label, n }],
 *     temBloqueio: boolean, // true se há vendas (não permite delete sem soft-delete)
 *   }
 */
export async function contarDependencias(db, tipo, id) {
  const queries = DEPENDENCY_QUERIES[tipo];
  if (!queries) {
    if (typeof console !== 'undefined') console.warn(`[dependenciesService] tipo desconhecido: ${tipo}`);
    return { total: 0, porTabela: [], temBloqueio: false };
  }

  const porTabela = [];
  let total = 0;
  let temBloqueio = false;

  for (const q of queries) {
    try {
      const rows = await db.getAllAsync(q.sql, [id]);
      if (q.resumir) {
        const r = q.resumir(rows);
        if (r && r.n > 0) {
          porTabela.push({ label: r.label, n: r.n });
          total += r.n;
          if (q.tabela === 'vendas') temBloqueio = true;
        }
        continue;
      }
      const n = rows?.[0]?.n || 0;
      if (n > 0) {
        porTabela.push({ label: n === 1 && q.um ? q.um : q.label, n });
        total += n;
        if (q.tabela === 'vendas') temBloqueio = true;
      }
    } catch (err) {
      // Tabela pode não existir em schemas mais antigos — log e segue
      console.warn(`[dependenciesService.contarDependencias] erro em ${q.tabela}:`, err?.message);
    }
  }

  return { total, porTabela, temBloqueio };
}

/**
 * Gera mensagem amigável (PT-BR) descrevendo as dependências encontradas.
 * Use no `Confirm` antes do delete destrutivo.
 *
 * Exemplo de saída:
 *   "Esta matéria-prima está em uso em:
 *    • 3 preparos
 *    • 2 produtos (uso direto)
 *    • 7 registros de histórico de preços
 *    Excluir vai zerar o custo desses itens. Deseja continuar?"
 */
export function formatarMensagemDeps(deps, { acao = 'excluir', entidade = 'item', artigo = 'este' } = {}) {
  const Artigo = artigo.charAt(0).toUpperCase() + artigo.slice(1);
  if (!deps || deps.total === 0) {
    return `${acao === 'excluir' ? 'Excluir' : 'Alterar'} ${artigo} ${entidade}? Esta ação não pode ser desfeita.`;
  }
  const linhas = deps.porTabela.map(d => `• ${String(d.n).replace('.', ',')} ${d.label}`).join('\n');
  if (deps.temBloqueio) {
    // Tour v6 (052): dizia "Exclusão definitiva não é permitida, você pode
    // arquivá-lo (soft-delete)" ao lado do botão "Excluir", que exclui de
    // verdade (não existe "arquivar" no app). Agora diz o que acontece.
    return `${Artigo} ${entidade} tem vendas anotadas:\n${linhas}\n\nSe excluir, ${artigo === 'esta' ? 'ela' : 'ele'} sai do ranking e dos relatórios dos meses em que vendeu.`;
  }
  return `${Artigo} ${entidade} está em uso em:\n${linhas}\n\n${acao === 'excluir' ? 'Excluir' : 'Alterar'} vai impactar esses itens. Deseja continuar?`;
}

/**
 * Versão para soft-delete (Sprint 2 S14 — LGPD): marca registros como
 * `deleted_at = ISO_NOW` ao invés de DELETE. Tabelas precisam ter a coluna
 * `deleted_at TEXT NULL` (migração futura).
 *
 * @returns {Promise<boolean>} true se a coluna existir e o update tiver sucesso
 */
export async function softDelete(db, tabela, id) {
  // Whitelist defensiva — tabelas que TEM coluna deleted_at (após migração)
  const SOFT_DELETE_TABLES = Object.freeze([
    'produtos', 'preparos', 'embalagens', 'materias_primas',
    'delivery_produtos', 'delivery_combos',
  ]);
  if (!SOFT_DELETE_TABLES.includes(tabela)) {
    throw new Error(`softDelete: tabela "${tabela}" não habilitada para soft-delete`);
  }
  const now = new Date().toISOString();
  try {
    await db.runAsync(`UPDATE ${tabela} SET deleted_at = ? WHERE id = ?`, [now, id]);
    return true;
  } catch (err) {
    console.warn(`[dependenciesService.softDelete] coluna deleted_at não existe em ${tabela}? Caia para hard delete.`, err?.message);
    return false;
  }
}

export default { contarDependencias, formatarMensagemDeps, softDelete };
