import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exemplosDoSegmento, EXEMPLOS_GERAIS, SEGMENTOS, perdaNoMes, linkWhatsAppDoPreco, mensagemWhatsAppDoPreco } from '../src/utils/entradaExtras.js';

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
  assert.equal(linkWhatsAppDoPreco('Brigadeiro de 25 g', 'R$ 2,50'), `https://wa.me/?text=${encodeURIComponent('Olá! Brigadeiro de 25 g por R$ 2,50 cada unidade. Para encomendar, é só me chamar aqui.')}`);
  // Tour 7 (A59): mensagem natural, com o nome do negócio quando houver.
  assert.equal(mensagemWhatsAppDoPreco('Brigadeiro 25 g', 'R$ 3,27', { negocio: 'Doces da Ana' }), 'Olá! Brigadeiro 25 g por R$ 3,27 cada unidade. Encomendas com Doces da Ana, é só me chamar aqui.');
  assert.equal(mensagemWhatsAppDoPreco('Bolo', 'R$ 12,00', { porcao: 'fatia' }), 'Olá! Bolo por R$ 12,00 cada fatia. Para encomendar, é só me chamar aqui.');
  assert.equal(linkWhatsAppDoPreco('', 'R$ 2,50'), null);
  assert.equal(linkWhatsAppDoPreco('Bolo', ''), null);
});

// Rodada 5 (B02): exemplos do próximo produto pelo ramo, sem repetir o já feito.
test('segmentoPeloNicho e exemplosSemRepetir', async () => {
  const X = await import('../src/utils/entradaExtras.js');
  assert.equal(X.segmentoPeloNicho('confeitaria'), 'doces');
  assert.equal(X.segmentoPeloNicho('hamburgueria'), 'lanches');
  assert.equal(X.segmentoPeloNicho('xyz'), null);
  assert.deepEqual(X.exemplosSemRepetir('doces', ['Brigadeiro 25 g']), ['Beijinho de 20 g', 'Bombom de morango', 'Trufa de 30 g']);
  assert.deepEqual(X.exemplosSemRepetir('doces', []), X.exemplosDoSegmento('doces'));
  const todos = X.exemplosDoSegmento('doces');
  assert.deepEqual(X.exemplosSemRepetir('doces', ['brigadeiro', 'beijinho', 'bombom', 'trufa']), todos, 'nada sobrando: lista toda');
});
