/**
 * Tour v7 desktop (016): chip g ↔ kg no editor de receita.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { parDeUnidade, alternarExibicaoUnidade, unidadesDoChip } from '../src/utils/unidadeItemReceita.js';

test('kg e L têm par; g, mL e un não', () => {
  assert.deepEqual(parDeUnidade('kg'), { base: 'kg', sub: 'g' });
  assert.deepEqual(parDeUnidade('L'), { base: 'L', sub: 'mL' });
  assert.equal(parDeUnidade('g'), null);
  assert.equal(parDeUnidade('un'), null);
  assert.equal(parDeUnidade(undefined), null);
});

test('alternar troca só a exibição; a quantidade gravada não muda', () => {
  const it = { unidade: 'kg', quantidade: 0.3, sub: true, qtdExib: '300' };
  const kg = alternarExibicaoUnidade(it);
  assert.equal(kg.sub, false);
  assert.equal(kg.quantidade, 0.3);
  assert.equal('qtdExib' in kg, false);
  const g = alternarExibicaoUnidade(kg);
  assert.equal(g.sub, true);
  assert.equal(g.quantidade, 0.3);
});

test('sem par, o item volta igual', () => {
  const un = { unidade: 'un', quantidade: 2 };
  assert.equal(alternarExibicaoUnidade(un), un);
  assert.equal(alternarExibicaoUnidade(null), null);
});

test('rótulo do chip: unidade de agora e a do próximo toque', () => {
  assert.deepEqual(unidadesDoChip({ unidade: 'kg', sub: true }), { agora: 'g', proxima: 'kg' });
  assert.deepEqual(unidadesDoChip({ unidade: 'L' }), { agora: 'L', proxima: 'mL' });
  assert.equal(unidadesDoChip({ unidade: 'un' }), null);
});
