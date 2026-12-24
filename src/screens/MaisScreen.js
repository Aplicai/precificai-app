import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import useFeatureFlag from '../hooks/useFeatureFlag';
import useFeatureFlags from '../hooks/useFeatureFlags';
import usePersistedState from '../hooks/usePersistedState';
import useListDensity from '../hooks/useListDensity';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import usePlan from '../hooks/usePlan';
import { FEATURE_MIN_PLAN, PLAN_LABELS } from '../config/plans';
import { assinarStatusFinanceiro, financeiroPendenteAgora } from '../utils/financeiroStatus';
import { NOTIFICACOES_PUSH_PRONTAS } from './NotificacoesScreen';
import PreciDica from '../components/preci/PreciDica';
import useDicaDaVez from '../hooks/useDicaDaVez';
import useReduzirMovimento from '../hooks/useReduzirMovimento';
import { separarMenuMais } from '../utils/menuMais';
import { animarProximoLayout } from '../utils/animarLayout';

/**
 * Menu "Mais" no padrão "Ajustes do iPhone" / "menu de ajustes" do Nubank
 * (UX 16/12/2026): ícone + título curto + seta, uma caixa por grupo, linhas
 * separadas por divisória fina. `hint` só quando o nome sozinho não explica,
 * em uma linha curta. Itens mais usados primeiro (Embalagens fica em 1º por
 * decisão do dono). Rotas/params (`tab`, `screen`) seguem os mesmos.
 *
 * UX 1.0.1 (Lei de Hick): só os 6 mais usados ficam à vista (ver
 * `src/utils/menuMais.js`); os demais seguem nos grupos abaixo, dentro de
 * "Mais opções" (recolhido; a escolha de abrir fica lembrada).
 *
 * Grupos (3):
 *  1. Dia a dia: Embalagens, Financeiro, Atualizar preços, Tabela de preços,
 *     Lista de compras, Combos e kits, Fichas técnicas, Delivery
 *  2. Ver resultados: Relatórios, Ranking de produtos (+ Fluxo de caixa beta)
 *  3. Sua conta: Configurações, Notificações, Ajuda
 */
const MENU_GROUPS = [
  {
    key: 'operacao',
    title: 'Dia a dia',
    groupColor: colors.primary,
    items: [
      // 16/12/2026: Embalagens saiu da barra de abas no celular (5 abas, padrão
      // dos apps mais usados) e entrou aqui. A rota/tab continua existindo.
      {
        key: 'embalagens',
        title: 'Embalagens',
        icon: 'package',
        set: 'feather',
        tab: 'Embalagens',
        screen: 'Embalagens',
        // H06: no celular abre na pilha do Mais (o voltar retorna a este menu).
        telaNoCelular: 'EmbalagensLista',
      },
      {
        key: 'financeiro',
        title: 'Financeiro',
        hint: 'Custos e vendas do mês',
        icon: 'dollar-sign',
        set: 'feather',
        screen: 'FinanceiroMain',
      },
      {
        key: 'atualizar_precos',
        title: 'Atualizar preços',
        icon: 'refresh-cw', // Sprint 4 S9 — alinhado com Sidebar (N22)
        set: 'feather',
        screen: 'AtualizarPrecos',
      },
      {
        key: 'tabela_precos',
        title: 'Tabela de preços',
        hint: 'Para mandar no WhatsApp',
        icon: 'list',
        set: 'feather',
        screen: 'TabelaPrecos',
      },
      {
        key: 'listacompras',
        title: 'Lista de compras',
        icon: 'shopping-cart',
        set: 'feather',
        screen: 'ListaCompras',
        feature: 'lista_compras', // Planos: Pro+
      },
      // Combos: livre em todos os planos (limite numérico tratado dentro da tela).
      {
        key: 'combos',
        title: 'Combos e kits',
        hint: 'Produtos vendidos juntos',
        icon: 'layers',
        set: 'feather',
        // 17/12/2026: abre dentro do Mais (a barra continua acendendo "Mais").
        screen: 'CombosScreen',
      },
      {
        key: 'exportpdf',
        title: 'Fichas técnicas',
        hint: 'Receita de cada produto em PDF',
        icon: 'file-text',
        set: 'feather',
        screen: 'ExportPDF',
        // Planos: tela LIVRE (produzir/ver ficha). Só o botão "Exportar PDF"
        // dentro da tela é Pro (gate em ExportPDFScreen).
      },
      // Item "Comparativo Canais" removido do menu. A rota ComparativoCanais
      // segue registrada no MaisStack para preservar deep-links antigos.
      {
        key: 'delivery',
        title: 'Delivery',
        hint: 'Preço com as taxas do iFood e outros',
        icon: 'moped',
        screen: 'DeliveryHub',
        feature: 'delivery', // Planos: Pro+ (módulo inteiro)
      },
    ],
  },
  {
    key: 'analise',
    title: 'Ver resultados',
    groupColor: colors.accent,
    items: [
      // Sessão 28.40: Relatório geral + Relatório de Insumos unificados em
      // "Relatórios" com abas internas (Geral / Ingredientes).
      {
        key: 'relatorio',
        title: 'Relatórios',
        icon: 'bar-chart-2',
        set: 'feather',
        screen: 'Relatorios',
      },
      {
        key: 'bcg',
        title: 'Ranking de produtos',
        hint: 'O que mais vende e dá lucro',
        icon: 'award',
        set: 'feather',
        screen: 'MatrizBCG',
        feature: 'ranking_bcg', // Planos: exclusivo Ilimitado
      },
    ],
  },
  {
    key: 'conta',
    title: 'Sua conta',
    groupColor: colors.purple,
    items: [
      {
        key: 'config',
        title: 'Configurações',
        icon: 'settings',
        set: 'feather',
        screen: 'Configuracoes',
      },
      {
        key: 'notificacoes',
        title: 'Notificações',
        icon: 'bell',
        set: 'feather',
        screen: 'Notificacoes',
        // Rodada 4: enquanto todos os avisos da tela estão "Em breve", o item some.
        oculto: !NOTIFICACOES_PUSH_PRONTAS,
      },
      {
        key: 'suporte',
        title: 'Ajuda',
        hint: 'Dúvidas e contato',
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
  // Item de menu Fluxo de caixa + DRE só aparece se: tem o flag E ativou o toggle.
  const featureFlags = useFeatureFlags();
  const [dreActive] = usePersistedState('feature_dre_fluxo_caixa_active', false);
  const showDre = !!featureFlags.dreFluxoCaixa && !!dreActive;
  // Sessão 28.6 — densidade aplicada em cards e títulos
  const { isCompact } = useListDensity();
  // Rodada 4 (C05): o ponto vermelho da aba Mais aponta para o Financeiro.
  // Rodada 19: começa do último status publicado (o mesmo do ponto da aba).
  const [finPendente, setFinPendente] = useState(financeiroPendenteAgora);
  useEffect(() => {
    const sair = assinarStatusFinanceiro((st) => setFinPendente(!st.completo));
    setFinPendente(financeiroPendenteAgora()); // publicado entre o render e a assinatura
    return sair;
  }, []);
  // Área 9 — esconder itens marcados como desktopOnly quando em mobile
  const { isDesktop } = useResponsiveLayout();
  // Planos: itens pagos levam a tag "PRO" mas ABREM normalmente — a tela mostra
  // os dados da pessoa e só a ação final pede assinatura (ver ProPreviewBanner).
  const { hasFeature } = usePlan();
  // Tour v5 (211): a Precí no Mais, com a dica da vez (src/data/dicas/conta.js), sem repetir.
  const dicaDaVez = useDicaDaVez('mais');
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
      let items = g.items.filter((it) => !it.oculto && flagOn(it.flag) && (!it.desktopOnly || isDesktop));
      // Feature beta: injeta "Fluxo de caixa + DRE" no grupo Análise quando o
      // usuário tem o flag (whitelist por email) E ativou o toggle no Config.
      if (g.key === 'analise' && showDre) {
        items = [
          ...items,
          {
            key: 'fluxo_dre',
            title: 'Entradas e saídas',
            hint: 'Quanto sobrou no mês',
            icon: 'trending-up',
            set: 'feather',
            screen: 'FluxoCaixaDRE',
          },
        ];
      }
      return { ...g, items };
    })
    .filter((g) => g.items.length > 0);
  const { principais, outros } = separarMenuMais(visibleGroups);
  const reduzirMovimento = useReduzirMovimento();
  const [maisOpcoesAbertas, setMaisOpcoesAbertas] = usePersistedState('mais_opcoes_abertas', false);
  // Tour v8 (Android 45): o que abre fica abaixo da dobra; ao abrir, rola até
  // "Mais opções" (o começo do bloco fica no topo da tela).
  const rolagemMaisRef = useRef(null);
  const yMaisOpcoesRef = useRef(0);
  const alternarMaisOpcoes = () => {
    animarProximoLayout(reduzirMovimento);
    const abrindo = !maisOpcoesAbertas;
    setMaisOpcoesAbertas(abrindo);
    if (abrindo) {
      setTimeout(() => {
        try { rolagemMaisRef.current?.scrollTo({ y: Math.max(0, yMaisOpcoesRef.current - 8), animated: !reduzirMovimento }); } catch (_) { /* desmontou */ }
      }, reduzirMovimento ? 50 : 300);
    }
  };

  const abrirItem = (item) => {
    // Sessão 28.8 — item.tab opcional pra cross-stack navigation (ex: Combos vive em Produtos)
    if (item.telaNoCelular && !isDesktop) {
      navigation.navigate(item.telaNoCelular);
    } else if (item.tab) {
      navigation.navigate(item.tab, { screen: item.screen });
    } else {
      navigation.navigate(item.screen);
    }
  };

  const renderItem = (item, idx, corDoGrupo) => {
    // Sprint 4 S9 — 1 cor por grupo (o item principal leva a do grupo de origem).
    const c = item.groupColor || corDoGrupo || colors.primary;
    // Planos: feature paga fora do plano → tag "PRO" no item, mas a
    // navegação segue livre (a tela trava só a ação final).
    const isPro = !!item.feature && !hasFeature(item.feature);
    const proLabel = isPro ? PLAN_LABELS[FEATURE_MIN_PLAN[item.feature]] : null;
    const a11y = [item.title, item.hint, isPro ? `Recurso ${proLabel}` : null].filter(Boolean).join('. ');
    return (
      <TouchableOpacity
        key={item.key}
        style={[styles.row, { paddingVertical: 8 }, idx > 0 && styles.rowDivider]}
        activeOpacity={0.6}
        onPress={() => abrirItem(item)}
        accessibilityRole="button"
        accessibilityLabel={a11y}
      >
        <Icon name={item.icon} size={20} color={c} style={styles.rowIcon} />
        <View style={styles.rowBody}>
          <View style={styles.rowTitleLine}>
            <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
            {item.key === 'financeiro' && finPendente ? (
              <View style={styles.pendenteTag} accessibilityLabel="Falta completar">
                <View style={styles.pendentePonto} />
                <Text style={styles.pendenteTexto}>Falta completar</Text>
              </View>
            ) : null}
            {isPro && (
              <View style={styles.proTag}>
                <Text style={styles.proTagText}>{proLabel.toUpperCase()}</Text>
              </View>
            )}
          </View>
          {item.hint ? (
            <Text style={styles.rowHint} numberOfLines={2}>{item.hint}</Text>
          ) : null}
        </View>
        <Icon name="chevron-right" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
    );
  };

  return (
    <ScrollView ref={rolagemMaisRef} style={styles.container} contentContainerStyle={styles.content}>
      {dicaDaVez ? (
        <PreciDica texto={dicaDaVez.texto} reacao={dicaDaVez.reacao || 'mais'} style={styles.preci} />
      ) : null}
      {principais.length > 0 ? (
        <View>
          <Text style={styles.sectionTitle} accessibilityRole="header">Mais usados</Text>
          <View style={styles.groupBox}>
            {principais.map((item, idx) => renderItem(item, idx))}
          </View>
        </View>
      ) : null}

      {outros.length > 0 ? (
        <View style={principais.length > 0 && { marginTop: 16 }} onLayout={(e) => { yMaisOpcoesRef.current = e?.nativeEvent?.layout?.y || 0; }}>
          <TouchableOpacity
            style={[styles.groupBox, styles.row, styles.maisOpcoesBtn]}
            activeOpacity={0.6}
            onPress={alternarMaisOpcoes}
            accessibilityRole="button"
            accessibilityState={{ expanded: !!maisOpcoesAbertas }}
            accessibilityLabel={maisOpcoesAbertas ? 'Mais opções, aberto. Toque para recolher' : 'Mais opções. Toque para ver todas'}
          >
            <Icon name="grid" size={20} color={colors.textSecondary} style={styles.rowIcon} />
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle} numberOfLines={1}>Mais opções</Text>
              {!maisOpcoesAbertas ? (
                <Text style={styles.rowHint} numberOfLines={1}>
                  {outros.flatMap((g) => g.items.map((it) => it.title)).slice(0, 3).join(', ')}…
                </Text>
              ) : null}
            </View>
            <Icon name={maisOpcoesAbertas ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
          </TouchableOpacity>

          {maisOpcoesAbertas ? outros.map((group) => (
            <View key={group.key} style={{ marginTop: 16 }}>
              <Text style={styles.sectionTitle} accessibilityRole="header">{group.title}</Text>
              <View style={styles.groupBox}>
                {group.items.map((item, idx) => renderItem(item, idx, group.groupColor))}
              </View>
            </View>
          )) : null}
        </View>
      ) : null}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  preci: { marginTop: 0, marginBottom: 12 },
  content: {
    // Sessão 28 — paddingBottom 40→100 (BottomTab clearance mobile)
    padding: spacing.md, paddingHorizontal: layout.screenX, paddingTop: 16, paddingBottom: 100,
    maxWidth: 720, alignSelf: 'center', width: '100%',
  },
  // Nome do grupo: legenda discreta acima da caixa (padrão Ajustes do iPhone).
  sectionTitle: {
    fontSize: 12, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 6, marginLeft: spacing.xs,
  },
  // Uma caixa por grupo; as linhas não têm caixa própria.
  groupBox: {
    backgroundColor: colors.surface, borderRadius: 12,
    borderWidth: 1, borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, minHeight: 48,
  },
  maisOpcoesBtn: { paddingVertical: 8 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowIcon: { width: 22, textAlign: 'center', marginRight: 12 },
  rowBody: { flex: 1, marginRight: spacing.sm },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowTitle: {
    flexShrink: 1,
    fontSize: 14, lineHeight: 19, fontFamily: fontFamily.regular,
    color: colors.text,
  },
  pendenteTag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.error + '12', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  pendentePonto: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.error },
  pendenteTexto: { fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.error },
  rowHint: {
    fontSize: 12, fontFamily: fontFamily.regular,
    color: colors.textSecondary, marginTop: 1,
  },
  // Tag "PRO" nos itens pagos — a tela abre, só a ação final pede assinatura.
  proTag: {
    backgroundColor: colors.primary + '14', borderWidth: 1, borderColor: colors.primary + '40',
    borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1,
  },
  proTagText: { fontSize: 10, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.primary, letterSpacing: 0.5 },
});
