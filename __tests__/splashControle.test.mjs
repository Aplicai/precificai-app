/**
 * Abertura do app (22/12/2026): a abertura nativa some uma vez só, na 1ª tela
 * de verdade ou no prazo de segurança (nunca fica presa).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { criarControleSplash, PRAZO_SPLASH_MS } from '../src/utils/splashControle.js';

function relogio() {
  const tarefas = new Map();
  let id = 0;
  return {
    agendar: (fn, ms) => { id += 1; tarefas.set(id, { fn, ms }); return id; },
    cancelar: (t) => { tarefas.delete(t); },
    disparar: () => { for (const [k, t] of [...tarefas]) { tarefas.delete(k); t.fn(); } },
    pendentes: () => tarefas.size,
    prazos: () => [...tarefas.values()].map((t) => t.ms),
  };
}

test('prazo padrão de 6 s', () => {
  assert.equal(PRAZO_SPLASH_MS, 6000);
});

test('liberar esconde uma vez só e cancela o prazo', () => {
  const r = relogio();
  let escondeu = 0;
  const c = criarControleSplash({ esconder: () => { escondeu += 1; }, agendar: r.agendar, cancelar: r.cancelar });
  c.segurar();
  assert.equal(r.pendentes(), 1);
  assert.deepEqual(r.prazos(), [6000]);
  assert.equal(c.liberar(), true);
  assert.equal(c.liberar(), false);
  assert.equal(escondeu, 1);
  assert.equal(r.pendentes(), 0);
  assert.equal(c.liberado(), true);
});

test('ninguém liberou: o prazo esconde (nunca fica presa)', () => {
  const r = relogio();
  let escondeu = 0;
  const c = criarControleSplash({ esconder: () => { escondeu += 1; }, agendar: r.agendar, cancelar: r.cancelar, prazoMs: 100 });
  c.segurar();
  c.segurar(); // idempotente
  assert.equal(r.pendentes(), 1);
  r.disparar();
  assert.equal(escondeu, 1);
  assert.equal(c.liberado(), true);
  c.liberar();
  assert.equal(escondeu, 1);
});

test('segurar depois de liberado não agenda nada', () => {
  const r = relogio();
  const c = criarControleSplash({ esconder: () => {}, agendar: r.agendar, cancelar: r.cancelar });
  c.liberar();
  c.segurar();
  assert.equal(r.pendentes(), 0);
});

test('esconder que lança ou rejeita não quebra', async () => {
  const c1 = criarControleSplash({ esconder: () => { throw new Error('x'); } });
  assert.equal(c1.liberar(), true);
  const c2 = criarControleSplash({ esconder: () => Promise.reject(new Error('y')) });
  assert.equal(c2.liberar(), true);
  await new Promise((res) => setTimeout(res, 0));
});
