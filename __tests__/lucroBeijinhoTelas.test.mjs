// Rodada 5 (H31): Delivery mostrava "lucro R$ 0,43" e Home/Produtos/Relatórios
// "R$ 0,40" para o mesmo Beijinho. As telas usam a MESMA conta; a diferença era
// o momento dos prints: 0,40 com o custo de antes da nota fiscal (R$ 0,55) e
// 0,43 com o custo depois dela (R$ 0,52).
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { calcLucroPorVenda } from '../src/utils/breakeven.js';
import { calcLucroLiquidoBalcao } from '../src/utils/deliveryPricing.js';

const fixasPerc = 2442.05 / 4000; // contas + salário
const variaveisPerc = 0.021; // cartão 60% × 3,5%
const perdasPerc = 0.05;
const contexto = { fixoPerc: fixasPerc, variavelPerc: variaveisPerc, margemSegurancaPerc: perdasPerc };
const r2 = (v) => Math.round(v * 100) / 100;

for (const [custo, esperado] of [[0.55, 0.40], [0.52, 0.43]]) {
  test(`Beijinho R$ 2,65 com custo R$ ${custo}: Home e Delivery dão R$ ${esperado}`, () => {
    const home = calcLucroPorVenda({ preco: 2.65, custo, fixasPerc, variaveisPerc, perdasPerc }).lucro;
    const delivery = calcLucroLiquidoBalcao({ precoBalcao: 2.65, cmvBalcao: custo, contexto });
    assert.equal(r2(home), esperado);
    assert.equal(r2(delivery), esperado);
  });
}
