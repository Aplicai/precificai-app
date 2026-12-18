/**
 * C18 (tour 9): "Salvando…" do ingrediente levava ~5 s. Cada consulta do
 * supabaseDb é uma ida ao servidor (PostgREST); o que pesa é quantas vão EM
 * FILA. Aqui cada consulta do DB fake demora LAT ms e medimos o tempo total.
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/perfCascadeInsumo.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';

const cascade = await import('../src/services/cascadeRecalc.js');
const calc = await import('../src/utils/calculations.js');

const LAT = 15;
const espera = () => new Promise((ok) => setTimeout(ok, LAT));

// 3 receitas base usam o ingrediente 1; cada uma tem 5 ingredientes.
function estado() {
  const materias = Array.from({ length: 11 }, (_, i) => ({ id: i + 1, preco_por_kg: 10 + i, unidade_medida: 'g' }));
  const preparos = [100, 200, 300].map((id) => ({ id, rendimento_total: 1000, unidade_medida: 'g', custo_por_kg: 0 }));
  const preparoIngs = [];
  for (const p of preparos) {
    preparoIngs.push({ preparo_id: p.id, materia_prima_id: 1, quantidade_utilizada: 100 });
    for (let k = 0; k < 4; k++) preparoIngs.push({ preparo_id: p.id, materia_prima_id: 2 + ((p.id / 100) * 3 + k) % 10, quantidade_utilizada: 50 });
  }
  return { materias, preparos, preparoIngs };
}

function fakeDb(st) {
  const db = { chamadas: 0 };
  const find = (arr, id) => arr.find((r) => r.id === id) || null;
  db.getFirstAsync = async (sql, params = []) => {
    db.chamadas++; await espera();
    if (sql.includes('FROM preparos WHERE id')) return find(st.preparos, params[0]);
    throw new Error('getFirst ' + sql);
  };
  db.getAllAsync = async (sql, params = []) => {
    db.chamadas++; await espera();
    // JOIN no wrapper = 2 idas ao servidor (tabela principal + joinada).
    if (/ JOIN /.test(sql)) { db.chamadas++; await espera(); }
    if (sql.includes('FROM preparo_ingredientes pi JOIN materias_primas')) {
      return st.preparoIngs.filter((r) => r.preparo_id === params[0]).map((r) => {
        const mp = find(st.materias, r.materia_prima_id);
        return { quantidade_utilizada: r.quantidade_utilizada, materia_prima_id: r.materia_prima_id, preco_por_kg: mp.preco_por_kg, unidade_medida: mp.unidade_medida };
      });
    }
    if (sql.includes('FROM preparo_ingredientes WHERE materia_prima_id')) {
      return st.preparoIngs.filter((r) => r.materia_prima_id === params[0]).map((r) => ({ preparo_id: r.preparo_id, quantidade_utilizada: r.quantidade_utilizada }));
    }
    if (sql.includes('DISTINCT preparo_id FROM preparo_ingredientes')) {
      return [...new Set(st.preparoIngs.filter((r) => r.materia_prima_id === params[0]).map((r) => r.preparo_id))].map((preparo_id) => ({ preparo_id }));
    }
    if (sql.includes('preparo_subpreparos') || sql.includes('preparo_embalagens')) return [];
    throw new Error('getAll ' + sql);
  };
  db.runAsync = async (sql, params = []) => {
    db.chamadas++; await espera();
    if (sql.startsWith('UPDATE preparos SET custo_por_kg')) { const p = find(st.preparos, params[2]); if (p) { p.custo_por_kg = params[0]; p.custo_total = params[1]; } }
    return { changes: 1 };
  };
  return db;
}

// Como era (inline no MateriaPrimaForm até o tour 9), para comparar.
async function cascataAntiga(db, insumoId) {
  const afetados = await db.getAllAsync('SELECT DISTINCT preparo_id FROM preparo_ingredientes WHERE materia_prima_id = ?', [insumoId]);
  for (const row of afetados) {
    const ings = await db.getAllAsync('SELECT pi.quantidade_utilizada, pi.materia_prima_id, mp.preco_por_kg, mp.unidade_medida FROM preparo_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.preparo_id = ?', [row.preparo_id]);
    for (const ing of ings) {
      await db.runAsync('UPDATE preparo_ingredientes SET custo=? WHERE preparo_id=? AND materia_prima_id=?', [calc.calcCustoIngrediente(ing.preco_por_kg, ing.quantidade_utilizada, 'g', 'g'), row.preparo_id, ing.materia_prima_id]);
    }
  }
  // recalcularPreparosDoInsumo com recalcularPreparo em fila (4 leituras + 1 gravação cada).
  const direct = await db.getAllAsync('SELECT DISTINCT preparo_id FROM preparo_ingredientes WHERE materia_prima_id = ?', [insumoId]);
  for (const r of direct) {
    await db.getFirstAsync('SELECT * FROM preparos WHERE id = ?', [r.preparo_id]);
    await db.getAllAsync('SELECT pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM preparo_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.preparo_id = ?', [r.preparo_id]);
    await db.getAllAsync('SELECT ps.quantidade_utilizada FROM preparo_subpreparos ps JOIN preparos pr ON pr.id = ps.sub_preparo_id WHERE ps.preparo_id = ?', [r.preparo_id]);
    await db.getAllAsync('SELECT pe.quantidade_utilizada FROM preparo_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id WHERE pe.preparo_id = ?', [r.preparo_id]);
    await db.runAsync('UPDATE preparos SET custo_por_kg = ?, custo_total = ? WHERE id = ?', [0, 0, r.preparo_id]);
  }
  await db.getAllAsync('SELECT DISTINCT preparo_id FROM preparo_subpreparos WHERE sub_preparo_id IN (?)', []);
}

test('C18: propagar o preço do ingrediente — mesmo resultado, bem menos espera em fila', async () => {
  const stA = estado();
  const dbA = fakeDb(stA);
  let t = Date.now();
  await cascataAntiga(dbA, 1);
  const antes = Date.now() - t;

  const stN = estado();
  stN.materias[0].preco_por_kg = 20; // novo preço do ingrediente 1
  const dbN = fakeDb(stN);
  t = Date.now();
  const ids = await cascade.propagarPrecoDoInsumo(dbN, 1, { precoPorKg: 20, unidade: 'g' });
  const depois = Date.now() - t;

  console.log(`[C18] cascata do ingrediente: antes ${antes} ms / ${dbA.chamadas} idas; depois ${depois} ms / ${dbN.chamadas} idas (latência ${LAT} ms cada)`);
  assert.deepEqual(ids.sort(), [100, 200, 300]);
  // Receita 100: 100 g do ingrediente 1 a R$ 20/kg = 2,00 + os outros 4.
  const p100 = stN.preparos.find((p) => p.id === 100);
  const outros = stN.preparoIngs.filter((r) => r.preparo_id === 100 && r.materia_prima_id !== 1)
    .reduce((a, r) => a + calc.calcCustoIngrediente(stN.materias.find((m) => m.id === r.materia_prima_id).preco_por_kg, r.quantidade_utilizada, 'g', 'g'), 0);
  assert.ok(Math.abs(p100.custo_total - (2 + outros)) < 1e-9);
  assert.ok(depois * 4 < antes, `esperava ≥ 4× mais rápido: antes ${antes} ms, depois ${depois} ms`);
});
