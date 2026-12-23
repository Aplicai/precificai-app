/**
 * RelatoriosHubScreen — Sessão 28.40
 *
 * Combina o Relatório geral e o Relatório de Insumos em uma única página
 * com guias internas no estilo do DeliveryHub. Header da página fica fixo
 * ("Relatórios") e o user alterna entre "Geral" e "Insumos" via tabs.
 *
 * Cada filho é renderizado em modo `embedded` (sem header próprio, sem
 * pageShell duplicado) — apenas o conteúdo. O focus do React Navigation
 * permanece neste hub; useFocusEffect dos filhos dispara no mount, então
 * a primeira aba carrega ao abrir e a outra carrega ao trocar de tab
 * (mount/unmount via render condicional).
 *
 * Suporta param `aba` ('geral' | 'insumos') pra abrir em uma tab específica.
 */

import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, useWindowDimensions } from 'react-native';
import { useRoute } from '@react-navigation/native';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import usePlan from '../hooks/usePlan';
import { recuoDaCalha } from '../components/web/BotoesRolagem';

import RelatorioSimplesScreen from './RelatorioSimplesScreen';
import RelatorioInsumosScreen from './RelatorioInsumosScreen';

const TABS = [
  { key: 'geral',   label: 'Geral',   icon: 'book-open' },
  { key: 'insumos', label: 'Ingredientes', icon: 'bar-chart-2', feature: 'relatorio_insumos' }, // Planos: Pro+
];

export default function RelatoriosHubScreen({ navigation }) {
  const route = useRoute();
  // Planos: a aba "Ingredientes" é Pro, mas ABRE pra todo mundo — a pessoa vê o
  // relatório com os próprios dados e a tela trava só a ação (ProPreviewBanner
  // em RelatorioInsumosScreen). Aqui fica só a tag "PRO" na aba.
  const { hasFeature } = usePlan();
  const initialTab = route?.params?.aba === 'insumos' ? 'insumos' : 'geral';
  const [activeTab, setActiveTab] = useState(initialTab);
  // Tour desktop v6 (052): no computador a lista dos relatórios tem a calha das
  // setas + o sulco da barra à direita (sempre reservados, sem pulo). As abas,
  // fora da lista, ganham o mesmo recuo para ficarem alinhadas ao conteúdo.
  const { width } = useWindowDimensions();
  const recuo = recuoDaCalha(width);

  // Permite que outras telas naveguem pra cá com `aba: 'insumos'` e a tab certa abra.
  useEffect(() => {
    if (route?.params?.aba === 'insumos') {
      setActiveTab('insumos');
    } else if (route?.params?.aba === 'geral') {
      setActiveTab('geral');
    }
  }, [route?.params?.aba]);

  return (
    <View style={styles.container}>
      <View style={styles.pageShell}>
        {/* Sem cabeçalho próprio: no celular a navegação e no computador a barra
            verde já dizem "Relatórios" (auditoria Play 12/2026 e tour desktop
            v6 #012: título repetido ocupava espaço). */}

        {/* Tabs — tour desktop v6 (#012): mesma largura do conteúdo dos
            relatórios (960 com 24 de margem), antes eram mais largas. */}
        <View style={[styles.tabsFaixa, recuo > 0 && { paddingRight: layout.screenX + recuo }]}>
        <View style={styles.tabsRow}>
          {TABS.map(tab => {
            const isActive = activeTab === tab.key;
            const isPro = !!tab.feature && !hasFeature(tab.feature);
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tab, isActive && styles.tabActive]}
                onPress={() => setActiveTab(tab.key)}
                activeOpacity={0.7}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={isPro ? `${tab.label} (recurso Pro)` : tab.label}
              >
                <Icon name={tab.icon} size={14} color={isActive ? colors.primary : colors.textSecondary} />
                <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{tab.label}</Text>
                {isPro && (
                  <View style={styles.proTag}>
                    <Text style={styles.proTagText}>PRO</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
        </View>

        {/* Sessão 28.42: ambos os filhos ficam SEMPRE mounted; alternamos só
            visibilidade. Antes, render condicional fazia unmount/remount a cada
            troca de aba — re-disparava useFocusEffect e carregar() do filho
            inteiro, dando impressão de "demora". Agora cada filho carrega UMA
            vez ao abrir o hub. Estado interno (filtros, scroll) preserva entre
            trocas de aba. */}
        <View style={{ flex: 1 }}>
          <View
            style={{ flex: 1, display: activeTab === 'geral' ? 'flex' : 'none' }}
            // pointerEvents none na aba inativa garante que ela não capture toques
            pointerEvents={activeTab === 'geral' ? 'auto' : 'none'}
          >
            <RelatorioSimplesScreen embedded navigation={navigation} />
          </View>
          <View
            style={{ flex: 1, display: activeTab === 'insumos' ? 'flex' : 'none' }}
            pointerEvents={activeTab === 'insumos' ? 'auto' : 'none'}
          >
            <RelatorioInsumosScreen embedded navigation={navigation} />
          </View>
        </View>
      </View>

    </View>
  );
}

const styles = {
  container: { flex: 1, backgroundColor: colors.background },
  pageShell: {
    flex: 1, width: '100%', maxWidth: 1100, alignSelf: 'center',
  },
  pageHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: layout.screenX, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  pageHeaderIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.primary + '14',
    alignItems: 'center', justifyContent: 'center',
  },
  pageHeaderTitle: { fontSize: fonts.large, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  pageHeaderSubtitle: { fontSize: fonts.tiny, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 2 },
  tabsFaixa: { paddingHorizontal: layout.screenX },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1, borderBottomColor: colors.border,
    marginTop: spacing.xs, marginBottom: spacing.sm,
    width: '100%', maxWidth: 960 - 2 * layout.screenX, alignSelf: 'center',
  },
  tab: {
    flex: 1, paddingVertical: 10,
    alignItems: 'center', flexDirection: 'row', gap: 6,
    borderBottomWidth: 2, borderBottomColor: 'transparent',
    justifyContent: 'center',
  },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  tabTextActive: { color: colors.primary },
  // Tag "PRO" na aba paga — abre pra todo mundo, a tela trava só a ação.
  proTag: {
    backgroundColor: colors.primary + '14', borderWidth: 1, borderColor: colors.primary + '40',
    borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1,
  },
  proTagText: { fontSize: 9, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, letterSpacing: 0.5 },
};
