/**
 * Lembrete anual: o salário mínimo do onboarding e do Financeiro está em
 * src/config/financeiro.js. Este teste quebra a partir de 1º de janeiro de
 * um ano diferente de SALARIO_MINIMO_ANO: atualize o valor e o ano.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { SALARIO_MINIMO_VIGENTE, SALARIO_MINIMO_ANO, SALARIO_MINIMO_FMT } from '../src/config/financeiro.js';
import { SALARIO_MINIMO } from '../src/screens/onboarding/entradaHelpers.js';

test('salário mínimo é do ano atual (atualize src/config/financeiro.js em janeiro)', () => {
  const ano = new Date().getFullYear();
  assert.equal(ano, SALARIO_MINIMO_ANO, `Ano novo (${ano}): atualize SALARIO_MINIMO_VIGENTE, SALARIO_MINIMO_FMT e SALARIO_MINIMO_ANO em src/config/financeiro.js`);
});

test('onboarding usa o mesmo salário mínimo do config', () => {
  assert.equal(SALARIO_MINIMO, SALARIO_MINIMO_VIGENTE);
  assert.ok(SALARIO_MINIMO_FMT.includes(String(SALARIO_MINIMO_VIGENTE).replace(/\B(?=(\d{3})+(?!\d))/g, '.')));
});
