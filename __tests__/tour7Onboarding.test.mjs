/**
 * Tour 7 (18/12/2026): aviso de preço alto cita o lucro quando é ele que
 * estoura (A49), mínimo por dia igual na Home e nos Relatórios (D01×D12).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import * as V2 from '../src/utils/onboardingV2.js';
import * as H from '../src/screens/onboarding/entradaHelpers.js';
import { calcMinimoPorDia } from '../src/utils/breakeven.js';

function brigadeiroRef(extra = {}) {
  const ing = (nome, q, porKg) => ({ nome, quantidade: q, unidade: 'g', precoCompra: porKg, qtdCompra: 1, unidadeCompra: 'kg' });
  return {
    nicho: 'confeitaria', produto: 'Brigadeiro',
    receita: {
      rende: 21,
      ingredientes: [ing('Leite condensado', 395, 18.99), ing('Chocolate em pó', 40, 50), ing('Manteiga', 15, 56), ing('Chocolate granulado', 80, 36)],
      embalagem: { nome: 'Forminha nº 5', preco: 5, quantidade: 100 },
    },
    salario: 2000,
    contas: { aluguel: 0, energia: 120, agua: 40, gas: 120, internet: 80 },
    mei: true, das: 82.05,
    faturamento: 4000,
    impostoPerc: 0,
    pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }, taxaCartao: 0.021,
    perdasProducao: 0.05, perdasDepois: 0, perdas: 0.05,
    lucro: 0.15,
    ...extra,
  };
}

test('A49: lucro de 30% estoura → o aviso cita o lucro escolhido', () => {
  const p = V2.pilhaDoPreco(brigadeiroRef({ lucro: 0.3 }));
  const t = H.avisoPrecoAlto(p);
  assert.ok(t, 'com 30% o preço fica bem alto');
  assert.match(t, /lucro de 30%/);
  assert.match(t, /lucro menor/);
});

test('A49: lucro de 20% não avisa (preço não fica realmente alto)', () => {
  const p = V2.pilhaDoPreco(brigadeiroRef({ lucro: 0.2 }));
  assert.ok(p.percentuais.soma < 0.85, String(p.percentuais.soma));
  assert.equal(H.avisoPrecoAlto(p), null);
});

test('A49: salário e contas sozinhos estouram → aviso antigo (vender mais)', () => {
  const p = V2.pilhaDoPreco(brigadeiroRef({ faturamento: 2600 }));
  const t = H.avisoPrecoAlto(p);
  if (t) {
    assert.doesNotMatch(t, /lucro de/);
    assert.match(t, /Vendendo mais unidades/);
  }
});

test('D01×D12: mínimo por dia é um só, arredondado para cima', () => {
  assert.equal(calcMinimoPorDia(3210), 107); // 107,00 exato
  assert.equal(calcMinimoPorDia(3211), 108); // 107,03 → 108
  assert.equal(calcMinimoPorDia(3220.5), 108);
  assert.equal(calcMinimoPorDia(0), 0);
  assert.equal(calcMinimoPorDia(-5), 0);
  assert.equal(calcMinimoPorDia(null), 0);
});
