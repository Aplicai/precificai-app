import React, { createContext, useState, useEffect, useContext, useRef, useCallback } from 'react';
import { AppState, Platform } from 'react-native';
import { supabase, marcarUsuarioLogado } from '../config/supabase';
import { decidirSaidaEspuria, ehFalhaDeRede, sessaoDoArmazenamento, foraDaTravaDoAuth } from '../utils/authRede';
import { isRecoveryIntent, clearRecoveryIntent } from '../utils/recoveryFlag';
import { resetDatabase, getDatabase, resetDatabaseSeOutroUsuario } from '../database/database';
import { captureException, addBreadcrumb, setUser as reportSetUser } from '../utils/errorReporter';
import { getAttribution, trackRegistrationOnce, syncMarketingForUser, checkActivation, checkPrimeiroPreco, trackEvent, aoResponderCookies } from '../utils/marketing';
import { subscribeDataChanged } from '../utils/dataSync';
import { iniciarRegistroAberturas } from '../utils/aberturas';
// migracaoRendimentoKit puxa src/data/templates.js (209 KB): carregado só no
// setTimeout da migração (abaixo), não na abertura do app.
import { showToast } from '../utils/toastBus';
import { timeoutInatividade, ehCelular } from '../utils/sessaoTimeout';
import { clearLocalAccountData, contaMudou } from '../utils/logoutCleanup';
import { authLinkReady, authLinkPendente, takeAuthLinkNotice } from '../services/authLinkHandler';
import { mostrarSessaoDoEvento } from '../utils/linkInicial';

const AuthContext = createContext({});

// Timeout de inatividade — configurável pelo usuário via checkbox
// "Lembrar de mim" no LoginScreen (M-2):
//  - Default (checkbox desmarcado): 24 horas — antes era 2h, mas usuário relatou
//    deslogout frequente em uso real ("toda hora ficava deslogando"). Pequenos
//    empreendedores deixam o app aberto em background entre clientes — 2h era
//    agressivo demais. 24h é o equilíbrio: protege máquina compartilhada (sessão
//    morre overnight) mas não interrompe um dia de trabalho.
//  - "Lembrar de mim" marcado (dispositivo pessoal): 30 dias (antes 7d).
//
// A escolha é persistida em AsyncStorage chave `auth_remember_me` ('true' | 'false').
// `getEffectiveTimeout()` lê o valor dinamicamente — o heartbeat e o handler de
// AppState consultam a cada checagem, então mudanças entram em vigor imediatamente.
// Desde 31/10/2026 a regra mora em src/utils/sessaoTimeout.js: no celular a
// sessão dura 30 dias sempre (quem entra pelo Google nunca via a opção).
const REMEMBER_ME_KEY = 'auth_remember_me';

function aparelhoPessoal() {
  if (Platform.OS !== 'web') return true; // app instalado no celular
  try { return ehCelular(window.navigator?.userAgent); } catch { return false; }
}

async function getEffectiveTimeout() {
  let lembrar = false;
  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    lembrar = (await AsyncStorage.getItem(REMEMBER_ME_KEY)) === 'true';
  } catch {}
  return timeoutInatividade({ lembrar, celular: aparelhoPessoal() });
}

// Limpeza local de TODA saída de conta (botão Sair, inatividade, SIGNED_OUT
// do auth-js). A lista de chaves mora em src/utils/logoutCleanup.js (testada).
async function limparDadosLocaisDaConta() {
  let clearQueryCache;
  let clearFeaturesCache;
  let clearStatusFinanceiro;
  let storage;
  const clearMemoryCaches = [];
  try { ({ clearQueryCache } = await import('../database/supabaseDb')); } catch {}
  try { ({ clearFeaturesCache } = await import('../utils/featureFlags')); } catch {}
  try { ({ esquecerStatusFinanceiro: clearStatusFinanceiro } = await import('../utils/financeiroStatus')); } catch {}
  // Tour 19 (rodada 20): caches de memória da sessão, por conta.
  try { clearMemoryCaches.push((await import('../utils/nomeNegocioSessao')).limparNomeNegocioSessao); } catch {}
  try { clearMemoryCaches.push((await import('../components/Jornada')).descartarJornadaAntecipada); } catch {}
  // Trilha da Home: último estado por conta (memória).
  try { clearMemoryCaches.push((await import('../services/trilha')).descartarTrilha); } catch {}
  try { clearMemoryCaches.push((await import('../utils/initialRoute')).reiniciarEntradaConferida); } catch {}
  // Foto do Perfil em memória (Home/Perfil): a próxima conta não vê a da anterior.
  try { clearMemoryCaches.push((await import('../hooks/useAvatar')).limparAvatarSessao); } catch {}
  // Tour v6 (337): tudo que ficava em memória do módulo com dado da conta
  // (a busca "xyz" da conta A aparecia na conta B). Cada import é isolado:
  // um módulo que falhar não impede os outros.
  const limpar = async (carregar, nome) => {
    try { const fn = (await carregar())[nome]; if (typeof fn === 'function') clearMemoryCaches.push(fn); } catch {}
  };
  await limpar(() => import('../screens/AtualizarPrecosScreen'), 'esquecerUltimasListasPrecos');
  await limpar(() => import('../hooks/useDicaDaVez'), 'esquecerContextoDicas');
  await limpar(() => import('../components/preci/PreciFaixa'), '_zerarFaixas');
  await limpar(() => import('../components/preci/PreciCompanheira'), 'esquecerCompanheiraMinimizada');
  await limpar(() => import('../components/preci/regras'), '_zerarToFraco');
  await limpar(() => import('../components/ComemoracaoProduto'), 'descartarComemoracaoPendente');
  await limpar(() => import('../components/AvisoMargemHost'), 'descartarAvisoMargem');
  await limpar(() => import('../utils/dataSync'), 'esquecerLinhasRecentes');
  // Tour v6 (B8): tela salva para o F5 no navegador é da conta que saiu.
  await limpar(() => import('../utils/navegacaoPersistida'), 'esquecerNavegacao');
  let clearPersistedAccountPrefs;
  try {
    const [{ voltarPreferenciasAoPadrao }, { PREFS_DA_CONTA }] = await Promise.all([
      import('../hooks/usePersistedState'), import('../utils/logoutCleanup'),
    ]);
    clearPersistedAccountPrefs = () => voltarPreferenciasAoPadrao(PREFS_DA_CONTA);
  } catch {}
  try { storage = require('@react-native-async-storage/async-storage').default; } catch {}
  await clearLocalAccountData({ storage, resetDatabase, clearQueryCache, clearFeaturesCache, clearStatusFinanceiro, clearPersistedAccountPrefs, clearMemoryCaches });
}

/**
 * Tour 10 (C01b): `onboarding_done`/`entrada_adiada` são do aparelho, não da
 * conta. Outra conta entrando sem "Sair" (link mágico, inclusive abrindo o app
 * a frio pelo link) herdava as flags e ia direto para as abas, pulando "Seu
 * negócio". Guarda de quem são as flags e limpa quando a conta muda. Sem dono
 * gravado (versão anterior), as flags ficam com a conta atual.
 */
async function flagsDaConta(userId) {
  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    const dono = await AsyncStorage.getItem('flags_conta');
    if (dono === userId) return;
    // Tour 19 (rodada 20): outra conta entrou sem "Sair" (link mágico, também
    // abrindo o app a frio): mesma limpeza do logout — banco e cache de
    // consultas (inclusive leituras em voo da conta anterior), caches de
    // memória da sessão, rascunhos e flags do aparelho. Antes só as duas flags.
    if (contaMudou(dono, userId)) {
      try { await limparDadosLocaisDaConta(); } catch { /* segue */ }
      await AsyncStorage.multiRemove(['onboarding_done', 'entrada_adiada']);
    }
    await AsyncStorage.setItem('flags_conta', userId);
  } catch { /* segue */ }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  // Sessão 28.9 — APP-01: flag que indica que o user clicou no link de reset
  // de senha. Quando true, AppNavigator força a tela ResetPassword mesmo que
  // a sessão de recovery do Supabase pareça "logada".
  const [passwordRecovery, setPasswordRecovery] = useState(
    // Não espera o evento PASSWORD_RECOVERY: ele sai num setTimeout dentro do
    // _initialize() do auth-js e se perde quando o React ainda não assinou
    // (aba nova vinda do e-mail, bundle frio). A URL já foi lida em
    // src/config/supabase.js, antes do client apagar o fragmento.
    () => isRecoveryIntent(),
  );
  const lastActiveRef = useRef(Date.now());
  const timeoutRef = useRef(null);
  // Sessão 28.56 — flag pra distinguir SIGNED_OUT intencional (user clicou em
  // sair) de espúrio (sessão expirou em background). Só aceitamos o intencional.
  const intentionalSignOutRef = useRef(false);
  // Tour 12 (H10j): última sessão boa e nova tentativa de renovar quando o
  // servidor está fora (rede/infra não desloga; ver src/utils/authRede.js).
  const ultimaSessaoRef = useRef(null);
  const tentarDeNovoRef = useRef(null);
  useEffect(() => {
    if (session) ultimaSessaoRef.current = session;
    marcarUsuarioLogado(!!session);
  }, [session]);
  useEffect(() => () => { if (tentarDeNovoRef.current) clearTimeout(tentarDeNovoRef.current); }, []);

  // Sessão mantida só no aparelho (refresh falhou por rede): tenta renovar de
  // tempos em tempos. Renovou → TOKEN_REFRESHED atualiza o estado. Erro
  // definitivo do token → sai da conta de verdade.
  const agendarRenovacao = useCallback((ms = 20000) => {
    if (tentarDeNovoRef.current) clearTimeout(tentarDeNovoRef.current);
    tentarDeNovoRef.current = setTimeout(async () => {
      tentarDeNovoRef.current = null;
      const ultima = ultimaSessaoRef.current;
      if (!ultima?.refresh_token) return;
      let sessaoNova = null;
      let erro = null;
      try {
        const r = await supabase.auth.refreshSession({ refresh_token: ultima.refresh_token });
        sessaoNova = r?.data?.session || null;
        erro = r?.error || null;
      } catch (e) { erro = e; }
      const decisao = decidirSaidaEspuria({ temSessaoAnterior: true, sessaoNova, erro });
      if (decisao === 'manter-nova') {
        setSession(sessaoNova);
        setUser(sessaoNova.user ?? null);
        return;
      }
      if (decisao === 'manter-offline') { agendarRenovacao(Math.min(ms * 2, 120000)); return; }
      ultimaSessaoRef.current = null;
      try { await limparDadosLocaisDaConta(); } catch {}
      setSession(null);
      setUser(null);
      reportSetUser(null);
    }, ms);
  }, []);

  // App instalado: o auth-js só renova o token sozinho com o app em primeiro
  // plano se alguém ligar o relógio dele (no web isso vem da visibilidade da aba).
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    try { supabase.auth.startAutoRefresh(); } catch {}
    const sub = AppState.addEventListener('change', (st) => {
      try {
        if (st === 'active') supabase.auth.startAutoRefresh();
        else supabase.auth.stopAutoRefresh();
      } catch {}
    });
    return () => sub.remove();
  }, []);

  const handleInactivityLogout = useCallback(async () => {
    if (user) {
      // Sessão 28.56 — sinaliza SIGNED_OUT como intencional
      intentionalSignOutRef.current = true;
      try {
        await supabase.auth.signOut();
      } catch (e) {
        captureException(e, { action: 'inactivityLogout' });
      } finally {
        // Mesmo se o servidor não responder: rascunhos desta conta não podem
        // ficar para quem usar o computador depois.
        await limparDadosLocaisDaConta();
      }
    }
  }, [user]);

  // Track app state for inactivity timeout
  // Mobile: usa AppState (background/active)
  // Web: usa eventos de mouse/teclado/visibilidade (Sessão 28.44 — security H3)
  useEffect(() => {
    if (Platform.OS !== 'web') {
      // Native: AppState transitions
      const handleAppStateChange = async (nextState) => {
        if (nextState === 'active') {
          const elapsed = Date.now() - lastActiveRef.current;
          const timeout = await getEffectiveTimeout();
          if (elapsed >= timeout && user) {
            handleInactivityLogout();
          }
          lastActiveRef.current = Date.now();
        } else if (nextState === 'background') {
          lastActiveRef.current = Date.now();
        }
      };
      const sub = AppState.addEventListener('change', handleAppStateChange);
      return () => sub.remove();
    }

    // Web: registra listeners de atividade + heartbeat de checagem.
    // Sem isso, máquinas compartilhadas (escritório, lan house) ficam logadas
    // indefinidamente até user fechar a aba.
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const bumpActivity = () => { lastActiveRef.current = Date.now(); };
    const checkInactivity = async () => {
      if (!user) return;
      const elapsed = Date.now() - lastActiveRef.current;
      const timeout = await getEffectiveTimeout();
      if (elapsed >= timeout) {
        handleInactivityLogout();
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(ev => document.addEventListener(ev, bumpActivity, { passive: true }));

    const onVisibility = () => {
      // Sessão 28.38 BUG FIX: ordem invertida — bumpa ANTES de checar. Antes,
      // ao voltar pra aba depois de tempo, checkInactivity rodava com lastActive
      // velho → logout instantâneo. Agora bumpamos primeiro (representa o ato
      // de voltar pra aba como "atividade") e só checa se ainda assim faz sentido.
      bumpActivity();
      if (!document.hidden) checkInactivity();
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Heartbeat: checa a cada 60s (mais barato do que checar a cada evento)
    const heartbeat = setInterval(checkInactivity, 60 * 1000);

    return () => {
      events.forEach(ev => document.removeEventListener(ev, bumpActivity));
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(heartbeat);
    };
  }, [user, handleInactivityLogout]);

  // Primeira sessão da conta: registra o cadastro e grava a origem (anúncio) no perfil.
  const userId = user?.id;
  useEffect(() => {
    if (userId) syncMarketingForUser(user, supabase);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Respondeu o aviso de cookies já logado: grava o aceite no perfil na hora
  // (a compra só chega ao Meta com aceite gravado; ver asaas-webhook).
  useEffect(() => {
    if (!userId) return undefined;
    return aoResponderCookies(async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (data?.user) await syncMarketingForUser(data.user, supabase);
      } catch {}
    });
  }, [userId]);

  // Migração 19/10/2026: rendimento das receitas do Kit de Início (uma vez por
  // usuário, flag no user_metadata). Em segundo plano, depois do login.
  useEffect(() => {
    if (!userId) return undefined;
    const t = setTimeout(async () => {
      try {
        const { migrarRendimentoKit } = require('../services/migracaoRendimentoKit');
        const db = await getDatabase();
        await migrarRendimentoKit({ db, user, supabase, avisar: (msg) => showToast(msg, 'info', 8000) });
      } catch (e) {
        console.warn('[migracaoRendimentoKit]', e?.message || e);
      }
    }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Aberturas (instalado x navegador): mede instalação e retorno de verdade.
  useEffect(() => {
    if (!userId || Platform.OS !== 'web') return undefined;
    return iniciarRegistroAberturas(supabase, userId, () => {
      trackEvent('AbriuPeloApp', { content_name: 'app_instalado' });
    });
  }, [userId]);

  // Primeiro preço (1º produto próprio com preço) e Ativação (3 produtos próprios):
  // confere a cada mudança em produtos.
  useEffect(() => {
    if (!userId || Platform.OS !== 'web') return undefined;
    const conferir = () => { checkPrimeiroPreco(supabase); checkActivation(supabase); };
    conferir();
    return subscribeDataChanged((table) => {
      if (table === 'produtos') conferir();
    });
  }, [userId]);

  useEffect(() => {
    // Get initial session — depois do link de e-mail da URL (token_hash,
    // recuperação legada) ter sido tratado, senão a tela piscava o login antes
    // do verifyOtp terminar.
    authLinkReady()
      .catch(() => null)
      .then(() => supabase.auth.getSession())
      .then(async ({ data: { session: sessaoLida }, error: erroSessao }) => {
        let s = sessaoLida;
        // Tour 12 (H10j): abriu o app com o servidor fora e o token vencido —
        // o refresh falhou por rede e o getSession devolve null. A sessão
        // continua guardada no aparelho: entra com ela e tenta renovar depois.
        if (!s && erroSessao && ehFalhaDeRede(erroSessao)) {
          try {
            const AsyncStorage = require('@react-native-async-storage/async-storage').default;
            s = sessaoDoArmazenamento(await AsyncStorage.getItem(supabase.auth.storageKey));
          } catch { s = null; }
          if (s) { ultimaSessaoRef.current = s; agendarRenovacao(); }
        }
        if (s?.user?.id) await flagsDaConta(s.user.id);
        setSession(s);
        setUser(s?.user ?? null);
        reportSetUser(s?.user ?? null);
        setLoading(false);
        // Link vencido/recusado, e-mail confirmado ou trocado: avisa uma vez.
        // (Redefinir senha mostra o próprio erro na tela.)
        const aviso = takeAuthLinkNotice();
        if (aviso) {
          setTimeout(() => {
            showToast(aviso.message, aviso.tone === 'error' ? 'alert-circle' : 'check-circle', 8000);
          }, 400);
        }
      })
      .catch(() => setLoading(false));

    // Listen for auth changes
    // Tour desktop final (112–113): o auth-js chama este callback DENTRO da
    // trava da sessão e espera por ele. Abaixo há refreshSession/getSession
    // (pedem a mesma trava): chamados ali dentro, travavam o auth para sempre
    // (skeleton eterno, selos PRO, login ao recarregar). foraDaTravaDoAuth
    // devolve na hora e trata depois, um evento por vez (src/utils/authRede.js).
    const tratarEvento = foraDaTravaDoAuth(async (_event, { s, linkPendenteNoEvento }) => {
      addBreadcrumb({ category: 'auth', message: `auth event: ${_event}` });
      // Outra conta entrou sem sair da anterior: o banco em cache gravaria com o
      // user_id velho (RLS recusa). Zera o banco e o cache de consultas.
      try {
        if (s?.user?.id && resetDatabaseSeOutroUsuario(s.user.id)) {
          const m = await import('../database/supabaseDb');
          if (m.clearQueryCache) m.clearQueryCache();
        }
        // Tour 10 (C01b): flags de onboarding de outra conta no aparelho.
        if (s?.user?.id) await flagsDaConta(s.user.id);
      } catch {}
      if (__DEV__ && typeof console !== 'undefined' && console.log) {
        console.log('[AuthContext] event:', _event, 'hasSession:', !!s);
      }
      // Tour 20 (rodada 21): app aberto por link de entrada — a sessão deste
      // evento pode ser a GUARDADA (conta anterior). Segura a tela neutra; o
      // getSession depois do link (acima) mostra a conta certa.
      if (!mostrarSessaoDoEvento({ linkPendente: linkPendenteNoEvento })) {
        if (_event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
        return;
      }
      // Sessão 28.54 — TOKEN_REFRESHED sem session: ignora pra evitar logout espúrio
      if (_event === 'TOKEN_REFRESHED' && !s) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[AuthContext] TOKEN_REFRESHED sem session — ignorando');
        }
        return;
      }
      // Sessão 28.57 — SIGNED_OUT espontâneo: 3 camadas de defesa antes de aceitar.
      // (1) tenta refreshSession → se recupera, mantém user.
      // (2) tenta getSession → se ainda há sessão no storage, mantém user.
      // (3) último recurso: limpa user. Só limpa se as 3 falharem.
      // Bypassa toda essa lógica se foi intencional (intentionalSignOutRef).
      if (_event === 'SIGNED_OUT' && !intentionalSignOutRef.current) {
        // Camada 1 — refreshSession. Tour 12 (H10j): o auth-js já apagou a
        // sessão do aparelho, então renova com o ÚLTIMO refresh token conhecido.
        // Falha de rede (servidor fora) não desloga: mantém a sessão local e
        // tenta de novo; só erro definitivo do token (400/401 refresh_token_not_found…) sai.
        const ultima = ultimaSessaoRef.current;
        if (ultima?.refresh_token) {
          let sessaoNova = null;
          let erro = null;
          try {
            const r = await supabase.auth.refreshSession({ refresh_token: ultima.refresh_token });
            sessaoNova = r?.data?.session || null;
            erro = r?.error || null;
          } catch (e) { erro = e; }
          const decisao = decidirSaidaEspuria({ temSessaoAnterior: true, sessaoNova, erro });
          if (decisao === 'manter-nova') {
            setSession(sessaoNova);
            setUser(sessaoNova.user ?? null);
            reportSetUser(sessaoNova.user ?? null);
            setLoading(false);
            return;
          }
          if (decisao === 'manter-offline') {
            if (typeof console !== 'undefined' && console.warn) {
              console.warn('[AuthContext] SIGNED_OUT por falha de rede — mantendo a sessão local');
            }
            setSession(ultima);
            setUser(ultima.user ?? null);
            setLoading(false);
            agendarRenovacao();
            return;
          }
        }
        try {
          const { data: { session: refreshed } } = await supabase.auth.refreshSession();
          if (refreshed) {
            if (typeof console !== 'undefined' && console.warn) {
              console.warn('[AuthContext] SIGNED_OUT espúrio recuperado via refreshSession');
            }
            setSession(refreshed);
            setUser(refreshed.user ?? null);
            reportSetUser(refreshed.user ?? null);
            setLoading(false);
            return;
          }
        } catch (e) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[AuthContext] refreshSession falhou:', e?.message);
          }
        }
        // Camada 2 — getSession (storage ainda tem token válido?)
        try {
          const { data: { session: current } } = await supabase.auth.getSession();
          if (current) {
            if (typeof console !== 'undefined' && console.warn) {
              console.warn('[AuthContext] SIGNED_OUT espúrio — getSession ainda válido');
            }
            setSession(current);
            setUser(current.user ?? null);
            reportSetUser(current.user ?? null);
            setLoading(false);
            return;
          }
        } catch (e) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[AuthContext] getSession falhou:', e?.message);
          }
        }
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[AuthContext] SIGNED_OUT confirmado após 3 camadas — deslogando');
        }
      }
      // Saída confirmada (botão, inatividade, sessão expirada, outra aba):
      // limpa rascunhos e caches da conta que saiu.
      if (_event === 'SIGNED_OUT') {
        ultimaSessaoRef.current = null;
        if (tentarDeNovoRef.current) { clearTimeout(tentarDeNovoRef.current); tentarDeNovoRef.current = null; }
        try { await limparDadosLocaisDaConta(); } catch {}
      }
      setSession(s);
      setUser(s?.user ?? null);
      reportSetUser(s?.user ?? null);
      // Sessão 28.9 — APP-01: detecta quando user voltou do email de reset de senha.
      if (_event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
      }
      // Reset flag se foi um signOut intencional concluído
      if (_event === 'SIGNED_OUT') intentionalSignOutRef.current = false;
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      // Lido na chegada do evento (antes de qualquer espera): um evento da
      // sessão guardada tratado depois do link não pode sobrescrever a conta nova.
      tratarEvento(_event, { s, linkPendenteNoEvento: authLinkPendente() });
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email, password) => {
    addBreadcrumb({ category: 'auth', message: 'signIn attempt' });
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      // Sessão 28.32: limpa "última tab visitada" pra login sempre cair em Painel Geral.
      try {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        await AsyncStorage.removeItem('precificai_last_tab');
      } catch {}
      // Sessão 28.34: HARD RELOAD no web logo após login.
      // Motivos:
      //  1. Garante que o usuário sempre carregue a versão mais recente do bundle
      //     (deploys novos no Vercel). Sem isso, browsers com SW/cache podiam
      //     mostrar versão antiga durante minutos.
      //  2. Resolve race condition do redirect: às vezes a navegação pra MainTabs
      //     acontecia ANTES do removeItem(LAST_TAB_KEY) propagar → usuário caía
      //     em tab aleatória. Reload elimina toda a state stale.
      //  3. Limpa qualquer cache em memória (supabaseDb, contextos React) que
      //     pudessem reter dados do login anterior.
      //
      // Supabase persiste a sessão em localStorage SÍNCRONO antes do
      // signInWithPassword resolver, então o reload preserva a autenticação.
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.reload) {
        // Pequeno delay pra deixar o React render do state de loading do LoginScreen
        // antes de matar o frame.
        setTimeout(() => { try { window.location.reload(); } catch {} }, 80);
      }
      return data;
    } catch (err) {
      captureException(err, { screen: 'Login', action: 'signIn' });
      throw err;
    }
  };

  const signUp = async (email, password) => {
    addBreadcrumb({ category: 'auth', message: 'signUp attempt' });
    try {
      // Audit A4: quando "Confirm email" estiver ligado no Supabase, o link de
      // confirmação volta pro app (não pro localhost padrão do GoTrue).
      const emailRedirectTo =
        Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
          ? `${window.location.origin}/`
          : undefined;
      // Origem do cadastro (campanha/anúncio) vai junto no perfil: com confirmação
      // de e-mail ligada não há sessão aqui para gravar depois.
      const attribution = getAttribution();
      const options = {
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
        ...(attribution ? { data: { attribution } } : {}),
      };
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: Object.keys(options).length ? options : undefined,
      });
      if (error) throw error;
      // Sem sessão (falta confirmar o e-mail) o servidor fica para a primeira sessão.
      if (data?.user) trackRegistrationOnce(data.user, data.session ? supabase : null);
      return data;
    } catch (err) {
      captureException(err, { screen: 'Register', action: 'signUp' });
      throw err;
    }
  };

  // Login com Google via Supabase OAuth.
  //
  // CONFIGURAÇÃO NECESSÁRIA (faça uma vez no painel/console):
  //
  // 1) Supabase Dashboard → Authentication → Providers → Google
  //    - Habilite o provider
  //    - Cole o Client ID e Client Secret obtidos do Google Cloud Console
  //
  // 2) Google Cloud Console → APIs & Services → Credentials
  //    - Crie um OAuth 2.0 Client ID (tipo "Web application")
  //    - Authorized JavaScript origins:
  //        https://app.precificaiapp.com
  //        http://localhost:8081   (dev)
  //    - Authorized redirect URIs:
  //        https://<seu-projeto>.supabase.co/auth/v1/callback
  //
  // 3) Supabase Dashboard → Authentication → URL Configuration
  //    - Site URL: https://app.precificaiapp.com
  //    - Additional Redirect URLs: http://localhost:8081
  //
  // App instalado (iOS/Android): o mesmo provedor do site, aberto numa janela
  // do navegador do sistema (Custom Tabs / ASWebAuthenticationSession) que
  // volta pelo deep link precificai://auth-callback com `?code=` (PKCE). O
  // código só vale com o verificador guardado no AsyncStorage deste app: outro
  // app que registre o esquema `precificai://` e intercepte o retorno não
  // consegue trocá-lo por sessão. Tokens no fragmento são recusados.
  // Não precisa de credencial nativa no Google Cloud; só o deep link na lista
  // "Additional Redirect URLs" do Supabase (precificai://**).
  const signInWithGoogleNativo = async () => {
    const WebBrowser = require('expo-web-browser');
    const Linking = require('expo-linking');
    const { lerRetornoOAuth } = require('../utils/oauthNativo');
    const redirectTo = Linking.createURL('auth-callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) throw error;
    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== 'success') return null; // fechou a janela: não é erro
    const r = lerRetornoOAuth(res.url);
    if (r.erro) throw new Error(r.erro);
    if (!r.code) throw new Error('O Google não devolveu o login. Tente de novo.');
    const { error: e } = await supabase.auth.exchangeCodeForSession(r.code);
    if (e) throw e;
    return { ok: true };
  };

  const signInWithGoogle = async () => {
    addBreadcrumb({ category: 'auth', message: 'signInWithGoogle attempt' });
    try {
      if (Platform.OS !== 'web') return await signInWithGoogleNativo();
      const redirectTo = (typeof window !== 'undefined' && window.location)
        ? `${window.location.origin}` // volta pro site após auth
        : 'https://app.precificaiapp.com';
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        // Sem `prompt: 'consent'`: ele forçava a tela de permissão do Google a
        // cada login de novo. O app não usa o refresh token do Google.
        options: { redirectTo },
      });
      if (error) throw error;
      return data;
    } catch (err) {
      captureException(err, { screen: 'Login', action: 'signInWithGoogle' });
      throw err;
    }
  };

  const signOut = async () => {
    addBreadcrumb({ category: 'auth', message: 'signOut' });
    // Sessão 28.56 — sinaliza que o SIGNED_OUT que vai chegar é INTENCIONAL
    // (o listener vai aceitar; caso contrário tentaria recuperar a sessão).
    intentionalSignOutRef.current = true;
    // Sessão 28.44 — security H2: invalida sessão Supabase ANTES do reset local.
    // Antes: resetDatabase rodava primeiro → se signOut falhasse (rede), token
    // ficava em storage e onAuthStateChange repopulava o user → estado zumbi.
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      reportSetUser(null);
      // Só limpa local APÓS Supabase confirmar o signOut. Banco local, cache
      // do supabaseDb, feature flags e rascunhos sem user_id (AUDITORIA #2/#3)
      // — mesma limpeza do logout por inatividade e do SIGNED_OUT.
      await limparDadosLocaisDaConta();
    } catch (err) {
      captureException(err, { action: 'signOut' });
      // Mesmo com erro, força limpeza local pra não deixar dados de outro user visíveis.
      // O onAuthStateChange resolve a sessão depois.
      try { resetDatabase(); } catch {}
      throw err;
    }
  };

  const resetPassword = async (email) => {
    addBreadcrumb({ category: 'auth', message: 'resetPassword attempt' });
    try {
      // Sessão 28.9 — APP-01: passa redirectTo explícito.
      // Sem isso, Supabase usa o "Site URL" do dashboard, que pode não estar
      // alinhado com o domínio do app. Resultado: email gerado tem link
      // quebrado E em alguns casos o envio falha silenciosamente.
      const redirectTo = (typeof window !== 'undefined' && window.location)
        ? `${window.location.origin}/reset-password`
        : 'https://app.precificaiapp.com/reset-password';
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
    } catch (err) {
      captureException(err, { screen: 'ForgotPassword', action: 'resetPassword' });
      throw err;
    }
  };

  // Sessão 28.9 — APP-01: helper pra o ResetPasswordScreen sinalizar que terminou
  // o fluxo de recovery (depois de redefinir senha + signOut).
  const clearPasswordRecovery = useCallback(() => {
    clearRecoveryIntent();
    setPasswordRecovery(false);
  }, []);

  // M-2: persiste a preferência "Lembrar de mim" do LoginScreen.
  // O valor é consultado por getEffectiveTimeout() a cada checagem de inatividade.
  const setRememberMe = useCallback(async (value) => {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      await AsyncStorage.setItem(REMEMBER_ME_KEY, value ? 'true' : 'false');
    } catch (e) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[AuthContext.setRememberMe] falhou:', e?.message);
      }
    }
  }, []);

  // Relê a sessão do storage e adota no estado. Usado pela tela "Verifique seu
  // email": quando a conta é confirmada em OUTRA aba, o auth-js avisa esta aba
  // por BroadcastChannel — mas se o aviso se perder (browser sem suporte, aba
  // suspensa), o storage compartilhado ainda tem a sessão. `getSession()`
  // sozinho não emite evento, então quem chama precisa deste adotar explícito.
  const reloadSession = useCallback(async () => {
    try {
      const { data: { session: s } } = await supabase.auth.getSession();
      if (s?.user) {
        setSession(s);
        setUser(s.user);
        reportSetUser(s.user);
        setLoading(false);
      }
      return s ?? null;
    } catch (e) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[AuthContext.reloadSession] falhou:', e?.message);
      }
      return null;
    }
  }, []);

  // Reenvia o link de confirmação de cadastro. O link expira em 1 hora; quem
  // tenta entrar depois disso recebe "email não confirmado" e precisa de outro.
  const resendConfirmation = async (email) => {
    addBreadcrumb({ category: 'auth', message: 'resendConfirmation attempt' });
    const emailRedirectTo =
      Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/`
        : undefined;
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      ...(emailRedirectTo ? { options: { emailRedirectTo } } : {}),
    });
    if (error) throw error;
  };

  return (
    <AuthContext.Provider value={{
      user, session, loading,
      signIn, signUp, signOut, resetPassword,
      signInWithGoogle,
      passwordRecovery, clearPasswordRecovery,
      setRememberMe,
      reloadSession,
      resendConfirmation,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
