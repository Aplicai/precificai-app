/**
 * Leituras dos itens de receita compartilhadas por Início e Produtos (puro,
 * testado em __tests__/uxDoherty.test.mjs).
 *
 * Rodada UX 1.0.1 (24/12/2026): o Início lia produto_ingredientes/
 * embalagens/preparos com JOIN (colunas diferentes) e Produtos com SELECT *:
 * chaves de cache diferentes, nenhuma leitura reaproveitada entre as duas
 * telas. Agora o Início pede o MESMO SQL de Produtos (ProdutosListScreen) e
 * junta aqui, em memória (INNER, igual ao JOIN de antes). Mudou o SQL de
 * Produtos? Mude aqui também (o teste confere).
 */
import { juntarPorId } from '../utils/juntarLinhas';

export const SQL_RECEITA = {
  ingredientes: 'SELECT * FROM produto_ingredientes',
  materias: 'SELECT * FROM materias_primas',
  embalagensItens: 'SELECT * FROM produto_embalagens',
  embalagens: 'SELECT * FROM embalagens',
  preparosItens: 'SELECT * FROM produto_preparos',
  preparos: 'SELECT * FROM preparos',
};

/**
 * Linhas no formato dos JOINs antigos do Início:
 * - ingredientes: { produto_id, quantidade_utilizada, preco_por_kg, unidade_medida (do insumo) }
 * - embalagens:   { produto_id, quantidade_utilizada, preco_unitario }
 * - preparos:     { produto_id, quantidade_utilizada, custo_por_kg, unidade_medida (da receita base) }
 * Item sem o par (insumo/embalagem/receita base apagado) fica de fora.
 */
export function juntarItensReceita({ ingredientes, materias, embalagensItens, embalagens, preparosItens, preparos } = {}) {
  return {
    ingredientes: juntarPorId(ingredientes, 'materia_prima_id', materias, { preco_por_kg: 'preco_por_kg', unidade_medida: 'unidade_medida' }),
    embalagens: juntarPorId(embalagensItens, 'embalagem_id', embalagens, { preco_unitario: 'preco_unitario' }),
    preparos: juntarPorId(preparosItens, 'preparo_id', preparos, { custo_por_kg: 'custo_por_kg', unidade_medida: 'unidade_medida' }),
  };
}
