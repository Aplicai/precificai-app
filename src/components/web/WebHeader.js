import React, { useState, useEffect } from 'react';
import { pedirSaida } from '../../utils/guardaDeSaida';
import ConfirmDeleteModal from '../ConfirmDeleteModal';
import { inicialDaConta } from '../../utils/iniciaisConta';
import { getDatabase } from '../../database/database';
import { subscribeDataChanged } from '../../utils/dataSync';
import { nomeNegocioSessao } from '../../utils/nomeNegocioSessao';
import { View, Text, TouchableOpacity, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import Icon from '../Icon';
import { useNavigationState } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { colors, spacing, fontFamily, webLayout } from '../../utils/theme';
import useListDensity from '../../hooks/useListDensity';
import { mostrarVoltar } from '../../utils/layoutDesktop';
import { ALVO_MINIMO, hitSlopPara } from '../../utils/alvoToque';

// Exportado: AppNavigator usa o mesmo mapa no `documentTitle` do NavigationContainer
// (senão a aba do browser mostrava o nome cru da rota, ex.: "HomeMain").
export const ROUTE_TITLES = {
  'ComoFunciona': 'Como funciona',
  'PrecoRapido': 'Seu preço em 30 segundos',
  'TabelaPrecos': 'Tabela de preços',
  'PrimeiroPreco': 'Preço salvo',
  'MontarReceita': 'Montar a receita',
  'Entrada': 'Seu primeiro preço',
  'ImportarNota': 'Importar nota',
  'Início': 'Painel geral',
  'HomeMain': 'Painel geral',
  'Insumos': 'Ingredientes',
  'MateriasPrimasMain': 'Ingredientes',
  'MateriasPrimas': 'Ingredientes',
  'MateriasPrimasForm': 'Editar ingrediente',
  'MateriaPrimaForm': 'Editar ingrediente',
  'Preparos': 'Receitas base',
  'PreparosMain': 'Receitas base',
  'PreparoForm': 'Editar receita base',
  'Embalagens': 'Embalagens',
  'EmbalagensMain': 'Embalagens',
  'EmbalagensLista': 'Embalagens',
  'EmbalagemForm': 'Editar embalagem',
  'Produtos': 'Produtos',
  'ProdutosMain': 'Produtos',
  'ProdutosList': 'Produtos',
  'ProdutoForm': 'Editar produto',
  'ProdutoFormHome': 'Editar produto',
  'BCGProdutoForm': 'Editar produto',
  'CombosScreen': 'Combos',
  'DeliveryCombosScreen': 'Combos',
  'MargemBaixa': 'Produtos com margem baixa',
  // 2ª rodada web 26/12: a aba do navegador dizia "Ferramentas" na tela
  // Mais; agora o título é o mesmo da aba de baixo ("Mais").
  'Mais': 'Mais',
  'MaisMain': 'Mais',
  'FinanceiroMain': 'Financeiro',
  'DeliveryHub': 'Delivery',
  'DeliveryPlataformas': 'Plataformas',
  'DeliveryPrecos': 'Preços no delivery',
  'DeliveryProdutosScreen': 'Produtos no delivery',
  // APP-28: Simulador em lote
  'SimuladorLote': 'Simulador em lote',
  // Sprint 1 Q4 — "Engenharia do Cardápio" → "Ranking de produtos" (linguagem clara para o usuário leigo).
  'MatrizBCG': 'Ranking de produtos',
  'Configuracoes': 'Configurações',
  'ContaSeguranca': 'Conta e segurança',
  'Perfil': 'Perfil do negócio',
  'AtualizarPrecos': 'Atualizar preços',
  'Simulador': 'Simulador',
  // Sessão 28.40: relatórios unificados
  'Relatorios': 'Relatórios',
  'RelatorioSimples': 'Relatórios',
  'Fornecedores': 'Fornecedores',
  'RelatorioInsumos': 'Relatórios',
  'PrecosPlataforma': 'Preços por plataforma',
  'SimulacaoProduto': 'Simulação de preço',
  'ListaCompras': 'Lista de compras',
  'ExportPDF': 'Fichas técnicas',
  'Sobre': 'Sobre o app',
  'Suporte': 'Ajuda',
  'EntradaEstoque': 'Entrada de estoque',
  'AjusteEstoque': 'Ajuste de estoque',
  'Notificacoes': 'Notificações',
  'ComparativoCanais': 'Comparativo de canais',
  'Termos': 'Termos de uso',
  'Privacidade': 'Política de privacidade',
  // Feature beta — gated por email whitelist + toggle ativo
  'FluxoCaixaDRE': 'Fluxo de caixa',
};

// Elementos web crus (<div>/<span>) não herdam a fonte do RN — sem isso o menu
// da conta caía na serifa padrão do browser.
const WEB_FONT = 'DM Sans, system-ui, sans-serif';

// Routes rendered as transparentModal popups — header should ignore them
const MODAL_FORM_ROUTES = new Set([
  'MateriaPrimaForm',
  'EmbalagemForm',
  'PreparoForm',
]);

// Fallback para o frame em que o estado do Tab.Navigator ainda não existe.
// UX audit 09/09: o fallback era 'Ferramentas' fixo, então o header dizia
// "Ferramentas" enquanto a sidebar destacava "Painel geral" (Sidebar.getActiveKey
// devolve 'home' no mesmo caso). A tab inicial padrão é 'Início' — os dois
// precisam bater. Quando o estado existe, o título é sempre o da rota focada.
const FALLBACK_TITLE = ROUTE_TITLES['Início'];

function getPageTitle(navState) {
  if (!navState) return FALLBACK_TITLE;
  const tabRoute = navState.routes?.[navState.index];
  if (!tabRoute) return FALLBACK_TITLE;

  // Check nested stack
  const stackState = tabRoute.state;
  if (stackState) {
    let idx = stackState.index;
    let stackRoute = stackState.routes?.[idx];

    // If active route is a modal form, step back through the stack to find the underlying route
    while (stackRoute?.name && MODAL_FORM_ROUTES.has(stackRoute.name) && idx > 0) {
      idx--;
      stackRoute = stackState.routes[idx];
    }

    if (stackRoute?.name) {
      // Check if this route has a nested screen via params
      const nestedScreen = stackRoute.params?.screen;
      if (nestedScreen && ROUTE_TITLES[nestedScreen]) {
        return ROUTE_TITLES[nestedScreen];
      }
      return ROUTE_TITLES[stackRoute.name] || stackRoute.name;
    }
  }

  // Fallback: check params.screen for direct sidebar navigation
  const paramScreen = tabRoute.params?.screen || tabRoute.state?.routes?.[0]?.name;
  if (paramScreen && ROUTE_TITLES[paramScreen]) {
    return ROUTE_TITLES[paramScreen];
  }

  return ROUTE_TITLES[tabRoute.name] || tabRoute.name;
}

// `tituloFixo` + `aoVoltar`: telas cheias da pilha raiz (Novo produto, Importar
// nota, Tabela de preços) abertas dentro do app no computador — ver
// CascaDesktopRaiz. O título não vem do estado das abas.
export default function WebHeader({ navigation, notifCount, onNotifPress, initialTab, tituloFixo, aoVoltar }) {
  const { user, signOut } = useAuth();
  const [showMenu, setShowMenu] = useState(false);
  // Tour v6 (#106): "Sair" do menu saía na hora; agora confirma como em Configurações.
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  // Tour v6 (#094): a letra do avatar vem do nome do negócio, como no Perfil.
  const [nomeNegocio, setNomeNegocio] = useState(() => nomeNegocioSessao(user?.id));
  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      try {
        const db = await getDatabase();
        const row = await db.getFirstAsync('SELECT nome_negocio FROM perfil LIMIT 1');
        if (vivo && row) setNomeNegocio(String(row.nome_negocio || ''));
      } catch (_) { /* sem perfil: cai no e-mail */ }
    };
    if (user?.id) ler();
    const unsub = subscribeDataChanged((tabela) => { if (tabela === 'perfil') ler(); });
    return () => { vivo = false; unsub(); };
  }, [user?.id]);
  // Sessão UX — em viewports desktop estreitos (<1280) apertar padding e altura
  // para preservar área útil. WebHeader só monta em width >= 1024 (useResponsiveLayout).
  const { width } = useWindowDimensions();
  const isCompact = width < 1280;
  // Sessão 28.6 — tokens de densidade (compact=52 / comfortable=64)
  const { headerHeight, iconSize, isCompact: densityCompact } = useListDensity();
  const titleFontSize = densityCompact ? 16 : 18;
  const backIconSize = densityCompact ? 18 : 20;

  const navState = useNavigationState(s => s);
  // Estado aninhado do Tab.Navigator só existe no pai após a 1ª mudança de
  // navegação. Antes disso, usa a aba inicial (restaurada) como estado sintético.
  const rawTabState = navState?.routes?.[navState.index]?.state;
  const tabState = rawTabState || (initialTab ? { index: 0, routes: [{ name: initialTab }] } : undefined);
  const title = tituloFixo || getPageTitle(tabState);

  // Check if current stack has screens to go back to
  const tabRoute = tabState?.routes?.[tabState.index];
  const stackState = tabRoute?.state;
  const activeStackRoute = stackState?.routes?.[stackState?.index];
  const isModalFormActive = activeStackRoute?.name && MODAL_FORM_ROUTES.has(activeStackRoute.name);
  // Don't show back arrow when a modal form is on top — modal has its own close button
  const canGoBack = stackState && stackState.index > 0 && !isModalFormActive;

  // Map child screens to their parent tab + screen
  const PARENT_SCREENS = {
    // Ferramentas sub-screens
    'ContaSeguranca': { tab: 'Mais', screen: 'Configuracoes' },
    'Perfil': { tab: 'Mais', screen: 'Configuracoes' },
    'Sobre': { tab: 'Mais', screen: 'Configuracoes' },
    'BCGProdutoForm': { tab: 'Mais', screen: 'MatrizBCG' },
    'DeliveryPlataformas': { tab: 'Mais', screen: 'DeliveryHub' },
    'DeliveryPrecos': { tab: 'Mais', screen: 'DeliveryHub' },
    'DeliveryProdutosScreen': { tab: 'Mais', screen: 'DeliveryHub' },
    'SimuladorLote': { tab: 'Mais', screen: 'DeliveryHub' },
    // Form screens inside tab stacks
    'ProdutoForm': { tab: 'Produtos', screen: 'ProdutosList' },
    'ProdutoFormHome': { tab: 'Início', screen: 'HomeMain' },
    'CombosScreen': { tab: 'Produtos', screen: 'ProdutosList' },
    'DeliveryCombosScreen': { tab: 'Produtos', screen: 'ProdutosList' },
    'MateriaPrimaForm': { tab: 'Insumos', screen: 'MateriasPrimas' },
    'EmbalagemForm': { tab: 'Embalagens', screen: 'Embalagens' },
    'PreparoForm': { tab: 'Preparos', screen: 'Preparos' },
    'MargemBaixa': { tab: 'Início', screen: 'HomeMain' },
    'Fornecedores': { tab: 'Mais', screen: 'Relatorios' },
    'RelatorioInsumos': { tab: 'Mais', screen: 'Relatorios' },
    'RelatorioSimples': { tab: 'Mais', screen: 'Relatorios' },
    // Desktop: MaisMain redireciona para Financeiro (UX audit 09/09, item 14),
    // então "voltar" de páginas de topo da sidebar leva ao Painel geral.
    'Relatorios': { tab: 'Início', screen: 'HomeMain' },
    'PrecosPlataforma': { tab: 'Mais', screen: 'DeliveryHub' },
    'SimulacaoProduto': { tab: 'Mais', screen: 'DeliveryHub' },
    'Suporte': { tab: 'Início', screen: 'HomeMain' },
    'ComparativoCanais': { tab: 'Mais', screen: 'DeliveryHub' },
    'Termos': { tab: 'Mais', screen: 'Configuracoes' },
    'Privacidade': { tab: 'Mais', screen: 'Configuracoes' },
    // Estoque (modo avançado) — sub-telas voltam para Insumos onde o saldo
    // é exibido inline quando flag.modo_avancado_estoque está ativa.
    'EntradaEstoque': { tab: 'Insumos', screen: 'MateriasPrimas' },
    'AjusteEstoque': { tab: 'Insumos', screen: 'MateriasPrimas' },
  };

  // Check if current screen has a returnTo param or a known parent
  const currentStackRoute = stackState?.routes?.[stackState?.index];
  // Fallback: if no stack state, check if the tab route itself has nested params
  const currentScreenName = currentStackRoute?.name || tabRoute?.state?.routes?.[0]?.name || tabRoute?.params?.screen;
  const returnTo = isModalFormActive ? null : (currentStackRoute?.params?.returnTo || currentStackRoute?.params?.params?.returnTo || tabRoute?.params?.params?.returnTo);
  const parentScreen = isModalFormActive ? null : PARENT_SCREENS[currentScreenName];
  // Revisão desktop (23/12/2026): página de topo aberta pela sidebar não tem
  // seta de voltar (a sidebar é a navegação); sub-telas e quem veio com
  // returnTo continuam com ela. Regra em utils/layoutDesktop.js.
  const comVoltar = tituloFixo ? !!aoVoltar : mostrarVoltar({
    nomeTela: currentScreenName, podeVoltar: !!canGoBack, temPai: !!parentScreen, returnTo,
  });

  function handleGoBack() {
    if (tituloFixo) { if (aoVoltar) aoVoltar(); return; }
    // Web re-check v3 (04): navigate não dispara o beforeRemove da tela; quem
    // tem guarda (ex.: preço da ficha sem confirmar) decide antes de sair.
    if (pedirSaida(currentStackRoute?.key, voltarDeFato)) return;
    voltarDeFato();
  }

  function voltarDeFato() {
    // 1. Check returnTo param (passed when navigating from another context)
    if (returnTo) {
      // 2ª rodada web 26/12: a tela de volta já está nesta pilha (ex.: ficha
      // aberta pelo Relatório) → volta para ela na mesma aba. Antes o mapa
      // mandava o Relatório para o Início.
      const naPilha = (stackState?.routes || []).some((r) => r?.name === returnTo);
      if (naPilha && tabRoute?.name) {
        navigation.navigate(tabRoute.name, { screen: returnTo });
        return;
      }
      const returnParent = PARENT_SCREENS[returnTo];
      if (returnParent) {
        navigation.navigate(returnParent.tab, { screen: returnTo });
      } else {
        // Try navigating directly to the returnTo screen in current tab
        try { navigation.navigate(returnTo); } catch(e) {
          navigation.navigate('Início', { screen: 'HomeMain' });
        }
      }
      return;
    }
    // 2. Use explicit parent mapping — always reliable on web
    if (parentScreen && parentScreen.tab && parentScreen.screen) {
      navigation.navigate(parentScreen.tab, { screen: parentScreen.screen });
      return;
    }
    // 3. Last resort
    navigation.navigate('Início', { screen: 'HomeMain' });
  }

  const initials = inicialDaConta({ nomeNegocio, email: user?.email }) || '?';

  return (
    <View style={[styles.container, { height: headerHeight, paddingHorizontal: isCompact ? spacing.md : 24 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
        {comVoltar && Platform.OS === 'web' && (
          <div
            onClick={handleGoBack}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleGoBack(); } }}
            role="button"
            tabIndex={0}
            aria-label="Voltar"
            style={{
              // UX 1.0.1 (Fitts): alvo de 48 (antes 44).
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: ALVO_MINIMO, height: ALVO_MINIMO, borderRadius: ALVO_MINIMO / 2,
            }}
          >
            <Icon name="arrow-left" size={backIconSize} color="#fff" />
          </div>
        )}
        <Text style={[styles.title, { fontSize: titleFontSize }]} numberOfLines={1}>{title}</Text>
      </View>

      <View style={styles.actions}>
        {/* Notifications */}
        {notifCount > 0 && (
          <TouchableOpacity style={styles.iconBtn} onPress={onNotifPress} activeOpacity={0.7} hitSlop={hitSlopPara(44)} accessibilityRole="button" accessibilityLabel="Notificações">
            <Icon name="bell" size={20} color="#fff" />
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{notifCount > 9 ? '9+' : notifCount}</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* User avatar */}
        {Platform.OS === 'web' ? (
          <div
            onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowMenu(v => !v); }
              if (e.key === 'Escape') setShowMenu(false);
            }}
            role="button"
            tabIndex={0}
            aria-haspopup="menu"
            aria-expanded={showMenu}
            aria-label="Menu da conta"
            // UX 1.0.1 (Fitts): a área clicável tem 48×48; o círculo de 32 é só o desenho.
            style={{
              width: ALVO_MINIMO, height: ALVO_MINIMO, borderRadius: ALVO_MINIMO / 2,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', userSelect: 'none', position: 'relative', zIndex: 10000,
            }}
          >
            <span style={{
              width: 32, height: 32, borderRadius: 16, boxSizing: 'border-box',
              backgroundColor: 'rgba(255,255,255,0.2)', border: '1.5px solid rgba(255,255,255,0.4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
              fontSize: 13, fontWeight: 700, color: '#fff', fontFamily: WEB_FONT,
            }}>{initials}</span>
          </div>
        ) : (
          <TouchableOpacity style={styles.avatar} onPress={() => setShowMenu(!showMenu)} activeOpacity={0.7} hitSlop={hitSlopPara(32)} accessibilityRole="button" accessibilityLabel="Menu da conta">
            <Text style={styles.avatarText}>{initials}</Text>
          </TouchableOpacity>
        )}

        {/* 2ª rodada web 26/12: clique fora fecha o menu e não atravessa (antes
            abria Relatórios por baixo com o menu ainda aberto). Fundo
            transparente de tela inteira, logo abaixo do menu. */}
        {showMenu && Platform.OS === 'web' && (
          <div
            data-testid="menu-conta-fundo"
            aria-hidden="true"
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowMenu(false); }}
            style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 99998, backgroundColor: 'transparent', cursor: 'default' }}
          />
        )}

        {/* Dropdown menu */}
        {showMenu && Platform.OS === 'web' && (
          <div role="menu" aria-label="Menu da conta" style={{
            position: 'fixed', top: 52, right: 24, zIndex: 99999,
            backgroundColor: '#fff', borderRadius: 12, border: `1px solid ${colors.border}`,
            padding: '8px 0', width: 260, maxWidth: 'calc(100vw - 48px)', userSelect: 'none',
            boxShadow: '0 4px 24px rgba(0,0,0,0.18)',
          }}>
            {/* Tour desktop v6 (#105): e-mail longo vazava da borda do menu. */}
            <div title={user?.email || ''} style={{ padding: '8px 16px', fontSize: 12, color: colors.textSecondary, fontFamily: WEB_FONT, borderBottom: `1px solid ${colors.border}`, marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.email}
            </div>
            <div onClick={() => { setShowMenu(false); navigation.navigate('Início', { screen: 'Perfil' }); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowMenu(false); navigation.navigate('Início', { screen: 'Perfil' }); } }}
              role="menuitem" tabIndex={0} aria-label="Meu perfil"
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', padding: '10px 16px', cursor: 'pointer', gap: 10 }}>
              <Icon name="user" size={16} color={colors.text} />
              <span style={{ fontSize: 14, color: colors.text, fontFamily: WEB_FONT }}>Meu perfil</span>
            </div>
            <div onClick={() => { setShowMenu(false); navigation.navigate('Mais', { screen: 'Configuracoes' }); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowMenu(false); navigation.navigate('Mais', { screen: 'Configuracoes' }); } }}
              role="menuitem" tabIndex={0} aria-label="Configurações"
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', padding: '10px 16px', cursor: 'pointer', gap: 10 }}>
              <Icon name="settings" size={16} color={colors.text} />
              <span style={{ fontSize: 14, color: colors.text, fontFamily: WEB_FONT }}>Configurações</span>
            </div>
            <div style={{ height: 1, backgroundColor: colors.border, margin: '4px 0' }} />
            <div onClick={() => { setShowMenu(false); setConfirmarSaida(true); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowMenu(false); setConfirmarSaida(true); } }}
              role="menuitem" tabIndex={0} aria-label="Sair"
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', padding: '10px 16px', cursor: 'pointer', gap: 10 }}>
              <Icon name="log-out" size={16} color={colors.error} />
              <span style={{ fontSize: 14, color: colors.error, fontFamily: WEB_FONT }}>Sair</span>
            </div>
          </div>
        )}
      </View>
      {/* Tour v6 (#106): mesma confirmação de Configurações (Precí acenando). */}
      <ConfirmDeleteModal
        visible={confirmarSaida}
        titulo="Sair da conta?"
        mensagem="Seus dados ficam salvos e você entra de novo quando quiser, viu?"
        confirmLabel="Sair"
        reacao="sair"
        tom="primario"
        semAviso
        onConfirm={async () => {
          setConfirmarSaida(false);
          try { await signOut(); } catch (e) { console.error('[WebHeader.sair]', e); }
        }}
        onCancel={() => setConfirmarSaida(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 56,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    overflow: 'visible',
    zIndex: 100,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    fontFamily: fontFamily.semiBold,
    color: '#fff',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    position: 'relative',
    zIndex: 9999,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: colors.error,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
  dropdown: {
    position: 'absolute',
    top: 44,
    right: 0,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    width: 220,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
    zIndex: 999,
  },
  dropdownEmail: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: 4,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },
  dropdownLabel: {
    fontSize: 14,
    color: colors.text,
    fontFamily: fontFamily.medium,
  },
  dropdownDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 4,
  },
});
