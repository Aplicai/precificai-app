import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avaliarPrecoDaFicha } from '../src/utils/precoFichaPlausivel.js';

// Web re-check v3 (01): o modal da ficha (clique no card da lista no desktop)
// salvava R$ 810,00 sem perguntar — a ficha em tela cheia já perguntava.

test('regra reusada: 810 contra sugerido 8,11 pede confirmação; confirmado libera', () => {
  assert.equal(avaliarPrecoDaFicha({ preco: 810, sugerido: 8.11, gravado: 8.11 }).precisaConfirmar, true);
  assert.equal(avaliarPrecoDaFicha({ preco: 810, sugerido: 8.11, gravado: 8.11, confirmado: 810 }).precisaConfirmar, false);
  assert.equal(avaliarPrecoDaFicha({ preco: 9, sugerido: 8.11, gravado: 8.11 }).precisaConfirmar, false);
});

test('EntityCreateModal: aviso amarelo com Corrigir / É isso mesmo e Salvar bloqueado até confirmar', () => {
  const src = readFileSync(new URL('../src/components/EntityCreateModal.js', import.meta.url), 'utf8');
  assert.match(src, /avaliarPrecoDaFicha\(\{ preco: precoVendaNum, sugerido: precoSugerido, gravado: precoGravadoModal, confirmado: precoConfirmadoModal \}\)/);
  assert.match(src, /textoPrecoForaDoNormal\(/);
  assert.match(src, />Corrigir</);
  assert.match(src, />É isso mesmo</);
  assert.match(src, /setPrecoConfirmadoModal\(precoVendaNum\)/);
  const salvar = src.slice(src.indexOf('async function salvarImpl'));
  const bloqueio = salvar.indexOf('if (precoModalPendente)');
  const resolve = salvar.indexOf('resolverPrecoAoSalvar(');
  assert.ok(bloqueio > 0 && bloqueio < resolve, 'bloqueia antes de resolver/gravar o preço');
  assert.match(src, /setPrecoGravadoModal\(p\.preco_venda != null/);
});
