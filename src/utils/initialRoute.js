import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSetupStatus } from './setupStatus';
import { rotaInicialEntrada, temFinanceiro, temNomeNoPerfil, CHAVE_ENTRADA_ADIADA, resultadoConferenciaEntrada } from './perfilSetup';
import { estaSomenteLeitura } from './somenteLeitura';
import { isDbErrorResult } from '../database/supabaseDb';

/** Marcado pela ComoFuncionaScreen (vídeo de 1 min). */
export const CHAVE_COMO_FUNCIONA = 'como_funciona_visto';
/** Marcado pela PrecoRapidoScreen: aparece sozinho uma vez só. */
export const CHAVE_PRECO_RAPIDO = 'preco_rapido_visto';

/**
 * Ingrediente + jornada + Financeiro → rota (onboarding v2, 10/12/2026),
 * pela regra pura `rotaInicialEntrada`: só a conta nova de verdade (sem
 * ingrediente, sem Financeiro, sem ter adiado nem concluído a entrada, e que
 * não está só para leitura) vai sozinha para a Entrada; o resto, MainTabs.
 * Devolve null quando a leitura falhou (quem chama decide: MainTabs).
 */
async function rotaPeloPerfil(db) {
  // Tour 10 (F12): todas as leituras numa leva só (antes: ingredientes, depois
  // 5 em paralelo, depois a jornada — 3 idas ao servidor em fila, ~2,6 s
  // medidos na abertura a frio).
  const lerJornadaP = (async () => {
    try {
      const { lerJornada } = require('../services/jornada');
      return await lerJornada();
    } catch (_) { return { erro: true }; }
  })();
  const adiadaP = AsyncStorage.getItem(CHAVE_ENTRADA_ADIADA).catch(() => null);
  const [insumos, fixas, vars, fat, comPreco, perfil] = await Promise.all([
    db.getAllAsync('SELECT id FROM materias_primas LIMIT 1'),
    db.getAllAsync('SELECT id FROM despesas_fixas LIMIT 1'),
    db.getAllAsync('SELECT id FROM despesas_variaveis LIMIT 1'),
    db.getAllAsync('SELECT valor FROM faturamento_mensal'),
    db.getAllAsync('SELECT id FROM produtos WHERE preco_venda > 0 LIMIT 1'),
    db.getAllAsync('SELECT nome_negocio FROM perfil LIMIT 1'),
  ]);
  if (isDbErrorResult(insumos)) return null;
  const temIngredientes = Array.isArray(insumos) && insumos.length > 0;
  if (temIngredientes) {
    await AsyncStorage.setItem('onboarding_done', 'true');
    return 'MainTabs';
  }
  // Tour 15 (rodada 16): leitura do perfil com erro também é "desconhecido"
  // (antes seguia como se tivesse nome e a conta nova pulava "Seu negócio").
  if ([fixas, vars, fat, comPreco, perfil].some((r) => isDbErrorResult(r))) return null;
  let adiada = false;
  try { adiada = !!(await adiadaP); } catch (_) { /* segue */ }
  let entradaConcluida = false;
  try {
    const j = await lerJornadaP;
    // j.erro = leitura falhou: desconhecido. Decide pelo resto: a entrada
    // concluída grava ingrediente e Financeiro, que já mandam para MainTabs.
    if (!j?.erro) {
      entradaConcluida = !!j?.concluidas?.has?.('entrada');
      if (j?.dados?.entrada?.adiada_em || j?.entrada?.adiada_em) adiada = true;
    }
  } catch (_) {
    // Sem a jornada: decide pelo resto.
  }
  let somenteLeitura = false;
  // Na abertura o acesso pode ainda ser 'legado' (desconhecido): segue para a
  // Entrada, que espera a assinatura (syncPlanFromServer) e bloqueia na hora.
  try { somenteLeitura = estaSomenteLeitura(); } catch (_) { /* desconhecido: segue */ }
  return rotaInicialEntrada({
    temIngredientes,
    entradaConcluida,
    adiada,
    financeiro: temFinanceiro({ fixas, vars, fat }),
    somenteLeitura,
    temProdutoComPreco: Array.isArray(comPreco) && comPreco.length > 0,
    // Rodada 6: conta nova sem nome do negócio passa antes pela tela "Seu negócio".
    temNomeNegocio: temNomeNoPerfil(perfil) !== false,
  });
}

/**
 * Depois da tela "Seu negócio" (ProfileSetup): conta nova segue para a
 * Entrada; conta que caiu ali por erro na abertura volta para o app.
 * @returns {Promise<'Entrada'|'MainTabs'>}
 */
export async function rotaDepoisDoNegocio() {
  try {
    const { getDatabase } = require('../database/database');
    const db = await getDatabase();
    const r = await rotaPeloPerfil(db);
    return r === 'MainTabs' ? 'MainTabs' : 'Entrada';
  } catch (_) {
    return 'Entrada';
  }
}

// Uma vez por abertura do app: a Home não fica mandando para a Entrada.
let entradaConferida = false;

/**
 * Rodada 3 (17/12/2026): conta nova caía na Home ("Seu primeiro preço") em vez
 * da abertura do onboarding — a rota inicial pode ter resolvido como MainTabs
 * pelo prazo de 5 s do AppContent (1ª carga lenta) ou por um `onboarding_done`
 * de outra sessão. A Home chama isto ao montar: true = é conta nova de verdade
 * (mesma regra da rota inicial, sem olhar o `onboarding_done`) e deve abrir a
 * Entrada. Contas antigas, quem tem produto com preço, quem adiou ("Depois")
 * ou concluiu, e leitura com erro: false. Só responde true uma vez por sessão.
 */
/** A Entrada já abriu nesta sessão (pela rota inicial ou por um toque): a Home não redireciona. */
export function marcarEntradaConferida() {
  entradaConferida = true;
}

// Tour 19 (rodada 20): geração da conta. A conferência que começou com a
// conta anterior (link mágico trocando de conta na abertura a frio) não marca
// nem responde pela conta nova.
let geracaoConta = 0;

/** C01/I01: outra conta entrou sem fechar o app; a Home volta a conferir a Entrada. */
export function reiniciarEntradaConferida() {
  entradaConferida = false;
  geracaoConta += 1;
  conferindoEntrada = null;
}

let conferindoEntrada = null;

/**
 * @returns {Promise<'Entrada'|'ProfileSetup'|false>} rota a abrir por cima da Home, ou false.
 * Uma conferência por vez: quem chama durante outra recebe false (a primeira navega).
 */
export function deveAbrirEntradaNaHome() {
  if (entradaConferida) return Promise.resolve(false);
  if (conferindoEntrada) return conferindoEntrada.then(() => false, () => false);
  const geracao = geracaoConta;
  const atual = (async () => {
    let r = null;
    try {
      const { getDatabase } = require('../database/database');
      const db = await getDatabase();
      // Tour 10 (C01b): sem nome do negócio vai para "Seu negócio" (registrada
      // sempre no RootStack), que segue sozinha para a Entrada. Antes a Home ia
      // direto à Entrada e a conta nova que abria pelas abas (prazo de 5 s da
      // rota inicial no cold start / troca de conta) pulava essa tela.
      r = await rotaPeloPerfil(db);
    } catch (_) {
      r = null;
    }
    const { conferida, rota } = resultadoConferenciaEntrada(r);
    // Outra conta entrou no meio: esta resposta é da anterior.
    if (geracao !== geracaoConta) return false;
    // A Entrada pode ter aberto no meio (marcarEntradaConferida): não navega de novo.
    if (entradaConferida) return false;
    if (conferida) entradaConferida = true;
    return rota;
  })().finally(() => { if (conferindoEntrada === atual) conferindoEntrada = null; });
  conferindoEntrada = atual;
  return atual;
}

/**
 * Determina a rota inicial do RootStack para usuários autenticados.
 *
 * Fluxo (onboarding v2, 10/12/2026):
 *  1. MainTabs — `onboarding_done`, ingrediente, Financeiro, entrada feita ou adiada, só leitura
 *  2. Entrada — conta nova de verdade (retoma da fase salva)
 *
 * `skipWelcomeTour` é aceito por compatibilidade (WelcomeTourScreen) e ignorado.
 *
 * @returns {Promise<'Entrada'|'ProfileSetup'|'MainTabs'>}
 */
export async function determineInitialRoute() {
  try {
    // Se o usuário já completou o onboarding, vai direto para o app
    const onboardingDone = await AsyncStorage.getItem('onboarding_done');
    if (onboardingDone === 'true') return 'MainTabs';

    const { getDatabase } = require('../database/database');
    const db = await getDatabase();

    // Audit M5: `[]`/null por ERRO de rede não é "sem perfil" — um usuário maduro
    // caía no onboarding a cada falha transitória. Erro → MainTabs (seguro).
    return (await rotaPeloPerfil(db)) || 'MainTabs';
  } catch (err) {
    // Audit P1: silent catch original lançava o usuário direto em MainTabs em
    // qualquer falha (DB não montada, perfil corrompido, etc.) — pior UX possível
    // pois mostra app vazio sem explicação. Loga a falha (Sentry capta via
    // global handler) e devolve ProfileSetup, que é benigno tanto para usuário
    // novo quanto para retornante (vai apenas re-confirmar nome).
    console.error('[determineInitialRoute]', err);
    return 'ProfileSetup';
  }
}

/**
 * F1-J1-03: variante de `determineInitialRoute` que devolve a rota e, se
 * houve falha, expõe o objeto de erro para a camada de navegação poder
 * mostrar uma tela de erro com retry em vez de jogar o usuário num app
 * silencioso/vazio. Mantém compat: rota fallback continua sendo
 * `ProfileSetup` em caso de erro.
 *
 * @returns {Promise<{route: 'Entrada'|'ProfileSetup'|'MainTabs', routeError: Error|null}>}
 */
export async function determineInitialRouteWithError() {
  try {
    const route = await determineInitialRoute();
    return { route, routeError: null };
  } catch (err) {
    // `determineInitialRoute` já tem catch interno e devolve 'ProfileSetup',
    // então isso só é alcançado em falhas catastróficas (require quebrado, etc).
    console.error('[determineInitialRouteWithError]', err);
    return { route: 'ProfileSetup', routeError: err };
  }
}

/**
 * F1-J1-03: variante explícita que detecta falha de `getSetupStatus` (DB).
 * Diferente de `determineInitialRoute`, não engole o erro — devolve a rota
 * fallback (`ProfileSetup`) E o erro original para a UI exibir retry.
 *
 * Quando há sucesso, `routeError` é `null` e `route` é a rota normal.
 *
 * Esta função duplica a lógica de `determineInitialRoute` com tratamento de
 * erro mais granular para que possamos distinguir "fluxo normal" de
 * "DB falhou — não sei se você tem dados". A duplicação é intencional para
 * manter `determineInitialRoute` (callers existentes) com signature String.
 */
export async function determineInitialRouteSafe() {
  try {
    const onboardingDone = await AsyncStorage.getItem('onboarding_done');
    if (onboardingDone === 'true') return { route: 'MainTabs', routeError: null };

    const { getDatabase } = require('../database/database');
    const db = await getDatabase();

    // Onboarding v2 (10/12/2026): conta nova ou vazia cai na Entrada.
    const rota = await rotaPeloPerfil(db);
    if (rota === null || rota === 'MainTabs' || rota === 'ProfileSetup') {
      return { route: rota || 'MainTabs', routeError: null };
    }

    // Erro aqui significa DB acessível mas getSetupStatus quebrou — caso
    // que o `determineInitialRoute` original mascarava. Expomos para a UI.
    try {
      // Continua lendo o status: falha de leitura vira routeError (abaixo).
      await getSetupStatus();
      return { route: rota, routeError: null };
    } catch (statusErr) {
      console.error('[determineInitialRouteSafe.getSetupStatus]', statusErr);
      return { route: 'ProfileSetup', routeError: statusErr };
    }
  } catch (err) {
    console.error('[determineInitialRouteSafe]', err);
    return { route: 'ProfileSetup', routeError: err };
  }
}
