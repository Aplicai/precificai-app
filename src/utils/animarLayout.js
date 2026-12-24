import { LayoutAnimation, Platform } from 'react-native';

/**
 * Anima a próxima mudança de layout (abrir/fechar no lugar, UX 1.0.1).
 * Com "reduzir movimento" ligado não anima: o estado final aparece direto.
 * No web o LayoutAnimation do react-native-web não faz nada — troca direta.
 */
export function animarProximoLayout(reduzir, duracao = 200) {
  if (reduzir || Platform.OS === 'web') return;
  try {
    LayoutAnimation.configureNext(LayoutAnimation.create(Math.min(duracao, 300), 'easeInEaseOut', 'opacity'));
  } catch (_) { /* sem animação, sem erro */ }
}

export default animarProximoLayout;
