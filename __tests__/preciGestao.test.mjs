/**
 * Tour v5 (23/12/2026): falas da Precí em Atualizar preços, Tabela de preços e
 * Fichas técnicas (src/utils/preciGestao.js) e o aviso de validação do preço.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { falaAtualizarPrecos, falaTabelaPrecos, falaFichas, ROTULO_VARIACAO, AVISO_VARIACAO_GRANDE } from '../src/utils/preciGestao.js';
import { erroDoNovoPreco } from '../src/utils/rotuloPrecoCompra.js';
import { reacaoDe, REACAO_DO_MOMENTO } from '../src/components/preci/reacoes.js';
import { REACOES } from '../src/components/preci/reacoesSvg.js';

function confereVoz(texto) {
  assert.equal(typeof texto, 'string');
  assert.ok(texto.length <= 96, `longa: ${texto}`);
  assert.doesNotMatch(texto, /—|–|\bCMV\b|markup|margem/i, texto);
  assert.doesNotMatch(texto.replace(/R\$ ?[\d.,]+/g, '').replace(/\d+[.,]\d+/g, ''), /[.!?]\s+\S/, `duas frases: ${texto}`);
}
function confereReacao(r) {
  assert.ok(REACOES.includes(r) || REACAO_DO_MOMENTO[r], `reação ${r}`);
  assert.ok(REACOES.includes(reacaoDe(r)));
}

test('Atualizar preços: fala por aba e nota fiscal só nas abas de compra', () => {
  for (const aba of ['insumos', 'embalagens', 'produtos', 'combos']) {
    const f = falaAtualizarPrecos(aba);
    confereVoz(f.texto);
    confereReacao(f.reacao);
    assert.equal(f.nota, aba === 'insumos' || aba === 'embalagens', aba);
  }
  assert.match(ROTULO_VARIACAO, /preço cadastrado/);
  confereVoz(AVISO_VARIACAO_GRANDE);
});

test('Tabela de preços e Fichas técnicas: voz da Precí em cada estado', () => {
  for (const est of [{}, { vazia: true }, { pronta: true }]) {
    const f = falaTabelaPrecos(est);
    confereVoz(f.texto);
    confereReacao(f.reacao);
  }
  for (const aba of ['produtos', 'preparos']) {
    for (const vazio of [false, true]) {
      const f = falaFichas({ aba, vazio });
      confereVoz(f.texto);
      confereReacao(f.reacao);
    }
  }
});

test('validação do novo preço fala numa frase só', () => {
  for (const e of [erroDoNovoPreco(0, 'insumos'), erroDoNovoPreco(NaN, 'produtos')]) confereVoz(e);
});

test('telas usam a Precí no lugar do texto cinza', () => {
  const ap = fs.readFileSync(new URL('../src/screens/AtualizarPrecosScreen.js', import.meta.url), 'utf8');
  assert.match(ap, /falaAtualizarPrecos/);
  assert.match(ap, /navigate\('ImportarNota'\)/);
  assert.doesNotMatch(ap, /Variação:/);
  const tp = fs.readFileSync(new URL('../src/screens/TabelaPrecosScreen.js', import.meta.url), 'utf8');
  assert.match(tp, /falaTabelaPrecos/);
  assert.doesNotMatch(tp, /Custos e lucro não aparecem/);
  const ft = fs.readFileSync(new URL('../src/screens/ExportPDFScreen.js', import.meta.url), 'utf8');
  assert.match(ft, /falaFichas/);
});
