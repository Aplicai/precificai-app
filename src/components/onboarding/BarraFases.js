/**
 * "Parte N de 3 · Título": barrinhas (feitas em menta, a atual em verde) + texto.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, fontFamily } from '../../utils/theme';

export default function BarraFases({ atual = 1, total = 3, titulo }) {
  return (
    <View style={styles.caixa} accessibilityRole="progressbar" accessibilityLabel={`Parte ${atual} de ${total}${titulo ? `: ${titulo}` : ''}`}>
      <Text style={styles.texto} numberOfLines={1}>Parte {atual} de {total}{titulo ? ` · ${titulo}` : ''}</Text>
      <View style={styles.barras}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.barra, i + 1 < atual && styles.feita, i + 1 === atual && styles.atual]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  caixa: { flex: 1, gap: 8 },
  barras: { flexDirection: 'row', gap: 6 },
  barra: { flex: 1, height: 5, borderRadius: 3, backgroundColor: '#dbe3e1' },
  feita: { backgroundColor: '#00c9a7' },
  atual: { backgroundColor: '#004d47' },
  texto: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
});
