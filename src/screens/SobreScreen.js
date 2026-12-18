import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Linking, Image, Platform } from 'react-native';
import Icon from '../components/Icon';
import Constants from 'expo-constants';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { useNavigation } from '@react-navigation/native';
import BackToSettings from '../components/BackToSettings';
import appJson from '../../app.json';
import { podeVenderNoApp, vendePeloSite } from '../utils/vendaNoApp';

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

// Sessão 26 — features divididas em Essenciais (sempre visíveis) e
// Avançadas (escondidas por feature flag até o usuário ativar).
// Removidos: Simulador (virou CTA contextual na Ficha Técnica) e
// Meta de Faturamento (tela órfã removida na Fase A1).
const FEATURES_ESSENCIAIS = [
  { icon: 'file-text', label: 'Cadastro completo', desc: 'Ingredientes, receitas base, embalagens e produtos' },
  { icon: 'dollar-sign', label: 'Custo de cada receita, automático', desc: 'Quanto custa fazer cada produto e o preço sugerido para ter lucro' },
  { icon: 'sliders', label: 'Configuração financeira completa', desc: 'Margem, custos do mês e por venda, faturamento' },
  { icon: 'shopping-cart', label: 'Lista de Compras automática', desc: 'Consolidação de ingredientes por produção (plano Pro)' },
  { icon: 'printer', label: 'Exportar Fichas Técnicas em PDF', desc: 'Produtos e receitas base para impressão (plano Pro)' },
  { icon: 'book-open', label: 'Relatório', desc: 'Seus números em linguagem simples' },
  { icon: 'trending-up', label: 'Histórico de preços com gráfico', desc: 'Acompanhe a evolução dos custos' },
  { icon: 'alert-triangle', label: 'Aviso de lucro caindo', desc: 'Mostra quando um produto passa a dar menos lucro' },
  { icon: 'activity', label: 'Semáforo de saúde por produto', desc: 'Visual rápido da saúde financeira' },
  { icon: 'zap', label: 'Simulador de Impacto', desc: 'Disponível direto na Ficha Técnica do produto' },
  { icon: 'copy', label: 'Duplicar receitas e produtos', desc: 'Clone e adapte rapidamente' },
  { icon: 'download', label: 'Exportar listas em CSV', desc: 'Baixe seus cadastros em planilha' },
  { icon: 'cpu', label: 'Insights automáticos no Painel', desc: 'Dicas inteligentes baseadas nos seus dados' },
];

const FEATURES_AVANCADAS = [
  { icon: 'truck', label: 'Precificação para Delivery', desc: 'iFood, Rappi e outras plataformas (plano Pro)' },
  { icon: 'layers', label: 'Gestão de combos', desc: 'Monte e precifique combos para delivery (plano Pro)' },
  { icon: 'bar-chart-2', label: 'Ranking de Produtos', desc: 'Engenharia do Cardápio: margem × vendas (plano Pro)' },
  { icon: 'users', label: 'Comparador de Fornecedores', desc: 'Encontre economia nos ingredientes' },
  { icon: 'archive', label: 'Controle de Estoque', desc: 'Entradas, ajustes e saldo por ingrediente' },
];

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
      {/* Logo e nome */}
      <View style={styles.logoSection}>
        <Image
          source={require('../../assets/images/logo-header-white.png')}
          style={{ width: 180, height: 40 }}
          resizeMode="contain"
        />
        <Text style={styles.tagline}>Precificação inteligente para seu negócio</Text>
        <View style={styles.versionBadge}>
          <Text style={styles.versionText}>v{VERSION}</Text>
        </View>
      </View>

      {/* Sobre */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sobre o Precificaí</Text>
        <Text style={styles.cardText}>
          O Precificaí é a ferramenta mais completa e acessível para precificação de alimentos no Brasil.
          Desenvolvido para micro e pequenos empreendedores do food service, o app transforma a complexidade
          da gestão de custos em decisões simples e visuais.
        </Text>
        <Text style={styles.cardText}>
          Nosso objetivo é democratizar a precificação: qualquer pessoa, mesmo sem conhecimento contábil,
          consegue precificar seus produtos corretamente em minutos.
        </Text>
      </View>

      {/* Features essenciais */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Funcionalidades essenciais</Text>
        {FEATURES_ESSENCIAIS.map((f, i) => (
          <View key={`ess-${i}`} style={styles.featureRow}>
            <View style={styles.featureIcon}>
              <Icon name={f.icon} size={16} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.featureLabel}>{f.label}</Text>
              <Text style={styles.featureDesc}>{f.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Features avançadas / opcionais */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Funcionalidades avançadas</Text>
        <Text style={styles.cardText}>
          {podeVenderNoApp()
            ? 'Delivery, combos e Ranking de Produtos fazem parte do plano Pro. Você vê e assina os planos em Configurações, na opção Conta e Segurança.'
            : 'Delivery, combos e Ranking de Produtos fazem parte do plano Pro.'}
        </Text>
        {FEATURES_AVANCADAS.map((f, i) => (
          <View key={`adv-${i}`} style={styles.featureRow}>
            <View style={styles.featureIcon}>
              <Icon name={f.icon} size={16} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.featureLabel}>{f.label}</Text>
              <Text style={styles.featureDesc}>{f.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Contato */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Contato e Suporte</Text>
        {/* App instalado: sem link para o site (lá tem os planos; política das lojas). */}
        {vendePeloSite() && (
        <TouchableOpacity
          style={styles.linkRow}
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
        <TouchableOpacity
          style={styles.linkRow}
          onPress={() => handleLink('mailto:contato@precificaiapp.com')}
          activeOpacity={0.6}
          accessibilityRole="link"
          accessibilityLabel="Enviar e-mail para contato@precificaiapp.com"
        >
          <Icon name="mail" size={16} color={colors.primary} />
          <Text style={styles.linkText}>contato@precificaiapp.com</Text>
          <Icon name="external-link" size={14} color={colors.disabled} />
        </TouchableOpacity>
      </View>

      {/* Legal links */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Termos e privacidade</Text>
        <TouchableOpacity
          style={styles.linkRow}
          onPress={() => navigation.navigate('Termos')}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel="Abrir Termos de Uso"
        >
          <Icon name="file-text" size={16} color={colors.primary} />
          <Text style={styles.linkText}>Termos de Uso</Text>
          <Icon name="chevron-right" size={16} color={colors.disabled} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.linkRow}
          onPress={() => navigation.navigate('Privacidade')}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel="Abrir Política de Privacidade"
        >
          <Icon name="shield" size={16} color={colors.primary} />
          <Text style={styles.linkText}>Política de Privacidade</Text>
          <Icon name="chevron-right" size={16} color={colors.disabled} />
        </TouchableOpacity>
        <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginTop: 10 }}>
          Ícones: Streamline (streamlinehq.com), licença CC BY 4.0, e desenhos próprios do Precificaí.
        </Text>
      </View>

      {/* Legal */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Informações Legais</Text>
        <Text style={styles.legalText}>
          © {new Date().getFullYear()} Precificaí. Todos os direitos reservados.
        </Text>
        <Text style={styles.legalText}>
          Os cálculos e sugestões de preço são estimativas baseadas nos dados informados pelo usuário.
          Recomendamos consultar um contador para decisões financeiras importantes.
        </Text>
      </View>

      <Text style={styles.footer}>
        Feito com dedicação para o food service brasileiro
      </Text>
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

  logoSection: {
    alignItems: 'center', backgroundColor: colors.primary,
    borderRadius: borderRadius.lg, padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  tagline: {
    fontSize: fonts.small, color: 'rgba(255,255,255,0.8)',
    fontFamily: fontFamily.medium, marginTop: spacing.sm, textAlign: 'center',
  },
  versionBadge: {
    backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 4, marginTop: spacing.sm,
  },
  versionText: { fontSize: 12, color: '#fff', fontFamily: fontFamily.semiBold },

  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.md, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  cardTitle: {
    fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.text,
    marginBottom: spacing.sm,
  },
  cardText: {
    fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.textSecondary,
    lineHeight: 22, marginBottom: spacing.sm,
  },

  featureRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: colors.border + '40',
  },
  featureIcon: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.primary + '10', alignItems: 'center', justifyContent: 'center',
    marginRight: 12,
  },
  featureLabel: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text },
  featureDesc: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary },

  linkRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border + '40',
  },
  linkText: { flex: 1, fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.primary },

  legalText: {
    fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary,
    lineHeight: 18, marginBottom: spacing.xs,
  },

  footer: {
    textAlign: 'center', fontSize: 12, color: colors.disabled,
    fontFamily: fontFamily.regular, marginTop: spacing.md,
  },
});
