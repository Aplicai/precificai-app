import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoCargaFicha } from '../src/utils/gravacaoSegura.js';

test('tudo carregado: mostra e salva', () => {
  assert.deepEqual(estadoCargaFicha({ editando: true }), { mostrarForm: true, podeSalvar: true, faltando: [] });
});

test('produto não veio (offline): sem form e sem salvar', () => {
  const e = estadoCargaFicha({ editando: true, erroCarga: 'registro' });
  assert.equal(e.mostrarForm, false);
  assert.equal(e.podeSalvar, false);
  assert.deepEqual(e.faltando, ['produto']);
});

test('produto voltou mas Financeiro/categorias em erro: form aparece, salvar bloqueado (079)', () => {
  const e = estadoCargaFicha({ editando: true, financeiroErro: true, categoriasErro: true });
  assert.equal(e.mostrarForm, true);
  assert.equal(e.podeSalvar, false);
  assert.deepEqual(e.faltando, ['financeiro', 'categorias']);
});

test('só a composição falhou: form aparece, salvar bloqueado', () => {
  const e = estadoCargaFicha({ editando: true, erroCarga: 'composicao' });
  assert.equal(e.mostrarForm, true);
  assert.equal(e.podeSalvar, false);
});

test('produto novo ignora erroCarga, mas não salva sem Financeiro', () => {
  assert.equal(estadoCargaFicha({ editando: false, erroCarga: 'registro' }).mostrarForm, true);
  assert.equal(estadoCargaFicha({ editando: false, financeiroErro: true }).podeSalvar, false);
});
