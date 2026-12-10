/**
 * "Fase N de 5": 5 barrinhas (feitas em menta, a atual em verde) + texto.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, fontFamily } from '../../utils/theme';

export default function BarraFases({ atual = 1, total = 5, titulo }) {
  return (
    <View style={styles.caixa} accessibilityRole="progressbar" accessibilityLabel={`Fase ${atual} de ${total}${titulo ? `: ${titulo}` : ''}`}>
      <View style={styles.barras}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.barra, i + 1 < atual && styles.feita, i + 1 === atual && styles.atual]} />
        ))}
      </View>
      <Text style={styles.texto} numberOfLines={1}>Fase {atual} de {total}{titulo ? ` · ${titulo}` : ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caixa: { flex: 1, gap: 5 },
  barras: { flexDirection: 'row', gap: 5 },
  barra: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#dbe3e1' },
  feita: { backgroundColor: '#00c9a7' },
  atual: { backgroundColor: '#004d47' },
  texto: { fontSize: 12, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
});
