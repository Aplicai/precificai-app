// UX 1.0.1 (Fitts): os ✕/fechar/limpar que sobraram usam hitSlopPara (alvo ≥ 48).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const CASOS = [
  ['src/screens/ProdutoFormScreen.js', ['const REMOVE_HIT_SLOP = hitSlopPara(32)', 'hitSlopPara(16)']],
  ['src/screens/MateriaPrimaFormScreen.js', ['hitSlopPara(16)']],
  ['src/screens/EmbalagemFormScreen.js', ['hitSlopPara(16)']],
  ['src/screens/FinanceiroConfigScreen.js', ['hitSlopPara(36)', 'hitSlopPara(26)']],
  ['src/screens/PerfilScreen.js', ['hitSlopPara(18)']],
  ['src/components/EntityCreateModal.js', ['hitSlopPara(32)', 'hitSlopPara(24)', 'hitSlopPara(23)', 'hitSlopPara(16)']],
  ['src/screens/onboarding/EntradaScreen.js', ['style={s.tirar} hitSlop={hitSlopPara(32, 34)}', 'hitSlopPara(32, 40)', 'hitSlopPara(28, 40)']],
  ['src/screens/HomeScreen.js', ['onPress={() => setShowNotif(false)} hitSlop={hitSlopPara(20)}']],
];

for (const [arquivo, trechos] of CASOS) {
  test(`${arquivo}: ✕ e fechar com hitSlopPara`, () => {
    const src = ler(arquivo);
    assert.match(src, /import \{ hitSlopPara \} from '(\.\.\/)+utils\/alvoToque'/);
    for (const t of trechos) assert.ok(src.includes(t), `faltou: ${t}`);
  });
}

test('EntradaScreen: os três "Tirar" da receita têm alvo de 48', () => {
  const src = ler('src/screens/onboarding/EntradaScreen.js');
  assert.equal((src.match(/style=\{s\.tirar\} hitSlop=\{hitSlopPara\(32, 34\)\}/g) || []).length, 3);
  assert.equal((src.match(/style=\{s\.tirar\} accessibilityRole/g) || []).length, 0);
});
