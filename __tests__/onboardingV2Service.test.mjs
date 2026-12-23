/**
 * Testes — gravação da 1ª entrada (src/services/onboardingV2Service.js) com
 * um banco de mentira em memória (só o SQL que os services usam).
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/onboardingV2Service.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { salvarEntrada, financeiroCompleto, gravarFinanceiro, lerEstadoFinanceiro, filasDoPlano, correcoesDeOrdem, gravarRespostasFinanceiro } from '../src/services/onboardingV2Service.js';
import { pilhaDoPreco, valoresPadrao, custoUnitario, financeiroParaEstado } from '../src/utils/onboardingV2.js';
import { buildPricingConfig, calcPrecoSugerido, calcCustoIngrediente } from '../src/utils/calculations.js';
import { markErrorResult } from '../src/database/dbResult.js';

/** Tabelas em memória: SELECT * FROM t [ORDER BY id] [LIMIT n], INSERT, UPDATE ... WHERE id = ?, DELETE ... WHERE id = ?. */
function bancoFalso(inicial = {}, { erroLeitura } = {}) {
  const t = {};
  let id = 100;
  for (const [k, linhas] of Object.entries(inicial)) t[k] = linhas.map((l) => ({ id: ++id, ...l }));
  const tab = (n) => (t[n] = t[n] || []);
  const escritas = [];
  const valor = (tok, params) => (tok === '?' ? params.shift() : Number(tok));
  return {
    t,
    escritas,
    async getAllAsync(sql) {
      const m = sql.match(/FROM\s+(\w+)/i);
      if (erroLeitura && erroLeitura.test(m[1])) return markErrorResult([]);
      let rows = tab(m[1]).map((r) => ({ ...r }));
      const lim = sql.match(/LIMIT\s+(\d+)/i);
      if (lim) rows = rows.slice(0, Number(lim[1]));
      return rows;
    },
    async getFirstAsync(sql) { return (await this.getAllAsync(sql))[0] || null; },
    async runAsync(sql, args = []) {
      const params = [...args];
      const s = sql.replace(/\s+/g, ' ').trim();
      escritas.push({ sql: s, params: [...args] });
      let m = s.match(/^INSERT INTO (\w+) \(([^)]+)\) VALUES \(([^)]+)\)/i);
      if (m) {
        const cols = m[2].split(',').map((c) => c.trim());
        const vals = m[3].split(',').map((v) => valor(v.trim(), params));
        const row = { id: ++id };
        cols.forEach((c, i) => { row[c] = vals[i]; });
        tab(m[1]).push(row);
        return { lastInsertRowId: row.id, changes: 1 };
      }
      m = s.match(/^UPDATE (\w+) SET (.+) WHERE id = \?$/i);
      if (m) {
        const sets = m[2].split(',').map((x) => x.split('=')[0].trim());
        const vals = sets.map(() => params.shift());
        const alvo = params.shift();
        const row = tab(m[1]).find((r) => r.id === alvo);
        if (row) sets.forEach((c, i) => { row[c] = vals[i]; });
        return { changes: row ? 1 : 0 };
      }
      m = s.match(/^DELETE FROM (\w+) WHERE id = \?$/i);
      if (m) { t[m[1]] = tab(m[1]).filter((r) => r.id !== params[0]); return { changes: 1 }; }
      throw new Error(`SQL não suportado no banco falso: ${s}`);
    },
  };
}

function estadoBase() {
  const v = valoresPadrao('confeitaria');
  return {
    pedido: 'brigadeiro de 25 g', nicho: 'confeitaria', produto: 'Brigadeiro',
    receita: {
      rende: 25,
      ingredientes: [
        { nome: 'Leite condensado', quantidade: 395, unidade: 'g', precoCompra: 7.5, qtdCompra: 395, unidadeCompra: 'g', fonte: 'mercado' },
        { nome: 'Chocolate em pó 50%', quantidade: 40, unidade: 'g', precoCompra: 10, qtdCompra: 200, unidadeCompra: 'g', fonte: 'mercado' },
        { nome: 'Manteiga sem sal', quantidade: 15, unidade: 'g', precoCompra: 28, qtdCompra: 500, unidadeCompra: 'g', fonte: 'mercado' },
        { nome: 'Chocolate granulado', quantidade: 80, unidade: 'g', precoCompra: 18, qtdCompra: 500, unidadeCompra: 'g', fonte: 'usuario' },
      ],
      embalagem: { nome: 'Forminha nº 5', preco: 0.05, quantidade: 1 },
    },
    salario: 2000, contas: { ...v.contas }, mei: true, das: v.das,
    faturamento: 6000, taxaCartao: 0.035, impostoPerc: 0, perdas: 0.05, lucro: 0.15,
    _ui: { qualquer: 'coisa' },
  };
}

/** Preço do produto como a tela do produto calcula, a partir do que ficou no banco. */
function precoDoBanco(db, produtoId) {
  const prod = db.t.produtos.find((p) => p.id === produtoId);
  const mp = new Map(db.t.materias_primas.map((m) => [m.id, m]));
  const em = new Map((db.t.embalagens || []).map((e) => [e.id, e]));
  let total = 0;
  for (const l of db.t.produto_ingredientes.filter((x) => x.produto_id === produtoId)) {
    const m = mp.get(l.materia_prima_id);
    total += calcCustoIngrediente(m.preco_por_kg, l.quantidade_utilizada, m.unidade_medida, m.unidade_medida);
  }
  for (const l of (db.t.produto_embalagens || []).filter((x) => x.produto_id === produtoId)) {
    total += em.get(l.embalagem_id).preco_unitario * l.quantidade_utilizada;
  }
  const cfg = buildPricingConfig({ cfgs: db.t.configuracao, fixas: db.t.despesas_fixas, vars: db.t.despesas_variaveis, fat: db.t.faturamento_mensal });
  return { custo: total / prod.rendimento_unidades, sugerido: calcPrecoSugerido(total / prod.rendimento_unidades, cfg.markup, cfg.margemSeguranca), gravado: prod.preco_venda };
}

test('conta vazia: grava financeiro, segmento e receita; preço = pilha = tela do produto', async () => {
  const db = bancoFalso({ perfil: [{ nome_negocio: '', segmento: '' }] });
  const estado = estadoBase();
  const pilha = pilhaDoPreco(estado);
  const r = await salvarEntrada(db, estado, { financeiroJaFeito: false });

  assert.equal(r.preco, pilha.preco);
  const tela = precoDoBanco(db, r.produtoId);
  assert.equal(tela.gravado, pilha.preco);
  assert.ok(Math.abs(tela.sugerido - pilha.precoExato) < 0.005, `${tela.sugerido} x ${pilha.precoExato}`);

  assert.deepEqual(db.t.despesas_fixas.map((d) => [d.descricao, d.valor]), [
    ['Seu salário', 2000], ['Energia', 120], ['Água', 40], ['Gás', 120], ['Internet e celular', 80], ['MEI (DAS)', 82.05],
  ]);
  assert.deepEqual(db.t.despesas_variaveis.map((d) => [d.descricao, d.percentual]), [['Taxa da maquininha', 0.035]]);
  assert.equal(db.t.faturamento_mensal.length, 12);
  assert.ok(db.t.faturamento_mensal.every((f) => f.valor === 6000));
  assert.equal(db.t.configuracao.length, 1);
  assert.equal(db.t.configuracao[0].lucro_desejado, 0.15);
  assert.equal(db.t.configuracao[0].margem_seguranca, 0.05);
  assert.equal(db.t.perfil[0].segmento, 'Confeitaria');
  assert.equal(db.t.materias_primas.length, 4);
  assert.equal(db.t.embalagens.length, 1);
  assert.equal(db.t.produtos[0].rendimento_unidades, 25);
  // Nada de "Gastos do mês (estimativa)" do garantirFinanceiro por cima das contas.
  assert.equal(db.t.despesas_fixas.some((d) => /estimativa/i.test(d.descricao)), false);
  assert.equal(await financeiroCompleto(db), true);
});

test('MEI + só Pix: sem linha de taxa; o 0% do garantirFinanceiro mantém o Financeiro completo', async () => {
  const db = bancoFalso();
  const estado = { ...estadoBase(), taxaCartao: 0 };
  const r = await salvarEntrada(db, estado, {});
  assert.equal(r.preco, pilhaDoPreco(estado).preco);
  assert.deepEqual(db.t.despesas_variaveis.map((d) => d.percentual), [0]);
  assert.equal(await financeiroCompleto(db), true);
});

test('conta com Financeiro: sem `sobrescrever` a escolha antiga vale; nada duplica', async () => {
  const db = bancoFalso({
    configuracao: [{ lucro_desejado: 0.3, margem_seguranca: 0 }],
    despesas_fixas: [{ descricao: 'Pró-labore', valor: 1500 }, { descricao: 'Aluguel', valor: 800 }, { descricao: 'Luz', valor: 0 }],
    despesas_variaveis: [{ descricao: 'Taxa maquininha', percentual: 0.05 }, { descricao: 'Impostos (Simples)', percentual: 0.06 }],
    faturamento_mensal: [{ mes: 'Jan', valor: 9000 }, { mes: 'Fev', valor: 0 }],
  });
  await gravarFinanceiro(db, estadoBase());
  const fixas = db.t.despesas_fixas.map((d) => [d.descricao, d.valor]);
  assert.deepEqual(fixas, [
    ['Pró-labore', 1500], ['Aluguel', 800], ['Luz', 120], // Luz estava em 0: recebe a resposta
    ['Água', 40], ['Gás', 120], ['Internet e celular', 80], ['MEI (DAS)', 82.05],
  ]);
  assert.deepEqual(db.t.despesas_variaveis.map((d) => [d.descricao, d.percentual]), [['Taxa maquininha', 0.05], ['Impostos (Simples)', 0.06]]);
  assert.equal(db.t.configuracao[0].lucro_desejado, 0.3);
  assert.equal(db.t.configuracao[0].margem_seguranca, 0.05, 'perdas estava em 0');
  assert.equal(db.t.faturamento_mensal.find((f) => f.mes === 'Jan').valor, 9000, 'mês com valor não muda');
  assert.equal(db.t.faturamento_mensal.find((f) => f.mes === 'Fev').valor, 6000);
  assert.equal(db.t.faturamento_mensal.length, 12, 'preenche só os meses que faltam');
});

test('com `sobrescrever`: a resposta nova vale (vendas nos 12 meses), sem criar 2ª linha da categoria', async () => {
  const db = bancoFalso({
    configuracao: [{ lucro_desejado: 0.3, margem_seguranca: 0 }],
    despesas_fixas: [{ descricao: 'Pró-labore', valor: 1500 }, { descricao: 'Aluguel', valor: 800 }],
    despesas_variaveis: [{ descricao: 'Taxa maquininha', percentual: 0.05 }, { descricao: 'Impostos (Simples)', percentual: 0.06 }],
    faturamento_mensal: [{ mes: 'Jan', valor: 9000 }],
  });
  await gravarFinanceiro(db, estadoBase(), { sobrescrever: true }); // aluguel 0, MEI
  const fixas = Object.fromEntries(db.t.despesas_fixas.map((d) => [d.descricao, d.valor]));
  assert.equal(fixas['Pró-labore'], 2000);
  assert.equal(fixas['Seu salário'], undefined, 'não cria outra linha de salário');
  assert.equal(fixas.Aluguel, 0, 'respondeu que não paga aluguel');
  assert.equal(db.t.despesas_variaveis.length, 2);
  assert.equal(db.t.despesas_variaveis[0].percentual, 0.035);
  assert.equal(db.t.despesas_variaveis[1].percentual, 0, 'MEI: imposto é o DAS');
  assert.equal(db.t.configuracao[0].lucro_desejado, 0.15);
  // Resposta (6.000) diferente da média (9.000): os 12 meses ficam com a resposta.
  assert.equal(db.t.faturamento_mensal.length, 12);
  assert.ok(db.t.faturamento_mensal.every((f) => f.valor === 6000));
});

test('Financeiro existente → financeiroParaEstado → confirma → grava: sem duplicar, meses intactos, preço = pilha', async () => {
  const sazonal = [9000, 8000, 7000, 6000, 5000, 4000, 4000, 5000, 6000, 7000, 0, 0];
  const db = bancoFalso({
    perfil: [{ segmento: 'Doces' }],
    configuracao: [{ lucro_desejado: 0.2, margem_seguranca: 0.05 }],
    despesas_fixas: [
      { descricao: 'Luz', valor: 200 }, { descricao: 'Pró-labore', valor: 1500 }, { descricao: 'MEI DAS', valor: 82.05 },
      { descricao: 'Salário da ajudante', valor: 600 }, { descricao: 'Gastos do mês (estimativa)', valor: 900 },
    ],
    despesas_variaveis: [{ descricao: 'Taxas por venda (ajuste depois)', percentual: 0 }, { descricao: 'Taxa iFood', percentual: 0.12 }],
    faturamento_mensal: sazonal.map((valor, i) => ({ mes: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][i], valor })),
  });
  const pre = await lerEstadoFinanceiro(db);
  assert.equal(pre.salario, 1500);
  assert.deepEqual(pre.contas, { aluguel: null, energia: 200, agua: null, gas: null, internet: null });
  assert.equal(pre.mei, true);
  assert.equal(pre.das, 82.05);
  assert.equal(pre.faturamento, 6100);
  assert.equal(pre.taxaCartao, 0);
  assert.equal(pre.outrosFixos, 600, 'salário da ajudante não é o seu');
  assert.equal(pre.faturamentoVaria, true);
  assert.equal(pre.outrosVariaveis, 0.12, 'taxa do iFood fica');
  assert.equal(pre.gastosEstimados, 900);
  assert.equal(pre.lucro, 0.2);

  // A pessoa confirma o que veio preenchido, completa as contas que faltavam
  // com o sugerido e escolhe maquininha 3,5%.
  const v = valoresPadrao('confeitaria');
  const estado = { ...estadoBase(), ...pre,
    contas: Object.fromEntries(Object.entries(pre.contas).map(([k, x]) => [k, x ?? v.contas[k]])),
    taxaCartao: 0.035, impostoPerc: 0 };
  const pilha = pilhaDoPreco(estado);
  const r = await salvarEntrada(db, estado, { financeiroJaFeito: false, sobrescrever: true });

  const fixas = db.t.despesas_fixas.map((d) => [d.descricao, d.valor]);
  assert.deepEqual(fixas, [
    ['Luz', 200], ['Pró-labore', 1500], ['MEI DAS', 82.05], ['Salário da ajudante', 600], ['Gastos do mês (estimativa)', 0],
    ['Água', 40], ['Gás', 120], ['Internet e celular', 80],
  ]);
  assert.deepEqual(db.t.despesas_variaveis.map((d) => [d.descricao, d.percentual]), [['Taxa da maquininha', 0.035], ['Taxa iFood', 0.12]]);
  assert.deepEqual(db.t.faturamento_mensal.map((f) => f.valor), sazonal, 'resposta = média: meses sazonais intactos');
  assert.equal(db.t.perfil[0].segmento, 'Doces', 'segmento da pessoa fica');
  assert.equal(r.preco, pilha.preco, 'preço gravado = pilha');
  const tela = precoDoBanco(db, r.produtoId);
  assert.ok(Math.abs(tela.sugerido - pilha.precoExato) < 0.005);
});

test('MEI com "Taxa iFood": a taxa de plataforma nunca vai a 0', async () => {
  const db = bancoFalso({ despesas_variaveis: [{ descricao: 'Taxa iFood', percentual: 0.12 }] });
  await gravarFinanceiro(db, estadoBase(), { sobrescrever: true });
  assert.equal(db.t.despesas_variaveis.find((d) => d.descricao === 'Taxa iFood').percentual, 0.12);
  assert.ok(db.t.despesas_variaveis.some((d) => d.descricao === 'Taxa da maquininha'));
});

test('bloqueado pelas linhas que já existem: lança antes de gravar qualquer coisa', async () => {
  const db = bancoFalso({ despesas_fixas: [{ descricao: 'Funcionária', valor: 5000 }] });
  await assert.rejects(() => salvarEntrada(db, estadoBase(), {}), /somam/);
  assert.equal(db.escritas.length, 0);
});

test('2º produto (financeiroJaFeito): não mexe no Financeiro e usa o que está no banco', async () => {
  const db = bancoFalso();
  await salvarEntrada(db, estadoBase(), {});
  const antes = db.escritas.length;
  const fixasAntes = JSON.stringify(db.t.despesas_fixas);
  // Estado da 2ª entrada: só a Fase 1 (o resto null).
  const segundo = { pedido: 'bolo de pote', nicho: 'confeitaria', produto: 'Bolo de pote', receita: { rende: 10, ingredientes: [
    { nome: 'Leite condensado', quantidade: 790, unidade: 'g', precoCompra: 7.5, qtdCompra: 395, unidadeCompra: 'g' },
    { nome: 'Farinha de trigo', quantidade: 200, unidade: 'g', precoCompra: 6, qtdCompra: 1, unidadeCompra: 'kg' },
  ], embalagem: { nome: 'Pote 250 ml com tampa', preco: 0.9, quantidade: 1 } },
  salario: null, contas: null, mei: null, das: null, faturamento: null, taxaCartao: null, impostoPerc: null, perdas: null, lucro: null };
  const r = await salvarEntrada(db, segundo, { financeiroJaFeito: true });
  assert.equal(JSON.stringify(db.t.despesas_fixas), fixasAntes);
  const novas = db.escritas.slice(antes).map((w) => w.sql.split(' ').slice(0, 3).join(' '));
  assert.ok(novas.every((s) => /INSERT INTO (materias_primas|embalagens|produtos|produto_|categorias_produtos)/.test(s) || /UPDATE (materias_primas|embalagens)/.test(s)), novas.join(' | '));
  assert.equal(db.t.materias_primas.filter((m) => m.nome === 'Leite condensado').length, 1, 'reaproveita o ingrediente da conta');
  const tela = precoDoBanco(db, r.produtoId);
  assert.equal(tela.gravado, r.preco);
  assert.ok(Math.abs(tela.sugerido - r.preco) < 0.006);
  // Mesmo preço que a pilha daria com as respostas da 1ª entrada.
  const comoPrimeira = pilhaDoPreco({ ...estadoBase(), ...segundo, salario: 2000, contas: estadoBase().contas, mei: true, das: 82.05, faturamento: 6000, taxaCartao: 0.035, impostoPerc: 0, perdas: 0.05, lucro: 0.15 });
  assert.equal(r.preco, comoPrimeira.preco);
});

test('bloqueado (≥ 100%): não grava nada e explica', async () => {
  const db = bancoFalso();
  await assert.rejects(() => salvarEntrada(db, { ...estadoBase(), faturamento: 2000 }, {}), /somam/);
  assert.equal(db.escritas.length, 0);
});

test('sem produto, sem ingrediente ou sem preço nenhum: erro claro, nada gravado', async () => {
  const db = bancoFalso();
  await assert.rejects(() => salvarEntrada(db, { ...estadoBase(), produto: ' ' }, {}), /nome do produto/);
  await assert.rejects(() => salvarEntrada(db, { ...estadoBase(), receita: { rende: 1, ingredientes: [] } }, {}), /ingrediente/);
  const semPreco = estadoBase();
  semPreco.receita = { rende: 10, ingredientes: [{ nome: 'Coco', quantidade: 100, unidade: 'g', precoCompra: null }], embalagem: null };
  await assert.rejects(() => salvarEntrada(db, semPreco, {}), /preço/);
  assert.equal(db.escritas.length, 0);
});

test('leitura com erro ([] marcado) lança em vez de virar "Financeiro vazio"', async () => {
  const db = bancoFalso({}, { erroLeitura: /despesas_fixas/ });
  await assert.rejects(() => salvarEntrada(db, estadoBase(), {}));
  assert.equal(db.escritas.length, 0, 'nada gravado pela metade');
  await assert.rejects(() => financeiroCompleto(db));
});

test('gravação recusada (modo só leitura) sobe o erro', async () => {
  const db = bancoFalso();
  db.runAsync = async () => { throw new Error('Seu teste grátis acabou'); };
  await assert.rejects(() => salvarEntrada(db, estadoBase(), {}), /teste grátis/);
});

test('financeiroCompleto: falso com parte faltando', async () => {
  assert.equal(await financeiroCompleto(bancoFalso()), false);
  assert.equal(await financeiroCompleto(bancoFalso({
    configuracao: [{ lucro_desejado: 0.15 }], faturamento_mensal: [{ mes: 'Jan', valor: 5000 }], despesas_fixas: [{ descricao: 'x', valor: 1 }],
  })), false, 'sem custo por venda');
  assert.equal(await financeiroCompleto(bancoFalso({
    configuracao: [{ lucro_desejado: 0.15 }], faturamento_mensal: [{ mes: 'Jan', valor: 5000 }], despesas_fixas: [{ descricao: 'x', valor: 1 }], despesas_variaveis: [{ descricao: 'y', percentual: 0 }],
  })), true);
});

test('custoUnitario bate com o custo que fica no banco', async () => {
  const db = bancoFalso();
  const estado = estadoBase();
  const r = await salvarEntrada(db, estado, {});
  const cu = custoUnitario(estado);
  assert.ok(Math.abs(precoDoBanco(db, r.produtoId).custo - (cu.ingredientes + cu.embalagem)) < 1e-9);
});

test('vendas: média depois de gravar = faturamento da pilha (com e sem mudar a resposta)', async () => {
  const sazonal = [9000, 3000, 0];
  for (const resposta of [null, 7000]) {
    const db = bancoFalso({ faturamento_mensal: sazonal.map((valor, i) => ({ mes: ['Jan', 'Fev', 'Mar'][i], valor })) });
    const pre = await lerEstadoFinanceiro(db);
    const estado = { ...estadoBase(), faturamento: resposta ?? pre.faturamento };
    const pilha = pilhaDoPreco(estado);
    const r = await salvarEntrada(db, estado, { sobrescrever: true });
    const cfgMedia = db.t.faturamento_mensal.filter((f) => f.valor > 0);
    const media = cfgMedia.reduce((a, f) => a + f.valor, 0) / cfgMedia.length;
    assert.equal(media, pilha.faturamentoUsado, `resposta ${resposta}`);
    assert.equal(r.preco, pilha.preco);
    if (resposta) assert.equal(db.t.faturamento_mensal.length, 12, 'resposta nova vale para os 12 meses');
    else assert.deepEqual(db.t.faturamento_mensal.map((f) => f.valor), sazonal, 'mesma média: nada muda');
  }
});

test('cartões repetidos: a resposta vira o total (1ª linha = resposta, as outras 0)', async () => {
  const vars = [{ descricao: 'Cartão crédito', percentual: 0.04 }, { descricao: 'Cartão débito', percentual: 0.02 }, { descricao: 'Taxa iFood', percentual: 0.12 }];
  const db = bancoFalso({ despesas_variaveis: vars });
  const pre = await lerEstadoFinanceiro(db);
  const estado = { ...estadoBase(), outrosVariaveis: pre.outrosVariaveis, taxaCartao: 0.035 };
  const pilha = pilhaDoPreco(estado);
  const r = await salvarEntrada(db, estado, { sobrescrever: true });
  assert.deepEqual(db.t.despesas_variaveis.map((d) => [d.descricao, d.percentual]), [['Cartão crédito', 0.035], ['Cartão débito', 0], ['Taxa iFood', 0.12]]);
  assert.equal(r.preco, pilha.preco);

  // Confirmou a soma (6%): nada muda.
  const db2 = bancoFalso({ despesas_variaveis: vars });
  const pre2 = await lerEstadoFinanceiro(db2);
  await gravarFinanceiro(db2, { ...estadoBase(), taxaCartao: pre2.taxaCartao }, { sobrescrever: true });
  assert.deepEqual(db2.t.despesas_variaveis.map((d) => d.percentual), [0.04, 0.02, 0.12]);
});

test('contas juntas ("Água e luz") e MEI com imposto %: a linha fica e o preço = pilha', async () => {
  const db = bancoFalso({
    despesas_fixas: [{ descricao: 'Água e luz', valor: 300 }],
    despesas_variaveis: [{ descricao: 'Impostos', percentual: 0.06 }, { descricao: 'Taxa iFood', percentual: 0.12 }],
  });
  const pre = await lerEstadoFinanceiro(db);
  const v = valoresPadrao('confeitaria');
  // MEI respondido na tela, contas já na linha junta ficam 0.
  const estado = { ...estadoBase(), contas: Object.fromEntries(Object.entries(pre.contas).map(([k, x]) => [k, x ?? v.contas[k]])),
    outrosFixos: pre.outrosFixos, outrosVariaveis: pre.outrosVariaveis, impostoPerc: pre.impostoPerc };
  const pilha = pilhaDoPreco(estado);
  const r = await salvarEntrada(db, estado, { sobrescrever: true });
  const fixas = db.t.despesas_fixas.map((d) => d.descricao);
  assert.ok(!fixas.includes('Energia') && !fixas.includes('Água'), 'não duplica o que já está em "Água e luz"');
  assert.equal(db.t.despesas_fixas.find((d) => d.descricao === 'Água e luz').valor, 300);
  assert.equal(db.t.despesas_variaveis.find((d) => d.descricao === 'Taxa iFood').percentual, 0.12);
  assert.equal(r.preco, pilha.preco);
});

// ── Velocidade (17/12/2026): gravações ao mesmo tempo, mesmo resultado ────

test('filasDoPlano: cada INSERT sozinho; UPDATEs da mesma linha juntos, na ordem', () => {
  const ops = [
    { tabela: 'faturamento_mensal', acao: 'insert', campos: { mes: 'Jan', valor: 1 } },
    { tabela: 'configuracao', acao: 'update', id: 1, campos: { lucro_desejado: 0.2 } },
    { tabela: 'despesas_fixas', acao: 'update', id: 5, campos: { valor: 0 } },
    { tabela: 'configuracao', acao: 'update', id: 1, campos: { margem_seguranca: 0.05 } },
    { tabela: 'faturamento_mensal', acao: 'insert', campos: { mes: 'Fev', valor: 1 } },
  ];
  const f = filasDoPlano(ops);
  assert.equal(f.length, 4);
  assert.deepEqual(f[1].map((o) => Object.keys(o.campos)[0]), ['lucro_desejado', 'margem_seguranca']);
});

test('correcoesDeOrdem: k-ésimo menor id fica com a k-ésima linha; na ordem, nada', () => {
  const ops = ['Jan', 'Fev', 'Mar'].map((mes) => ({ campos: { mes, valor: 10 } }));
  assert.deepEqual(correcoesDeOrdem(ops, [1, 2, 3]), []);
  assert.deepEqual(correcoesDeOrdem(ops, [3, 1, 2]), [
    { id: 1, campos: { mes: 'Jan', valor: 10 } }, { id: 2, campos: { mes: 'Fev', valor: 10 } }, { id: 3, campos: { mes: 'Mar', valor: 10 } },
  ]);
  assert.deepEqual(correcoesDeOrdem(ops, [1, null, 3]), []);
});

test('gravação fora de ordem (rede): mesmas linhas, na mesma ordem de id, que uma por vez', async () => {
  // Banco que demora um tempo diferente em cada INSERT: os ids saem embaralhados.
  const lento = () => {
    const db = bancoFalso({ perfil: [{ nome_negocio: '', segmento: '' }] });
    const original = db.runAsync.bind(db);
    let n = 0;
    db.runAsync = async (sql, args) => {
      n += 1;
      if (/^\s*INSERT/i.test(sql)) await new Promise((ok) => setTimeout(ok, (n * 7) % 13));
      return original(sql, args);
    };
    return db;
  };
  const rapido = bancoFalso({ perfil: [{ nome_negocio: '', segmento: '' }] });
  const db = lento();
  const estado = estadoBase();
  const a = await salvarEntrada(rapido, estado, { financeiroJaFeito: false });
  const b = await salvarEntrada(db, estado, { financeiroJaFeito: false });
  assert.equal(b.preco, a.preco);
  const porId = (l, cols) => [...l].sort((x, y) => x.id - y.id).map((r) => cols.map((c) => r[c]));
  assert.deepEqual(porId(db.t.faturamento_mensal, ['mes', 'valor']), porId(rapido.t.faturamento_mensal, ['mes', 'valor']));
  assert.deepEqual(porId(db.t.faturamento_mensal, ['mes']).flat(), ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']);
  assert.deepEqual(porId(db.t.despesas_fixas, ['descricao', 'valor']), porId(rapido.t.despesas_fixas, ['descricao', 'valor']));
  assert.deepEqual(porId(db.t.despesas_variaveis, ['descricao', 'percentual']), porId(rapido.t.despesas_variaveis, ['descricao', 'percentual']));
  // Receita: a lista de ingredientes do produto fica na ordem da receita.
  const nomes = (bd, id) => [...bd.t.produto_ingredientes].filter((l) => l.produto_id === id).sort((x, y) => x.id - y.id)
    .map((l) => bd.t.materias_primas.find((m) => m.id === l.materia_prima_id).nome);
  assert.deepEqual(nomes(db, b.produtoId), nomes(rapido, a.produtoId));
});

test('conta nova com rede lenta: nenhum UPDATE em faturamento_mensal (índice único user_id+mes)', async () => {
  // Bug 17/12: reordenar meses trocando campos entre linhas batia no índice
  // único e o "Montando seu preço" falhava. Linhas novas da mesma tabela vão
  // em fila, na ordem; nada precisa ser reordenado.
  const db = bancoFalso({ perfil: [{ nome_negocio: '', segmento: '' }] });
  const original = db.runAsync.bind(db);
  const updatesFat = [];
  let n = 0;
  db.runAsync = async (sql, args) => {
    n += 1;
    if (/^\s*INSERT/i.test(sql)) await new Promise((ok) => setTimeout(ok, (n * 7) % 13));
    if (/^\s*UPDATE\s+faturamento_mensal/i.test(sql)) updatesFat.push(sql);
    return original(sql, args);
  };
  await salvarEntrada(db, estadoBase(), { financeiroJaFeito: false });
  assert.deepEqual(updatesFat, []);
  const meses = [...db.t.faturamento_mensal].sort((x, y) => x.id - y.id).map((r) => r.mes);
  assert.deepEqual(meses, ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']);
});

// ── Financeiro: imposto, Pix × cartão e perdas por partes (17/12/2026) ──

test('gravarRespostasFinanceiro: troca MEI → empresa, grava taxa média e perdas combinadas, sem duplicar', async () => {
  const db = bancoFalso({
    configuracao: [{ lucro_desejado: 0.15, margem_seguranca: 0.05 }],
    faturamento_mensal: [],
    despesas_fixas: [{ descricao: 'Seu salário', valor: 2000 }, { descricao: 'MEI (DAS)', valor: 82.05 }],
    despesas_variaveis: [{ descricao: 'Taxa da maquininha', percentual: 0.035 }],
  });
  await gravarRespostasFinanceiro(db, {
    mei: false, das: null, impostoPerc: 0.06,
    pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 },
    perdasProducao: 0.05, perdasDepois: 0.05,
  });
  const das = db.t.despesas_fixas.find((d) => d.descricao === 'MEI (DAS)');
  assert.equal(das.valor, 0, 'DAS vai a 0 (não apaga)');
  assert.equal(db.t.despesas_fixas.find((d) => d.descricao === 'Seu salário').valor, 2000, 'salário não muda');
  assert.equal(db.t.despesas_variaveis.length, 2);
  assert.ok(Math.abs(db.t.despesas_variaveis.find((d) => /maquin/.test(d.descricao)).percentual - 0.021) < 1e-9);
  assert.ok(Math.abs(db.t.despesas_variaveis.find((d) => d.descricao === 'Impostos').percentual - 0.06) < 1e-9);
  assert.ok(Math.abs(db.t.configuracao[0].margem_seguranca - 0.1025) < 1e-9);
  assert.equal(db.t.configuracao[0].lucro_desejado, 0.15);
  assert.equal(db.t.faturamento_mensal.length, 0, 'não cria meses');
  // De volta para MEI: imposto % a 0, DAS volta.
  await gravarRespostasFinanceiro(db, { mei: true, das: 82.05, impostoPerc: 0 });
  assert.equal(db.t.despesas_fixas.find((d) => d.descricao === 'MEI (DAS)').valor, 82.05);
  assert.equal(db.t.despesas_variaveis.find((d) => d.descricao === 'Impostos').percentual, 0);
  assert.equal(db.t.despesas_fixas.length, 2);
});

test('tour 11: com insertManyAsync, linhas novas da mesma tabela vão num INSERT só, mesmas linhas e ordem', async () => {
  const comLote = () => {
    const db = bancoFalso({ perfil: [{ nome_negocio: '', segmento: '' }] });
    db.lotes = [];
    db.insertManyAsync = async (sql, lista) => {
      db.lotes.push({ tabela: sql.match(/INTO\s+(\w+)/i)[1], n: lista.length });
      const out = [];
      for (const params of lista) out.push(await db.runAsync(sql, params));
      return out;
    };
    return db;
  };
  const rapido = bancoFalso({ perfil: [{ nome_negocio: '', segmento: '' }] });
  const db = comLote();
  const estado = estadoBase();
  const a = await salvarEntrada(rapido, estado, { financeiroJaFeito: false });
  const b = await salvarEntrada(db, estado, { financeiroJaFeito: false });
  assert.equal(b.preco, a.preco);
  // 12 meses num lote; contas do mês num lote; ligações da receita num lote.
  assert.ok(db.lotes.some((l) => l.tabela === 'faturamento_mensal' && l.n === 12), JSON.stringify(db.lotes));
  assert.ok(db.lotes.some((l) => l.tabela === 'despesas_fixas' && l.n > 1), JSON.stringify(db.lotes));
  assert.ok(db.lotes.some((l) => l.tabela === 'produto_ingredientes' && l.n === 4), JSON.stringify(db.lotes));
  const porId = (l, cols) => [...l].sort((x, y) => x.id - y.id).map((r) => cols.map((c) => r[c]));
  assert.deepEqual(porId(db.t.faturamento_mensal, ['mes', 'valor']), porId(rapido.t.faturamento_mensal, ['mes', 'valor']));
  assert.deepEqual(porId(db.t.despesas_fixas, ['descricao', 'valor']), porId(rapido.t.despesas_fixas, ['descricao', 'valor']));
  const nomes = (bd, id) => [...bd.t.produto_ingredientes].filter((l) => l.produto_id === id).sort((x, y) => x.id - y.id)
    .map((l) => bd.t.materias_primas.find((m) => m.id === l.materia_prima_id).nome);
  assert.deepEqual(nomes(db, b.produtoId), nomes(rapido, a.produtoId));
});

// Tour v6 (Frente A, item 2): abertura da Entrada lê o Financeiro uma vez só.
test('lerFinanceiroDaEntrada: 4 leituras, mesmo resultado de financeiroCompleto + lerEstadoFinanceiro', async () => {
  const { lerFinanceiroDaEntrada } = await import('../src/services/onboardingV2Service.js');
  const db = bancoFalso({});
  await salvarEntrada(db, estadoBase(), {});
  let leituras = 0;
  const contar = { ...db, getAllAsync: (sql, p) => { leituras += 1; return db.getAllAsync(sql, p); } };
  const r = await lerFinanceiroDaEntrada(contar);
  assert.equal(leituras, 4);
  assert.equal(r.completo, await financeiroCompleto(db));
  assert.deepEqual(r.estado, await lerEstadoFinanceiro(db));
  assert.equal(r.meses.length, db.t.faturamento_mensal.length);
  const vazio = await lerFinanceiroDaEntrada(bancoFalso({}));
  assert.equal(vazio.completo, false);
  await assert.rejects(() => lerFinanceiroDaEntrada(bancoFalso({}, { erroLeitura: /despesas_fixas/ })));
});
