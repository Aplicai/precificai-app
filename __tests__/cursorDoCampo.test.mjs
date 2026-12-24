import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selecaoDoCampo, INICIO_DO_TEXTO } from '../src/utils/cursorDoCampo.js';

// Tour v8 re-check (GRAVE 1): no Android o campo de preço punha o dígito no
// INÍCIO ("1,305" + 9 → "91,305") depois de fechar o teclado pelo voltar e
// tocar de novo no campo — a seleção ficava presa em 0 com o campo em foco.

test('Android, fora do foco, uma linha: cursor no início (mostra o começo do texto longo)', () => {
  assert.deepEqual(selecaoDoCampo({ os: 'android', foco: false, multiline: false }), INICIO_DO_TEXTO);
});

test('Android em foco: nunca prende o cursor', () => {
  assert.equal(selecaoDoCampo({ os: 'android', foco: true, multiline: false }), undefined);
});

test('Android: campo nativo ainda focado (teclado fechou pelo voltar) não prende o cursor', () => {
  assert.equal(selecaoDoCampo({ os: 'android', foco: false, multiline: false, focadoNoNativo: true }), undefined);
});

test('várias linhas, web e iOS: nunca prende', () => {
  assert.equal(selecaoDoCampo({ os: 'android', foco: false, multiline: true }), undefined);
  assert.equal(selecaoDoCampo({ os: 'web', foco: false, multiline: false }), undefined);
  assert.equal(selecaoDoCampo({ os: 'ios', foco: false, multiline: false }), undefined);
});

test('InputField: teclado fechou → tira o foco do campo e solta o cursor ao tocar', () => {
  const src = readFileSync(new URL('../src/components/InputField.js', import.meta.url), 'utf8');
  const hide = src.slice(src.indexOf("'keyboardDidHide'"), src.indexOf("'keyboardDidHide'") + 400);
  assert.match(hide, /\.blur\(\)/, 'keyboardDidHide precisa chamar blur() para o próximo toque disparar onFocus');
  assert.match(src, /selecaoDoCampo\(/);
  assert.match(src, /onPressIn=/, 'toque no campo ainda focado precisa soltar o cursor');
  assert.doesNotMatch(src, /selection=\{!foco && !multiline/);
});
