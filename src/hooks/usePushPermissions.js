/**
 * usePushPermissions (M1-33)
 *
 * Hook que dispara o pedido de permissão de push em "earned moments"
 * (ex.: após 1ª venda registrada). Marca em AsyncStorage para não pedir
 * múltiplas vezes.
 *
 * Chave de storage é user-scoped (`push_perm_asked_${userId}`) — em
 * dispositivos multi-conta, cada usuário recebe seu próprio earned moment
 * (fix F3-J3-01). A chave global antiga (`push_perm_asked`) NÃO é migrada;
 * fica órfã e vira no-op natural — sem risco de bloquear novos usuários.
 *
 * Uso típico após eventos de ativação (ex.: primeira venda registrada):
 *   const { askIfNotAsked } = usePushPermissions();
 *   await askIfNotAsked('first_sale');
 */
import { useCallback } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../contexts/AuthContext';
import { requestAndRegisterPush, isPushSupported, lerPermissaoPush } from '../services/push';
import { decidirConvitePush, CONVITE_NOTIFICACOES, ATRASO_CONVITE_PUSH_MS, NOTIFICACOES_PUSH_PRONTAS } from '../utils/pushConvite';
import { comemoracaoEmAndamento } from '../components/ComemoracaoProduto';

const STORAGE_KEY_PREFIX = 'push_perm_asked_';

/**
 * Constrói a chave AsyncStorage por usuário.
 * Mantida pura para facilitar testes futuros.
 */
function buildStorageKey(userId) {
  return `${STORAGE_KEY_PREFIX}${userId}`;
}

export default function usePushPermissions() {
  const { user } = useAuth();

  const askIfNotAsked = useCallback(async (reasonKey) => {
    if (!isPushSupported()) return { skipped: true, reason: 'unsupported' };
    // Sem userId não escrevemos no fallback global (era o bug F3-J3-01).
    // Aborta limpo; o caller pode tentar de novo após login.
    if (!user?.id) return { skipped: true, reason: 'no_user' };

    const storageKey = buildStorageKey(user.id);
    try {
      const raw = await AsyncStorage.getItem(storageKey);
      const map = raw ? JSON.parse(raw) : {};
      if (map[reasonKey]) return { skipped: true, reason: 'already_asked' };
      const res = await requestAndRegisterPush(user.id);
      map[reasonKey] = { askedAt: Date.now(), granted: res.granted };
      await AsyncStorage.setItem(storageKey, JSON.stringify(map));
      return res;
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[usePushPermissions.askIfNotAsked]', e);
      }
      return { skipped: true, reason: 'error' };
    }
  }, [user?.id]);

  /**
   * Tour v5 (184): convite com explicação ANTES do pedido do sistema, num
   * momento calmo (depois do salvar, com a tela já fechada). Fire-and-forget.
   * "Agora não" também conta como perguntado (não insiste).
   */
  const convidarDepois = useCallback((reasonKey) => {
    if (!NOTIFICACOES_PUSH_PRONTAS || !isPushSupported() || !user?.id) return;
    const userId = user.id;
    const storageKey = buildStorageKey(userId);
    setTimeout(async () => {
      try {
        const raw = await AsyncStorage.getItem(storageKey);
        const map = raw ? JSON.parse(raw) : {};
        const { status, canAskAgain } = await lerPermissaoPush();
        const decisao = decidirConvitePush({
          jaPerguntado: !!map[reasonKey], status, canAskAgain, ocupado: comemoracaoEmAndamento(),
        });
        const marcar = async (dados) => {
          map[reasonKey] = { askedAt: Date.now(), ...dados };
          try { await AsyncStorage.setItem(storageKey, JSON.stringify(map)); } catch (_) {}
        };
        if (decisao === 'registrar') {
          const res = await requestAndRegisterPush(userId);
          await marcar({ granted: !!res.granted });
          return;
        }
        if (decisao !== 'convidar') return;
        Alert.alert(CONVITE_NOTIFICACOES.titulo, CONVITE_NOTIFICACOES.mensagem, [
          { text: CONVITE_NOTIFICACOES.nao, style: 'cancel', onPress: () => { marcar({ granted: false, recusouConvite: true }); } },
          {
            text: CONVITE_NOTIFICACOES.sim,
            onPress: async () => {
              const res = await requestAndRegisterPush(userId);
              await marcar({ granted: !!res.granted });
            },
          },
        ], { cancelable: true, onDismiss: () => { marcar({ granted: false, recusouConvite: true }); } });
      } catch (e) {
        if (typeof console !== 'undefined' && console.error) console.error('[usePushPermissions.convidarDepois]', e);
      }
    }, ATRASO_CONVITE_PUSH_MS);
  }, [user?.id]);

  return { askIfNotAsked, convidarDepois };
}
