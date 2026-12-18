import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { produtosComMargemPior, tituloAvisoMargem } from '../src/utils/avisoMargemIngrediente.js';

test('ingrediente mais barato não avisa, mesmo abaixo da meta (F05b)', () => {
  const r = produtosComMargemPior([{ nome: 'Brigadeiro', margemAntes: 0.02, margemDepois: 0.036 }], 0.15);
  assert.deepEqual(r, []);
});

test('margem piorou e ficou abaixo da meta → avisa com antes e depois', () => {
  const r = produtosComMargemPior([{ nome: 'Beijinho', margemAntes: 0.15, margemDepois: 0.092 }], 0.15);
  assert.equal(r.length, 1);
  assert.match(r[0], /^Beijinho: margem de 15,0% para 9,2%$/);
});

test('piorou mas segue acima da meta → não avisa; igual → não avisa', () => {
  assert.deepEqual(produtosComMargemPior([{ nome: 'A', margemAntes: 0.4, margemDepois: 0.3 }], 0.15), []);
  assert.deepEqual(produtosComMargemPior([{ nome: 'A', margemAntes: 0.05, margemDepois: 0.05 }], 0.15), []);
});

test('título no singular e plural', () => {
  assert.match(tituloAvisoMargem(1), /deste produto/);
  assert.match(tituloAvisoMargem(2), /destes 2 produtos/);
});
