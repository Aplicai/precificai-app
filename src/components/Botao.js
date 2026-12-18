/**
 * Botao: botão padrão do app (rodada 4, 18/12/2026).
 *
 * O Erick reclamou dezenas de vezes de "botões grandes ocupando muito espaço"
 * e de rótulos quebrando no meio da palavra ("Salvar alt/erações"). Este
 * componente concentra as regras para as telas não precisarem repetir:
 *  - primario: altura 44, fonte 15/600, raio 12, fundo verde da marca
 *  - secundario: altura 40, fonte 14, contorno verde
 *  - escolha: altura 38, fonte 14 (pares "Sim / Não", chips de valor);
 *    `selecionado` pinta o fundo
 *  - texto: link sem caixa (altura 40 para o toque)
 *  - perigo: igual ao primário, em vermelho
 * O rótulo fica sempre numa linha só e encolhe até 85% antes de cortar.
 *
 * Uso:
 *   <Botao texto="Salvar" onPress={salvar} />
 *   <Botao texto="Copiar link" tipo="secundario" icone="copy" />
 *   <View style={{ flexDirection: 'row', gap: 8 }}>
 *     <Botao texto="Sim" tipo="escolha" selecionado={x} style={{ flex: 1 }} />
 *     <Botao texto="Não" tipo="escolha" style={{ flex: 1 }} />
 *   </View>
 */
import React from 'react';
import { TouchableOpacity, Text, View, ActivityIndicator, StyleSheet } from 'react-native';
import Icon from './Icon';
import { colors, fontFamily, compact } from '../utils/theme';

const TIPOS = {
  primario: { h: compact.buttonHeight, font: compact.buttonFont, bg: colors.primary, fg: '#fff', borda: colors.primary },
  perigo: { h: compact.buttonHeight, font: compact.buttonFont, bg: colors.error, fg: '#fff', borda: colors.error },
  secundario: { h: compact.buttonSecondaryHeight, font: compact.buttonSecondaryFont, bg: 'transparent', fg: colors.primary, borda: colors.primary },
  escolha: { h: compact.choiceHeight, font: compact.choiceFont, bg: colors.surface, fg: colors.text, borda: colors.border },
  texto: { h: compact.buttonSecondaryHeight, font: compact.buttonSecondaryFont, bg: 'transparent', fg: colors.primary, borda: 'transparent' },
};

export default function Botao({
  texto,
  onPress,
  tipo = 'primario',
  icone,
  iconeDireita,
  selecionado = false,
  disabled = false,
  carregando = false,
  style,
  textStyle,
  accessibilityLabel,
  testID,
}) {
  const t = TIPOS[tipo] || TIPOS.primario;
  const escolhido = tipo === 'escolha' && selecionado;
  const fg = escolhido ? colors.primary : t.fg;
  const inativo = disabled || carregando;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={inativo}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || texto}
      accessibilityState={{ disabled: inativo, selected: tipo === 'escolha' ? !!selecionado : undefined }}
      testID={testID}
      style={[
        styles.base,
        {
          minHeight: t.h,
          backgroundColor: escolhido ? colors.primary + '14' : t.bg,
          borderColor: escolhido ? colors.primary : t.borda,
          borderWidth: tipo === 'texto' ? 0 : (escolhido ? 1.5 : 1),
          paddingHorizontal: tipo === 'escolha' ? 12 : 16,
        },
        inativo && styles.inativo,
        style,
      ]}
    >
      {carregando ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.linha}>
          {icone ? <Icon name={icone} size={t.font + 3} color={fg} /> : null}
          <Text
            style={[styles.texto, { fontSize: t.font, color: fg }, tipo === 'texto' && styles.sublinhado, textStyle]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            {texto}
          </Text>
          {iconeDireita ? <Icon name={iconeDireita} size={t.font + 3} color={fg} /> : null}
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: compact.radius,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%' },
  texto: { flexShrink: 1, fontFamily: fontFamily.semiBold, fontWeight: '600', textAlign: 'center' },
  sublinhado: { textDecorationLine: 'underline' },
  inativo: { opacity: 0.5 },
});
