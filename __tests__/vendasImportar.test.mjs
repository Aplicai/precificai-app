/**
 * Testes — src/utils/vendasImportar.js (Ranking: importar vendas do mês por
 * planilha CSV, foto ou PDF; rodada 6, H33) e src/utils/combosCusto.js
 * (combos no Ranking e nos Relatórios; H16/H17).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  lerCsvVendas, detectarSeparador, dividirLinhaCsv, quantidadeBR, linhasDaIA,
  sugerirItemVenda, casarVendas, quantidadesParaPreencher, contarPreenchimentos, tipoArquivoVendas,
} from '../src/utils/vendasImportar.js';
import { custosDosCombos, combosComoLinhasRelatorio } from '../src/utils/combosCusto.js';

const ITENS = [
  { chave: 1, nome: 'Brigadeiro 25 g' },
  { chave: 2, nome: 'Beijinho 20 g' },
  { chave: 3, nome: 'Bolo de pote de chocolate' },
  { chave: 4, nome: 'Bolo de pote de ninho' },
  { chave: 5, nome: 'Brigadeiro 50 g' },
  { chave: -7, nome: 'Caixinha doce (Combo)', isCombo: true },
];

test('quantidadeBR: inteiros, decimais PT-BR, milhar, unidade e lixo', () => {
  const casos = [
    ['12', 12], ['12,5', 12.5], ['1.234', 1234], ['1.234,5', 1234.5], ['3 un', 3], ['3un', 3],
    ['0', 0], [7, 7], ['-2', null], ['abc', null], ['', null], [null, null], ['R$ 10', null], ['12x', 12],
  ];
  for (const [v, esperado] of casos) assert.equal(quantidadeBR(v), esperado, String(v));
});

test('separador e aspas do CSV', () => {
  assert.equal(detectarSeparador('Produto;Qtd\nBrigadeiro;10'), ';');
  assert.equal(detectarSeparador('Produto,Qtd\nBrigadeiro,10'), ',');
  assert.equal(detectarSeparador('Produto\tQtd\nBrigadeiro\t10'), '\t');
  assert.deepEqual(dividirLinhaCsv('"Bolo, pote";"12";"Diz ""oi"""', ';'), ['Bolo, pote', '12', 'Diz "oi"']);
  assert.deepEqual(dividirLinhaCsv('"Bolo, pote",12', ','), ['Bolo, pote', '12']);
});

test('CSV com cabeçalho (Excel BR com ;, BOM, acentos, colunas extras, total)', () => {
  const csv = '﻿Código;Descrição;Qtde;Valor total\n001;Brigadeiro 25g;120;R$ 360,00\n002;Beijinho;45;R$ 135,00\n;Total;165;R$ 495,00\n';
  const r = lerCsvVendas(csv);
  assert.equal(r.erro, null);
  assert.deepEqual(r.linhas, [{ nome: 'Brigadeiro 25g', quantidade: 120 }, { nome: 'Beijinho', quantidade: 45 }]);
});

test('CSV por venda: soma as linhas do mesmo produto', () => {
  const csv = 'data,produto,quantidade\n01/11,Brigadeiro,2\n02/11,brigadeiro,3\n02/11,Beijinho,1\n';
  assert.deepEqual(lerCsvVendas(csv).linhas, [{ nome: 'Brigadeiro', quantidade: 5 }, { nome: 'Beijinho', quantidade: 1 }]);
});

test('CSV sem cabeçalho: acha a coluna de nome e a de número', () => {
  const r = lerCsvVendas('Brigadeiro;30\nBeijinho;12\nBolo de pote de ninho;4\n');
  assert.equal(r.erro, null);
  assert.equal(r.linhas.length, 3);
  assert.deepEqual(r.linhas[2], { nome: 'Bolo de pote de ninho', quantidade: 4 });
});

test('CSV vazio ou sem número dá erro claro', () => {
  assert.equal(lerCsvVendas('').erro, 'vazio');
  assert.equal(lerCsvVendas('\n\n').erro, 'vazio');
  assert.equal(lerCsvVendas('Brigadeiro;muito\nBeijinho;pouco').erro, 'colunas');
});

test('resposta da IA: limpa, ignora zero/negativo/sem nome e soma repetidos', () => {
  const linhas = linhasDaIA({ itens: [
    { nome: 'Brigadeiro', quantidade: 10 }, { nome: 'brigadeiro', quantidade: '5' },
    { nome: 'X', quantidade: 3 }, { nome: 'Beijinho', quantidade: 0 }, { nome: 'Bolo', quantidade: -1 },
    null, { nome: 'Pão de mel', quantidade: '2,5' },
  ] });
  assert.deepEqual(linhas, [{ nome: 'Brigadeiro', quantidade: 15 }, { nome: 'Pão de mel', quantidade: 2.5 }]);
  assert.deepEqual(linhasDaIA(null), []);
});

test('correspondência: tamanho certo, sabor certo, combo pelo nome', () => {
  assert.equal(sugerirItemVenda('Brigadeiro 25g', ITENS).alvo.chave, 1);
  assert.equal(sugerirItemVenda('BRIGADEIRO 50 G', ITENS).alvo.chave, 5);
  assert.equal(sugerirItemVenda('beijinho', ITENS).alvo.chave, 2);
  assert.equal(sugerirItemVenda('Bolo pote ninho', ITENS).alvo.chave, 4);
  assert.equal(sugerirItemVenda('Bolo de pote chocolate', ITENS).alvo.chave, 3);
  const combo = sugerirItemVenda('Caixinha doce', ITENS);
  assert.deepEqual(combo.alvo, { chave: -7, nome: 'Caixinha doce' });
  assert.equal(combo.confianca, 1);
  assert.equal(sugerirItemVenda('Coxinha de frango', ITENS).alvo, null);
  assert.equal(sugerirItemVenda('', ITENS).alvo, null);
});

test('revisão: liga só o que casou; soma o que vai para o mesmo produto', () => {
  const rev = casarVendas([
    { nome: 'Brigadeiro 25g', quantidade: 10 },
    { nome: 'Brigadeiro 25 g (delivery)', quantidade: 4 },
    { nome: 'Coxinha', quantidade: 9 },
  ], ITENS);
  assert.equal(rev[0].usar, true);
  assert.equal(rev[2].usar, false);
  assert.equal(rev[2].alvo, null);
  assert.deepEqual(quantidadesParaPreencher(rev), { 1: 14 });
  // A pessoa desliga uma linha e escolhe destino para outra.
  rev[1].usar = false;
  rev[2] = { ...rev[2], alvo: { chave: -7, nome: 'Caixinha doce' }, usar: true };
  assert.deepEqual(quantidadesParaPreencher(rev), { 1: 10, '-7': 9 });
  assert.equal(contarPreenchimentos(rev), 2);
});

test('tipo do arquivo de vendas', () => {
  assert.equal(tipoArquivoVendas('vendas.csv', ''), 'csv');
  assert.equal(tipoArquivoVendas('x', 'text/csv'), 'csv');
  assert.equal(tipoArquivoVendas('Relatório.XLSX', ''), 'xlsx');
  assert.equal(tipoArquivoVendas('antigo.xls', ''), 'xls');
  assert.equal(tipoArquivoVendas('caderno.pdf', ''), 'pdf');
  assert.equal(tipoArquivoVendas('foto.jpg', ''), 'imagem');
  assert.equal(tipoArquivoVendas('a.doc', 'application/msword'), null);
});

// ---------- combos ----------

const PRODUTOS = [
  { id: 1, nome: 'Brigadeiro', custoUnitario: 0.6, unidade_rendimento: 'unidades', rendimento_total: 20 },
  { id: 2, nome: 'Beijinho', custoUnitario: 0.5, unidade_rendimento: 'unidades', rendimento_total: 20 },
];

test('custo do combo por tipo de item (produto, embalagem, ingrediente em kg, receita base, adicional)', () => {
  const [c] = custosDosCombos({
    produtos: PRODUTOS,
    combos: [{ id: 9, nome: 'Caixinha', preco_venda: 8.55 }],
    comboItens: [
      { combo_id: 9, tipo: 'produto', item_id: 1, quantidade: 2 },
      { combo_id: 9, tipo: 'produto', item_id: 2, quantidade: 1 },
      { combo_id: 9, tipo: 'embalagem', item_id: 3, quantidade: 1 },
      { combo_id: 9, tipo: 'materia_prima', item_id: 4, quantidade: 0.1 },
      { combo_id: 9, tipo: 'adicional', item_id: 5, quantidade: '' },
    ],
    embalagens: [{ id: 3, preco_unitario: 0.4 }, { id: 1, preco_unitario: 99 }],
    materias: [{ id: 4, preco_por_kg: 30, unidade_medida: 'kg' }],
    adicionais: [{ id: 5, custo: 0.25 }],
  });
  // 2×0,60 + 0,50 + 0,40 + 0,1 kg × R$ 30 + 1 × 0,25 (quantidade vazia = 1)
  assert.equal(Math.round(c.custoUnitario * 100) / 100, 5.35);
  assert.equal(c.precoVenda, 8.55);
});

test('combo com produto de delivery soma os itens dele', () => {
  const [c] = custosDosCombos({
    produtos: PRODUTOS,
    combos: [{ id: 1, nome: 'Kit', preco_venda: 10 }],
    comboItens: [{ combo_id: 1, tipo: 'delivery_produto', item_id: 50, quantidade: 2 }],
    deliveryProdutos: [{ id: 50 }],
    deliveryProdutoItens: [{ delivery_produto_id: 50, tipo: 'produto', item_id: 1, quantidade: 3 }],
  });
  assert.equal(Math.round(c.custoUnitario * 100) / 100, 3.6);
});

test('combos viram linhas do relatório com o mesmo lucro dos produtos', () => {
  const custos = [
    { combo: { id: 9, nome: 'Caixinha' }, itens: [{}], custoUnitario: 2, precoVenda: 10 },
    { combo: { id: 10, nome: 'Sem preço' }, itens: [{}], custoUnitario: 2, precoVenda: 0 },
    { combo: { id: 11, nome: 'Vazio' }, itens: [], custoUnitario: 0, precoVenda: 5 },
  ];
  const pc = { despFixasPerc: 0.2, despVarPerc: 0.1, margemSeguranca: 0.05 };
  const linhas = combosComoLinhasRelatorio(custos, pc);
  assert.equal(linhas.length, 1);
  const l = linhas[0];
  assert.equal(l.id, 'combo-9');
  assert.equal(l.isCombo, true);
  assert.equal(l.nome, 'Caixinha (combo)');
  // 10 − 2 × 1,05 − 10 × 0,30 = 4,90
  assert.equal(Math.round(l.lucro * 100) / 100, 4.9);
  assert.equal(Math.round(l.margem * 1000) / 1000, 0.49);
  assert.equal(l.margemReais, l.lucro);
  assert.equal(l.custoUn, 2);
});

test('CSV do Excel BR (Windows-1252) e UTF-8 com BOM viram o mesmo texto', async () => {
  const { base64ParaBytes, bytesParaTexto } = await import('../src/utils/vendasImportar.js');
  const texto = 'Descrição;Qtd\nPão de mel;3\nCoração €;1';
  const latin = Buffer.from(texto.replace('€', '\x80'), 'latin1');
  assert.equal(bytesParaTexto(base64ParaBytes(latin.toString('base64'))), texto);
  const utf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(texto, 'utf8')]);
  assert.equal(bytesParaTexto(base64ParaBytes(utf.toString('base64'))), texto);
  assert.equal(bytesParaTexto(base64ParaBytes(`data:text/csv;base64,${Buffer.from('a;1').toString('base64')}`)), 'a;1');
  for (const n of [0, 1, 2, 3, 4, 5, 10]) {
    const buf = Buffer.from('x'.repeat(n));
    assert.deepEqual(Buffer.from(base64ParaBytes(buf.toString('base64'))), buf, `tamanho ${n}`);
  }
  assert.deepEqual(lerCsvVendas(bytesParaTexto(base64ParaBytes(latin.toString('base64')))).linhas[0], { nome: 'Pão de mel', quantidade: 3 });
});

test('serviço: tipo pelo nome e pela assinatura; .xls antigo e formato estranho dão erro', async () => {
  const { prepararArquivoVendas } = await import('../src/services/vendasImportarService.js');
  const csv = Buffer.from('Produto;Qtd\nBrigadeiro;10').toString('base64');
  assert.equal(prepararArquivoVendas({ base64: csv, nome: 'vendas.csv' }).tipo, 'csv');
  const pdf = Buffer.from('%PDF-1.7 x').toString('base64');
  assert.deepEqual(prepararArquivoVendas({ base64: pdf, nome: 'arquivo.bin' }).mime, 'application/pdf');
  const pk = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]).toString('base64');
  assert.equal(prepararArquivoVendas({ base64: pk, nome: 'relatorio', mime: 'application/octet-stream' }).tipo, 'xlsx');
  assert.throws(() => prepararArquivoVendas({ base64: csv, nome: 'velho.xls' }), (e) => e.codigo === 'xls');
  assert.throws(() => prepararArquivoVendas({ base64: csv, nome: 'a.doc', mime: 'application/msword' }), (e) => e.codigo === 'arquivo');
  assert.throws(() => prepararArquivoVendas({ base64: '', nome: 'a.csv' }), (e) => e.codigo === 'arquivo');
});

test('serviço: CSV lido no app sem chamar a IA; o resto vai para ler-vendas', async () => {
  const { lerVendas } = await import('../src/services/vendasImportarService.js');
  let chamadas = 0;
  const chamarFuncaoIA = async (nome, payload) => {
    chamadas += 1;
    assert.equal(nome, 'ler-vendas');
    assert.equal(payload.mime, 'application/pdf');
    return { ok: true, itens: [{ nome: 'Brigadeiro', quantidade: 12 }] };
  };
  const csv = { tipo: 'csv', base64: Buffer.from('Produto;Qtd\nBrigadeiro;10').toString('base64') };
  assert.deepEqual(await lerVendas(csv, { chamarFuncaoIA }), { ok: true, linhas: [{ nome: 'Brigadeiro', quantidade: 10 }], pelaIA: false });
  assert.equal(chamadas, 0);
  const pdf = { tipo: 'pdf', base64: 'JVBERi0=', mime: 'application/pdf' };
  assert.deepEqual(await lerVendas(pdf, { chamarFuncaoIA }), { ok: true, linhas: [{ nome: 'Brigadeiro', quantidade: 12 }], pelaIA: true });
  assert.equal(chamadas, 1);
  const limite = await lerVendas(pdf, { chamarFuncaoIA: async () => ({ ok: false, error: 'limite' }) });
  assert.equal(limite.error, 'limite');
  const vazio = await lerVendas(pdf, { chamarFuncaoIA: async () => ({ ok: true, itens: [] }) });
  assert.equal(vazio.error, 'vazio');
  assert.equal((await lerVendas({ tipo: 'csv', base64: Buffer.from('a;b').toString('base64') })).error, 'colunas');
});
