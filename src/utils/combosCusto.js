/**
 * Custo de cada combo a partir dos cadastros (rodada 6, H16/H17).
 *
 * O Erick perguntou se os combos entram no Delivery, nos Relatórios, nas
 * Fichas técnicas e no Ranking. Ranking e Relatórios precisam da MESMA conta
 * de custo do combo; antes ela vivia só dentro de MatrizBCGScreen. Puro,
 * testado em __tests__/combosCusto.test.mjs.
 *
 * Itens de combo (delivery_combo_itens): { combo_id, tipo, item_id, quantidade }
 *   tipo: 'produto' | 'delivery_produto' | 'materia_prima' | 'embalagem' | 'preparo' | 'adicional'
 * O custo de 1 unidade nativa de cada tipo sai de resolveCustoUnitarioItemCombo
 * (comboPricing.js), igual às telas de Combos e Delivery. Quantidade vazia = 1.
 */
import { resolveCustoUnitarioItemCombo, arredondarCentavos } from './comboPricing';
import { calcLucroVendaConfig } from './breakeven';

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function porId(rows) {
  const m = {};
  (rows || []).forEach((r) => { if (r && r.id != null) m[r.id] = r; });
  return m;
}

/**
 * @param {object} p
 * @param {Array} p.produtos            produtos já com `custoUnitario` (custo de 1 unidade vendida)
 * @param {Array} p.combos              delivery_combos
 * @param {Array} p.comboItens          delivery_combo_itens
 * @param {Array} [p.embalagens]        { id, preco_unitario }
 * @param {Array} [p.materias]          { id, preco_por_kg, unidade_medida }
 * @param {Array} [p.preparos]          { id, custo_por_kg, unidade_medida }
 * @param {Array} [p.deliveryProdutos]  delivery_produtos
 * @param {Array} [p.deliveryProdutoItens] delivery_produto_itens
 * @param {Array} [p.adicionais]        { id, custo }
 * @returns {Array<{ combo, itens, custoUnitario: number, precoVenda: number }>}
 */
export function custosDosCombos({
  produtos, combos, comboItens, embalagens, materias, preparos,
  deliveryProdutos, deliveryProdutoItens, adicionais,
} = {}) {
  const prodMap = porId(produtos);
  const embMap = porId(embalagens);
  const mpMap = porId(materias);
  const prepMap = porId(preparos);
  const addMap = porId(adicionais);

  const custoItem = (item, dpMap) => {
    const qt = num(item.quantidade) || 1;
    if (item.tipo === 'adicional') {
      const add = addMap[item.item_id];
      return add ? num(add.custo) * qt : 0;
    }
    let dados = null;
    if (item.tipo === 'produto') dados = prodMap[item.item_id];
    else if (item.tipo === 'delivery_produto') dados = dpMap[item.item_id];
    else if (item.tipo === 'materia_prima') dados = mpMap[item.item_id];
    else if (item.tipo === 'embalagem') dados = embMap[item.item_id];
    else if (item.tipo === 'preparo') dados = prepMap[item.item_id];
    return dados ? num(resolveCustoUnitarioItemCombo(item.tipo, dados).custo) * qt : 0;
  };

  // Produto de delivery = soma dos itens dele (produto base + extras).
  const dpItens = {};
  (deliveryProdutoItens || []).forEach((i) => { (dpItens[i.delivery_produto_id] = dpItens[i.delivery_produto_id] || []).push(i); });
  const dpMap = {};
  (deliveryProdutos || []).forEach((dp) => {
    dpMap[dp.id] = { custoUnitario: (dpItens[dp.id] || []).reduce((a, it) => a + custoItem(it, {}), 0) };
  });

  const itensPorCombo = {};
  (comboItens || []).forEach((ci) => { (itensPorCombo[ci.combo_id] = itensPorCombo[ci.combo_id] || []).push(ci); });

  return (combos || []).map((combo) => {
    const itens = itensPorCombo[combo.id] || [];
    // Tour 10 (H17/H28/L09c): cada linha em centavos, a MESMA conta da tela de
    // Combos (calcCustoTotalCombo) — antes o lucro saía R$ 1,40 aqui e R$ 1,39 lá.
    const custoUnitario = arredondarCentavos(itens.reduce((a, it) => a + arredondarCentavos(custoItem(it, dpMap)), 0));
    return { combo, itens, custoUnitario, precoVenda: num(combo.preco_venda) };
  });
}

/**
 * Combos no formato das linhas de produto do Relatório ("Preço de cada
 * produto", melhores, atenção): só os que têm preço e algum item. O lucro é
 * a mesma conta dos produtos (calcLucroVendaConfig: perdas, contas do mês e
 * custos por venda). `id` = 'combo-<id>' para não colidir com produtos.
 * @param {Array} custos   saída de custosDosCombos
 * @param {object} pricingConfig  buildPricingConfig(...)
 */
export function combosComoLinhasRelatorio(custos, pricingConfig) {
  const pc = pricingConfig || {};
  return (custos || [])
    .filter((c) => c.precoVenda > 0 && (c.itens || []).length > 0)
    .map(({ combo, custoUnitario, precoVenda }) => {
      const venda = calcLucroVendaConfig(precoVenda, custoUnitario, pc);
      return {
        id: `combo-${combo.id}`,
        comboId: combo.id,
        isCombo: true,
        nome: `${combo.nome} (combo)`,
        categoria_id: null,
        custoUn: custoUnitario,
        precoVenda,
        lucro: venda.lucro,
        margem: venda.margem,
        margemParaMeta: venda.margemParaMeta,
        margemReais: venda.lucro,
        despFixasVal: precoVenda * num(pc.despFixasPerc),
        despVarVal: precoVenda * num(pc.despVarPerc),
        perdasVal: custoUnitario * num(pc.margemSeguranca),
        precoSugerido: null,
      };
    });
}
