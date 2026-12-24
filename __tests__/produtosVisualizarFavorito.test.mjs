// Revisão UX 1.0.1 (8): "Visualizar" na seleção abre a categoria recolhida
// antes de expandir o cartão; favoritar um produto avisa se a gravação falhar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/screens/ProdutosListScreen.js', import.meta.url), 'utf8');

test('Visualizar (celular) abre a seção recolhida antes de expandir o cartão', () => {
  const i = src.indexOf("label: 'Visualizar'");
  assert.ok(i > 0);
  const corpo = src.slice(i, src.indexOf("label: 'Mover'", i));
  const abre = corpo.indexOf('[secao.catId]: false');
  assert.ok(abre > 0, 'não abre a seção');
  assert.ok(abre < corpo.indexOf('setExpandidoId(item.id)'));
  assert.match(corpo, /visibleSections\.find\(\(s\) => s\.data\.some\(\(d\) => d\.id === item\.id\)\)/);
});

test('toggleFavoritoSingular: erro vira o toast de erro do app', () => {
  const i = src.indexOf('async function toggleFavoritoSingular(');
  const corpo = src.slice(i, src.indexOf('\n  }\n', i));
  assert.match(corpo, /try \{[\s\S]*UPDATE produtos SET favorito[\s\S]*\} catch \(e\) \{/);
  assert.match(corpo, /setInfoToast\(\{ message: mensagemErroSalvar\(e, [^)]*\), icon: 'alert-triangle' \}\);\s*return;/);
});
