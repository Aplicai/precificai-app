import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Linking, Platform } from 'react-native';
import Icon from '../components/Icon';
import Constants from 'expo-constants';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { useNavigation } from '@react-navigation/native';
import BackToSettings from '../components/BackToSettings';
import appJson from '../../app.json';
import { vendePeloSite } from '../utils/vendaNoApp';
import PreciDica from '../components/preci/PreciDica';

// Mesma fonte do rodapé de Configurações (app.json). Antes o fallback era '2.0.0'.
const VERSION = Constants?.expoConfig?.version || Constants?.manifest?.version || appJson?.expo?.version || '';

async function openExternal(url, onError) {
  try {
    // No Android 11+ canOpenURL('mailto:') dá false sem <queries> no manifesto,
    // mesmo com app de e-mail instalado. No app: abre direto e trata o erro.
    if (Platform.OS === 'web') {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        onError?.('Não foi possível abrir este link no seu dispositivo.');
        return;
      }
    }
    await Linking.openURL(url);
  } catch (e) {
    console.error('[SobreScreen.openExternal]', url, e);
    onError?.('Não foi possível abrir o link. Tente novamente.');
  }
}

export default function SobreScreen() {
  const navigation = useNavigation();
  const [linkError, setLinkError] = useState(null);
  const handleLink = (url) => openExternal(url, (msg) => {
    setLinkError(msg);
    setTimeout(() => setLinkError(null), 4000);
  });
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* APP-12: voltar pra Configurações */}
      <BackToSettings navigation={navigation} />
      {linkError && (
        <View style={styles.errorBanner} accessibilityLiveRegion="polite">
          <Icon name="alert-circle" size={16} color="#dc2626" />
          <Text style={styles.errorBannerText}>{linkError}</Text>
        </View>
      )}
      {/* Tour v5 (300): a Precí emocionada abre o Sobre (uma só nesta tela). */}
      <PreciDica
        reacao="sobre"
        texto="Fico toda boba de ter você aqui, o Precificaí nasceu pra quem vende comida ganhar de verdade"
        style={{ marginBottom: spacing.sm }}
      />
      {/* Rodada 6 (H39/H40): duas caixinhas curtas. Sem caixa verde-escura,
          sem lista de funções e sem frase de marketing. */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sobre o Precificaí</Text>
        <Text style={styles.texto}>
          O Precificaí ajuda quem vende comida a saber quanto custa cada produto e quanto cobrar para ter lucro. Os preços são estimativas feitas com os dados que você coloca; para decisões grandes, vale conversar com um contador.
        </Text>
        <TouchableOpacity
          style={styles.linkRow}
          onPress={() => navigation.navigate('Termos')}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel="Abrir Termos de uso"
        >
          <Icon name="file-text" size={16} color={colors.primary} />
          <Text style={styles.linkText}>Termos de uso</Text>
          <Icon name="chevron-right" size={16} color={colors.disabled} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.linkRow, styles.linkRowUltima]}
          onPress={() => navigation.navigate('Privacidade')}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel="Abrir Política de privacidade"
        >
          <Icon name="shield" size={16} color={colors.primary} />
          <Text style={styles.linkText}>Política de privacidade</Text>
          <Icon name="chevron-right" size={16} color={colors.disabled} />
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.tituloLinha}>
          <Text style={[styles.cardTitle, { flex: 1, marginBottom: 0 }]}>Contato e versão</Text>
          <View style={styles.versionBadge}>
            <Text style={styles.versionText}>Versão {VERSION}</Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.linkRow, !vendePeloSite() && styles.linkRowUltima]}
          onPress={() => handleLink('mailto:contato@precificaiapp.com')}
          activeOpacity={0.6}
          accessibilityRole="link"
          accessibilityLabel="Enviar e-mail para contato@precificaiapp.com"
        >
          <Icon name="mail" size={16} color={colors.primary} />
          <Text style={styles.linkText}>contato@precificaiapp.com</Text>
          <Icon name="external-link" size={14} color={colors.disabled} />
        </TouchableOpacity>
        {/* App instalado: sem link para o site (lá tem os planos; política das lojas). */}
        {vendePeloSite() && (
          <TouchableOpacity
            style={[styles.linkRow, styles.linkRowUltima]}
            onPress={() => handleLink('https://www.precificaiapp.com')}
            activeOpacity={0.6}
            accessibilityRole="link"
            accessibilityLabel="Abrir site www.precificaiapp.com"
          >
            <Icon name="globe" size={16} color={colors.primary} />
            <Text style={styles.linkText}>www.precificaiapp.com</Text>
            <Icon name="external-link" size={14} color={colors.disabled} />
          </TouchableOpacity>
        )}
        <Text style={styles.creditos}>
          © {new Date().getFullYear()} Precificaí. Ícones: Streamline (streamlinehq.com), licença CC BY 4.0, e desenhos próprios do Precificaí.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, maxWidth: 720, alignSelf: 'center', width: '100%', paddingBottom: 100 },
  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#fef2f2', padding: spacing.md,
    borderRadius: borderRadius.md, marginBottom: spacing.md,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
  },
  errorBannerText: {
    flex: 1, fontSize: fonts.small, color: '#991b1b',
    fontFamily: fontFamily.regular, lineHeight: 18,
  },

  tituloLinha: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 2 },
  texto: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: colors.textSecondary, marginBottom: 4 },
  versionBadge: {
    backgroundColor: colors.primary + '0F', borderRadius: 12,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  versionText: { fontSize: 12, color: colors.primary, fontFamily: fontFamily.semiBold },

  card: {
    backgroundColor: colors.surface, borderRadius: 12,
    padding: 12, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  cardTitle: {
    fontSize: 15, fontFamily: fontFamily.bold, color: colors.text,
    marginBottom: 4,
  },
  linkRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    minHeight: 40, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border + '40',
  },
  linkRowUltima: { borderBottomWidth: 0 },
  linkText: { flex: 1, fontSize: 14, fontFamily: fontFamily.medium, color: colors.primary },
  creditos: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 8 },

});
