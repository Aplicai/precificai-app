/**
 * Cartão de escolha grande, de um toque (onboarding v2). Alvo de toque ≥ 56,
 * marcado com borda verde e ✓. `destaque` = etiqueta pequena ("Mais comum").
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Icon from '../Icon';
import { colors, fontFamily } from '../../utils/theme';

export const VERDE = '#004d47';
export const VERDE_ESC = '#003833';
export const MENTA = '#00c9a7';
export const MENTA_CL = '#e3f8f4';
export const AMARELO = '#e3b842';
export const AMARELO_CL = '#fbf4df';

export default function CartaoEscolha({ titulo, subtitulo, selecionado, onPress, icone, destaque, metade, accessibilityLabel, disabled }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selecionado, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel || [titulo, subtitulo].filter(Boolean).join('. ')}
      style={({ pressed }) => [
        styles.cartao,
        metade && styles.metade,
        selecionado && styles.selecionado,
        pressed && styles.pressionado,
        disabled && { opacity: 0.5 },
      ]}
    >
      {icone ? (
        <View style={[styles.icone, selecionado && { backgroundColor: '#fff' }]}>
          <Icon name={icone} size={18} color={VERDE} duotone />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.titulo, selecionado && { color: VERDE_ESC }]}>{titulo}</Text>
        {subtitulo ? <Text style={styles.sub}>{subtitulo}</Text> : null}
        {destaque ? <Text style={styles.destaque}>{destaque}</Text> : null}
      </View>
      {selecionado ? (
        <View style={styles.check}>
          <Icon name="check" size={13} color="#fff" weight="bold" />
        </View>
      ) : null}
    </Pressable>
  );
}

/** Chip de exemplo (pílula), para textos tocáveis como "Brigadeiro de 25 g". */
export function ChipToque({ texto, onPress, ativo }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={texto}
      style={({ pressed }) => [styles.chip, ativo && styles.chipAtivo, pressed && styles.pressionado]}
    >
      <Text style={[styles.chipTexto, ativo && { color: VERDE_ESC }]}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cartao: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    minHeight: 48, paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: 12, borderWidth: 1.5, borderColor: '#e2e8e6', backgroundColor: '#fff',
  },
  metade: { flexBasis: '47%', flexGrow: 1 },
  selecionado: { borderColor: VERDE, backgroundColor: '#e8f1f0' },
  pressionado: { transform: [{ scale: 0.98 }] },
  icone: { width: 32, height: 32, borderRadius: 10, backgroundColor: MENTA_CL, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontSize: 15, lineHeight: 21, fontFamily: fontFamily.semiBold, color: colors.text },
  sub: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2, lineHeight: 19 },
  destaque: { fontSize: 11, fontFamily: fontFamily.bold, color: '#0a8f78', marginTop: 4, letterSpacing: 0.4, textTransform: 'uppercase' },
  check: { width: 20, height: 20, borderRadius: 10, backgroundColor: VERDE, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 99, borderWidth: 1.5, borderColor: '#e2e8e6', backgroundColor: '#fff' },
  chipAtivo: { borderColor: VERDE, backgroundColor: '#e8f1f0' },
  chipTexto: { fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.text },
});
