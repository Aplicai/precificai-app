import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { ehToastDeErro } from '../utils/toastBus';
import { verboDoAparelho } from '../utils/verboToque';

/**
 * InfoToast — toast flutuante de feedback positivo (P2-F).
 *
 * Diferença vs UndoToast: sem botão de desfazer, sem barra de progresso,
 * auto-dismiss silencioso. Ideal para confirmar ações em massa
 * (mover, duplicar, etc.) onde não há "undo".
 *
 * Props:
 *  - visible: boolean
 *  - message: string
 *  - icon?: string (Feather name) — default 'check-circle'
 *  - onDismiss: () => void  — chamado ao final do tempo
 *  - durationMs?: number  (default: 2500)
 *  - baixo?: number  distância do rodapé (tela com botão fixo embaixo: o toast
 *    fica acima dele, tour desktop v6 089)
 *
 * Uso:
 *   const [toast, setToast] = useState(null);
 *   ...
 *   <InfoToast
 *     visible={!!toast}
 *     message={toast?.message}
 *     icon={toast?.icon}
 *     onDismiss={() => setToast(null)}
 *   />
 */
export default function InfoToast({
  visible,
  message = '',
  icon = 'check-circle',
  onDismiss,
  durationMs = 2500,
  topo = false,
  alto = false,
  baixo = null,
}) {
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    if (!visible) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 20, duration: 180, useNativeDriver: true }),
      ]).start();
      return undefined;
    }
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, friction: 8, tension: 80 }),
    ]).start();
    const t = setTimeout(() => { if (onDismiss) onDismiss(); }, durationMs);
    return () => clearTimeout(t);
  }, [visible, durationMs, onDismiss, opacity, translateY]);

  if (!visible) return null;

  // Tour v6 (104, 118): o toast de erro aparecia embaixo, em cima do botão
  // Salvar do rodapé (e atrás do teclado). No celular, erro vai para o alto.
  const erro = ehToastDeErro(icon);
  topo = topo || (erro && Platform.OS !== 'web');

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.wrap, topo && Platform.OS !== 'web' ? { bottom: undefined, top: (insets?.top || 0) + 64 } : null, alto && !topo && Platform.OS !== 'web' ? { bottom: (insets?.bottom || 0) + 200 } : null, !topo && Number(baixo) > 0 ? { bottom: Number(baixo) } : null, { opacity, transform: [{ translateY: topo ? Animated.multiply(translateY, -1) : translateY }] }]}
    >
      <View style={[styles.toast, ehToastDeErro(icon) && styles.toastErro]}>
        <Icon name={icon} size={16} color="#fff" style={{ marginRight: spacing.sm }} />
        <Text style={styles.message} numberOfLines={5}>{verboDoAparelho(message)}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: Platform.select({ web: 24, default: 96 }),
    alignItems: 'center',
    zIndex: 9998,
    paddingHorizontal: spacing.md,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.success || '#1F2A36',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    // Tour v6 (104, 269): a caixa encolhia pelo texto e cortava a frase.
    width: '100%',
    minWidth: 200,
    maxWidth: 480,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  // Tour v6 (021): erro não pode ter a cor do sucesso.
  toastErro: { backgroundColor: colors.error || '#B91C1C' },
  message: {
    flex: 1,
    color: '#fff',
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
});
