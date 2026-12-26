import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Image, Platform, TouchableOpacity } from 'react-native';
import Icon from '../Icon';
import { useNavigationState, CommonActions, StackActions } from '@react-navigation/native';
import { colors, spacing, fontFamily, webLayout } from '../../utils/theme';
import useFeatureFlag from '../../hooks/useFeatureFlag';
// Feature beta — DRE/Fluxo de caixa gated por whitelist + toggle local
import useFeatureFlags from '../../hooks/useFeatureFlags';
import usePersistedState from '../../hooks/usePersistedState';
// Sessão 28.8 — alinha altura do logoArea com WebHeader.container (mesmo token)
import useListDensity from '../../hooks/useListDensity';
import usePlan from '../../hooks/usePlan';
import { mostrarSeloPro } from '../../utils/planoAssinatura';
import { FEATURE_MIN_PLAN, PLAN_LABELS } from '../../config/plans';
import { RAIZ_DAS_ABAS, abasComPilhaLimpa, telaAtualDaAba } from '../../utils/navegacaoPersistida';

// Ordem segue o fluxo de composição (audit P1-08):
// Insumos → Preparos (combina insumos) → Embalagens (wrapper) → Produtos (final).
// Refinamento visual 09/09 — grupos rotulados (CADASTRO / ANÁLISES / CONTA),
// 11/600 tracking 0.8 a 60% de branco sobre o verde-escuro da marca.
const NAV_SECTIONS = [
  {
    label: 'Cadastro',
    items: [
      // AUDITORIA QA: 'screen: HomeMain' faz o Painel usar o MESMO caminho de
      // navegação dos demais itens (navigate com _t) — confiável em 1 clique.
      // Antes (sem screen) caía no CommonActions.reset frágil → exigia 2 cliques
      // no web (1º só destacava, conteúdo não trocava).
      { key: 'home', label: 'Painel geral', icon: 'home', iconSet: 'feather', tab: 'Início', screen: 'HomeMain' },
      { key: 'insumos', label: 'Ingredientes', icon: 'shopping-bag', iconSet: 'feather', tab: 'Insumos', screen: 'MateriasPrimas' },
      { key: 'preparos', label: 'Receitas base', icon: 'pot', iconSet: 'feather', tab: 'Preparos', screen: 'Preparos' },
      { key: 'embalagens', label: 'Embalagens', icon: 'package', iconSet: 'feather', tab: 'Embalagens', screen: 'Embalagens' },
      { key: 'produtos', label: 'Produtos', icon: 'tag', iconSet: 'feather', tab: 'Produtos', screen: 'ProdutosList' },
      // D-05 — Combos depende APENAS da flag modo_avancado_combos (antes era OR com delivery,
      // o que causava: ativar/desativar combos não tinha efeito quando delivery estava ON).
      { key: 'combos', label: 'Combos / Kits', icon: 'layers', iconSet: 'feather', tab: 'Produtos', screen: 'CombosScreen' },
    ],
  },
  {
    label: 'Análises',
    items: [
      { key: 'financeiro', label: 'Financeiro', icon: 'dollar-sign', iconSet: 'feather', tab: 'Mais', screen: 'FinanceiroMain' },
      { key: 'delivery', label: 'Delivery', icon: 'truck', iconSet: 'feather', tab: 'Mais', screen: 'DeliveryHub', feature: 'delivery' },
      // Sprint 1 Q4 — "Eng. do Cardápio" → "Ranking de produtos" (linguagem clara para usuário leigo).
      { key: 'bcg', label: 'Ranking de produtos', icon: 'award', iconSet: 'feather', tab: 'Mais', screen: 'MatrizBCG', feature: 'ranking_bcg' },
      { key: 'precos', label: 'Atualizar preços', icon: 'refresh-cw', iconSet: 'feather', tab: 'Mais', screen: 'AtualizarPrecos' },
      // Sessão 26 — Simulador agora é CTA contextual dentro da Ficha técnica
      // Sessão 28.40: relatórios unificados em uma única página com tabs internas
      { key: 'relatorio', label: 'Relatórios', icon: 'bar-chart-2', iconSet: 'feather', tab: 'Mais', screen: 'Relatorios' },
      { key: 'listacompras', label: 'Lista de compras', icon: 'shopping-cart', iconSet: 'feather', tab: 'Mais', screen: 'ListaCompras', feature: 'lista_compras' },
      { key: 'exportpdf', label: 'Fichas técnicas', icon: 'file-text', iconSet: 'feather', tab: 'Mais', screen: 'ExportPDF' },
    ],
  },
  {
    label: 'Conta',
    items: [
      { key: 'config', label: 'Configurações', icon: 'settings', iconSet: 'feather', tab: 'Mais', screen: 'Configuracoes' },
      { key: 'suporte', label: 'Ajuda', icon: 'help-circle', iconSet: 'feather', tab: 'Mais', screen: 'Suporte' },
    ],
  },
];

// Tela focada → item da sidebar. Um único mapa reusado por TODAS as tabs:
// telas como Perfil/Configuracoes/Suporte/Relatorios podem ser empilhadas
// dentro do stack de Início (menu da conta, ações rápidas da Home) e antes
// o highlight ficava preso em "Painel geral" nesses casos.
const SCREEN_TO_KEY = {
  HomeMain: 'home',
  // Insumos (Entrada/Ajuste de estoque vivem no contexto de Insumos — modo avançado)
  MateriasPrimas: 'insumos',
  MateriasPrimasMain: 'insumos',
  EntradaEstoque: 'insumos',
  AjusteEstoque: 'insumos',
  Preparos: 'preparos',
  PreparosMain: 'preparos',
  Embalagens: 'embalagens',
  EmbalagensMain: 'embalagens',
  ProdutosList: 'produtos',
  ProdutosMain: 'produtos',
  ProdutoForm: 'produtos',
  // Tour v6: a ficha aberta pela Home/trilha também marca Produtos.
  ProdutoFormHome: 'produtos',
  CombosScreen: 'combos',
  DeliveryCombosScreen: 'combos',
  // Ferramentas
  FinanceiroMain: 'financeiro',
  DeliveryHub: 'delivery',
  DeliveryPlataformas: 'delivery',
  DeliveryPrecos: 'delivery',
  DeliveryProdutosScreen: 'delivery',
  SimuladorLote: 'delivery',
  PrecosPlataforma: 'delivery',
  SimulacaoProduto: 'delivery',
  ComparativoCanais: 'delivery',
  MatrizBCG: 'bcg',
  BCGProdutoForm: 'bcg',
  FluxoCaixaDRE: 'fluxocaixadre',
  AtualizarPrecos: 'precos',
  Simulador: 'simulador',
  Relatorios: 'relatorio',
  RelatorioSimples: 'relatorio',
  RelatorioInsumos: 'relatorio',
  Fornecedores: 'fornecedores',
  ListaCompras: 'listacompras',
  ExportPDF: 'exportpdf',
  Configuracoes: 'config',
  Perfil: 'config',
  ContaSeguranca: 'config',
  Sobre: 'config',
  Termos: 'config',
  Privacidade: 'config',
  Suporte: 'suporte',
};

// Item padrão da tab quando a tela focada não está em SCREEN_TO_KEY
// (ex.: MaisMain, MargemBaixa).
const TAB_DEFAULT_KEY = {
  'Início': 'home',
  Insumos: 'insumos',
  Preparos: 'preparos',
  Embalagens: 'embalagens',
  Produtos: 'produtos',
  Mais: 'home',
};

// Popups transparentModal (mesma lista do WebHeader) — não mudam o contexto
// da sidebar; ao encontrar um, recua no stack até a rota "de verdade".
const MODAL_FORM_ROUTES = new Set(['MateriaPrimaForm', 'EmbalagemForm', 'PreparoForm']);

// Caminha até a rota focada mais profunda (Tab → Stack → ...), pulando modais.
function getFocusedScreenName(tabRoute) {
  let route = tabRoute;
  let name = null;
  while (route?.state?.routes?.length) {
    const st = route.state;
    let idx = typeof st.index === 'number' ? st.index : st.routes.length - 1;
    let child = st.routes[idx];
    while (child?.name && MODAL_FORM_ROUTES.has(child.name) && idx > 0) {
      idx--;
      child = st.routes[idx];
    }
    if (!child) break;
    name = child.name;
    route = child;
  }
  // Estado aninhado ainda não materializado (1º frame após navigate com
  // { screen }) — usa o params.screen como WebHeader.getPageTitle faz.
  if (!name) name = tabRoute?.params?.screen || null;
  else if (route?.params?.screen && !route.state) name = route.params.screen;
  return name;
}

function getActiveKey(navState) {
  if (!navState) return 'home';
  const tabRoute = navState.routes?.[navState.index];
  if (!tabRoute) return 'home';

  const screenName = getFocusedScreenName(tabRoute);
  if (screenName) {
    if (SCREEN_TO_KEY[screenName]) return SCREEN_TO_KEY[screenName];
    // Telas novas de Delivery* sem entrada explícita continuam caindo em Delivery.
    if (screenName.startsWith('Delivery')) return 'delivery';
  }
  return TAB_DEFAULT_KEY[tabRoute.name] || 'home';
}

// Web-native clickable button that works reliably with mouse clicks.
// Audit a11y (WCAG 2.1.1): era um `<div onClick>` puro — invisível pro teclado
// e pro leitor de tela. Agora leva role/tabIndex/handler de Enter+Espaço e um
// anel de foco visível.
// Refinamento visual 09/09: hover = 6% de branco (só quando não está ativo);
// ativo = 10% de branco + barra de 3 px. Estado local porque o <div> cru não
// tem `hovered` do Pressable.
const HOVER_BG = 'rgba(255,255,255,0.06)';
// Ícones/cadeado dos itens inativos (sidebar clara): cinza secundário.
const NAV_ICON_INACTIVE = colors.textSecondary;
function SidebarButton({ onPress, style, children, tooltip, label, selected }) {
  const [hovered, setHovered] = useState(false);
  if (Platform.OS === 'web') {
    const flat = StyleSheet.flatten(style) || {};
    const bg = flat.backgroundColor && flat.backgroundColor !== 'transparent'
      ? flat.backgroundColor
      : (hovered && !selected ? HOVER_BG : 'transparent');
    // Convert React Native style to CSS-compatible style
    const cssStyle = {
      display: 'flex',
      flexDirection: flat.flexDirection || 'row',
      alignItems: flat.alignItems || 'center',
      justifyContent: flat.justifyContent || undefined,
      cursor: 'pointer',
      userSelect: 'none',
      paddingTop: flat.paddingVertical ?? flat.paddingTop ?? 0,
      paddingBottom: flat.paddingVertical ?? flat.paddingBottom ?? 0,
      paddingLeft: flat.paddingHorizontal ?? flat.paddingLeft ?? 0,
      paddingRight: flat.paddingHorizontal ?? flat.paddingRight ?? 0,
      marginTop: flat.marginVertical ?? flat.marginTop ?? 0,
      marginBottom: flat.marginVertical ?? flat.marginBottom ?? 0,
      marginLeft: flat.marginHorizontal ?? flat.marginLeft ?? 0,
      marginRight: flat.marginHorizontal ?? flat.marginRight ?? 0,
      borderRadius: flat.borderRadius ?? 0,
      backgroundColor: bg,
      borderWidth: flat.borderWidth ? `${flat.borderWidth}px` : undefined,
      borderStyle: flat.borderWidth ? 'solid' : undefined,
      borderColor: flat.borderColor || undefined,
      borderLeftWidth: flat.borderLeftWidth ? `${flat.borderLeftWidth}px` : undefined,
      borderLeftColor: flat.borderLeftColor || undefined,
      position: flat.position || 'relative',
      transition: 'background-color 0.15s, border-color 0.15s',
      boxSizing: 'border-box',
    };
    const activate = (e) => { e.stopPropagation(); onPress(); };
    return (
      <div
        onClick={activate}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
            e.preventDefault();
            activate(e);
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={label || tooltip || undefined}
        aria-current={selected ? 'page' : undefined}
        style={cssStyle}
        title={tooltip || undefined}
      >
        {children}
      </div>
    );
  }
  return <View style={style}>{children}</View>;
}

export default function Sidebar({ navigation, collapsed, onToggleCollapse, initialTab, tabStateExterno }) {
  const navState = useNavigationState(s => s);
  // Ver WebHeader: estado aninhado ausente no 1º frame → aba inicial como fallback.
  // `tabStateExterno`: tela da pilha raiz (CascaDesktopRaiz) marca o item da
  // aba de onde a pessoa veio.
  const rawTabState = tabStateExterno || navState?.routes?.[navState.index]?.state;
  const tabState = rawTabState || (initialTab ? { index: 0, routes: [{ name: initialTab }] } : undefined);
  const activeKey = getActiveKey(tabState);
  // Sessão 28.8 — Header da Sidebar deve ter MESMA altura do WebHeader.container
  // (que usa headerHeight do useListDensity: 52 compact / 64 comfortable).
  const { headerHeight } = useListDensity();
  // Planos (Fase 0) — itens pagos aparecem com cadeado 🔒 e abrem o popup ao tocar.
  // Planos: itens pagos levam a tag "PRO" mas abrem normalmente — a tela
  // mostra os dados da pessoa e só a ação final pede assinatura.
  const { hasFeature, planoConhecido } = usePlan();
  // Sessão 26 — feature flags filtram itens da sidebar para esconder Delivery/BCG/Fornecedores
  const [usaDelivery] = useFeatureFlag('usa_delivery');
  const [analiseAvancada] = useFeatureFlag('modo_avancado_analise');
  // Sessão 28.8 — Combos como recurso avançado opcional (independente de delivery)
  const [combosAvancado] = useFeatureFlag('modo_avancado_combos');
  // Feature beta — Fluxo de caixa + DRE (whitelist por email + toggle local).
  // Aparece SOMENTE quando email tem permissão E user ativou o toggle em Configurações.
  const featureFlags = useFeatureFlags();
  const [dreActive] = usePersistedState('feature_dre_fluxo_caixa_active', false);
  const showDre = !!featureFlags.dreFluxoCaixa && !!dreActive;
  const _isFlagOn = (name) => {
    if (!name) return true;
    if (name === 'usa_delivery') return !!usaDelivery;
    if (name === 'modo_avancado_analise') return !!analiseAvancada;
    if (name === 'modo_avancado_combos') return !!combosAvancado;
    return true;
  };
  // Aceita string OU array (OR — exibe se PELO MENOS UMA flag estiver on)
  const flagOn = (flag) => {
    if (!flag) return true;
    if (Array.isArray(flag)) return flag.some(_isFlagOn);
    return _isFlagOn(flag);
  };
  // Injeta item "Fluxo de caixa + DRE" logo após "Ranking de produtos" (bcg)
  // somente quando o user tem a feature liberada + toggle ativo.
  const fluxoDreItem = {
    key: 'fluxocaixadre',
    label: 'Fluxo de caixa',
    icon: 'trending-up',
    iconSet: 'feather',
    tab: 'Mais',
    screen: 'FluxoCaixaDRE',
  };
  const sectionsWithDre = NAV_SECTIONS.map((sec) => {
    const bcgIdx = sec.items.findIndex((it) => it.key === 'bcg');
    if (bcgIdx === -1 || !showDre) return sec;
    const items = [...sec.items];
    items.splice(bcgIdx + 1, 0, fluxoDreItem);
    return { ...sec, items };
  });
  const filteredSections = sectionsWithDre
    .map((sec) => ({ ...sec, items: sec.items.filter((it) => flagOn(it.flag)) }))
    .filter((sec) => sec.items.length > 0);

  const handlePress = (item) => {
    const params = { _t: Date.now() };
    // Passada final web 1.0.1 (prints 094/099): a pilha velha da aba
    // (ex.: Mais com Configurações → Privacidade) era reaproveitada e o 1º
    // clique abria a tela errada. Antes de navegar, o navegador das ABAS
    // (`rawTabState`, não a pilha raiz) recebe a aba já limpa até a tela.
    const abas = rawTabState;
    const limpo = abas?.key ? abasComPilhaLimpa(abas, item.tab, item.screen, params) : null;
    if (limpo) {
      try {
        navigation.dispatch({ ...CommonActions.reset(limpo), target: abas.key });
      } catch (e) { console.error('[Sidebar.navegacao]', e); }
    }
    // Tour v8 (m-light-77): `initial: false` — com a aba ainda não montada,
    // a pilha nasce com a raiz por baixo (ex.: ProdutosList → CombosScreen),
    // e não só com a tela pedida (sem voltar). Fora o Mais: no computador a
    // raiz dele (MaisMain) se troca pelo Financeiro ao ganhar foco.
    const irPara = () => navigation.navigate(item.tab, {
      screen: item.screen,
      params,
      ...(item.tab !== 'Mais' && item.screen !== RAIZ_DAS_ABAS[item.tab] ? { initial: false } : {}),
    });
    irPara();
    // Passada final 26/12: depois de recarregar a página, a aba de destino
    // ainda não está montada; ao montar, o Mais nascia com a raiz (MaisMain),
    // que no computador se troca pelo Financeiro — e o 1º clique em
    // Configurações caía no Financeiro. Confere logo depois e, se não chegou
    // na tela pedida, refaz (agora com a aba montada, o reset vale).
    setTimeout(() => {
      try {
        const raiz = navigation.getState?.();
        const abasAgora = raiz?.routes?.find?.((r) => r.name === 'MainTabs')?.state || raiz;
        if (telaAtualDaAba(abasAgora, item.tab) === item.screen) return;
        const limpo2 = abasAgora?.key ? abasComPilhaLimpa(abasAgora, item.tab, item.screen, params) : null;
        if (limpo2) navigation.dispatch({ ...CommonActions.reset(limpo2), target: abasAgora.key });
        irPara();
      } catch (e) { console.error('[Sidebar.navegacao2]', e); }
    }, 250);
  };

  const sidebarWidth = collapsed ? webLayout.sidebarCollapsed : webLayout.sidebarExpanded;

  return (
    <View style={[styles.container, { width: sidebarWidth }]}>
      {/* Logo — D-32 (sessão 28.12): clique vai pro Painel geral */}
      <TouchableOpacity
        onPress={() => {
          try { navigation.navigate('Início', { screen: 'HomeMain' }); }
          catch (e) { try { navigation.navigate('Início'); } catch {} }
        }}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Ir para o Painel geral"
        style={[styles.logoArea, { height: headerHeight }]}
      >
        {collapsed ? (
          <Image
            source={require('../../../assets/images/logo-icon-green.png')}
            style={{ width: 32, height: 32 }}
            resizeMode="contain"
          />
        ) : (
          <Image
            source={require('../../../assets/images/logo-header-white.png')}
            style={{ width: 140, height: 30 }}
            resizeMode="contain"
          />
        )}
      </TouchableOpacity>

      {/* Nav items - use div on web for visible scrollbar */}
      <ScrollView style={[styles.nav, Platform.OS === 'web' && { overflowY: 'auto' }]} showsVerticalScrollIndicator={true}>
        {filteredSections.map((section, sIdx) => (
          <View key={sIdx} style={sIdx > 0 && styles.sectionGap}>
            {section.label && !collapsed && (
              <Text style={styles.groupLabel} numberOfLines={1}>{section.label}</Text>
            )}
            {section.label && collapsed && sIdx > 0 && <View style={styles.divider} />}
            {section.items.map((item) => {
              const isActive = activeKey === item.key;
              const IconComp = Icon;
              // Planos: feature paga fora do plano → tag "PRO"; a navegação segue livre.
              // Tour desktop final (112): só com o plano conhecido (carregando/erro/sessão caindo: sem selo).
              const isPro = mostrarSeloPro({ temFeature: !!item.feature, temRecurso: !!item.feature && hasFeature(item.feature), planoConhecido });
              const proLabel = isPro ? PLAN_LABELS[FEATURE_MIN_PLAN[item.feature]] : null;

              return (
                <SidebarButton
                  key={item.key}
                  label={isPro ? `${item.label} (recurso ${proLabel})` : item.label}
                  selected={activeKey === item.key}
                  onPress={() => handlePress(item)}
                  tooltip={collapsed ? (isPro ? `${item.label} — ${proLabel}` : item.label) : undefined}
                  style={[
                    styles.navItem,
                    isActive && styles.navItemActive,
                    collapsed && styles.navItemCollapsed,
                  ]}
                >
                  {isActive && <View style={styles.activeBar} />}
                  <IconComp
                    name={item.icon}
                    size={20}
                    // Tour desktop v6 (002): branco no fundo claro sumia; o ativo
                    // usa a cor do texto ativo.
                    color={isActive ? colors.primary : NAV_ICON_INACTIVE}
                  />
                  {!collapsed && (
                    <Text
                      style={[
                        styles.navLabel,
                        isActive && styles.navLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                  )}
                  {!collapsed && isPro && (
                    <View style={styles.proTag}>
                      <Text style={styles.proTagText}>{proLabel.toUpperCase()}</Text>
                    </View>
                  )}
                </SidebarButton>
              );
            })}
          </View>
        ))}
      </ScrollView>

      {/* Bottom: collapse toggle */}
      <View style={styles.bottomArea}>
        <SidebarButton
          style={[styles.collapseBtn, collapsed && styles.navItemCollapsed]}
          onPress={onToggleCollapse}
          label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          tooltip={collapsed ? 'Expandir menu' : undefined}
        >
          <Icon
            name={collapsed ? 'chevrons-right' : 'chevrons-left'}
            size={18}
            color={NAV_ICON_INACTIVE}
          />
          {!collapsed && (
            <Text style={styles.collapseLabel}>Recolher</Text>
          )}
        </SidebarButton>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    borderRightWidth: 1,
    borderRightColor: colors.border,
    height: '100%',
  },
  logoArea: {
    height: 56,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.primary,
  },
  nav: {
    flex: 1,
    paddingTop: spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginHorizontal: 16,
    marginVertical: 8,
  },
  // UX audit 09/09: navegação PLANA — antes cada item era um cartão cinza com
  // borda (14 caixinhas empilhadas, item ativo quase invisível). Agora: texto +
  // ícone, e só o ativo ganha fundo suave + barra à esquerda.
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginHorizontal: 12,
    marginVertical: 1,
    borderRadius: 8,
    position: 'relative',
    backgroundColor: 'transparent',
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  navItemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
    marginHorizontal: 8,
  },
  navItemActive: {
    backgroundColor: colors.primary + '12',
    borderLeftColor: colors.primary,
  },
  activeBar: {
    display: 'none',
  },
  // Refinamento 09/09: rótulo de grupo ("Cadastro", "Análises", "Conta") —
  // 11/600 maiúsculo com tracking, alinhado ao texto dos itens.
  groupLabel: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.textSecondary,
    paddingHorizontal: 29,
    marginTop: 14,
    marginBottom: 4,
  },
  navLabel: {
    marginLeft: 12,
    fontSize: 14,
    color: colors.textSecondary,
    fontFamily: fontFamily.medium,
  },
  navLabelActive: {
    color: colors.primary,
    fontFamily: fontFamily.bold,
  },
  // Tag "PRO" nos itens pagos — a tela abre, só a ação final pede assinatura.
  proTag: {
    marginLeft: 'auto',
    backgroundColor: colors.primary + '14', borderWidth: 1, borderColor: colors.primary + '40',
    borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1,
  },
  proTagText: { fontSize: 9, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, letterSpacing: 0.5 },
  bottomArea: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: spacing.sm,
  },
  collapseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginHorizontal: 8,
    borderRadius: 8,
  },
  collapseLabel: {
    marginLeft: 12,
    fontSize: 13,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
  },
});
