/**
 * Testes — lógica do novo onboarding (src/utils/onboardingV2.js).
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/onboardingV2.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  FASES, entenderPedido, valoresPadrao, custoUnitario, pilhaDoPreco, montarFinanceiro, itensDaReceita, NICHOS, financeiroParaEstado,
} from '../src/utils/onboardingV2.js';
import { buildPricingConfig, calcPrecoSugerido } from '../src/utils/calculations.js';
import { acharReceita } from '../src/utils/montarReceita.js';
import { RECEITAS_SUGERIDAS } from '../src/data/receitasSugeridas.js';
import { getMarketPriceInfo } from '../src/data/marketPrices.js';
import { SALARIO_MINIMO_VIGENTE } from '../src/config/financeiro.js';

const quase = (a, b, tol = 0.005, msg) => assert.ok(Math.abs(a - b) <= tol, msg || `${a} ≠ ${b}`);
const somaCamadas = (p) => Math.round(p.camadas.reduce((a, c) => a + c.valor, 0) * 100) / 100;

// ── estado do caso fixo do plano ─────────────────────────────────────────
/** Receita da biblioteca com o preço de mercado na embalagem de compra (ex.: R$ 7,50 a lata de 395 g). */
function receitaDaBiblioteca(nome) {
  const r = acharReceita(nome, RECEITAS_SUGERIDAS);
  const ingredientes = r.ingredientes.map(([n, q, un]) => {
    const info = getMarketPriceInfo(n);
    return {
      nome: n, quantidade: q, unidade: un,
      precoCompra: info ? info.valor : null,
      qtdCompra: info ? info.qty : null,
      unidadeCompra: info ? (info.unit === 'un' ? 'un' : un === 'ml' ? 'ml' : 'g') : null,
      fonte: 'mercado',
    };
  });
  return { r, receita: { rende: r.rende, ingredientes, embalagem: r.embalagem ? { nome: r.embalagem[0], preco: r.embalagem[1], quantidade: 1 } : null } };
}

function casoFixo() {
  const { receita } = receitaDaBiblioteca('brigadeiro');
  const v = valoresPadrao('confeitaria');
  return {
    pedido: 'brigadeiro de 25 g', nicho: 'confeitaria', produto: 'Brigadeiro', receita,
    salario: 2000, contas: { ...v.contas }, mei: true, das: v.das,
    faturamento: v.faturamentoSugerido, taxaCartao: 0.035, impostoPerc: 0, perdas: 0.05, lucro: 0.15,
  };
}

// ── FASES / valoresPadrao ────────────────────────────────────────────────
test('FASES: 5 fases na ordem do plano', () => {
  assert.deepEqual(FASES.map((f) => f.chave), ['receita', 'salario', 'contas', 'vendas', 'lucro']);
  for (const f of FASES) { assert.ok(f.titulo); assert.ok(Array.isArray(f.passos) && f.passos.length > 0); }
});

test('valoresPadrao: contas do ramo, aluguel 0, salário mínimo, DAS e opções', () => {
  const v = valoresPadrao('confeitaria');
  assert.equal(v.contas.aluguel, 0);
  for (const k of ['energia', 'agua', 'gas', 'internet']) assert.ok(v.contas[k] > 0, k);
  assert.deepEqual(v.salarioOpcoes, [1000, SALARIO_MINIMO_VIGENTE, 2000, 3000]);
  assert.equal(v.das, 82.05);
  assert.equal(v.taxaCartao, 0.035);
  assert.equal(v.impostoSimples, 0.06);
  assert.deepEqual(v.perdasOpcoes, [0, 0.05, 0.10]);
  assert.deepEqual(v.lucroOpcoes, [0.10, 0.15, 0.20, 0.30]);
  assert.ok(v.faturamentoOpcoes.includes(v.faturamentoSugerido));
  for (const n of NICHOS) assert.equal(valoresPadrao(n).nicho, n);
  assert.equal(valoresPadrao(null).nicho, 'geral');
  assert.equal(valoresPadrao('Confeitaria artesanal').nicho, 'confeitaria', 'segmento livre');
  assert.equal(valoresPadrao('marmitas').contas.gas > valoresPadrao('confeitaria').contas.gas, true);
});

// ── entenderPedido ───────────────────────────────────────────────────────
test('entenderPedido: exemplos da entrada', () => {
  assert.deepEqual(entenderPedido('brigadeiro gourmet de 25 g'), { produto: 'Brigadeiro gourmet', nicho: 'confeitaria', porcao: { valor: 25, unidade: 'g' } });
  assert.deepEqual(entenderPedido('marmita fitness 400g'), { produto: 'Marmita fitness', nicho: 'marmitas', porcao: { valor: 400, unidade: 'g' } });
  assert.deepEqual(entenderPedido('açaí 500 ml com 3 acompanhamentos'), { produto: 'Açaí 500 ml com 3 acompanhamentos', nicho: 'acai_sorvete', porcao: { valor: 500, unidade: 'ml' } });
  assert.deepEqual(entenderPedido('cento de coxinha'), { produto: 'Cento de coxinha', nicho: 'salgados', porcao: { valor: 100, unidade: 'un' } });
  assert.deepEqual(entenderPedido('bolo de pote'), { produto: 'Bolo de pote', nicho: 'confeitaria', porcao: null });
});

test('entenderPedido: frase, kg, litros, dúzia, vazio e ramo desconhecido', () => {
  assert.deepEqual(entenderPedido('Eu vendo brigadeiro de 20 gramas.'), { produto: 'Brigadeiro', nicho: 'confeitaria', porcao: { valor: 20, unidade: 'g' } });
  assert.deepEqual(entenderPedido('bolo de 1,5 kg').porcao, { valor: 1500, unidade: 'g' });
  assert.equal(entenderPedido('bolo de 1,5 kg').produto, 'Bolo de 1,5 kg');
  assert.deepEqual(entenderPedido('suco de laranja 2 litros').porcao, { valor: 2000, unidade: 'ml' });
  assert.equal(entenderPedido('suco de laranja 2 litros').nicho, 'bebidas');
  assert.deepEqual(entenderPedido('dúzia de pão de mel').porcao, { valor: 12, unidade: 'un' });
  assert.equal(entenderPedido('dúzia de pão de mel').nicho, 'confeitaria');
  assert.deepEqual(entenderPedido(''), { produto: '', nicho: null, porcao: null });
  assert.equal(entenderPedido('artesanato em feltro').nicho, null);
  // A receita da biblioteca casa com o nome limpo.
  assert.equal(acharReceita(entenderPedido('açaí 500 ml com 3 acompanhamentos').produto, RECEITAS_SUGERIDAS).id, 'acai_500');
  assert.equal(acharReceita(entenderPedido('cento de coxinha').produto, RECEITAS_SUGERIDAS).id, 'coxinha_cento');
});

test('entenderPedido: e-mail e telefone não vão para o nome (o nome pode ir para a IA)', () => {
  const r = entenderPedido('bolo de cenoura maria@ex.com (11) 98888-7777');
  assert.equal(r.produto, 'Bolo de cenoura');
});

// ── custo ────────────────────────────────────────────────────────────────
test('custoUnitario: preço da compra vira preço por kg; embalagem 1 por unidade', () => {
  const estado = { receita: { rende: 10, ingredientes: [
    { nome: 'Leite condensado', quantidade: 395, unidade: 'g', precoCompra: 7.5, qtdCompra: 395, unidadeCompra: 'g' },
    { nome: 'Leite integral', quantidade: 200, unidade: 'ml', precoCompra: 5, qtdCompra: 1, unidadeCompra: 'L' },
    { nome: 'Ovos', quantidade: 4, unidade: 'un', precoCompra: 12, qtdCompra: 12, unidadeCompra: 'un' },
    { nome: 'Farinha', quantidade: 500, unidade: 'g', precoCompra: 6, qtdCompra: 1, unidadeCompra: 'kg' },
  ], embalagem: { nome: 'Pote', preco: 45, quantidade: 50 } } };
  const c = custoUnitario(estado);
  // 7,50 + 1,00 + 4,00 + 3,00 = 15,50 a receita → 1,55 por unidade
  quase(c.ingredientes, 1.55, 1e-9);
  quase(c.embalagem, 0.9, 1e-9);
  quase(c.custoReceita, 15.5 + 9, 1e-9);
});

test('custoUnitario: unidade x peso não converte (sem preço + aviso, nunca 1000×)', () => {
  const estado = { receita: { rende: 1, ingredientes: [
    { nome: 'Ovos', quantidade: 2, unidade: 'un', precoCompra: 20, qtdCompra: 1, unidadeCompra: 'kg' },
    { nome: 'Açúcar', quantidade: 100, unidade: 'g', precoCompra: 5, qtdCompra: 1, unidadeCompra: 'kg' },
    { nome: 'Baunilha', quantidade: 5, unidade: 'ml', precoCompra: null },
  ] } };
  const c = custoUnitario(estado);
  quase(c.ingredientes, 0.5, 1e-9);
  assert.deepEqual(c.incompativeis, ['Ovos']);
  assert.deepEqual(c.semPreco, ['Baunilha']);
  const p = pilhaDoPreco(estado);
  assert.ok(p.avisos.some((a) => a.includes('Baunilha')));
  assert.ok(p.avisos.some((a) => a.includes('Ovos')));
});

// ── pilha do preço ───────────────────────────────────────────────────────
test('caso fixo do plano: preço = calcPrecoSugerido(custo, buildPricingConfig(mesmas linhas))', () => {
  const estado = casoFixo();
  const p = pilhaDoPreco(estado);
  const fin = montarFinanceiro(estado);
  const cfg = buildPricingConfig({
    cfgs: [fin.configuracao],
    fixas: fin.despesasFixas,
    vars: fin.despesasVariaveis,
    fat: Array.from({ length: 12 }, () => ({ valor: fin.faturamentoMensal })),
  });
  const cu = custoUnitario(estado);
  const esperado = calcPrecoSugerido(cu.ingredientes + cu.embalagem, cfg.markup, cfg.margemSeguranca);
  quase(p.preco, esperado, 0.01);
  quase(p.precoExato, esperado, 1e-9);
  assert.equal(p.bloqueado, false);
  assert.equal(p.camadas.every((c) => !c.pendente), true);
  assert.equal(somaCamadas(p), p.preco, 'camadas somam o preço');
  // Números do caso (registro; mudam se a base de preços mudar).
  const v = Object.fromEntries(p.camadas.map((c) => [c.chave, c.valor]));
  console.log('caso fixo brigadeiro:', JSON.stringify({ preco: p.preco, custo: +p.custo.toFixed(4), ...v, percentuais: p.percentuais }));
  assert.ok(p.preco > 0.5 && p.preco < 5, `preço plausível: ${p.preco}`);
});

test('camadas somam o preço em vários cenários', () => {
  const base = casoFixo();
  for (const ajuste of [{}, { lucro: 0.3 }, { perdas: 0 }, { salario: 1000, faturamento: 10000 }, { mei: false, impostoPerc: 0.06 }, { taxaCartao: 0 }]) {
    const p = pilhaDoPreco({ ...base, ...ajuste });
    assert.equal(somaCamadas(p), p.preco, JSON.stringify(ajuste));
  }
});

test('fases não respondidas: camada pendente com 0 e fora do preço parcial', () => {
  const { receita } = receitaDaBiblioteca('brigadeiro');
  const estado = { nicho: 'confeitaria', receita, salario: null, contas: null, mei: null, das: null, faturamento: null, taxaCartao: null, impostoPerc: null, perdas: null, lucro: null };
  const p = pilhaDoPreco(estado);
  const por = Object.fromEntries(p.camadas.map((c) => [c.chave, c]));
  assert.equal(por.ingredientes.pendente, false);
  assert.equal(por.embalagem.pendente, false);
  for (const k of ['salario', 'contas', 'impostos_taxas', 'perdas', 'lucro']) {
    assert.equal(por[k].pendente, true, k);
    assert.equal(por[k].valor, 0, k);
  }
  const cu = custoUnitario(estado);
  quase(p.preco, cu.ingredientes + cu.embalagem, 0.006, 'só a receita');
  assert.equal(somaCamadas(p), p.preco);

  // Salário respondido antes das vendas: usa o faturamento sugerido, marcado como estimado.
  const p2 = pilhaDoPreco({ ...estado, salario: 2000 });
  const sal = p2.camadas.find((c) => c.chave === 'salario');
  assert.equal(sal.pendente, false);
  assert.equal(sal.estimado, true);
  assert.ok(sal.valor > 0);
  assert.ok(p2.preco > p.preco, 'o preço sobe a cada camada');
  assert.equal(p2.faturamentoUsado, valoresPadrao('confeitaria').faturamentoSugerido);
  const p3 = pilhaDoPreco({ ...estado, salario: 2000, faturamento: 6000 });
  assert.equal(p3.camadas.find((c) => c.chave === 'salario').estimado, false);

  // Sem receita: tudo pendente, preço 0.
  const vazio = pilhaDoPreco({});
  assert.equal(vazio.preco, 0);
  assert.equal(vazio.camadas.find((c) => c.chave === 'ingredientes').pendente, true);
});

test('percentuais ≥ 70%: aviso; ≥ 100%: bloqueia com aviso, sem esconder custo fixo', () => {
  const base = casoFixo();
  const atencao = pilhaDoPreco({ ...base, faturamento: 4000 }); // (2000+360+82,05)/4000 = 61% + 3,5% + 15%
  assert.equal(atencao.alerta, 'atencao');
  assert.equal(atencao.bloqueado, false);
  assert.ok(atencao.avisos[0].includes('%'));
  assert.ok(atencao.preco > pilhaDoPreco(base).preco);

  const bloq = pilhaDoPreco({ ...base, faturamento: 2000 }); // fixas > 100%
  assert.equal(bloq.bloqueado, true);
  assert.equal(bloq.alerta, 'bloqueio');
  assert.equal(bloq.preco, 0);
  assert.ok(bloq.percentuais.fixas > 1, 'o custo fixo continua na conta');
  assert.ok(bloq.avisos[0].startsWith('Salário, contas, taxas e lucro somam'));
  assert.ok(!bloq.avisos[0].includes('—'), 'sem travessão');
  // As camadas de custo continuam visíveis.
  assert.ok(bloq.camadas.find((c) => c.chave === 'ingredientes').valor > 0);
});

// ── montarFinanceiro ─────────────────────────────────────────────────────
test('montarFinanceiro: pula zeros; MEI vira DAS fixo e imposto 0', () => {
  const fin = montarFinanceiro(casoFixo());
  assert.deepEqual(fin.despesasFixas.map((d) => d.descricao), ['Seu salário', 'Energia', 'Água', 'Gás', 'Internet e celular', 'MEI (DAS)']);
  assert.equal(fin.despesasFixas.find((d) => d.descricao === 'MEI (DAS)').valor, 82.05);
  assert.deepEqual(fin.despesasVariaveis, [{ descricao: 'Taxa da maquininha', percentual: 0.035 }]);
  assert.equal(fin.faturamentoMensal, 6000);
  assert.deepEqual(fin.configuracao, { lucro_desejado: 0.15, margem_seguranca: 0.05 });

  // MEI com imposto % por engano: não conta duas vezes.
  const mei = montarFinanceiro({ ...casoFixo(), impostoPerc: 0.06 });
  assert.equal(mei.despesasVariaveis.some((d) => d.descricao === 'Impostos'), false);

  const simples = montarFinanceiro({ ...casoFixo(), mei: false, impostoPerc: 0.06, taxaCartao: 0 });
  assert.equal(simples.despesasFixas.some((d) => d.descricao === 'MEI (DAS)'), false);
  assert.deepEqual(simples.despesasVariaveis, [{ descricao: 'Impostos', percentual: 0.06 }]);

  const aluguel = montarFinanceiro({ ...casoFixo(), contas: { aluguel: '1.200', energia: 0, agua: 0, gas: 0, internet: 0 } });
  assert.deepEqual(aluguel.despesasFixas.map((d) => [d.descricao, d.valor]), [['Seu salário', 2000], ['Aluguel', 1200], ['MEI (DAS)', 82.05]]);

  // Sem lucro respondido: padrão do app (buildPricingConfig também usa 15%).
  assert.equal(montarFinanceiro({}).configuracao.lucro_desejado, 0.15);
});

test('itensDaReceita: formato do salvarPrecoMontado, contaId passa adiante', () => {
  const itens = itensDaReceita({ receita: { rende: 2, ingredientes: [
    { nome: 'Leite condensado', quantidade: 395, unidade: 'g', precoCompra: 7.5, qtdCompra: 395, unidadeCompra: 'g', contaId: 7, contaTabela: 'materias_primas' },
    { nome: '', quantidade: 1, unidade: 'g' },
    { nome: 'Sem quantidade', quantidade: 0, unidade: 'g' },
  ], embalagem: { nome: 'Forminha', preco: 0.05, quantidade: 1, contaId: 3 } } });
  assert.equal(itens.length, 2);
  assert.equal(itens[0].un, 'g');
  quase(itens[0].preco, 7.5 / 0.395, 1e-9);
  assert.equal(itens[0].contaId, 7);
  assert.deepEqual([itens[1].emb, itens[1].q, itens[1].contaId, itens[1].contaTabela], [true, 1, 3, 'embalagens']);
});

test('categorias do Financeiro existente (por nome, sem acento)', async () => {
  const { categoriaFixa, categoriaVariavel } = await import('../src/utils/onboardingV2.js');
  const fx = { 'Seu salário': 'salario', 'Salário': 'salario', 'Meu salário': 'salario', 'Salário da dona': 'salario', 'PRÓ-LABORE': 'salario', 'Pro labore': 'salario', 'Retirada': 'salario',
    'Salários': null, 'Salário da Maria': null, 'Salário funcionária': null, 'Salário da ajudante': null,
    'Aluguel do espaço': 'aluguel', 'Aluguel da maquininha': null,
    'Luz': 'energia', 'Energia elétrica': 'energia', 'ÁGUA': 'agua', 'Saneamento': 'agua', 'Gás': 'gas', 'Botijão': 'gas',
    'Internet e celular': 'internet', 'Wi-Fi': 'internet', 'Telefone': 'internet',
    'Água e luz': null, 'Luz/água': null, 'Luz e gás': null,
    'MEI (DAS)': 'das', 'DAS': 'das', 'Imposto DAS': 'das', 'Guia DAS': 'das', 'MEI': 'das', 'Simples Nacional': 'das',
    'Gastos do mês (estimativa)': 'estimativa', 'Gastos gerais': null, 'Despesas das entregas': null };
  for (const [d, c] of Object.entries(fx)) assert.equal(categoriaFixa(d), c, d);
  const vr = { 'Taxa da maquininha': 'taxaCartao', 'Cartão de crédito': 'taxaCartao', 'Cartão débito': 'taxaCartao', 'Taxas por venda (ajuste depois)': 'taxaCartao',
    'Stone': 'taxaCartao', 'Taxa Cielo': 'taxaCartao', 'Mercado Pago': 'taxaCartao', 'PagSeguro': 'taxaCartao', 'Ton': 'taxaCartao',
    'Taxa de entrega': null, 'Taxa de imposto': 'impostoPerc', 'Taxa iFood': null, 'Taxa do app de delivery': null,
    'Impostos (Simples)': 'impostoPerc', 'ISS': 'impostoPerc', 'Tributos': 'impostoPerc', 'Comissão': null };
  for (const [d, c] of Object.entries(vr)) assert.equal(categoriaVariavel(d), c, d);
  // Várias linhas na mesma categoria: vale a soma, listadas em duplicados.
  const e = financeiroParaEstado({ despesasFixas: [{ descricao: 'Luz', valor: 100 }, { descricao: 'Energia', valor: 50 }], despesasVariaveis: [], faturamentoMensal: [], configuracao: [] });
  assert.equal(e.contas.energia, 150);
  assert.deepEqual(e.duplicados.energia, [{ descricao: 'Luz', valor: 100 }, { descricao: 'Energia', valor: 50 }]);
  assert.equal(e.outrosFixos, 0);
  assert.equal(e.faturamento, null);
  assert.equal(e.lucro, null);
  assert.equal(e.mei, null);
  // A pilha soma os "outros": mesmo preço que o banco.
  const base = { receita: { rende: 1, ingredientes: [{ nome: 'X', quantidade: 1, unidade: 'un', precoCompra: 10, qtdCompra: 1, unidadeCompra: 'un' }] },
    salario: 1000, contas: { energia: 100 }, faturamento: 10000, taxaCartao: 0, lucro: 0.15, perdas: 0, mei: true, das: 80 };
  const p = pilhaDoPreco({ ...base, outrosFixos: 500, outrosVariaveis: 0.1 });
  const cfg = buildPricingConfig({ cfgs: [{ lucro_desejado: 0.15 }], fixas: [{ valor: 1000 }, { valor: 100 }, { valor: 80 }, { valor: 500 }], vars: [{ percentual: 0.1 }], fat: [{ valor: 10000 }] });
  quase(p.precoExato, calcPrecoSugerido(10, cfg.markup, 0), 1e-9);
});

test('financeiroParaEstado: contas juntas, cartões repetidos, MEI com imposto %, meses que variam', () => {
  const e = financeiroParaEstado({
    despesasFixas: [{ descricao: 'Água e luz', valor: 300 }, { descricao: 'Gás', valor: 120 }, { descricao: 'Salários', valor: 2400 }, { descricao: 'MEI', valor: 82.05 }],
    despesasVariaveis: [{ descricao: 'Cartão crédito', percentual: 0.04 }, { descricao: 'Cartão débito', percentual: 0.02 }, { descricao: 'Impostos', percentual: 0.06 }],
    faturamentoMensal: [{ mes: 'Jan', valor: 8000 }, { mes: 'Fev', valor: 4000 }, { mes: 'Mar', valor: 0 }],
    configuracao: { lucro_desejado: 0.2, margem_seguranca: 0 },
  });
  assert.deepEqual(e.contasCombinadas, ['energia', 'agua']);
  assert.deepEqual(e.linhasCombinadas, [{ descricao: 'Água e luz', valor: 300, contas: ['energia', 'agua'] }]);
  assert.deepEqual(e.contas, { aluguel: null, energia: 0, agua: 0, gas: 120, internet: null }, 'conta já na linha junta: 0');
  assert.equal(e.salario, null, '"Salários" não é o seu');
  assert.equal(e.outrosFixos, 2700);
  assert.ok(Math.abs(e.taxaCartao - 0.06) < 1e-12, 'soma das taxas de cartão');
  assert.deepEqual(e.duplicados.taxaCartao, [{ descricao: 'Cartão crédito', percentual: 0.04 }, { descricao: 'Cartão débito', percentual: 0.02 }]);
  assert.equal(e.mei, true);
  assert.equal(e.impostoPerc, null, 'MEI: imposto % fica como está');
  assert.ok(Math.abs(e.outrosVariaveis - 0.06) < 1e-12, '... e entra na pilha por outrosVariaveis');
  assert.equal(e.faturamento, 6000);
  assert.equal(e.faturamentoVaria, true);
  assert.deepEqual(e.faturamentoMeses.map((m) => m.valor), [8000, 4000, 0]);
  assert.equal(financeiroParaEstado({ faturamentoMensal: [{ mes: 'Jan', valor: 5000 }, { mes: 'Fev', valor: 5000 }] }).faturamentoVaria, false);
});
