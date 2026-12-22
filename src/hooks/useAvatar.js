import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { criarAvatarStore } from '../utils/avatarStore';

/**
 * useAvatar — foto de perfil da conta, igual em todas as telas montadas
 * (Perfil troca/remove, Home mostra no topo). Store de módulo + listeners,
 * ver src/utils/avatarStore.js.
 */

function depsArquivo() {
  if (Platform.OS === 'web') return {};
  try {
    const { File, Paths } = require('expo-file-system'); // eslint-disable-line global-require
    return { File, Paths };
  } catch (_) {
    return {};
  }
}

const store = criarAvatarStore({
  storage: AsyncStorage,
  platform: Platform.OS,
  ...depsArquivo(),
});

export function salvarAvatar(userId, uri) { return store.definir(userId, uri); }
export function removerAvatar(userId) { return store.remover(userId); }
/** Logout / troca de conta (AuthContext → clearMemoryCaches). */
export function limparAvatarSessao() { store.limpar(); }

export default function useAvatar(userId) {
  const [uri, setUri] = useState(() => store.get(userId));

  useEffect(() => {
    let ativo = true;
    setUri(store.get(userId));
    const sair = store.assinar(() => { if (ativo) setUri(store.get(userId)); });
    store.carregar(userId).then(() => { if (ativo) setUri(store.get(userId)); });
    return () => { ativo = false; sair(); };
  }, [userId]);

  return uri;
}
