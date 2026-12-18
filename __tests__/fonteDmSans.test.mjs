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

test('tour 8: troca o Text pelo getter do índice mesmo com export default só-getter (Metro)', async () => {
  const { trocarNoIndice } = await import('../src/utils/fonteDmSans.js');
  const Original = () => null;
  // Como o Metro compila `export default TextImpl` do Text.js:
  const modText = {};
  Object.defineProperty(modText, 'default', { enumerable: true, get: () => Original });
  try { modText.default = 'x'; } catch (_) { /* modo estrito lança */ }
  assert.equal(modText.default, Original, 'mod.default não troca: era a causa do Roboto');
  // Como o index do react-native expõe o Text (objeto literal com getter):
  const RN = { get Text() { return modText.default; } };
  const Novo = () => null;
  assert.equal(trocarNoIndice(RN, 'Text', Novo), true);
  assert.equal(RN.Text, Novo);
  assert.equal(trocarNoIndice(null, 'Text', Novo), false);
});

test('textoAndroid usa trocarNoIndice para Text, TextInput e Animated.Text', () => {
  const src = readFileSync(new URL('../src/utils/textoAndroid.js', import.meta.url), 'utf8');
  assert.match(src, /trocarNoIndice\(require\('react-native'\), nome, Embrulhado\)/);
  assert.match(src, /trocarNoIndice\(Animado, 'Text'/);
});
