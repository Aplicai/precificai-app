import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, spacing, fontFamily, compact } from '../utils/theme';

export default function Card({ title, children, onPress, style, headerRight }) {
  const Container = onPress ? TouchableOpacity : View;

  return (
    <Container
      style={[styles.card, style]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      {title && (
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={2}>{title}</Text>
          {headerRight}
        </View>
      )}
      {children}
    </Container>
  );
}

const styles = StyleSheet.create({
  card: {
    // Rodada 4 (regra 5): cartão branco delimitado por borda, raio 14,
    // padding 16. Sem sombra forte (antes elevation 3 deixava o cartão
    // "flutuando" e o conteúdo parecia solto na tela).
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: compact.cardPadding,
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm + 4,
  },
  title: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    fontFamily: fontFamily.semiBold,
    color: colors.text,
  },
});
