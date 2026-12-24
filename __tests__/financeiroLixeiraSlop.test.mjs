// Revisão UX 1.0.1 (6): a folga de toque da lixeira (hitSlopPara(26), ~11 px
// para cada lado) passava por cima do lápis/valor ao lado (margem de 4) e
// roubava o toque. À esquerda a folga não passa da margem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/screens/FinanceiroConfigScreen.js', import.meta.url), 'utf8');

test('lixeiras ao lado de outro toque: folga esquerda = margem esquerda', () => {
  const usos = src.match(/style=\{s\.despDeleteBtn\}[\s\S]*?hitSlop=\{[^\n]*\}/g) || [];
  assert.equal(usos.length, 2);
  for (const u of usos) assert.match(u, /hitSlop=\{\{ \.\.\.hitSlopPara\(26\), left: spacing\.xs \}\}/);
  assert.match(src, /despDeleteBtn: \{\s*padding: spacing\.xs \+ 2,\s*marginLeft: spacing\.xs,/);
});
