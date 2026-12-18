/**
 * Testes — importar nota fiscal de ponta a ponta com uma NF-e SINTÉTICA de
 * confeitaria (__tests__/fixtures/nfe-confeitaria.xml): o leitor de XML da
 * função ler-nota → posNota → montarLinhasRevisao (as linhas que a tela de
 * revisão mostra). Rodada 4 (B31).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { lerXmlNfe } from '../supabase/functions/ler-nota/xmlNfe.ts';
import { posNota } from '../supabase/functions/ler-nota/sanitizar.ts';
import { montarLinhasRevisao } from '../src/utils/notaFiscal.js';

const XML = readFileSync(new URL('./fixtures/nfe-confeitaria.xml', import.meta.url), 'utf8');

const MATERIAS = [
  { id: 1, nome: 'Leite condensado', unidade_medida: 'g', quantidade_bruta: 395, quantidade_liquida: 395, valor_pago: 6.2, preco_por_kg: 15.7 },
  { id: 2, nome: 'Açúcar', unidade_medida: 'kg', quantidade_bruta: 1, quantidade_liquida: 1, valor_pago: 4.5, preco_por_kg: 4.5 },
  { id: 3, nome: 'Chocolate em pó 50%', unidade_medida: 'kg', quantidade_bruta: 1, quantidade_liquida: 1, valor_pago: 44, preco_por_kg: 44 },
];
const EMBALAGENS = [
  { id: 9, nome: 'Forminha nº 5', unidade_medida: 'Unidades', quantidade: 100, preco_embalagem: 5, preco_unitario: 0.05 },
];

test('XML sintético: 4 itens, fornecedor e data; nada do comprador', () => {
  const nota = posNota(lerXmlNfe(XML));
  assert.equal(nota.itens.length, 4);
  assert.equal(nota.fornecedor, 'Doce Exemplo Atacado');
  assert.equal(nota.data, '2026-12-15');
  const tudo = JSON.stringify(nota);
  assert.ok(!tudo.includes('11111111111') && !tudo.includes('CLIENTE DE TESTE'));
  assert.equal(nota.itens[0].valor_total, 77.88);
});

test('revisão: cada item da nota acha o cadastro certo e vira "atualizar"', () => {
  const nota = posNota(lerXmlNfe(XML));
  const linhas = montarLinhasRevisao(nota.itens, MATERIAS, EMBALAGENS);
  const alvo = (i) => linhas[i].alvoSugerido && `${linhas[i].alvoSugerido.tabela}:${linhas[i].alvoSugerido.id}`;
  assert.equal(alvo(0), 'materias_primas:1', 'leite condensado');
  assert.equal(alvo(1), 'materias_primas:2', 'açúcar');
  assert.equal(alvo(2), 'materias_primas:3', 'chocolate em pó');
  assert.equal(alvo(3), 'embalagens:9', 'forminha');
  for (const l of linhas) assert.equal(l.acao.tipo, 'atualizar', `${l.descricao}: ${l.motivo}`);
  // 12 latas de 395 g por R$ 77,88 = 4,74 kg.
  assert.equal(linhas[0].it.unidadeCompra, 'g');
  assert.ok(Math.abs(linhas[0].it.qtdCompra - 4740) < 1);
  assert.equal(linhas[0].it.valorPago, 77.88);
  // 3 pacotes com 100 forminhas.
  assert.equal(linhas[3].it.qtdCompra, 300);
});

test('revisão: conta vazia, tudo vira "novo" (oferece criar)', () => {
  const nota = posNota(lerXmlNfe(XML));
  const linhas = montarLinhasRevisao(nota.itens, [], []);
  assert.ok(linhas.every((l) => l.motivo === 'novo'));
  assert.equal(linhas[3].it.tipoSugerido, 'embalagem');
});
