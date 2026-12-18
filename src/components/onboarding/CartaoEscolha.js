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

// compacto (A46 r6): caixa mais baixa, fonte menor, título numa linha só (no máx. 2 linhas no total).
export default function CartaoEscolha({ titulo, subtitulo, selecionado, onPress, icone, destaque, metade, accessibilityLabel, disabled, compacto }) {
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
        compacto && styles.cartaoCompacto,
        selecionado && styles.selecionado,
        pressed && styles.pressionado,
        disabled && { opacity: 0.5 },
      ]}
    >
      {icone ? (
        <View style={styles.icone}>
          <Icon name={icone} size={18} color={VERDE} duotone={!selecionado} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[styles.titulo, compacto && styles.tituloCompacto, selecionado && { color: VERDE_ESC }]}
          numberOfLines={compacto ? 1 : undefined}
          adjustsFontSizeToFit={!!compacto}
          minimumFontScale={0.85}
        >
          {titulo}
        </Text>
        {subtitulo ? <Text style={[styles.sub, compacto && styles.subCompacto]} numberOfLines={compacto ? 1 : undefined}>{subtitulo}</Text> : null}
        {destaque ? <Text style={styles.destaque}>{destaque}</Text> : null}
      </View>
      {selecionado ? (
        <View style={[styles.check, compacto && styles.checkCompacto]}>
          <Icon name="check" size={compacto ? 11 : 13} color="#fff" weight="bold" duotone={false} />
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
    flexDirection: 'row', alignItems: 'center', gap: 10,
    minHeight: 44, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 10, borderWidth: 1.5, borderColor: '#e2e8e6', backgroundColor: '#fff',
  },
  metade: { flexBasis: '47%', flexGrow: 1 },
  cartaoCompacto: { minHeight: 40, paddingHorizontal: 10, paddingVertical: 6, gap: 6 },
  tituloCompacto: { fontSize: 13, lineHeight: 18 },
  subCompacto: { fontSize: 11, lineHeight: 15, marginTop: 0 },
  checkCompacto: { width: 16, height: 16, borderRadius: 8 },
  selecionado: { borderColor: VERDE, backgroundColor: '#e8f1f0' },
  pressionado: { transform: [{ scale: 0.98 }] },
  icone: { width: 24, height: 28, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.semiBold, color: colors.text },
  sub: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1, lineHeight: 17 },
  destaque: { fontSize: 11, fontFamily: fontFamily.bold, color: '#0a8f78', marginTop: 4, letterSpacing: 0.4, textTransform: 'uppercase' },
  check: { width: 20, height: 20, borderRadius: 10, backgroundColor: VERDE, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 99, borderWidth: 1.5, borderColor: '#e2e8e6', backgroundColor: '#fff' },
  chipAtivo: { borderColor: VERDE, backgroundColor: '#e8f1f0' },
  chipTexto: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text },
});
