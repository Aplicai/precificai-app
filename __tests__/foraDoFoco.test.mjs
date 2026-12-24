// Revisão UX 1.0.1 (9): conteúdo esmaecido da Home fora do Tab na web.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aplicarForaDoFoco } from '../src/utils/foraDoFoco.js';

function noFalso() {
  const attrs = new Map();
  return {
    attrs,
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (k) => attrs.delete(k),
  };
}

test('foco ativo: aria-hidden e inert; ao sair, os dois saem', () => {
  const no = noFalso();
  assert.equal(aplicarForaDoFoco(no, true), true);
  assert.equal(no.attrs.get('aria-hidden'), 'true');
  assert.equal(no.attrs.has('inert'), true);
  aplicarForaDoFoco(no, false);
  assert.equal(no.attrs.has('aria-hidden'), false);
  assert.equal(no.attrs.has('inert'), false);
});

test('sem nó DOM (nativo, ref vazia): não faz nada', () => {
  assert.equal(aplicarForaDoFoco(null, true), false);
  assert.equal(aplicarForaDoFoco({}, true), false);
});

test('HomeScreen ForaDoFoco aplica via ref só na web e limpa ao desmontar', () => {
  const src = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
  const i = src.indexOf('function ForaDoFoco(');
  const corpo = src.slice(i, src.indexOf('\n}\n', i));
  assert.match(corpo, /Platform\.OS !== 'web'/);
  assert.match(corpo, /aplicarForaDoFoco\(no, focoAtivo\)/);
  assert.match(corpo, /return \(\) => aplicarForaDoFoco\(no, false\)/);
  assert.match(corpo, /ref=\{ref\}/);
});
