/**
 * Troca de unidade do ingrediente (g↔kg, mL↔L) converte as quantidades das
 * receitas; famílias diferentes não convertem (o form avisa).
 * Bug tour 7: 395 g virava 395 kg ao trocar o ingrediente para kg.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { markErrorResult } from '../src/database/dbResult.js';
import {
  fatorTrocaUnidade, converterQuantidadeUso, familiaUnidade, trocaPrecisaAviso,
  mensagemTrocaFamilia, converterUsosDoInsumo, contarReceitasDoInsumo,
  converterUsosDoPreparo, contarReceitasDoPreparo,
} from '../src/utils/conversaoUnidadeUso.js';

test('fatorTrocaUnidade: mesma família converte, famílias diferentes não', () => {
  assert.equal(fatorTrocaUnidade('g', 'kg'), 0.001);
  assert.equal(fatorTrocaUnidade('kg', 'g'), 1000);
  assert.equal(fatorTrocaUnidade('mL', 'L'), 0.001);
  assert.equal(fatorTrocaUnidade('L', 'mL'), 1000);
  assert.equal(fatorTrocaUnidade('g', 'g'), 1);
  assert.equal(fatorTrocaUnidade('un', 'un'), 1);
  assert.equal(fatorTrocaUnidade('ml', 'L'), 0.001); // caixa legada
  assert.equal(fatorTrocaUnidade('g', 'un'), null);
  assert.equal(fatorTrocaUnidade('kg', 'L'), null);
  assert.equal(fatorTrocaUnidade('un', 'mL'), null);
  assert.equal(fatorTrocaUnidade('Unidades', 'g'), null);
  assert.equal(fatorTrocaUnidade(null, 'g'), null);
});

test('converterQuantidadeUso: sem ruído de ponto flutuante', () => {
  assert.equal(converterQuantidadeUso(395, 0.001), 0.395);
  assert.equal(converterQuantidadeUso(0.395, 1000), 395);
  assert.equal(converterQuantidadeUso(0.1, 1000), 100);
  assert.equal(converterQuantidadeUso(1.5, 1000), 1500);
  assert.equal(converterQuantidadeUso(33.3333, 0.001), 0.0333333);
});

test('familiaUnidade e trocaPrecisaAviso', () => {
  assert.equal(familiaUnidade('kg'), 'peso');
  assert.equal(familiaUnidade('L'), 'volume');
  assert.equal(familiaUnidade('un'), 'unidade');
  assert.equal(trocaPrecisaAviso('g', 'kg'), false);
  assert.equal(trocaPrecisaAviso('g', 'g'), false);
  assert.equal(trocaPrecisaAviso('g', 'un'), true);
  assert.equal(trocaPrecisaAviso('kg', 'L'), true);
});

test('mensagemTrocaFamilia: número de receitas e famílias', () => {
  assert.equal(mensagemTrocaFamilia(3, 'g', 'un'),
    'Esse ingrediente está em 3 receitas. Trocar de peso para unidade muda as quantidades delas; confira cada receita depois.');
  assert.match(mensagemTrocaFamilia(1, 'kg', 'L'), /em 1 receita\. Trocar de peso para volume/);
  assert.match(mensagemTrocaFamilia(null, 'kg', 'un'), /pode estar em receitas/);
});

function fakeDb(state, { erroEm = null, falharUpdateEm = null } = {}) {
  const updates = [];
  const tabelaDe = (sql) => sql.match(/FROM (\w+)/)[1];
  return {
    updates,
    async getAllAsync(sql, params) {
      const t = tabelaDe(sql);
      if (erroEm === t) return markErrorResult([], 'falha simulada');
      if (!state[t]) throw new Error('no such table: ' + t);
      const id = params[0];
      return state[t].filter(r => (r.materia_prima_id ?? r.item_id) === id && (r.tipo == null || r.tipo === 'materia_prima'));
    },
    async runAsync(sql, params) {
      const m = sql.match(/^UPDATE (\w+) SET (\w+) = \? WHERE id = \?$/);
      assert.ok(m, 'UPDATE simples por id: ' + sql);
      const [, t, col] = m;
      if (falharUpdateEm && falharUpdateEm(t, params[1], updates.length)) throw new Error('falha no update');
      updates.push({ t, col, val: params[0], id: params[1] });
      const row = state[t].find(r => r.id === params[1]);
      row[col] = params[0];
      return { changes: 1 };
    },
  };
}

function estado() {
  return {
    produto_ingredientes: [
      { id: 1, produto_id: 10, materia_prima_id: 7, quantidade_utilizada: 395 },
      { id: 2, produto_id: 11, materia_prima_id: 7, quantidade_utilizada: 100 },
      { id: 3, produto_id: 11, materia_prima_id: 8, quantidade_utilizada: 50 }, // outro ingrediente
    ],
    preparo_ingredientes: [
      { id: 5, preparo_id: 20, materia_prima_id: 7, quantidade_utilizada: 250 },
      { id: 6, preparo_id: 20, materia_prima_id: 7, quantidade_utilizada: 0 }, // vazio fica
    ],
    delivery_produto_itens: [
      { id: 9, delivery_produto_id: 30, tipo: 'materia_prima', item_id: 7, quantidade: 20 },
      { id: 10, delivery_produto_id: 30, tipo: 'produto', item_id: 7, quantidade: 2 }, // produto 7, não o ingrediente
    ],
    delivery_combo_itens: [
      { id: 12, combo_id: 40, tipo: 'materia_prima', item_id: 7, quantidade: 30 },
    ],
  };
}

test('converterUsosDoInsumo: g→kg converte produtos, receitas base e delivery', async () => {
  const s = estado();
  const db = fakeDb(s);
  const r = await converterUsosDoInsumo(db, 7, fatorTrocaUnidade('g', 'kg'));
  assert.equal(s.produto_ingredientes[0].quantidade_utilizada, 0.395);
  assert.equal(s.produto_ingredientes[1].quantidade_utilizada, 0.1);
  assert.equal(s.produto_ingredientes[2].quantidade_utilizada, 50);
  assert.equal(s.preparo_ingredientes[0].quantidade_utilizada, 0.25);
  assert.equal(s.preparo_ingredientes[1].quantidade_utilizada, 0);
  assert.equal(s.delivery_produto_itens[0].quantidade, 0.02);
  assert.equal(s.delivery_produto_itens[1].quantidade, 2);
  assert.equal(s.delivery_combo_itens[0].quantidade, 0.03);
  assert.equal(r.linhas, 5);
  assert.equal(r.receitas, 3); // produtos 10, 11 + receita base 20
});

test('converterUsosDoInsumo: kg→g e volta dá o mesmo número', async () => {
  const s = estado();
  const db = fakeDb(s);
  await converterUsosDoInsumo(db, 7, fatorTrocaUnidade('g', 'kg'));
  await converterUsosDoInsumo(db, 7, fatorTrocaUnidade('kg', 'g'));
  assert.equal(s.produto_ingredientes[0].quantidade_utilizada, 395);
  assert.equal(s.preparo_ingredientes[0].quantidade_utilizada, 250);
});

test('converterUsosDoInsumo: fator 1 ou null não grava nada', async () => {
  const s = estado();
  const db = fakeDb(s);
  await converterUsosDoInsumo(db, 7, 1);
  await converterUsosDoInsumo(db, 7, null);
  assert.equal(db.updates.length, 0);
});

test('converterUsosDoInsumo: erro de leitura lança e não grava nada', async () => {
  const s = estado();
  const db = fakeDb(s, { erroEm: 'preparo_ingredientes' });
  await assert.rejects(() => converterUsosDoInsumo(db, 7, 0.001), (e) => e.isDbReadError === true);
  assert.equal(db.updates.length, 0);
  assert.equal(s.produto_ingredientes[0].quantidade_utilizada, 395);
});

test('converterUsosDoInsumo: tabela de delivery ausente (legado) não impede a conversão', async () => {
  const s = estado();
  delete s.delivery_combo_itens;
  const db = fakeDb(s);
  const r = await converterUsosDoInsumo(db, 7, 0.001);
  assert.equal(r.linhas, 4);
  assert.equal(s.produto_ingredientes[0].quantidade_utilizada, 0.395);
});

test('converterUsosDoInsumo: falha no meio desfaz o que já gravou', async () => {
  const s = estado();
  const db = fakeDb(s, { falharUpdateEm: (t) => t === 'preparo_ingredientes' });
  await assert.rejects(() => converterUsosDoInsumo(db, 7, 0.001));
  assert.equal(s.produto_ingredientes[0].quantidade_utilizada, 395);
  assert.equal(s.produto_ingredientes[1].quantidade_utilizada, 100);
});

test('converterUsosDoInsumo: reverter() desfaz tudo (ingrediente não salvou)', async () => {
  const s = estado();
  const db = fakeDb(s);
  const r = await converterUsosDoInsumo(db, 7, 0.001);
  await r.reverter();
  assert.equal(s.produto_ingredientes[0].quantidade_utilizada, 395);
  assert.equal(s.preparo_ingredientes[0].quantidade_utilizada, 250);
  assert.equal(s.delivery_combo_itens[0].quantidade, 30);
});

test('contarReceitasDoInsumo: produtos + receitas base distintos; erro → null', async () => {
  assert.equal(await contarReceitasDoInsumo(fakeDb(estado()), 7), 3);
  assert.equal(await contarReceitasDoInsumo(fakeDb(estado()), 99), 0);
  assert.equal(await contarReceitasDoInsumo(fakeDb(estado(), { erroEm: 'produto_ingredientes' }), 7), null);
});

// ---- Receita base: unidade de rendimento ----
function fakeDbPreparo(state, { erroEm = null, falharUpdateEm = null } = {}) {
  const updates = [];
  return {
    updates,
    async getAllAsync(sql, params) {
      const t = sql.match(/FROM (\w+)/)[1];
      if (erroEm === t) return markErrorResult([], 'falha simulada');
      if (!state[t]) throw new Error('no such table: ' + t);
      const id = params[0];
      if (t === 'produto_preparos') return state[t].filter(r => r.preparo_id === id);
      if (t === 'preparo_subpreparos') return state[t].filter(r => r.sub_preparo_id === id);
      return state[t].filter(r => r.item_id === id && r.tipo === 'preparo');
    },
    async runAsync(sql, params) {
      const m = sql.match(/^UPDATE (\w+) SET (\w+) = \? WHERE id = \?$/);
      assert.ok(m, 'UPDATE simples por id: ' + sql);
      const [, t, col] = m;
      if (falharUpdateEm && falharUpdateEm(t)) throw new Error('falha no update');
      updates.push({ t, id: params[1] });
      state[t].find(r => r.id === params[1])[col] = params[0];
      return { changes: 1 };
    },
  };
}
function estadoPreparo() {
  return {
    produto_preparos: [
      { id: 1, produto_id: 10, preparo_id: 5, quantidade_utilizada: 50 },
      { id: 2, produto_id: 11, preparo_id: 5, quantidade_utilizada: 120 },
      { id: 3, produto_id: 11, preparo_id: 6, quantidade_utilizada: 80 }, // outra receita
    ],
    preparo_subpreparos: [
      { id: 7, preparo_id: 20, sub_preparo_id: 5, quantidade_utilizada: 300 }, // usada pela receita 20
      { id: 8, preparo_id: 5, sub_preparo_id: 6, quantidade_utilizada: 40 },   // sub-receita DENTRO dela: não muda
    ],
    delivery_produto_itens: [
      { id: 9, delivery_produto_id: 30, tipo: 'preparo', item_id: 5, quantidade: 25 },
      { id: 10, delivery_produto_id: 30, tipo: 'materia_prima', item_id: 5, quantidade: 3 },
    ],
    delivery_combo_itens: [
      { id: 12, combo_id: 40, tipo: 'preparo', item_id: 5, quantidade: 200 },
    ],
  };
}

test('converterUsosDoPreparo: g→kg converte produtos, receitas que a usam e delivery', async () => {
  const s = estadoPreparo();
  const r = await converterUsosDoPreparo(fakeDbPreparo(s), 5, fatorTrocaUnidade('g', 'kg'));
  assert.equal(s.produto_preparos[0].quantidade_utilizada, 0.05);
  assert.equal(s.produto_preparos[1].quantidade_utilizada, 0.12);
  assert.equal(s.produto_preparos[2].quantidade_utilizada, 80);
  assert.equal(s.preparo_subpreparos[0].quantidade_utilizada, 0.3);
  assert.equal(s.preparo_subpreparos[1].quantidade_utilizada, 40);
  assert.equal(s.delivery_produto_itens[0].quantidade, 0.025);
  assert.equal(s.delivery_produto_itens[1].quantidade, 3);
  assert.equal(s.delivery_combo_itens[0].quantidade, 0.2);
  assert.equal(r.linhas, 5);
  assert.equal(r.receitas, 3); // produtos 10, 11 + receita base 20
});

test('converterUsosDoPreparo: L→mL multiplica por 1000', async () => {
  const s = estadoPreparo();
  await converterUsosDoPreparo(fakeDbPreparo(s), 5, fatorTrocaUnidade('L', 'mL'));
  assert.equal(s.produto_preparos[0].quantidade_utilizada, 50000);
});

test('converterUsosDoPreparo: erro de leitura lança sem gravar; falha no meio desfaz', async () => {
  const s1 = estadoPreparo();
  const db1 = fakeDbPreparo(s1, { erroEm: 'preparo_subpreparos' });
  await assert.rejects(() => converterUsosDoPreparo(db1, 5, 0.001), (e) => e.isDbReadError === true);
  assert.equal(db1.updates.length, 0);
  const s2 = estadoPreparo();
  await assert.rejects(() => converterUsosDoPreparo(fakeDbPreparo(s2, { falharUpdateEm: (t) => t === 'delivery_combo_itens' }), 5, 0.001));
  assert.equal(s2.produto_preparos[0].quantidade_utilizada, 50);
  assert.equal(s2.preparo_subpreparos[0].quantidade_utilizada, 300);
  assert.equal(s2.delivery_produto_itens[0].quantidade, 25);
});

test('converterUsosDoPreparo: sem tabela de sub-receitas (legado) segue convertendo', async () => {
  const s = estadoPreparo();
  delete s.preparo_subpreparos;
  const r = await converterUsosDoPreparo(fakeDbPreparo(s), 5, 0.001);
  assert.equal(r.linhas, 4);
  assert.equal(s.produto_preparos[0].quantidade_utilizada, 0.05);
});

test('contarReceitasDoPreparo e mensagem da receita base', async () => {
  assert.equal(await contarReceitasDoPreparo(fakeDbPreparo(estadoPreparo()), 5), 3);
  assert.equal(await contarReceitasDoPreparo(fakeDbPreparo(estadoPreparo()), 99), 0);
  assert.equal(await contarReceitasDoPreparo(fakeDbPreparo(estadoPreparo(), { erroEm: 'produto_preparos' }), 5), null);
  assert.equal(mensagemTrocaFamilia(2, 'kg', 'un', 'Essa receita base'),
    'Essa receita base está em 2 receitas. Trocar de peso para unidade muda as quantidades delas; confira cada receita depois.');
});
