/**
 * Troca de unidade de um ingrediente × quantidades das receitas.
 *
 * As quantidades de uso (produto_ingredientes, preparo_ingredientes e itens de
 * delivery do tipo 'materia_prima') ficam gravadas NA UNIDADE DO INGREDIENTE.
 * Trocar o ingrediente de g para kg sem converter fazia "395 g" virar "395 kg"
 * e o custo da receita explodir (tour 7: margem caiu para 3,6%).
 *
 *  - Mesma família (g↔kg, mL↔L): converte todas as quantidades pelo fator.
 *  - Famílias diferentes (peso ↔ volume ↔ unidade): não há fator; o form
 *    avisa quantas receitas usam o ingrediente antes de trocar.
 *
 * O SQL aqui é o que o wrapper supabaseDb.js entende (sqlParse.js): SELECT com
 * WHERE col = ? [AND col = ?] e UPDATE ... SET col = ? WHERE id = ? (uma linha
 * por vez, sem expressão aritmética).
 */
import { isErrorResult, DbReadError, MSG_LEITURA } from '../database/dbResult';

const CANONICA = { g: 'g', G: 'g', kg: 'kg', KG: 'kg', Kg: 'kg', ml: 'mL', mL: 'mL', ML: 'mL', l: 'L', L: 'L', un: 'un', UN: 'un', Un: 'un' };
// Tamanho de cada unidade na base da família (g, mL ou un).
const BASE = { g: { familia: 'peso', fator: 1 }, kg: { familia: 'peso', fator: 1000 }, mL: { familia: 'volume', fator: 1 }, L: { familia: 'volume', fator: 1000 }, un: { familia: 'unidade', fator: 1 } };

export function unidadeCanonica(u) {
  if (typeof u !== 'string') return null;
  return CANONICA[u.trim()] || null;
}

/** 'peso' | 'volume' | 'unidade' | null (unidade desconhecida). */
export function familiaUnidade(u) {
  const c = unidadeCanonica(u);
  return c ? BASE[c].familia : null;
}

/**
 * Fator para levar uma quantidade escrita em `de` para `para`:
 * g→kg 0.001, kg→g 1000, mL→L 0.001, L→mL 1000, mesma unidade 1.
 * Famílias diferentes ou unidade desconhecida → null (não dá para converter).
 */
export function fatorTrocaUnidade(de, para) {
  const a = unidadeCanonica(de);
  const b = unidadeCanonica(para);
  if (!a || !b) return null;
  if (BASE[a].familia !== BASE[b].familia) return null;
  return BASE[a].fator / BASE[b].fator;
}

/** Quantidade convertida sem ruído de ponto flutuante (0.395 × 1000 = 395, não 395.00000000000006). */
export function converterQuantidadeUso(quantidade, fator) {
  const q = Number(quantidade);
  if (!Number.isFinite(q)) return quantidade;
  return Number((q * fator).toPrecision(12));
}

/** Toda troca que não é "mesma unidade" nem conversível precisa de aviso. */
export function trocaPrecisaAviso(de, para) {
  return unidadeCanonica(de) !== unidadeCanonica(para) && fatorTrocaUnidade(de, para) === null;
}

/** Texto do modal de troca entre famílias. */
export function mensagemTrocaFamilia(nReceitas, de, para, sujeito = 'Esse ingrediente') {
  const nome = { peso: 'peso', volume: 'volume', unidade: 'unidade' };
  const fa = nome[familiaUnidade(de)] || de;
  const fb = nome[familiaUnidade(para)] || para;
  const onde = nReceitas == null
    ? `${sujeito} pode estar em receitas.`
    : `${sujeito} está em ${nReceitas} ${nReceitas === 1 ? 'receita' : 'receitas'}.`;
  return `${onde} Trocar de ${fa} para ${fb} muda as quantidades delas; confira cada receita depois.`;
}

// Onde a quantidade de uso de um ingrediente fica gravada.
const USOS_INSUMO = [
  { tabela: 'produto_ingredientes', col: 'quantidade_utilizada', ref: 'produto_id', sql: 'SELECT id, produto_id, quantidade_utilizada FROM produto_ingredientes WHERE materia_prima_id = ?', obrigatoria: true },
  { tabela: 'preparo_ingredientes', col: 'quantidade_utilizada', ref: 'preparo_id', sql: 'SELECT id, preparo_id, quantidade_utilizada FROM preparo_ingredientes WHERE materia_prima_id = ?', obrigatoria: true },
  { tabela: 'delivery_produto_itens', col: 'quantidade', ref: 'delivery_produto_id', sql: "SELECT id, delivery_produto_id, quantidade FROM delivery_produto_itens WHERE item_id = ? AND tipo = 'materia_prima'" },
  { tabela: 'delivery_combo_itens', col: 'quantidade', ref: 'combo_id', sql: "SELECT id, combo_id, quantidade FROM delivery_combo_itens WHERE item_id = ? AND tipo = 'materia_prima'" },
];

// Onde a quantidade de uso de uma RECEITA BASE fica gravada (na unidade de
// rendimento dela): produtos, outras receitas base (como sub-receita) e itens
// de delivery do tipo 'preparo'. As sub-receitas DENTRO dela (preparo_id = ela)
// estão na unidade de cada sub-receita e não mudam.
const USOS_PREPARO = [
  { tabela: 'produto_preparos', col: 'quantidade_utilizada', ref: 'produto_id', sql: 'SELECT id, produto_id, quantidade_utilizada FROM produto_preparos WHERE preparo_id = ?', obrigatoria: true },
  { tabela: 'preparo_subpreparos', col: 'quantidade_utilizada', ref: 'preparo_id', sql: 'SELECT id, preparo_id, quantidade_utilizada FROM preparo_subpreparos WHERE sub_preparo_id = ?', receita: true },
  { tabela: 'delivery_produto_itens', col: 'quantidade', ref: 'delivery_produto_id', sql: "SELECT id, delivery_produto_id, quantidade FROM delivery_produto_itens WHERE item_id = ? AND tipo = 'preparo'" },
  { tabela: 'delivery_combo_itens', col: 'quantidade', ref: 'combo_id', sql: "SELECT id, combo_id, quantidade FROM delivery_combo_itens WHERE item_id = ? AND tipo = 'preparo'" },
];

// Leitura que distingue ERRO de "vazio": erro marcado do wrapper lança.
// Tabela opcional (delivery) que não existe no SQLite legado → [].
async function lerUsos(db, uso, insumoId) {
  let rows;
  try {
    rows = await db.getAllAsync(uso.sql, [insumoId]);
  } catch (e) {
    if (!uso.obrigatoria) return [];
    throw new DbReadError(MSG_LEITURA, (e && e.message) || null);
  }
  if (isErrorResult(rows)) throw new DbReadError(MSG_LEITURA, uso.tabela);
  return Array.isArray(rows) ? rows : [];
}

/**
 * Quantas receitas (produtos + receitas base, distintos) usam o ingrediente.
 * Leitura com erro → null (o aviso cai no texto genérico).
 */
async function contarReceitas(db, usos, id) {
  try {
    let n = 0;
    for (const uso of usos.filter(u => u.obrigatoria || u.receita)) {
      const rows = await lerUsos(db, uso, id);
      n += new Set(rows.map(r => r[uso.ref])).size;
    }
    return n;
  } catch (_) {
    return null;
  }
}
export function contarReceitasDoInsumo(db, insumoId) { return contarReceitas(db, USOS_INSUMO, insumoId); }
/** Produtos + outras receitas base que usam esta receita base. Erro → null. */
export function contarReceitasDoPreparo(db, preparoId) { return contarReceitas(db, USOS_PREPARO, preparoId); }

/**
 * Converte todas as quantidades de uso do ingrediente pelo `fator`.
 * Lê TUDO antes de gravar (erro de leitura → lança e nada muda). Se uma
 * gravação falhar no meio, desfaz as já feitas (melhor esforço) e lança.
 * Devolve { linhas, receitas, reverter } — `reverter()` desfaz tudo (usado se
 * a gravação do próprio ingrediente falhar depois).
 */
export function converterUsosDoInsumo(db, insumoId, fator) { return converterUsos(db, USOS_INSUMO, insumoId, fator); }
/** Igual a converterUsosDoInsumo, para a unidade de rendimento de uma receita base. */
export function converterUsosDoPreparo(db, preparoId, fator) { return converterUsos(db, USOS_PREPARO, preparoId, fator); }

async function converterUsos(db, usos, insumoId, fator) {
  if (!(Number.isFinite(fator) && fator > 0) || fator === 1) {
    return { linhas: 0, receitas: 0, reverter: async () => {} };
  }
  // Tour 15 (rodada 16): trocar g→kg ficava ~4 s em "Salvando…". As 4
  // leituras iam uma atrás da outra e cada linha era regravada sozinha, em
  // fila. Agora as leituras vão juntas e as gravações também (linhas
  // diferentes, por id: a ordem não muda o resultado).
  const lidos = await Promise.all(usos.map(async (uso) => ({ uso, rows: await lerUsos(db, uso, insumoId) })));
  const feitos = [];
  const reverter = async () => {
    const lista = [...feitos];
    feitos.length = 0;
    await Promise.all(lista.map((f) => Promise.resolve()
      .then(() => db.runAsync(`UPDATE ${f.tabela} SET ${f.col} = ? WHERE id = ?`, [f.antes, f.id]))
      .catch(() => { /* melhor esforço */ })));
  };
  let receitas = 0;
  const tarefas = [];
  for (const { uso, rows } of lidos) {
    const refs = new Set();
    for (const r of rows) {
      const antes = r[uso.col];
      const n = Number(antes);
      if (!Number.isFinite(n) || n === 0) continue; // vazio/0 fica como está
      tarefas.push({ tabela: uso.tabela, col: uso.col, id: r.id, antes, depois: converterQuantidadeUso(n, fator) });
      refs.add(r[uso.ref]);
    }
    if (uso.obrigatoria || uso.receita) receitas += refs.size;
  }
  const res = await Promise.allSettled(tarefas.map((t) => Promise.resolve()
    .then(() => db.runAsync(`UPDATE ${t.tabela} SET ${t.col} = ? WHERE id = ?`, [t.depois, t.id]))));
  res.forEach((r, i) => {
    if (r.status === 'fulfilled') { const { depois, ...f } = tarefas[i]; feitos.push(f); }
  });
  const falha = res.find((r) => r.status === 'rejected');
  if (falha) {
    await reverter();
    throw falha.reason;
  }
  const linhas = feitos.length;
  return { linhas, receitas, reverter };
}
