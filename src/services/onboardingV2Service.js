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
 *   2. perfil.segmento, se estiver vazio (melhor esforço; vai junto com o passo 3).
 *   3. O preço sai das linhas do Financeiro RELIDAS do banco
 *      (buildPricingConfig, a mesma conta da tela do produto), e a receita é
 *      gravada por salvarPrecoMontado (montarReceitaService.js, com rollback).
 *
 * Velocidade (17/12/2026): cada leitura/gravação é uma ida ao Supabase. As
 * 4 leituras do Financeiro vão juntas e as gravações do plano também
 * (emParalelo; a mesma linha, se aparecer 2 vezes, na ordem do plano; linhas
 * novas que chegarem fora de ordem são acertadas: correcoesDeOrdem). Antes,
 * uma atrás da outra, a conta nova levava ~30 idas (15 a 20 s no Android).
 *
 * Leitura que falha lança (rowsOrThrow): `[]` do wrapper pode ser erro, e
 * "Financeiro vazio" por engano duplicaria linhas. Gravação recusada (modo só
 * leitura, rede) também lança: a tela mostra a mensagem.
 */
import { planejarFinanceiro, financeiroParaEstado, textoBloqueio, itensDaReceita, custoUnitario, rendeDaReceita, segmentoDoNicho } from '../utils/onboardingV2';
import { buildPricingConfig, safeNum } from '../utils/calculations';
import { montarStatusFinanceiro } from '../utils/financeiroStatus';
import { rowsOrThrow, isErrorResult } from '../database/dbResult';
import { salvarPrecoMontado, carregarPrecosConta, categoriaAutomaticaId, lerProdutoExistente } from './montarReceitaService';
import { emParalelo } from '../utils/emParalelo';
import { inserirVarios } from '../database/inserirVarios';

async function ler(db, sql) {
  return rowsOrThrow(await db.getAllAsync(sql));
}

/** Linhas atuais das 4 tabelas do Financeiro (lança se alguma leitura falhar). */
async function lerFinanceiro(db) {
  const [cfgs, fat, fixas, vars] = await Promise.all([
    ler(db, 'SELECT * FROM configuracao'),
    ler(db, 'SELECT * FROM faturamento_mensal ORDER BY id'),
    ler(db, 'SELECT * FROM despesas_fixas'),
    ler(db, 'SELECT * FROM despesas_variaveis'),
  ]);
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
    return db.runAsync(`INSERT INTO ${tabela} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => campos[c]));
  } else {
    return db.runAsync(`UPDATE ${tabela} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => campos[c]), id]);
  }
}

/**
 * Linhas novas gravadas ao mesmo tempo podem ganhar ids fora da ordem do
 * plano, e o Financeiro mostra as linhas pela ordem do id (meses: 1º id = Jan;
 * contas: Seu salário, Energia...). Correção: o k-ésimo menor id recebe os
 * campos da k-ésima linha do plano. Fica igual a gravar uma por vez. Na ordem
 * certa (o normal), não grava nada.
 * @param ops INSERTs de UMA tabela, na ordem do plano (mesmas colunas)
 * @param ids id que cada um recebeu
 * @returns {Array<{ id, campos }>}
 */
export function correcoesDeOrdem(ops, ids) {
  if (!ids.length || ids.some((id) => id == null)) return [];
  const ordenados = [...ids].sort((a, b) => a - b);
  const out = [];
  ordenados.forEach((id, k) => { if (id !== ids[k]) out.push({ id, campos: ops[k].campos }); });
  return out;
}

const mesmasColunas = (ops) => ops.every((op) => Object.keys(op.campos).sort().join() === Object.keys(ops[0].campos).sort().join());

/**
 * Ops do plano em filas independentes: cada INSERT sozinho; UPDATEs da mesma
 * linha (tabela + id) juntos, na ordem do plano. Filas diferentes podem ir ao
 * mesmo tempo.
 */
export function filasDoPlano(ops) {
  const filas = [];
  const porLinha = new Map();
  for (const op of ops || []) {
    if (op.acao === 'update' && op.id != null) {
      const k = `${op.tabela}:${op.id}`;
      if (porLinha.has(k)) { porLinha.get(k).push(op); continue; }
      const f = [op];
      porLinha.set(k, f);
      filas.push(f);
    } else {
      filas.push([op]);
    }
  }
  return filas;
}

/**
 * Grava as respostas no Financeiro sem apagar nem duplicar (regras em
 * planejarFinanceiro, src/utils/onboardingV2.js). Lê tudo, monta o plano,
 * confere o preço com as linhas como vão ficar e só então grava. Preço que
 * não fecha (≥ 100%) lança sem gravar nada.
 * sobrescrever: a pessoa respondeu de novo valores que já existiam (tela
 * preenchida com financeiroParaEstado) e a resposta dela vale.
 */
export async function gravarFinanceiro(db, estado, { sobrescrever = false, aoConferir = null } = {}) {
  const atuais = await lerFinanceiro(db);
  const plano = planejarFinanceiro(atuais, estado, { sobrescrever });
  conferirPreco(plano.final);
  // Preço conferido: o que não depende do Financeiro já pode ir junto com a gravação dele.
  if (aoConferir) aoConferir(plano);
  // Tabelas diferentes ao mesmo tempo; as linhas NOVAS de uma mesma tabela
  // numa fila só, na ordem do plano. Assim os ids saem na ordem (o Financeiro
  // mostra pela ordem do id: 1º = Jan) sem reordenar depois. Reordenar trocando
  // campos entre linhas batia no índice único (user_id, mes) de
  // faturamento_mensal e o salvamento falhava (17/12).
  const porTabela = new Map();
  for (const op of plano.ops) if (op.acao === 'insert') porTabela.set(op.tabela, [...(porTabela.get(op.tabela) || []), op]);
  const emFila = new Set([...porTabela.values()].filter((l) => l.length > 1).flat());
  const tarefas = filasDoPlano(plano.ops.filter((op) => !emFila.has(op))).map((fila) => async () => {
    for (const op of fila) await executar(db, op);
  });
  // Tour 11 (velocidade): as linhas novas de uma tabela (12 meses do
  // faturamento, várias contas) vão num INSERT só, na ordem do plano (os ids
  // saem na mesma ordem). Eram 12 idas ao servidor, uma atrás da outra.
  for (const l of porTabela.values()) {
    if (l.length < 2) continue;
    if (mesmasColunas(l)) {
      const cols = Object.keys(l[0].campos);
      const sql = `INSERT INTO ${l[0].tabela} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
      tarefas.push(() => inserirVarios(db, sql, l.map((op) => cols.map((c) => op.campos[c]))));
    } else {
      tarefas.push(async () => { for (const op of l) await executar(db, op); });
    }
  }
  await emParalelo(tarefas);
  return plano;
}

/** perfil.segmento do ramo, só se estiver vazio. Falha não derruba o preço. */
async function gravarSegmento(db, nicho, perfilLido = null) {
  const segmento = segmentoDoNicho(nicho);
  if (!segmento) return;
  try {
    // Tour v6 (item 2): a leitura pode ter começado junto com as do Financeiro.
    const perfis = perfilLido ? await perfilLido : await ler(db, 'SELECT * FROM perfil LIMIT 1');
    const p = perfis[0];
    if (p && String(p.segmento || '').trim()) return;
    if (p) await db.runAsync('UPDATE perfil SET segmento = ? WHERE id = ?', [segmento, p.id]);
    else await db.runAsync('INSERT INTO perfil (segmento) VALUES (?)', [segmento]);
  } catch (_) { /* o segmento a pessoa põe depois no Perfil */ }
}

/** Financeiro (linhas) no formato de buildPricingConfig + totais. */
function configDoFinanceiro({ cfgs, fixas, vars, fat }) {
  const cfg = buildPricingConfig({ cfgs, fixas, vars, fat });
  const totalFixas = fixas.reduce((a, d) => a + safeNum(d.valor), 0);
  const meses = fat.filter((f) => safeNum(f.valor) > 0);
  const vendaMes = meses.length ? meses.reduce((a, f) => a + safeNum(f.valor), 0) / meses.length : 0;
  // Nada que o garantirFinanceiro precise criar (ele pode ser pulado).
  const completo = cfgs.length > 0 && meses.length > 0 && fixas.length > 0 && vars.length > 0;
  return { cfg, totalFixas, vendaMes, completo };
}

/** Financeiro relido do banco, no formato de buildPricingConfig + totais. */
async function lerConfigPreco(db) {
  return configDoFinanceiro(await lerFinanceiro(db));
}

/**
 * Respostas das Fases 2 a 5 a partir do Financeiro da conta (para a tela vir
 * preenchida). Ver financeiroParaEstado em src/utils/onboardingV2.js.
 * Erro de leitura LANÇA.
 */
export async function lerEstadoFinanceiro(db) {
  return estadoDoFinanceiro(await lerFinanceiro(db));
}

/** Linhas do Financeiro ({ cfgs, fat, fixas, vars }, lidas ou finais do plano) → estado da Entrada. */
export function estadoDoFinanceiro({ cfgs, fat, fixas, vars } = {}) {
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
export async function salvarEntrada(db, estado, { financeiroJaFeito = false, sobrescrever = false, produtoId = null, substituirReceita = false, precoVenda = null, nome: nomeFinal = null } = {}) {
  const e = estado || {};
  const nome = String(nomeFinal || e.produto || '').trim();
  if (!nome) throw new Error('Diga o nome do produto');
  const itens = itensDaReceita(e).map(({ semPreco, incompativel, ...it }) => it);
  if (!itens.some((i) => !i.emb)) throw new Error('A receita precisa de pelo menos um ingrediente');
  const cu = custoUnitario(e);
  if (!(cu.custoReceita > 0)) throw new Error('Ponha o preço de pelo menos um ingrediente');

  // Tour 11 (velocidade): ingredientes/embalagens da conta e as categorias
  // não dependem do Financeiro: são lidos junto com a gravação dele (uma ida
  // ao servidor a menos em cada uma, no caminho do "Montando seu preço…").
  const contaLida = carregarPrecosConta(db, { estrito: true });
  // Tour v6 (item 2): produto que já existe não escolhe categoria (uma ida a menos).
  const categoriasLidas = Number(produtoId) > 0 ? Promise.resolve(null) : Promise.resolve(db.getAllAsync('SELECT id, nome FROM categorias_produtos'))
    .then((r) => (Array.isArray(r) && !isErrorResult(r) ? r : null))
    .catch(() => null);
  // O perfil (segmento) também é lido agora; só é gravado depois do preço conferido.
  const perfilLido = !financeiroJaFeito && segmentoDoNicho(e.nicho) ? ler(db, 'SELECT * FROM perfil LIMIT 1') : null;
  if (perfilLido) perfilLido.catch(() => {});
  contaLida.catch(() => {}); // o erro aparece quando salvarPrecoMontado espera por ela
  // Produto que já existe (cardápio, ou o mesmo refeito em "Mudar o lucro"): lido junto.
  const existenteLido = Number(produtoId) > 0 ? lerProdutoExistente(db, Number(produtoId)) : null;
  if (existenteLido) existenteLido.catch(() => {});
  // Tour 12 (A27c/B08): a categoria do produto novo (às vezes um INSERT) vai
  // junto com o Financeiro, e não numa ida ao servidor só dela antes do produto.
  // Só depois do preço conferido (preço que não fecha não grava nada).
  let categoriaPronta = null;
  const pedirCategoria = () => {
    if (produtoId || categoriaPronta) return;
    categoriaPronta = categoriaAutomaticaId(db, nome, categoriasLidas);
    categoriaPronta.catch(() => {});
  };

  // Tour 12 (A27c/B08): o Financeiro como ficou gravado sai do próprio plano
  // (linhas finais), sem reler as 4 tabelas; e com ele completo o
  // garantirFinanceiro (4 leituras) é pulado. Uma ida ao servidor a menos no
  // caminho do "Montando seu preço…". 2º produto: lê (as leituras vão junto
  // com as da conta, e o garantirFinanceiro usa o cache delas).
  let finalGravado = null;
  if (!financeiroJaFeito) finalGravado = (await gravarFinanceiro(db, e, { sobrescrever, aoConferir: pedirCategoria }))?.final || null;
  const { cfg, totalFixas, vendaMes, completo } = finalGravado ? configDoFinanceiro(finalGravado) : await lerConfigPreco(db);
  if (!(vendaMes > 0)) throw new Error('Falta quanto você vende por mês no Financeiro');
  if (!(cfg.markup > 0)) throw new Error(textoBloqueio(cfg.despFixasPerc + cfg.despVarPerc + cfg.lucroDesejado));
  pedirCategoria();

  // O segmento (melhor esforço, outra tabela) vai junto com a receita.
  const [r] = await Promise.all([salvarPrecoMontado(db, {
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
    substituirReceita,
    precoVenda,
  }, { contaLida, categoriasLidas, categoriaPronta, financeiroPronto: !!finalGravado && completo, existenteLido }), financeiroJaFeito ? null : gravarSegmento(db, e.nicho, perfilLido)]);
  // Tour 15 (rodada 16): o Financeiro como ficou gravado vai junto (o
  // resultado da Entrada não precisa reler as 4 tabelas). Só quando completo:
  // senão o garantirFinanceiro pode ter criado linhas que o plano não tem.
  const financeiro = finalGravado && completo ? finalGravado : null;
  return { produtoId: r.produtoId, preco: r.preco, precoGravado: r.precoGravado ?? r.preco, ingredientesNovos: r.ingredientesNovos, financeiro };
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

/** Mesma regra de financeiroCompleto, a partir das linhas já lidas. */
export function completoDasLinhas({ cfgs = [], fat = [], fixas = [], vars = [] } = {}) {
  return montarStatusFinanceiro({
    lucroOk: cfgs[0] != null && safeNum(cfgs[0].lucro_desejado) > 0,
    faturamentoOk: fat.some((f) => safeNum(f.valor) > 0),
    fixasOk: fixas.length > 0,
    variaveisOk: vars.length > 0,
  }).completo;
}

/**
 * Tour v6 (Frente A, item 2): a abertura da Entrada (e do Importar cardápio)
 * lia as 4 tabelas do Financeiro duas vezes (financeiroCompleto +
 * lerEstadoFinanceiro) e o faturamento uma 3ª vez: 9 idas ao servidor para o
 * mesmo dado. Agora uma leitura só (4 idas, juntas).
 * → { completo, estado, meses } | lança se alguma leitura falhar.
 */
export async function lerFinanceiroDaEntrada(db) {
  const linhas = await lerFinanceiro(db);
  return { completo: !!completoDasLinhas(linhas), estado: estadoDoFinanceiro(linhas), meses: linhas.fat.map((f) => ({ valor: f.valor })) };
}

/**
 * Financeiro (rodada de UX de 17/12/2026): grava SÓ as respostas que vierem
 * no estado (imposto, Pix × cartão, perdas em 2 partes...), com as mesmas
 * regras da entrada (planejarFinanceiro com `sobrescrever`: casa por
 * categoria, nunca duplica, nunca apaga). Sem a conferência do preço: no
 * Financeiro a pessoa pode estar no meio do preenchimento (sem vendas ainda),
 * e a tela já mostra o aviso quando a conta não fecha.
 * Pergunta ausente (null/undefined) não mexe em nada. Lança se ler/gravar falhar.
 */
export async function gravarRespostasFinanceiro(db, estado) {
  const atuais = await lerFinanceiro(db);
  const plano = planejarFinanceiro(atuais, estado, { sobrescrever: true });
  // Só as linhas das respostas: configuracao só se mexer nas perdas/lucro.
  const ops = plano.ops.filter((op) => op.tabela !== 'faturamento_mensal');
  for (const op of ops) await executar(db, op);
  return { ...plano, ops };
}
