/**
 * Abertura do app (22/12/2026): a Home mostra a última carga boa da conta na
 * hora; nunca por cima de uma carga desta abertura; nunca de outra conta.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { serializarCacheHome, lerCacheHome, usarCacheNaAbertura } from '../src/utils/cacheHome.js';

const payload = { d: { totalProdutos: 3, prodsComPreco: 3 }, alertas: [], escolheuPainel: false };

test('cache da conta com números, nenhuma carga aplicada → usa', () => {
  const p = lerCacheHome(serializarCacheHome('ana', payload), 'ana');
  assert.equal(usarCacheNaAbertura(p, 0), true);
});

test('carga desta abertura já aplicada → não volta para o cache', () => {
  assert.equal(usarCacheNaAbertura(payload, 1), false);
});

test('sem cache, sem números ou de outra conta → esqueleto como antes', () => {
  assert.equal(usarCacheNaAbertura(null, 0), false);
  assert.equal(usarCacheNaAbertura({ alertas: [] }, 0), false);
  const deOutra = lerCacheHome(serializarCacheHome('ana', payload), 'bia');
  assert.equal(usarCacheNaAbertura(deOutra, 0), false);
});
