/**
 * Tour v6 (print 021): o toast de ERRO ("Dê um nome ao ingrediente...") saía
 * VERDE, a cor do sucesso — o InfoToast tinha um fundo só. O tipo vem do ícone
 * que a tela já passa (alert-circle / alert-triangle / x-circle = erro).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { ehToastDeErro } = await import('../src/utils/toastBus.js');

test('ícones de alerta são erro', () => {
  for (const ic of ['alert-circle', 'alert-triangle', 'x-circle', 'alert-octagon']) {
    assert.equal(ehToastDeErro(ic), true, ic);
  }
});

test('sucesso e informação não são erro', () => {
  for (const ic of ['check-circle', 'check', 'copy', 'info', undefined, null, '']) {
    assert.equal(ehToastDeErro(ic), false, String(ic));
  }
});
