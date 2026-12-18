/**
 * BackToSettings — APP-12
 *
 * Botão "Voltar para Configurações" sempre visível no topo das subseções
 * de Configurações (Perfil, Conta/Segurança, Suporte, Sobre, Termos,
 * Privacidade, Kit Início, Notificações).
 *
 * Motivo: testadora reportou que após entrar numa subseção precisava
 * clicar várias vezes em "Configurações" pra voltar. O header nativo do
 * stack mostra um chevron pequeno; este componente adiciona um link
 * textual claro no corpo da tela.
 *
 * Uso:
 *   import BackToSettings from '../components/BackToSettings';
 *   ...
 *   <ScrollView>
 *     <BackToSettings navigation={navigation} />
 *     {restante do conteúdo...}
 *   </ScrollView>
 */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily } from '../utils/theme';

export default function BackToSettings({ navigation, label = 'Voltar para Configurações' }) {
  if (!navigation) return null;
  // Rodada 5 (H37/H39): com a seta ‹ no cabeçalho (nativo ou WebHeader, que
  // aparece sempre que dá para voltar), o link repetia a mesma ação. Só
  // aparece quando a tela abriu sem ter para onde voltar (link direto/F5).
  let temVoltarNoCabecalho = false;
  try { temVoltarNoCabecalho = !!(navigation.canGoBack && navigation.canGoBack()); } catch (_) {}
  if (temVoltarNoCabecalho) return null;

  function onPress() {
    try {
      if (navigation.canGoBack && navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('Configuracoes');
      }
    } catch (_) {
      try { navigation.navigate('Configuracoes'); } catch (__) {}
    }
  }

  return (
    <TouchableOpacity
      style={styles.btn}
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon name="chevron-left" size={18} color={colors.primary} />
      <Text style={styles.text}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 8, paddingHorizontal: 4,
    marginBottom: spacing.sm,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: fonts.small,
    color: colors.primary,
    fontFamily: fontFamily.semiBold,
    marginLeft: 4,
  },
});
