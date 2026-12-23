import { test } from 'node:test';
import assert from 'node:assert/strict';
import { receitaIgual, produtoSemMudanca } from '../src/services/montarReceitaService.js';

const anterior = {
  ings: [{ id: 1, materia_prima_id: 10, quantidade_utilizada: 0.395 }, { id: 2, materia_prima_id: 11, quantidade_utilizada: 40 }],
  preps: [],
  embs: [{ id: 3, embalagem_id: 20, quantidade_utilizada: 25 }],
};

test('mesma receita: não regrava', () => {
  assert.equal(receitaIgual(anterior, [
    { tipo: 'mp', id: 11, q: 40 }, { tipo: 'emb', id: 20, q: 25 }, { tipo: 'mp', id: 10, q: 0.395 },
  ]), true);
});

test('quantidade, item novo, receita base ou linha a mais: regrava', () => {
  assert.equal(receitaIgual(anterior, [{ tipo: 'mp', id: 10, q: 0.4 }, { tipo: 'mp', id: 11, q: 40 }, { tipo: 'emb', id: 20, q: 25 }]), false);
  assert.equal(receitaIgual(anterior, [{ tipo: 'mp', novo: 0, q: 0.395 }, { tipo: 'mp', id: 11, q: 40 }, { tipo: 'emb', id: 20, q: 25 }]), false);
  assert.equal(receitaIgual({ ...anterior, preps: [{ id: 9 }] }, [{ tipo: 'mp', id: 10, q: 0.395 }, { tipo: 'mp', id: 11, q: 40 }, { tipo: 'emb', id: 20, q: 25 }]), false);
  assert.equal(receitaIgual(anterior, [{ tipo: 'mp', id: 10, q: 0.395 }, { tipo: 'mp', id: 11, q: 40 }]), false);
  assert.equal(receitaIgual(null, []), false);
});

test('produto sem mudança', () => {
  const p = { nome: 'Brigadeiro', rendimento_total: 1, unidade_rendimento: 'por_unidade', rendimento_unidades: 25, preco_venda: 2.5 };
  assert.equal(produtoSemMudanca(p, { nome: 'Brigadeiro', rende: 25, precoGravado: 2.5 }), true);
  assert.equal(produtoSemMudanca(p, { nome: 'Brigadeiro', rende: 25, precoGravado: 2.6 }), false);
  assert.equal(produtoSemMudanca(p, { nome: 'Brigadeiro', rende: 30, precoGravado: 2.5 }), false);
  assert.equal(produtoSemMudanca({ ...p, unidade_rendimento: 'kg' }, { nome: 'Brigadeiro', rende: 25, precoGravado: 2.5 }), false);
});
