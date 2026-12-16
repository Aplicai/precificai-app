/**
 * Produtos do cardápio (16/12/2026).
 *
 * O cardápio lido pela IA vira produto na hora: nome, categoria do cardápio e
 * o preço que a pessoa cobra hoje. A receita vem depois (Entrada com
 * params.itemCardapio = itemDoProduto(produto)), completando o MESMO produto.
 * Produto sem nenhum item = "Falta a receita" (lista de Produtos e Início).
 *
 * Antes os itens ficavam numa fila em jornada_missoes ('cardapio') e só o
 * calculado virava produto. migrarFilaCardapio transforma o que ainda estava
 * nessa fila em produto, uma vez.
 *
 * Leitura com erro lança (rowsOrThrow): `[]` do wrapper pode ser erro, e
 * "nenhum produto" por engano duplicaria tudo.
 */
import { rowsOrThrow } from '../database/dbResult';
import {
  nomeDoProdutoDoCardapio, categoriaDoCardapio, chaveDoProduto, produtosSemReceita, lerPreco, pendentesDaFila,
} from '../utils/cardapio';
import { lerFilaCardapio, salvarFilaCardapio } from './jornada';

async function ler(db, sql, params) {
  return rowsOrThrow(await db.getAllAsync(sql, params));
}

/**
 * Salva os itens marcados como produtos. Nome que já existe não duplica (fica
 * o produto que a pessoa já tinha). Categorias do cardápio que não existem
 * são criadas.
 * → [{ itemId, produtoId, nome, preco, existia }] na ordem dos itens.
 */
export async function salvarProdutosDoCardapio(db, itens) {
  const lista = (Array.isArray(itens) ? itens : []).filter((it) => it && (it.nome || it.pedido));
  if (!lista.length) return [];
  const [prods, cats] = await Promise.all([
    ler(db, 'SELECT id, nome FROM produtos'),
    ler(db, 'SELECT id, nome FROM categorias_produtos'),
  ]);
  const porNome = new Map(prods.map((p) => [chaveDoProduto(p.nome), p]));
  const catPorNome = new Map(cats.map((c) => [chaveDoProduto(c.nome), c.id]));
  const criadosAgora = new Set();
  const out = [];

  for (const it of lista) {
    const nome = nomeDoProdutoDoCardapio(it);
    if (!nome) continue;
    const chave = chaveDoProduto(nome);
    const preco = lerPreco(it.preco);
    const ja = porNome.get(chave);
    if (ja) {
      out.push({ itemId: it.id || null, produtoId: Number(ja.id), nome: ja.nome, preco, existia: !criadosAgora.has(chave) });
      continue;
    }
    let categoriaId = null;
    const cat = categoriaDoCardapio(it.categoria);
    if (cat) {
      const k = chaveDoProduto(cat);
      categoriaId = catPorNome.get(k) || null;
      if (!categoriaId) {
        const rc = await db.runAsync('INSERT INTO categorias_produtos (nome, icone) VALUES (?, ?)', [cat, 'tag']);
        categoriaId = rc?.lastInsertRowId || null;
        if (categoriaId) catPorNome.set(k, categoriaId);
      }
    }
    const r = await db.runAsync(
      `INSERT INTO produtos (nome, categoria_id, rendimento_total, unidade_rendimento, rendimento_unidades,
       tempo_preparo, preco_venda, margem_lucro_produto, validade_dias, temp_congelado, tempo_congelado,
       temp_refrigerado, tempo_refrigerado, temp_ambiente, tempo_ambiente,
       modo_preparo, observacoes, embalagem_delivery_id, embalagem_delivery_quantidade, embalagens_delivery) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [nome, categoriaId, 1, 'por_unidade', 1, 0, preco || 0, 0, 0, 0, 0, 0, 0, 0, 0, '', '', null, null, null]
    );
    const produtoId = r?.lastInsertRowId;
    if (!produtoId) throw new Error('Não consegui salvar os produtos. Tente de novo.');
    const novo = { id: produtoId, nome };
    porNome.set(chave, novo);
    criadosAgora.add(chave);
    out.push({ itemId: it.id || null, produtoId: Number(produtoId), nome, preco, existia: false });
  }
  return out;
}

/** Produtos sem receita (sem ingrediente, receita base nem embalagem), dos mais antigos aos mais novos. */
export async function lerProdutosSemReceita(db) {
  const [prods, ings, preps, embs] = await Promise.all([
    ler(db, 'SELECT id, nome, preco_venda, categoria_id FROM produtos'),
    ler(db, 'SELECT produto_id FROM produto_ingredientes'),
    ler(db, 'SELECT produto_id FROM produto_preparos'),
    ler(db, 'SELECT produto_id FROM produto_embalagens'),
  ]);
  return produtosSemReceita(prods, ings, preps, embs);
}

/**
 * Fila antiga (jornada_missoes 'cardapio') → produtos, uma vez. Só limpa a
 * fila depois de salvar tudo. → número de produtos criados (0 = nada a fazer).
 */
export async function migrarFilaCardapio(db) {
  const fila = await lerFilaCardapio();
  if (fila.erro) return 0;
  const pend = pendentesDaFila(fila);
  if (!pend.length) return 0;
  const salvos = await salvarProdutosDoCardapio(db, pend);
  await salvarFilaCardapio([]);
  return salvos.filter((s) => !s.existia).length;
}
