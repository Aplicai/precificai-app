/**
 * Tour v6 (061/068): MEI com DAS nas contas do mês E "Imposto e taxas da
 * venda R$ 3" no resumo parecia imposto contado duas vezes. Não é: no MEI o
 * imposto é só o DAS (montarFinanceiro não grava "Impostos" em %); os R$ 3
 * são a taxa da maquininha/Pix. O rótulo passa a dizer isso.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { rotuloTaxasDaVenda, montarFinanceiro } = await import('../src/utils/onboardingV2.js');

test('MEI: DAS fica nas contas do mês e não vira imposto % da venda', () => {
  const f = montarFinanceiro({ mei: true, das: 82.05, impostoPerc: 6, taxaCartao: 3 });
  assert.ok(f.despesasFixas.some((d) => /DAS/.test(d.descricao)));
  assert.ok(!f.despesasVariaveis.some((d) => /Imposto/i.test(d.descricao)));
});

test('sem imposto em %: rótulo fala só das taxas', () => {
  assert.equal(rotuloTaxasDaVenda([{ descricao: 'Taxa da maquininha', percentual: 0.03 }]), 'Taxas da maquininha e Pix');
  assert.equal(rotuloTaxasDaVenda([
    { descricao: 'Taxa da maquininha', percentual: 0.03 },
    { descricao: 'Impostos', percentual: 0 },
  ]), 'Taxas da maquininha e Pix');
});

test('com imposto em %: mantém imposto e taxas', () => {
  assert.equal(rotuloTaxasDaVenda([
    { descricao: 'Taxa da maquininha', percentual: 0.03 },
    { descricao: 'Impostos', percentual: 0.06 },
  ]), 'Imposto e taxas da venda');
});

test('sem taxa nenhuma: rótulo padrão', () => {
  assert.equal(rotuloTaxasDaVenda([]), 'Imposto e taxas da venda');
});
