import React, { useEffect, useRef } from 'react';
import { Animated, View, Text, TouchableOpacity, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useListDensity from '../hooks/useListDensity';
import { recuoFlutuante } from '../utils/recuoFlutuante';
import { dividirAcoesBulk } from '../utils/bulkBarLayout';
import { hitSlopPara } from '../utils/alvoToque';

/**
 * BulkActionBar — barra flutuante de ações em massa (audit P1-21).
 *
 * Aparece quando há itens selecionados em modo bulk.
 * Mostra contagem + botões de ação (Excluir, Selecionar tudo, Cancelar).
 *
 * Props:
 *  - visible: boolean
 *  - count: number — itens selecionados
 *  - totalVisible?: number — total visível na lista (para "Selecionar todos")
 *  - onSelectAll?: () => void — callback opcional de "Selecionar todos"
 *  - onDelete: () => void — callback do botão excluir
 *  - onCancel: () => void — callback do botão cancelar (sai do modo)
 *  - actions?: [{ icon, label, onPress, color? }] — ações extras (ex.: mover)
 */
export default function BulkActionBar({
  visible,
  count = 0,
  totalVisible,
  onSelectAll,
  onDelete,
  onCancel,
  actions = [],
}) {
  const { isMobile } = useResponsiveLayout();
  const { width: larguraTela } = useWindowDimensions();
  // Sessão 28.6 — densidade aplicada ao padding/altura visual da bar.
  const { isCompact, cardPadding } = useListDensity();
  const barPadV = isCompact ? 6 : 10;
  const barPadH = isCompact ? 8 : 12;
  const actionPadH = isCompact ? 8 : 12;
  const actionPadV = isCompact ? 5 : 8;
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 140, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 40, duration: 160, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, opacity, translateY]);

  if (!visible && opacity.__getValue?.() === 0) return null;

  const showSelectAll = onSelectAll && totalVisible && count < totalVisible;

  // Tour v5 (Android, 360 dp): numa linha só, "Duplicar" saía cortado e
  // "Favoritar", "Reajustar" e "Excluir" ficavam fora da tela. Em tela estreita
  // a 1ª linha tem fechar, contagem, "Todos" e "Excluir"; as outras ações vão
  // em linhas de botões iguais (ícone em cima, nome embaixo) que sempre cabem.
  const linhas = dividirAcoesBulk(actions.length, { largura: larguraTela });
  const empilhada = linhas.length > 1 || (linhas.length === 1 && larguraTela < 600);
  const iconSize = isCompact ? 13 : 15;
  const botaoExcluir = onDelete ? (
    <TouchableOpacity
      onPress={onDelete}
      style={[styles.actionBtn, styles.deleteBtn, { paddingHorizontal: actionPadH, paddingVertical: actionPadV }]}
      accessibilityRole="button"
      accessibilityLabel={`Excluir ${count} ${count === 1 ? 'selecionado' : 'selecionados'}`}
    >
      <Icon name="trash-2" size={iconSize} color="#fff" />
      <Text style={[styles.actionText, { color: '#fff' }]}>Excluir</Text>
    </TouchableOpacity>
  ) : null;
  const botaoTodos = showSelectAll ? (
    <TouchableOpacity onPress={onSelectAll} style={[styles.actionBtn, { paddingHorizontal: actionPadH, paddingVertical: actionPadV }]} accessibilityRole="button" accessibilityLabel="Selecionar todos">
      <Icon name="check-square" size={iconSize} color={colors.textPrimary} />
      <Text style={styles.actionText}>Todos</Text>
    </TouchableOpacity>
  ) : null;
  const topo = (
    <>
      <TouchableOpacity hitSlop={hitSlopPara(24)} onPress={onCancel} style={styles.cancelBtn} accessibilityRole="button" accessibilityLabel="Cancelar seleção">
        <Icon name="x" size={isCompact ? 16 : 18} color={colors.textPrimary} />
      </TouchableOpacity>
      <Text style={styles.countText} numberOfLines={1}>
        {count} {count === 1 ? 'selecionado' : 'selecionados'}
      </Text>
      <View style={{ flex: 1 }} />
      {botaoTodos}
    </>
  );

  let inicio = 0;
  const grade = empilhada ? linhas.map((n, li) => {
    const daLinha = actions.slice(inicio, inicio + n);
    inicio += n;
    return (
      <View key={li} style={styles.gradeLinha}>
        {daLinha.map((a, i) => (
          <TouchableOpacity
            key={i}
            onPress={a.onPress}
            style={[styles.gradeBtn, { paddingVertical: actionPadV }]}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <Icon name={a.icon} size={isCompact ? 15 : 17} color={a.color || colors.textPrimary} />
            <Text style={[styles.gradeText, a.color && { color: a.color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{a.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  }) : null;

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.wrap, { bottom: recuoFlutuante({ plataforma: Platform.OS, isMobile, folga: 16, folgaWebCelular: 84 }), opacity, transform: [{ translateY }] }]}
    >
      {empilhada ? (
        <View style={[styles.bar, styles.barEmpilhada, { paddingVertical: barPadV, paddingHorizontal: barPadH }]}>
          <View style={styles.topoLinha}>
            {topo}
            {botaoExcluir}
          </View>
          <View style={styles.divisor} />
          {grade}
        </View>
      ) : (
        <View style={[styles.bar, { paddingVertical: barPadV, paddingLeft: barPadH, paddingRight: barPadH * 0.5 }]}>
          {topo}
          {/* Ações extras */}
          {actions.map((a, i) => (
            <TouchableOpacity key={i} onPress={a.onPress} style={[styles.actionBtn, { paddingHorizontal: actionPadH, paddingVertical: actionPadV }]} accessibilityRole="button" accessibilityLabel={a.label}>
              <Icon name={a.icon} size={iconSize} color={a.color || colors.textPrimary} />
              <Text style={[styles.actionText, a.color && { color: a.color }]}>{a.label}</Text>
            </TouchableOpacity>
          ))}
          {botaoExcluir}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    // Sessão 28 — `bottom` agora calculado inline via useResponsiveLayout (web mobile também tem BottomTab).
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    zIndex: 950,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 6,
    minWidth: 280,
    maxWidth: 540,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cancelBtn: {
    padding: 4,
    marginRight: 4,
  },
  countText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: borderRadius.sm,
    marginLeft: 4,
  },
  actionText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  deleteBtn: {
    backgroundColor: colors.error,
  },
  barEmpilhada: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  topoLinha: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  divisor: {
    height: 1,
    backgroundColor: colors.border,
    marginTop: 6,
    marginBottom: 2,
  },
  gradeLinha: {
    flexDirection: 'row',
    gap: 4,
  },
  gradeBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 4,
    borderRadius: borderRadius.sm,
  },
  gradeText: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textPrimary,
  },
});
