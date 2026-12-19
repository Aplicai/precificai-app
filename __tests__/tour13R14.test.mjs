/**
 * Tour 13 (R14): resumo do relatório de ingredientes (F07c) e exemplos do
 * "Novo produto" com a lista atual (D04).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { resumoIngredientes } from '../src/utils/resumoIngredientes.js';
import { exemplosSemRepetir } from '../src/utils/entradaExtras.js';

test('F07c: alta de 21% não é "em dia"', () => {
  const r = resumoIngredientes({ pendencias: 0, variacoes: [{ delta: 0.211 }] });
  assert.equal(r.texto, '1 ingrediente subiu mais de 10%');
  assert.equal(r.tom, 'atencao');
  assert.equal(resumoIngredientes({ variacoes: [{ delta: 0.2 }, { delta: 0.15 }, { delta: -0.3 }] }).texto, '2 ingredientes subiram mais de 10%');
});

test('F07c: queda ou alta pequena continua em dia; pendência tem prioridade', () => {
  assert.deepEqual(resumoIngredientes({ variacoes: [{ delta: 0.06 }, { delta: -0.4 }] }), { texto: 'Seus ingredientes estão em dia', tom: 'ok' });
  assert.equal(resumoIngredientes({ pendencias: 2, variacoes: [{ delta: 0.5 }] }).texto, '2 ingredientes precisam de atenção');
});

test('D04: com Brigadeiro e Beijinho na conta, os exemplos de doces não repetem', () => {
  const ex = exemplosSemRepetir('doces', ['Brigadeiro 25 g', 'Beijinho 20 g']);
  assert.ok(!ex.some((x) => /brigadeiro|beijinho/i.test(x)), ex.join(', '));
  assert.equal(ex[0], 'Bombom de morango');
});
