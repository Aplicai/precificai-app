import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from './Icon';
import PreciSvg, { PreciSegura } from './preci/PreciSvg';
import PreciBalao from './preci/PreciBalao';
import { fala } from '../data/preciFalas';
import { colors, spacing, fonts, fontFamily, borderRadius, radius, layout, compact as ct } from '../utils/theme';

/**
 * EmptyState — placeholder amigável para listas vazias.
 *
 * Modos:
 *  - default (full): para telas inteiras vazias (icone grande + descrição + CTA opcional)
 *  - compact: para usar dentro de modais/cards onde o espaço é limitado
 *    (icone menor, padding reduzido, sem círculo gigante)
 *
 * `comPreci="<tela>"` (lista em TELAS_VAZIAS de src/data/preciFalas.js): a
 * Precí no lugar do ícone e a fala dela (`vazio.<tela>`) no lugar da
 * descrição. Sem fala para a tela: o estado vazio normal. Nunca em busca sem
 * resultado, filtro vazio, erro técnico ou pagamento (.specs/plans/preci-interacoes.md).
 */
// Uma variação por sessão do app (não troca a cada render da lista).
const SEMENTE_VAZIO = Math.floor(Math.random() * 1000);

export default function EmptyState({ icon = 'inbox', title, description, ctaLabel, ctaIcon = 'plus', onPress, compact = false, comPreci = null }) {
  const falaPreci = !compact && comPreci ? fala(`vazio.${comPreci}`, SEMENTE_VAZIO) : '';
  if (compact) {
    return (
      <View style={styles.compactContainer}>
        <Icon name={icon} size={22} color={colors.primaryLight} style={{ marginBottom: 6 }} />
        <Text style={styles.compactTitle}>{title || 'Nenhum item'}</Text>
        {description && <Text style={styles.compactDescription}>{description}</Text>}
      </View>
    );
  }
  return (
    <View style={styles.container}>
      {falaPreci ? (
        <PreciSegura reserva={<View style={styles.iconCircle}><Icon name={icon} size={ct.illustrationIcon - 6} color={colors.primary} /></View>}>
          <PreciSvg tamanho={92} pose="acenando" style={styles.preci} />
        </PreciSegura>
      ) : (
        <View style={styles.iconCircle}>
          <Icon name={icon} size={ct.illustrationIcon - 6} color={colors.primary} />
        </View>
      )}
      <Text style={styles.title}>{title || 'Nenhum item'}</Text>
      {falaPreci ? (
        <PreciBalao texto={falaPreci} rabo="nenhum" style={styles.balao} />
      ) : description ? <Text style={styles.description}>{description}</Text> : null}
      {ctaLabel && onPress && (
        <TouchableOpacity style={styles.cta} activeOpacity={0.7} onPress={onPress} accessibilityRole="button" accessibilityLabel={ctaLabel}>
          {ctaIcon ? <Icon name={ctaIcon} size={15} color="#fff" duotone={false} style={{ marginRight: 6 }} /> : null}
          <Text style={styles.ctaText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{ctaLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: spacing.lg,
  },
  // Rodada 5: ícone ilustrativo menor (círculo 56 → 44, ícone 28 → 22).
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  preci: { marginBottom: 4 },
  balao: { width: '100%', maxWidth: 320, marginBottom: 16 },
  // UX audit 09/09: escala tipográfica — título 16 semibold, descrição 14
  title: {
    fontSize: ct.sectionTitle,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginBottom: layout.titleGap,
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: ct.bodyLineHeight,
    maxWidth: 300,
    marginBottom: 16,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: ct.radius,
    minHeight: ct.buttonHeight,
    maxWidth: '100%',
    paddingVertical: 6,
    paddingHorizontal: spacing.lg,
  },
  ctaText: {
    flexShrink: 1,
    color: '#fff',
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: ct.buttonFont,
  },
  // Variante compacta (dentro de modais/cards)
  compactContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  compactTitle: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 2,
  },
  compactDescription: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
    maxWidth: 240,
  },
});
