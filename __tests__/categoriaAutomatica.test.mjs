/**
 * Testes — src/utils/categoriaAutomatica.js (rodada 4, B10).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { categoriaPorNome, categoriaExistente, planoOrganizarCategorias } from '../src/utils/categoriaAutomatica.js';

test('categoriaPorNome: nomes comuns de alimentação', () => {
  assert.equal(categoriaPorNome('Brigadeiro 25 g'), 'Doces');
  assert.equal(categoriaPorNome('Beijinho'), 'Doces');
  assert.equal(categoriaPorNome('Bolo de cenoura'), 'Bolos');
  assert.equal(categoriaPorNome('Coxinha de frango'), 'Salgados');
  assert.equal(categoriaPorNome('Torta de limão'), 'Tortas');
  assert.equal(categoriaPorNome('Marmita fit 400 g'), 'Marmitas');
  assert.equal(categoriaPorNome('X-Salada'), 'Lanches');
  assert.equal(categoriaPorNome('Suco de laranja'), 'Bebidas');
  assert.equal(categoriaPorNome('Pizza calabresa'), 'Pizzas');
  assert.equal(categoriaPorNome('Coisa estranha'), null);
});

test('categoriaExistente: reaproveita sem olhar acento ou caixa', () => {
  const cats = [{ id: 7, nome: 'doces' }, { id: 8, nome: 'Pães' }];
  assert.equal(categoriaExistente(cats, 'Doces').id, 7);
  assert.equal(categoriaExistente(cats, 'Paes').id, 8);
  assert.equal(categoriaExistente(cats, 'Bolos'), null);
});

test('planoOrganizarCategorias: só os sem categoria que dá para adivinhar', () => {
  const plano = planoOrganizarCategorias([
    { id: 1, nome: 'Brigadeiro', categoria_id: null },
    { id: 2, nome: 'Beijinho', categoria_id: 3 },
    { id: 3, nome: 'Bolo de pote', categoria_id: null },
    { id: 4, nome: 'Xyz', categoria_id: null },
  ]);
  assert.deepEqual(plano, [{ produtoId: 1, categoria: 'Doces' }, { produtoId: 3, categoria: 'Bolos' }]);
});
