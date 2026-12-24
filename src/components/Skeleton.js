import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, Easing, Platform } from 'react-native';
import { colors, spacing, borderRadius } from '../utils/theme';
import { useReduzirMovimento } from '../hooks/useReduzirMovimento';

/**
 * Skeleton — placeholder animado para loading.
 *
 * Substitui o `<ActivityIndicator />` genérico em telas baseadas em listas
 * (audit P1-11). Em vez de spinner sem contexto, o usuário vê o
 * "esqueleto" do conteúdo que está vindo — reduz ansiedade e dá
 * sensação de que o conteúdo carrega mais rápido (perceived performance).
 *
 * Uso:
 *   <Skeleton width={120} height={16} />
 *   <Skeleton.Card />               // skeleton de um item de lista padrão
 *   <Skeleton.List count={6} />     // 6 cards skeleton enfileirados
 */
function Skeleton({ width = '100%', height = 16, radius = borderRadius.sm, style }) {
  const opacity = useRef(new Animated.Value(0.4)).current;
  // UX 1.0.1: "reduzir movimento" ligado → bloco parado (sem pulsar).
  const reduzir = useReduzirMovimento();

  useEffect(() => {
    if (reduzir) { opacity.setValue(0.6); return undefined; }
    // Pulse 0.4 → 0.85 → 0.4. Animated.loop com useNativeDriver: true.
    // Em web, useNativeDriver é ignorado mas Animated funciona via JS.
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.85,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduzir]);

  return (
    <Animated.View
      style={[
        styles.base,
        { width, height, borderRadius: radius, opacity },
        style,
      ]}
    />
  );
}

// Card padrão para listas (Insumos/Preparos/Embalagens/Produtos)
Skeleton.Card = function SkeletonCard() {
  return (
    <View style={styles.card}>
      <Skeleton width={40} height={40} radius={20} />
      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <Skeleton width="60%" height={14} style={{ marginBottom: 8 }} />
        <Skeleton width="40%" height={11} />
      </View>
      <Skeleton width={56} height={20} radius={10} />
    </View>
  );
};

// Lista de N skeletons (default: 5)
Skeleton.List = function SkeletonList({ count = 5 }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton.Card key={i} />
      ))}
    </View>
  );
};

// Formulário de edição carregando (ficha do produto, receita base): blocos no
// lugar dos campos. Tour 10 (L02/B04b): o formulário vazio com "preço 0,00",
// "rende 1" e "Sem ingredientes" aparecia por segundos e parecia dado perdido.
Skeleton.Form = function SkeletonForm({ blocos = 3 }) {
  return (
    <View style={styles.list} accessibilityLabel="Carregando" accessibilityRole="progressbar">
      {Array.from({ length: blocos }).map((_, i) => (
        <View key={i} style={styles.formCard}>
          <Skeleton width="35%" height={11} style={{ marginBottom: 8 }} />
          <Skeleton width="100%" height={40} radius={borderRadius.md} style={{ marginBottom: 14 }} />
          <Skeleton width="45%" height={11} style={{ marginBottom: 8 }} />
          <Skeleton width="60%" height={40} radius={borderRadius.md} />
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.border,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: borderRadius.md,
  },
  list: {
    padding: spacing.md,
  },
  formCard: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: borderRadius.md,
  },
});

export default Skeleton;
