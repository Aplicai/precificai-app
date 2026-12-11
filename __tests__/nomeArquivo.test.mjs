/**
 * Testes — src/utils/nomeArquivo.js (nome do PDF/CSV compartilhado no app).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { nomeArquivoSeguro } from '../src/utils/nomeArquivo.js';

test('tira acentos e caracteres proibidos e põe a extensão', () => {
  assert.equal(nomeArquivoSeguro('Ficha técnica: Bolo/Pote', 'pdf'), 'Ficha-tecnica-Bolo-Pote.pdf');
  assert.equal(nomeArquivoSeguro('lista-de-compras', 'pdf'), 'lista-de-compras.pdf');
  assert.equal(nomeArquivoSeguro('precificai-completo-2026-12-11', '.csv'), 'precificai-completo-2026-12-11.csv');
});

test('não duplica a extensão e nunca fica vazio', () => {
  assert.equal(nomeArquivoSeguro('relatorio.PDF', 'pdf'), 'relatorio.pdf');
  assert.equal(nomeArquivoSeguro('', 'pdf'), 'documento.pdf');
  assert.equal(nomeArquivoSeguro('???', 'csv'), 'documento.csv');
});

test('limita o tamanho', () => {
  assert.ok(nomeArquivoSeguro('a'.repeat(300), 'pdf').length <= 84);
});
