/**
 * Testes — contas das telas de Relatórios (src/utils/relatorios.js).
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/relatorios.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  indiceDoMes, calcTendenciaFaturamento, precoSugeridoProduto,
  semPrecoDoDono, classificarIdadePrecos, statsPorCategoria,
  selecionarAtencao, vendeNoPrejuizo, deveSugerirAumento, textoAtencao, aplicarCustoAtualPreparos,
} from '../src/utils/relatorios.js';
import { buildPricingConfig, calcMarkup } from '../src/utils/calculations.js';
import { MARCA_VALOR_ESTIMADO } from '../src/utils/insumoDisplay.js';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const fatDe = (valores) => valores.map((valor, i) => ({ id: i + 1, mes: MESES[i], valor }));
const OUTUBRO = new Date(2026, 9, 16);
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `esperado ${b}, veio ${a}`);

test('indiceDoMes: nomes curtos do Financeiro, acentos/caixa e números', () => {
  assert.equal(indiceDoMes('Jan'), 0);
  assert.equal(indiceDoMes('Set'), 8);
  assert.equal(indiceDoMes('março'), 2);
  assert.equal(indiceDoMes('DEZ'), 11);
  assert.equal(indiceDoMes('10'), 9);
  assert.equal(indiceDoMes(undefined), -1);
  assert.equal(indiceDoMes('xyz'), -1);
});

test('tendência: faturamento estável (média repetida nos 12 meses) não gera card', () => {
  assert.equal(calcTendenciaFaturamento(fatDe(Array(12).fill(8000)), OUTUBRO), null);
});

test('tendência: menos de 2 meses preenchidos → null', () => {
  assert.equal(calcTendenciaFaturamento([], OUTUBRO), null);
  assert.equal(calcTendenciaFaturamento(fatDe([5000]), OUTUBRO), null);
  assert.equal(calcTendenciaFaturamento(fatDe([5000, 0, 0]), OUTUBRO), null);
});

test('tendência: compara os dois meses mais recentes até hoje, não a ordem alfabética', () => {
  // Jan..Dez preenchidos; hoje = outubro → setembro → outubro.
  const fat = fatDe([1, 2, 3, 4, 5, 6, 7, 8, 9000, 9900, 50, 60]);
  const t = calcTendenciaFaturamento(fat, OUTUBRO);
  assert.equal(t.mesDe, 'setembro');
  assert.equal(t.mesPara, 'outubro');
  assert.equal(t.direcao, 'subiu');
  assert.equal(t.variacaoTexto, '10,0');
  perto(t.variacaoPct, 10);
});

test('tendência: pula meses vazios e queda vem como "desceu"', () => {
  const fat = fatDe([10000, 8000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const t = calcTendenciaFaturamento(fat, OUTUBRO);
  assert.equal(t.mesDe, 'janeiro');
  assert.equal(t.mesPara, 'fevereiro');
  assert.equal(t.direcao, 'desceu');
  assert.equal(t.variacaoTexto, '20,0');
});

test('tendência: variação que arredonda a 0,0% é neutra ("estavel"), nunca "desceu"', () => {
  const fat = fatDe([5000, 6000, 7000, 7000.2, 0, 0, 0, 0, 0, 0, 0, 0]);
  const t = calcTendenciaFaturamento(fat, new Date(2026, 3, 20));
  assert.equal(t.direcao, 'estavel');
  assert.equal(t.variacaoTexto, '0,0');
});

test('tendência: a ordem das linhas não importa (usa o nome do mês)', () => {
  const fat = fatDe([1000, 2000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).reverse();
  const t = calcTendenciaFaturamento(fat, OUTUBRO);
  assert.equal(t.mesDe, 'janeiro');
  assert.equal(t.mesPara, 'fevereiro');
  assert.equal(t.direcao, 'subiu');
});

test('preço sugerido do relatório = preço sugerido do produto (markup do Financeiro), não custo/0,30', () => {
  const pc = buildPricingConfig({
    cfgs: [{ lucro_desejado: 0.15, margem_seguranca: 0 }],
    fixas: [{ valor: 2000 }], vars: [{ percentual: 0.1 }], fat: [{ valor: 8000 }],
  });
  const custo = 0.54;
  const sugerido = precoSugeridoProduto(custo, { margem_lucro_produto: null }, pc);
  perto(sugerido, custo * calcMarkup(0.25, 0.1, 0.15));
  assert.notEqual(Math.round(sugerido * 100), Math.round((custo / 0.30) * 100));
});

test('preço sugerido respeita a margem própria do produto e a margem de segurança', () => {
  const pc = buildPricingConfig({
    cfgs: [{ lucro_desejado: 0.15, margem_seguranca: 0.1 }],
    fixas: [{ valor: 1000 }], vars: [], fat: [{ valor: 10000 }],
  });
  // Teto no centavo (o mesmo sugerido da ficha e da Entrada).
  const teto = (v) => Math.ceil(Math.round(v * 1e6) / 1e4) / 100;
  perto(precoSugeridoProduto(2, { margem_lucro_produto: 0.3 }, pc), teto(2 * 1.1 * calcMarkup(0.1, 0, 0.3)));
  perto(precoSugeridoProduto(2, {}, pc), teto(2 * 1.1 * pc.markup));
  // 0 gravado pelo Kit/Preço rápido = margem da conta, não "lucro zero"
  perto(precoSugeridoProduto(2, { margem_lucro_produto: 0 }, pc), teto(2 * 1.1 * pc.markup));
});

test('preço sugerido: markup inviável (custos + lucro ≥ 100%) → 0', () => {
  const pc = buildPricingConfig({
    cfgs: [{ lucro_desejado: 0.5 }], fixas: [{ valor: 6000 }], vars: [], fat: [{ valor: 10000 }],
  });
  assert.equal(precoSugeridoProduto(3, {}, pc), 0);
});

test('semPrecoDoDono: mesmo critério do aviso da Home (zerado ou estimado do kit)', () => {
  assert.equal(semPrecoDoDono({ valor_pago: 0 }), true);
  assert.equal(semPrecoDoDono({ valor_pago: null }), true);
  assert.equal(semPrecoDoDono({ valor_pago: 12, marca: MARCA_VALOR_ESTIMADO }), true);
  assert.equal(semPrecoDoDono({ valor_pago: 12, marca: 'Dona Benta' }), false);
});

test('idade do preço: "sem histórico" não conta como desatualizado', () => {
  const now = new Date('2026-10-16T12:00:00Z').getTime();
  const insumos = [{ id: 1, nome: 'Farinha' }, { id: 2, nome: 'Açúcar' }, { id: 3, nome: 'Ovo' }];
  const historico = [
    { materia_prima_id: 1, data: '2026-07-01T00:00:00Z' }, // > 60 dias
    { materia_prima_id: 1, data: '2026-05-01T00:00:00Z' },
    { materia_prima_id: 2, data: '2026-10-01T00:00:00Z' }, // recente
  ];
  const { desatualizados, semHistorico } = classificarIdadePrecos(insumos, historico, now, 60);
  assert.deepEqual(desatualizados.map(i => i.id), [1]);
  assert.ok(desatualizados[0].idadeDias > 100 && desatualizados[0].idadeDias < 110);
  assert.deepEqual(semHistorico.map(i => i.id), [3]);
});

test('stats por categoria: categoria sem item com preço não aparece', () => {
  const stats = statsPorCategoria([
    { nome: 'Farinha', categoria_nome: 'Secos', preco_por_kg: 5 },
    { nome: 'Açúcar', categoria_nome: 'Secos', preco_por_kg: 7 },
    { nome: 'Leite', categoria_nome: 'Laticínios', preco_por_kg: 0 },
    { nome: 'Fermento', categoria_nome: 'Kit', preco_por_kg: 30, marca: MARCA_VALOR_ESTIMADO },
  ]);
  assert.deepEqual(stats.map(c => c.nome), ['Secos']);
  assert.equal(stats[0].count, 2);
  assert.equal(stats[0].media, 6);
  assert.equal(stats[0].min, 5);
  assert.equal(stats[0].max, 7);
});

test('Atenção: inclui prejuízo (margem negativa) e põe o pior primeiro', () => {
  const lista = selecionarAtencao([
    { nome: 'Bolo', margem: 0.05 },
    { nome: 'Pão', margem: -0.2 },
    { nome: 'Torta', margem: 0.3 },
    { nome: 'Café', margem: -0.05 },
    { nome: 'Sem número', margem: NaN },
  ]);
  assert.deepEqual(lista.map(p => p.nome), ['Pão', 'Café', 'Bolo']);
});

test('Atenção: prejuízo vira "você perde R$\u00A0X a cada venda" com o preço sugerido', () => {
  const p = { nome: 'Pão', lucro: -0.42, precoVenda: 1, precoSugerido: 1.8 };
  assert.equal(vendeNoPrejuizo(p), true);
  assert.equal(textoAtencao(p), 'Pão: você perde R$\u00A00,42 a cada venda. O preço sugerido é R$\u00A01,80 (hoje: R$\u00A01,00).');
});

test('Atenção: margem apertada sem prejuízo mantém o texto; sugerido menor não manda aumentar', () => {
  const p = { nome: 'Bolo', lucro: 0.1, precoVenda: 2, precoSugerido: 1.5 };
  assert.equal(vendeNoPrejuizo(p), false);
  assert.equal(deveSugerirAumento(p), false);
  assert.equal(textoAtencao(p), 'Bolo está te custando quase o que você cobra. Revise os custos e o preço desse produto.');
});

test('Atenção: perto da meta mostra a margem real, não "quase o que você cobra"', () => {
  const p = { nome: 'Torta', lucro: 0.9, margem: 0.18, precoVenda: 5, precoSugerido: 4 };
  assert.equal(textoAtencao(p), 'Torta está com margem de 18,0%, abaixo da sua meta. Revise os custos e o preço desse produto.');
});

test('custo das receitas base: usa o custo atual sincronizado; sem Map mantém o gravado', () => {
  const linhas = [
    { produto_id: 1, preparo_id: 10, quantidade_utilizada: 100, custo_por_kg: 5 },
    { produto_id: 1, preparo_id: 11, quantidade_utilizada: 50, custo_por_kg: 8 },
  ];
  const custos = new Map([[10, { custo_por_kg: 7.5, custo_total: 15 }]]);
  assert.deepEqual(aplicarCustoAtualPreparos(linhas, custos).map(l => l.custo_por_kg), [7.5, 8]);
  assert.equal(aplicarCustoAtualPreparos(linhas, null), linhas);
});

// #5 (rodada 4): o bloco "Para onde vai o dinheiro" tem que somar R$\u00A0100.
import { partesDeCem } from '../src/utils/relatorios.js';
test('partesDeCem: as quatro partes somam exatamente R$\u00A0100', () => {
  const casos = [
    { ingredientes: 0.218, fixas: 0.611, variaveis: 0.021 },
    { ingredientes: 1 / 3, fixas: 1 / 3, variaveis: 0.1 },
    { ingredientes: 0.2079, fixas: 0.6105, variaveis: 0.021 },
    { ingredientes: 0.5, fixas: 0.6, variaveis: 0.05 }, // prejuízo
  ];
  for (const c of casos) {
    const p = partesDeCem(c);
    const soma = Math.round((p.ingredientes + p.fixas + p.variaveis + p.lucro) * 100);
    assert.equal(soma, 10000, JSON.stringify({ c, p }));
  }
  const pre = partesDeCem({ ingredientes: 0.5, fixas: 0.6, variaveis: 0.05 });
  assert.ok(pre.lucro < 0);
  assert.equal(pre.lucro, -15);
});

// #9 (rodada 4): sem histórico, a data do cadastro conta; ranking pelo custo nas receitas.
import { rankingCustoNasReceitas } from '../src/utils/relatorios.js';
test('classificarIdadePrecos: ingrediente recém-cadastrado não é "sem data"', () => {
  const now = new Date('2026-12-18T12:00:00Z').getTime();
  const { semHistorico, desatualizados } = classificarIdadePrecos(
    [{ id: 1, created_at: '2026-12-18T10:00:00Z' }, { id: 2, updated_at: '2026-08-01T10:00:00Z' }],
    [], now, 60,
  );
  assert.deepEqual(semHistorico, []);
  assert.deepEqual(desatualizados.map(i => i.id), [2]);
});

test('rankingCustoNasReceitas: leite condensado na frente do cravo caro', () => {
  const insumos = [
    { id: 1, nome: 'Leite condensado', preco_por_kg: 18.99, unidade_medida: 'g' },
    { id: 2, nome: 'Cravo', preco_por_kg: 150, unidade_medida: 'g' },
    { id: 3, nome: 'Sem uso', preco_por_kg: 999, unidade_medida: 'g' },
  ];
  const r = rankingCustoNasReceitas(insumos, [
    { materia_prima_id: 1, quantidade_utilizada: 395 },
    { materia_prima_id: 2, quantidade_utilizada: 2 },
  ]);
  assert.deepEqual(r.map(i => i.id), [1, 2]);
  perto(r[0].custoNasReceitas, 0.395 * 18.99);
  perto(r[0].parte + r[1].parte, 1);
});

// F09 (tour 11): peso pelo uso real nos produtos (inclusive via receita base usada).
import { rankingCustoNosProdutos } from '../src/utils/relatorios.js';
test('rankingCustoNosProdutos: ingrediente só de receita base não usada fica fora; via base usada entra', () => {
  const insumos = [
    { id: 1, nome: 'Leite condensado', preco_por_kg: 18.99, unidade_medida: 'g' },
    { id: 2, nome: 'Chocolate em pó 50%', preco_por_kg: 40, unidade_medida: 'g' },
    { id: 3, nome: 'Creme de leite', preco_por_kg: 20, unidade_medida: 'g' },
    { id: 4, nome: 'Cacau em pó 100%', preco_por_kg: 90, unidade_medida: 'g' },
    { id: 5, nome: 'Coco ralado', preco_por_kg: 30, unidade_medida: 'g' },
    { id: 6, nome: 'Manteiga', preco_por_kg: 50, unidade_medida: 'g' },
  ];
  const produtos = [
    { id: 10, nome: 'Brigadeiro', unidade_rendimento: 'por_unidade', rendimento_unidades: 30 },
    { id: 11, nome: 'Beijinho', unidade_rendimento: 'por_unidade', rendimento_unidades: 30 },
  ];
  const produtoIngredientes = [
    { produto_id: 10, materia_prima_id: 1, quantidade_utilizada: 395 },
    { produto_id: 10, materia_prima_id: 2, quantidade_utilizada: 50 },
    { produto_id: 11, materia_prima_id: 1, quantidade_utilizada: 395 },
    { produto_id: 11, materia_prima_id: 5, quantidade_utilizada: 50 },
  ];
  // Receita base "Massa de brigadeiro" (id 20) não usada; "Base manteiga" (21) usada no Beijinho.
  const preparos = [{ id: 20, custo_por_kg: 30 }, { id: 21, custo_por_kg: 50 }];
  const preparoIngredientes = [
    { preparo_id: 20, materia_prima_id: 3, quantidade_utilizada: 200 },
    { preparo_id: 20, materia_prima_id: 4, quantidade_utilizada: 100 },
    { preparo_id: 21, materia_prima_id: 6, quantidade_utilizada: 100 },
  ];
  const produtoPreparos = [{ produto_id: 11, preparo_id: 21, quantidade_utilizada: 20, unidade_medida: 'g' }];
  const r = rankingCustoNosProdutos({ insumos, produtos, produtoIngredientes, produtoPreparos, preparos, preparoIngredientes });
  const ids = r.map((i) => i.id);
  assert.ok(!ids.includes(3) && !ids.includes(4), 'creme de leite e cacau só estão na base não usada');
  assert.ok(ids.includes(2), 'chocolate em pó do brigadeiro entra');
  assert.ok(ids.includes(6), 'manteiga entra via receita base usada');
  assert.equal(ids[0], 1);
  perto(r.reduce((a, i) => a + i.parte, 0), 1);
  // Com vendas: pondera pelo mês mais recente (só Brigadeiro vendeu em dezembro).
  const v = rankingCustoNosProdutos({
    insumos, produtos, produtoIngredientes, produtoPreparos, preparos, preparoIngredientes,
    vendas: [{ produto_id: 10, data: '2026-11', quantidade: 120 }, { produto_id: 11, data: '2026-10', quantidade: 80 }],
  });
  assert.deepEqual(v.map((i) => i.id), [1, 2]);
  // Sem nenhum produto usando: ranking antigo (todas as receitas).
  assert.ok(rankingCustoNosProdutos({ insumos, preparoIngredientes }).length > 0);
});
