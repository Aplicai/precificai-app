/**
 * Rodada 3 (17/12/2026): comemoração do 2º/3º produto mostra o lucro por
 * unidade. lucroDasLinhas usa a mesma conta da Home (calcLucroPorVenda).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { lucroDasLinhas, lucroPorVendaDoProduto, contaDasLinhas } from '../src/services/lucroProduto.js';
import { textosComemoracaoProduto } from '../src/utils/comemoracaoProduto.js';
import { rotaInicialEntrada } from '../src/utils/perfilSetup.js';

const perto = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

/** Brigadeiro de referência gravado no banco: rende 21, forminha R$ 0,05. */
function linhasBrigadeiro(preco) {
  return {
    produto: { id: 1, nome: 'Brigadeiro', preco_venda: preco, unidade_rendimento: 'por_unidade', rendimento_unidades: 21 },
    ings: [
      { quantidade_utilizada: 395, preco_por_kg: 18.99, unidade_medida: 'g' },
      { quantidade_utilizada: 40, preco_por_kg: 50, unidade_medida: 'g' },
      { quantidade_utilizada: 15, preco_por_kg: 56, unidade_medida: 'g' },
      { quantidade_utilizada: 80, preco_por_kg: 36, unidade_medida: 'g' },
    ],
    embs: [{ quantidade_utilizada: 21, preco_unitario: 0.05 }],
    cfgs: [{ lucro_desejado: 0.15, margem_seguranca: 0.05 }],
    fixas: [{ valor: 2000 }, { valor: 360 }, { valor: 82.05 }],
    vars: [{ percentual: 0.021 }],
    fat: [{ valor: 4000 }],
  };
}

test('lucro por venda do Brigadeiro de referência: R$ 3,27 → R$ 0,49; R$ 3,00 pela fórmula', () => {
  const custo = (395 * 18.99 + 40 * 50 + 15 * 56 + 80 * 36) / 1000 / 21 + 0.05;
  perto(custo, 0.6795738, 1e-7);
  assert.equal(Math.round(lucroDasLinhas(linhasBrigadeiro(3.27)) * 100) / 100, 0.49);
  perto(lucroDasLinhas(linhasBrigadeiro(3)), 3 - custo * 1.05 - 3 * (2442.05 / 4000 + 0.021), 1e-12);
});

test('sem preço ou sem receita: null (não inventa lucro)', () => {
  assert.equal(lucroDasLinhas({ ...linhasBrigadeiro(0) }), null);
  assert.equal(lucroDasLinhas({ ...linhasBrigadeiro(3), ings: [], embs: [] }), null);
  assert.equal(lucroDasLinhas({}), null);
});

test('lucroPorVendaDoProduto: leitura com erro → null; banco falso → mesma conta', async () => {
  const l = linhasBrigadeiro(3.27);
  const db = {
    async getAllAsync(sql) {
      if (/FROM produtos/.test(sql)) return [l.produto];
      if (/produto_ingredientes/.test(sql)) return l.ings;
      if (/produto_preparos/.test(sql)) return [];
      if (/produto_embalagens/.test(sql)) return l.embs;
      if (/configuracao/.test(sql)) return l.cfgs;
      if (/despesas_fixas/.test(sql)) return l.fixas;
      if (/despesas_variaveis/.test(sql)) return l.vars;
      if (/faturamento_mensal/.test(sql)) return l.fat;
      return [];
    },
  };
  perto(await lucroPorVendaDoProduto(db, 1), lucroDasLinhas(l), 1e-12);
  assert.equal(await lucroPorVendaDoProduto(null, 1), null);
  assert.equal(await lucroPorVendaDoProduto(db, 0), null);
});

test('comemoração: preço e lucro lado a lado; lucro desconhecido (null) não vira R$ 0,00', () => {
  const t = textosComemoracaoProduto({ numero: 2, produto: { nome: 'Beijinho', preco: 2.65, lucro: 0.4 } });
  assert.equal(t.valores.nome, 'Beijinho');
  assert.match(t.valores.preco, /2,65/);
  assert.match(t.valores.lucro, /0,40/);
  assert.equal(t.valores.prejuizo, false);
  const p = textosComemoracaoProduto({ numero: 2, produto: { nome: 'Pudim', preco: 5, lucro: -0.5 } });
  assert.equal(p.valores.prejuizo, true);
  assert.match(p.valores.lucro, /0,50/);
  const semLucro = textosComemoracaoProduto({ numero: 2, produto: { nome: 'Beijinho', preco: 2.65, lucro: null } });
  assert.equal(semLucro.valores, null);
  assert.match(semLucro.detalhe, /^Beijinho: R\$\s?2,65\.$/);
});

test('rota inicial: quem já tem produto com preço começa pelo app', () => {
  assert.equal(rotaInicialEntrada({ temIngredientes: false, entradaConcluida: false, temProdutoComPreco: true }), 'MainTabs');
  assert.equal(rotaInicialEntrada({ temIngredientes: false, entradaConcluida: false, temProdutoComPreco: false }), 'Entrada');
});

test('tour desktop v6 (080): contaDasLinhas dá o lucro de qualquer preço e o sugerido (mesma conta)', () => {
  const l = linhasBrigadeiro(0.5);
  const c = contaDasLinhas(l);
  assert.ok(c && c.custo > 0);
  perto(c.lucroCom(3.27), lucroDasLinhas(linhasBrigadeiro(3.27)), 1e-12);
  assert.ok(c.lucroCom(0.5) < 0, 'R$ 0,50 dá prejuízo');
  assert.equal(c.lucroCom(0), null);
  assert.ok(c.sugerido > 0.5);
  // No sugerido o lucro não é negativo.
  assert.ok(c.lucroCom(c.sugerido) >= 0);
  assert.equal(contaDasLinhas({ ...l, ings: [], embs: [] }), null);
});

// Tour v6 (item 11): Atualizar preços mostra o lucro de cada produto.
import { custosPorProduto, lucroComPreco } from '../src/services/lucroProduto.js';
import { buildPricingConfig as _bpc } from '../src/utils/calculations.js';

test('custosPorProduto + lucroComPreco = o mesmo lucro da conta de um produto', () => {
  const l = linhasBrigadeiro(3.27);
  const custos = custosPorProduto({
    produtos: [l.produto, { id: 2, nome: 'Sem receita', preco_venda: 5 }],
    ings: l.ings.map((i) => ({ ...i, produto_id: 1 })),
    embs: l.embs.map((e) => ({ ...e, produto_id: 1 })),
  });
  assert.equal(custos[2], null);
  const pc = _bpc({ cfgs: l.cfgs, fixas: l.fixas, vars: l.vars, fat: l.fat });
  const r = lucroComPreco(3.27, custos[1], pc);
  perto(r.lucro, lucroDasLinhas(l), 1e-12);
  assert.equal(lucroComPreco(0, custos[1], pc), null);
  assert.equal(lucroComPreco(5, null, pc), null);
});
