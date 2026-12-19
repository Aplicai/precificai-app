// Tour 12 (R13b): margem com 1 casa em todo lugar (F07) e lista de
// ingredientes trocando o item salvo na hora (F06).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMargem } from '../src/utils/calculations.js';
import { notifyDataChanged, subscribeDataChanged, aplicarLinhasRecentes } from '../src/utils/dataSync.js';

test('F07: formatMargem usa 1 casa (12,61% → 12,6%)', () => {
  assert.equal(formatMargem(0.1261), '12,6%');
  assert.equal(formatMargem(0.15), '15,0%');
  assert.equal(formatMargem(-0.052), '-5,2%');
  assert.equal(formatMargem(NaN), '0,0%');
});

test('F06: a linha salva vai junto no aviso e uma releitura antiga não volta o preço velho', () => {
  let recebida = null;
  const parar = subscribeDataChanged((t, linha) => { if (t === 'materias_primas') recebida = linha; });
  const antes = Date.now() - 1000;
  notifyDataChanged('materias_primas', { id: 7, preco_por_kg: 22.99 });
  parar();
  assert.deepEqual(recebida, { id: 7, preco_por_kg: 22.99 });
  const lidas = [{ id: 7, nome: 'Leite', preco_por_kg: 18.99 }, { id: 8, nome: 'Açúcar', preco_por_kg: 5 }];
  const r = aplicarLinhasRecentes('materias_primas', lidas, antes);
  assert.equal(r[0].preco_por_kg, 22.99);
  assert.equal(r[0].nome, 'Leite');
  assert.equal(r[1], lidas[1]);
  // Leitura que saiu DEPOIS da gravação: fica como veio do servidor.
  assert.equal(aplicarLinhasRecentes('materias_primas', lidas, Date.now() + 1), lidas);
});
