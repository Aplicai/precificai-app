/**
 * Testes — src/utils/fonteDmSans.js e ordem do wrapper de Text (tour 7, item 1).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { ajusteDmSans, aplicarDmSans } from '../src/utils/fonteDmSans.js';

test('sem família: DM Sans pelo peso, antes do estilo da tela', () => {
  assert.deepEqual(ajusteDmSans({}), { antes: { fontFamily: 'DMSans-Regular' }, depois: null });
  assert.deepEqual(ajusteDmSans({ fontWeight: '600' }).antes, { fontFamily: 'DMSans-SemiBold' });
  assert.deepEqual(ajusteDmSans({ fontWeight: 500 }).antes, { fontFamily: 'DMSans-Medium' });
});

test('negrito (string, número ou bold) vira família Bold com peso neutro', () => {
  for (const fontWeight of ['700', 700, 'bold']) {
    assert.deepEqual(ajusteDmSans({ fontWeight }).depois, { fontFamily: 'DMSans-Bold', fontWeight: 'normal' });
  }
  assert.deepEqual(ajusteDmSans({ fontWeight: '800' }).depois, { fontFamily: 'DMSans-ExtraBold', fontWeight: 'normal' });
});

test('família DM Sans + fontWeight 700 (título do login) mantém a família e neutraliza o peso', () => {
  assert.deepEqual(ajusteDmSans({ fontFamily: 'DMSans-Bold', fontWeight: '700' }).depois,
    { fontFamily: 'DMSans-Bold', fontWeight: 'normal' });
  assert.deepEqual(ajusteDmSans({ fontFamily: 'DMSans-SemiBold', fontWeight: '700' }).depois,
    { fontFamily: 'DMSans-SemiBold', fontWeight: 'normal' });
  assert.deepEqual(ajusteDmSans({ fontFamily: 'DMSans-Regular', fontWeight: 'bold' }).depois,
    { fontFamily: 'DMSans-Bold', fontWeight: 'normal' });
});

test("'System'/'Roboto' explícito vira DM Sans", () => {
  assert.deepEqual(ajusteDmSans({ fontFamily: 'System' }).depois, { fontFamily: 'DMSans-Regular' });
  assert.deepEqual(ajusteDmSans({ fontFamily: 'Roboto', fontWeight: '700' }).depois, { fontFamily: 'DMSans-Bold', fontWeight: 'normal' });
});

test('fonte de ícone e Text aninhado sem negrito ficam como estão', () => {
  assert.equal(ajusteDmSans({ fontFamily: 'Feather', fontWeight: '700' }), null);
  assert.equal(ajusteDmSans({}, { aninhado: true }), null);
  assert.equal(ajusteDmSans({ fontFamily: 'DMSans-Medium' }), null);
  const s = { color: 'red' };
  assert.equal(aplicarDmSans(s, { fontFamily: 'Feather' }), s);
  assert.deepEqual(aplicarDmSans(s, {}), [{ fontFamily: 'DMSans-Regular' }, s]);
});

test('index.js importa o wrapper antes de qualquer tela (imports sobem para o topo)', () => {
  const src = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
  const imports = [...src.matchAll(/^import .*$/gm)].map((m) => m[0]);
  assert.equal(imports[0], "import './src/utils/textoAndroid';");
  assert.ok(imports.indexOf("import App from './App';") > 0);
});
