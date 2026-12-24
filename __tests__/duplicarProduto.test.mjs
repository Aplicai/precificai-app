import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Web re-check v3 (18, 19): o ícone Duplicar criava a cópia a cada clique
// (fechar o modal com X não desfazia) e a lista só mostrava as cópias no reload.
const lista = readFileSync(new URL('../src/screens/ProdutosListScreen.js', import.meta.url), 'utf8');
const ficha = readFileSync(new URL('../src/screens/ProdutoFormScreen.js', import.meta.url), 'utf8');

test('lista: Duplicar pergunta antes e só cria no "Duplicar" do diálogo', () => {
  const f = lista.slice(lista.indexOf('function duplicarProduto('), lista.indexOf('async function criarCopiaDoProduto('));
  assert.match(f, /Alert\.alert\(\s*'Duplicar produto\?'/);
  assert.match(f, /\{ text: 'Cancelar', style: 'cancel' \}/);
  assert.match(f, /text: 'Duplicar', onPress: \(\) => \{ criarCopiaDoProduto\(produto\); \}/);
  assert.doesNotMatch(f, /INSERT INTO/, 'o clique em si não grava nada');
});

test('lista: uma cópia por vez e a lista relê logo depois de criar', () => {
  const c = lista.slice(lista.indexOf('async function criarCopiaDoProduto('), lista.indexOf('function removerCategoria('));
  assert.match(c, /if \(duplicandoRef\.current\) return;\s*duplicandoRef\.current = true;/);
  assert.ok(c.indexOf('await loadData();') > c.indexOf('INSERT INTO produtos'), 'relê depois de inserir');
  assert.ok(c.indexOf('await loadData();') < c.indexOf('abrirEdicao(newId)'));
  assert.match(c, /finally \{\s*duplicandoRef\.current = false;/);
  const m = lista.slice(lista.indexOf('async function duplicarEmMassa('), lista.indexOf('async function duplicarEmMassa(') + 400);
  assert.match(m, /if \(duplicandoRef\.current\) return;/);
});

test('ficha (celular): toque duplo em Duplicar não cria duas cópias', () => {
  const i = ficha.indexOf("[ProdutoForm.preDuplicate.autoSave]");
  const trecho = ficha.slice(i - 600, i);
  assert.match(trecho, /if \(duplicandoRef\.current\) return;\s*duplicandoRef\.current = true;/);
  assert.match(ficha, /\} finally \{ duplicandoRef\.current = false; \}/);
});
