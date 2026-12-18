import React from 'react';
import { TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import Icon from './Icon';
import { colors, borderRadius, fonts, fontFamily } from '../utils/theme';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useListDensity from '../hooks/useListDensity';
import { recuoFlutuante } from '../utils/recuoFlutuante';

// Sessão 28 — Audit mobile-web: bottom: 20 ficava encoberto pelo BottomTab (66pt).
// Em mobile (sem sidebar), elevamos o FAB para acima da tab. Em desktop mantemos 20.
// Auditoria Play 12/2026: no app instalado a tela já termina acima da tab bar —
// o 86 deixava o FAB alto demais, cobrindo a última linha. Lá volta para 20.
// Sessão 28.6 — densidade: compact reduz FAB para 48px; comfortable mantém 56 (Material default).
export default function FAB({ onPress, iconName = 'plus', size, label, accessibilityLabel }) {
  const a11yLabel = accessibilityLabel || label || 'Adicionar';
  const { isMobile } = useResponsiveLayout();
  const { isCompact } = useListDensity();
  const bottomOffset = recuoFlutuante({ plataforma: Platform.OS, isMobile });
  const fabSize = size != null ? size : (isCompact ? 48 : 52);
  const iconSize = isCompact ? 20 : 22;
  const expandedPadH = isCompact ? 16 : 20;
  const expandedPadV = 9; // rodada 5: botão com rótulo fica com ~40 de altura
  if (label) {
    return (
      <TouchableOpacity
        style={[styles.fab, styles.fabExpanded, { bottom: bottomOffset, paddingHorizontal: expandedPadH, paddingVertical: expandedPadV }]}
        onPress={onPress}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
      >
        <Icon name={iconName} size={18} color={colors.textLight} duotone={false} />
        <Text style={styles.fabLabel} numberOfLines={1}>{label}</Text>
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity style={[styles.fab, { width: fabSize, height: fabSize, borderRadius: fabSize / 2, bottom: bottomOffset }]} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={a11yLabel}>
      <Icon name={iconName} size={iconSize} color={colors.textLight} duotone={false} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // Refinamento visual 09/09: sombra suave (opacity 0.18, raio 12, offset 0/4) —
  // único lugar do app (além de modal) onde sombra é permitida.
  fab: {
    position: 'absolute',
    right: 20,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  fabExpanded: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: borderRadius.md,
    gap: 8,
  },
  fabLabel: {
    color: colors.textLight,
    fontSize: 14,
    fontWeight: '600',
    fontFamily: fontFamily.semiBold,
  },
});
