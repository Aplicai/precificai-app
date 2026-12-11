/**
 * Testes — leitura de valores em R$ com ponto de milhar (auditoria 12/2026).
 *
 * parseDecimalBR('1.200') === 1.2 (ponto = decimal, certo para quantidade
 * "1.500 kg"? ambíguo). Para DINHEIRO, "1.200" é mil e duzentos: custos fixos
 * gravados como R$ 2,13 em vez de R$ 2.125 vinham daqui.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  parseDecimalBR, parseMoneyBR, parseMoneyBROrZero, sanitizeMoneyTyping, lucroOuPadrao, buildPricingConfig,
} from '../src/utils/calculations.js';
import { parseValorBR } from '../src/utils/precoRapido.js';
import { validarFaturamentoInput } from '../src/components/financeiro/wizardSteps.js';

test('parseMoneyBR — ponto de milhar vira milhar', () => {
  assert.equal(parseMoneyBR('1.200'), 1200);
  assert.equal(parseMoneyBR('2.125'), 2125);
  assert.equal(parseMoneyBR('12.500,00'), 12500);
  assert.equal(parseMoneyBR('1.234.567,89'), 1234567.89);
  assert.equal(parseMoneyBR('R$ 8.000'), 8000);
  assert.equal(parseMoneyBR('1.200,'), 1200);
});

test('parseMoneyBR — decimais normais continuam iguais', () => {
  assert.equal(parseMoneyBR('10,50'), 10.5);
  assert.equal(parseMoneyBR('10.5'), 10.5);
  assert.equal(parseMoneyBR('12.50'), 12.5);
  assert.equal(parseMoneyBR('1.000,50'), 1000.5);
  assert.equal(parseMoneyBR('1,000.50'), 1000.5);
  assert.equal(parseMoneyBR('2,125'), 2.125);
  assert.equal(parseMoneyBR('0.500'), 0.5); // zero à esquerda não é milhar
  assert.equal(parseMoneyBR(8.145), 8.145); // número já calculado não é relido
});

test('parseMoneyBR — inválido vira NaN; OrZero vira 0', () => {
  assert.ok(Number.isNaN(parseMoneyBR('')));
  assert.ok(Number.isNaN(parseMoneyBR(null)));
  assert.ok(Number.isNaN(parseMoneyBR('abc')));
  assert.ok(Number.isNaN(parseMoneyBR(NaN)));
  assert.equal(parseMoneyBROrZero('abc'), 0);
  assert.equal(parseMoneyBROrZero('1.200'), 1200);
});

test('parseDecimalBR NÃO muda (quantidades)', () => {
  assert.equal(parseDecimalBR('1.200'), 1.2);
  assert.equal(parseDecimalBR('1.500'), 1.5);
});

test('parseValorBR e validarFaturamentoInput usam o leitor de dinheiro', () => {
  assert.equal(parseValorBR('8.000'), 8000);
  assert.equal(parseValorBR(''), null);
  const r = validarFaturamentoInput('12.000');
  assert.equal(r.ok, true);
  assert.equal(r.valor, 12000);
});

test('sanitizeMoneyTyping — mantém o ponto de milhar enquanto digita', () => {
  assert.equal(sanitizeMoneyTyping('1.200'), '1.200');
  assert.equal(parseMoneyBR(sanitizeMoneyTyping('1.200')), 1200);
  assert.equal(sanitizeMoneyTyping('R$ 1.200,50'), '1.200,50');
  assert.equal(sanitizeMoneyTyping('12,5'), '12,5');
  assert.equal(sanitizeMoneyTyping('1,2,3'), '12,3');      // só a última vírgula é decimal
  assert.equal(sanitizeMoneyTyping('1.200,5.0'), '1.200,50'); // ponto depois da vírgula sai
  assert.equal(sanitizeMoneyTyping('abc'), '');
  assert.equal(sanitizeMoneyTyping(null), '');
});

test('lucroOuPadrao — 0% é escolha; só vazio/inválido vira 15%', () => {
  assert.equal(lucroOuPadrao(0), 0);
  assert.equal(lucroOuPadrao('0'), 0);
  assert.equal(lucroOuPadrao(0.2), 0.2);
  assert.equal(lucroOuPadrao(null), 0.15);
  assert.equal(lucroOuPadrao(undefined), 0.15);
  assert.equal(lucroOuPadrao(NaN), 0.15);
  assert.equal(lucroOuPadrao(''), 0.15);
  assert.equal(lucroOuPadrao('abc'), 0.15);
});

test('buildPricingConfig — margem 0 gravada vale 0 (não 15%)', () => {
  const cfg = buildPricingConfig({ cfgs: [{ lucro_desejado: 0 }], fixas: [], vars: [], fat: [] });
  assert.equal(cfg.lucroDesejado, 0);
  assert.equal(cfg.markup, 1);
  const semCfg = buildPricingConfig({ cfgs: [], fixas: [], vars: [], fat: [] });
  assert.equal(semCfg.lucroDesejado, 0.15);
  const nulo = buildPricingConfig({ cfgs: [{ lucro_desejado: null }] });
  assert.equal(nulo.lucroDesejado, 0.15);
});

test('suggestPrice (IA) — margem_alvo 0 vale 0; vazia vale 15%', async () => {
  const { suggestPrice } = await import('../src/services/aiPricing.js');
  const zero = await suggestPrice({ produto_nome: 'X', cmv: 10, despesas_fixas_pct: 0, despesas_variaveis_pct: 0, margem_alvo: 0 });
  const vazia = await suggestPrice({ produto_nome: 'X', cmv: 10, despesas_fixas_pct: 0, despesas_variaveis_pct: 0 });
  assert.ok(zero.preco_sugerido < vazia.preco_sugerido, `${zero.preco_sugerido} < ${vazia.preco_sugerido}`);
});
