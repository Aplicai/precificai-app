import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avaliarPrecoDaFicha, textoPrecoForaDoNormal } from '../src/utils/precoFichaPlausivel.js';

// Tour v8 re-check (GRAVE 2): "8,11" + 3 backspaces + "10" → R$ 810,00 gravado
// sem aviso pelo autosave da ficha.

test('810 com preço certo 8,20: fora do normal, pede confirmação e grava o preço salvo', () => {
  const r = avaliarPrecoDaFicha({ preco: 810, sugerido: 8.2, gravado: 8.11, confirmado: null });
  assert.equal(r.precisaConfirmar, true);
  assert.equal(r.precoParaGravar, 8.11);
  assert.equal(r.referencia, 8.2);
  assert.equal(r.referenciaEhSugerido, true);
});

test('sem preço sugerido: compara com o preço salvo antes', () => {
  const r = avaliarPrecoDaFicha({ preco: 810, sugerido: 0, gravado: 8.11 });
  assert.equal(r.precisaConfirmar, true);
  assert.equal(r.referencia, 8.11);
  assert.equal(r.referenciaEhSugerido, false);
});

test('abaixo de 1/10 também pede', () => {
  assert.equal(avaliarPrecoDaFicha({ preco: 0.5, sugerido: 8.2, gravado: 8.11 }).precisaConfirmar, true);
});

test('preço normal: grava o digitado', () => {
  const r = avaliarPrecoDaFicha({ preco: 9.5, sugerido: 8.2, gravado: 8.11 });
  assert.equal(r.precisaConfirmar, false);
  assert.equal(r.precoParaGravar, 9.5);
});

test('confirmado ("É isso mesmo"): grava o digitado', () => {
  const r = avaliarPrecoDaFicha({ preco: 810, sugerido: 8.2, gravado: 8.11, confirmado: 810 });
  assert.equal(r.precisaConfirmar, false);
  assert.equal(r.precoParaGravar, 810);
});

test('confirmou 810 e mudou para 8100: pede de novo', () => {
  assert.equal(avaliarPrecoDaFicha({ preco: 8100, sugerido: 8.2, gravado: 810, confirmado: 810 }).precisaConfirmar, true);
});

test('o preço já salvo (mesmo fora do normal) não pede nada: nada a gravar', () => {
  const r = avaliarPrecoDaFicha({ preco: 810, sugerido: 8.2, gravado: 810 });
  assert.equal(r.precisaConfirmar, false);
  assert.equal(r.precoParaGravar, 810);
});

test('campo vazio sem preço salvo ou sem referência: nunca pede', () => {
  // Rodada 2 Android: com preço salvo, apagar o preço passou a pedir (ver rodada2Android101).
  assert.equal(avaliarPrecoDaFicha({ preco: 0, sugerido: 8.2, gravado: null }).precisaConfirmar, false);
  assert.equal(avaliarPrecoDaFicha({ preco: 810, sugerido: 0, gravado: null }).precisaConfirmar, false);
});

test('produto sem preço salvo: grava 0 enquanto não confirma', () => {
  const r = avaliarPrecoDaFicha({ preco: 810, sugerido: 8.2, gravado: null });
  assert.equal(r.precisaConfirmar, true);
  assert.equal(r.precoParaGravar, 0);
});

test('texto do aviso', () => {
  const nb = (s) => s.replace(/\u00a0/g, ' ');
  assert.equal(nb(textoPrecoForaDoNormal({ preco: 810, referencia: 8.2, referenciaEhSugerido: true })), 'R$ 810,00 mesmo? O preço certo deu R$ 8,20.');
  assert.equal(nb(textoPrecoForaDoNormal({ preco: 810, referencia: 8.11, referenciaEhSugerido: false })), 'R$ 810,00 mesmo? O preço salvo era R$ 8,11.');
});

test('ProdutoFormScreen: autosave usa o preço avaliado, aviso inline e pergunta na saída', () => {
  const src = readFileSync(new URL('../src/screens/ProdutoFormScreen.js', import.meta.url), 'utf8');
  assert.match(src, /avaliarPrecoDaFicha\(/);
  const params = src.slice(src.indexOf('function paramsDoAutosave'), src.indexOf('function pendentesDoAutosave'));
  assert.match(params, /precoParaGravar/, 'o UPDATE do autosave não pode levar o preço sem confirmar');
  assert.match(src, /É isso mesmo/);
  assert.match(src, /Corrigir/);
  assert.match(src, /precoPendenteSaida/, 'sair com preço sem confirmar pergunta (Modal)');
  assert.match(src, /saveStatus && !precoPendente/, 'o "Salvo" some enquanto o preço espera confirmação');
});
