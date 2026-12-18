/**
 * H13b (tour 9): "Preços que mudaram" usa o preço atual gravado no ingrediente.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { variacoesDePreco } from '../src/utils/relatorios.js';

const HIST = [
  { materia_prima_id: 15369, valor_pago: 18.99, preco_por_kg: 4.00633, data: '2026-12-18T20:40:15Z' },
  { materia_prima_id: 15369, valor_pago: 77.88, preco_por_kg: 16.4304, data: '2026-12-18T20:39:49Z' },
  { materia_prima_id: 15369, valor_pago: 18.99, preco_por_kg: 9.495, data: '2026-12-18T20:34:31Z' },
];

test('tour 9: atual é o preço gravado (18,99), anterior o último diferente do histórico (4,01)', () => {
  const v = variacoesDePreco([{ id: 15369, nome: 'Leite condensado', preco_por_kg: 18.99 }], HIST);
  assert.equal(v.length, 1);
  assert.equal(v[0].atual, 18.99);
  assert.ok(Math.abs(v[0].anterior - 4.00633) < 1e-9);
  assert.ok(v[0].delta > 3.7);
});

test('histórico mais novo igual ao atual: compara com o anterior a ele', () => {
  const v = variacoesDePreco([{ id: 1, nome: 'X', preco_por_kg: 10 }], [
    { materia_prima_id: 1, preco_por_kg: 10, data: '2026-12-02' },
    { materia_prima_id: 1, preco_por_kg: 8, data: '2026-12-01' },
  ]);
  assert.equal(v[0].anterior, 8);
  assert.equal(v[0].atual, 10);
  assert.equal(v[0].quando, '2026-12-02');
});

test('sem preço diferente, variação < 5%, sem preço atual ou ignorado: fora', () => {
  assert.equal(variacoesDePreco([{ id: 1, preco_por_kg: 10 }], [{ materia_prima_id: 1, preco_por_kg: 10, data: 'x' }]).length, 0);
  assert.equal(variacoesDePreco([{ id: 1, preco_por_kg: 10 }], [{ materia_prima_id: 1, preco_por_kg: 9.8, data: 'x' }]).length, 0);
  assert.equal(variacoesDePreco([{ id: 1, preco_por_kg: 0 }], [{ materia_prima_id: 1, preco_por_kg: 5, data: 'x' }]).length, 0);
  assert.equal(variacoesDePreco([{ id: 1, preco_por_kg: 10, marca: 'k' }], [{ materia_prima_id: 1, preco_por_kg: 5, data: 'x' }], { ignorar: (i) => i.marca === 'k' }).length, 0);
});
