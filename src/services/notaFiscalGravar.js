/**
 * Gravação da nota fiscal revisada (ImportarNotaScreen → "Salvar N itens").
 *
 * Rodada 5 (F05/F06): o laço de gravação saiu da tela para cá, para o caminho
 * XML → revisão → gravar ter teste de ponta a ponta com um db falso
 * (__tests__/notaFiscalGravar.test.mjs). A tela só chama gravarGruposNota.
 *
 * Cada grupo (agruparLinhasNota) é uma compra: itens que vão para o mesmo
 * cadastro já vêm somados em `g.it`. Falha num grupo não para os outros, a
 * não ser recusa do servidor / só leitura (aí nada mais vai passar).
 */
import {
  planoAtualizacaoInsumo, planoAtualizacaoEmbalagem, novoInsumoDoItem, novaEmbalagemDoItem, sugerirCategoria,
} from '../utils/notaFiscal';
import { firstOrThrow } from '../database/dbResult';
import { isPlanRejection } from '../utils/planGate';

/**
 * @param {object} db         - wrapper do banco (getAllAsync/getFirstAsync/runAsync)
 * @param {Array}  grupos     - saída de agruparLinhasNota(linhas)
 * @param {object} [opts]
 * @param {Array}  [opts.catInsumos] - categorias de insumo (sugestão de categoria ao criar)
 * @param {() => string} [opts.agora] - data ISO (teste)
 * @returns {Promise<{ atualizados:number, criados:number, falhas:Array, mudouCusto:boolean }>}
 */
export async function gravarGruposNota(db, grupos, { catInsumos = [], agora = () => new Date().toISOString() } = {}) {
  let atualizados = 0;
  let criados = 0;
  const falhas = [];
  let mudouCusto = false;
  let parou = false;

  for (const g of grupos || []) {
    const a = g.acao;
    if (parou || !g.it || !a) { falhas.push(...(g.linhas || [])); continue; }
    if (a.tipo === 'ignorar') continue;
    try {
      if (a.tipo === 'atualizar' && a.alvo.tabela === 'materias_primas') {
        // firstOrThrow: erro de leitura lança DbReadError (getFirstAsync o
        // transformava em null, igual a "não existe").
        const row = await firstOrThrow(db, 'SELECT * FROM materias_primas WHERE id = ?', [a.alvo.id]);
        if (!row) throw new Error('nao_encontrado');
        const p = planoAtualizacaoInsumo(g.it, row);
        if (!p.ok) throw new Error(p.motivo);
        await db.runAsync(
          'UPDATE materias_primas SET quantidade_bruta=?, quantidade_liquida=?, fator_correcao=?, valor_pago=?, preco_por_kg=? WHERE id=?',
          [p.quantidade_bruta, p.quantidade_liquida, p.fator_correcao, p.valor_pago, p.preco_por_kg, a.alvo.id]
        );
        const mudou = Math.abs((Number(row.valor_pago) || 0) - p.valor_pago) > 0.001
          || Math.abs((Number(row.preco_por_kg) || 0) - p.preco_por_kg) > 0.0001;
        if (mudou) {
          try {
            await db.runAsync('INSERT INTO historico_precos (materia_prima_id, valor_pago, preco_por_kg) VALUES (?,?,?)',
              [a.alvo.id, p.valor_pago, p.preco_por_kg]);
          } catch (_) { /* histórico é complemento: o preço já foi gravado */ }
        }
        atualizados += 1;
        mudouCusto = true;
      } else if (a.tipo === 'atualizar' && a.alvo.tabela === 'embalagens') {
        const row = await firstOrThrow(db, 'SELECT * FROM embalagens WHERE id = ?', [a.alvo.id]);
        if (!row) throw new Error('nao_encontrado');
        const p = planoAtualizacaoEmbalagem(g.it, row);
        if (!p.ok) throw new Error(p.motivo);
        await db.runAsync(
          'UPDATE embalagens SET quantidade=?, preco_embalagem=?, preco_unitario=?, updated_at=? WHERE id=?',
          [p.quantidade, p.preco_embalagem, p.preco_unitario, agora(), a.alvo.id]
        );
        atualizados += 1;
        mudouCusto = true;
      } else if (a.tipo === 'criar_ingrediente') {
        const n = novoInsumoDoItem(g.it);
        const cat = sugerirCategoria(n.nome, catInsumos);
        const r = await db.runAsync(
          'INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
          [n.nome, '', cat, n.quantidade_bruta, n.quantidade_liquida, n.fator_correcao, n.unidade_medida, n.valor_pago, n.preco_por_kg]
        );
        if (n.valor_pago > 0 && r && r.lastInsertRowId) {
          try {
            await db.runAsync('INSERT INTO historico_precos (materia_prima_id, valor_pago, preco_por_kg) VALUES (?,?,?)',
              [r.lastInsertRowId, n.valor_pago, n.preco_por_kg]);
          } catch (_) { /* idem */ }
        }
        criados += 1;
      } else if (a.tipo === 'criar_embalagem') {
        const n = novaEmbalagemDoItem(g.it);
        await db.runAsync(
          'INSERT INTO embalagens (nome, marca, categoria_id, quantidade, unidade_medida, preco_embalagem, preco_unitario) VALUES (?,?,?,?,?,?,?)',
          [n.nome, '', null, n.quantidade, n.unidade_medida, n.preco_embalagem, n.preco_unitario]
        );
        criados += 1;
      }
    } catch (e) {
      falhas.push(...(g.linhas || []));
      // Só leitura (ou recusa do servidor): não adianta tentar os outros.
      if (isPlanRejection(e) || (e && e.somenteLeitura)) parou = true;
    }
  }
  return { atualizados, criados, falhas, mudouCusto };
}
