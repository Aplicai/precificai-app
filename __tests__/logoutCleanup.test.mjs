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
