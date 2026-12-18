/**
 * Testes — limpeza das respostas da IA das funções ler-cardapio e ler-nota
 * (supabase/functions/ler-cardapio e ler-nota, sanitizar.ts): dados pessoais, números PT-BR,
 * validação do arquivo, cortes e linhas vazias. A parte genérica é duplicada
 * nas duas pastas (deploy isolado): os testes rodam nas duas.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import * as card from '../supabase/functions/ler-cardapio/sanitizar.ts';
import * as nota from '../supabase/functions/ler-nota/sanitizar.ts';

const MODULOS = [['ler-cardapio', card], ['ler-nota', nota]];

for (const [nome, m] of MODULOS) {
  test(`${nome}: limparPII tira CPF, CNPJ, telefone, e-mail, CEP, site e @perfil`, () => {
    const casos = [
      ['Brigadeiro CPF: 123.456.789-09', 'Brigadeiro'],
      ['Bolo 12345678909', 'Bolo'],
      ['Doce Bom LTDA CNPJ 12.345.678/0001-95', 'Doce Bom LTDA'],
      ['Doce Bom 12345678000195', 'Doce Bom'],
      ['Pedidos (11) 98765-4321', 'Pedidos'],
      ['Whats 11 98765-4321 ou 3333-4444', 'ou'],
      ['+55 11 987654321', ''],
      ['contato@docebom.com.br', ''],
      ['Rua X, 10 CEP 01310-100', 'Rua X, 10'],
      ['siga @doce.bom no insta', 'siga no'],
      ['Veja www.docebom.com.br e https://x.y/z', 'Veja e'],
    ];
    for (const [entrada, esperado] of casos) assert.equal(m.limparPII(entrada), esperado, entrada);
  });

  test(`${nome}: limparPII não estraga nome, tamanho e preço`, () => {
    for (const t of ['LEITE COND MOCA 395G', 'Pizza Grande 8 fatias', 'Pote 500 ml', 'R$ 1.234,56', 'Cento 100 un', 'Coca 2L', 'Bolo 1,5 kg', 'CX 12 UN']) {
      assert.equal(m.limparPII(t), t);
    }
  });

  test(`${nome}: limparTexto corta, tira controle e aceita só texto/número`, () => {
    assert.equal(m.limparTexto('  Bolo\n\tde  pote  ', 80), 'Bolo de pote');
    assert.equal(m.limparTexto('x'.repeat(100), 10), 'x'.repeat(10));
    assert.equal(m.limparTexto(null, 10), '');
    assert.equal(m.limparTexto({ a: 1 }, 10), '');
    assert.equal(m.limparTexto(12, 10), '12');
  });

  test(`${nome}: numeroBR entende PT-BR`, () => {
    const casos = [
      ['1.234,56', 1234.56], ['R$ 12,90', 12.9], ['0,5', 0.5], ['12.5', 12.5], ['1.234', 1234],
      ['1,234.56', 1234.56], ['R$1.000.000,00', 1000000], ['3 un', 3], ['-2,5', -2.5], ['12,', 12],
      [7.49, 7.49], ['abc', null], ['', null], [null, null], [NaN, null], [Infinity, null], [{}, null],
    ];
    for (const [v, esperado] of casos) assert.equal(m.numeroBR(v), esperado, String(v));
  });

  test(`${nome}: validarArquivo confere mime, base64, tamanho e assinatura`, () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]).toString('base64');
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');
    const webp = Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'latin1').toString('base64');
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj').toString('base64');
    const imgs = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    assert.deepEqual(m.validarArquivo(jpg, 'image/jpeg', imgs), { base64: jpg, mime: 'image/jpeg' });
    assert.deepEqual(m.validarArquivo(jpg, 'IMAGE/JPG', imgs), { base64: jpg, mime: 'image/jpeg' });
    assert.ok(m.validarArquivo(`data:image/png;base64,${png}`, 'image/png', imgs));
    assert.ok(m.validarArquivo(webp, 'image/webp', imgs));
    assert.ok(m.validarArquivo(pdf, 'application/pdf', imgs));
    assert.equal(m.validarArquivo(png, 'image/jpeg', imgs), null); // assinatura não bate
    assert.equal(m.validarArquivo(pdf, 'image/gif', imgs), null); // mime fora da lista
    assert.equal(m.validarArquivo('não é base64!!', 'image/jpeg', imgs), null);
    assert.equal(m.validarArquivo(123, 'image/jpeg', imgs), null);
    assert.equal(m.validarArquivo(jpg, undefined, imgs), null);
    const grande = jpg.slice(0, 4) + 'A'.repeat(m.MAX_BASE64);
    assert.equal(m.validarArquivo(grande, 'image/jpeg', imgs), null); // > 5,5 MB
    const xml = Buffer.from('﻿<?xml version="1.0"?><NFe/>').toString('base64');
    assert.ok(m.validarArquivo(xml, 'text/xml', ['text/xml']));
    assert.equal(m.validarArquivo(pdf, 'text/xml', ['text/xml']), null);
  });

  test(`${nome}: lerCorpoLimitado lê o stream com teto, sem depender do Content-Length`, async () => {
    const req = (body, headers = {}) => new Request('http://x/', { method: 'POST', body, headers });
    assert.deepEqual(await m.lerCorpoLimitado(req('{"arquivo":"abc","mime":"image/png"}'), 1000), { arquivo: 'abc', mime: 'image/png' });
    assert.equal(await m.lerCorpoLimitado(req(JSON.stringify({ arquivo: 'A'.repeat(5000) })), 1000), null); // sem Content-Length
    assert.equal(await m.lerCorpoLimitado(req('{}', { 'Content-Length': '999999' }), 1000), null);
    const stream = new ReadableStream({ start(c) { for (let i = 0; i < 10; i++) c.enqueue(new Uint8Array(300).fill(65)); c.close(); } });
    assert.equal(await m.lerCorpoLimitado(new Request('http://x/', { method: 'POST', body: stream, duplex: 'half' }), 1000), null);
    assert.equal(await m.lerCorpoLimitado(req('não é json'), 1000), null);
    assert.equal(await m.lerCorpoLimitado(req('[1,2]'), 1000), null);
    assert.equal(await m.lerCorpoLimitado(req('null'), 1000), null);
    assert.equal(await m.lerCorpoLimitado(new Request('http://x/', { method: 'POST' }), 1000), null);
  });
}

test('posCardapio: limpa, converte preço, descarta vazio, dedup e nicho da lista', () => {
  const r = card.posCardapio({
    itens: [
      { nome: 'Brigadeiro', tamanho: '25 g', preco: '1,20', categoria: 'Doces' },
      { nome: 'Brigadeiro', tamanho: '25 g', preco: 1.2, categoria: 'Doces' }, // repetido
      { nome: 'Bolo de pote', tamanho: null, preco: null, categoria: null },
      { nome: 'Encomendas (11) 98765-4321', tamanho: '', preco: 0, categoria: '@docebom' },
      { nome: '  ', preco: 10 },
      { nome: '123', preco: 10 },
      null, 'lixo',
      { nome: 'Torta', preco: -5 },
      { nome: 'Kit festa', preco: '1.234,50' },
    ],
    nicho: 'confeitaria',
  });
  const extra = { descricao: null, tipo: 'produto', duvida: null };
  assert.deepEqual(r.itens, [
    { nome: 'Brigadeiro', tamanho: '25 g', preco: 1.2, categoria: 'Doces', ...extra },
    { nome: 'Bolo de pote', tamanho: null, preco: null, categoria: null, ...extra },
    { nome: 'Encomendas', tamanho: null, preco: null, categoria: null, ...extra },
    { nome: 'Torta', tamanho: null, preco: null, categoria: null, ...extra },
    { nome: 'Kit festa', tamanho: null, preco: 1234.5, categoria: null, ...extra },
  ]);
  assert.equal(r.nicho, 'confeitaria');
  assert.equal(card.posCardapio({ itens: [], nicho: 'farmacia' }).nicho, null);
  assert.deepEqual(card.posCardapio(null), { itens: [], nicho: null });
  assert.deepEqual(card.posCardapio({ itens: 'x' }), { itens: [], nicho: null });
});

test('posCardapio: tipo (produto/base/ingrediente), descrição e pergunta de dúvida', () => {
  const r = card.posCardapio({
    itens: [
      { nome: 'Tchó Tchó', preco: 89.9, descricao: 'Tábua com picanha, linguiça e mandioca', tipo: 'produto' },
      { nome: 'Pão australiano', tipo: 'base', duvida: 'Você faz o pão ou compra pronto?' },
      { nome: 'Queijo prato', tipo: 'ingrediente', duvida: 'ok' }, // pergunta sem "?" não vale
      { nome: 'Molho da casa', tipo: 'outro' }, // tipo desconhecido vira produto
    ],
  });
  assert.deepEqual(r.itens.map((i) => [i.nome, i.tipo, i.duvida]), [
    ['Tchó Tchó', 'produto', null],
    ['Pão australiano', 'base', 'Você faz o pão ou compra pronto?'],
    ['Queijo prato', 'ingrediente', null],
    ['Molho da casa', 'produto', null],
  ]);
  assert.equal(r.itens[0].descricao, 'Tábua com picanha, linguiça e mandioca');
});

test('posCardapio: no máximo 80 itens', () => {
  const itens = Array.from({ length: 120 }, (_, i) => ({ nome: `Item ${i}`, preco: i + 1 }));
  assert.equal(card.posCardapio({ itens }).itens.length, 80);
});

test('posNota: limpa, completa valores, descarta vazio e normaliza data', () => {
  const r = nota.posNota({
    itens: [
      { descricao: 'LEITE COND MOCA 395G', quantidade: '12', unidade: 'un', valor_total: '89,88', valor_unitario: '7,49' },
      { descricao: 'ACUCAR REF UNIAO 1KG 7891000100103', quantidade: null, unidade: '', valor_total: 23.95, valor_unitario: 4.79 },
      { descricao: 'OLEO SOJA 900ML', quantidade: 3, unidade: 'UN', valor_total: null, valor_unitario: 6.99 },
      { descricao: 'EMB PET 250ML C/50', quantidade: 2, unidade: 'PCT', valor_total: 30, valor_unitario: null },
      { descricao: 'SEM VALOR', quantidade: 1, unidade: 'UN', valor_total: 0, valor_unitario: null },
      { descricao: '', quantidade: 1, valor_total: 5, valor_unitario: 5 },
      { descricao: 'CPF 123.456.789-09', quantidade: 1, valor_total: 5, valor_unitario: 5 },
      null,
    ],
    fornecedor: 'Mercado Bom Preço CNPJ 12.345.678/0001-95 Tel (11) 3333-4444',
    data: '09/12/2026',
  });
  assert.deepEqual(r.itens, [
    { descricao: 'LEITE COND MOCA 395G', quantidade: 12, unidade: 'UN', valor_total: 89.88, valor_unitario: 7.49 },
    { descricao: 'ACUCAR REF UNIAO 1KG', quantidade: 5, unidade: 'UN', valor_total: 23.95, valor_unitario: 4.79 },
    { descricao: 'OLEO SOJA 900ML', quantidade: 3, unidade: 'UN', valor_total: 20.97, valor_unitario: 6.99 },
    { descricao: 'EMB PET 250ML C/50', quantidade: 2, unidade: 'PCT', valor_total: 30, valor_unitario: 15 },
  ]);
  assert.equal(r.fornecedor, 'Mercado Bom Preço');
  assert.equal(r.data, '2026-12-09');
  assert.ok(!JSON.stringify(r).match(/123\.456|12\.345\.678|3333/));
});

test('posNota: fornecedor vazio/numérico vira null; limite de 150', () => {
  assert.equal(nota.posNota({ itens: [], fornecedor: '12.345.678/0001-95' }).fornecedor, null);
  assert.equal(nota.posNota({ itens: [], fornecedor: null }).fornecedor, null);
  const itens = Array.from({ length: 200 }, (_, i) => ({ descricao: `ITEM ${i}`, quantidade: 1, unidade: 'UN', valor_total: 1, valor_unitario: 1 }));
  assert.equal(nota.posNota({ itens }).itens.length, 150);
  assert.deepEqual(nota.posNota(undefined), { itens: [], fornecedor: null, data: null });
});

test('normalizarData', () => {
  assert.equal(nota.normalizarData('2026-12-09T10:31:00-03:00'), '2026-12-09');
  assert.equal(nota.normalizarData('09/12/26'), '2026-12-09');
  assert.equal(nota.normalizarData('31/02/2026'), null);
  assert.equal(nota.normalizarData('1999-01-01'), null);
  assert.equal(nota.normalizarData('ontem'), null);
  assert.equal(nota.normalizarData(null), null);
});

test('a parte genérica é igual nas duas pastas', async () => {
  const { readFileSync } = await import('node:fs');
  const generico = (p) => {
    const s = readFileSync(new URL(p, import.meta.url), 'utf8');
    const ini = s.indexOf('// ---------------------------------------------------------------- genérico');
    const fim = s.indexOf('// ----------------------------------------------------------------', ini + 10);
    return s.slice(ini, fim).trim();
  };
  assert.equal(generico('../supabase/functions/ler-cardapio/sanitizar.ts'), generico('../supabase/functions/ler-nota/sanitizar.ts').replace(/\n\/\*\* Base64 → texto[\s\S]*$/, '').trim());
});
