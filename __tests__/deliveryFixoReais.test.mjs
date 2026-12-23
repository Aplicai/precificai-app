/**
 * Bug 12/2026 — "para lucrar o mesmo" no iFood saía R$ 11,16 para um Beijinho
 * vendido a R$ 2,65 no balcão (lucro R$ 0,40).
 *
 * Causa: as contas do mês (salário + contas fixas, 61% do faturamento) eram
 * tratadas como PORCENTAGEM do preço do delivery. Somadas à comissão do iFood
 * (27% + 3,2% de pagamento online), o divisor ficava em 1 − 0,6105 − 0,302 =
 * 0,0875 e o preço explodia.
 *
 * Regra: o custo fixo do mês não aumenta porque a venda foi pelo iFood. Cada
 * unidade carrega no delivery o MESMO R$ de custo fixo que carrega no balcão
 * (fixo% × preço do balcão). Só os custos da plataforma (comissão, pagamento
 * online, outros) e o imposto são % do preço do delivery:
 *
 *   preço = (custo × (1 + perdas) + fixo% × preço balcão + lucro balcão + cupom + frete)
 *           ÷ (1 − comissão − online − outros − imposto)
 *
 * Cenário da Home/Entrada: custos do mês 2.442,05 / 4.000 = 61,05%, maquininha
 * 2,1% (só balcão), perdas 5%, sem imposto sobre a venda (MEI).
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/deliveryFixoReais.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  calcPrecoMesmoLucroDoBalcao,
  calcPrecoMesmoLucroReais,
  calcLucroDeliveryLiquido,
  calcLucroLiquidoBalcao,
  calcSugestaoDeliveryCompleta,
  calcTaxaMaximaPlataforma,
  montarCanaisComparativo,
} from '../src/utils/deliveryPricing.js';
import { calcularPrecoBalcao } from '../src/utils/precificacao.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `esperado ${b}, obtido ${a}`);
const r2 = (v) => Math.round(v * 100) / 100;

const FIXO = 2442.05 / 4000; // 0,6105
const CTX = { lucroPerc: 0.15, fixoPerc: FIXO, impostoPerc: 0, variavelPerc: 0.021, margemSegurancaPerc: 0.05 };
const IFOOD = { id: 1, plataforma: 'iFood', taxa_plataforma: 27, comissao_app: 3.2, outros_perc: 0, desconto_promocao: 0, embalagem_extra: 0, taxa_entrega: 0, ativo: 1 };

const BEIJINHO = { precoBalcao: 2.65, cmvBalcao: 0.55 };
const BRIGADEIRO_CUSTO = (395 * 18.99 + 40 * 50 + 15 * 56 + 80 * 36) / 1000 / 21 + 0.05;

test('Beijinho: lucro no balcão a R$ 2,65 = R$ 0,40', () => {
  assert.equal(r2(calcLucroLiquidoBalcao({ ...BEIJINHO, contexto: CTX })), 0.40);
});

test('Beijinho no iFood (27% + 3,2% online): "mesmo lucro" = R$ 3,72 (antes R$ 11,16)', () => {
  const m = calcPrecoMesmoLucroDoBalcao({ ...BEIJINHO, plat: IFOOD, contexto: CTX });
  const fixoR = FIXO * 2.65;
  close(m.preco, (0.55 * 1.05 + fixoR + m.lucroAlvo) / (1 - 0.27 - 0.032));
  assert.equal(r2(m.preco), 3.72);
  assert.ok(m.preco < 5, 'preço do delivery não pode explodir por causa das contas do mês');
  // o custo fixo por unidade é o mesmo R$ do balcão
  close(m.resultado.fixoReais, fixoR);
  // vender a esse preço rende exatamente o lucro do balcão
  const volta = calcLucroDeliveryLiquido({ precoVenda: m.preco, cmv: 0.55, plat: IFOOD, contexto: CTX, precoBalcao: 2.65 });
  close(volta.lucro, m.lucroAlvo);
  close(volta.valorFixos, fixoR);
});

test('Brigadeiro de referência: balcão R$ 3,27 / lucro R$ 0,49 não mudam; iFood = R$ 4,59 (antes R$ 13,75)', () => {
  const b = calcularPrecoBalcao({ cmv: BRIGADEIRO_CUSTO, lucroPerc: 0.15, fixoPerc: FIXO, variavelPerc: 0.021, margemSegurancaPerc: 0.05 });
  assert.equal(r2(b.preco), 3.27);
  const lucro = calcLucroLiquidoBalcao({ precoBalcao: 3.27, cmvBalcao: BRIGADEIRO_CUSTO, contexto: CTX });
  assert.equal(r2(lucro), 0.49);
  const m = calcPrecoMesmoLucroDoBalcao({ precoBalcao: 3.27, cmvBalcao: BRIGADEIRO_CUSTO, plat: IFOOD, contexto: CTX });
  assert.equal(r2(m.preco), 4.59);
});

test('com embalagem de delivery e imposto: embalagem entra em R$, imposto continua %', () => {
  const ctx = { ...CTX, impostoPerc: 0.06 };
  const m = calcPrecoMesmoLucroDoBalcao({ ...BEIJINHO, cmvDelivery: 0.85, plat: IFOOD, contexto: ctx });
  close(m.preco, (0.85 * 1.05 + FIXO * 2.65 + m.lucroAlvo) / (1 - 0.302 - 0.06));
});

test('preço mínimo (lucro 0) e taxa máxima com custo fixo em R$ do balcão', () => {
  const min = calcPrecoMesmoLucroReais({ cmv: 0.55, lucroAlvoReais: 0, plat: IFOOD, contexto: CTX, precoBalcao: 2.65 });
  close(min.preco, (0.55 * 1.05 + FIXO * 2.65) / 0.698);
  const tx = calcTaxaMaximaPlataforma({ precoVenda: 3.72, cmv: 0.55, plat: IFOOD, contexto: CTX, precoBalcao: 2.65 });
  // a 3,72 sobra para a comissão: (3,72 − 0,5775 − 1,6178 − 3,72 × 3,2%) / 3,72
  close(tx, ((3.72 - 0.5775 - FIXO * 2.65 - 3.72 * 0.032) / 3.72) * 100);
});

test('sugestão pela margem com preço do balcão: fixo em R$, lucro % sobre o preço do delivery', () => {
  const s = calcSugestaoDeliveryCompleta({ cmv: 0.55, plat: IFOOD, contexto: CTX, precoBalcao: 2.65 });
  assert.equal(s.validacao.ok, true);
  close(s.preco, (0.55 * 1.05 + FIXO * 2.65) / (1 - 0.15 - 0.302));
  const r = calcLucroDeliveryLiquido({ precoVenda: s.preco, cmv: 0.55, plat: IFOOD, contexto: CTX, precoBalcao: 2.65 });
  close(r.margem, 0.15);
  // composição fecha no preço
  const c = s.composicao;
  close(c.cmv + c.perdasR + c.custosAbsolutos + c.lucroR + c.fixoR + c.variavelR, s.preco);
  close(c.fixoR, FIXO * 2.65);
});

test('comparativo de canais: o delivery carrega o fixo em R$ do balcão', () => {
  const { canais } = montarCanaisComparativo({ item: { precoVenda: 2.65, custoUnitario: 0.55 }, plataformas: [IFOOD], contexto: CTX });
  const ifood = canais[1];
  close(ifood.lucro, ifood.preco - 0.55 * 1.05 - FIXO * 2.65 - ifood.preco * 0.302);
});

import { readFileSync } from 'node:fs';
const fonte = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('telas passam o preço do balcão (contas do mês em R$) para as contas do delivery', () => {
  const lote = fonte('src/screens/SimuladorLoteScreen.js');
  // Tour desktop final (067): a coluna "Mínimo" é o preço de lucro zero (calcPrecoMinimoDelivery).
  assert.match(lote, /calcPrecoMinimoDelivery\(\{[^}]*precoBalcao: prod\.precoVendaBalcao/);
  assert.match(lote, /calcPrecoMesmoLucroReais\(\{[^}]*precoBalcao: prod\.precoVendaBalcao/);
  const sim = fonte('src/screens/SimulacaoProdutoScreen.js');
  // Rodada 5 (H40): a janela usa simularPrecoNaPlataforma, que repassa o
  // precoBalcao às três contas (sugerido, mesmo lucro, lucro do preço digitado).
  assert.match(sim, /simularPrecoNaPlataforma\(\{[^}]*precoBalcao, plat/);
  assert.match(sim, /simularPrecoNaPlataforma\(\{[^}]*precoBalcao: precoBalcaoNum/);
  const precos = fonte('src/screens/DeliveryPrecosScreen.js');
  assert.equal((precos.match(/calcLucroDeliveryLiquido\(\{[^}]*precoBalcao: precoVenda/g) || []).length, 2);
  assert.match(precos, /calcSugestaoDeliveryCompleta\(\{[^}]*precoBalcao \}/);
  assert.match(precos, /calcPrecoMesmoLucroReais\(\{[^}]*lucroAlvoReais: 0[^}]*precoBalcao: precoVenda/);
  assert.match(fonte('src/screens/RelatorioSimplesScreen.js'), /precoBalcao: p\.precoVenda/);
  // Hub ("Quanto cobro") usa a função única, que já passa o preço do balcão
  assert.match(fonte('src/screens/DeliveryHubScreen.js'), /(calcPrecoMesmoLucroDoBalcao|dicaPrecoNaPlataforma)\(\{\s*precoBalcao: balcao/);
});
