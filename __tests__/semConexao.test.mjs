/**
 * Tour v6 (316/318): um aviso só para "sem internet" (a Precí esperando +
 * "Tentar de novo"); a faixa vermelha fica para erro que não é de rede.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ehErroDeConexao, falaSemConexao, MSG_SEM_CONEXAO } from '../src/utils/cargaSegura.js';
import { DbReadError } from '../src/database/dbResult.js';

test('ehErroDeConexao: rede x outros erros', () => {
  assert.equal(ehErroDeConexao(new TypeError('Network request failed')), true);
  assert.equal(ehErroDeConexao(new TypeError('Failed to fetch')), true);
  assert.equal(ehErroDeConexao(new DbReadError(undefined, 'TypeError: Failed to fetch')), true, 'info do wrapper');
  assert.equal(ehErroDeConexao(MSG_SEM_CONEXAO), true);
  assert.equal(ehErroDeConexao(Object.assign(new Error('x'), { prazoEsgotado: true })), true);
  assert.equal(ehErroDeConexao(new Error('qualquer'), { online: false }), true, 'aparelho sem rede');
  assert.equal(ehErroDeConexao(new DbReadError(undefined, '42P01 relation does not exist')), false);
  assert.equal(ehErroDeConexao(new Error('permission denied for table')), false);
  assert.equal(ehErroDeConexao(null), false);
});

test('falaSemConexao: na voz da Precí, com e sem dados na tela', () => {
  for (const temDados of [true, false]) {
    const t = falaSemConexao({ temDados });
    assert.ok(t.length <= 96, t);
    assert.doesNotMatch(t, /[.!?]\s+\S/);
  }
});

test('telas de lista usam o mesmo aviso (PreciSemConexao)', () => {
  for (const f of ['HomeScreen', 'MateriasPrimasScreen', 'PreparosScreen', 'ProdutosListScreen', 'EmbalagensScreen', 'AtualizarPrecosScreen']) {
    const src = readFileSync(new URL(`../src/screens/${f}.js`, import.meta.url), 'utf8');
    assert.match(src, /<PreciSemConexao\b/, f);
  }
});
