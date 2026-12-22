/**
 * Trilha da Home: leitura do retrato da conta, cache por conta e gravações
 * (pulos, marcas, fechamento). As regras ficam em src/utils/trilha.js.
 *
 * - Leituras em paralelo pelo wrapper do banco; cada uma que falha vira `null`
 *   (nunca "vazio"): juntarRetrato completa com o último retrato bom da conta.
 * - Cache por conta em memória e no aparelho (AsyncStorage), como a Home.
 *   Troca de conta: descartarTrilha() (AuthContext) e a chave sai no logout.
 * - Progresso e pulos em `jornada_missoes`, linhas 'trilha' e 'fechamento'
 *   (sem migration: `missao` é texto livre).
 * - assinarTrilha/avisarTrilha: a Home relê depois de cada gravação daqui; as
 *   mudanças de dados chegam pelo dataSync (notifyDataChanged) de sempre.
 *
 * Nada aqui lança.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isErrorResult } from '../database/dbResult';
import { lerJornada, atualizarDadosDaLinha, concluirMissao } from './jornada';
import {
  montarTrilha, juntarRetrato, retratoUtil, chaveMes, chaveMesAnterior, comPulo, comItemFechamento,
} from '../utils/trilha';
import { notifyDataChanged, subscribeDataChanged } from '../utils/dataSync';
import { trilhaDoCache } from '../utils/trilhaCache';

export const CHAVE_CACHE_TRILHA = 'trilha_ultima_v1';

// ── Avisos ───────────────────────────────────────────────────────────────

const assinantes = new Set();
export function assinarTrilha(fn) {
  assinantes.add(fn);
  return () => { assinantes.delete(fn); };
}
export function avisarTrilha() {
  antecipada = null;
  for (const fn of [...assinantes]) {
    try { fn(); } catch (_) { /* um assinante quebrado não derruba os outros */ }
  }
}

// ── Cache por conta ──────────────────────────────────────────────────────

let memoria = null; // { u, retrato, jornada: { concluidas: [], dados } }

export function descartarTrilha() {
  memoria = null;
  antecipada = null;
}

function jornadaParaGuardar(j) {
  return { concluidas: [...(j?.concluidas || [])], dados: j?.dados || {} };
}

async function lerCache(uid) {
  if (!uid) return null;
  if (memoria && memoria.u === uid) return memoria;
  try {
    const raw = await AsyncStorage.getItem(CHAVE_CACHE_TRILHA);
    const obj = raw ? JSON.parse(raw) : null;
    if (obj && obj.u === uid && obj.retrato) {
      memoria = obj;
      return obj;
    }
  } catch (_) { /* sem cache */ }
  return null;
}

function guardarCache(uid, retrato, jornada) {
  if (!uid) return;
  memoria = { u: uid, retrato, jornada: jornadaParaGuardar(jornada) };
  try { AsyncStorage.setItem(CHAVE_CACHE_TRILHA, JSON.stringify(memoria)).catch(() => {}); } catch (_) { /* fica na memória */ }
}

// ── Retrato da conta ─────────────────────────────────────────────────────

async function linhas(db, sql, params) {
  try {
    const r = await db.getAllAsync(sql, params);
    return Array.isArray(r) && !isErrorResult(r) ? r : null;
  } catch (_) {
    return null;
  }
}

/**
 * Lê o que a trilha precisa (tudo em paralelo). → retrato com `null` nos
 * campos que não deu para ler. As consultas iguais às da Home/Jornada saem
 * juntas pelo cache de consultas do wrapper.
 */
export async function lerRetrato(db, hoje = new Date()) {
  if (!db) return {};
  const mesFechado = chaveMesAnterior(hoje);
  const [prods, ings, preps, embsProd, fixas, variaveis, fat, configs, insumos, preparos, embalagens, combos, plataformas, perfil, vendas, vendasCombos] = await Promise.all([
    linhas(db, 'SELECT id, nome, preco_venda FROM produtos'),
    linhas(db, 'SELECT produto_id, materia_prima_id FROM produto_ingredientes'),
    linhas(db, 'SELECT produto_id FROM produto_preparos'),
    linhas(db, 'SELECT produto_id FROM produto_embalagens'),
    linhas(db, 'SELECT descricao, valor FROM despesas_fixas'),
    linhas(db, 'SELECT descricao, percentual FROM despesas_variaveis'),
    linhas(db, 'SELECT mes, valor FROM faturamento_mensal'),
    linhas(db, 'SELECT lucro_desejado FROM configuracao'),
    linhas(db, 'SELECT id, valor_pago, preco_por_kg, marca, updated_at FROM materias_primas'),
    linhas(db, 'SELECT id FROM preparos'),
    linhas(db, 'SELECT id FROM embalagens'),
    linhas(db, 'SELECT id FROM delivery_combos'),
    linhas(db, 'SELECT id, taxa_plataforma, ativo FROM delivery_config'),
    linhas(db, 'SELECT nome_negocio, telefone FROM perfil LIMIT 1'),
    linhas(db, 'SELECT quantidade FROM vendas WHERE data = ?', [mesFechado]),
    linhas(db, 'SELECT quantidade FROM vendas_combos WHERE data = ?', [mesFechado]),
  ]);

  // Produto "com receita" = tem ingrediente, receita base ou embalagem (mesma
  // regra de missoesDerivadas: o cardápio importado entra sem receita).
  let produtos = null;
  if (prods && ings && preps && embsProd) {
    const comReceita = new Set([...ings, ...preps, ...embsProd].map((r) => String(r?.produto_id)));
    produtos = prods.map((p) => ({ id: p.id, nome: p.nome, preco_venda: p.preco_venda, temReceita: comReceita.has(String(p.id)) }));
  }
  let insumosDoPrimeiro = null;
  if (produtos && ings) {
    const primeiro = produtos.filter((p) => Number(p.preco_venda) > 0 && p.temReceita).sort((a, b) => Number(a.id) - Number(b.id))[0];
    insumosDoPrimeiro = primeiro ? ings.filter((i) => String(i?.produto_id) === String(primeiro.id)).map((i) => i.materia_prima_id) : [];
  }
  const soma = (rows) => rows.reduce((s, r) => s + (Number(r?.quantidade) || 0), 0);

  return {
    produtos,
    fixas,
    variaveis,
    faturamento: fat,
    // Sem linha de configuração = sem lucro definido (não é erro).
    config: configs ? (configs[0] || { lucro_desejado: 0 }) : null,
    insumos,
    insumosDoPrimeiro,
    preparos: preparos ? preparos.length : null,
    embalagens: embalagens ? embalagens.length : null,
    combos: combos ? combos.length : null,
    // App de entrega configurado: ativo e com a comissão preenchida (a
    // plataforma desconhecida nasce com a comissão em branco).
    plataformas: plataformas ? plataformas.filter((p) => Number(p?.ativo ?? 1) !== 0 && p?.taxa_plataforma != null).length : null,
    perfil: perfil ? (perfil[0] || {}) : null,
    // vendas_combos pode não existir em conta antiga: só as vendas bastam.
    vendasMesFechado: vendas ? soma(vendas) + soma(vendasCombos || []) : null,
  };
}

// ── Carga ────────────────────────────────────────────────────────────────

/**
 * → { trilha, deCache, erro } (trilha null = nada para mostrar ainda).
 * Leitura com erro nunca regride: usa o último retrato/jornada bons da conta.
 */
export async function carregarTrilha({ uid, db, hoje = new Date() } = {}) {
  const anterior = await lerCache(uid);
  let jornada;
  let retratoNovo;
  try {
    [jornada, retratoNovo] = await Promise.all([lerJornada(), lerRetrato(db, hoje)]);
  } catch (_) {
    jornada = { erro: true };
    retratoNovo = {};
  }
  const retrato = juntarRetrato(retratoNovo, anterior?.retrato);
  const jornadaOk = jornada && !jornada.erro;
  const jornadaUsada = jornadaOk ? jornada : (anterior?.jornada ? { ...anterior.jornada, erro: false } : { erro: true });
  const trilha = montarTrilha({ retrato, jornada: jornadaUsada, hoje });
  const leituraBoa = jornadaOk && retratoUtil(retratoNovo);

  if (trilha && jornadaOk) guardarCache(uid, retrato, jornada);

  if (trilha && jornadaOk) {
    const mes = chaveMes(hoje);
    // Início da trilha (o 1º fechamento só vem no mês seguinte).
    if (!jornada.dados?.trilha?.inicio) {
      atualizarDadosDaLinha('trilha', (d) => (d.inicio ? d : { ...d, inicio: mes }));
    }
    // Fechamento: a lista do mês completa → fechado (a conclusão vem dos dados).
    if (trilha.fechamento.completo) {
      atualizarDadosDaLinha('fechamento', (d) => ({ ...d, ultimo: mes })).then((ok) => {
        if (ok) { try { notifyDataChanged('jornada_missoes'); } catch (_) {} }
      });
    }
  }
  return { trilha, deCache: !leituraBoa, erro: !trilha };
}

// ── Abertura do app (22/12/2026) ─────────────────────────────────────────

/**
 * Trilha montada do último estado bom guardado desta conta (memória ou
 * aparelho), para desenhar na hora. → trilha ou null. Nada aqui lê o servidor.
 */
export async function lerTrilhaGuardada(uid, hoje = new Date()) {
  try { return trilhaDoCache(await lerCache(uid), uid, hoje); } catch (_) { return null; }
}

// Leitura que a Home começa junto com a dela (como anteciparJornada): quando
// a Trilha monta, a carga já está correndo. Vale 10 s e só para a mesma conta;
// qualquer gravação no meio a descarta (a Trilha lê de novo).
const VALIDADE_ANTECIPADA_MS = 10000;
let antecipada = null; // { u, em, promessa }

/** obterDb: () => Promise<db> (a Home passa getDatabase). → promessa de { trilha, ... } ou null. */
export function anteciparTrilha(uid, obterDb) {
  if (!uid || typeof obterDb !== 'function') return null;
  if (antecipada && antecipada.u === uid && Date.now() - antecipada.em <= VALIDADE_ANTECIPADA_MS) return antecipada.promessa;
  const promessa = Promise.resolve()
    .then(() => obterDb())
    .then((db) => carregarTrilha({ uid, db }))
    .catch(() => null);
  antecipada = { u: uid, em: Date.now(), promessa };
  return promessa;
}

/** A leitura antecipada ainda válida desta conta (e a esquece), ou null. */
export function tomarTrilhaAntecipada(uid) {
  const a = antecipada;
  antecipada = null;
  if (!a || !uid || a.u !== uid || Date.now() - a.em > VALIDADE_ANTECIPADA_MS) return null;
  return a.promessa;
}

try {
  subscribeDataChanged(() => { antecipada = null; });
} catch (_) { /* sem dataSync (testes) */ }

// ── Gravações ────────────────────────────────────────────────────────────

async function gravarEAvisar(missao, mudar) {
  const ok = await atualizarDadosDaLinha(missao, mudar);
  if (ok) {
    // A leitura guardada fica velha: a próxima carga refaz.
    if (memoria && memoria.jornada) {
      const dados = memoria.jornada.dados || {};
      memoria = { ...memoria, jornada: { ...memoria.jornada, dados: { ...dados, [missao]: mudar(dados[missao] || {}) } } };
    }
    avisarTrilha();
  }
  return ok;
}

/** "Não uso isso": a parada conta como feita, com outro ícone. */
export function pularParada(parada) {
  return gravarEAvisar('trilha', (d) => comPulo(d, parada));
}

/** Evidência gravada pelo app: 'nota' (nota fiscal salva), 'cardapio' (cardápio importado). */
export function marcarNaTrilha(marca) {
  if (!['nota', 'cardapio'].includes(marca)) return Promise.resolve(false);
  return gravarEAvisar('trilha', (d) => ({ ...d, marcas: { ...(d.marcas || {}), [marca]: new Date().toISOString() } }));
}

/** O Ranking foi aberto pela trilha (vale para o mês). */
export function marcarRankingVisto(hoje = new Date()) {
  return gravarEAvisar('trilha', (d) => ({ ...d, ranking: chaveMes(hoje) }));
}

/** Item do fechamento aberto pela lista do cartão. */
export function marcarItemFechamento(item, hoje = new Date()) {
  return gravarEAvisar('fechamento', (d) => comItemFechamento(d, item, hoje));
}

/** Missão da Jornada que a trilha conclui ao abrir (ver a lista de compras). */
export function concluirMissaoDaTrilha(missao) {
  return concluirMissao(missao).then((ok) => {
    if (ok) { try { notifyDataChanged('jornada_missoes'); } catch (_) {} }
    return ok;
  });
}
