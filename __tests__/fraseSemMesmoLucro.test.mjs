import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { fraseDaPlataformaSemMesmoLucro } from '../src/utils/deliveryPricing.js';

test('em prejuízo no balcão mostra o mínimo, como a aba Plataformas (tour v7)', () => {
  const f = fraseDaPlataformaSemMesmoLucro({ plataforma: 'iFood Entrega', minimo: { ok: true, preco: 1.03 } });
  assert.equal(f.texto, ' · No iFood Entrega, sem prejuízo a partir de ');
  assert.equal(f.preco, 1.03);
});

test('comissão em branco avisa e não mostra preço', () => {
  const f = fraseDaPlataformaSemMesmoLucro({ plataforma: 'Keeta', pendente: true, minimo: { ok: true, preco: 5 } });
  assert.equal(f.texto, ' · No Keeta: falta a comissão');
  assert.equal(f.preco, null);
});

test('sem mínimo válido fica só o nome da plataforma', () => {
  assert.deepEqual(fraseDaPlataformaSemMesmoLucro({ plataforma: 'iFood', minimo: { ok: false, preco: null } }), { texto: ' · No iFood', preco: null });
  assert.deepEqual(fraseDaPlataformaSemMesmoLucro({ plataforma: 'iFood', minimo: { ok: true, preco: 0 } }), { texto: ' · No iFood', preco: null });
  assert.deepEqual(fraseDaPlataformaSemMesmoLucro({ plataforma: 'iFood' }), { texto: ' · No iFood', preco: null });
});
