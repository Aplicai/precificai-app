/**
 * Grava a 1ª entrada do novo onboarding (v2, 10/12/2026) de uma vez.
 * Lógica pura em src/utils/onboardingV2.js; contrato em docs/onboarding/contrato-v2.md.
 *
 * Ordem (importa):
 *   1. Financeiro (só quando ainda não foi feito): planejarFinanceiro casa
 *      as linhas por categoria, nunca duplica, nunca troca o que a pessoa já
 *      tinha (salvo `sobrescrever`) e confere o preço antes de gravar.
 *      Vem antes da receita: salvarPrecoMontado chama garantirFinanceiro, que
 *      com despesas_fixas vazia gravaria "Gastos do mês (estimativa)" por cima
 *      das contas de verdade.
 *   2. perfil.segmento, se estiver vazio (melhor esforço).
 *   3. O preço sai das linhas do Financeiro RELIDAS do banco
 *      (buildPricingConfig, a mesma conta da tela do produto), e a receita é
 *      gravada por salvarPrecoMontado (montarReceitaService.js, com rollback).
 *
 * Leitura que falha lança (rowsOrThrow): `[]` do wrapper pode ser erro, e
 * "Financeiro vazio" por engano duplicaria linhas. Gravação recusada (modo só
 * leitura, rede) também lança: a tela mostra a mensagem.
 */
import { planejarFinanceiro, financeiroParaEstado, textoBloqueio, itensDaReceita, custoUnitario, rendeDaReceita, segmentoDoNicho } from '../utils/onboardingV2';
import { buildPricingConfig, safeNum } from '../utils/calculations';
import { montarStatusFinanceiro } from '../utils/financeiroStatus';
import { rowsOrThrow } from '../database/dbResult';
import { salvarPrecoMontado } from './montarReceitaService';

async function ler(db, sql) {
  return rowsOrThrow(await db.getAllAsync(sql));
}

/** Linhas atuais das 4 tabelas do Financeiro (lança se alguma leitura falhar). */
async function lerFinanceiro(db) {
  const cfgs = await ler(db, 'SELECT * FROM configuracao');
  const fat = await ler(db, 'SELECT * FROM faturamento_mensal ORDER BY id');
  const fixas = await ler(db, 'SELECT * FROM despesas_fixas');
  const vars = await ler(db, 'SELECT * FROM despesas_variaveis');
  return { cfgs, fat, fixas, vars };
}

/** Confere o preço com as linhas como vão ficar; lança ANTES de gravar se não fecha. */
function conferirPreco({ cfgs, fixas, vars, fat }) {
  const cfg = buildPricingConfig({ cfgs, fixas, vars, fat });
  if (!fat.some((f) => safeNum(f.valor) > 0)) throw new Error('Diga quanto você vende por mês');
  if (!(cfg.markup > 0)) throw new Error(textoBloqueio(cfg.despFixasPerc + cfg.despVarPerc + cfg.lucroDesejado));
  return cfg;
}

async function executar(db, { tabela, acao, id, campos }) {
  const cols = Object.keys(campos);
  if (acao === 'insert') {
    await db.runAsync(`INSERT INTO ${tabela} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => campos[c]));
  } else {
    await db.runAsync(`UPDATE ${tabela} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => campos[c]), id]);
  }
}

/**
 * Grava as respostas no Financeiro sem apagar nem duplicar (regras em
 * planejarFinanceiro, src/utils/onboardingV2.js). Lê tudo, monta o plano,
 * confere o preço com as linhas como vão ficar e só então grava. Preço que
 * não fecha (≥ 100%) lança sem gravar nada.
 * sobrescrever: a pessoa respondeu de novo valores que já existiam (tela
 * preenchida com financeiroParaEstado) e a resposta dela vale.
 */
export async function gravarFinanceiro(db, estado, { sobrescrever = false } = {}) {
  const atuais = await lerFinanceiro(db);
  const plano = planejarFinanceiro(atuais, estado, { sobrescrever });
  conferirPreco(plano.final);
  for (const op of plano.ops) await executar(db, op);
  return plano;
}

/** perfil.segmento do ramo, só se estiver vazio. Falha não derruba o preço. */
async function gravarSegmento(db, nicho) {
  const segmento = segmentoDoNicho(nicho);
  if (!segmento) return;
  try {
    const perfis = await ler(db, 'SELECT * FROM perfil LIMIT 1');
    const p = perfis[0];
    if (p && String(p.segmento || '').trim()) return;
    if (p) await db.runAsync('UPDATE perfil SET segmento = ? WHERE id = ?', [segmento, p.id]);
    else await db.runAsync('INSERT INTO perfil (segmento) VALUES (?)', [segmento]);
  } catch (_) { /* o segmento a pessoa põe depois no Perfil */ }
}

/** Financeiro relido do banco, no formato de buildPricingConfig + totais. */
async function lerConfigPreco(db) {
  const { cfgs, fixas, vars, fat } = await lerFinanceiro(db);
  const cfg = buildPricingConfig({ cfgs, fixas, vars, fat });
  const totalFixas = fixas.reduce((a, d) => a + safeNum(d.valor), 0);
  const meses = fat.filter((f) => safeNum(f.valor) > 0);
  const vendaMes = meses.length ? meses.reduce((a, f) => a + safeNum(f.valor), 0) / meses.length : 0;
  return { cfg, totalFixas, vendaMes };
}

/**
 * Respostas das Fases 2 a 5 a partir do Financeiro da conta (para a tela vir
 * preenchida). Ver financeiroParaEstado em src/utils/onboardingV2.js.
 * Erro de leitura LANÇA.
 */
export async function lerEstadoFinanceiro(db) {
  const { cfgs, fat, fixas, vars } = await lerFinanceiro(db);
  return financeiroParaEstado({ despesasFixas: fixas, despesasVariaveis: vars, faturamentoMensal: fat, configuracao: cfgs });
}

/**
 * Grava a entrada: Financeiro (se `!financeiroJaFeito`), segmento e o produto
 * com a receita.
 * produtoId: completa o produto do cardápio (já salvo, sem receita) em vez de
 * criar outro. precoVenda: o preço que fica gravado (o que a pessoa já cobra);
 * sem ele, o calculado. nome: nome final do produto (padrão: estado.produto).
 * @returns {Promise<{ produtoId, preco, precoGravado, ingredientesNovos }>} preco = o calculado
 */
export async function salvarEntrada(db, estado, { financeiroJaFeito = false, sobrescrever = false, produtoId = null, precoVenda = null, nome: nomeFinal = null } = {}) {
  const e = estado || {};
  const nome = String(nomeFinal || e.produto || '').trim();
  if (!nome) throw new Error('Diga o nome do produto');
  const itens = itensDaReceita(e).map(({ semPreco, incompativel, ...it }) => it);
  if (!itens.some((i) => !i.emb)) throw new Error('A receita precisa de pelo menos um ingrediente');
  const cu = custoUnitario(e);
  if (!(cu.custoReceita > 0)) throw new Error('Ponha o preço de pelo menos um ingrediente');

  if (!financeiroJaFeito) {
    await gravarFinanceiro(db, e, { sobrescrever });
    await gravarSegmento(db, e.nicho);
  }

  const { cfg, totalFixas, vendaMes } = await lerConfigPreco(db);
  if (!(vendaMes > 0)) throw new Error('Falta quanto você vende por mês no Financeiro');
  if (!(cfg.markup > 0)) throw new Error(textoBloqueio(cfg.despFixasPerc + cfg.despVarPerc + cfg.lucroDesejado));

  const r = await salvarPrecoMontado(db, {
    nome,
    itens,
    rende: rendeDaReceita(e),
    custoReceita: cu.custoReceita,
    gastoMes: totalFixas,
    vendaMes,
    lucro: cfg.lucroDesejado,
    taxasPerc: cfg.despVarPerc,
    margemSeguranca: cfg.margemSeguranca,
    produtoId,
    precoVenda,
  });
  return { produtoId: r.produtoId, preco: r.preco, precoGravado: r.precoGravado ?? r.preco, ingredientesNovos: r.ingredientesNovos };
}

/**
 * Financeiro completo (mesma regra de financeiroStatus.js: lucro > 0,
 * vendas do mês, 1+ custo do mês, 1+ custo por venda). true = 2º/3º produto
 * pula as fases 2 a 5. Erro de leitura LANÇA (DbReadError), nunca vira "falta".
 */
export async function financeiroCompleto(db) {
  const [cfgs, fat, fixas, vars] = await Promise.all([
    ler(db, 'SELECT * FROM configuracao LIMIT 1'),
    ler(db, 'SELECT * FROM faturamento_mensal'),
    ler(db, 'SELECT * FROM despesas_fixas'),
    ler(db, 'SELECT * FROM despesas_variaveis'),
  ]);
  return montarStatusFinanceiro({
    lucroOk: cfgs[0] != null && safeNum(cfgs[0].lucro_desejado) > 0,
    faturamentoOk: fat.some((f) => safeNum(f.valor) > 0),
    fixasOk: fixas.length > 0,
    variaveisOk: vars.length > 0,
  }).completo;
}
