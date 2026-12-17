/**
 * Rodada de UX de 17/12/2026: pagamento em Pix + cartão (taxa média) e perdas
 * em 2 partes (na produção = fator de segurança; depois de pronto = perda),
 * combinadas em configuracao.margem_seguranca. Números de referência do SPEC
 * (Brigadeiro): 100% cartão a 3,5% → R$ 3,49; 60% cartão (2,1%) → R$ 3,27.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  pilhaDoPreco, montarFinanceiro, custoUnitario, itensDaReceita, planejarFinanceiro,
  taxaEfetiva, combinarPerdas, taxaDoEstado, perdasDoEstado, financeiroParaEstado,
} from '../src/utils/onboardingV2.js';
import { buildPricingConfig, calcPrecoSugerido } from '../src/utils/calculations.js';
import { partesConferidas, partesParaGuardar } from '../src/utils/ajustesPreco.js';

const quase = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

/** Brigadeiro do SPEC: preços por kg, rende 21, forminha R$ 0,05. */
function brigadeiro(extra = {}) {
  const ing = (nome, q, porKg) => ({ nome, quantidade: q, unidade: 'g', precoCompra: porKg, qtdCompra: 1, unidadeCompra: 'kg' });
  return {
    nicho: 'confeitaria', produto: 'Brigadeiro',
    receita: {
      rende: 21,
      ingredientes: [
        ing('Leite condensado', 395, 18.99),
        ing('Chocolate em pó', 40, 50),
        ing('Manteiga', 15, 56),
        ing('Chocolate granulado', 80, 36),
      ],
      embalagem: { nome: 'Forminha nº 5', preco: 5, quantidade: 100 },
    },
    salario: 2000,
    contas: { aluguel: 0, energia: 120, agua: 40, gas: 120, internet: 80 },
    mei: true, das: 82.05,
    faturamento: 4000,
    impostoPerc: 0,
    lucro: 0.15,
    ...extra,
  };
}

/** Preço pelo caminho do resto do app: linhas do Financeiro → buildPricingConfig. */
function precoDoApp(estado) {
  const fin = montarFinanceiro(estado);
  const cfg = buildPricingConfig({
    cfgs: [fin.configuracao],
    fixas: fin.despesasFixas,
    vars: fin.despesasVariaveis,
    fat: Array.from({ length: 12 }, () => ({ valor: fin.faturamentoMensal })),
  });
  const cu = custoUnitario(estado);
  return { preco: calcPrecoSugerido(cu.ingredientes + cu.embalagem, cfg.markup, cfg.margemSeguranca), cfg, fin };
}

const partes = (p) => Object.fromEntries(p.camadas.map((c) => [c.chave, c.valor]));
const somaCentavos = (p) => p.camadas.reduce((a, c) => a + Math.round(c.valor * 100), 0);

test('taxaEfetiva: %cartão × taxa do cartão + resto × taxa do Pix', () => {
  quase(taxaEfetiva({ cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }), 0.021);
  quase(taxaEfetiva({ cartao: 1, taxaCartao: 0.035, taxaPix: 0 }), 0.035);
  quase(taxaEfetiva({ cartao: 0, taxaCartao: 0.035, taxaPix: 0.01 }), 0.01);
  quase(taxaEfetiva({ cartao: 0.5, taxaCartao: 0.04, taxaPix: 0.01 }), 0.025);
  quase(taxaEfetiva({ cartao: 60, taxaCartao: 3.5, taxaPix: 0 }), 0.021, 1e-12); // pontos percentuais
  quase(taxaEfetiva({ cartao: 1.5, taxaCartao: 0.035 }), 0.035 * 0.015, 1e-9); // 1,5% → fração
  quase(taxaEfetiva(null), 0);
});

test('combinarPerdas: (1 + produção)(1 + depois) − 1', () => {
  quase(combinarPerdas(0.05, 0), 0.05);
  quase(combinarPerdas(0, 0.05), 0.05);
  quase(combinarPerdas(0.05, 0.05), 0.1025);
  quase(combinarPerdas(0.1, 0.05), 0.155);
  quase(combinarPerdas(0, 0), 0);
  quase(combinarPerdas(null, undefined), 0);
});

test('referência do SPEC: 100% cartão a 3,5% → R$ 3,49', () => {
  const e = brigadeiro({ pagamento: { cartao: 1, taxaCartao: 0.035, taxaPix: 0 }, taxaCartao: 0.035, perdasProducao: 0.05, perdasDepois: 0, perdas: 0.05 });
  const p = pilhaDoPreco(e);
  assert.equal(p.preco, 3.49);
  quase(p.precoExato, precoDoApp(e).preco);
  // Igual ao jeito antigo (uma taxa e um valor de perdas).
  const antigo = pilhaDoPreco(brigadeiro({ taxaCartao: 0.035, perdas: 0.05 }));
  quase(p.precoExato, antigo.precoExato);
});

test('referência do SPEC: 60% cartão (2,1%) → R$ 3,27 e as partes somam exato', () => {
  const e = brigadeiro({ pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }, taxaCartao: 0.021, perdasProducao: 0.05, perdasDepois: 0, perdas: 0.05 });
  const p = pilhaDoPreco(e);
  assert.equal(p.preco, 3.27);
  quase(p.precoExato, precoDoApp(e).preco);
  assert.deepEqual(partes(p), { ingredientes: 0.63, embalagem: 0.05, salario: 1.64, contas: 0.36, impostos_taxas: 0.07, perdas: 0.03, lucro: 0.49 });
  assert.equal(somaCentavos(p), 327);
  // O que vai para o Financeiro: a taxa média e as perdas combinadas.
  const { fin, cfg } = precoDoApp(e);
  assert.deepEqual(fin.despesasVariaveis, [{ descricao: 'Taxa da maquininha', percentual: 0.021 }]);
  quase(fin.configuracao.margem_seguranca, 0.05);
  quase(cfg.despVarPerc, 0.021);
});

test('a taxa média vem das partes mesmo se o total antigo ficou desatualizado no estado', () => {
  const e = brigadeiro({ pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }, taxaCartao: 0.035, perdas: 0.05 });
  quase(taxaDoEstado(e), 0.021);
  assert.equal(pilhaDoPreco(e).preco, 3.27);
});

test('perdas em 2 partes: custo efetivo = custo × (1 + produção) × (1 + depois)', () => {
  const e = brigadeiro({ taxaCartao: 0.021, perdasProducao: 0.05, perdasDepois: 0.05 });
  quase(perdasDoEstado(e), 0.1025);
  const p = pilhaDoPreco(e);
  const { preco, fin, cfg } = precoDoApp(e);
  quase(fin.configuracao.margem_seguranca, 0.1025);
  quase(p.precoExato, preco);
  // Mesma coisa que aplicar as duas perdas uma depois da outra no custo.
  const cu = custoUnitario(e);
  const custo = cu.ingredientes + cu.embalagem;
  quase(p.precoExato, custo * 1.05 * 1.05 * cfg.markup, 1e-12);
  // Lucro: o que sobra do preço depois de custo efetivo, fixas e taxas = 15%.
  const sobra = p.precoExato - custo * 1.05 * 1.05 - p.precoExato * (cfg.despFixasPerc + cfg.despVarPerc);
  quase(sobra / p.precoExato, 0.15, 1e-9);
  assert.equal(somaCentavos(p), Math.round(p.preco * 100));
});

test('embalagem: quantas por unidade e outra embalagem entram no custo', () => {
  const base = brigadeiro({ taxaCartao: 0.021, perdas: 0.05 });
  quase(custoUnitario(base).embalagem, 0.05);
  const duas = { ...base, receita: { ...base.receita, embalagem: { ...base.receita.embalagem, porUnidade: 2 } } };
  quase(custoUnitario(duas).embalagem, 0.10);
  const outra = { ...base, receita: { ...base.receita, outrasEmbalagens: [{ nome: 'Caixinha', preco: 30, quantidade: 50 }] } };
  quase(custoUnitario(outra).embalagem, 0.05 + 0.6);
  const itens = itensDaReceita(outra).filter((i) => i.emb);
  assert.deepEqual(itens.map((i) => [i.nome, i.q]), [['Forminha nº 5', 1], ['Caixinha', 1]]);
  assert.equal(itensDaReceita(duas).find((i) => i.emb).q, 2);
  // A receita inteira (o que vai para salvarPrecoMontado) leva as embalagens de todas as unidades.
  quase(custoUnitario(duas).custoReceita, custoUnitario(base).custoReceita + 0.05 * 21);
});

test('planejarFinanceiro grava a taxa média e as perdas combinadas', () => {
  const e = brigadeiro({ pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }, taxaCartao: 0.021, perdasProducao: 0.05, perdasDepois: 0.05, perdas: 0.1025 });
  const atuais = { cfgs: [{ id: 1, lucro_desejado: 0.15, margem_seguranca: 0 }], fat: [], fixas: [], vars: [{ id: 7, descricao: 'Taxa da maquininha', percentual: 0.035 }] };
  const { final } = planejarFinanceiro(atuais, e, { sobrescrever: true });
  quase(final.vars[0].percentual, 0.021);
  quase(final.cfgs[0].margem_seguranca, 0.1025);
  // Relido do banco e conferido com as partes guardadas: as partes voltam.
  const fin = financeiroParaEstado({ despesasFixas: final.fixas, despesasVariaveis: final.vars, faturamentoMensal: final.fat, configuracao: final.cfgs });
  const guardado = partesParaGuardar({ ...e, local: 'casa', _ui: { cnpj: 'mei' } });
  const p = partesConferidas(guardado, fin);
  assert.deepEqual(p.pagamento, { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 });
  assert.equal(p.perdasProducao, 0.05);
  assert.equal(p.perdasDepois, 0.05);
  assert.equal(p.local, 'casa');
});

test('partesConferidas: partes que não batem com o total são refeitas pelo total', () => {
  const guardado = { pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }, perdas: { producao: 0.05, depois: 0.05 } };
  // O total mudou no Financeiro (4% e 8%): o total manda.
  const p = partesConferidas(guardado, { taxaCartao: 0.04, perdas: 0.08 });
  assert.deepEqual(p.pagamento, { cartao: 1, taxaCartao: 0.04, taxaPix: 0 });
  assert.equal(p.perdasProducao, 0.08);
  assert.equal(p.perdasDepois, 0);
  // Sem nada guardado: Pix sem taxa (0%) = tudo no Pix.
  assert.deepEqual(partesConferidas(null, { taxaCartao: 0 }).pagamento, { cartao: 0, taxaCartao: 0.035, taxaPix: 0 });
  assert.equal(partesConferidas(null, { taxaCartao: null }).pagamento, null);
  assert.equal(partesConferidas(null, {}).perdasProducao, null);
  // Regime: MEI e empresa vêm do Financeiro; "sem CNPJ" só das partes.
  assert.equal(partesConferidas(null, { mei: true }).regime, 'mei');
  assert.equal(partesConferidas(null, { impostoPerc: 0.06 }).regime, 'empresa');
  assert.equal(partesConferidas({ regime: 'nenhum' }, { impostoPerc: null }).regime, 'nenhum');
  assert.equal(partesConferidas({ local: 'lua' }, {}).local, null);
});
