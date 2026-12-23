/**
 * Testes — comentários do Tour v5 na Entrada (23/12/2026): falas da Precí em
 * toda tela do 1º preço (#037/#041/#056) e a saída para a trilha (#102).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as F from '../src/data/preciFalas.js';
import { rotasAoSairDaEntrada } from '../src/screens/onboarding/entradaHelpers.js';

const entrada = Object.entries(F.FALAS).filter(([k]) => k.startsWith('entrada.'));

test('falas da Entrada: uma frase só, nada de duas frases curtas separadas por ponto (#056)', () => {
  assert.ok(entrada.length > 20);
  for (const [k, lista] of entrada) {
    for (const t of lista) {
      assert.ok(t.length <= F.MAX_BALAO, `${k}: ${t}`);
      assert.doesNotMatch(t.replace(/R\$ ?[\d.,]+/g, '').replace(/\d+[.,]\d+/g, ''), /[.!?]\s+\S/, `${k}: duas frases: ${t}`);
    }
  }
  assert.ok(!F.FALAS['entrada.receita.precos'].some((t) => /fica certinho/i.test(t)));
});

test('telas "como você vende", "o que vai nele" e "receita base" têm fala própria (#037)', () => {
  for (const p of ['comoVende', 'descrever', 'receitaBase']) assert.ok(F.FALAS[`entrada.receita.${p}`], p);
  assert.ok(F.FALAS['entrada.receita.receita'].some((t) => /rende/i.test(t)), 'dica de rendimento na receita');
});

test('saída da Entrada logo depois do 1º preço abre a trilha (#102)', () => {
  const [r] = rotasAoSairDaEntrada({ abrirTrilha: true });
  assert.equal(r.name, 'MainTabs');
  assert.equal(r.params.abrirTrilha, true);
  assert.equal(r.params.initialTab, 'Início');
  assert.deepEqual(r.state.routes[0].state.routes[0], { name: 'HomeMain', params: { abrirTrilha: true } });
});

test('saída sem 1º preço, para outra aba ou com tela por cima: igual a antes', () => {
  assert.deepEqual(rotasAoSairDaEntrada({}), [{ name: 'MainTabs', params: { initialTab: 'Início' } }]);
  assert.deepEqual(rotasAoSairDaEntrada({ aba: 'Produtos', abrirTrilha: true }), [{ name: 'MainTabs', params: { initialTab: 'Produtos' } }]);
  const extra = [{ name: 'TabelaPrecos', params: { pronta: true } }];
  assert.deepEqual(rotasAoSairDaEntrada({ extra, abrirTrilha: true }), [{ name: 'MainTabs', params: { initialTab: 'Início' } }, ...extra]);
});

test('a Entrada usa a saída da trilha e marca o 1º preço pronto', () => {
  const src = readFileSync(new URL('../src/screens/onboarding/EntradaScreen.js', import.meta.url), 'utf8');
  assert.match(src, /rotasAoSairDaEntrada\(\{ extra, aba, abrirTrilha: primeiroPrecoProntoRef\.current \}\)/);
  assert.match(src, /if \(modo === 'completo'\) \{\s*primeiroPrecoProntoRef\.current = true;/);
});
