import { useEffect, useState, useCallback } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabase';
import {
  normalizePlan,
  planIncludesFeature,
  planAllowsCount,
  limitFor as limitForPlan,
  nextPlan,
} from '../config/plans';
import { calcAcesso } from '../utils/acesso';
import { decidirPlano, planoEfetivo, serializarCache, lerCache } from '../utils/planoAssinatura';
import { registrarAcesso } from '../utils/somenteLeitura';

/**
 * usePlan — plano de assinatura GLOBAL do usuário (Fase 0).
 *
 * Mesmo padrão de module-store + broadcast do useFeatureFlag: o plano mora num
 * store de módulo, e o useState só força re-render quando o listener dispara.
 * Assim, mudar o plano (ex.: simular upgrade pra testar, ou Fase 1 via Asaas)
 * reflete IMEDIATAMENTE em todas as telas montadas (menus, gates, badges).
 *
 * FASE 0: o plano é lido/escrito LOCALMENTE (AsyncStorage `@plan`, default 'free').
 * Dá pra testar todo o funil (cadeados, popups, limites) sem o Asaas.
 * FASE 1: a FONTE DA VERDADE é a tabela `subscriptions` (escrita pelo webhook
 * do Asaas). `syncPlanFromServer` lê de lá e sobrepõe o cache local. O local
 * vira apenas cache/offline + DEV switcher (quando o usuário não tem assinatura).
 *
 * API:
 *   const { plano, loaded, hasFeature, limitFor, canAdd, upgradeTo, setPlan } = usePlan();
 *   hasFeature('delivery')      → bool
 *   limitFor('produtos')        → number (Infinity = ilimitado)
 *   canAdd('produtos', count)   → bool
 *   upgradeTo                   → próximo plano acima ('pro'|'ilimitado'|null)
 */

const STORAGE_KEY = '@plan';

let _plan = 'free';
let _loaded = false;
let _loadingPromise = null;
// Detalhes da assinatura (linha de `subscriptions`) pra UI tipo "Meu Plano".
// Diferente de `_plan` (entitlement efetivo): aqui guardamos o estado bruto do
// servidor (status, vencimento, ciclo) pra renderizar o card sem refetch.
let _sub = { status: null, expiresAt: null, ciclo: null, origem: null };
// Teste grátis de 7 dias (10/12/2026): o que o servidor diz em meu_acesso().
// _testeAte === undefined = regra ainda não existe no servidor ou não respondeu
// (modo 'legado', nada bloqueado). _pago = tem plano pago de verdade.
let _pago = false;
let _testeAte;
const _listeners = new Set();

/** Lê a função RPC meu_acesso (migration 20261210120000_teste_gratis.sql). */
async function _lerAcessoServidor() {
  try {
    const { data, error } = await supabase.rpc('meu_acesso');
    if (error) return undefined;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return undefined;
    return { pago: !!row.pago, testeAte: row.teste_ate || null };
  } catch {
    return undefined;
  }
}

function _notify() {
  for (const fn of _listeners) {
    try { fn(_plan); } catch {}
  }
}

// Cache local POR CONTA (tour 13, H36): { v:2, userId, pagoPlano, pago,
// testeAte, at } — ver src/utils/planoAssinatura.js. `at` expira o cache (24h)
// quando o servidor não responde: um valor velho não vira entitlement.
//
// Antes o cache guardava só o plano EFETIVO ('pro' durante o teste grátis), sem
// dono e sem a data do teste. Aberto sem internet (ou com a leitura falhando),
// o app pintava 'pro' do cache com o acesso em modo 'legado' — e a tela da
// conta mostrava "Plano Pro — Acesso vitalício" com "Cancelar plano" para uma
// conta nova (subscriptions: plan='free', active, sem validade). Também valia
// para OUTRA conta no mesmo aparelho (link mágico sem "Sair").
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
let _cacheAt = 0;
let _pagoPlano = 'free'; // plano PAGO conhecido desta conta (sem o teste)
let _dono = null;        // user_id a quem pertence o estado em memória

/**
 * Tour desktop final (112): o plano desta conta é CONHECIDO (veio do servidor
 * ou de um cache válido dela)? Sem isso o padrão é 'free' — e não dá para
 * mostrar selo "PRO" para quem está em teste grátis.
 */
function _planoConhecido() {
  return !!_dono && _cacheAt > 0;
}

function _cacheIsStale() {
  return !_cacheAt || (Date.now() - _cacheAt) > CACHE_TTL_MS;
}

function _aplicar({ pagoPlano, pago, testeAte }) {
  _pagoPlano = pagoPlano;
  _pago = !!pago;
  _testeAte = testeAte;
  _plan = planoEfetivo({ pagoPlano, pago, testeAte });
}

async function _salvarCache() {
  _cacheAt = Date.now();
  if (!_dono) return;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, serializarCache({
      userId: _dono, pagoPlano: _pagoPlano, pago: _pago, testeAte: _testeAte, at: _cacheAt,
    }));
  } catch {}
}

/** Estado limpo (grátis, teste desconhecido). Usado na troca de conta e no logout. */
function _zerarEstado(dono = null) {
  _dono = dono;
  _plan = 'free';
  _pagoPlano = 'free';
  _cacheAt = 0;
  _sub = { status: null, expiresAt: null, ciclo: null, origem: null };
  _pago = false;
  _testeAte = undefined;
}

/** Garante que o estado em memória é da conta `uid`; se for de outra, zera e tenta o cache dela. */
async function _assumirConta(uid) {
  if (_dono === uid) return false;
  _zerarEstado(uid);
  try {
    const cached = lerCache(await AsyncStorage.getItem(STORAGE_KEY), uid);
    if (cached) { _aplicar(cached); _cacheAt = cached.at; }
    else AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  } catch {}
  return true;
}

async function _ensureLoaded() {
  if (_loaded) return _plan;
  if (_loadingPromise) return _loadingPromise;
  _loadingPromise = (async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id || null;
      if (uid) await _assumirConta(uid);
    } catch {
      // mantém default 'free'
    } finally {
      _loaded = true;
      _notify();
    }
    // Não bloqueia o carregamento inicial: o cache local pinta a UI na hora,
    // e o servidor (fonte da verdade) reconcilia em seguida.
    syncPlanFromServer().catch(() => {});
    return _plan;
  })();
  return _loadingPromise;
}

// Novas tentativas depois de uma falha passageira na leitura do plano.
//
// 13/10/2026: uma conta pagante ficou com cadeado em tudo até dar F5. A leitura
// falhou UMA vez com "Lock broken by another request with the 'steal' option"
// (trava de sessão do auth-js, comum com duas abas ou logo após trocar de
// conta) e ninguém tentou de novo.
const RETRY_DELAYS_MS = [1500, 4000, 10000];
let _retryIdx = 0;
let _retryTimer = null;
// A última leitura falhou e as tentativas acabaram: relê quando o app volta
// ao primeiro plano (a internet pode ter voltado).
let _pendente = false;

/** Agenda outra leitura. Devolve false quando as tentativas acabaram. */
function _agendarNovaTentativa() {
  _pendente = true;
  if (_retryTimer) return true; // já tem uma a caminho
  if (_retryIdx >= RETRY_DELAYS_MS.length) return false;
  const ms = RETRY_DELAYS_MS[_retryIdx++];
  _retryTimer = setTimeout(() => {
    _retryTimer = null;
    syncPlanFromServer().catch(() => {});
  }, ms);
  return true;
}

function _zerarTentativas() {
  _pendente = false;
  _retryIdx = 0;
  if (_retryTimer) { clearTimeout(_retryTimer); _retryTimer = null; }
}

/**
 * Lê o plano REAL da tabela `subscriptions` (escrita pelos webhooks) e o
 * `meu_acesso()` (teste grátis), e sobrepõe o cache local. Regra pura em
 * src/utils/planoAssinatura.js. Em erro de leitura: mantém o último estado
 * CONHECIDO desta conta (nunca promove) e, passadas 24h, cai para grátis.
 */
export async function syncPlanFromServer() {
  try {
    // getSession (local) em vez de getUser: quem garante que só a linha do
    // próprio usuário volta é o RLS da tabela, não esta chamada.
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) { _zerarTentativas(); return _plan; } // anônimo → mantém local
    // Outra conta no aparelho (link mágico sem "Sair"): nada da anterior vale.
    if (await _assumirConta(user.id)) _notify();
    const { data, error } = await supabase
      .from('subscriptions')
      // '*' (e não a lista de colunas): `origem` pode faltar antes da migração.
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();
    if (_dono !== user.id) return _plan; // trocou de conta no meio da leitura
    if (error) {
      if (_agendarNovaTentativa()) return _plan;
      // Erro persistente: mantém o último estado conhecido DESTA conta por até
      // 24h (audit A2: paywall fail-open); depois, grátis. Nunca promove.
      if (_cacheIsStale()) { _aplicar({ pagoPlano: 'free', pago: false, testeAte: _testeAte }); }
      _notify();
      return _plan;
    }
    const acessoServidor = await _lerAcessoServidor();
    if (_dono !== user.id) return _plan;
    _sub = data
      ? { status: data.status, expiresAt: data.expires_at || null, ciclo: data.ciclo || null, origem: data.origem || null }
      : { status: null, expiresAt: null, ciclo: null, origem: null };
    _aplicar(decidirPlano({ sub: data || null, acesso: acessoServidor, testeAteAnterior: _testeAte }));
    if (acessoServidor) _zerarTentativas();
    else _agendarNovaTentativa(); // teste ainda desconhecido: tenta de novo
    await _salvarCache();
    // Notifica sempre: os detalhes (_sub) podem mudar sem mudar o plano.
    _notify();
  } catch {
    // rede caiu / trava de sessão quebrada → mantém o que já tinha e tenta de novo
    _agendarNovaTentativa();
  }
  return _plan;
}

// Re-sincroniza quando o usuário loga; reseta cache no logout.
try {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      const uid = session?.user?.id || null;
      if (uid && _dono && uid !== _dono) { _zerarEstado(null); _notify(); }
      syncPlanFromServer().catch(() => {});
    } else if (event === 'SIGNED_OUT') {
      _zerarTentativas();
      _zerarEstado(null);
      AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
      _notify();
    }
  });
} catch {}

// Leitura falhou (sem internet) e as tentativas acabaram: relê ao voltar ao app.
try {
  AppState.addEventListener('change', (st) => {
    if (st === 'active' && _pendente) {
      _retryIdx = 0;
      syncPlanFromServer().catch(() => {});
    }
  });
} catch {}

/** Setter global (testes locais na Fase 0; Asaas na Fase 1).
 *
 * SEC (blindagem paywall): em PRODUÇÃO o cliente NÃO pode conceder entitlement
 * pago — a fonte da verdade é a tabela `subscriptions` (servidor, escrita só pelo
 * webhook do Asaas) lida via syncPlanFromServer. Ignorar upgrades client-side
 * fecha o bypass trivial (`setPlan('ilimitado')` no console / cache spoof). O
 * switcher de planos da tela de Configurações já é __DEV__-only; downgrade e
 * 'free' continuam permitidos (logout, expiração). Dados sensíveis seguem
 * protegidos por RLS no servidor independente disto. */
export async function setPlan(next) {
  const v = normalizePlan(next);
  const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : false;
  if (!isDev && v !== 'free') {
    // Produção: não confia no cliente pra subir o plano — revalida no servidor.
    syncPlanFromServer().catch(() => {});
    return;
  }
  if (_plan === v) return;
  _plan = v; // só em memória (switcher de DEV ou downgrade)
  _notify();
}

/** Leitura síncrona fora de componente (ex.: guards imperativos). */
export function getPlan() {
  return _plan;
}

/** Situação de acesso agora: pago | teste | leitura | legado (src/utils/acesso.js). */
export function getAcesso() {
  return calcAcesso({ pago: _pago, testeAte: _testeAte, status: _sub.status });
}

registrarAcesso(() => getAcesso());

/** A conta está só para leitura? (guard imperativo do supabaseDb) */
export function getSomenteLeitura() {
  return getAcesso().modo === 'leitura';
}

/** Detalhes brutos da assinatura (status/vencimento/ciclo) p/ leitura síncrona. */
export function getSubscriptionInfo() {
  return _sub;
}

export default function usePlan() {
  const [plano, setPlanoLocal] = useState(_plan);
  const [loaded, setLoadedLocal] = useState(_loaded);
  // Snapshot dos detalhes da assinatura; re-render junto com o broadcast do plano.
  const [sub, setSubLocal] = useState(_sub);

  useEffect(() => {
    let cancelled = false;
    setPlanoLocal(_plan);
    setLoadedLocal(_loaded);
    setSubLocal(_sub);
    const listener = (p) => {
      if (cancelled) return;
      setPlanoLocal(p);
      // _sub é atualizado antes de cada _notify(); lê o valor atual do módulo.
      setSubLocal(_sub);
    };
    _listeners.add(listener);
    _ensureLoaded().then((p) => {
      if (cancelled) return;
      setPlanoLocal(p);
      setLoadedLocal(true);
      setSubLocal(_sub);
    });
    return () => {
      cancelled = true;
      _listeners.delete(listener);
    };
  }, []);

  const hasFeature = useCallback((key) => planIncludesFeature(plano, key), [plano]);
  const limitFor = useCallback((entity) => limitForPlan(plano, entity), [plano]);
  const canAdd = useCallback((entity, count) => planAllowsCount(plano, entity, count), [plano]);

  return {
    plano,
    loaded,
    hasFeature,
    limitFor,
    canAdd,
    upgradeTo: nextPlan(plano),
    setPlan,
    // Detalhes da assinatura p/ UI (card "Meu Plano").
    planStatus: sub.status,
    planExpiresAt: sub.expiresAt,
    planCiclo: sub.ciclo,
    // De onde veio a assinatura: 'asaas' (site) | 'google_play' | 'app_store' | null.
    planOrigem: sub.origem || null,
    // Paga de verdade (servidor ou último estado conhecido desta conta).
    pago: _pago,
    // O plano acima veio do servidor/cache desta conta (não é só o padrão 'free').
    planoConhecido: _planoConhecido(),
    // Teste grátis / só leitura: { modo, diasRestantes, motivo, testeAte }.
    acesso: calcAcesso({ pago: _pago, testeAte: _testeAte, status: sub.status }),
  };
}
