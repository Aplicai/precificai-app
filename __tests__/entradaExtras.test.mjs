import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exemplosDoSegmento, EXEMPLOS_GERAIS, SEGMENTOS, perdaNoMes, linkWhatsAppDoPreco } from '../src/utils/entradaExtras.js';

test('exemplosDoSegmento: cada segmento tem os seus; sem escolha, os gerais', () => {
  assert.deepEqual(exemplosDoSegmento(null), EXEMPLOS_GERAIS);
  assert.deepEqual(exemplosDoSegmento('xyz'), EXEMPLOS_GERAIS);
  for (const s of SEGMENTOS) {
    assert.ok(exemplosDoSegmento(s.chave).length >= 3, s.chave);
    // Exemplo com tamanho (ajuda a IA a entender a porção) ou nome claro.
    for (const e of exemplosDoSegmento(s.chave)) assert.ok(e.length >= 6, e);
  }
  assert.ok(exemplosDoSegmento('salgados').includes('Coxinha de 50 g'));
});

test('perdaNoMes: diferença × vendas, centavos certos', () => {
  assert.equal(perdaNoMes(0.29, 100), 29);
  assert.equal(perdaNoMes(1.333, 3), 4);
  assert.equal(perdaNoMes(0.1, 300), 30);
  assert.equal(perdaNoMes(0, 100), null);
  assert.equal(perdaNoMes(-1, 100), null);
  assert.equal(perdaNoMes(1, 0), null);
  assert.equal(perdaNoMes('x', 100), null);
});

test('linkWhatsAppDoPreco: texto codificado; vazio → null', () => {
  assert.equal(linkWhatsAppDoPreco('Brigadeiro de 25 g', 'R$ 2,50'), 'https://wa.me/?text=Brigadeiro%20de%2025%20g%3A%20R%24%202%2C50');
  assert.equal(linkWhatsAppDoPreco('', 'R$ 2,50'), null);
  assert.equal(linkWhatsAppDoPreco('Bolo', ''), null);
});
