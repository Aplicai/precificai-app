/**
 * Política de privacidade dentro do app.
 *
 * Havia aqui uma cópia própria da política (maio/2026), que ficou para trás da
 * versão publicada em /privacy e passou a contradizê-la (dizia "não usamos
 * pixels de redes sociais"). Agora a tela resume os pontos principais e abre a
 * política completa: uma fonte só (src/config/textosLegais.js), a de
 * app.precificaiapp.com/privacy.
 */
import React from 'react';
import { ScrollView, View, Text, StyleSheet } from 'react-native';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, layout } from '../utils/theme';
import { useNavigation } from '@react-navigation/native';
import BackToSettings from '../components/BackToSettings';
import ResumoLegal from '../components/ResumoLegal';
import PreciDica from '../components/preci/PreciDica';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { RESUMO_PRIVACIDADE, VERSAO_POLITICA, abrirPoliticaCompleta } from '../config/textosLegais';

export default function PrivacidadeScreen() {
  const navigation = useNavigation();
  // Tour desktop v6 (#099/#100): no computador a barra verde já mostra o título.
  const { isDesktop } = useResponsiveLayout();
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <BackToSettings navigation={navigation} />
      <View style={styles.header}>
        <View style={styles.iconCircle}>
          <Icon name="shield" size={16} color={colors.accent} duotone={false} />
        </View>
        <View style={{ flex: 1 }}>
          {!isDesktop && <Text style={styles.title} accessibilityRole="header">Política de privacidade</Text>}
          <Text style={styles.subtitle}>{VERSAO_POLITICA}</Text>
        </View>
      </View>
      {/* Tour v6 (307): mesma Precí dos Termos. */}
      <PreciDica reacao="seguro" texto="Seus dados são seus, e aqui está o resumo de como eu cuido deles com carinho." style={{ marginBottom: spacing.sm }} />

      <ResumoLegal
        itens={RESUMO_PRIVACIDADE}
        rotuloBotao="Ler a política completa"
        a11yBotao="Ler a política de privacidade completa"
        onAbrirCompleto={abrirPoliticaCompleta}
        rodape="A versão completa, com bases legais (LGPD), prazos e seus direitos, é a que vale."
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: {
    paddingHorizontal: layout.screenX,
    paddingTop: spacing.md,
    paddingBottom: 100,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: spacing.sm, marginBottom: spacing.xs },
  iconCircle: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.accent + '12',
    alignItems: 'center', justifyContent: 'center',
  },
  title: { flexShrink: 1, fontSize: 20, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 12, color: colors.textSecondary },
});
