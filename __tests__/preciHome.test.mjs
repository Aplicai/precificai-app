/**
 * Testes — a Precí nas Pendências da Home (Tour v5, 199): src/utils/preciHome.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { falaPendencias, TITULO_PREJUIZO } = await import('../src/utils/preciHome.js');

const vozOk = (f) => {
  assert.ok(f.texto.length <= 96, f.texto);
  assert.doesNotMatch(f.texto, /[.!?]\s+\S|margem|[—–]/i, f.texto);
};

test('sem pendência: a Precí diz que está tudo em ordem', () => {
  const f = falaPendencias([]);
  vozOk(f);
  assert.equal(f.reacao, 'certo');
  assert.equal(f.tom, undefined);
  assert.deepEqual(falaPendencias(null), f);
});

test('prejuízo de verdade: só "fraco", com o título "Opa, prejuízo!"', () => {
  let f = falaPendencias([{ tipo: 'error' }, { tipo: 'warning' }]);
  vozOk(f);
  assert.equal(f.reacao, 'fraco');
  assert.equal(f.titulo, TITULO_PREJUIZO);
  assert.equal(f.tom, 'alerta');
  assert.match(f.texto, /um produto/);
  f = falaPendencias([{ tipo: 'error' }, { tipo: 'error' }, { tipo: 'error' }]);
  vozOk(f);
  assert.match(f.texto, /3 produtos/);
});

test('lucro baixo sem prejuízo: preocupada, sem título vermelho', () => {
  const f = falaPendencias([{ tipo: 'warning' }]);
  vozOk(f);
  assert.equal(f.reacao, 'preocupa');
  assert.equal(f.titulo, undefined);
});
