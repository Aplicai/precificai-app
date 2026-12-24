// UX 1.0.1: a trilha lê com o MESMO SQL do Início/Produtos, para cair no
// cache de leitura do supabaseDb (chave = SQL + params).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SQL_TRILHA, montarRetrato } from '../src/database/leiturasTrilha.js';
import { SQL_RECEITA } from '../src/database/leiturasReceita.js';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('SQL da trilha = SQL_RECEITA nas tabelas de receita', () => {
  assert.equal(SQL_TRILHA.ingredientes, SQL_RECEITA.ingredientes);
  assert.equal(SQL_TRILHA.preparosItens, SQL_RECEITA.preparosItens);
  assert.equal(SQL_TRILHA.embalagensItens, SQL_RECEITA.embalagensItens);
  assert.equal(SQL_TRILHA.materias, SQL_RECEITA.materias);
  assert.equal(SQL_TRILHA.preparos, SQL_RECEITA.preparos);
  assert.equal(SQL_TRILHA.embalagens, SQL_RECEITA.embalagens);
});

test('SQL da trilha = SQL do Início nas outras tabelas', () => {
  const home = ler('src/screens/HomeScreen.js');
  for (const k of ['produtos', 'fixas', 'variaveis', 'faturamento', 'configuracao', 'perfil']) {
    assert.ok(home.includes(`'${SQL_TRILHA[k]}'`), `Início não lê "${SQL_TRILHA[k]}"`);
  }
});

test('trilha.js usa SQL_TRILHA (sem SELECT próprio nas tabelas compartilhadas)', () => {
  const src = ler('src/services/trilha.js');
  assert.match(src, /SQL_TRILHA/);
  for (const t of ['produtos', 'produto_ingredientes', 'produto_preparos', 'produto_embalagens', 'despesas_fixas', 'despesas_variaveis', 'faturamento_mensal', 'configuracao', 'materias_primas', 'FROM preparos', 'FROM embalagens']) {
    assert.ok(!new RegExp(`'SELECT [^']*${t}`).test(src), `trilha.js ainda tem SELECT próprio de ${t}`);
  }
});

const linhasCheias = () => ({
  prods: [
    { id: 2, nome: 'Bolo', preco_venda: 30, categoria_id: 9, extra: 'x' },
    { id: 1, nome: 'Brigadeiro', preco_venda: 2, categoria_id: 9 },
    { id: 3, nome: 'Importado', preco_venda: 10 },
  ],
  ings: [
    { id: 10, produto_id: 2, materia_prima_id: 5, quantidade_utilizada: 100 },
    { id: 11, produto_id: 1, materia_prima_id: 6, quantidade_utilizada: 10 },
    { id: 12, produto_id: 1, materia_prima_id: 7, quantidade_utilizada: 5 },
  ],
  preps: [{ id: 20, produto_id: 2, preparo_id: 1 }],
  embsProd: [],
  fixas: [{ id: 1, descricao: 'Aluguel', valor: 1000, created_at: 'a' }],
  variaveis: [{ id: 1, descricao: 'Cartão', percentual: 0.03, user_id: 'u' }],
  fat: [{ id: 1, mes: '2026-11', valor: 5000, user_id: 'u' }],
  configs: [{ id: 1, lucro_desejado: 0.2, markup: 2 }],
  insumos: [{ id: 5, nome: 'Farinha', valor_pago: 5, preco_por_kg: 5, marca: 'X', updated_at: 't', unidade_medida: 'kg' }],
  preparos: [{ id: 1, nome: 'Massa' }, { id: 2 }],
  embalagens: [{ id: 1 }],
  combos: [{ id: 1 }],
  plataformas: [{ id: 1, taxa_plataforma: 0.2, ativo: 1 }, { id: 2, taxa_plataforma: null, ativo: 1 }, { id: 3, taxa_plataforma: 0.1, ativo: 0 }],
  perfil: [{ nome_negocio: 'Doces', telefone: '1' }],
  vendas: [{ quantidade: 3 }, { quantidade: 2 }],
  vendasCombos: null,
});

test('montarRetrato: SELECT * vira o mesmo retrato enxuto de antes', () => {
  const r = montarRetrato(linhasCheias());
  assert.deepEqual(r.produtos, [
    { id: 2, nome: 'Bolo', preco_venda: 30, temReceita: true },
    { id: 1, nome: 'Brigadeiro', preco_venda: 2, temReceita: true },
    { id: 3, nome: 'Importado', preco_venda: 10, temReceita: false },
  ]);
  assert.deepEqual(r.insumosDoPrimeiro, [6, 7]);
  assert.deepEqual(r.fixas, [{ descricao: 'Aluguel', valor: 1000 }]);
  assert.deepEqual(r.variaveis, [{ descricao: 'Cartão', percentual: 0.03 }]);
  assert.deepEqual(r.faturamento, [{ mes: '2026-11', valor: 5000 }]);
  assert.deepEqual(r.config, { lucro_desejado: 0.2 });
  assert.deepEqual(r.insumos, [{ id: 5, valor_pago: 5, preco_por_kg: 5, marca: 'X', updated_at: 't' }]);
  assert.equal(r.preparos, 2);
  assert.equal(r.embalagens, 1);
  assert.equal(r.combos, 1);
  assert.equal(r.plataformas, 1);
  assert.deepEqual(r.perfil, { nome_negocio: 'Doces', telefone: '1' });
  assert.equal(r.vendasMesFechado, 5);
});

test('montarRetrato: leitura que falhou (null) continua null; sem configuração = lucro 0', () => {
  const l = linhasCheias();
  Object.assign(l, { ings: null, fixas: null, configs: [], insumos: null, perfil: [], vendas: null });
  const r = montarRetrato(l);
  assert.equal(r.produtos, null);
  assert.equal(r.insumosDoPrimeiro, null);
  assert.equal(r.fixas, null);
  assert.equal(r.insumos, null);
  assert.deepEqual(r.config, { lucro_desejado: 0 });
  assert.deepEqual(r.perfil, {});
  assert.equal(r.vendasMesFechado, null);
});
