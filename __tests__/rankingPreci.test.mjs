/**
 * Ranking de produtos (Tour v5, prints 282 e 285): falas da Precí com a ação
 * sugerida, fala do topo e o "próximo" do teclado na lista de vendas.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { falaAcaoRanking, falaTopoRanking, fatosRanking, proximoCampo, falaImportarRevisao, FALA_IMPORTAR_ESCOLHER, FALA_IMPORTAR_LENDO } from '../src/utils/rankingPreci.js';
import { reacaoDe } from '../src/components/preci/reacoes.js';
import { REACOES } from '../src/components/preci/reacoesSvg.js';
import { SEM_VENDAS } from '../src/utils/bcgClassify.js';

function vozOk(f) {
  assert.ok(f.texto.length <= 96, `longa: ${f.texto}`);
  assert.doesNotMatch(f.texto, /—|–|\bCMV\b|markup|margem|BCG|matriz/i, f.texto);
  assert.doesNotMatch(f.texto, /[.!?]\s+\S/, `duas frases: ${f.texto}`);
  assert.ok(REACOES.includes(reacaoDe(f.reacao)), f.reacao);
}

test('ação sugerida: uma fala por grupo, campeão com medalha, prejuízo só com fraco', () => {
  const casos = [
    { classificacao: 'Estrela', qtdVendida: 10 },
    { classificacao: 'Cavalo de Batalha', qtdVendida: 10 },
    { classificacao: 'Quebra-Cabeça', qtdVendida: 1 },
    { classificacao: 'Abacaxi', qtdVendida: 1 },
    { classificacao: 'Abacaxi', qtdVendida: 1, suavizado: true },
    { classificacao: 'Abacaxi', precoVenda: 10, qtdVendida: 0 },
    { classificacao: 'Abacaxi', qtdVendida: 3, prejuizo: true },
  ];
  for (const c of casos) vozOk(falaAcaoRanking(c));
  assert.equal(falaAcaoRanking(casos[0]).reacao, 'medalha');
  assert.equal(falaAcaoRanking(casos[6]).reacao, 'fraco');
  assert.equal(falaAcaoRanking(casos[5]).reacao, 'anota');
  assert.equal(fatosRanking(casos[5], 50).length, 1, SEM_VENDAS);
  for (const c of casos.slice(0, 6)) assert.notEqual(falaAcaoRanking(c).reacao, 'fraco');
});

test('fala do topo cobre cada estado, com mês comprido', () => {
  const base = { mes: 'setembro', puxadoDe: 'agosto' };
  for (const s of [{ vazio: true }, { editando: true }, { editando: true, preenchidos: 1 }, { editando: true, preenchidos: 120 }, { faltaMes: true }, { faltaMes: true, puxadoDe: 'agosto' }, { temPrejuizo: true }, {}]) {
    vozOk(falaTopoRanking({ ...base, puxadoDe: null, ...s }));
  }
});

test('fatos do produto: vendas e quanto os ingredientes levam do preço', () => {
  const f = fatosRanking({ classificacao: 'Estrela', qtdVendida: 60, margemPerc: 69 }, 68, 'novembro');
  assert.deepEqual(f, [
    { rotulo: 'Vendas em novembro', valor: '60 un' },
    { rotulo: 'Ingredientes e embalagem', valor: '31% do preço' },
    { rotulo: 'Média dos seus produtos', valor: '32% do preço' },
  ]);
});

test('próximo campo da lista de vendas', () => {
  assert.equal(proximoCampo([3, -1, 7], 3), -1);
  assert.equal(proximoCampo([3, -1, 7], 7), null);
  assert.equal(proximoCampo([3], 9), null);
});

test('importar vendas: falas da Precí na escolha, na leitura e na conferência', () => {
  for (const f of [FALA_IMPORTAR_ESCOLHER, FALA_IMPORTAR_LENDO, falaImportarRevisao(1, 0), falaImportarRevisao(150, 0), falaImportarRevisao(150, 37)]) vozOk(f);
});
