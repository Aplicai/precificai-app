import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refTituloWeb } from '../src/utils/tituloWeb.js';

function fakeEl() {
  const attrs = {};
  return { attrs, setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; } };
}

test('refTituloWeb põe o title no elemento do navegador', () => {
  const el = fakeEl();
  refTituloWeb('Chocolate meio amargo em barra')(el);
  assert.equal(el.attrs.title, 'Chocolate meio amargo em barra');
});

test('refTituloWeb tira o title quando o texto é vazio', () => {
  const el = fakeEl();
  el.attrs.title = 'antigo';
  refTituloWeb('  ')(el);
  assert.equal(el.attrs.title, undefined);
});

test('refTituloWeb ignora null e refs do celular (sem setAttribute)', () => {
  assert.doesNotThrow(() => refTituloWeb('x')(null));
  assert.doesNotThrow(() => refTituloWeb('x')({}));
});
