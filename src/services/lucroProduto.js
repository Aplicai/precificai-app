/**
 * Lucro por venda de UM produto, com a mesma conta da Home ("Lucro R$ 0,40
 * por venda") e do preço: custo da unidade (ingredientes + receitas base +
 * embalagens ÷ rendimento) e a config do Financeiro (buildPricingConfig) em
 * breakeven.calcLucroVendaConfig.
 *
 * Usado na comemoração do 2º/3º produto pela Jornada da Home (rodada 3,
 * 17/12/2026: mostrar o lucro por unidade, não só o preço). Testado em
 * __tests__/lucroProduto.test.mjs com um banco falso.
 */
import {
  buildPricingConfig, calcCustoIngrediente, calcCustoPreparo, getDivisorRendimento,
} from '../utils/calculations';
import { calcLucroVendaConfig } from '../utils/breakeven';
import { isErrorResult } from '../database/dbResult';
import { precoSugeridoProduto } from '../utils/relatorios';

const lista = (r) => (Array.isArray(r) && !isErrorResult(r) ? r : null);

/**
 * @returns {Promise<number|null>} lucro em R$ por unidade vendida; null se o
 *   produto não tem preço/receita ou se alguma leitura falhou.
 */
export async function lucroPorVendaDoProduto(db, produtoId) {
  const linhas = await linhasDoProduto(db, produtoId);
  return linhas ? lucroDasLinhas(linhas) : null;
}

/**
 * Tour desktop v6 (080): o "Atualizar preço" de um produto mostra o lucro com
 * o preço digitado e o preço sugerido. → { custo, pc, sugerido } ou null (sem
 * receita ou leitura com erro). `lucroCom(preco)` faz a conta de um preço.
 */
export async function contaDoProduto(db, produtoId) {
  const linhas = await linhasDoProduto(db, produtoId);
  return linhas ? contaDasLinhas(linhas) : null;
}

/** A conta do custo, da config e do sugerido, sem banco (testada). */
export function contaDasLinhas({ produto, ings = [], preps = [], embs = [], cfgs = [], fixas = [], vars = [], fat = [] }) {
  if (!produto) return null;
  if (!ings.length && !preps.length && !embs.length) return null;
  const custoIng = ings.reduce((a, i) => a + calcCustoIngrediente(i.preco_por_kg || 0, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida), 0);
  const custoPr = preps.reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
  const custoEmb = embs.reduce((a, e) => a + (Number(e.preco_unitario) || 0) * (Number(e.quantidade_utilizada) || 0), 0);
  const custo = (custoIng + custoPr + custoEmb) / getDivisorRendimento(produto);
  if (!Number.isFinite(custo)) return null;
  const pc = buildPricingConfig({ cfgs, fixas, vars, fat });
  const sugerido = precoSugeridoProduto(custo, produto, pc);
  return {
    custo,
    pc,
    sugerido: Number.isFinite(sugerido) && sugerido > 0 ? sugerido : 0,
    lucroCom(preco) {
      if (!(Number(preco) > 0)) return null;
      const { lucro } = calcLucroVendaConfig(Number(preco), custo, pc);
      return Number.isFinite(lucro) ? lucro : null;
    },
  };
}

/**
 * Tour v6 (137): os últimos produtos com preço, com lucro por venda e preço
 * sugerido, para a comemoração contar só quem tem "preço certo"
 * (escolherComemoracao). Leitura com erro → lança (quem chama não comemora).
 * → [{ id, nome, preco, lucro, sugerido }]
 */
export async function produtosComPrecoEConta(db, limite = 6) {
  const n = Math.max(1, Math.min(20, Math.floor(Number(limite) || 6)));
  const rows = await db.getAllAsync(`SELECT id, nome, preco_venda FROM produtos WHERE preco_venda > 0 ORDER BY id DESC LIMIT ${n}`);
  if (!lista(rows)) throw new Error('produtos: leitura falhou');
  const out = [];
  for (const r of rows) {
    if (!r || !r.nome) continue;
    const preco = Number(r.preco_venda) || 0;
    let lucro = null;
    let sugerido = null;
    try {
      const conta = await contaDoProduto(db, r.id);
      if (conta) {
        lucro = conta.lucroCom(preco);
        sugerido = conta.sugerido > 0 ? conta.sugerido : null;
      }
    } catch (_) { /* sem a conta: conta como desconhecida */ }
    out.push({ id: r.id, nome: r.nome, preco, lucro, sugerido });
  }
  return out;
}

async function linhasDoProduto(db, produtoId) {
  const id = Number(produtoId);
  if (!db || !(id > 0)) return null;
  const [prods, ings, preps, embs, cfgs, fixas, vars, fat] = await Promise.all([
    db.getAllAsync('SELECT * FROM produtos WHERE id = ?', [id]),
    db.getAllAsync('SELECT pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.produto_id = ?', [id]),
    db.getAllAsync('SELECT pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id WHERE pp.produto_id = ?', [id]),
    db.getAllAsync('SELECT pe.quantidade_utilizada, em.preco_unitario FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id WHERE pe.produto_id = ?', [id]),
    db.getAllAsync('SELECT * FROM configuracao'),
    db.getAllAsync('SELECT * FROM despesas_fixas'),
    db.getAllAsync('SELECT * FROM despesas_variaveis'),
    db.getAllAsync('SELECT * FROM faturamento_mensal'),
  ]);
  const tudo = [prods, ings, preps, embs, cfgs, fixas, vars, fat].map(lista);
  if (tudo.some((x) => x == null)) return null;
  const [[p], li, lp, le, lc, lf, lv, lfat] = tudo;
  return { produto: p, ings: li, preps: lp, embs: le, cfgs: lc, fixas: lf, vars: lv, fat: lfat };
}

/** A conta, sem banco (testada). */
export function lucroDasLinhas({ produto, ings = [], preps = [], embs = [], cfgs = [], fixas = [], vars = [], fat = [] }) {
  if (!produto || !(Number(produto.preco_venda) > 0)) return null;
  if (!ings.length && !preps.length && !embs.length) return null; // sem receita: o lucro não diz nada
  const custoIng = ings.reduce((a, i) => a + calcCustoIngrediente(i.preco_por_kg || 0, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida), 0);
  const custoPr = preps.reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
  const custoEmb = embs.reduce((a, e) => a + (Number(e.preco_unitario) || 0) * (Number(e.quantidade_utilizada) || 0), 0);
  const custo = (custoIng + custoPr + custoEmb) / getDivisorRendimento(produto);
  const pc = buildPricingConfig({ cfgs, fixas, vars, fat });
  const { lucro } = calcLucroVendaConfig(Number(produto.preco_venda), custo, pc);
  return Number.isFinite(lucro) ? lucro : null;
}
