/**
 * Testes — src/utils/toastBus.js (auditoria A8). Roda via `npm test`.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { showToast, subscribeToast, montarPayloadToast } from '../src/utils/toastBus.js';

test('showToast entrega payload com defaults (check-circle, 2500ms) e id único', () => {
  const got = [];
  const off = subscribeToast((p) => got.push(p));
  showToast('Entrada registrada');
  showToast('Outra');
  off();
  assert.equal(got.length, 2);
  assert.equal(got[0].message, 'Entrada registrada');
  assert.equal(got[0].icon, 'check-circle');
  assert.equal(got[0].durationMs, 2500);
  assert.equal(typeof got[0].id, 'number');
  assert.notEqual(got[0].id, got[1].id);
});

test('ícone e duração customizados são repassados', () => {
  const got = [];
  const off = subscribeToast((p) => got.push(p));
  showToast('PDF exportado', 'file-text', 4000);
  off();
  assert.deepEqual([got[0].icon, got[0].durationMs], ['file-text', 4000]);
});

test('unsubscribe para de receber; listener que lança não quebra o bus', () => {
  const got = [];
  const off = subscribeToast((p) => got.push(p));
  off();
  showToast('ignorado');
  assert.equal(got.length, 0);
  const offBad = subscribeToast(() => { throw new Error('x'); });
  assert.doesNotThrow(() => showToast('ok'));
  offBad();
});

test('showToast tolera objeto { message, icon, durationMs } (sem quebrar o InfoToast)', () => {
  const got = [];
  const off = subscribeToast((p) => got.push(p));
  showToast({ message: 'Pagamento confirmado.', icon: 'check-circle', durationMs: 6000 });
  showToast({ message: 'Só texto' });
  off();
  assert.equal(got[0].message, 'Pagamento confirmado.');
  assert.equal(typeof got[0].message, 'string');
  assert.deepEqual([got[0].icon, got[0].durationMs], ['check-circle', 6000]);
  assert.deepEqual([got[1].message, got[1].icon, got[1].durationMs], ['Só texto', 'check-circle', 2500]);
});

test('montarPayloadToast: argumentos posicionais vencem os do objeto; valores inválidos viram padrão', () => {
  assert.deepEqual(
    montarPayloadToast({ message: 'a', icon: 'x', durationMs: 1 }, 'info', 4000),
    { message: 'a', icon: 'info', durationMs: 4000 },
  );
  assert.deepEqual(montarPayloadToast(undefined), { message: '', icon: 'check-circle', durationMs: 2500 });
  assert.deepEqual(montarPayloadToast(42, null, -1), { message: '42', icon: 'check-circle', durationMs: 2500 });
});
