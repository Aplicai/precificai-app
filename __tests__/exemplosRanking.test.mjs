/**
 * Tour v6 (290): exemplo do grupo do Ranking pelo ramo da conta.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { exemploDoQuadrante, QUADRANTES_RANKING } from '../src/utils/exemplosRanking.js';

test('confeitaria não fala de X-Bacon', () => {
  for (const q of QUADRANTES_RANKING) {
    const ex = exemploDoQuadrante(q, 'Confeitaria');
    assert.ok(ex && ex.startsWith('Ex.:'));
    assert.doesNotMatch(ex, /X-Bacon|lanche|combo promocional/i);
  }
  assert.match(exemploDoQuadrante('estrela', 'Bolos e doces'), /bolo/i);
});

test('hamburgueria usa o lanche', () => {
  assert.match(exemploDoQuadrante('estrela', 'Hamburgueria'), /X-Bacon/);
});

test('sem ramo conhecido: neutro, sem produto de um ramo só', () => {
  for (const seg of ['', null, undefined, 'Loja de coisas']) {
    for (const q of QUADRANTES_RANKING) {
      const ex = exemploDoQuadrante(q, seg);
      assert.ok(ex);
      assert.doesNotMatch(ex, /X-Bacon|bolo|pizza|marmita|coxinha/i);
    }
  }
});

test('quadrante desconhecido → null', () => {
  assert.equal(exemploDoQuadrante('xyz', 'Confeitaria'), null);
});
