// Tour v6 conf-desktop (021): faixa "Seu preço vai se montar aqui" na largura do conteúdo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recuoDaFaixaDoTopo } from '../src/screens/onboarding/entradaHelpers.js';

const larguraFaixa = (area, max) => Math.min(area, max) - 2 * recuoDaFaixaDoTopo(area, max);
const larguraConteudo = (area, max) => Math.min(area - 48, max);

test('celular (área menor que a coluna): recuo de 24 dos dois lados', () => {
  assert.equal(recuoDaFaixaDoTopo(390, 712), 24);
});

test('computador (área bem maior que a coluna): sem recuo, mesma largura do conteúdo', () => {
  assert.equal(recuoDaFaixaDoTopo(1036, 712), 0);
  assert.equal(larguraFaixa(1036, 712), larguraConteudo(1036, 712));
});

test('faixa intermediária: sempre a mesma largura do conteúdo', () => {
  for (const area of [600, 712, 720, 740, 760, 800]) {
    assert.equal(larguraFaixa(area, 712), larguraConteudo(area, 712), `área ${area}`);
  }
});

test('sem medida ainda: recuo padrão', () => {
  assert.equal(recuoDaFaixaDoTopo(0, 712), 24);
});
