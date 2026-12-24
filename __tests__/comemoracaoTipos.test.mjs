// UX 1.0.1: cada <Comemoracao> conta as vezes pelo seu `tipo` — tipos iguais
// dividiriam o contador (a segunda festa já sairia "discreta").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const USOS = ['src/screens/onboarding/EntradaScreen.js', 'src/components/trilha/Trilha.js'];

test('todo <Comemoracao> passa um tipo próprio', () => {
  const tipos = [];
  for (const f of USOS) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/<Comemoracao\b([^\n]*)/g)) {
      const t = m[1].match(/\btipo="([^"]+)"/);
      assert.ok(t, `${f}: <Comemoracao> sem tipo`);
      tipos.push(t[1]);
    }
  }
  assert.deepEqual([...tipos].sort(), ['receita-pronta', 'resultado', 'trilha']);
  assert.equal(new Set(tipos).size, tipos.length);
});
