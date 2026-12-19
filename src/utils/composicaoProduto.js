/**
 * Tour 18 (rodada 19): composição do produto (insumos, receitas base e
 * embalagens) no autosave da edição.
 *
 * Antes o autosave do ProdutoForm gravava só a linha de `produtos` (nome,
 * preço...). Mudar a Qtd de um insumo e voltar saía sem perguntar e a mudança
 * sumia, enquanto o preço era salvo sozinho. Agora a composição entra no mesmo
 * caminho (como já acontece na receita base): muda → grava sozinha.
 */
import { chaveDeGravacao, deveAutoSalvar } from './gravacaoSegura';
import { rowsOrThrow } from '../database/dbResult';

function qtd(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Chave estável da composição (só o que é gravado: id + quantidade, na ordem). */
export function chaveComposicaoProduto({ ingredientes = [], preparos = [], embalagens = [] } = {}) {
  return chaveDeGravacao([
    (ingredientes || []).map(i => [i.materia_prima_id, qtd(i.quantidade_utilizada)]),
    (preparos || []).map(p => [p.preparo_id, qtd(p.quantidade_utilizada)]),
    (embalagens || []).map(e => [e.embalagem_id, qtd(e.quantidade_utilizada)]),
  ]);
}

/**
 * O que o autosave precisa gravar: a linha do produto, a composição, ambas
 * ou nada. `podeComposicao` = a composição carregou sem erro (senão a lista
 * na tela está vazia por ERRO e regravar apagaria a verdadeira).
 */
export function mudancasPendentesProduto({
  baseRegistro, registro, baseComposicao, composicao, podeComposicao = true,
}) {
  return {
    registro: deveAutoSalvar(baseRegistro, registro),
    composicao: !!podeComposicao && baseComposicao != null && composicao != null && baseComposicao !== composicao,
  };
}

/**
 * Regrava a composição: insere as linhas novas primeiro e só então apaga as
 * antigas (no web não há transação). Se um INSERT falhar, apaga só as novas e
 * lança o erro — a composição anterior fica intacta. Leitura das antigas com
 * erro (`rowsOrThrow`) lança ANTES de qualquer INSERT (não duplica).
 */
export async function regravarComposicaoProduto(db, produtoId, { ingredientes = [], preparos = [], embalagens = [] }) {
  const tabelas = [
    ['produto_ingredientes', 'materia_prima_id', ingredientes],
    ['produto_preparos', 'preparo_id', preparos],
    ['produto_embalagens', 'embalagem_id', embalagens],
  ];
  const antigos = [];
  for (const [tabela] of tabelas) {
    const rows = await db.getAllAsync(`SELECT id FROM ${tabela} WHERE produto_id = ?`, [produtoId]);
    antigos.push(rowsOrThrow(rows).map(r => r.id));
  }
  const novos = tabelas.map(() => []);
  try {
    for (let t = 0; t < tabelas.length; t++) {
      const [tabela, col, itens] = tabelas[t];
      for (const it of itens || []) {
        const r = await db.runAsync(`INSERT INTO ${tabela} (produto_id, ${col}, quantidade_utilizada) VALUES (?,?,?)`,
          [produtoId, it[col], it.quantidade_utilizada]);
        if (r?.lastInsertRowId != null) novos[t].push(r.lastInsertRowId);
      }
    }
  } catch (e) {
    for (let t = 0; t < tabelas.length; t++) {
      for (const id of novos[t]) { try { await db.runAsync(`DELETE FROM ${tabelas[t][0]} WHERE id = ?`, [id]); } catch (_) {} }
    }
    throw e;
  }
  for (let t = 0; t < tabelas.length; t++) {
    for (const id of antigos[t]) { try { await db.runAsync(`DELETE FROM ${tabelas[t][0]} WHERE id = ?`, [id]); } catch (_) {} }
  }
}
