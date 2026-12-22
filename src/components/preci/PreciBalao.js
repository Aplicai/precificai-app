/**
 * Balão de fala da Precí: fundo creme, rabinho apontando para ela, DM Sans,
 * botão opcional. É a única parte que o leitor de tela lê.
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Icon from '../Icon';
import { colors, fontFamily } from '../../utils/theme';

export const BALAO = { fundo: '#FBF3DE', borda: '#EBDDB4' };

/**
 * @param {object} props
 * @param {string} props.texto
 * @param {'esquerda'|'baixo'|'nenhum'} [props.rabo='esquerda'] de que lado está a Precí
 * @param {{ texto: string, onPress: () => void }} [props.botao]
 * @param {() => void} [props.onMinimizar] mostra o botão de minimizar (seta para baixo)
 * @param {boolean} [props.anunciar] lê de novo quando o texto muda (companheira)
 */
export default function PreciBalao({ texto, rabo = 'esquerda', botao, onMinimizar, anunciar = false, compacto = false, style }) {
  if (!texto) return null;
  return (
    <View style={[s.balao, compacto && s.compacto, style]}>
      {rabo === 'esquerda' ? <View style={[s.rabo, s.raboEsquerda]} /> : null}
      {rabo === 'baixo' ? <View style={[s.rabo, s.raboBaixo]} /> : null}
      <View style={s.linha}>
        <Text
          style={[s.texto, compacto && s.textoCompacto]}
          accessibilityLiveRegion={anunciar ? 'polite' : undefined}
          accessibilityLabel={`Precí: ${texto}`}
        >
          {texto}
        </Text>
        {onMinimizar ? (
          <Pressable
            onPress={onMinimizar}
            hitSlop={12}
            style={({ pressed }) => [s.minimizar, pressed && { opacity: 0.5 }]}
            accessibilityRole="button"
            accessibilityLabel="Minimizar a Precí"
          >
            <Icon name="chevron-down" size={14} color={colors.primary} duotone={false} />
          </Pressable>
        ) : null}
      </View>
      {botao ? (
        <Pressable onPress={botao.onPress} style={({ pressed }) => [s.botao, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={botao.texto}>
          <Text style={s.botaoTexto}>{botao.texto}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  balao: {
    backgroundColor: BALAO.fundo,
    borderColor: BALAO.borda,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 12,
    flexShrink: 1,
  },
  compacto: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 12 },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  // flexGrow/flexShrink com base automática (não `flex: 1`): no Android um balão
  // sem largura definida (estado vazio centralizado) ficava com o texto de largura 0.
  texto: { flexGrow: 1, flexShrink: 1, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.medium, color: colors.text },
  textoCompacto: { fontSize: 13, lineHeight: 18 },
  // Quadrado girado, com a borda só nos dois lados de fora.
  rabo: {
    position: 'absolute',
    width: 12,
    height: 12,
    backgroundColor: BALAO.fundo,
    borderColor: BALAO.borda,
    transform: [{ rotate: '45deg' }],
  },
  raboEsquerda: { left: -6.5, top: 16, borderLeftWidth: 1, borderBottomWidth: 1 },
  raboBaixo: { bottom: -6.5, right: 34, borderRightWidth: 1, borderBottomWidth: 1 },
  // Botão redondo separado do texto (o "–" solto parecia travessão na frase).
  minimizar: {
    width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#ffffff', borderWidth: 1, borderColor: BALAO.borda, marginLeft: 4, marginRight: -4, marginTop: -2,
  },
  botao: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 4 },
  botaoTexto: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.primary, textDecorationLine: 'underline' },
});
