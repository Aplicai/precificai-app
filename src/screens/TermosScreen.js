/**
 * Termos de uso dentro do app.
 *
 * Havia aqui uma cópia própria dos Termos (maio/2026), com outro nome de empresa
 * ("Aplicais"), razão social e CNPJ por preencher e planos pagos "futuros". A
 * versão publicada é a de app.precificaiapp.com/terms; esta tela resume e abre
 * aquela — uma fonte só (src/config/textosLegais.js), como a de Privacidade.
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
import { RESUMO_TERMOS, VERSAO_TERMOS, abrirTermosCompletos } from '../config/textosLegais';

export default function TermosScreen() {
  const navigation = useNavigation();
  // Tour desktop v6 (#099/#100): no computador a barra verde já mostra o título.
  const { isDesktop } = useResponsiveLayout();
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <BackToSettings navigation={navigation} />
      <View style={styles.header}>
        <View style={styles.iconCircle}>
          <Icon name="file-text" size={16} color={colors.primary} duotone={false} />
        </View>
        <View style={{ flex: 1 }}>
          {!isDesktop && <Text style={styles.title} accessibilityRole="header">Termos de uso</Text>}
          <Text style={styles.subtitle}>{VERSAO_TERMOS}</Text>
        </View>
      </View>
      {/* Tour v6 (307): a Precí resume antes da lista. */}
      <PreciDica reacao="estudiosa" texto="Separei aqui o principal dos termos em poucas linhas, e a versão completa fica no botão." style={{ marginBottom: spacing.sm }} />

      <ResumoLegal
        itens={RESUMO_TERMOS}
        rotuloBotao="Ler os termos completos"
        a11yBotao="Ler os termos de uso completos"
        onAbrirCompleto={abrirTermosCompletos}
        rodape="A versão completa é a que vale."
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenX, paddingTop: spacing.md, paddingBottom: 100, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: spacing.sm, marginBottom: spacing.xs },
  iconCircle: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.primary + '12',
    alignItems: 'center', justifyContent: 'center',
  },
  title: { flexShrink: 1, fontSize: 20, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 12, color: colors.textSecondary },
});
