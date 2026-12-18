/**
 * Tour 10 (D13/F29/H22/L09/H17): uma régua só de "abaixo da meta" (preço
 * sugerido = teto no centavo; régua = a própria margem, folga só de ruído), lucro do mês igual na Home e nos Relatórios, custo
 * do combo igual em todas as telas.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { calcLucroPorVenda, calcLucroVendaDelivery, calcSobraMes, calcPrecoParaMargem, arredondarPrecoSugerido, abaixoDaMetaParaAviso } from '../src/utils/breakeven.js';
import { calcMarkup, calcPrecoSugerido } from '../src/utils/calculations.js';
import { pilhaDoPreco } from '../src/utils/onboardingV2.js';
import { isMargemBaixa } from '../src/utils/margemMeta.js';
import { custosDosCombos } from '../src/utils/combosCusto.js';
import { calcCustoTotalCombo, calcCustoComboDosItens } from '../src/utils/comboPricing.js';

const pc = { fixasPerc: 0.6105125, variaveisPerc: 0.021, perdasPerc: 0.05 };

test('Brigadeiro 3,27 (14,87%, sugerido 3,29) e Beijinho com a forminha 0,055 (sugerido 2,68): 2 centavos abaixo NÃO avisam (3,27 / 2,66); 3,26 / 2,65 avisam', () => {
  const brig = calcLucroPorVenda({ preco: 3.27, custo: 0.6845738, ...pc });
  const beij = calcLucroPorVenda({ preco: 2.66, custo: 0.5565788, ...pc });
  assert.equal(arredondarPrecoSugerido(calcPrecoParaMargem({ custo: 0.5565788, margem: 0.15, ...pc })), 2.68);
  assert.ok(Math.abs(brig.margem - 0.14867) < 1e-4);
  assert.equal(isMargemBaixa(brig.margemParaMeta, 0.15), false);
  assert.equal(isMargemBaixa(beij.margemParaMeta, 0.15), false);
  assert.equal(isMargemBaixa(calcLucroPorVenda({ preco: 3.26, custo: 0.6845738, ...pc }).margemParaMeta, 0.15), true);
  assert.equal(isMargemBaixa(calcLucroPorVenda({ preco: 2.65, custo: 0.5565788, ...pc }).margemParaMeta, 0.15), true);
});

test('preço sugerido = teto no centavo; aviso só MAIS de 2 centavos abaixo dele (régua = abaixoDaMetaParaAviso)', () => {
  const custo = 0.6845738;
  const exato = custo * 1.05 / (1 - 0.15 - pc.fixasPerc - pc.variaveisPerc); // 3,2899...
  const gravado = arredondarPrecoSugerido(exato);
  assert.equal(gravado, 3.29);
  assert.equal(isMargemBaixa(calcLucroPorVenda({ preco: gravado, custo, ...pc }).margemParaMeta, 0.15), false);
  assert.equal(isMargemBaixa(calcLucroPorVenda({ preco: 3.27, custo, ...pc }).margemParaMeta, 0.15), false, '2 centavos abaixo: tolera');
  assert.equal(isMargemBaixa(calcLucroPorVenda({ preco: 3.26, custo, ...pc }).margemParaMeta, 0.15), true, '3 centavos abaixo: avisa');
  // Varredura: qualquer custo, qualquer conta.
  for (let c = 0.1; c < 30; c += 0.0137) {
    for (const f of [0.2, 0.4, 0.6105125]) {
      const p2 = { fixasPerc: f, variaveisPerc: 0.021, perdasPerc: 0.05 };
      const ex = calcPrecoParaMargem({ custo: c, margem: 0.15, ...p2 });
      const sug = arredondarPrecoSugerido(ex);
      assert.ok(sug >= ex - 1e-6 && sug < ex + 0.01, `teto: ${ex} → ${sug}`);
      assert.equal(isMargemBaixa(calcLucroPorVenda({ preco: sug, custo: c, ...p2 }).margemParaMeta, 0.15), false, `sugerido ${sug} (custo ${c})`);
      for (const d of [1, 2, 3]) {
        const abaixo = Math.round(sug * 100 - d) / 100;
        const avisa = isMargemBaixa(calcLucroPorVenda({ preco: abaixo, custo: c, ...p2 }).margemParaMeta, 0.15);
        assert.equal(avisa, d > 2, `${abaixo} vs sugerido ${sug}`);
        assert.equal(abaixoDaMetaParaAviso(abaixo, sug), avisa, 'a função e a margem dizem o mesmo');
      }
    }
  }
});

test('teto sem ruído de ponto flutuante', () => {
  assert.equal(arredondarPrecoSugerido(3.27), 3.27);
  assert.equal(arredondarPrecoSugerido(3.2700000001), 3.27);
  assert.equal(arredondarPrecoSugerido(0.1 + 0.2), 0.3);
  assert.equal(arredondarPrecoSugerido(3.2659), 3.27);
  assert.equal(arredondarPrecoSugerido(2.6508), 2.66);
  assert.equal(arredondarPrecoSugerido(0), 0);
  assert.equal(arredondarPrecoSugerido(null), 0);
});

test('Entrada × ficha × régua: o MESMO preço (Brigadeiro 3,27; Beijinho 2,66, não 2,65)', () => {
  const ref = (receita) => ({
    nicho: 'confeitaria', produto: 'X', receita,
    salario: 2000, contas: { aluguel: 0, energia: 120, agua: 40, gas: 120, internet: 80 },
    mei: true, das: 82.05, faturamento: 4000, impostoPerc: 0,
    pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }, taxaCartao: 0.021,
    perdasProducao: 0.05, perdasDepois: 0, perdas: 0.05, lucro: 0.15,
  });
  const ing = (nome, q, porKg) => ({ nome, quantidade: q, unidade: 'g', precoCompra: porKg, qtdCompra: 1, unidadeCompra: 'kg' });
  const forminha = { nome: 'Forminha nº 5', preco: 5, quantidade: 100 };
  const brig = ref({ rende: 21, ingredientes: [ing('Leite condensado', 395, 18.99), ing('Chocolate em pó', 40, 50), ing('Manteiga', 15, 56), ing('Chocolate granulado', 80, 36)], embalagem: forminha });
  // Beijinho: ingredientes R$ 0,5015788 por unidade (o da conta +onb29) + forminha 0,05.
  const beij = ref({ rende: 1, ingredientes: [ing('Ingredientes', 1000, 0.5015788)], embalagem: forminha });
  for (const [e, esperado] of [[brig, 3.27], [beij, 2.66]]) {
    const pilha = pilhaDoPreco(e);
    assert.equal(pilha.preco, esperado);
    // Ficha do produto (ProdutoFormScreen): teto de calcPrecoSugerido com o markup do Financeiro.
    const markup = calcMarkup(pilha.percentuais.fixas, pilha.percentuais.taxas, 0.15);
    assert.equal(arredondarPrecoSugerido(calcPrecoSugerido(pilha.custo, markup, 0.05)), pilha.preco);
    // Régua (Home, sino, Margem em risco, Relatórios): no preço da Entrada, na meta.
    const v = calcLucroPorVenda({ preco: pilha.preco, custo: pilha.custo, fixasPerc: pilha.percentuais.fixas, variaveisPerc: pilha.percentuais.taxas, perdasPerc: 0.05 });
    assert.equal(isMargemBaixa(v.margemParaMeta, 0.15), false);
    assert.ok(v.margem >= 0.15);
  }
  // Beijinho gravado a 2,65 (sugerido 2,66): 1 centavo abaixo, tolera; 2,63 avisa.
  assert.equal(isMargemBaixa(calcLucroPorVenda({ preco: 2.65, custo: 0.5515788, ...pc }).margemParaMeta, 0.15), false);
  assert.equal(isMargemBaixa(calcLucroPorVenda({ preco: 2.63, custo: 0.5515788, ...pc }).margemParaMeta, 0.15), true);
  assert.equal(abaixoDaMetaParaAviso(2.65, 2.66), false);
  assert.equal(abaixoDaMetaParaAviso(2.64, 2.66), false);
  assert.equal(abaixoDaMetaParaAviso(2.63, 2.66), true);
  assert.equal(abaixoDaMetaParaAviso(2.63, 0), false);
});

test('delivery mantém a folga de meio centavo no preço (depois dos custos em R$)', () => {
  const d = calcLucroVendaDelivery({ preco: 4, custo: 1, ...pc, custosAbsolutos: 0 });
  const pM = 4.005;
  const esperado = (pM - 1 * 1.05 - pM * (pc.fixasPerc + pc.variaveisPerc)) / pM;
  assert.ok(Math.abs(d.margemParaMeta - esperado) < 1e-12);
  const comCupom = calcLucroVendaDelivery({ preco: 4, custo: 1, ...pc, custosAbsolutos: 0.5 });
  assert.ok(Math.abs(comCupom.margemParaMeta - (esperado - 0.5 / pM)) < 1e-12);
});

test('lucro do mês: 4.000 de vendas na margem real (14,8%) = R$ 593, não 600', () => {
  // Brigadeiro + Beijinho: CMV = Σcusto / Σpreço
  const cmv = (0.6845738 + 0.5565788) / (3.27 + 2.65);
  const { sobra } = calcSobraMes({ faturamento: 4000, fixas: 4000 * pc.fixasPerc, variaveisPerc: pc.variaveisPerc, cmvPerc: cmv, perdasPerc: 0.05, temProdutos: true });
  assert.equal(Math.round(sobra), 593);
});

test('custo do combo: mesmo valor na tela de Combos, nos Relatórios e no Delivery', () => {
  const brig = 0.6845738; const beij = 0.5565788;
  const tela = calcCustoTotalCombo([{ custoUnit: brig, quantidade: 2 }, { custoUnit: beij, quantidade: 1 }]);
  const [rel] = custosDosCombos({
    produtos: [{ id: 1, custoUnitario: brig }, { id: 2, custoUnitario: beij }],
    combos: [{ id: 9, nome: 'Kit', preco_venda: 9.28 }],
    comboItens: [{ combo_id: 9, tipo: 'produto', item_id: 1, quantidade: 2 }, { combo_id: 9, tipo: 'produto', item_id: 2, quantidade: 1 }],
  });
  const deliv = calcCustoComboDosItens({ itens: [{ tipo: 'produto', item_id: 1, quantidade: 2 }, { tipo: 'produto', item_id: 2, quantidade: 1 }], custoProdutoPorId: { 1: brig, 2: beij } });
  assert.equal(tela, 1.93);
  assert.equal(rel.custoUnitario, tela);
  assert.equal(deliv, tela);
});

test('"Como calculamos" da ficha mostra o mesmo preço (teto) e a composição fecha nele', async () => {
  const { calcularPrecoBalcao, precoBalcaoNoCentavo } = await import('../src/utils/precificacao.js');
  const r = precoBalcaoNoCentavo(calcularPrecoBalcao({ cmv: 0.5515788, lucroPerc: 0.15, fixoPerc: pc.fixasPerc, variavelPerc: pc.variaveisPerc, margemSegurancaPerc: 0.05 }));
  assert.equal(r.preco, 2.66);
  const c = r.composicao;
  assert.ok(Math.abs(c.cmv + c.perdasR + c.lucroR + c.fixoR + c.variavelR - 2.66) < 1e-9);
  assert.ok(c.lucroR >= 2.66 * 0.15);
});
