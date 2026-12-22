/**
 * Tela de entrada do onboarding v2 (src/screens/onboarding/entradaHelpers.js):
 * ordem das telas, sugestão de receita → estado do contrato, cartões de
 * "Confira os preços", Financeiro → estado do 2º produto, retomada e a rota
 * inicial da conta nova (src/utils/perfilSetup.js: rotaInicialEntrada).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const H = await import('../src/screens/onboarding/entradaHelpers.js');
const { rotaInicialEntrada, temFinanceiro, CHAVE_ENTRADA_ADIADA } = await import('../src/utils/perfilSetup.js');
const { buscarSugestao } = await import('../src/services/montarReceitaService.js');
const V2 = await import('../src/utils/onboardingV2.js');

const perto = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

// ── Rota inicial ─────────────────────────────────────────────────────────

test('rota: conta sem ingrediente e sem a entrada feita → Entrada', () => {
  assert.equal(rotaInicialEntrada({ temIngredientes: false, entradaConcluida: false }), 'Entrada');
});

test('rota: adiou, já tem Financeiro ou está só para leitura → MainTabs', () => {
  const base = { temIngredientes: false, entradaConcluida: false };
  assert.equal(rotaInicialEntrada({ ...base, adiada: true }), 'MainTabs');
  assert.equal(rotaInicialEntrada({ ...base, financeiro: true }), 'MainTabs');
  assert.equal(rotaInicialEntrada({ ...base, somenteLeitura: true }), 'MainTabs');
});

test('temFinanceiro: configuracao sozinha (trigger da conta nova) e meses em 0 não contam', () => {
  assert.equal(temFinanceiro({ fixas: [], vars: [], fat: [{ valor: 0 }] }), false);
  assert.equal(temFinanceiro({}), false);
  assert.equal(temFinanceiro({ fixas: [{ id: 1 }], vars: [], fat: [] }), true);
  assert.equal(temFinanceiro({ fixas: [], vars: [{ id: 1 }], fat: [] }), true);
  assert.equal(temFinanceiro({ fixas: [], vars: [], fat: [{ valor: 100 }] }), true);
  assert.equal(CHAVE_ENTRADA_ADIADA, 'entrada_adiada');
});

test('rota: conta com ingrediente ou com a entrada feita → MainTabs (contas antigas não mudam)', () => {
  assert.equal(rotaInicialEntrada({ temIngredientes: true, entradaConcluida: false }), 'MainTabs');
  assert.equal(rotaInicialEntrada({ temIngredientes: false, entradaConcluida: true }), 'MainTabs');
  assert.equal(rotaInicialEntrada({ temIngredientes: true, entradaConcluida: true }), 'MainTabs');
});

// ── Ordem das telas ──────────────────────────────────────────────────────

test('fluxo completo: 3 partes na ordem; imposto na tela do MEI; em casa pula o aluguel', () => {
  const e = H.estadoInicial();
  assert.deepEqual(H.passosDoFluxo(e, 'completo'), ['inicio', 'pedido', 'receita', 'precos', 'receitaPronta', 'salario', 'local', 'aluguel', 'contas', 'mei', 'faturamento', 'pagamento', 'maquininha', 'perdas', 'lucro', 'resultado']);
  const emp = { ...e, _ui: { ...e._ui, cnpj: 'empresa' } };
  assert.ok(!H.passosDoFluxo(emp, 'completo').includes('imposto'), 'o % da empresa fica na tela do MEI');
  const casa = { ...e, local: 'casa' };
  assert.ok(!H.passosDoFluxo(casa, 'completo').includes('aluguel'));
  assert.equal(H.proximoPasso('local', casa, 'completo'), 'contas');
  assert.equal(H.passoAnterior('contas', casa, 'completo'), 'local');
  for (const local of ['espaco', 'ambos']) assert.equal(H.proximoPasso('local', { ...e, local }, 'completo'), 'aluguel');
  const fases = H.passosDoFluxo(emp, 'completo').filter((p) => p !== 'resultado').map(H.faseDoPasso);
  assert.deepEqual([...new Set(fases)], ['receita', 'custos', 'vendas']);
  assert.equal(H.FASES_ENTRADA.length, 3);
});

test('fluxo próximo produto: só a receita e o resultado', () => {
  assert.deepEqual(H.passosDoFluxo(H.estadoInicial(), 'proximo'), ['pedido', 'receita', 'precos', 'resultado']);
  // 22/12/2026: o rendimento está no topo da tela da receita; sem tela 'rende'.
  assert.equal(H.proximoPasso('receita', H.estadoInicial(), 'proximo'), 'precos');
  assert.equal(H.passoAnterior('precos', H.estadoInicial(), 'completo'), 'receita');
  assert.equal(H.proximoPasso('precos', H.estadoInicial(), 'proximo'), 'resultado');
});

test('digitar o custo troca a tela da receita; buscando volta ao pedido', () => {
  const e = { ...H.estadoInicial(), _ui: { ...H.estadoInicial()._ui, semReceita: true } };
  assert.equal(H.proximoPasso('buscando', e, 'completo'), 'custo');
  assert.equal(H.proximoPasso('custo', e, 'completo'), 'rende', 'custo da receita inteira ainda pergunta o rendimento');
  assert.equal(H.proximoPasso('rende', e, 'completo'), 'precos');
  assert.deepEqual(H.passosDoFluxo(e, 'proximo'), ['pedido', 'custo', 'rende', 'precos', 'resultado']);
  assert.equal(H.passoAnterior('buscando', e, 'completo'), 'pedido');
  assert.equal(H.passoAnterior('pedido', e, 'completo'), 'inicio');
  assert.equal(H.passoAnterior('inicio', e, 'completo'), null);
  assert.equal(H.passoAnterior('pedido', e, 'proximo'), null);
  assert.equal(H.numeroDaFase('vendas'), 3);
});

// ── Sugestão → estado ────────────────────────────────────────────────────

test('sugestão da biblioteca (brigadeiro 25 g) vira ingredientes do contrato + embalagem', async () => {
  const s = await buscarSugestao({ db: null, nomeProduto: 'Brigadeiro gourmet de 25 g', segmento: '', invocar: null });
  const r = H.receitaDaSugestao(s);
  assert.ok(r.ingredientes.length >= 3);
  const leite = r.ingredientes.find((i) => i.nome === 'Leite condensado');
  assert.equal(leite.unidade, 'g');
  assert.equal(leite.unidadeCompra, 'kg');
  assert.equal(leite.qtdCompra, 1);
  assert.ok(leite.precoCompra > 0);
  assert.equal(leite.fonte, 'mercado');
  assert.ok(r.embalagem && r.embalagem.quantidade === 1 && r.embalagem.preco > 0);
  // Custo da linha: preço do kg × gramas / 1000.
  perto(H.custoIngrediente(leite), (leite.precoCompra * leite.quantidade) / 1000);
});

test('ml compra em litro, un compra em unidade; sem preço fica null', () => {
  const ml = H.itemDaSugestao({ nome: 'Leite', q: 500, un: 'ml', preco: 5 });
  assert.equal(ml.unidadeCompra, 'L');
  perto(H.custoIngrediente(ml), 2.5);
  const un = H.itemDaSugestao({ nome: 'Ovos', q: 3, un: 'un', preco: 0.8 });
  assert.equal(un.unidadeCompra, 'un');
  perto(H.custoIngrediente(un), 2.4);
  const sem = H.itemDaSugestao({ nome: 'Pó mágico', q: 10, un: 'g', preco: null });
  assert.equal(sem.precoCompra, null);
  assert.equal(H.custoIngrediente(sem), 0);
});

test('preço digitado por pacote: R$\u00A07,50 a lata de 395 g = R$\u00A018,99 o kg', () => {
  const ing = { nome: 'Leite condensado', quantidade: 395, unidade: 'g', precoCompra: 7.5, qtdCompra: 395, unidadeCompra: 'g' };
  perto(H.precoPorKg(ing), 7.5 / 395 * 1000);
  perto(H.custoIngrediente(ing), 7.5);
});

test('custo digitado: um ingrediente "un" com o valor da receita', () => {
  const i = H.ingredienteDeCusto('Bolo de pote', 42);
  assert.equal(i.unidade, 'un');
  assert.equal(i.quantidade, 1);
  assert.equal(H.custoIngrediente(i), 42);
  assert.match(i.nome, /^Receita de bolo de pote \(custo\)$/);
});

// ── Confira os preços ────────────────────────────────────────────────────

test('cartões: 3 que mais pesam, depois os sem preço, depois a embalagem', () => {
  const ing = (nome, q, preco) => ({ nome, quantidade: q, unidade: 'g', precoCompra: preco, qtdCompra: 1, unidadeCompra: 'kg' });
  const receita = {
    ingredientes: [ing('A', 100, 10), ing('B', 100, 50), ing('C', 100, 30), ing('D', 100, 5), ing('E', 50, null)],
    embalagem: { nome: 'Pote', preco: 1, quantidade: 1 },
  };
  assert.deepEqual(H.cartoesDePreco(receita), [
    { tipo: 'ingrediente', indice: 1 },
    { tipo: 'ingrediente', indice: 2 },
    { tipo: 'ingrediente', indice: 0 },
    { tipo: 'ingrediente', indice: 4 },
    { tipo: 'embalagem' },
  ]);
  perto(H.pesoNoCusto(receita, 1), 5 / 9.5);
});

test('aviso fora da média: mais de 3x ou menos de 1/3', () => {
  assert.equal(H.foraDaMedia(20, 18.99), false);
  assert.equal(H.foraDaMedia(80, 18.99), true);
  assert.equal(H.foraDaMedia(5, 18.99), true);
  assert.equal(H.foraDaMedia(5, null), false);
});

test('peso da porção: total da receita / rende (só g ou só ml)', () => {
  const r = { ingredientes: [{ quantidade: 400, unidade: 'g' }, { quantidade: 150, unidade: 'g' }] };
  assert.deepEqual(H.pesoDaPorcao(r, 22), { valor: 25, unidade: 'g' });
  assert.equal(H.pesoDaPorcao({ ingredientes: [{ quantidade: 3, unidade: 'un' }] }, 2), null);
});

// ── Opções e formatação ──────────────────────────────────────────────────

test('normOpcoes: números ou { valor, rotulo }; percentual vira fração', () => {
  assert.deepEqual(H.normOpcoes([10, 15], [1]), [{ valor: 10, rotulo: null }, { valor: 15, rotulo: null }]);
  assert.deepEqual(H.normOpcoes([{ valor: 5, rotulo: 'Um pouco' }], [], { fracao: true }), [{ valor: 0.05, rotulo: 'Um pouco' }]);
  assert.deepEqual(H.normOpcoes(null, [0.1]), [{ valor: 0.1, rotulo: null }]);
  assert.equal(H.comoFracao(6, 0), 0.06);
  assert.equal(H.comoFracao(0.035, 0), 0.035);
});

test('formatação sem jargão: R$\u00A01.621, 3,5%, 1,2 kg', () => {
  assert.equal(H.fmtReais(1621), 'R$\u00A01.621');
  assert.equal(H.fmtReais(7.5), 'R$\u00A07,50');
  assert.equal(H.fmtPerc(0.035), '3,5%');
  assert.equal(H.fmtQtd(1200, 'g'), '1,2\u00A0kg');
  assert.equal(H.fmtQtd(395, 'g'), '395\u00A0g');
  assert.equal(H.fmtQtd(1, 'un'), '1\u00A0unidade');
});

test('copy das contas: sem travessão', () => {
  for (const c of H.CONTAS) assert.ok(!/—/.test(c.pergunta + c.dica), c.chave);
  for (const t of Object.values(H.FRASE_DA_FASE)) assert.ok(!/—/.test(t));
});

// ── 2º produto: Financeiro → estado (a pilha bate com o preço gravado) ──

function estadoCompleto() {
  return {
    pedido: 'brigadeiro', nicho: 'confeitaria', produto: 'Brigadeiro',
    receita: {
      rende: 25,
      ingredientes: [
        { nome: 'Leite condensado', quantidade: 395, unidade: 'g', precoCompra: 18.99, qtdCompra: 1, unidadeCompra: 'kg', fonte: 'mercado' },
        { nome: 'Chocolate', quantidade: 100, unidade: 'g', precoCompra: 55, qtdCompra: 1, unidadeCompra: 'kg', fonte: 'mercado' },
      ],
      embalagem: { nome: 'Forminha', preco: 0.12, quantidade: 1 },
    },
    salario: 2000,
    contas: { aluguel: 0, energia: 120, agua: 50, gas: 60, internet: 80 },
    mei: true, das: 82,
    faturamento: 6000, taxaCartao: 0.035, impostoPerc: 0, perdas: 0.05, lucro: 0.15,
  };
}

const { buildPricingConfig, calcPrecoSugerido } = await import('../src/utils/calculations.js');

/** Preço que salvarEntrada grava no 2º produto: buildPricingConfig das linhas do banco. */
function precoDoBanco(e, rows) {
  const cfg = buildPricingConfig({ cfgs: rows.configuracao, fixas: rows.despesasFixas, vars: rows.despesasVariaveis, fat: rows.faturamentoMensal });
  const cu = V2.custoUnitario(e);
  // Teto no centavo: o mesmo sugerido da ficha (arredondarPrecoSugerido).
  return Math.ceil(Math.round(calcPrecoSugerido(cu.ingredientes + cu.embalagem, cfg.markup, cfg.margemSeguranca) * 1e6) / 1e4) / 100;
}
const meses = (v) => Array.from({ length: 12 }, (_, i) => ({ id: i + 1, mes: V2.MESES ? V2.MESES[i] : String(i + 1), valor: v }));

test('2º produto: a pilha bate com o preço gravado (MEI + taxa do iFood + linha extra)', () => {
  const rows = {
    despesasFixas: [
      { id: 1, descricao: 'Seu salário', valor: 2000 },
      { id: 2, descricao: 'Energia', valor: 120 },
      { id: 3, descricao: 'MEI (DAS)', valor: 82 },
      { id: 4, descricao: 'Salário da ajudante', valor: 800 },
    ],
    despesasVariaveis: [
      { id: 1, descricao: 'Taxa da maquininha', percentual: 0.035 },
      { id: 2, descricao: 'Taxa iFood', percentual: 0.12 },
    ],
    faturamentoMensal: meses(9000),
    configuracao: [{ lucro_desejado: 0.15, margem_seguranca: 0.05 }],
  };
  const e = { ...estadoCompleto(), ...H.estadoParaProximo(V2.financeiroParaEstado(rows)) };
  const p = V2.pilhaDoPreco(e);
  assert.ok(p.preco > 0);
  assert.equal(p.preco, precoDoBanco(e, rows));
  assert.ok(p.camadas.every((c) => !c.pendente), 'nenhuma camada "falta" no 2º produto');
});

test('2º produto: Financeiro antigo do Preço rápido ("Gastos do mês (estimativa)") também bate', () => {
  const rows = {
    despesasFixas: [{ id: 1, descricao: 'Gastos do mês (estimativa)', valor: 2000 }],
    despesasVariaveis: [{ id: 1, descricao: 'Taxas por venda (ajuste depois)', percentual: 0 }],
    faturamentoMensal: [{ valor: 8000 }, { valor: 0 }],
    configuracao: [{ lucro_desejado: 0.2, margem_seguranca: 0 }],
  };
  const fin = V2.financeiroParaEstado(rows);
  const prox = H.estadoParaProximo(fin);
  assert.equal(prox.outrosFixos, 2000);
  assert.equal(prox.lucro, 0.2);
  assert.equal(prox.das, null);
  const e = { ...estadoCompleto(), ...prox };
  assert.equal(V2.pilhaDoPreco(e).preco, precoDoBanco(e, rows));
});

test('financeiroTemRespostas: a linha de configuracao da conta nova não conta', () => {
  const nova = V2.financeiroParaEstado({ despesasFixas: [], despesasVariaveis: [], faturamentoMensal: [], configuracao: [{ lucro_desejado: 0.15, margem_seguranca: 0 }] });
  assert.equal(H.financeiroTemRespostas(nova), false);
  assert.equal(H.financeiroTemRespostas(null), false);
  assert.equal(H.financeiroTemRespostas({ ...nova, faturamento: 5000 }), true);
  assert.equal(H.financeiroTemRespostas({ ...nova, outrosFixos: 300 }), true);
});

test('camadasDoPreco: só camadas com valor e a soma é o preço gravado', () => {
  const camadas = [
    { chave: 'ingredientes', valor: 0.5, pendente: false },
    { chave: 'embalagem', valor: 0.1, pendente: false },
    { chave: 'perdas', valor: 0, pendente: false },
    { chave: 'lucro', valor: 0.2, pendente: true },
    { chave: 'salario', valor: 0.31, pendente: false },
  ];
  const r = H.camadasDoPreco(camadas, 0.92);
  assert.deepEqual(r.map((c) => c.chave), ['ingredientes', 'embalagem', 'salario']);
  assert.equal(Math.round(r.reduce((a, c) => a + c.valor, 0) * 100), 92);
});

test('opcoesComAtual: o valor da conta entra primeiro, sem repetir', () => {
  const ops = [{ valor: 2000, rotulo: null }, { valor: 3000, rotulo: null }];
  assert.deepEqual(H.opcoesComAtual(ops, 2500).map((o) => o.valor), [2500, 2000, 3000]);
  assert.equal(H.opcoesComAtual(ops, 2000).length, 2);
  assert.equal(H.opcoesComAtual(ops, null), ops);
});

test('rodada 2: meses diferentes, conta combinada e taxas de cartão repetidas', () => {
  assert.equal(H.faturamentoSazonal({ faturamentoVaria: true }), true);
  assert.equal(H.faturamentoSazonal({ faturamentoMeses: [{ valor: 5000 }, { valor: 8000 }, { valor: 0 }] }), true);
  assert.equal(H.faturamentoSazonal({ faturamentoMeses: [6000, 6000] }), false);
  assert.equal(H.faturamentoSazonal(null), false);
  // Formato real de financeiroParaEstado (rodada 2).
  const fin = V2.financeiroParaEstado({
    despesasFixas: [{ id: 1, descricao: 'Água e luz', valor: 300 }],
    despesasVariaveis: [{ id: 1, descricao: 'Taxa crédito', percentual: 0.04 }, { id: 2, descricao: 'Taxa de débito', percentual: 0.02 }],
    faturamentoMensal: [], configuracao: [],
  });
  assert.deepEqual(H.contaCombinada(fin, 'energia'), { descricao: 'Água e luz', valor: 300 });
  assert.equal(H.contaCombinada(fin, 'gas'), null);
  const dup = H.taxasDuplicadas(fin);
  perto(dup.total, 0.06);
  assert.equal(H.textoTaxasDuplicadas(dup), 'Hoje você tem 2 taxas: crédito 4% e débito 2% (total 6%).');
  assert.equal(H.taxasDuplicadas({ duplicados: { taxaCartao: [{ descricao: 'Taxa', percentual: 0.03 }] } }), null);
});

// ── Retomada ─────────────────────────────────────────────────────────────

test('retomada: volta ao passo salvo; sem receita volta ao pedido; nunca no resultado', () => {
  assert.equal(H.retomada(null), null);
  const e = estadoCompleto();
  assert.equal(H.retomada({ fase: 'vendas', estado: { ...e, _ui: { passo: 'pagamento' } } }).passo, 'pagamento');
  assert.equal(H.retomada({ fase: 'contas', estado: { ...e, _ui: { passo: 'xyz' } } }).passo, 'aluguel');
  assert.equal(H.retomada({ fase: 2, estado: { ...e, _ui: {} } }).passo, 'salario');
  assert.equal(H.retomada({ fase: 'vendas', estado: { ...e, _ui: { passo: 'imposto' } } }).passo, 'mei', 'tela antiga do imposto');
  assert.equal(H.retomada({ fase: 'custos', estado: { ...e, local: 'casa', contas: null, _ui: { passo: 'contas' } } }).passo, 'contas', 'em casa não volta ao aluguel');
  assert.equal(H.retomada({ fase: 'lucro', estado: { ...e, _ui: { passo: 'resultado' } } }).passo, 'perdas');
  const vazio = { ...e, receita: { rende: 1, ingredientes: [], embalagem: null }, _ui: { passo: 'salario' } };
  assert.equal(H.retomada({ fase: 'salario', estado: vazio }).passo, 'pedido');
});

test('textoDoAviso: string ou objeto', () => {
  assert.equal(H.textoDoAviso('a'), 'a');
  assert.equal(H.textoDoAviso({ texto: 'b' }), 'b');
  assert.equal(H.textoDoAviso(null), '');
});

// ── Rendimento pelo tamanho (17/12/2026) ────────────────────────────────

test('rendePeloTamanho: peso da receita ÷ tamanho do pedido', () => {
  const rec = { ingredientes: [{ quantidade: 395, unidade: 'g' }, { quantidade: 40, unidade: 'g' }, { quantidade: 15, unidade: 'g' }, { quantidade: 80, unidade: 'g' }] };
  // 530 g ÷ 25 g = 21,2 → 21 (o caso do brigadeiro de 25 g).
  assert.equal(H.rendePeloTamanho(rec, { valor: 25, unidade: 'g' }), 21);
  assert.equal(H.rendePeloTamanho(rec, null), null);
  assert.equal(H.rendePeloTamanho(rec, { valor: 0, unidade: 'g' }), null);
  assert.equal(H.rendePeloTamanho(rec, { valor: 250, unidade: 'ml' }), null); // receita em g, tamanho em ml
  assert.equal(H.rendePeloTamanho({ ingredientes: [...rec.ingredientes, { quantidade: 2, unidade: 'un' }] }, { valor: 25, unidade: 'g' }), null);
  assert.equal(H.rendePeloTamanho({ ingredientes: [] }, { valor: 25, unidade: 'g' }), null);
  assert.equal(H.rendePeloTamanho({ ingredientes: [{ quantidade: 1000, unidade: 'ml' }] }, { valor: 250, unidade: 'ml' }), 4);
  assert.equal(H.rendePeloTamanho({ ingredientes: [{ quantidade: 10, unidade: 'g' }] }, { valor: 400, unidade: 'g' }), 1); // nunca menos de 1
  assert.equal(H.rendePeloTamanho({ ingredientes: [{ quantidade: 100000, unidade: 'g' }] }, { valor: 1, unidade: 'g' }), 1000); // teto do contador
  // Bate com o peso por porção que a tela mostra.
  assert.equal(H.pesoDaPorcao(rec, 21).valor, 25);
});

// ── Contas do mês numa tela só (17/12/2026) ─────────────────────────────

test('contas: aluguel sozinho, as outras 4 juntas; tudo na parte 2', () => {
  assert.equal(H.CONTA_ALUGUEL.chave, 'aluguel');
  assert.deepEqual(H.CONTAS_DO_MES.map((c) => c.chave), ['energia', 'agua', 'gas', 'internet']);
  assert.equal(H.faseDoPasso('aluguel'), 'custos');
  assert.equal(H.faseDoPasso('contas'), 'custos');
  const e = H.estadoInicial();
  assert.equal(H.proximoPasso('salario', e, 'completo'), 'local');
  assert.equal(H.proximoPasso('local', e, 'completo'), 'aluguel');
  assert.equal(H.proximoPasso('aluguel', e, 'completo'), 'contas');
  assert.equal(H.proximoPasso('contas', e, 'completo'), 'mei');
  assert.equal(H.passoAnterior('contas', e, 'completo'), 'aluguel');
  assert.equal(H.passoAnterior('aluguel', e, 'completo'), 'local');
});

test('contasPreenchidas: valor comum do ramo, o seu, ou 0 na conta junta; o que a pessoa mexeu fica', () => {
  const padrao = { aluguel: 0, energia: 120, agua: 50, gas: 60, internet: 80 };
  assert.deepEqual(H.contasPreenchidas({ aluguel: 300 }, padrao, null), { aluguel: 300, energia: 120, agua: 50, gas: 60, internet: 80 });
  // Mexeu: 0 (não tenho) e 200 ficam.
  assert.deepEqual(H.contasPreenchidas({ aluguel: 0, energia: 200, gas: 0 }, padrao, null), { aluguel: 0, energia: 200, agua: 50, gas: 0, internet: 80 });
  // Valor que a conta já tem e conta junta ("Água e luz").
  const fin = V2.financeiroParaEstado({ despesasFixas: [{ id: 1, descricao: 'Água e luz', valor: 300 }, { id: 2, descricao: 'Internet', valor: 99 }], despesasVariaveis: [], faturamentoMensal: [], configuracao: [] });
  const c = H.contasPreenchidas({ aluguel: 0 }, padrao, fin);
  assert.equal(c.energia, 0);
  assert.equal(c.agua, 0);
  assert.equal(c.internet, 99);
  assert.equal(c.gas, 60);
  assert.equal(H.valorSugeridoConta('internet', padrao, fin), 99);
});

test('contasParaGravar: as 5 chaves, número >= 0 (vazio = não tem), como antes', () => {
  assert.deepEqual(H.contasParaGravar({ aluguel: 300, energia: 120, agua: null, gas: -5, internet: '80' }), { aluguel: 300, energia: 120, agua: 0, gas: 0, internet: 80 });
  assert.deepEqual(H.contasParaGravar(null), { aluguel: 0, energia: 0, agua: 0, gas: 0, internet: 0 });
  assert.equal(H.totalDasContas({ aluguel: 300, energia: 120, agua: 50 }), 470);
  assert.equal(H.totalDasContas({ aluguel: 300, energia: 120, agua: 50 }, ['energia', 'agua']), 170);
});

test('contas da tela única entram no cálculo igual às 5 telas de antes', () => {
  const padrao = { aluguel: 0, energia: 120, agua: 50, gas: 60, internet: 80 };
  const base = estadoCompleto();
  // Antes: { aluguel, energia, agua, gas, internet } montado cartão a cartão.
  const antes = { ...base, contas: { aluguel: 0, energia: 120, agua: 50, gas: 0, internet: 80 } };
  const agora = { ...base, contas: H.contasParaGravar(H.contasPreenchidas({ aluguel: 0, gas: 0 }, padrao, null)) };
  assert.deepEqual(agora.contas, antes.contas);
  assert.equal(V2.pilhaDoPreco(agora).preco, V2.pilhaDoPreco(antes).preco);
});

test('retomada: estado do tempo de um cartão por conta', () => {
  const e = estadoCompleto();
  // Parou no 3º cartão (água): aluguel e luz respondidos; o resto volta a vir preenchido.
  const r = H.retomada({ fase: 'contas', estado: { ...e, contas: { aluguel: 100, energia: 150, agua: 0, gas: 0, internet: 0 }, _ui: { passo: 'contas', contaIdx: 2 } } });
  assert.equal(r.passo, 'contas');
  assert.deepEqual(r.estado.contas, { aluguel: 100, energia: 150 });
  // Parou no aluguel: volta para a pergunta do aluguel.
  const r0 = H.retomada({ fase: 'contas', estado: { ...e, contas: { aluguel: 0, energia: 0, agua: 0, gas: 0, internet: 0 }, _ui: { passo: 'contas', contaIdx: 0 } } });
  assert.equal(r0.passo, 'aluguel');
  // Contas já completas (sem contaIdx): fica onde estava.
  assert.equal(H.retomada({ fase: 'contas', estado: { ...e, _ui: { passo: 'contas' } } }).passo, 'contas');
});

// ── "O que acabou de entrar" na pilha (17/12/2026) ──────────────────────

test('textoEntrou (rodada 3): frase de leigo, parte do preço + valor em cada unidade', () => {
  assert.equal(H.textoEntrou('salario', 0.3412), 'Seu salário: + R$\u00A00,34 em cada unidade');
  assert.equal(H.textoEntrou('contas', 0.1), 'Contas do mês: + R$\u00A00,10 em cada unidade');
  assert.equal(H.textoEntrou('pagamento', 0.07), 'Taxas do cartão e do Pix: + R$\u00A00,07 em cada unidade');
  assert.equal(H.textoEntrou('maquininha', 0.02), 'Taxas do cartão e do Pix: + R$\u00A00,02 em cada unidade');
  assert.equal(H.textoEntrou('perdas', 0.03), 'Perdas: + R$\u00A00,03 em cada unidade');
  assert.equal(H.textoEntrou('lucro', 0.49, 'fatia'), 'Lucro do negócio: + R$\u00A00,49 em cada fatia');
  assert.equal(H.textoEntrou('precos', -0.05), 'Ingredientes e embalagem: − R$\u00A00,05 em cada unidade');
  assert.equal(H.textoEntrou('faturamento', 0.59), 'Salário e contas divididos pelas vendas: + R$\u00A00,59 em cada unidade');
  assert.equal(H.textoEntrou('faturamento', -0.3), 'Salário e contas divididos pelas vendas: − R$\u00A00,30 em cada unidade');
  assert.deepEqual(H.linhaEntrou('faturamento', -0.3), { texto: 'Salário e contas divididos pelas vendas: − R$\u00A00,30 em cada unidade', sinal: -1 });
  assert.equal(H.textoEntrou('salario', 0.004), null);
  assert.equal(H.textoEntrou('xyz', 1), null);
  for (const p of ['salario', 'contas', 'faturamento', 'lucro']) {
    assert.ok(!/entrou|subiu|baixou/.test(H.textoEntrou(p, 0.5)), `sem "entrou/subiu" em ${p}`);
  }
  assert.equal(H.fmtReais2(1234.5), 'R$\u00A01.234,50');
});

// ── Rodada 3 (17/12/2026) ───────────────────────────────────────────────

test('pagamento em 2 telas: a da maquininha some quando tudo vem no Pix', () => {
  const e = H.estadoInicial();
  assert.equal(H.proximoPasso('pagamento', { ...e, pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 } }, 'completo'), 'maquininha');
  assert.equal(H.proximoPasso('maquininha', e, 'completo'), 'perdas');
  const soPix = { ...e, pagamento: { cartao: 0, taxaCartao: 0.035, taxaPix: 0 } };
  assert.equal(H.proximoPasso('pagamento', soPix, 'completo'), 'perdas');
  assert.equal(H.passoAnterior('perdas', soPix, 'completo'), 'pagamento');
  assert.equal(H.passoAnterior('perdas', { ...e, pagamento: { cartao: 1 } }, 'completo'), 'maquininha');
  assert.equal(H.faseDoPasso('maquininha'), 'vendas');
  // Retomada parada na tela da maquininha continua nela.
  const ing = { nome: 'Leite condensado', quantidade: 395, unidade: 'g', precoCompra: 18.99, qtdCompra: 1, unidadeCompra: 'kg' };
  const r = H.retomada({ estado: { ...e, receita: { rende: 21, ingredientes: [ing] }, _ui: { ...e._ui, passo: 'maquininha' } } });
  assert.equal(r.passo, 'maquininha');
});

/** Brigadeiro de referência do SPEC (o mesmo de __tests__/precoPorPartes.test.mjs). */
function brigadeiroRef() {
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
  };
}

function contaRef() {
  const p = V2.pilhaDoPreco(brigadeiroRef());
  return {
    p,
    conta: { custo: p.custo, fixasPerc: p.percentuais.fixas, variaveisPerc: p.percentuais.taxas, perdasPerc: p.percentuais.perdas, faturamento: p.faturamentoUsado },
  };
}

test('cobra hoje: Brigadeiro de referência — R$\u00A03,27 dá R$\u00A00,49 de lucro (15% das vendas no mês)', () => {
  const { p, conta } = contaRef();
  perto(p.custo, 0.6795738, 1e-7);
  assert.equal(p.preco, 3.27);
  perto(conta.fixasPerc, 2442.05 / 4000, 1e-12);
  perto(conta.variaveisPerc, 0.021, 1e-12);
  perto(conta.perdasPerc, 0.05, 1e-12);
  const r = H.lucroCobrando(3.27, conta);
  assert.equal(Math.round(r.lucro * 100) / 100, 0.49);
  assert.equal(r.ganha, true);
  // No preço calculado sem arredondar, o mês dá exatamente 15% das vendas.
  perto(H.lucroCobrando(p.precoExato, conta).lucroMes, 4000 * 0.15, 1e-9);
});

test('cobra hoje: cobrando R$\u00A03,00 → 3,00 − custo × 1,05 − 3,00 × (2442,05/4000 + 0,021)', () => {
  const { p, conta } = contaRef();
  const esperado = 3 - p.custo * 1.05 - 3 * (2442.05 / 4000 + 0.021);
  const r = H.lucroCobrando(3, conta);
  perto(r.lucro, esperado, 1e-12);
  assert.equal(Math.round(r.lucro * 100) / 100, 0.39);
  perto(r.lucroMes, (4000 / 3) * esperado, 1e-9);
  const t = H.textoCobrando(3, r, { porcao: 'unidade', produto: 'Brigadeiro', faturamento: 4000 });
  assert.equal(t.titulo, 'Cobrando R$\u00A03,00, você ganha R$\u00A00,39 em cada brigadeiro');
  assert.equal(t.mes, `No fim do mês, vendendo cerca de 1.333 brigadeiros, sobram ${H.fmtReais2((4000 / 3) * esperado)} para o negócio, além do seu salário.`);
});

test('cobra hoje: abaixo do custo de tudo vira prejuízo, em vermelho e com o mês', () => {
  const { p, conta } = contaRef();
  const r = H.lucroCobrando(1.5, conta);
  const esperado = 1.5 - p.custo * 1.05 - 1.5 * (2442.05 / 4000 + 0.021);
  perto(r.lucro, esperado, 1e-12);
  assert.equal(r.ganha, false);
  assert.equal(r.empata, false);
  const t = H.textoCobrando(1.5, r, { porcao: 'fatia', produto: 'Bolo', faturamento: 4000 });
  assert.equal(t.titulo, `Cobrando R$\u00A01,50, você perde ${H.fmtReais2(Math.abs(esperado))} em cada fatia`);
  assert.match(t.mes, /^No fim do mês, vendendo cerca de 2\.667 fatias, são R\$\s[\d.,]+ a menos, que faltam para pagar seu salário e as contas\.$/);
  // Sem valor (ou inválido): nada.
  assert.equal(H.lucroCobrando(0, conta), null);
  assert.equal(H.lucroCobrando(null, conta), null);
  assert.equal(H.textoCobrando(1, null), null);
});

// ── Rodada 5: "Continuar" só com a resposta dada; Funcionário(s) ────────────
test('pagamentoPodeSeguir: o que aparece marcado vale; tudo no Pix pede a taxa do Pix', () => {
  assert.equal(H.pagamentoPodeSeguir({ cartao: 0.6 }).podeSeguir, true, 'A33: 60% já marcado conta como escolhido');
  assert.equal(H.pagamentoPodeSeguir({ cartao: 0.5 }, { editado: true }).podeSeguir, true);
  const pix = H.pagamentoPodeSeguir({ cartao: 0, taxaPix: 0 }, { editado: true });
  assert.equal(pix.podeSeguir, false, 'tudo no Pix sem responder a taxa');
  assert.equal(pix.pixRespondido, false);
  assert.equal(H.pagamentoPodeSeguir({ cartao: 0, taxaPix: 0, pixOk: true }, { editado: true }).podeSeguir, true);
  assert.equal(H.pagamentoPodeSeguir({ cartao: 0, taxaPix: 0 }, { respondidoAntes: true }).podeSeguir, true, 'resposta de antes vale');
});

test('impostoPodeSeguir: MEI com DAS, empresa com % escolhida, sem CNPJ direto', () => {
  assert.equal(H.impostoPodeSeguir(null), false);
  assert.equal(H.impostoPodeSeguir('mei', { das: 82.05 }), true);
  assert.equal(H.impostoPodeSeguir('mei', { das: 0 }), false);
  assert.equal(H.impostoPodeSeguir('empresa', { perc: null }), false, 'nada de % automático');
  assert.equal(H.impostoPodeSeguir('empresa', { perc: 0.06 }), true);
  assert.equal(H.impostoPodeSeguir('empresa', { perc: 0.6 }), false);
  assert.equal(H.impostoPodeSeguir('nenhum'), true);
});

test('extrasPreenchidos: "Funcionários" com encargos e os nomes antigos caem nela', () => {
  const f = H.CONTAS_SUGERIDAS.find((c) => c.descricao === 'Funcionários');
  assert.ok(f && /INSS/.test(f.dica) && /FGTS/.test(f.dica));
  const l = H.extrasPreenchidos([{ descricao: 'Funcionário ou ajudante', valor: 2000 }, { descricao: 'Aluguel da máquina', valor: 50 }]);
  assert.equal(l.find((x) => x.descricao === 'Funcionários').valor, 2000);
  const l2 = H.extrasPreenchidos([{ descricao: 'Funcionário(s)', valor: 1500 }]);
  assert.equal(l2.find((x) => x.descricao === 'Funcionários').valor, 1500);
  assert.equal(l2.length, H.CONTAS_SUGERIDAS.length, 'não duplica com o nome da rodada 5');
  assert.equal(l.filter((x) => /ajudante/.test(x.descricao)).length, 0, 'não duplica com o nome antigo');
  assert.ok(l.some((x) => x.descricao === 'Aluguel da máquina' && !x.sugerida));
});

test('retomada parada na tela antiga do rendimento abre a tela da receita', () => {
  const base = H.estadoInicial();
  const receita = { rende: 4, ingredientes: [{ nome: 'Farinha', quantidade: 500, unidade: 'g' }], embalagem: null };
  const r = H.retomada({ estado: { ...base, receita, _ui: { ...base._ui, passo: 'rende' } } });
  assert.equal(r.passo, 'receita');
  assert.equal(r.estado.receita.rende, 4);
  // Quem digitou o custo da receita inteira continua na tela do rendimento.
  const custo = H.retomada({ estado: { ...base, receita, _ui: { ...base._ui, passo: 'rende', semReceita: true } } });
  assert.equal(custo.passo, 'rende');
});
