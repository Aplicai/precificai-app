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
import { SQL_TRILHA, montarRetrato } from '../database/leiturasTrilha';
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
 * campos que não deu para ler. Mesmo SQL do Início/Produtos (SQL_TRILHA):
 * cai no cache de leitura do wrapper.
 */
export async function lerRetrato(db, hoje = new Date()) {
  if (!db) return {};
  const mesFechado = chaveMesAnterior(hoje);
  const Q = SQL_TRILHA;
  const [prods, ings, preps, embsProd, fixas, variaveis, fat, configs, insumos, preparos, embalagens, combos, plataformas, perfil, vendas, vendasCombos] = await Promise.all([
    linhas(db, Q.produtos),
    linhas(db, Q.ingredientes),
    linhas(db, Q.preparosItens),
    linhas(db, Q.embalagensItens),
    linhas(db, Q.fixas),
    linhas(db, Q.variaveis),
    linhas(db, Q.faturamento),
    linhas(db, Q.configuracao),
    linhas(db, Q.materias),
    linhas(db, Q.preparos),
    linhas(db, Q.embalagens),
    linhas(db, Q.combos),
    linhas(db, Q.plataformas),
    linhas(db, Q.perfil),
    linhas(db, Q.vendas, [mesFechado]),
    linhas(db, Q.vendasCombos, [mesFechado]),
  ]);
  return montarRetrato({ prods, ings, preps, embsProd, fixas, variaveis, fat, configs, insumos, preparos, embalagens, combos, plataformas, perfil, vendas, vendasCombos });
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
