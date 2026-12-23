/**
 * Testes — "Para onde vai o preço" no modal do produto (tour desktop v6, 014).
 * Com prejuízo, o prejuízo NÃO é mais uma fatia do preço: as partes somam o
 * custo e, à parte, quanto o preço não cobre.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { paraOndeVaiPreco } from '../src/utils/paraOndeVaiPreco.js';

const soma = (ls) => Math.round(ls.reduce((a, l) => a + l.valor, 0) * 100) / 100;

test('com lucro: partes + lucro = preço', () => {
  const r = paraOndeVaiPreco({ ingredientes: 0.48, contas: 0.24, taxas: 0.05, perdas: 0.04, lucro: 0.69, preco: 1.5 });
  assert.equal(r.prejuizo, false);
  assert.equal(r.lucro, 0.69);
  assert.equal(soma(r.partes) + r.lucro, 1.5);
  assert.equal(r.custoTotal, 0.81);
});

test('com prejuízo: partes somam o custo e "falta" fecha a conta com o preço', () => {
  const r = paraOndeVaiPreco({ ingredientes: 0.48, contas: 0.24, taxas: 0.01, perdas: 0.04, lucro: -0.27, preco: 0.5 });
  assert.equal(r.prejuizo, true);
  assert.equal(r.custoTotal, 0.77);
  assert.equal(r.falta, 0.27);
  assert.equal(soma(r.partes), 0.77);
  assert.equal(Math.round((r.preco + r.falta) * 100) / 100, r.custoTotal);
  assert.ok(!r.partes.some((l) => /preju/i.test(l.rotulo)));
});

test('linhas zeradas somem, exceto ingredientes; embalagem muda o rótulo', () => {
  const r = paraOndeVaiPreco({ ingredientes: 0, contas: 0, taxas: 0, perdas: 0, lucro: 1, preco: 1, temEmbalagem: true });
  assert.deepEqual(r.partes.map((l) => l.k), ['ing']);
  assert.equal(r.partes[0].rotulo, 'Ingredientes e embalagem');
});

test('custo total vem do preço menos o lucro (sem erro de arredondamento das partes)', () => {
  const r = paraOndeVaiPreco({ ingredientes: 0.333, contas: 0.333, taxas: 0, perdas: 0, lucro: -0.166, preco: 0.5 });
  assert.equal(r.custoTotal, 0.67);
  assert.equal(r.falta, 0.17);
});
