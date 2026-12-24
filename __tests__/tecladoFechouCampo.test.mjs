import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aoFecharTecladoCampoNumero, aoTocarCampoNumero } from '../src/utils/cursorDoCampo.js';
import { avisoPrecoVisivel } from '../src/utils/precoFichaPlausivel.js';

// Android re-check v4 (11): o Qtd da ficha chamava blur() quando o teclado
// fechava e o Android mandava o foco para o próximo campo ("A receita rende").
// (13, 16): o aviso de preço fora do normal só aparecia ao sair do campo; o
// voltar fecha o teclado com o campo ainda focado.

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('teclado fechou com o Qtd focado: nunca blur; grava o digitado e esconde o cursor', () => {
  assert.deepEqual(aoFecharTecladoCampoNumero({ os: 'android', ativo: true, focado: true }),
    { blur: false, confirmar: true, esconderCursor: true, recolherSelecao: true });
});

test('teclado fechou sem foco, desligado ou no web: nada a fazer', () => {
  const nada = { blur: false, confirmar: false, esconderCursor: false, recolherSelecao: false };
  assert.deepEqual(aoFecharTecladoCampoNumero({ os: 'android', ativo: true, focado: false }), nada);
  assert.deepEqual(aoFecharTecladoCampoNumero({ os: 'android', ativo: false, focado: true }), nada);
  assert.deepEqual(aoFecharTecladoCampoNumero({ os: 'web', ativo: true, focado: true }), nada);
});

test('tocar de novo no Qtd que seguiu focado: mostra o cursor e seleciona tudo', () => {
  assert.deepEqual(aoTocarCampoNumero({ cursorEscondido: true, selecionarTudo: true }), { mostrarCursor: true, selecionarTudo: true });
  assert.deepEqual(aoTocarCampoNumero({ cursorEscondido: true, selecionarTudo: false }), { mostrarCursor: true, selecionarTudo: false });
  // toque normal (o onFocus já seleciona): não mexe
  assert.deepEqual(aoTocarCampoNumero({ cursorEscondido: false, selecionarTudo: true }), { mostrarCursor: false, selecionarTudo: false });
});

test('CampoNumero não chama blur() no keyboardDidHide; confirma sem sair do foco', () => {
  const c = src('src/components/CampoNumero.js');
  const ini = c.indexOf('function CampoNumero(');
  const corpo = c.slice(ini, c.indexOf('export const PROPS_ARRASTE_ROLA_PAGINA'));
  assert.doesNotMatch(corpo, /\.blur\(\)/);
  assert.match(corpo, /aoFecharTecladoCampoNumero\(/);
  assert.match(corpo, /campoRef\.current\.confirmarAgora\(\)/);
  assert.match(corpo, /caretHidden=\{cursorEscondido\}/);
  assert.match(c, /confirmarAgora: confirmar/);
});

test('aviso de preço: aparece fora do foco ou com o teclado fechado; some editando', () => {
  assert.equal(avisoPrecoVisivel({ pendente: true, foco: false, tecladoFechou: false }), true);
  assert.equal(avisoPrecoVisivel({ pendente: true, foco: true, tecladoFechou: false }), false);
  assert.equal(avisoPrecoVisivel({ pendente: true, foco: true, tecladoFechou: true }), true);
  assert.equal(avisoPrecoVisivel({ pendente: false, foco: false, tecladoFechou: true }), false);
});

test('ficha do produto: aviso usa avisoPrecoVisivel com o teclado fechado', () => {
  const p = src('src/screens/ProdutoFormScreen.js');
  assert.match(p, /avisoPrecoVisivel\(\{ pendente: precoPendente, foco: focoPreco, tecladoFechou: tecladoFechouPreco \}\) && \(/);
  assert.match(p, /Keyboard\.addListener\('keyboardDidHide', \(\) => setTecladoFechouPreco\(true\)\)/);
  assert.match(p, /Keyboard\.addListener\('keyboardDidShow', \(\) => setTecladoFechouPreco\(false\)\)/);
});

test('modal rápido: aviso não depende do foco (já aparece com o teclado fechado)', () => {
  const m = src('src/components/EntityCreateModal.js');
  assert.match(m, /\{precoModalPendente && \(\n\s+<View style=\{styles\.precoConferir\}/);
});
