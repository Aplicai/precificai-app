/**
 * Testes — supabase/functions/ler-vendas/sanitizar.ts (rodada 6, H33):
 * planilha XLSX lida sem biblioteca, validação do arquivo, limpeza da resposta
 * da IA e a parte genérica igual à de ler-cardapio.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import * as v from '../supabase/functions/ler-vendas/sanitizar.ts';

// ---------- zip mínimo (stored ou deflate), só para montar o .xlsx do teste ----------
function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function zip(arquivos, { deflate = true } = {}) {
  const locais = []; const centrais = []; let offset = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const n = Buffer.from(nome);
    const raw = Buffer.from(conteudo);
    const dados = deflate ? deflateRawSync(raw) : raw;
    const crc = crc32(raw);
    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(deflate ? 8 : 0, 8);
    loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(dados.length, 18); loc.writeUInt32LE(raw.length, 22); loc.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(deflate ? 8 : 0, 10);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(dados.length, 20); cen.writeUInt32LE(raw.length, 24); cen.writeUInt16LE(n.length, 28);
    cen.writeUInt32LE(offset, 42);
    locais.push(loc, n, dados);
    centrais.push(cen, n);
    offset += 30 + n.length + dados.length;
  }
  const cd = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(Object.keys(arquivos).length, 8); fim.writeUInt16LE(Object.keys(arquivos).length, 10);
  fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(offset, 16);
  return Buffer.concat([...locais, cd, fim]);
}

const SST = '<?xml version="1.0"?><sst><si><t>Produto</t></si><si><t>Qtd</t></si><si><t>Brigadeiro 25 g</t></si>'
  + '<si><r><t>Bolo de pote </t></r><r><t xml:space="preserve">ninho</t></r></si><si><t>P&amp;D; "especial"</t></si></sst>';
const SHEET = '<worksheet><sheetData>'
  + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>'
  + '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>120</v></c></row>'
  + '<row r="3"><c r="A3" t="s"><v>3</v></c><c r="C3"><v>4.5</v></c></row>'
  + '<row r="4"><c r="A4" t="inlineStr"><is><t>Beijinho</t></is></c><c r="B4"><v>45</v></c></row>'
  + '<row r="5"><c r="A5" t="s"><v>4</v></c><c r="B5"><v>2</v></c></row>'
  + '<row r="6"></row>'
  + '</sheetData></worksheet>';

test('xlsxParaTexto: 1ª aba em CSV com ";" (textos compartilhados, inline, colunas vazias, aspas)', async () => {
  const b64 = zip({ 'xl/sharedStrings.xml': SST, 'xl/worksheets/sheet1.xml': SHEET, 'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row><c><v>9</v></c></row></sheetData></worksheet>' }).toString('base64');
  const texto = await v.xlsxParaTexto(b64);
  assert.equal(texto, [
    'Produto;Qtd',
    'Brigadeiro 25 g;120',
    'Bolo de pote ninho;;4.5',
    'Beijinho;45',
    '"P&D; ""especial""";2',
  ].join('\n'));
});

test('xlsxParaTexto: zip sem compressão também serve; arquivo que não é planilha dá null', async () => {
  const stored = zip({ 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row><c t="inlineStr"><is><t>Bolo</t></is></c><c><v>3</v></c></row></sheetData></worksheet>' }, { deflate: false });
  assert.equal(await v.xlsxParaTexto(stored.toString('base64')), 'Bolo;3');
  assert.equal(await v.xlsxParaTexto(zip({ 'word/document.xml': '<w/>' }).toString('base64')), null);
  assert.equal(await v.xlsxParaTexto(Buffer.from('não é zip').toString('base64')), null);
});

test('xlsxParaTexto: aba gigante (zip-bomba) é recusada', async () => {
  const linha = '<row><c t="inlineStr"><is><t>x</t></is></c></row>';
  const enorme = `<worksheet><sheetData>${linha.repeat(Math.ceil((v.MAX_XLSX_DESCOMPACTADO + 10) / linha.length))}</sheetData></worksheet>`;
  assert.equal(await v.xlsxParaTexto(zip({ 'xl/worksheets/sheet1.xml': enorme }).toString('base64')), null);
});

test('validarArquivoVendas: XLSX pela assinatura PK; imagem/PDF como no cardápio', () => {
  const MIMES = ['image/jpeg', 'application/pdf', v.MIME_XLSX];
  const xlsx = zip({ 'xl/worksheets/sheet1.xml': SHEET }).toString('base64');
  assert.deepEqual(v.validarArquivoVendas(xlsx, v.MIME_XLSX, MIMES), { base64: xlsx, mime: v.MIME_XLSX });
  const pdf = Buffer.from('%PDF-1.7\n1 0 obj').toString('base64');
  assert.equal(v.validarArquivoVendas(pdf, v.MIME_XLSX, MIMES), null); // PDF dizendo que é XLSX
  assert.deepEqual(v.validarArquivoVendas(pdf, 'application/pdf', MIMES), { base64: pdf, mime: 'application/pdf' });
  assert.equal(v.validarArquivoVendas(xlsx, v.MIME_XLSX, ['application/pdf']), null);
  assert.equal(v.validarArquivoVendas('###', v.MIME_XLSX, MIMES), null);
  assert.equal(v.validarArquivoVendas(xlsx, 'text/csv', MIMES), null);
});

test('posVendas: limpa nome, quantidade > 0, soma repetidos, tira dado pessoal', () => {
  const r = v.posVendas({ itens: [
    { nome: 'Brigadeiro 25 g', quantidade: 120 },
    { nome: 'brigadeiro 25 g', quantidade: '30' },
    { nome: 'Bolo (11) 98765-4321', quantidade: '4,5' },
    { nome: 'Beijinho', quantidade: 0 },
    { nome: 'Pão', quantidade: -3 },
    { nome: '12', quantidade: 5 },
    { nome: 'Coxinha', quantidade: 2_000_000 },
    'lixo', null,
  ] });
  assert.deepEqual(r, { itens: [{ nome: 'Brigadeiro 25 g', quantidade: 150 }, { nome: 'Bolo', quantidade: 4.5 }] });
  assert.deepEqual(v.posVendas(null), { itens: [] });
  const muitos = v.posVendas({ itens: Array.from({ length: 400 }, (_x, i) => ({ nome: `Produto ${i}`, quantidade: 1 })) });
  assert.equal(muitos.itens.length, v.MAX_ITENS_VENDAS);
});

test('a parte genérica é igual à de ler-cardapio', () => {
  const generico = (p) => {
    const s = readFileSync(new URL(p, import.meta.url), 'utf8');
    const ini = s.indexOf('// ---------------------------------------------------------------- genérico');
    const fim = s.indexOf('// ----------------------------------------------------------------', ini + 10);
    return s.slice(ini, fim).trim();
  };
  assert.equal(generico('../supabase/functions/ler-vendas/sanitizar.ts'), generico('../supabase/functions/ler-cardapio/sanitizar.ts'));
});

test('a migration acrescenta o tipo vendas nas duas funções da cota', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261218130000_ia_uso_vendas.sql', import.meta.url), 'utf8');
  assert.match(sql, /when 'vendas' then 10 /);
  assert.match(sql, /when 'vendas' then 300 /);
  assert.match(sql, /not in \('cardapio', 'nota', 'vendas'\)/);
  assert.match(sql, /TO service_role/);
  const idx = readFileSync(new URL('../supabase/functions/ler-vendas/index.ts', import.meta.url), 'utf8');
  assert.match(idx, /const TIPO = 'vendas';/);
  assert.match(idx, /const MAX_POR_CONTA = 10;/);
  assert.match(idx, /const MAX_PROJETO = 300;/);
});
