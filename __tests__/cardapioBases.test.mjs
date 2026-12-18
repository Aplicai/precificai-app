/**
 * Rodada 5 (C09): receitas base e ingredientes do cardápio vão para o lugar
 * certo (preparos / materias_primas), sem duplicar nome que já existe.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { salvarBasesEIngredientesDoCardapio } = await import('../src/services/cardapioService.js');
const { markErrorResult } = await import('../src/database/dbResult.js');

function dbFalso({ preparos = [], materias = [], erroLeitura = false } = {}) {
  const inseridos = [];
  let id = 100;
  return {
    inseridos,
    async getAllAsync(sql) {
      if (erroLeitura) return markErrorResult([], 'rede');
      if (/FROM preparos/.test(sql)) return preparos;
      if (/FROM materias_primas/.test(sql)) return materias;
      return [];
    },
    async runAsync(sql, args) { inseridos.push({ sql, args }); id += 1; return { lastInsertRowId: id }; },
  };
}

test('salvarBasesEIngredientesDoCardapio: base vira preparo, ingrediente vira insumo sem preço', async () => {
  const db = dbFalso({ preparos: [{ id: 5, nome: 'Molho especial' }], materias: [{ id: 9, nome: 'Queijo Prato' }] });
  const r = await salvarBasesEIngredientesDoCardapio(db, {
    bases: [{ nome: 'Pão australiano' }, { nome: 'Molho Especial' }],
    ingredientes: [{ nome: 'Queijo prato' }, { nome: 'Pão de forma' }, { nome: 'Bacon em cubos' }],
  });
  assert.deepEqual(r.bases.map((b) => [b.nome, b.existia]), [['Pão australiano', false], ['Molho especial', true]]);
  assert.deepEqual(r.ingredientes.map((b) => [b.nome, b.existia]), [['Queijo Prato', true], ['Pão de forma', false], ['Bacon em cubos', false]]);
  const prep = db.inseridos.filter((x) => /INSERT INTO preparos/.test(x.sql));
  const mps = db.inseridos.filter((x) => /INSERT INTO materias_primas/.test(x.sql));
  assert.equal(prep.length, 1);
  assert.equal(mps.length, 2);
  assert.deepEqual(mps[0].args.slice(3, 9), [1, 1, 1, 'un', 0, 0], 'pão conta por unidade, sem preço');
  assert.deepEqual(mps[1].args.slice(3, 9), [1000, 1000, 1, 'g', 0, 0], 'bacon por kg, sem preço');
});

test('salvarBasesEIngredientesDoCardapio: leitura com erro lança (não duplica tudo)', async () => {
  const db = dbFalso({ erroLeitura: true });
  await assert.rejects(() => salvarBasesEIngredientesDoCardapio(db, { bases: [{ nome: 'Massa de pizza' }] }));
  assert.equal(db.inseridos.length, 0);
});

test('salvarBasesEIngredientesDoCardapio: nada para salvar não toca no banco', async () => {
  const db = dbFalso();
  assert.deepEqual(await salvarBasesEIngredientesDoCardapio(db, {}), { bases: [], ingredientes: [] });
  assert.equal(db.inseridos.length, 0);
});
