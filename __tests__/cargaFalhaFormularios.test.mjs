import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estadoCargaFicha, podeGravarRegistro } from '../src/utils/gravacaoSegura.js';

// Tour v8 re-check (GRAVE 3, web d-13/d-14): editar um ingrediente sem
// internet abria o formulário VAZIO com "Salvar e voltar" ativo.
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('regra: registro que não carregou esconde o form e trava a gravação', () => {
  assert.equal(estadoCargaFicha({ editando: true, erroCarga: 'registro' }).mostrarForm, false);
  assert.equal(podeGravarRegistro('registro'), false);
  assert.equal(podeGravarRegistro(null), true);
});

for (const [arquivo, carga] of [
  ['src/screens/MateriaPrimaFormScreen.js', 'async function loadItem'],
  ['src/screens/EmbalagemFormScreen.js', 'async function carregarItem'],
]) {
  test(`${arquivo}: falha ao carregar → Precí "Tentar de novo", nada é gravado`, () => {
    const t = src(arquivo);
    const trecho = t.slice(t.indexOf(carga), t.indexOf(carga) + 1400);
    assert.match(trecho, /definirErroCarga\('registro'\)/, 'item nulo (erro ou sumiu) marca o erro de carga');
    assert.match(t, /estadoCargaFicha\(\{ editando: !!editId, erroCarga \}\)/);
    assert.match(t, /<PreciSemConexao[\s\S]{0,80}onRetry=\{recarregarItem\}/);
    assert.match(t, /if \(!podeGravarRegistro\(erroCargaRef\.current\)\) return/, 'o autosave não grava o form vazio');
  });
}

test('MateriaPrimaFormScreen: esqueleto enquanto abre (não mostra o form vazio)', () => {
  const t = src('src/screens/MateriaPrimaFormScreen.js');
  assert.match(t, /if \(editId && !loaded\) \{[\s\S]{0,200}Skeleton\.Form/);
});

test('EmbalagemFormScreen: sem carga, sem rodapé de salvar', () => {
  assert.match(src('src/screens/EmbalagemFormScreen.js'), /\{carregando \|\| semCarga \? null : editId \?/);
});

test('EntityCreateModal (receita base/produto): falha ao carregar → Precí e Salvar desligado', () => {
  const t = src('src/components/EntityCreateModal.js');
  assert.match(t, /cargaRegistroFalhou && isEditing && !loading\) \? \([\s\S]{0,120}<PreciSemConexao[\s\S]{0,40}onRetry=\{loadForEdit\}/);
  assert.match(t, /disabled=\{saving \|\| loading \|\| pulso\.mostrando \|\| \(cargaRegistroFalhou && isEditing\)\}/);
  assert.equal((t.match(/setCargaRegistroFalhou\(true\)/g) || []).length, 3);
});
