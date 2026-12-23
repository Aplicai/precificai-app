import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { recuoFlutuante, RESPIRO_LISTA_COM_FAB } from '../src/utils/recuoFlutuante.js';

test('web no celular sobe acima da barra de abas', () => {
  assert.equal(recuoFlutuante({ plataforma: 'web', isMobile: true }), 86);
  assert.equal(recuoFlutuante({ plataforma: 'web', isMobile: true, folga: 16, folgaWebCelular: 84 }), 84);
});

test('web no computador usa a folga normal', () => {
  assert.equal(recuoFlutuante({ plataforma: 'web', isMobile: false }), 20);
  assert.equal(recuoFlutuante({ plataforma: 'web', isMobile: false, folga: 16 }), 16);
});

test('app instalado usa a folga normal (a tela já termina acima das abas)', () => {
  assert.equal(recuoFlutuante({ plataforma: 'android', isMobile: true }), 20);
  assert.equal(recuoFlutuante({ plataforma: 'ios', isMobile: true, folga: 16 }), 16);
});

test('app instalado soma o recuo do sistema quando informado', () => {
  assert.equal(recuoFlutuante({ plataforma: 'android', isMobile: true, insetBaixo: 24 }), 44);
  assert.equal(recuoFlutuante({ plataforma: 'android', isMobile: true, insetBaixo: -3 }), 20);
  assert.equal(recuoFlutuante({ plataforma: 'android', isMobile: true, insetBaixo: undefined }), 20);
});

test('listas com FAB guardam espaço para o botão', () => {
  assert.ok(RESPIRO_LISTA_COM_FAB >= 96);
});

import { recuoBarraFixa } from '../src/utils/recuoFlutuante.js';

test('barra fixa no app instalado fica colada na barra de abas (tour v7)', () => {
  assert.equal(recuoBarraFixa({ plataforma: 'android', isMobile: true }), 0);
  assert.equal(recuoBarraFixa({ plataforma: 'ios', isMobile: true, folga: 16 }), 0);
  assert.equal(recuoBarraFixa({ plataforma: 'android', isMobile: true, insetBaixo: 24 }), 24);
});

test('barra fixa no web segue o recuo flutuante', () => {
  assert.equal(recuoBarraFixa({ plataforma: 'web', isMobile: true }), 86);
  assert.equal(recuoBarraFixa({ plataforma: 'web', isMobile: false }), 16);
});
