/**
 * Testes — "Escolher arquivo (PDF ou XML)" da nota fiscal no celular (F05/F06,
 * rodada 4). O XML sintético (__tests__/fixtures/nfe-confeitaria.xml) passa
 * pelo seletor de documentos (dublê), vira base64 igual ao da web e é lido pelo
 * mesmo caminho da função ler-nota (base64ParaTexto → lerXmlNfe → posNota).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  escolherDocumentoNoCelular, prepararDocumentoNativo, pareceXmlBase64, tiposDocumentoNativo, LIMITE_BASE64,
} from '../src/services/arquivoIA.js';
import { base64ParaTexto, validarArquivo } from '../supabase/functions/ler-nota/sanitizar.ts';
import { lerXmlNfe } from '../supabase/functions/ler-nota/xmlNfe.ts';
import { posNota } from '../supabase/functions/ler-nota/sanitizar.ts';

const XML_BYTES = readFileSync(new URL('./fixtures/nfe-confeitaria.xml', import.meta.url));
const XML_B64 = XML_BYTES.toString('base64');
const PDF_B64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n').toString('base64');

function seletorFalso(asset, conteudoB64) {
  const pedidos = [];
  return {
    pedidos,
    DocumentPicker: {
      async getDocumentAsync(op) { pedidos.push(op); return asset ? { canceled: false, assets: [asset] } : { canceled: true, assets: null }; },
    },
    File: class { constructor(uri) { this.uri = uri; } async base64() { return conteudoB64; } },
  };
}

test('tipos do seletor: PDF e XML (com os mimes que o Android usa para .xml)', () => {
  assert.deepEqual(tiposDocumentoNativo(['pdf']), ['application/pdf']);
  const t = tiposDocumentoNativo(['pdf', 'xml', 'imagem']);
  assert.ok(t.includes('application/pdf') && t.includes('text/xml') && t.includes('application/xml'));
  assert.deepEqual(tiposDocumentoNativo(['imagem']), []);
});

test('pareceXmlBase64: XML (com BOM e espaços) sim; PDF e JPEG não', () => {
  assert.equal(pareceXmlBase64(XML_B64), true);
  assert.equal(pareceXmlBase64(Buffer.from('﻿  \n<nfeProc/>').toString('base64')), true);
  assert.equal(pareceXmlBase64(PDF_B64), false);
  assert.equal(pareceXmlBase64('/9j/4AAQSkZJRgABAQ'), false);
});

test('XML da nota no celular: mesmo base64 da web, lido pela ler-nota com 4 itens', async () => {
  const f = seletorFalso({ uri: 'file:///cache/nfe.xml', name: 'nfe-confeitaria.xml', size: XML_BYTES.length, mimeType: 'text/xml' }, XML_B64);
  const arq = await escolherDocumentoNoCelular(['pdf', 'xml', 'imagem'], f);
  assert.equal(f.pedidos.length, 1);
  assert.equal(f.pedidos[0].copyToCacheDirectory, true);
  assert.equal(arq.mime, 'application/xml');
  assert.equal(arq.nome, 'nfe-confeitaria.xml');
  assert.equal(arq.base64, XML_B64);
  // Servidor: valida e lê como na web.
  const ok = validarArquivo(arq.base64, arq.mime, ['application/pdf', 'application/xml', 'text/xml']);
  assert.ok(ok, 'servidor aceita o arquivo');
  const nota = posNota(lerXmlNfe(base64ParaTexto(ok.base64)));
  assert.equal(nota.itens.length, 4);
  assert.equal(nota.fornecedor, 'Doce Exemplo Atacado');
});

test('XML que o Android manda como octet-stream: vale o conteúdo', () => {
  const arq = prepararDocumentoNativo({ base64: XML_B64, nome: 'download', aceitar: ['pdf', 'xml'] });
  assert.equal(arq.mime, 'application/xml');
});

test('PDF no celular vai como application/pdf', async () => {
  const f = seletorFalso({ uri: 'file:///cache/n.pdf', name: 'nota.pdf', size: 40 }, PDF_B64);
  const arq = await escolherDocumentoNoCelular(['pdf', 'xml'], f);
  assert.equal(arq.mime, 'application/pdf');
});

test('cancelou: null; arquivo que não é PDF nem XML ou grande demais: erro "arquivo"', async () => {
  assert.equal(await escolherDocumentoNoCelular(['pdf', 'xml'], seletorFalso(null, '')), null);
  assert.throws(() => prepararDocumentoNativo({ base64: Buffer.from('oi, tudo bem').toString('base64'), aceitar: ['pdf', 'xml'] }), (e) => e.codigo === 'arquivo');
  assert.throws(() => prepararDocumentoNativo({ base64: XML_B64, aceitar: ['pdf'] }), (e) => e.codigo === 'arquivo');
  await assert.rejects(
    escolherDocumentoNoCelular(['xml'], seletorFalso({ uri: 'x', name: 'g.xml', size: LIMITE_BASE64 }, XML_B64)),
    (e) => e.codigo === 'arquivo',
  );
});
