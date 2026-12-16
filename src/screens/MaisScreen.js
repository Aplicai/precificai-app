import React from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import useFeatureFlag from '../hooks/useFeatureFlag';
import useFeatureFlags from '../hooks/useFeatureFlags';
import usePersistedState from '../hooks/usePersistedState';
import useListDensity from '../hooks/useListDensity';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import usePlan from '../hooks/usePlan';
import { FEATURE_MIN_PLAN, PLAN_LABELS } from '../config/plans';

/**
 * Hub "Ferramentas" reorganizado (audit S9 — Sprint 4).
 *
 * MUDANÇAS SPRINT 4 S9:
 *  - Grupo "Ferramentas" (1 item: Exportar PDF) removido → movido para Operação.
 *  - Grupo "Negócio" (1 item: Financeiro) removido → Financeiro movido para
 *    Operação (aumenta discoverability; resolve N2/N21 sem precisar adicionar
 *    tab nativa e ultrapassar o limite de 6 tabs no mobile).
 *  - 1 cor por grupo (não por item): cada grupo tem `groupColor` que sobrescreve
 *    a cor individual do item — reduz ruído visual.
 *
 * Grupos finais (4):
 *  1. Operação — dia-a-dia: Financeiro, Atualizar Preços, Lista Compras,
 *     Fornecedores (flag), Exportar PDF
 *  2. Análise — visões estratégicas: Ranking de Produtos, Relatório
 *  3. Delivery — tudo de delivery (escondido até `usa_delivery` = true)
 *  4. Conta & Ajuda — Notificações, Configurações, Suporte
 */
const MENU_GROUPS = [
  {
    key: 'operacao',
    title: 'Operação',
    groupColor: colors.primary,
    items: [
      // 16/12/2026: Embalagens saiu da barra de abas no celular (5 abas, padrão
      // dos apps mais usados) e entrou aqui. A rota/tab continua existindo.
      {
        key: 'embalagens',
        title: 'Embalagens',
        desc: 'Caixas, potes, sacos e etiquetas',
        icon: 'package',
        set: 'feather',
        tab: 'Embalagens',
        screen: 'Embalagens',
      },
      {
        key: 'financeiro',
        title: 'Financeiro',
        desc: 'Lucro, custos do mês e faturamento',
        icon: 'dollar-sign',
        set: 'feather',
        screen: 'FinanceiroMain',
      },
      {
        key: 'atualizar_precos',
        title: 'Atualizar Preços',
        desc: 'Atualize preços de ingredientes e produtos rapidamente',
        icon: 'refresh-cw', // Sprint 4 S9 — alinhado com Sidebar (N22)
        set: 'feather',
        screen: 'AtualizarPrecos',
      },
      {
        key: 'tabela_precos',
        title: 'Tabela de preços',
        desc: 'Seus preços prontos para enviar no WhatsApp',
        icon: 'list',
        set: 'feather',
        screen: 'TabelaPrecos',
      },
      {
        key: 'listacompras',
        title: 'Lista de Compras',
        desc: 'Gere sua lista de compras automática',
        icon: 'shopping-cart',
        set: 'feather',
        screen: 'ListaCompras',
        feature: 'lista_compras', // Planos: Pro+
      },
      // Combos: livre em todos os planos (limite numérico tratado dentro da tela).
      // Planos Fase 0: visível por padrão (removida a flag opt-in modo_avancado_combos).
      {
        key: 'combos',
        title: 'Combos / Kits',
        desc: 'Pacotes de produtos vendidos juntos (combo executivo, kit lanche...)',
        icon: 'layers',
        set: 'feather',
        tab: 'Produtos',
        screen: 'CombosScreen',
      },
      // Sessão 28.40: "Relatório de Insumos" unificado com "Relatório" geral
      // num único item "Relatórios" no grupo Análise (mais abaixo).
      {
        key: 'exportpdf',
        title: 'Fichas Técnicas',
        desc: 'Gere fichas técnicas em PDF para impressão',
        icon: 'file-text',
        set: 'feather',
        screen: 'ExportPDF',
        // Planos: tela LIVRE (produzir/ver ficha). Só o botão "Exportar PDF"
        // dentro da tela é Pro (gate em ExportPDFScreen).
      },
    ],
  },
  {
    key: 'analise',
    title: 'Análise',
    groupColor: colors.accent,
    items: [
      {
        key: 'bcg',
        title: 'Ranking de Produtos',
        desc: 'Veja quais produtos vendem mais e dão mais lucro',
        icon: 'award',
        set: 'feather',
        screen: 'MatrizBCG',
        feature: 'ranking_bcg', // Planos: exclusivo Ilimitado
      },
      // Sessão 28.40: Relatório geral + Relatório de Insumos unificados em
      // uma única página "Relatórios" com tabs internas (Geral / Insumos),
      // estilo do DeliveryHub.
      {
        key: 'relatorio',
        title: 'Relatórios',
        desc: 'Visão geral do negócio e saúde do cadastro de ingredientes',
        icon: 'bar-chart-2',
        set: 'feather',
        screen: 'Relatorios',
      },
    ],
  },
  {
    key: 'delivery_grp',
    title: 'Delivery',
    groupColor: colors.coral,
    items: [
      {
        key: 'delivery',
        title: 'Delivery',
        desc: 'Plataformas, taxas e preço de cada produto no delivery',
        icon: 'moped-outline',
        set: 'material',
        screen: 'DeliveryHub',
        feature: 'delivery', // Planos: Pro+ (módulo inteiro)
      },
      // Item "Comparativo Canais" removido do menu (mobile e desktop). A rota
      // ComparativoCanais segue registrada no MaisStack para preservar deep-links
      // antigos, mas não há mais entrada de menu apontando para ela.
    ],
  },
  {
    key: 'conta',
    title: 'Conta & Ajuda',
    groupColor: colors.purple,
    items: [
      {
        key: 'notificacoes',
        title: 'Notificações',
        desc: 'Estoque baixo, margem crítica e resumo diário',
        icon: 'bell',
        set: 'feather',
        screen: 'Notificacoes',
      },
      {
        key: 'config',
        title: 'Configurações',
        desc: 'Ajustes e preferências do app',
        icon: 'settings',
        set: 'feather',
        screen: 'Configuracoes',
      },
      {
        key: 'suporte',
        title: 'Suporte',
        desc: 'Perguntas frequentes e contato',
        icon: 'help-circle',
        set: 'feather',
        screen: 'Suporte',
      },
    ],
  },
];

export default function MaisScreen({ navigation }) {
  // Sessão 26 — feature flags ocultam grupos/itens não-essenciais até user habilitar
  const [usaDelivery] = useFeatureFlag('usa_delivery');
  const [analiseAvancada] = useFeatureFlag('modo_avancado_analise');
  // Sessão 28.8 — Combos como recurso avançado opcional
  const [combosAvancado] = useFeatureFlag('modo_avancado_combos');
  // Feature flags SISTEMA (whitelist por email + toggle local de ativação).
  // Item de menu Fluxo de Caixa + DRE só aparece se: tem o flag E ativou o toggle.
  const featureFlags = useFeatureFlags();
  const [dreActive] = usePersistedState('feature_dre_fluxo_caixa_active', false);
  const showDre = !!featureFlags.dreFluxoCaixa && !!dreActive;
  // Sessão 28.6 — densidade aplicada em cards e títulos
  const { isCompact, cardPadding, sectionGap, titleFontSize, iconSize, listItemSubtitleFontSize, bodyLineHeight } = useListDensity();
  // Área 9 — esconder itens marcados como desktopOnly quando em mobile
  const { isDesktop } = useResponsiveLayout();
  // Planos: itens pagos levam a tag "PRO" mas ABREM normalmente — a tela mostra
  // os dados da pessoa e só a ação final pede assinatura (ver ProPreviewBanner).
  const { hasFeature } = usePlan();
  const _isFlagOn = (name) => {
    if (!name) return true;
    if (name === 'usa_delivery') return !!usaDelivery;
    if (name === 'modo_avancado_analise') return !!analiseAvancada;
    if (name === 'modo_avancado_combos') return !!combosAvancado;
    return true;
  };
  // Sessão 28.8 — flag pode ser string ou array (OR)
  const flagOn = (flag) => {
    if (!flag) return true;
    if (Array.isArray(flag)) return flag.some(_isFlagOn);
    return _isFlagOn(flag);
  };
  const visibleGroups = MENU_GROUPS
    .filter((g) => flagOn(g.flag))
    .map((g) => {
      let items = g.items.filter((it) => flagOn(it.flag) && (!it.desktopOnly || isDesktop));
      // Feature beta: injeta "Fluxo de Caixa + DRE" no grupo Análise quando o
      // usuário tem o flag (whitelist por email) E ativou o toggle no Config.
      if (g.key === 'analise' && showDre) {
        items = [
          ...items,
          {
            key: 'fluxo_dre',
            title: 'Fluxo de caixa e resultado do mês',
            desc: 'Entradas e saídas do mês e quanto sobrou',
            icon: 'trending-up',
            set: 'feather',
            screen: 'FluxoCaixaDRE',
          },
        ];
      }
      return { ...g, items };
    })
    .filter((g) => g.items.length > 0);
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {visibleGroups.map((group, gIdx) => {
        // Sprint 4 S9 — 1 cor por grupo. Item.color é fallback legacy.
        const c = group.groupColor || colors.primary;
        return (
          <View key={group.key} style={[styles.group, gIdx > 0 && { marginTop: sectionGap }]}>
            <Text style={[styles.sectionTitle, { fontSize: titleFontSize, marginBottom: isCompact ? 8 : 12 }]}>{group.title}</Text>
            {group.items.map((item) => {
              // Planos: feature paga fora do plano → tag "PRO" no item, mas a
              // navegação segue livre (a tela trava só a ação final).
              const isPro = !!item.feature && !hasFeature(item.feature);
              const proLabel = isPro ? PLAN_LABELS[FEATURE_MIN_PLAN[item.feature]] : null;
              return (
              <TouchableOpacity
                key={item.key}
                style={[styles.menuCard, { padding: cardPadding, marginBottom: isCompact ? 6 : 10 }]}
                activeOpacity={0.6}
                onPress={() => {
                  // Sessão 28.8 — item.tab opcional pra cross-stack navigation (ex: Combos vive em Produtos)
                  if (item.tab) {
                    navigation.navigate(item.tab, { screen: item.screen });
                  } else {
                    navigation.navigate(item.screen);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={isPro ? `${item.title}. ${item.desc}. Recurso ${proLabel}` : `${item.title}. ${item.desc}`}
              >
                <View style={[styles.iconCircle, { backgroundColor: c + '12', borderWidth: 1, borderColor: c + '30', width: isCompact ? 36 : 44, height: isCompact ? 36 : 44, borderRadius: isCompact ? 18 : 22, marginRight: isCompact ? 10 : spacing.md }]}>
                  {item.set === 'material' ? (
                    <MaterialCommunityIcons name={item.icon} size={isCompact ? 18 : 22} color={c} />
                  ) : (
                    <Feather name={item.icon} size={isCompact ? 18 : 22} color={c} />
                  )}
                </View>
                <View style={styles.menuBody}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.menuTitle, { flexShrink: 1 }]} numberOfLines={1}>{item.title}</Text>
                    {isPro && (
                      <View style={styles.proTag}>
                        <Text style={styles.proTagText}>{proLabel.toUpperCase()}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.menuDesc, { fontSize: listItemSubtitleFontSize, lineHeight: bodyLineHeight }]} numberOfLines={2}>
                    {item.desc}
                  </Text>
                </View>
                <Feather name="chevron-right" size={iconSize} color={colors.textSecondary} />
              </TouchableOpacity>
              );
            })}
          </View>
        );
      })}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: {
    // Sessão 28 — paddingBottom 40→100 (BottomTab clearance mobile)
    padding: spacing.md, paddingBottom: 100,
    maxWidth: 720, alignSelf: 'center', width: '100%',
  },
  group: {},
  // Restaurado para o tipo da marca Precificaí — mesma família/peso dos demais
  // títulos (fontFamily.bold, fontWeight 700, fonts.regular). Sem caixa-alta
  // tracked: a hierarquia entre grupos vem do espaçamento (marginTop: lg).
  sectionTitle: {
    fontSize: fonts.regular, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.md, marginLeft: spacing.xs,
  },
  menuCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    padding: spacing.md, marginBottom: spacing.sm,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 1,
  },
  iconCircle: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center', marginRight: spacing.md,
  },
  menuBody: { flex: 1 },
  menuTitle: {
    fontSize: fonts.regular, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.text, marginBottom: 2,
  },
  menuDesc: {
    fontSize: fonts.tiny, fontFamily: fontFamily.regular,
    color: colors.textSecondary, lineHeight: 16,
  },
  // Tag "PRO" nos itens pagos — a tela abre, só a ação final pede assinatura.
  proTag: {
    backgroundColor: colors.primary + '14', borderWidth: 1, borderColor: colors.primary + '40',
    borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, marginBottom: 2,
  },
  proTagText: { fontSize: 9, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, letterSpacing: 0.5 },
});
