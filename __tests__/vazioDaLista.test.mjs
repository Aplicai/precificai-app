import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tipoDeVazio } from '../src/utils/vazioDaLista.js';

test('excluiu o único produto (escondido pelo desfazer) sem filtro: vazio normal', () => {
  assert.equal(tipoDeVazio({ totalProdutos: 1, ocultos: 1 }), 'primeiro');
});
test('sem filtro ligado nunca mostra "Nenhum produto com esse filtro"', () => {
  assert.equal(tipoDeVazio({ totalProdutos: 3, ocultos: 0 }), 'primeiro');
});
test('filtro ligado e produtos existindo: variante de filtro', () => {
  assert.equal(tipoDeVazio({ totalProdutos: 3, filtroLucro: 'prejuizo' }), 'filtro');
  assert.equal(tipoDeVazio({ totalProdutos: 3, filtroCategoria: 7 }), 'filtro');
});
test('filtro ligado mas nenhum produto restante: vazio normal', () => {
  assert.equal(tipoDeVazio({ totalProdutos: 1, ocultos: 1, filtroLucro: 'prejuizo' }), 'primeiro');
});
test('busca tem prioridade', () => {
  assert.equal(tipoDeVazio({ busca: ' bolo ', totalProdutos: 0 }), 'busca');
});
test('ProdutosListScreen usa tipoDeVazio com os ocultos do desfazer', () => {
  const s = readFileSync(new URL('../src/screens/ProdutosListScreen.js', import.meta.url), 'utf8');
  assert.match(s, /tipoDeVazio\(\{ busca, filtroLucro, filtroCategoria, totalProdutos, ocultos: undoDelete\.hiddenIds\.size \}\)/);
});
