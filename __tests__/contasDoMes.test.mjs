/**
 * Testes — src/utils/contasDoMes.js (Financeiro, rodada 4).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { montarContasDoMes, CONTAS_COMUNS, montarOutrosCustosPorVenda, pareceTaxaDelivery, ehEstimativaDoComeco, estimativasParaZerar } from '../src/utils/contasDoMes.js';

test('contas comuns aparecem zeradas quando não há nada gravado', () => {
  const { comuns, outras } = montarContasDoMes([]);
  assert.equal(comuns.length, CONTAS_COMUNS.length);
  assert.ok(comuns.every((c) => c.valor === 0 && c.despesa === null));
  assert.deepEqual(outras, []);
});

test('linhas do onboarding casam com as contas comuns; o resto vira "outras"', () => {
  const desp = [
    { id: 1, descricao: 'Seu salário', valor: 2000 },
    { id: 2, descricao: 'Energia', valor: 120 },
    { id: 3, descricao: 'Gás', valor: 120 },
    { id: 4, descricao: 'MEI (DAS)', valor: 82.05 },
    { id: 5, descricao: 'Internet', valor: 80 },
  ];
  const { comuns, outras } = montarContasDoMes(desp);
  const por = Object.fromEntries(comuns.map((c) => [c.chave, c]));
  assert.equal(por.salario.despesa.id, 1);
  assert.equal(por.energia.valor, 120);
  assert.equal(por.gas.despesa.id, 3);
  assert.equal(por.internet.despesa.id, 5);
  assert.equal(por.aluguel.despesa, null);
  assert.deepEqual(outras.map((d) => d.id), [4]);
});

test('outros custos por venda: comissão casa, desconhecido vira "outras"', () => {
  const { comuns, outras } = montarOutrosCustosPorVenda([
    { id: 1, descricao: 'Comissão vendedores', percentual: 0.05 },
    { id: 2, descricao: 'Royalties', percentual: 0.02 },
  ]);
  assert.equal(comuns.find((c) => c.chave === 'comissao').percentual, 0.05);
  assert.equal(comuns.find((c) => c.chave === 'royalties').percentual, 0.02);
  assert.deepEqual(outras, []);
});

test('outros custos por venda: taxa de app de delivery já gravada continua visível em "outras"', () => {
  const { comuns, outras } = montarOutrosCustosPorVenda([
    { id: 1, descricao: 'Taxa de aplicativo de entrega', percentual: 0.27 },
    { id: 2, descricao: 'Taxa de serviço', percentual: 0.1 },
  ]);
  assert.ok(!comuns.some((c) => c.chave === 'marketplace'));
  assert.equal(comuns.find((c) => c.chave === 'servico').percentual, 0.1);
  assert.deepEqual(outras.map((d) => d.id), [1]);
  assert.equal(outras[0].percentual, 0.27);
  assert.ok(pareceTaxaDelivery(outras[0].descricao));
  assert.ok(pareceTaxaDelivery('iFood'));
  assert.ok(!pareceTaxaDelivery('Royalties'));
});

test('estimativa do Preço rápido: reconhece e zera só quando entra conta real', () => {
  const est = { id: 7, descricao: 'Gastos do mês (estimativa)', valor: 2000 };
  const aluguel = { id: 8, descricao: 'Aluguel', valor: 1500 };
  assert.equal(ehEstimativaDoComeco(est), true);
  assert.equal(ehEstimativaDoComeco(aluguel), false);
  assert.deepEqual(estimativasParaZerar([est, aluguel], aluguel), [7]);
  // Editar a própria estimativa não a zera.
  assert.deepEqual(estimativasParaZerar([est, aluguel], est), []);
  // Já zerada: nada a fazer.
  assert.deepEqual(estimativasParaZerar([{ ...est, valor: 0 }, aluguel], aluguel), []);
  // A estimativa fica em "outras" (não casa com conta comum).
  const { outras } = montarContasDoMes([est]);
  assert.deepEqual(outras, [est]);
});
