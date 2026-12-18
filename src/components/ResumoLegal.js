/**
 * Lista "os pontos principais" dos Termos ou da Política + botão para a versão
 * completa. Usado nas telas Termos/Privacidade e nas janelas do cadastro.
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';

export default function ResumoLegal({ itens, rotuloBotao, a11yBotao, onAbrirCompleto, rodape }) {
  return (
    <View>
      <Text style={styles.intro}>Os pontos principais, em poucas palavras:</Text>
      {itens.map((item) => (
        <View key={item.icon} style={styles.item}>
          <Icon name={item.icon} size={16} color={colors.primary} style={{ marginTop: 2 }} />
          <Text style={styles.itemText}>{item.texto}</Text>
        </View>
      ))}
      <TouchableOpacity
        style={styles.btn}
        onPress={onAbrirCompleto}
        activeOpacity={0.8}
        accessibilityRole="link"
        accessibilityLabel={a11yBotao || rotuloBotao}
      >
        <Icon name="external-link" size={16} color="#fff" />
        <Text style={styles.btnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{rotuloBotao}</Text>
      </TouchableOpacity>
      {!!rodape && <Text style={styles.footer}>{rodape}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: fonts.regular, color: colors.text, fontFamily: fontFamily.semiBold, marginBottom: spacing.sm },
  item: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  itemText: { flex: 1, fontSize: fonts.regular, color: colors.text, lineHeight: 21 },
  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: 11, minHeight: 44, justifyContent: 'center', marginTop: spacing.md,
  },
  btnText: { color: '#fff', fontSize: fonts.regular, fontFamily: fontFamily.bold, fontWeight: '700' },
  footer: { fontSize: fonts.small, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md },
});
