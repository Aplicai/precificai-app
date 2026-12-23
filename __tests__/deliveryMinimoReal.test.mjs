/**
 * Tour desktop final (067–068): a coluna "MÍNIMO – paga todos os custos" da
 * Visão geral do Delivery mostrava o preço da META de lucro do Financeiro
 * (calcSugestaoDeliveryCompleta com lucroPerc) — no Pudim R$ 11,06, MAIOR que
 * o "Mesmo lucro do balcão" (R$ 10,55). E o "Meu preço" ficava vermelho
 * quando estava abaixo da meta, mesmo dando lucro.
 *
 * Regra: o mínimo é o preço que paga todos os custos com lucro ZERO (empata).
 * Vermelho = abaixo do mínimo (prejuízo). Verde = ganha pelo menos o mesmo
 * que no balcão. No meio: sem destaque de erro.
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/deliveryMinimoReal.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  calcPrecoMinimoDelivery,
  calcPrecoMesmoLucroDoBalcao,
  calcLucroDeliveryLiquido,
  situacaoDoMeuPrecoDelivery,
} from '../src/utils/deliveryPricing.js';

const IFOOD = { taxa_plataforma: 23, comissao_app: 3.2, taxa_entrega: 0, desconto_promocao: 0, outros_perc: 0, ativo: 1 };
const CTX = { lucroPerc: 0.15, fixoPerc: 0.2, impostoPerc: 0.04, variavelPerc: 0.061, margemSegurancaPerc: 0.05 };

test('mínimo = preço com lucro zero (paga todos os custos)', () => {
  const m = calcPrecoMinimoDelivery({ cmv: 2.86, plat: IFOOD, contexto: CTX, precoBalcao: 8 });
  assert.ok(m.ok);
  const r = calcLucroDeliveryLiquido({ precoVenda: m.preco, cmv: 2.86, plat: IFOOD, contexto: CTX, precoBalcao: 8 });
  assert.ok(Math.abs(r.lucro) < 0.005, `lucro no mínimo = ${r.lucro}`);
});

test('mínimo nunca é maior que o "mesmo lucro do balcão" (quando o balcão dá lucro)', () => {
  for (const [cmv, balcao] of [[2.86, 8], [3.5, 7], [0.48, 2], [1.2, 9.9]]) {
    const m = calcPrecoMinimoDelivery({ cmv, plat: IFOOD, contexto: CTX, precoBalcao: balcao });
    const ml = calcPrecoMesmoLucroDoBalcao({ precoBalcao: balcao, cmvBalcao: cmv, cmvDelivery: cmv, plat: IFOOD, contexto: CTX });
    if (ml.preco == null) continue;
    assert.ok(m.preco <= ml.preco + 1e-9, `cmv ${cmv}: mínimo ${m.preco} > mesmo lucro ${ml.preco}`);
  }
});

test('comissão em branco: sem mínimo (não é 0% silencioso)', () => {
  const m = calcPrecoMinimoDelivery({ cmv: 2, plat: { ...IFOOD, taxa_plataforma: null }, contexto: CTX, precoBalcao: 8 });
  assert.equal(m.ok, false);
});

test('cor do meu preço: vermelho só abaixo do mínimo (prejuízo)', () => {
  const minimo = 7.2;
  const mesmoLucro = 10.55;
  assert.equal(situacaoDoMeuPrecoDelivery({ meuPreco: 0, minimo, mesmoLucro }), null);
  assert.equal(situacaoDoMeuPrecoDelivery({ meuPreco: 6.9, minimo, mesmoLucro }), 'prejuizo');
  // R$ 10,90 acima do mesmo lucro: verde (antes ficava vermelho por estar abaixo da meta).
  assert.equal(situacaoDoMeuPrecoDelivery({ meuPreco: 10.9, minimo, mesmoLucro }), 'ok');
  // Entre o mínimo e o mesmo lucro: dá lucro, mas menos que no balcão (sem vermelho).
  assert.equal(situacaoDoMeuPrecoDelivery({ meuPreco: 9, minimo, mesmoLucro }), 'abaixoDoBalcao');
  // Exatamente no mínimo (empata): não é prejuízo.
  assert.equal(situacaoDoMeuPrecoDelivery({ meuPreco: 7.2, minimo, mesmoLucro }), 'abaixoDoBalcao');
  // Sem "mesmo lucro" (balcão sem lucro): acima do mínimo é ok.
  assert.equal(situacaoDoMeuPrecoDelivery({ meuPreco: 9, minimo, mesmoLucro: null }), 'ok');
  // Sem mínimo calculável: sem cor.
  assert.equal(situacaoDoMeuPrecoDelivery({ meuPreco: 9, minimo: null, mesmoLucro: null }), null);
});

// ── Tour desktop final (069): janela do preço do Brigadeiro ─────────────────
// "No balcão, por R$ 0,50, você ganha R$ 0,00" — na verdade PERDE R$ 0,27.
import { simularPrecoNaPlataforma, fraseDoBalcao } from '../src/utils/deliveryPricing.js';

test('simular: lucro do balcão de verdade (negativo quando dá prejuízo)', () => {
  const sim = simularPrecoNaPlataforma({ cmv: 0.48, cmvDelivery: 0.48, precoBalcao: 0.5, plat: IFOOD, contexto: CTX });
  assert.ok(sim.lucroBalcaoReal < 0, `real ${sim.lucroBalcaoReal}`);
  assert.equal(sim.lucroBalcao, 0, 'o alvo do "mesmo lucro" continua 0 (sem lucro para igualar)');
  assert.equal(sim.mesmoLucro, null);
  // Sem lucro para igualar: a sugestão útil é o mínimo (não ter prejuízo).
  assert.ok(sim.minimo?.ok && sim.minimo.preco > 0);
});

test('frase do balcão: ganha / empata / perde, em palavras simples', () => {
  const f = (lucro) => fraseDoBalcao({ precoBalcao: 0.5, lucro }).replace(/\u00A0/g, ' ');
  assert.equal(f(0.27), 'No balcão, por R$ 0,50, você ganha R$ 0,27 em cada um.');
  assert.equal(f(-0.27), 'No balcão, por R$ 0,50, você perde R$ 0,27 em cada um.');
  assert.equal(f(0.001), 'No balcão, por R$ 0,50, você empata: não sobra lucro.');
  assert.equal(fraseDoBalcao({ precoBalcao: 0, lucro: 0 }), 'Este produto ainda não tem preço de venda direta.');
});
