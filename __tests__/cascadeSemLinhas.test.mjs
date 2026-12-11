/**
 * Regressão — cascata zerava o custo de receitas base (auditoria 12/2026).
 *
 * recalcularPreparo gravava custo_por_kg = 0 e custo_total = 0 quando:
 *  - a receita não tinha nenhuma linha (insumo, sub-receita, embalagem) —
 *    custo digitado à mão era apagado a cada "Atualizar preços";
 *  - a leitura com JOIN falhava (o wrapper devolve [] MARCADO como erro), e o
 *    erro virava "sem ingredientes".
 * Agora: sem linhas → não grava; erro de leitura → lança e não grava.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { markErrorResult, DbReadError } from '../src/database/dbResult.js';

const cascade = await import('../src/services/cascadeRecalc.js');

function fakeDb(state, { erroEm = null } = {}) {
  const findId = (arr, id) => (arr || []).find(r => r.id === id) || null;
  const updates = [];
  return {
    updates,
    async getFirstAsync(sql, params = []) {
      if (sql.includes('FROM preparos WHERE id')) return findId(state.preparos, params[0]);
      throw new Error('fakeDb.getFirstAsync: ' + sql);
    },
    async getAllAsync(sql, params = []) {
      const erro = (tabela) => erroEm === tabela ? markErrorResult([], 'falha simulada') : null;
      if (sql.includes('FROM preparo_ingredientes pi JOIN materias_primas')) {
        return erro('preparo_ingredientes') || (state.preparoIngs || []).filter(r => r.preparo_id === params[0]).map(r => {
          const mp = findId(state.materias, r.materia_prima_id);
          return { quantidade_utilizada: r.quantidade_utilizada, preco_por_kg: mp.preco_por_kg, unidade_medida: mp.unidade_medida };
        });
      }
      if (sql.includes('FROM preparo_subpreparos ps JOIN preparos')) {
        return erro('preparo_subpreparos') || (state.subpreparos || []).filter(r => r.preparo_id === params[0]).map(r => {
          const pr = findId(state.preparos, r.sub_preparo_id);
          return { quantidade_utilizada: r.quantidade_utilizada, custo_por_kg: pr.custo_por_kg, unidade_medida: pr.unidade_medida };
        });
      }
      if (sql.includes('FROM preparo_embalagens')) {
        return erro('preparo_embalagens') || (state.preparoEmbs || []).filter(r => r.preparo_id === params[0]).map(r => {
          const e = findId(state.embalagens, r.embalagem_id);
          return { quantidade_utilizada: r.quantidade_utilizada, preco_unitario: e.preco_unitario };
        });
      }
      if (sql.startsWith('SELECT id FROM preparos ORDER BY')) return erro('snapshot') || (state.preparos || []).map(p => ({ id: p.id, custo_por_kg: p.custo_por_kg }));
      if (sql.startsWith('SELECT id, custo_por_kg FROM preparos')) return (state.preparos || []).map(p => ({ id: p.id, custo_por_kg: p.custo_por_kg }));
      if (sql.startsWith('SELECT id FROM preparos')) return erro('lista') || (state.preparos || []).map(p => ({ id: p.id }));
      throw new Error('fakeDb.getAllAsync: ' + sql);
    },
    async runAsync(sql, params = []) {
      updates.push([sql, params]);
      const m = sql.match(/^UPDATE preparos SET custo_por_kg = \?, custo_total = \? WHERE id = \?/);
      if (m) {
        const p = findId(state.preparos, params[2]);
        if (p) { p.custo_por_kg = params[0]; p.custo_total = params[1]; }
      }
      return { changes: 1 };
    },
  };
}

const estado = () => ({
  materias: [{ id: 1, preco_por_kg: 10, unidade_medida: 'g' }],
  preparos: [
    // Receita com custo digitado à mão, sem nenhuma linha.
    { id: 10, rendimento_total: 1000, unidade_medida: 'g', custo_por_kg: 25, custo_total: 25 },
    // Receita normal: 500 g × R$ 10/kg = R$ 5.
    { id: 20, rendimento_total: 1000, unidade_medida: 'g', custo_por_kg: 4, custo_total: 4 },
  ],
  preparoIngs: [{ preparo_id: 20, materia_prima_id: 1, quantidade_utilizada: 500 }],
});

test('receita sem nenhuma linha: recalcularPreparo NÃO grava (custo manual fica)', async () => {
  const st = estado();
  const db = fakeDb(st);
  const r = await cascade.recalcularPreparo(db, 10);
  assert.equal(r, null);
  assert.equal(db.updates.length, 0);
  assert.equal(st.preparos[0].custo_por_kg, 25);
  assert.equal(st.preparos[0].custo_total, 25);
});

test('receita com linhas continua sendo recalculada', async () => {
  const st = estado();
  const db = fakeDb(st);
  const r = await cascade.recalcularPreparo(db, 20);
  assert.ok(Math.abs(r.custoTotal - 5) < 1e-9);
  assert.ok(Math.abs(st.preparos[1].custo_por_kg - 5) < 1e-9);
});

for (const tabela of ['preparo_ingredientes', 'preparo_subpreparos', 'preparo_embalagens']) {
  test(`erro de leitura em ${tabela}: lança e não grava 0`, async () => {
    const st = estado();
    const db = fakeDb(st, { erroEm: tabela });
    await assert.rejects(() => cascade.recalcularPreparo(db, 20), DbReadError);
    assert.equal(db.updates.length, 0);
    assert.equal(st.preparos[1].custo_por_kg, 4);
  });
}

test('recalcularTodosPreparos: pula receita sem linhas e não zera nada com erro de JOIN', async () => {
  const st = estado();
  await cascade.recalcularTodosPreparos(fakeDb(st));
  assert.equal(st.preparos[0].custo_por_kg, 25);
  assert.ok(Math.abs(st.preparos[1].custo_por_kg - 5) < 1e-9);

  const st2 = estado();
  const db2 = fakeDb(st2, { erroEm: 'preparo_ingredientes' });
  await cascade.recalcularTodosPreparos(db2);
  assert.equal(db2.updates.length, 0);
  assert.equal(st2.preparos[0].custo_por_kg, 25);
  assert.equal(st2.preparos[1].custo_por_kg, 4);
});

test('recalcularTodosPreparos: lista de receitas com erro não faz nada', async () => {
  const st = estado();
  const db = fakeDb(st, { erroEm: 'lista' });
  assert.equal(await cascade.recalcularTodosPreparos(db), 0);
  assert.equal(db.updates.length, 0);
});
