// UX 1.0.1: puxar para atualizar = ler de novo do servidor. As listas
// principais limpam o cache de leitura (45 s) antes de recarregar, como o Início.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TELAS = ['HomeScreen', 'ProdutosListScreen', 'MateriasPrimasScreen', 'EmbalagensScreen', 'PreparosScreen'];

for (const tela of TELAS) {
  test(`${tela}: onRefresh chama clearQueryCache antes de recarregar`, () => {
    const src = readFileSync(new URL(`../src/screens/${tela}.js`, import.meta.url), 'utf8');
    assert.match(src, /import \{[^}]*\bclearQueryCache\b[^}]*\} from '\.\.\/database\/supabaseDb'/);
    const i = src.indexOf('async function handleRefresh()');
    assert.ok(i >= 0, 'sem handleRefresh');
    const corpo = src.slice(i, src.indexOf('\n  }\n', i));
    const limpa = corpo.indexOf('clearQueryCache()');
    const carrega = corpo.search(/await load(All|Data)\(/);
    assert.ok(limpa >= 0, 'handleRefresh não limpa o cache');
    assert.ok(carrega > limpa, 'limpa o cache depois de recarregar');
    assert.match(src, /onRefresh=\{handleRefresh\}/);
  });
}
