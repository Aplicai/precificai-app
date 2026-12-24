// Revisão UX 1.0.1 (5): "Salvar e voltar" com nome vazio (ou quantidade/preço
// inválidos) mostrava "Salvo" e saía sem gravar. O autosave agora devolve
// SALVAR_INVALIDO e a tela fica, sem pulso nem toast, com o campo marcado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SALVAR_INVALIDO, desfechoDoSalvar } from '../src/utils/pulsoSucesso.js';

const ler = (p) => readFileSync(new URL(`../src/screens/${p}`, import.meta.url), 'utf8');

test('desfecho do salvar: inválido, erro ou ok', () => {
  assert.equal(SALVAR_INVALIDO, 'invalido');
  assert.equal(desfechoDoSalvar(SALVAR_INVALIDO), 'invalido');
  assert.equal(desfechoDoSalvar(false), 'erro');
  assert.equal(desfechoDoSalvar(true), 'ok');
  assert.equal(desfechoDoSalvar([]), 'ok');
  assert.equal(desfechoDoSalvar([{ id: 1 }]), 'ok');
  assert.equal(desfechoDoSalvar(undefined), 'ok');
});

test('Embalagem: autosave devolve SALVAR_INVALIDO sem nome ou com quantidade <= 0', () => {
  const src = ler('EmbalagemFormScreen.js');
  const i = src.indexOf('async function autoSave()');
  const corpo = src.slice(i, src.indexOf("setSaveStatus('saving')", i));
  assert.match(corpo, /if \(!f\.nome\.trim\(\)\) return SALVAR_INVALIDO;/);
  assert.match(corpo, /if \(q <= 0\) \{ setSaveStatus\(null\); return SALVAR_INVALIDO; \}/);
});

test('Embalagem: "Salvar e voltar" inválido fica na tela, marca o campo, sem toast nem pulso', () => {
  const src = ler('EmbalagemFormScreen.js');
  const i = src.indexOf('const ok = await autoSave();');
  assert.ok(i > 0);
  const trecho = src.slice(i, src.indexOf('await pulso.pulsar();', i));
  const j = trecho.indexOf("desfechoDoSalvar(ok) === 'invalido'");
  assert.ok(j >= 0, 'sem tratamento do inválido');
  const bloco = trecho.slice(j, trecho.indexOf('return;', j));
  assert.match(bloco, /setErrors\(validateForm\(formRef\.current\)\)/);
  assert.match(bloco, /allowExit\.current = false/);
  assert.ok(!/showToast/.test(bloco));
});

test('Ingrediente: autosave devolve SALVAR_INVALIDO sem nome e no anti-zeragem', () => {
  const src = ler('MateriaPrimaFormScreen.js');
  const i = src.indexOf('async function autoSaveImpl(');
  const corpo = src.slice(i, src.indexOf("setSaveStatus('saving');\n    let avisos", i));
  assert.match(corpo, /if \(!f\.nome\.trim\(\)\) return SALVAR_INVALIDO;/);
  assert.match(corpo, /if \(vp <= 0 \|\| pb <= 0\) \{[\s\S]*?return SALVAR_INVALIDO;\s*\}/);
});

test('Ingrediente: salvarEVoltar trata o inválido antes dos avisos e do pulso', () => {
  const src = ler('MateriaPrimaFormScreen.js');
  const i = src.indexOf('async function salvarEVoltar(');
  const corpo = src.slice(i, src.indexOf('await concluirSalvarEVoltar();', i));
  const j = corpo.indexOf("desfechoDoSalvar(resultado) === 'invalido'");
  assert.ok(j >= 0, 'sem tratamento do inválido');
  assert.ok(j < corpo.indexOf('avisos.length > 0'));
  const bloco = corpo.slice(j, corpo.indexOf('return;', j));
  assert.match(bloco, /setErrors\(validateForm\(formRef\.current\)\)/);
  assert.ok(!/showToast/.test(bloco));
});
