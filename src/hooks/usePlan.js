import { useEffect, useState, useCallback } from 'react';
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

// Cache local = { plan, at }. `at` permite expirar o cache (24h) quando o
// servidor não responde — evita que um valor velho/forjado vire entitlement.
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
let _cacheAt = 0;

function _cacheIsStale() {
  return !_cacheAt || (Date.now() - _cacheAt) > CACHE_TTL_MS;
}

async function _setPlanLocal(plan) {
  const changed = plan !== _plan;
  _plan = plan;
  _cacheAt = Date.now();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ plan, at: _cacheAt }));
  } catch {}
  return changed;
}

function _parseCache(raw) {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object' && obj.plan) {
      return { plan: normalizePlan(obj.plan), at: Number(obj.at) || 0 };
    }
  } catch {}
  // Formato legado (string crua): trata como cache já vencido.
  return { plan: normalizePlan(raw), at: 0 };
}

async function _ensureLoaded() {
  if (_loaded) return _plan;
  if (_loadingPromise) return _loadingPromise;
  _loadingPromise = (async () => {
    try {
      const cached = _parseCache(await AsyncStorage.getItem(STORAGE_KEY));
      if (cached) { _plan = cached.plan; _cacheAt = cached.at; }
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
// conta) e ninguém tentou de novo. Como o plano em memória volta a 'free' no
// logout, a falha deixava o cliente no grátis sem prazo pra se recuperar.
const RETRY_DELAYS_MS = [1500, 4000, 10000];
let _retryIdx = 0;
let _retryTimer = null;

/** Agenda outra leitura. Devolve false quando as tentativas acabaram. */
function _agendarNovaTentativa() {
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
  _retryIdx = 0;
  if (_retryTimer) { clearTimeout(_retryTimer); _retryTimer = null; }
}

/**
 * Lê o plano REAL da tabela `subscriptions` (escrita pelo webhook do Asaas) e
 * sobrepõe o cache local. Regras:
 *   - Sem usuário logado / sem linha → mantém o local (cache + DEV switcher).
 *   - status active|overdue e período não vencido → usa o plano do servidor.
 *   - status canceled / período vencido → cai pra 'free'.
 * Pode ser chamada de novo após o checkout ou quando o app volta ao foco.
 */
export async function syncPlanFromServer() {
  try {
    // getSession (local) em vez de getUser (ida ao servidor segurando a trava
    // da sessão): esta função roda em toda carga, no retorno do checkout e a
    // cada 4 s enquanto se espera um pagamento. Quem garante que só a linha do
    // próprio usuário volta é o RLS da tabela, não esta chamada.
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) { _zerarTentativas(); return _plan; } // anônimo → mantém local
    // A tabela usa colunas `plan` e `expires_at` (schema oficial).
    const { data, error } = await supabase
      .from('subscriptions')
      // '*' (e não a lista de colunas): `origem` entrou em 12/12 com a compra
      // pela Google Play; se o app novo rodar antes da migração, a leitura
      // não quebra (coluna ausente = undefined = assinatura do site).
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) {
      // Falha passageira: tenta de novo antes de concluir qualquer coisa.
      if (_agendarNovaTentativa()) return _plan;
      // Erro transitório (rede/RLS): mantém o cache local, mas só por 24h —
      // um cache velho (ou forjado no localStorage) não pode ser fonte da
      // verdade indefinidamente (audit A2: paywall fail-open).
      _sub = { status: null, expiresAt: null, ciclo: null, origem: null };
      if (_cacheIsStale()) await _setPlanLocal('free');
      _notify();
      return _plan;
    }
    const acessoServidor = await _lerAcessoServidor();
    if (!data) {
      _zerarTentativas();
      // Usuário logado SEM linha em `subscriptions` = grátis (fail-closed).
      // Não confia no cache local: ele é só cache, nunca entitlement.
      _sub = { status: null, expiresAt: null, ciclo: null, origem: null };
      _pago = false;
      _testeAte = acessoServidor ? acessoServidor.testeAte : _testeAte; // sem resposta: mantém o último
      await _setPlanLocal(_emTeste() ? 'pro' : 'free');
      _notify();
      return _plan;
    }
    // Guarda os detalhes brutos do servidor pra UI (card "Meu Plano").
    _sub = { status: data.status, expiresAt: data.expires_at || null, ciclo: data.ciclo || null, origem: data.origem || null };
    const status = data.status;
    const now = new Date();
    const hasFutureEnd = !!data.expires_at && new Date(data.expires_at) > now;
    const notExpired = !data.expires_at || new Date(data.expires_at) > now;
    let entitled;
    if (status === 'active' || status === 'past_due') {
      // Ativo (ou em graça por atraso): expires_at NULL = vitalício (ex.: conta de teste).
      entitled = notExpired;
    } else if (status === 'canceled') {
      // Cancelado: mantém o plano só ATÉ o fim do período já pago.
      entitled = hasFutureEnd;
    } else {
      entitled = false;
    }
    const planoPago = entitled ? normalizePlan(data.plan) : 'free';
    _pago = planoPago !== 'free' || !!acessoServidor?.pago;
    _testeAte = acessoServidor ? acessoServidor.testeAte : _testeAte; // sem resposta: mantém o último
    // No teste grátis tudo fica liberado como no Pro (hasFeature/limites).
    const serverPlan = planoPago !== 'free' ? planoPago : (_emTeste() ? 'pro' : 'free');
    _zerarTentativas();
    await _setPlanLocal(serverPlan);
    // Notifica sempre: o plano efetivo pode não mudar, mas os detalhes (_sub)
    // sim (ex.: status virou past_due, ou ciclo mudou) e o card precisa refletir.
    _notify();
  } catch {
    // rede caiu / trava de sessão quebrada → mantém o que já tinha e tenta de novo
    _agendarNovaTentativa();
  }
  return _plan;
}

// Re-sincroniza quando o usuário loga; reseta cache no logout.
try {
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
      syncPlanFromServer().catch(() => {});
    } else if (event === 'SIGNED_OUT') {
      _plan = 'free';
      _cacheAt = 0;
      _sub = { status: null, expiresAt: null, ciclo: null, origem: null };
      _pago = false;
      _testeAte = undefined;
      AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
      _notify();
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
  await _setPlanLocal(v);
  _notify();
}

/** Leitura síncrona fora de componente (ex.: guards imperativos). */
export function getPlan() {
  return _plan;
}

function _emTeste() {
  return calcAcesso({ pago: false, testeAte: _testeAte }).modo === 'teste';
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
    // Teste grátis / só leitura: { modo, diasRestantes, motivo, testeAte }.
    acesso: calcAcesso({ pago: _pago, testeAte: _testeAte, status: sub.status }),
  };
}
