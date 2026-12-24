import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Web re-check v3 (14, 15): cruzar 1024 px trocava <WebLayout> por <> em volta
// do Tab.Navigator; ele remontava e o React Navigation limpava o estado das
// pilhas (conferido no navegador: Mais com [MaisMain, DeliveryHub] no
// computador → sem estado nenhum no celular). A aba Mais ficava presa no
// Delivery e, na volta ao computador, a tela atual virava Financeiro.
const nav = readFileSync(new URL('../src/navigation/AppNavigator.js', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/components/web/WebLayout.js', import.meta.url), 'utf8');

test('MainTabs: no navegador a moldura fica montada nos dois layouts', () => {
  assert.match(nav, /if \(Platform\.OS === 'web'\) \{[\s\S]{0,700}<WebLayout initialTab=\{initialTabName\} moldura=\{isDesktop\}>\{tabNavigator\}\{popupPagamento\}<\/WebLayout>/);
  assert.doesNotMatch(nav, /if \(isDesktop\) \{[\s\S]{0,500}return <WebLayout/);
});

test('WebLayout: sem moldura só some barra lateral e cabeçalho; filhos na mesma posição', () => {
  assert.match(layout, /moldura = true/);
  assert.match(layout, /\{moldura \? \(\s*<Sidebar/);
  assert.match(layout, /\{moldura \? \(\s*<WebHeader/);
  // Os filhos continuam sempre dentro de container > main > content.
  assert.match(layout, /<View style=\{styles\.content\}>\s*\{children\}\s*<\/View>/);
  assert.doesNotMatch(layout, /if \(!moldura\) return/);
});
