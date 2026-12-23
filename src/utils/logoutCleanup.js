/**
 * logoutCleanup — o que sai do aparelho quando a conta sai.
 *
 * Antes só o botão "Sair" limpava; o logout por inatividade e o SIGNED_OUT
 * vindo do auth-js (sessão expirada, saída em outra aba) deixavam os rascunhos
 * para trás. Num computador compartilhado, o rascunho da conta A reabria e era
 * salvo na conta B. Todos os caminhos de saída chamam `clearLocalAccountData`.
 *
 * Dependências por parâmetro: testável em Node, sem Expo.
 */

// Tour v6 (337): buscas e filtros que as telas guardam com usePersistedState
// (prefixo "@pref:"). O valor é da conta (texto buscado, id de categoria,
// preço por canal, insumo escolhido): a busca "xyz" da conta A aparecia na
// conta B. Ordenação e modo de lista são do aparelho e ficam.
export const PREFS_DA_CONTA = Object.freeze([
  'atualizarPrecos.busca',
  'suporte.busca',
  'deliveryPrecos.busca',
  'deliveryPrecos.customPrices',
  'comparativoCanais.busca',
  'relatorioSimples.filtroCategoria',
  'embalagens.filtroCategoria',
  'deliveryCombos.busca',
  'preparos.filtroCategoria',
  'bcg.filterClass',
  'deliveryProdutos.buscaItem',
  'listaCompras.busca',
  'fornecedores.busca',
  'fornecedores.filtroCategoria',
  'simulador.ajuste',
  'simulador.insumo',
  'produtos.filtroLucro',
].map((k) => `@pref:${k}`));

// Chaves do AsyncStorage sem user_id: valem para "quem estiver logado".
export const LOCAL_KEYS_CLEARED_ON_SIGNOUT = Object.freeze([
  ...PREFS_DA_CONTA,
  // Rascunhos de criação/edição que reabrem sozinhos.
  'entityDraftToRestore',
  'reopenEntityModalAfterEdit',
  'reopenNestedPreparoOnMount',
  'deliveryComboDraft',
  'reopenPreparoFormAfterEdit',
  // Preferências da conta guardadas no aparelho.
  'segmento_negocio',
  // Tour 6 (C02): segmento e receitas base anotadas na Entrada (chaves antigas,
  // sem user_id; o segmento agora é salvo por conta).
  'entrada_segmento',
  'entrada_bases_anotadas',
  // Onboarding v2: flags do aparelho, não da conta. Sem limpar, a 2ª conta no
  // mesmo navegador pulava a Entrada.
  'entrada_adiada',
  'onboarding_done',
  // C01/I01: aba e ferramenta do Mais da sessão anterior. Sem limpar, a conta
  // nova entrava no menu Mais (ou no Financeiro) da conta que saiu.
  'precificai_last_tab',
  'precificai_last_mais_screen',
  // Tour 14: última Home boa (cache offline). Já é por conta; sai junto.
  'home_ultima_carga_v1',
  // Tour 18 (rodada 19): última lista de Produtos boa (cache offline, por conta).
  'produtos_ultima_carga_v1',
  // Tour 20 (rodada 21): Atualizar preços e Financeiro (cache offline, por conta).
  'precos_ultima_carga_v1',
  'financeiro_ultima_carga_v1',
  // Trilha da Home (22/12/2026): último retrato bom da conta (por conta).
  'trilha_ultima_v1',
  // Tour v6 (337): Precí minimizada pela conta que saiu (companheira da Entrada).
  'preci_companheira_minimizada',
]);

// Tour v6 (337): chaves com uma parte variável (uma por tela).
export const LOCAL_KEY_PREFIXES_CLEARED_ON_SIGNOUT = Object.freeze([
  'preci_faixa_minimizada_',
]);

/**
 * Limpa banco local, caches e chaves da conta. Cada passo é independente: uma
 * falha não impede os outros. Idempotente (pode rodar mais de uma vez).
 *
 * @param {{
 *   storage?: { multiRemove?: Function, removeItem?: Function },
 *   resetDatabase?: Function,
 *   clearQueryCache?: Function,
 *   clearFeaturesCache?: Function,
 *   clearStatusFinanceiro?: Function,
 *   clearMemoryCaches?: Function[],
 * }} deps
 */
export async function clearLocalAccountData(deps = {}) {
  const { storage, resetDatabase, clearQueryCache, clearFeaturesCache, clearStatusFinanceiro, clearPersistedAccountPrefs, clearMemoryCaches = [] } = deps;
  try { resetDatabase?.(); } catch {}
  // Tour v6 (337): telas ainda montadas voltam a busca/filtro ao padrão.
  try { clearPersistedAccountPrefs?.(); } catch {}
  // Tour 19 (rodada 20): caches de memória da sessão (leitura antecipada da
  // Jornada, nome do negócio, conferência da Entrada).
  for (const fn of Array.isArray(clearMemoryCaches) ? clearMemoryCaches : []) {
    try { fn?.(); } catch {}
  }
  // Rodada 19: o ponto do Mais começa do último status publicado — o da conta
  // que saiu não vale para a próxima.
  try { clearStatusFinanceiro?.(); } catch {}
  try { clearQueryCache?.(); } catch {}
  try { clearFeaturesCache?.(); } catch {}
  if (!storage) return;
  const keys = [...LOCAL_KEYS_CLEARED_ON_SIGNOUT];
  try {
    if (typeof storage.getAllKeys === 'function') {
      const todas = await storage.getAllKeys();
      for (const k of Array.isArray(todas) ? todas : []) {
        if (LOCAL_KEY_PREFIXES_CLEARED_ON_SIGNOUT.some((p) => String(k).startsWith(p))) keys.push(k);
      }
    }
  } catch {}
  try {
    if (typeof storage.multiRemove === 'function') {
      await storage.multiRemove(keys);
      return;
    }
  } catch {}
  for (const k of keys) {
    try { await storage.removeItem?.(k); } catch {}
  }
}

/**
 * Tour 19 (rodada 20): a conta deste aparelho mudou sem passar pelo "Sair"
 * (link mágico abrindo o app a frio com a conta anterior ainda guardada)?
 * `dono` = conta gravada em `flags_conta`. Sem dono (1ª vez / versão antiga):
 * false — as flags ficam com a conta atual.
 */
export function contaMudou(dono, userId) {
  return !!dono && !!userId && String(dono) !== String(userId);
}
