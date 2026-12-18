/**
 * Auditoria 12/2026 — delivery e combos tiram as PERDAS do lucro, como o resto
 * do app (Home, Produtos, Relatório, Simulador: calcLucroPorVenda).
 *
 * O preço do delivery já cobrava custo × (1 + perdas) (calcularPrecoDelivery),
 * mas o lucro do delivery, o "lucro do balcão" que o "mesmo lucro" persegue,
 * o comparativo de canais e o card dos combos usavam só o custo. Resultado:
 * o delivery "sobrava" mais do que a conta do preço prometia.
 *
 * Cenário (o mesmo da Home / Entrada): custo R$ 0,68, perdas 5%, custos do
 * mês 61,05% das vendas, maquininha 3,5% (não entra no delivery), sem imposto
 * sobre a venda (MEI: DAS fixo), lucro 15% → balcão R$ 3,49.
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/deliveryPerdas.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  calcLucroDeliveryLiquido,
  calcLucroLiquidoBalcao,
  calcPrecoMesmoLucroReais,
  calcPrecoMesmoLucroDoBalcao,
  calcSugestaoDeliveryCompleta,
  calcTaxaMaximaPlataforma,
  montarCanaisComparativo,
  piorProdutoNoDelivery,
} from '../src/utils/deliveryPricing.js';
import { calcLucroPorVenda, calcLucroVendaDelivery, calcPrecoParaLucroReais } from '../src/utils/breakeven.js';
import { calcularPrecoBalcao, calcularPrecoCombo } from '../src/utils/precificacao.js';
import { calcLucroLiquidoCombo, calcMargemLiquidaCombo } from '../src/utils/comboPricing.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `esperado ${b}, obtido ${a}`);
const r2 = (v) => Math.round(v * 100) / 100;

const CUSTO = 0.68;
const CTX = { lucroPerc: 0.15, fixoPerc: 0.6105, impostoPerc: 0, variavelPerc: 0.035, margemSegurancaPerc: 0.05 };
const IFOOD = { id: 1, plataforma: 'iFood', taxa_plataforma: 27, comissao_app: 0, outros_perc: 0, desconto_promocao: 0, embalagem_extra: 0, taxa_entrega: 0, ativo: 1 };
const PROPRIO = { id: 2, plataforma: 'Site próprio', taxa_plataforma: 12, comissao_app: 0, outros_perc: 0, desconto_promocao: 0, embalagem_extra: 0, taxa_entrega: 0, ativo: 1 };

// Lucro de uma venda no balcão pela conta da Home (calcLucroPorVenda).
const lucroHome = (preco, custo = CUSTO) => calcLucroPorVenda({
  preco, custo, fixasPerc: CTX.fixoPerc, variaveisPerc: CTX.variavelPerc, perdasPerc: CTX.margemSegurancaPerc,
}).lucro;

test('cenário: balcão = 0,68 × 1,05 ÷ (1 − 0,6105 − 0,035 − 0,15) = R$ 3,49', () => {
  const b = calcularPrecoBalcao({ cmv: CUSTO, lucroPerc: 0.15, fixoPerc: CTX.fixoPerc, variavelPerc: CTX.variavelPerc, margemSegurancaPerc: 0.05 });
  assert.equal(r2(b.preco), 3.49);
});

test('lucro do balcão (alvo do "mesmo lucro") = o da Home: 3,49 − 0,714 − 3,49 × 0,6455 = R$ 0,5232 (antes 0,5572, sem perdas)', () => {
  const l = calcLucroLiquidoBalcao({ precoBalcao: 3.49, cmvBalcao: CUSTO, contexto: CTX });
  close(l, 0.523205);
  close(l, lucroHome(3.49));
  // sem perdas configuradas continua a conta de antes
  close(calcLucroLiquidoBalcao({ precoBalcao: 3.49, cmvBalcao: CUSTO, contexto: { ...CTX, margemSegurancaPerc: 0 } }), 0.557205);
});

test('lucro no iFood 27% a R$ 10,35: 10,35 − 0,68 × 1,05 − 10,35 × (0,6105 + 0,27) = R$ 0,5228 (antes 0,5568)', () => {
  const r = calcLucroDeliveryLiquido({ precoVenda: 10.35, cmv: CUSTO, plat: IFOOD, contexto: CTX });
  close(r.lucro, 0.522825);
  close(r.valorPerdas, 0.034);
  close(r.perdasPerc, 0.05);
  close(r.margem, 0.522825 / 10.35);
  // a mesma conta do helper compartilhado (balcão + comissão como variável% + R$ absolutos)
  close(r.lucro, calcLucroVendaDelivery({ preco: 10.35, custo: CUSTO, fixasPerc: 0.6105, variaveisPerc: 0.27, perdasPerc: 0.05 }).lucro);
  // as parcelas fecham no preço
  close(r.preco - r.cmv - r.valorPerdas - r.valorFixos - r.valorImposto - r.valorComissao - r.cupomR - r.freteR, r.lucro);
});

test('lucro no delivery tira cupom e frete em R$ além das perdas', () => {
  const plat = { ...IFOOD, desconto_promocao: 1, taxa_entrega: 0.5 };
  const r = calcLucroDeliveryLiquido({ precoVenda: 12, cmv: CUSTO, plat, contexto: CTX });
  close(r.lucro, 12 - 0.714 - 12 * 0.8805 - 1.5);
});

test('"mesmo lucro" no iFood: o preço rende exatamente o lucro do balcão, perdas incluídas', () => {
  // Bug 12/2026: as contas do mês entram no R$ que a unidade carrega no balcão
  // (3,49 × 61,05% = 2,1306), não como 61,05% do preço do delivery.
  // (0,714 + 2,1306 + 0,5232) ÷ (1 − 0,27) = R$ 4,61 (antes R$ 10,35)
  const igual = calcPrecoMesmoLucroDoBalcao({ precoBalcao: 3.49, cmvBalcao: CUSTO, plat: IFOOD, contexto: CTX });
  close(igual.lucroAlvo, 0.523205);
  close(igual.preco, (0.523205 + 0.714 + 3.49 * 0.6105) / 0.73);
  assert.equal(r2(igual.preco), 4.61);

  // com embalagem de delivery de R$ 0,30 (custo no delivery 0,98) o preço sobe: as perdas pesam sobre ela também
  const comEmb = calcPrecoMesmoLucroDoBalcao({ precoBalcao: 3.49, cmvBalcao: CUSTO, cmvDelivery: 0.98, plat: IFOOD, contexto: CTX });
  close(comEmb.preco, (0.523205 + 0.98 * 1.05 + 3.49 * 0.6105) / 0.73);
  assert.equal(r2(comEmb.preco), 5.05); // antes R$ 12,99 (fixo % do preço do delivery)
  const volta = calcLucroDeliveryLiquido({ precoVenda: comEmb.preco, cmv: 0.98, plat: IFOOD, contexto: CTX, precoBalcao: 3.49 });
  close(volta.lucro, comEmb.lucroAlvo);
});

test('preço mínimo (lucro 0) e taxa máxima usam a mesma conta com perdas', () => {
  const min = calcPrecoMesmoLucroReais({ cmv: CUSTO, lucroAlvoReais: 0, plat: IFOOD, contexto: CTX });
  close(min.preco, 0.714 / 0.1195);
  close(calcLucroDeliveryLiquido({ precoVenda: min.preco, cmv: CUSTO, plat: IFOOD, contexto: CTX }).lucro, 0);
  close(min.preco, calcPrecoParaLucroReais({ lucroReais: 0, custo: CUSTO, fixasPerc: 0.6105, variaveisPerc: 0.27, perdasPerc: 0.05 }));

  // a R$ 10,35 a comissão pode ir até (10,35 − 0,714 − 10,35 × 0,6105) / 10,35
  const tx = calcTaxaMaximaPlataforma({ precoVenda: 10.35, cmv: CUSTO, plat: IFOOD, contexto: CTX });
  close(tx, ((10.35 - 0.714 - 10.35 * 0.6105) / 10.35) * 100);
});

test('preço pela margem do Financeiro: no preço sugerido sobra exatamente 15% (antes sobrava mais que o prometido)', () => {
  // iFood 27%: 61,05% + 27% + 15% passa de 100% → nenhum preço fecha
  const ifood = calcSugestaoDeliveryCompleta({ cmv: CUSTO, plat: IFOOD, contexto: CTX });
  assert.equal(ifood.validacao.ok, false);

  // plataforma de 12%: 0,714 ÷ (1 − 0,6105 − 0,12 − 0,15) = R$ 5,97 (preço inalterado)
  const sug = calcSugestaoDeliveryCompleta({ cmv: CUSTO, plat: PROPRIO, contexto: CTX });
  close(sug.preco, 0.714 / 0.1195);
  const r = calcLucroDeliveryLiquido({ precoVenda: sug.preco, cmv: CUSTO, plat: PROPRIO, contexto: CTX });
  close(r.lucro, sug.preco * 0.15);
  close(r.margem, 0.15);
});

test('comparativo de canais: balcão com a conta da Home; iFood tira as perdas', () => {
  const { canais } = montarCanaisComparativo({
    item: { precoVenda: 3.49, custoUnitario: CUSTO },
    plataformas: [IFOOD],
    contexto: CTX,
  });
  close(canais[0].lucro, 0.523205);
  const ifood = canais[1];
  const esperado = calcLucroDeliveryLiquido({ precoVenda: ifood.preco, cmv: CUSTO, plat: IFOOD, contexto: CTX, precoBalcao: 3.49 }).lucro;
  close(ifood.lucro, esperado);
  // Bug 12/2026: contas do mês = R$ do balcão (3,49 × 61,05%), comissão % do preço do iFood.
  // A R$ 5,00: 5 − 0,714 − 2,1306 − 5 × 27% = R$ 0,8054 (antes −R$ 0,1165)
  close(ifood.lucro, ifood.preco - 0.714 - 3.49 * 0.6105 - ifood.preco * 0.27);
});

test('combo (2 brigadeiros, custo 1,36) a R$ 6,98: 6,98 − 1,428 − 6,98 × 0,6455 = R$ 1,0464 (antes 1,1144)', () => {
  close(calcLucroLiquidoCombo(6.98, 1.36, 0.6105, 0.035, 0.05), 1.04641);
  close(calcMargemLiquidaCombo(6.98, 1.36, 0.6105, 0.035, 0.05), 1.04641 / 6.98);
  // sem perdas (parâmetro omitido) continua a conta antiga
  close(calcLucroLiquidoCombo(6.98, 1.36, 0.6105, 0.035), 1.11441);

  // no preço sugerido do combo sobra exatamente o lucro desejado
  const sug = calcularPrecoCombo({ cmvCombo: 1.36, lucroPerc: 0.15, fixoPerc: 0.6105, variavelPerc: 0.035, margemSegurancaPerc: 0.05 });
  close(sug.preco, 1.428 / 0.2045);
  close(calcLucroLiquidoCombo(sug.preco, 1.36, 0.6105, 0.035, 0.05), sug.preco * 0.15);
  close(sug.composicao.lucroR, sug.preco * 0.15);
  close(sug.composicao.perdasR, 0.068);
  const c = sug.composicao;
  close(c.cmv + c.perdasR + c.custosAbsolutos + c.lucroR + c.fixoR + c.variavelR, sug.preco);
});

test('Relatório "Delivery vs Balcão": preço salvo em produto_preco_delivery + comissão da plataforma (delivery_config)', () => {
  const produtos = [
    { id: 10, nome: 'Brigadeiro', lucro: lucroHome(3.49), custoDelivery: CUSTO },
    { id: 11, nome: 'Beijinho', lucro: lucroHome(3.49), custoDelivery: CUSTO },
  ];
  const precosDelivery = [
    { produto_id: 10, plataforma_id: 1, preco_venda: 4.5 }, // iFood 27%: prejuízo
    { produto_id: 11, plataforma_id: 2, preco_venda: 4.5 }, // 12%: perde menos
    { produto_id: 11, plataforma_id: 99, preco_venda: 1 }, // plataforma inativa/apagada: ignora
  ];
  const pior = piorProdutoNoDelivery({ produtos, precosDelivery, plataformas: [IFOOD, PROPRIO], contexto: CTX });
  assert.equal(pior.produto, 'Brigadeiro');
  assert.equal(pior.plataforma, 'iFood');
  // 4,50 − 0,714 − 4,50 × (0,6105 + 0,27) = −0,17625 → (0,5232 + 0,1763) / 0,5232 = 134%
  close(pior.lucroDelivery, -0.17625);
  assert.equal(pior.diffPercent.toFixed(0), '134');

  // delivery que rende mais que o balcão não vira insight
  assert.equal(piorProdutoNoDelivery({
    produtos, precosDelivery: [{ produto_id: 10, plataforma_id: 2, preco_venda: 20 }], plataformas: [PROPRIO], contexto: CTX,
  }), null);
});

test('Relatório não lê mais colunas inexistentes (delivery_produtos.comissao_percent / preco_delivery)', () => {
  const src = readFileSync(new URL('../src/screens/RelatorioSimplesScreen.js', import.meta.url), 'utf8');
  assert.ok(!/\.comissao_percent\b/.test(src));
  assert.ok(!/\.preco_delivery\b/.test(src));
  // Rodada 6: delivery_produtos só é lido para o custo dos combos (SELECT *),
  // nunca para o insight do delivery.
  const leituras = src.match(/FROM delivery_produtos\b[^_]/g) || [];
  assert.ok(leituras.length <= 1);
  if (leituras.length) assert.ok(/custosDosCombos\(/.test(src));
  assert.ok(/FROM produto_preco_delivery/.test(src));
  assert.ok(/piorProdutoNoDelivery\(/.test(src));
});

test('telas do delivery passam as perdas para as contas', () => {
  const ler = (f) => readFileSync(new URL(`../src/screens/${f}`, import.meta.url), 'utf8');
  // Comparativo descartava margemSegurancaPerc ao copiar o contexto
  assert.ok(/margemSegurancaPerc: ctx\.margemSegurancaPerc/.test(ler('ComparativoCanaisScreen.js')));
  // Combos: todas as chamadas do lucro do combo levam as perdas
  const combos = ler('DeliveryCombosScreen.js');
  const chamadas = combos.split('\n').filter((l) => /calc(LucroLiquido|MargemLiquida)Combo\(/.test(l) && !/import|^\s*(\/\/|\*)/.test(l));
  assert.ok(chamadas.length >= 7);
  for (const c of chamadas) assert.ok(/contextoFin\.margemSegurancaPerc\)/.test(c), c);
  // Simulação / Visão Geral: lucro do balcão vem da função compartilhada (com perdas)
  // (a janela usa simularPrecoNaPlataforma, que chama calcLucroLiquidoBalcao
  // e calcLucroDeliveryLiquido: deliverySimulacaoJanela.test.mjs)
  for (const f of ['SimulacaoProdutoScreen.js', 'SimuladorLoteScreen.js']) {
    const s = ler(f);
    assert.ok(/calcLucroLiquidoBalcao\(|simularPrecoNaPlataforma\(/.test(s), f);
    assert.ok(!/precoBalcao \* \(contexto\.fixoPerc \+ contexto\.variavelPerc\)|precoVendaBalcao \* \(contexto\.fixoPerc \+ contexto\.variavelPerc\)/.test(s), f);
  }
  assert.ok(/simularPrecoNaPlataforma\(/.test(ler('SimulacaoProdutoScreen.js')));
});
