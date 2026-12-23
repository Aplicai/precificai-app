/**
 * Testes: src/utils/logoutCleanup.js — toda saída de conta (botão Sair,
 * inatividade, SIGNED_OUT do auth-js) limpa rascunhos e caches da conta.
 * Origem (dez/2026): só o botão limpava; num computador compartilhado o
 * rascunho da conta A era salvo na conta B.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { LOCAL_KEYS_CLEARED_ON_SIGNOUT, clearLocalAccountData } from '../src/utils/logoutCleanup.js';

test('lista de chaves cobre rascunhos, preferências da conta e onboarding', () => {
  for (const k of [
    'entityDraftToRestore', 'reopenEntityModalAfterEdit', 'reopenNestedPreparoOnMount',
    'deliveryComboDraft', 'reopenPreparoFormAfterEdit', 'segmento_negocio',
    'entrada_adiada', 'onboarding_done',
    // Tour 6 (C02): segmento da Entrada não passa para a próxima conta.
    'entrada_segmento', 'entrada_bases_anotadas',
  ]) {
    assert.ok(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes(k), k);
  }
  // Preferência do aparelho, não da conta: fica.
  assert.equal(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes('auth_remember_me'), false);
  assert.ok(Object.isFrozen(LOCAL_KEYS_CLEARED_ON_SIGNOUT));
});

test('clearLocalAccountData chama todas as limpezas', async () => {
  const feito = [];
  let removidas = null;
  await clearLocalAccountData({
    storage: { multiRemove: async (ks) => { removidas = ks; } },
    resetDatabase: () => feito.push('db'),
    clearQueryCache: () => feito.push('query'),
    clearFeaturesCache: () => feito.push('flags'),
  });
  assert.deepEqual(feito, ['db', 'query', 'flags']);
  assert.deepEqual(removidas, [...LOCAL_KEYS_CLEARED_ON_SIGNOUT]);
});

test('uma falha não impede as outras limpezas', async () => {
  const removidas = [];
  let flags = false;
  await clearLocalAccountData({
    storage: {
      multiRemove: async () => { throw new Error('quota'); },
      removeItem: async (k) => { removidas.push(k); },
    },
    resetDatabase: () => { throw new Error('db'); },
    clearFeaturesCache: () => { flags = true; },
  });
  assert.equal(flags, true);
  assert.deepEqual(removidas, [...LOCAL_KEYS_CLEARED_ON_SIGNOUT]);
});

test('sem dependências não quebra', async () => {
  await clearLocalAccountData();
  await clearLocalAccountData({});
});

// Tour v6 (337): busca "xyz" de Atualizar preços da conta A aparecia na conta B.
// Buscas e filtros do usePersistedState (@pref:) com valor da conta saem no logout;
// ordenação/modo de lista (preferência do aparelho) ficam.
test('buscas e filtros salvos das telas saem junto com a conta', async () => {
  const { PREFS_DA_CONTA } = await import('../src/utils/logoutCleanup.js');
  for (const k of [
    '@pref:atualizarPrecos.busca', '@pref:relatorioSimples.filtroCategoria',
    '@pref:deliveryPrecos.busca', '@pref:deliveryPrecos.customPrices',
    '@pref:produtos.filtroLucro', '@pref:simulador.insumo',
  ]) {
    assert.ok(PREFS_DA_CONTA.includes(k), k);
    assert.ok(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes(k), k);
  }
  assert.equal(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes('@pref:produtos.sortBy'), false);
  assert.equal(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes('@pref:insumos.viewMode'), false);
});

test('preferências da conta montadas na tela voltam ao padrão (clearPersistedAccountPrefs)', async () => {
  const feito = [];
  await clearLocalAccountData({ clearPersistedAccountPrefs: () => feito.push('prefs') });
  assert.deepEqual(feito, ['prefs']);
});

// Tour v6 (337): Precí minimizada pela conta A não começa minimizada na conta B.
test('Precí minimizada (por tela e companheira) sai com a conta', async () => {
  const removidas = [];
  await clearLocalAccountData({
    storage: {
      getAllKeys: async () => ['preci_faixa_minimizada_produtos', 'preci_faixa_minimizada_home', 'auth_remember_me', 'dica_contador_home'],
      multiRemove: async (ks) => { removidas.push(...ks); },
    },
  });
  assert.ok(removidas.includes('preci_faixa_minimizada_produtos'));
  assert.ok(removidas.includes('preci_faixa_minimizada_home'));
  assert.ok(removidas.includes('preci_companheira_minimizada'));
  assert.equal(removidas.includes('auth_remember_me'), false);
});
