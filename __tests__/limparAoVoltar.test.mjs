/**
 * Revisão UX 1.0.1 (#3): na web não há "puxar para atualizar"; ao voltar para
 * a aba, o cache de leitura (45 s) é limpo para mostrar o que mudou em outro
 * aparelho. E Financeiro/Margem baixa limpam o cache ao puxar.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const L = await import('../src/database/limparAoVoltar.js');
const fonte = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

function docFalso() {
  const ouvintes = new Set();
  return {
    visibilityState: 'visible',
    addEventListener: (ev, fn) => { if (ev === 'visibilitychange') ouvintes.add(fn); },
    removeEventListener: (ev, fn) => { if (ev === 'visibilitychange') ouvintes.delete(fn); },
    disparar() { for (const f of [...ouvintes]) f(); },
    get total() { return ouvintes.size; },
  };
}

test('limpa o cache só quando a aba volta a ficar visível', () => {
  L._resetParaTestes();
  const doc = docFalso();
  let limpou = 0;
  L.instalarLimpezaAoVoltar({ doc, limpar: () => { limpou++; } });
  doc.visibilityState = 'hidden'; doc.disparar();
  assert.equal(limpou, 0);
  doc.visibilityState = 'visible'; doc.disparar();
  assert.equal(limpou, 1);
});

test('instala uma vez só', () => {
  L._resetParaTestes();
  const doc = docFalso();
  L.instalarLimpezaAoVoltar({ doc, limpar: () => {} });
  L.instalarLimpezaAoVoltar({ doc, limpar: () => {} });
  assert.equal(doc.total, 1);
});

test('sem document (nativo): não faz nada nem quebra', () => {
  L._resetParaTestes();
  assert.doesNotThrow(() => L.instalarLimpezaAoVoltar({ doc: undefined, limpar: () => {} }));
  assert.doesNotThrow(() => L.instalarLimpezaAoVoltar({ doc: {}, limpar: () => {} }));
});

test('App.js instala a limpeza só na web', () => {
  const s = fonte('App.js');
  assert.match(s, /instalarLimpezaAoVoltar/);
  assert.match(s, /Platform\.OS === 'web'[^\n]*\n?[^\n]*instalarLimpezaAoVoltar|instalarLimpezaAoVoltar[\s\S]{0,200}Platform\.OS === 'web'|Platform\.OS === 'web'[\s\S]{0,300}instalarLimpezaAoVoltar/);
});

for (const tela of ['FinanceiroConfigScreen', 'MargemBaixaScreen']) {
  test(`${tela}: puxar para atualizar limpa o cache antes de recarregar`, () => {
    const src = fonte(`src/screens/${tela}.js`);
    assert.match(src, /import \{[^}]*\bclearQueryCache\b[^}]*\} from '\.\.\/database\/supabaseDb'/);
    const i = src.indexOf('async function handleRefresh()');
    const corpo = src.slice(i, src.indexOf('\n  }\n', i));
    const limpa = corpo.indexOf('clearQueryCache()');
    assert.ok(limpa >= 0);
    assert.ok(corpo.indexOf('await loadData(') > limpa);
  });
}
