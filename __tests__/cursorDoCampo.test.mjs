import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selecaoDoCampo, INICIO_DO_TEXTO, proximoEstadoDoCampo, ESTADO_INICIAL_DO_CAMPO } from '../src/utils/cursorDoCampo.js';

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

test('toque já solta o cursor, antes do onFocus', () => {
  assert.equal(selecaoDoCampo({ os: 'android', foco: false, multiline: false, tocado: true }), undefined);
});

function rodar(eventos) {
  return eventos.reduce((s, ev) => proximoEstadoDoCampo(s, ev), ESTADO_INICIAL_DO_CAMPO);
}
function sel(s) { return selecaoDoCampo({ os: 'android', foco: s.foco, multiline: false, tocado: s.tocado }); }

test('bug original: toca no fim → digita → voltar (teclado fecha) → toca de novo → cursor solto', () => {
  let s = rodar(['pressIn', 'focus']);
  assert.equal(sel(s), undefined);
  s = proximoEstadoDoCampo(s, 'keyboardHide');
  assert.equal(s.foco, true, 'teclado fechar NÃO tira o foco lógico');
  assert.equal(s.borda, false, 'a borda verde sai com o teclado');
  assert.equal(sel(s), undefined, 'cursor nunca preso em 0 enquanto o campo segue focado');
  s = proximoEstadoDoCampo(s, 'pressIn');
  assert.equal(s.borda, true, 'tocar de novo reacende a borda');
  assert.equal(sel(s), undefined);
});

test('saiu do campo de verdade (onBlur): cursor volta ao início e tudo zera', () => {
  const s = rodar(['pressIn', 'focus', 'keyboardHide', 'blur']);
  assert.deepEqual(s, ESTADO_INICIAL_DO_CAMPO);
  assert.deepEqual(sel(s), INICIO_DO_TEXTO);
});

test('InputField: teclado fechar não chama blur() (foco ia para campo de tela escondida)', () => {
  const src = readFileSync(new URL('../src/components/InputField.js', import.meta.url), 'utf8');
  const i = src.indexOf("'keyboardDidHide'");
  assert.ok(i > 0);
  const hide = src.slice(i, i + 200);
  assert.doesNotMatch(hide, /\.blur\(\)/, 'keyboardDidHide não pode chamar blur()');
  assert.match(hide, /keyboardHide/);
  assert.match(src, /selecaoDoCampo\(\{[^}]*focadoNoNativo[^}]*tocado/);
  assert.match(src, /isFocused\?\.\(\)/, 'decisão do render consulta o foco nativo');
  assert.match(src, /onPressIn=\{[\s\S]{0,80}enviar\('pressIn'\)/, 'toque solta o cursor');
  assert.match(src, /onBlur=\{[\s\S]{0,40}enviar\('blur'\)/);
  assert.match(src, /borda && editable && styles\.inputFoco/);
});
