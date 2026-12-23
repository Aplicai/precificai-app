/**
 * Lista "os pontos principais" dos Termos ou da Política + botão para a versão
 * completa. Usado nas telas Termos/Privacidade e nas janelas do cadastro.
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';

// Tour desktop v6 (#100): o navegador quebrava a linha no hífen ("0001-" / "63",
// "e-" / "mail"). Palavras com hífen (CNPJ, e-mail) ficam inteiras numa linha.
const COM_HIFEN = /(\S*[0-9A-Za-zÀ-ÿ]-[0-9A-Za-zÀ-ÿ]\S*)/g;
export function partesSemQuebrarHifen(texto) {
  return String(texto || '').split(COM_HIFEN).filter((p) => p !== '')
    .map((p) => ({ texto: p, inteiro: /[0-9A-Za-zÀ-ÿ]-[0-9A-Za-zÀ-ÿ]/.test(p) && !/\s/.test(p) }));
}

/**
 * Botão "Ler … completos" + rodapé. Exportado para as janelas do cadastro, que
 * o fixam fora da rolagem (Tour v6, conf-mobile 003: ficava abaixo da dobra).
 */
export function BotaoVersaoCompleta({ rotuloBotao, a11yBotao, onAbrirCompleto, rodape, style }) {
  return (
    <View style={style}>
      <TouchableOpacity
        style={[styles.btn, style && { marginTop: 0 }]}
        onPress={onAbrirCompleto}
        activeOpacity={0.8}
        accessibilityRole="link"
        accessibilityLabel={a11yBotao || rotuloBotao}
      >
        <Icon name="external-link" size={15} color="#fff" duotone={false} />
        <Text style={styles.btnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{rotuloBotao}</Text>
      </TouchableOpacity>
      {!!rodape && <Text style={[styles.footer, style && { marginTop: 6 }]}>{rodape}</Text>}
    </View>
  );
}

export default function ResumoLegal({ itens, rotuloBotao, a11yBotao, onAbrirCompleto, rodape, semBotao = false }) {
  return (
    <View>
      <Text style={styles.intro}>Os pontos principais, em poucas palavras:</Text>
      {/* Rodada 5 (H46): lista limpa, sem caixa por linha; divisor fino entre os itens. */}
      <View style={styles.lista}>
        {itens.map((item, i) => (
          <View key={item.icon} style={[styles.item, i > 0 && styles.itemDivisor]}>
            <Icon name={item.icon} size={14} color={colors.primary} duotone={false} style={{ marginTop: 3 }} />
            <Text style={styles.itemText}>
              {partesSemQuebrarHifen(item.texto).map((p, j) => (p.inteiro
                ? <Text key={j} style={styles.semQuebra}>{p.texto}</Text>
                : p.texto))}
            </Text>
          </View>
        ))}
      </View>
      {!semBotao && (
        <BotaoVersaoCompleta rotuloBotao={rotuloBotao} a11yBotao={a11yBotao} onAbrirCompleto={onAbrirCompleto} rodape={rodape} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 14, lineHeight: 20, color: colors.text, fontFamily: fontFamily.semiBold, fontWeight: '600', marginBottom: spacing.sm },
  lista: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
  },
  item: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 12,
  },
  itemDivisor: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  itemText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.text, fontFamily: fontFamily.regular },
  semQuebra: Platform.OS === 'web' ? { whiteSpace: 'nowrap' } : {},
  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: 9, minHeight: 40, justifyContent: 'center', marginTop: spacing.md,
  },
  btnText: { color: '#fff', fontSize: 14, fontFamily: fontFamily.bold, fontWeight: '700' },
  footer: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md },
});
