import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avisoDeExclusao, AVISO_COM_DESFAZER, AVISO_SEM_DESFAZER, DURACAO_DESFAZER_MS } from '../src/utils/desfazerExclusao.js';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('aviso bate com o que acontece', () => {
  assert.equal(avisoDeExclusao({ comDesfazer: true }), 'Você pode desfazer logo depois.');
  assert.equal(avisoDeExclusao({}), 'Esta ação não pode ser desfeita.');
  assert.equal(AVISO_COM_DESFAZER, avisoDeExclusao({ comDesfazer: true }));
  assert.equal(AVISO_SEM_DESFAZER, avisoDeExclusao());
});

test('toast de desfazer dura ~7 s', () => {
  assert.equal(DURACAO_DESFAZER_MS, 7000);
  assert.match(ler('src/components/UndoToast.js'), /durationMs = DURACAO_DESFAZER_MS/);
  assert.doesNotMatch(ler('src/components/EntityCreateModal.js'), /durationMs=\{5000\}/);
});

test('ConfirmDeleteModal usa o aviso pelo comDesfazer (sem texto fixo)', () => {
  const m = ler('src/components/ConfirmDeleteModal.js');
  assert.match(m, /comDesfazer = false/);
  assert.match(m, /avisoDeExclusao\(\{ comDesfazer \}\)/);
  assert.doesNotMatch(m, />Esta ação não pode ser desfeita\.</);
});

test('exclusões com DESFAZER marcam comDesfazer; categoria (sem desfazer) não', () => {
  for (const f of ['EmbalagensScreen', 'PreparosScreen', 'MateriasPrimasScreen', 'ProdutosListScreen']) {
    const s = ler(`src/screens/${f}.js`);
    assert.match(s, /comDesfazer=\{!!confirmDelete\?\.comDesfazer\}/, f);
    assert.equal((s.match(/comDesfazer: true/g) || []).length, 2, `${f}: item e em massa`);
    const cat = s.slice(s.indexOf("titulo: 'Excluir categoria'") - 200, s.indexOf("titulo: 'Excluir categoria'") + 200);
    assert.doesNotMatch(cat, /comDesfazer/, `${f}: categoria não tem desfazer`);
  }
  for (const f of ['DeliveryProdutosScreen', 'DeliveryCombosScreen', 'FluxoCaixaDREScreen']) {
    assert.match(ler(`src/screens/${f}.js`), /<ConfirmDeleteModal\n[\s\S]{0,120}comDesfazer\n/, f);
  }
  // Produto excluído pela ficha não tem desfazer: mantém o aviso.
  const ficha = ler('src/screens/ProdutoFormScreen.js');
  assert.doesNotMatch(ficha, /comDesfazer/);
});
