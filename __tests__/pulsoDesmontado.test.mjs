// Revisão UX 1.0.1 (7): a espera depois do pulso é cancelada quando a tela
// some (a navegação/fechar de depois não roda numa tela desmontada), e o
// modal de criar só libera o "Salvar" depois do pulso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarEspera } from '../src/utils/pulsoSucesso.js';

function relogioFalso() {
  const fila = new Map(); let n = 0; const cancelados = [];
  return {
    agendar: (fn, ms) => { n += 1; fila.set(n, { fn, ms }); return n; },
    cancelar: (id) => { cancelados.push(id); fila.delete(id); },
    rodar: () => { for (const [id, t] of [...fila]) { fila.delete(id); t.fn(); } },
    fila, cancelados,
  };
}
const resolveu = async (p) => {
  let ok = false; p.then(() => { ok = true; });
  await new Promise((r) => setImmediate(r));
  return ok;
};

test('espera resolve quando o tempo passa', async () => {
  const r = relogioFalso();
  const e = criarEspera(300, r);
  assert.equal(r.fila.get(1).ms, 300);
  assert.equal(await resolveu(e.promessa), false);
  r.rodar();
  assert.equal(await resolveu(e.promessa), true);
});

test('espera zero resolve na hora (reduzir movimento)', async () => {
  const r = relogioFalso();
  const e = criarEspera(0, r);
  assert.equal(r.fila.size, 0);
  assert.equal(await resolveu(e.promessa), true);
});

test('espera cancelada nunca resolve (o "depois" não roda)', async () => {
  const r = relogioFalso();
  const e = criarEspera(300, r);
  e.cancelar();
  assert.deepEqual(r.cancelados, [1]);
  r.rodar();
  assert.equal(await resolveu(e.promessa), false);
  e.cancelar(); // de novo: sem erro
});

test('hook cancela as esperas ao desmontar e não espera desmontado', () => {
  const src = readFileSync(new URL('../src/hooks/usePulsoSucesso.js', import.meta.url), 'utf8');
  assert.match(src, /criarEspera\(esperaAntesDeSair\(reduzir\)\)/);
  assert.match(src, /montadoRef\.current = false;/);
  assert.match(src, /esperasRef\.current\.forEach\(\(e\) => e\.cancelar\(\)\)/);
  assert.match(src, /if \(!montadoRef\.current\) return new Promise\(\(\) => \{\}\);/);
});

test('EntityCreateModal: setSaving(false) só depois do pulso', () => {
  const src = readFileSync(new URL('../src/components/EntityCreateModal.js', import.meta.url), 'utf8');
  const i = src.indexOf('await pulso.pulsar();');
  assert.ok(i > 0);
  const antes = src.slice(src.lastIndexOf('notifyDataChanged(\'produtos\');', i), i);
  assert.ok(!/setSaving\(false\)/.test(antes), 'setSaving(false) antes do pulso');
  assert.match(src.slice(i, i + 120), /await pulso\.pulsar\(\);\s*setSaving\(false\);/);
});
