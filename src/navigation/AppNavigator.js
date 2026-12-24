import React, { useState, useCallback, useEffect, useRef } from 'react';
import { NavigationContainer, CommonActions, StackActions, useFocusEffect } from '@react-navigation/native';
// Título da aba do browser: mesmo mapa do WebHeader (rota crua "HomeMain" → "Painel geral").
import { ROUTE_TITLES } from '../components/web/WebHeader';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text, View, Image, Platform, TouchableOpacity, ActivityIndicator, Dimensions } from 'react-native';
import Icon from '../components/Icon';
import { colors, fontFamily } from '../utils/theme';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { parseAssinaturaRetorno, hrefSemParametroAssinatura } from '../utils/assinaturaRetorno';
import { showToast } from '../utils/toastBus';
import { syncPlanFromServer } from '../hooks/usePlan';
import useListDensity from '../hooks/useListDensity';
import WebLayout from '../components/web/WebLayout';
import CascaDesktopRaiz from '../components/web/CascaDesktopRaiz';
import FinanceiroPendenteBanner from '../components/FinanceiroPendenteBanner';
import AcessoAviso from '../components/AcessoAviso';
import { ComemoracaoProdutoHost } from '../components/ComemoracaoProduto';
import AvisoMargemHost from '../components/AvisoMargemHost';
import { getFinanceiroStatusRecente, assinarStatusFinanceiro, financeiroPendenteAgora } from '../utils/financeiroStatus';
import { getSetupStatus } from '../utils/setupStatus';
import { determineInitialRoute, determineInitialRouteSafe, reiniciarEntradaConferida } from '../utils/initialRoute';
import { useAuth } from '../contexts/AuthContext';
import { codificarAbaSalva, abaParaRestaurar } from '../utils/abaSalva';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import TelaAbertura from '../components/TelaAbertura';
import { liberarSplash } from '../utils/splashApp';
import { lerNavegacaoDoNavegador, gravarNavegacaoNoNavegador, hrefSemRotaDeEntrada, pilhaDoMaisParaCelular } from '../utils/navegacaoPersistida';

import LoginScreen from '../screens/LoginScreen';
import ResetPasswordScreen from '../screens/ResetPasswordScreen';
// Sessão 28.8 — LandingScreen NÃO é importada porque a landing fica em
// projeto Vercel separado (`precificai-site` em precificaiapp.com).
// Este app vive em app.precificaiapp.com e abre direto em Login/Register.
import HomeScreen from '../screens/HomeScreen';
import MateriasPrimasScreen from '../screens/MateriasPrimasScreen';
import MateriaPrimaFormScreen from '../screens/MateriaPrimaFormScreen';
import EmbalagensScreen from '../screens/EmbalagensScreen';
import EmbalagemFormScreen from '../screens/EmbalagemFormScreen';
import PreparosScreen from '../screens/PreparosScreen';
import ProdutosListScreen from '../screens/ProdutosListScreen';
import MaisScreen from '../screens/MaisScreen';
// APP-28: simulador em lote (todos produtos × todas plataformas em uma tela)
// Sessão 28.40: RelatorioSimples e RelatorioInsumos foram unificados em RelatoriosHub.
// Imports legados removidos — RelatoriosHubScreen importa os dois internamente.
import PerfilScreen from '../screens/PerfilScreen';
// Feature beta — só visível pra emails com whitelist + toggle ativo (ver useFeatureFlags).



// ── Code-splitting (audit perf) ────────────────────────────────────────────
// O bundle web era um único arquivo de 5,4 MB. Telas pesadas ou pouco usadas
// (kit com 270 KB de templates, cadastro com zxcvbn, simulador com chart-kit,
// relatórios, DRE) viram chunks carregados sob demanda. `lazyScreen` mantém a
// identidade do componente estável (exigência do React Navigation) e mostra o
// Loader enquanto o chunk baixa.
// `semCabecalho`: tela cheia sem a barra verde (fundo claro). Enquanto o
// chunk carrega, os ícones da barra de status ficam escuros (I03); nas telas
// com cabeçalho verde o spinner fica embaixo da barra e os ícones seguem claros.
// `transparente`: modal transparente (formulário por cima da lista): enquanto
// carrega, nada cobre a tela de baixo.
function lazyScreen(factory, { semCabecalho = false, transparente = false } = {}) {
  const LazyComp = React.lazy(factory);
  return function LazyScreenWrapper(props) {
    return (
      <React.Suspense fallback={transparente ? <View style={{ flex: 1 }} /> : <ScreenFallback barraEscura={semCabecalho} />}>
        <LazyComp {...props} />
      </React.Suspense>
    );
  };
}

// Tour desktop v6 (#008/#009/#011/#040–#043): telas cheias da pilha raiz abertas
// DE DENTRO do app (MainTabs embaixo na pilha) ganham, no computador, a sidebar
// e a barra verde (CascaDesktopRaiz). A decisão é tomada uma vez, ao montar:
// a 1ª Entrada da conta nova (rota inicial, sem MainTabs) continua em tela cheia
// e não remonta quando o fluxo empurra MainTabs por cima.
function comCascaDesktop(Comp, tituloDe) {
  return function ComCascaDesktop(props) {
    const [comCasca] = useState(() => {
      if (!isDesktopWebNow()) return false;
      try {
        const st = props.navigation?.getState?.();
        return !!st?.routes?.some((r) => r.name === 'MainTabs');
      } catch (_) { return false; }
    });
    if (!comCasca) return <Comp {...props} />;
    return (
      <CascaDesktopRaiz navigation={props.navigation} titulo={tituloDe(props.route)}>
        <Comp {...props} />
      </CascaDesktopRaiz>
    );
  };
}

function ScreenFallback({ barraEscura = false }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      {barraEscura && Platform.OS !== 'web' ? <StatusBar style="dark" /> : null}
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

const RelatoriosHubScreen = lazyScreen(() => import('../screens/RelatoriosHubScreen'));
const RegisterScreen = lazyScreen(() => import('../screens/RegisterScreen'));
const ComoFuncionaScreen = lazyScreen(() => import('../screens/ComoFuncionaScreen'), { semCabecalho: true });
const PrecoRapidoScreen = lazyScreen(() => import('../screens/PrecoRapidoScreen'), { semCabecalho: true });
const TabelaPrecosScreen = comCascaDesktop(lazyScreen(() => import('../screens/TabelaPrecosScreen'), { semCabecalho: true }), () => 'Tabela de preços');
const PrimeiroPrecoScreen = lazyScreen(() => import('../screens/PrimeiroPrecoScreen'), { semCabecalho: true });
const MontarReceitaScreen = comCascaDesktop(lazyScreen(() => import('../screens/MontarReceitaScreen'), { semCabecalho: true }), () => 'Montar a receita');
// Tour desktop v6 (025): "Importar cardápio" enquanto o cardápio está aberto
// (a tela avisa por params.cardapioAberto; o pedido inicial vem em abrirCardapio).
function tituloDaEntrada(route) {
  const p = route?.params || {};
  if (p.modo !== 'proximo') return 'Seu primeiro preço';
  const cardapio = p.cardapioAberto != null ? p.cardapioAberto : !!p.abrirCardapio;
  return cardapio ? 'Importar cardápio' : 'Novo produto';
}
const EntradaScreen = comCascaDesktop(
  lazyScreen(() => import('../screens/onboarding/EntradaScreen'), { semCabecalho: true }),
  (route) => tituloDaEntrada(route),
);
// Tour desktop v6 (033, 048, 052, 109, 112): a aba do navegador dizia "Editar
// ingrediente" num cadastro novo, "Seu primeiro preço" no Novo produto e
// "Ferramentas" por um instante ao entrar no Financeiro. Formulários usam o
// título que a própria tela põe (Novo/Editar); a Entrada, o do modo; a aba
// "Mais" ainda sem estado, o da tela pedida.
const ROTAS_COM_TITULO_DA_TELA = new Set(['MateriaPrimaForm', 'MateriasPrimasForm', 'EmbalagemForm', 'PreparoForm']);
// Tour v6 (B9): rotas fora do WebHeader.ROUTE_TITLES (entrar/criar conta e a
// raiz) caíam no "Precificaí" genérico.
const TITULOS_FORA_DO_CABECALHO = {
  Login: 'Entrar no Precificaí',
  Register: 'Criar conta no Precificaí',
  ForgotPassword: 'Esqueci a senha',
  ResetPassword: 'Nova senha',
  WelcomeTour: 'Boas-vindas',
};
function tituloDaAbaDoNavegador(options, route) {
  const nome = route?.name;
  if (nome === 'Entrada') return tituloDaEntrada(route);
  if (nome && TITULOS_FORA_DO_CABECALHO[nome]) return TITULOS_FORA_DO_CABECALHO[nome];
  if (nome && ROTAS_COM_TITULO_DA_TELA.has(nome) && options?.title) return options.title;
  const pedida = route?.params?.screen;
  if (nome === 'Mais' && pedida && ROUTE_TITLES[pedida]) return ROUTE_TITLES[pedida];
  return (nome && ROUTE_TITLES[nome]) || options?.title || APP_NAME;
}
const ImportarNotaScreen = comCascaDesktop(lazyScreen(() => import('../screens/ImportarNotaScreen'), { semCabecalho: true }), () => 'Importar nota');
const SimuladorScreen = lazyScreen(() => import('../screens/SimuladorScreen'));
const SimuladorLoteScreen = lazyScreen(() => import('../screens/SimuladorLoteScreen'));
const FluxoCaixaDREScreen = lazyScreen(() => import('../screens/FluxoCaixaDREScreen'));
const ExportPDFScreen = lazyScreen(() => import('../screens/ExportPDFScreen'));
const DeliveryCombosScreen = lazyScreen(() => import('../screens/DeliveryCombosScreen'));
const WelcomeTourScreen = lazyScreen(() => import('../screens/WelcomeTourScreen'));
const SobreScreen = lazyScreen(() => import('../screens/SobreScreen'));
const TermosScreen = lazyScreen(() => import('../screens/TermosScreen'));
const PrivacidadeScreen = lazyScreen(() => import('../screens/PrivacidadeScreen'));
const SuporteScreen = lazyScreen(() => import('../screens/SuporteScreen'));
const FornecedoresScreen = lazyScreen(() => import('../screens/FornecedoresScreen'));
const ComparativoCanaisScreen = lazyScreen(() => import('../screens/ComparativoCanaisScreen'));
const SimulacaoProdutoScreen = lazyScreen(() => import('../screens/SimulacaoProdutoScreen'));
const PrecosPlataformaScreen = lazyScreen(() => import('../screens/PrecosPlataformaScreen'));
const NotificacoesScreen = lazyScreen(() => import('../screens/NotificacoesScreen'));
const AjusteEstoqueScreen = lazyScreen(() => import('../screens/AjusteEstoqueScreen'));
const EntradaEstoqueScreen = lazyScreen(() => import('../screens/EntradaEstoqueScreen'));
// Abertura do app no Android (22/12/2026): telas de pilha que não são raiz de
// aba nem rota inicial também ficam para depois (o módulo só é avaliado na 1ª
// visita). Ficam diretas: Login, ResetPassword (rota inicial da recuperação),
// Home, raízes das abas, Mais, Perfil (rota inicial "Seu negócio") e
// MateriaPrimaForm/EmbalagemForm (o EntityCreateModal da Home já as importa).
const ForgotPasswordScreen = lazyScreen(() => import('../screens/ForgotPasswordScreen'), { semCabecalho: true });
const OnboardingScreen = lazyScreen(() => import('../screens/OnboardingScreen'));
const FinanceiroConfigScreen = lazyScreen(() => import('../screens/FinanceiroConfigScreen'));
const ConfiguracoesScreen = lazyScreen(() => import('../screens/ConfiguracoesScreen'));
const PreparoFormScreen = lazyScreen(() => import('../screens/PreparoFormScreen'), { transparente: true });
const ProdutoFormScreen = lazyScreen(() => import('../screens/ProdutoFormScreen'));
const MatrizBCGScreen = lazyScreen(() => import('../screens/MatrizBCGScreen'));
const DeliveryHubScreen = lazyScreen(() => import('../screens/DeliveryHubScreen'));
const DeliveryPlataformasScreen = lazyScreen(() => import('../screens/DeliveryPlataformasScreen'));
const DeliveryPrecosScreen = lazyScreen(() => import('../screens/DeliveryPrecosScreen'));
const DeliveryProdutosScreen = lazyScreen(() => import('../screens/DeliveryProdutosScreen'));
const AtualizarPrecosScreen = lazyScreen(() => import('../screens/AtualizarPrecosScreen'));
const ListaComprasScreen = lazyScreen(() => import('../screens/ListaComprasScreen'));
const ContaSegurancaScreen = lazyScreen(() => import('../screens/ContaSegurancaScreen'));
const MargemBaixaScreen = lazyScreen(() => import('../screens/MargemBaixaScreen'));

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const RootStack = createNativeStackNavigator();

const screenOptions = ({ navigation }) => {
  // Only show back button if this stack has screens to go back to
  const state = navigation.getState();
  const canGoBackInStack = state && state.index > 0;
  // On desktop web, hide stack headers (WebHeader handles title/nav)
  const isDesktopWeb = Platform.OS === 'web' && Dimensions.get('window').width >= 1024;
  if (isDesktopWeb) {
    return {
      headerShown: false,
      gestureEnabled: true,
      gestureDirection: 'horizontal',
      fullScreenGestureEnabled: true,
    };
  }
  return {
  headerStyle: { backgroundColor: colors.primary },
  headerTintColor: colors.textLight,
  // Sessão UX — title 17/600 com fonte semiBold para hierarquia mobile consistente.
  headerTitleStyle: { fontSize: 17, fontWeight: '600', fontFamily: fontFamily.semiBold || fontFamily.bold },
  headerBackButtonDisplayMode: 'minimal',
  headerBlurEffect: undefined,
  gestureEnabled: true,
  gestureDirection: 'horizontal',
  fullScreenGestureEnabled: true,
  headerBackTitleVisible: false,
  headerBackVisible: false,
  // Sessão UX — back button 44x44 (WCAG) com hitSlop adicional.
  headerLeft: canGoBackInStack ? () => (
    <TouchableOpacity
      onPress={() => navigation.goBack()}
      // Tour 15 (rodada 16): sem o fundo cinza de foco depois do voltar do Android.
      focusable={Platform.OS !== 'android'}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 0 }}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      accessibilityRole="button"
      accessibilityLabel="Voltar"
    >
      <Icon name="chevron-left" size={22} color="#fff" />
    </TouchableOpacity>
  ) : undefined,
  // Auditoria Play 12/2026: a logo de 150 dp à direita cortava os títulos em
  // celulares de 360 dp. No celular (< 768) o cabeçalho mostra só o título.
  headerRight: Dimensions.get('window').width < 768 ? undefined : () => (
    <Image
      source={require('../../assets/images/logo-header-white.png')}
      style={{ width: 150, height: 32, marginRight: 4 }}
      resizeMode="contain"
    />
  ),
};
};

/** Opções de uma rota da raiz com o cabeçalho da marca (screenOptions é função). */
const comCabecalhoDaMarca = (extra) => (props) => ({ ...screenOptions(props), headerShown: true, ...extra });

const TAB_ICONS = {
  'Início':     { name: 'home' },
  'Insumos':    { name: 'apple' },
  'Embalagens': { name: 'package' },
  'Preparos':   { name: 'pot' },
  'Produtos':   { name: 'box' },
  'Mais': { name: 'menu' },
};

function TabIcon({ label, focused, badge, baseSize }) {
  const iconDef = TAB_ICONS[label] || { name: 'file' };
  // Refinamento visual 09/09: ícone fixo em 22px (regra "icon 22 + label 10/600"),
  // independente de densidade — antes variava 18/22 pelo useListDensity.
  const size = 22;
  const color = focused ? colors.primary : colors.textSecondary;

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      {/* Refinamento visual 09/09: ativo = verde da marca, sem pílula de fundo.
          O halo circular atrás do ícone foi removido; a barra fina acima
          continua como único indicador de estado ativo. */}
      {focused && (
        <View style={{
          position: 'absolute', top: -10, width: 24, height: 3,
          borderRadius: 2, backgroundColor: colors.primary,
        }} />
      )}
      {/* Rodada 5: tudo pelo Icon (Streamline); ativo com duotone, inativo só traço. */}
      <Icon name={iconDef.name} size={size} color={color} duotone={focused} />
      {badge && (
        <View style={{
          position: 'absolute', top: -3, right: -6,
          width: 9, height: 9, borderRadius: 5,
          backgroundColor: colors.error,
          borderWidth: 1.5, borderColor: colors.surface,
        }} />
      )}
    </View>
  );
}

// Sessão 28.9 — Wrapper que adiciona o FinanceiroPendenteBanner global acima
// do Stack. Com isso o banner aparece em TODAS as telas dentro de cada tab,
// sem precisar editar cada screen individualmente.
// UX audit 09/09: a faixa "confira os preços dos insumos" aparecia em TODAS as
// telas (e acima do header no mobile). É um aviso sobre insumos — só faz sentido
// em Início e Insumos. Uma faixa por vez; o resto do app respira.
// A faixa agora é renderizada DENTRO de HomeScreen e MateriasPrimasScreen
// (abaixo do header, não acima dele).
// App instalado: o cabeçalho do Stack ocupa a barra de status; a faixa no topo
// ficava por baixo da hora/bateria. Lá ela vai para baixo, logo acima das abas.
const FAIXAS_EMBAIXO = Platform.OS !== 'web';

function StackWithBanner({ children, ocultarBannerEm = null }) {
  const faixas = (
    <>
      {/* 10/12/2026: teste grátis acabando / só leitura / cobrança vencida. */}
      <AcessoAviso modo="faixa" />
      <FinanceiroPendenteBanner ocultarNaTela={ocultarBannerEm} />
    </>
  );
  return (
    <View style={{ flex: 1 }}>
      {FAIXAS_EMBAIXO ? null : faixas}
      <View style={{ flex: 1 }}>{children}</View>
      {FAIXAS_EMBAIXO ? faixas : null}
    </View>
  );
}

// Rotas que o HomeStack já declara acima (não repetir ao somar as ferramentas).
const TELAS_PROPRIAS_DO_INICIO = ['Perfil', 'Configuracoes', 'ProdutoForm', 'MateriaPrimaForm', 'PreparoForm', 'EmbalagemForm', 'AtualizarPrecos', 'CombosScreen'];

function HomeStack() {
  return (
    // O Início já mostra o card "Configuração pendente": sem a faixa repetida.
    <StackWithBanner ocultarBannerEm={['HomeMain', 'FinanceiroMain']}>
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="HomeMain" component={HomeScreen} options={{
          header: () => null, // Custom header rendered inside HomeScreen
        }} />
        <Stack.Screen name="Perfil" component={PerfilScreen} options={{ title: 'Perfil do negócio' }} />
        <Stack.Screen name="Configuracoes" component={ConfiguracoesScreen} options={{ title: 'Configurações' }} />
        <Stack.Screen name="MargemBaixa" component={MargemBaixaScreen} options={{ title: 'Margem baixa' }} />
        <Stack.Screen name="ProdutoFormHome" component={ProdutoFormScreen} options={{ title: 'Ficha técnica' }} />
        {/* Audit A4: ProdutoForm aberto pela Home navega para estes forms (criar insumo/
            preparo/embalagem inline, duplicar) — sem registro aqui era no-op silencioso. */}
        <Stack.Screen name="ProdutoForm" component={ProdutoFormScreen} options={{ title: 'Ficha técnica' }} />
        <Stack.Screen name="MateriaPrimaForm" component={MateriaPrimaFormScreen} options={{ title: 'Novo ingrediente', presentation: 'transparentModal', headerShown: false }} />
        <Stack.Screen name="PreparoForm" component={PreparoFormScreen} options={{ title: 'Nova receita base', presentation: 'transparentModal', headerShown: false }} />
        <Stack.Screen name="EmbalagemForm" component={EmbalagemFormScreen} options={{ title: 'Nova embalagem', presentation: 'transparentModal', headerShown: false }} />
        {/* Rodada 4 (#7): atalho "Atualizar compras" da Home abre aqui, com seta
            de voltar para o Início (antes abria solto na aba Mais, sem seta). */}
        <Stack.Screen name="AtualizarPrecos" component={AtualizarPrecosScreen} options={{ title: 'Atualizar preços' }} />
        <Stack.Screen name="CombosScreen" component={DeliveryCombosScreen} options={{ title: 'Combos' }} />
        {telasDasFerramentas(TELAS_PROPRIAS_DO_INICIO)}
      </Stack.Navigator>
    </StackWithBanner>
  );
}

function ProdutosStack() {
  return (
    <StackWithBanner>
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="ProdutosList" component={ProdutosListScreen} options={({ navigation }) => ({ title: 'Produtos', ...backToHomeOption(navigation) })} />
        <Stack.Screen name="ProdutoForm" component={ProdutoFormScreen} options={{ title: 'Ficha técnica' }} />
        <Stack.Screen name="CombosScreen" component={DeliveryCombosScreen} options={{ title: 'Combos' }} />
        {/* Tour v5b (print 066): o Simulador aberto pela ficha fica na pilha de
            Produtos; antes ia para a pilha do Mais e o voltar caía na última tela
            de lá (ex.: Conta e segurança). */}
        <Stack.Screen name="Simulador" component={SimuladorScreen} options={{ title: 'Simulador: e se?' }} />
        <Stack.Screen name="MateriaPrimaForm" component={MateriaPrimaFormScreen} options={{ title: 'Novo ingrediente', presentation: 'transparentModal', headerShown: false }} />
        <Stack.Screen name="PreparoForm" component={PreparoFormScreen} options={{ title: 'Nova receita base', presentation: 'transparentModal', headerShown: false }} />
        <Stack.Screen name="EmbalagemForm" component={EmbalagemFormScreen} options={{ title: 'Nova embalagem', presentation: 'transparentModal', headerShown: false }} />
      </Stack.Navigator>
    </StackWithBanner>
  );
}

function isDesktopWebNow() {
  return Platform.OS === 'web' && Dimensions.get('window').width >= 1024;
}

// Back-to-home button for root screens of non-Home tabs
function backToHomeOption(navigation) {
  const isDesktopWeb = Platform.OS === 'web' && Dimensions.get('window').width >= 1024;
  if (isDesktopWeb) return {};
  return {
    headerLeft: () => (
      <TouchableOpacity
        onPress={() => {
          const parent = navigation.getParent();
          if (parent) parent.navigate('Início');
        }}
        focusable={Platform.OS !== 'android'}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 0 }}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        accessibilityRole="button"
        accessibilityLabel="Voltar para o início"
      >
        <Icon name="chevron-left" size={22} color="#fff" />
      </TouchableOpacity>
    ),
  };
}

function InsumosStack() {
  return (
    <StackWithBanner>
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="MateriasPrimas" component={MateriasPrimasScreen} options={({ navigation }) => ({ title: 'Ingredientes', ...backToHomeOption(navigation) })} />
        <Stack.Screen name="MateriaPrimaForm" component={MateriaPrimaFormScreen} options={{ title: 'Ingrediente', presentation: 'transparentModal', headerShown: false }} />
        {/* Audit A4: "Dar entrada"/"Ajustar saldo" na lista de insumos (modo estoque). */}
        <Stack.Screen name="EntradaEstoque" component={EntradaEstoqueScreen} options={{ title: 'Entrada de estoque', presentation: 'transparentModal', headerShown: false }} />
        <Stack.Screen name="AjusteEstoque" component={AjusteEstoqueScreen} options={{ title: 'Ajuste de estoque', presentation: 'transparentModal', headerShown: false }} />
      </Stack.Navigator>
    </StackWithBanner>
  );
}

function EmbalagensStack() {
  return (
    <StackWithBanner>
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="Embalagens" component={EmbalagensScreen} options={({ navigation }) => ({ title: 'Embalagens', ...backToHomeOption(navigation) })} />
        <Stack.Screen name="EmbalagemForm" component={EmbalagemFormScreen} options={{ title: 'Embalagem', presentation: 'transparentModal', headerShown: false }} />
      </Stack.Navigator>
    </StackWithBanner>
  );
}

function PreparosStack() {
  return (
    <StackWithBanner>
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="Preparos" component={PreparosScreen} options={({ navigation }) => ({ title: 'Receitas base', ...backToHomeOption(navigation) })} />
        <Stack.Screen name="PreparoForm" component={PreparoFormScreen} options={{ title: 'Receita base', presentation: 'transparentModal', headerShown: false }} />
        <Stack.Screen name="MateriaPrimaForm" component={MateriaPrimaFormScreen} options={{ title: 'Novo ingrediente', presentation: 'transparentModal', headerShown: false }} />
      </Stack.Navigator>
    </StackWithBanner>
  );
}

function BCGStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      {/* Sprint 1 Q4 — display "Ranking de produtos". */}
      <Stack.Screen name="MatrizBCG" component={MatrizBCGScreen} options={{ title: 'Ranking de produtos' }} />
      <Stack.Screen name="BCGProdutoForm" component={ProdutoFormScreen} options={{ title: 'Ficha técnica' }} />
    </Stack.Navigator>
  );
}

function DeliveryStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="DeliveryHub" component={DeliveryHubScreen} options={{ title: 'Delivery' }} />
      <Stack.Screen name="DeliveryPlataformas" component={DeliveryPlataformasScreen} options={{ title: 'Plataformas' }} />
      <Stack.Screen name="DeliveryPrecos" component={DeliveryPrecosScreen} options={{ title: 'Precificação' }} />
      <Stack.Screen name="DeliveryProdutosScreen" component={DeliveryProdutosScreen} options={{ title: 'Produtos no delivery' }} />
      <Stack.Screen name="SimuladorLote" component={SimuladorLoteScreen} options={{ title: 'Simulador em lote' }} />
      {/* 17/12/2026: Combos aberto pelo "Mais" fica no Mais (antes ia para a pilha de
          Produtos e a barra acendia "Produtos" com a pessoa vindo do "Mais"). */}
      <Stack.Screen name="CombosScreen" component={DeliveryCombosScreen} options={{ title: 'Combos' }} />
    </Stack.Navigator>
  );
}

function FinanceiroStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="FinanceiroMain" component={FinanceiroConfigScreen} options={{ title: 'Financeiro' }} />
    </Stack.Navigator>
  );
}

// Whitelist de screens do MaisStack que podem ser restauradas no refresh.
// Mantém só telas "pousáveis" (que o user pode estar consultando) — exclui
// forms modais e telas que dependem de params (ex.: BCGProdutoForm).
const RESTORABLE_MAIS_SCREENS = new Set([
  'MaisMain',
  'FinanceiroMain',
  'MatrizBCG',
  'DeliveryHub',
  'DeliveryPlataformas',
  'DeliveryPrecos',
  'DeliveryProdutosScreen',
  'SimuladorLote',
  'Configuracoes',
  'Perfil',
  'AtualizarPrecos',
  'Simulador',
  'Relatorios',
  'Fornecedores',
  'PrecosPlataforma',
  'SimulacaoProduto',
  'ListaCompras',
  'Sobre',
  'ContaSeguranca',
  'ExportPDF',
  'Suporte',
  'Notificacoes',
  'Termos',
  'Privacidade',
  'FluxoCaixaDRE',
]);

// Sessão 28.X — Persistência do screen interno da tab Mais.
// Antes só persistíamos LAST_TAB_KEY (qual tab estava ativa). Refresh em
// /Configuracoes (que vive no MaisStack) abria o MaisMain (lista de
// Ferramentas), parecendo que a tela "não existia mais". Por um tempo
// resolvemos via initialRouteName dinâmico, mas isso quebrou o botão
// voltar e o double-tap em "Mais" (a tela restaurada ficava sozinha
// no topo do stack, sem MaisMain abaixo). Agora SEMPRE montamos com
// MaisMain no root e empurramos a tela salva por cima via navigate
// no primeiro render — assim o stack fica [MaisMain, ScreenSalva]
// e voltar/double-tap voltam ao MaisMain naturalmente.
let __pendingMaisRestore = null;

// Wrapper que empurra a tela salva por cima de MaisMain no primeiro mount.
// Substituí o initialRouteName dinâmico antigo (Sessão 28.65 — bug fix:
// botão voltar não funcionava em /Configuracoes em mobile, e double-tap
// na tab Mais não voltava pra MaisMain).
//
// UX audit 09/09 (item 14) — no DESKTOP a grade de Ferramentas repete a sidebar
// inteira. Sempre que MaisMain ganha foco em desktop, é substituída por
// Financeiro (`replace`: MaisMain sai do stack, sem seta "voltar" órfã).
// Route names ('Mais' / 'MaisMain') NÃO mudam: LAST_TAB_KEY no AsyncStorage,
// deep-links e navegações cross-tab continuam válidos. Mobile mantém a grade.
const DESKTOP_MAIS_HOME = 'FinanceiroMain';

function MaisMainWithRestore(props) {
  const { isDesktop } = useResponsiveLayout();
  const { navigation } = props;

  React.useEffect(() => {
    const target = __pendingMaisRestore;
    __pendingMaisRestore = null;
    if (!target || target === 'MaisMain' || !RESTORABLE_MAIS_SCREENS.has(target)) return;
    // Desktop + alvo = Financeiro: o replace abaixo já leva pra lá (evita
    // duas instâncias de FinanceiroMain no stack).
    if (isDesktop && target === DESKTOP_MAIS_HOME) return;
    // Empurra a tela salva no topo do stack. MaisMain fica embaixo (mobile)
    // pra que o botão voltar e o popToTop continuem funcionando; no desktop
    // o replace abaixo troca essa base por Financeiro → [Financeiro, alvo].
    navigation.navigate(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      if (!isDesktop) return;
      if (typeof navigation.replace === 'function') navigation.replace(DESKTOP_MAIS_HOME);
      else navigation.navigate(DESKTOP_MAIS_HOME);
    }, [isDesktop, navigation])
  );

  return <MaisScreen {...props} />;
}

// Rodada 4 (H01-H04/I08): as ferramentas do Mais também ficam registradas na
// pilha do Início. No celular, atalhos da Home (cartão verde → Relatórios,
// pendência → Financeiro, Delivery, Ranking...) abrem AQUI, por cima da Home:
// o voltar retorna à Home e a aba Mais continua no menu (antes a aba Mais
// ficava presa na ferramenta aberta pela Home até reabrir o app).
// `pular` = nomes que a pilha já registra (rota duplicada quebra o navigator).
function telasDasFerramentas(pular = []) {
  const telas = (
    <>
      <Stack.Screen name="FinanceiroMain" component={FinanceiroConfigScreen} options={{ title: 'Financeiro' }} />
      {/* Sprint 1 Q4 — display "Ranking de produtos" (route name MatrizBCG mantido). */}
      <Stack.Screen name="MatrizBCG" component={MatrizBCGScreen} options={{ title: 'Ranking de produtos' }} />
      <Stack.Screen name="BCGProdutoForm" component={ProdutoFormScreen} options={{ title: 'Ficha técnica' }} />
      {/* Audit A4: mesmos forms inline que o ProdutoForm usa (ver HomeStack). */}
      <Stack.Screen name="ProdutoForm" component={ProdutoFormScreen} options={{ title: 'Ficha técnica' }} />
      <Stack.Screen name="MateriaPrimaForm" component={MateriaPrimaFormScreen} options={{ title: 'Novo ingrediente', presentation: 'transparentModal', headerShown: false }} />
      <Stack.Screen name="PreparoForm" component={PreparoFormScreen} options={{ title: 'Nova receita base', presentation: 'transparentModal', headerShown: false }} />
      <Stack.Screen name="EmbalagemForm" component={EmbalagemFormScreen} options={{ title: 'Nova embalagem', presentation: 'transparentModal', headerShown: false }} />
      <Stack.Screen name="DeliveryHub" component={DeliveryHubScreen} options={{ title: 'Delivery' }} />
      <Stack.Screen name="DeliveryPlataformas" component={DeliveryPlataformasScreen} options={{ title: 'Plataformas' }} />
      <Stack.Screen name="DeliveryPrecos" component={DeliveryPrecosScreen} options={{ title: 'Precificação' }} />
      <Stack.Screen name="DeliveryProdutosScreen" component={DeliveryProdutosScreen} options={{ title: 'Produtos no delivery' }} />
      <Stack.Screen name="SimuladorLote" component={SimuladorLoteScreen} options={{ title: 'Simulador em lote' }} />
      <Stack.Screen name="Configuracoes" component={ConfiguracoesScreen} options={{ title: 'Configurações' }} />
      <Stack.Screen name="Perfil" component={PerfilScreen} options={{ title: 'Perfil do negócio' }} />
      <Stack.Screen name="AtualizarPrecos" component={AtualizarPrecosScreen} options={{ title: 'Atualizar preços' }} />
      {/* Rodada 4 (#7): Combos também na pilha do Mais. Sem isto, "Combos e kits"
          (Mais) e o atalho de Atualizar preços caíam na pilha de Produtos e a
          seta voltava para a lista de Produtos em vez de Ferramentas. */}
      <Stack.Screen name="CombosScreen" component={DeliveryCombosScreen} options={{ title: 'Combos' }} />
      <Stack.Screen name="Simulador" component={SimuladorScreen} options={{ title: 'Simulador: e se?' }} />
      {/* Sessão 28.40: Relatórios unificados em uma única página com tabs internas (Geral / Insumos).
          Rotas legadas (RelatorioSimples / RelatorioInsumos) removidas — usar `Relatorios` com param `aba`. */}
      <Stack.Screen name="Relatorios" component={RelatoriosHubScreen} options={{ title: 'Relatórios' }} />
      <Stack.Screen name="Fornecedores" component={FornecedoresScreen} options={{ title: 'Comparar fornecedores' }} />
      <Stack.Screen name="PrecosPlataforma" component={PrecosPlataformaScreen} options={{ title: 'Preços por plataforma' }} />
      <Stack.Screen name="SimulacaoProduto" component={SimulacaoProdutoScreen} options={{ title: 'Simulação de preço' }} />
      <Stack.Screen name="ListaCompras" component={ListaComprasScreen} options={{ title: 'Lista de compras' }} />
      <Stack.Screen name="Sobre" component={SobreScreen} options={{ title: 'Sobre o app' }} />
      <Stack.Screen name="ContaSeguranca" component={ContaSegurancaScreen} options={{ title: 'Conta e segurança' }} />
      <Stack.Screen name="ExportPDF" component={ExportPDFScreen} options={{ title: 'Fichas técnicas' }} />
      <Stack.Screen name="Suporte" component={SuporteScreen} options={{ title: 'Ajuda' }} />
      <Stack.Screen name="EntradaEstoque" component={EntradaEstoqueScreen} options={{ title: 'Entrada de estoque', presentation: 'transparentModal', headerShown: false }} />
      <Stack.Screen name="AjusteEstoque" component={AjusteEstoqueScreen} options={{ title: 'Ajuste de estoque', presentation: 'transparentModal', headerShown: false }} />
      <Stack.Screen name="Notificacoes" component={NotificacoesScreen} options={{ title: 'Notificações' }} />
      <Stack.Screen name="ComparativoCanais" component={ComparativoCanaisScreen} options={{ title: 'Comparativo de canais' }} />
      <Stack.Screen name="Termos" component={TermosScreen} options={{ title: 'Termos de uso' }} />
      <Stack.Screen name="Privacidade" component={PrivacidadeScreen} options={{ title: 'Política de privacidade' }} />
      <Stack.Screen name="FluxoCaixaDRE" component={FluxoCaixaDREScreen} options={{ title: 'Fluxo de caixa' }} />
    </>
  );
  if (!pular.length) return telas;
  return React.Children.toArray(telas.props.children).filter(
    (el) => !(el && el.props && pular.includes(el.props.name))
  );
}

function MaisStack({ navigation }) {
  // Tour v8 re-check (web m-18): ferramenta aberta pela barra lateral do
  // computador e a janela encolhida para o celular → a pilha do Mais ficava sem
  // o MaisMain por baixo (sem voltar). No layout de celular, recoloca a raiz.
  const { isDesktop } = useResponsiveLayout();
  React.useEffect(() => {
    if (isDesktop || !navigation || typeof navigation.getState !== 'function') return undefined;
    const t = setTimeout(() => {
      try {
        const mais = navigation.getState()?.routes?.find((r) => r.name === 'Mais')?.state;
        const nova = pilhaDoMaisParaCelular(mais);
        if (!nova || !mais.key) return;
        navigation.dispatch({ ...CommonActions.reset(nova), target: mais.key });
      } catch (_) { /* segue */ }
    }, 0);
    return () => clearTimeout(t);
  }, [isDesktop, navigation]);
  return (
    <StackWithBanner>
    <Stack.Navigator
      screenOptions={screenOptions}
      initialRouteName="MaisMain"
    >
      {/* Sprint 1 Q3 — display "Ferramentas" mas mantém route name "Mais" para preservar AsyncStorage LAST_TAB_KEY e refs cross-tab. */}
      {/* D08 (tour 11): raiz da aba no celular — título igual ao rótulo da aba ("Mais") e sem seta de voltar. */}
      <Stack.Screen name="MaisMain" component={MaisMainWithRestore} options={{ title: isDesktopWebNow() ? 'Ferramentas' : 'Mais', headerLeft: () => null, headerBackVisible: false }} />
      {/* H06: Embalagens aberta pelo menu Mais no celular fica nesta pilha (o voltar
          retorna ao menu; antes ia para a aba escondida e o voltar caía na Home). */}
      <Stack.Screen name="EmbalagensLista" component={EmbalagensScreen} options={{ title: 'Embalagens' }} />
      {telasDasFerramentas()}
    </Stack.Navigator>
    </StackWithBanner>
  );
}

const LAST_TAB_KEY = 'precificai_last_tab';
const LAST_MAIS_SCREEN_KEY = 'precificai_last_mais_screen';
// Só validação por nome (a ordem da barra está no Tab.Navigator abaixo).
const VALID_TABS = ['Início', 'Insumos', 'Preparos', 'Embalagens', 'Produtos', 'Mais'];

function MainTabs({ route, navigation: rootNavigation }) {
  const savedTab = route.params?.initialTab;
  const { user: userTabs } = useAuth() || {};
  const userIdTabs = userTabs?.id || null;
  // Rodada 19: começa do último status publicado (o mesmo da linha do Financeiro no Mais).
  const [finPendente, setFinPendente] = useState(financeiroPendenteAgora);
  // Badge do 'Mais' segue o mesmo broadcast do banner (sem esperar o throttle de 5s).
  useEffect(() => {
    const sair = assinarStatusFinanceiro(st => setFinPendente(!st.completo));
    setFinPendente(financeiroPendenteAgora());
    return sair;
  }, []);
  const { isDesktop, width } = useResponsiveLayout();
  // Sessão 28 — em telas estreitas (≤360pt) "Ferramentas" e "Embalagens" truncavam.
  // Encolher fonte e padding mantém label legível sem clip.
  const isNarrow = !isDesktop && width <= 360;
  // Sessão 28.6 — densidade aplicada à tabBar mobile (compact=60h/10pt, comfortable=70h/11pt).
  // UX audit 09/09 (escala tipográfica): mínimo 10 — era 9.
  // No desktop o tabBar é hidden (display:none), preservamos comportamento atual.
  const { isCompact: densityCompact, iconSize: tabIconSize } = useListDensity();
  const tabBarHeightMobile = densityCompact ? 60 : 70;
  // App instalado: a barra de gestos/home do sistema fica por baixo da tab bar
  // (Android edge-to-edge no SDK 54). Soma o recuo real do aparelho; no web é 0.
  const insetBaixo = useSafeAreaInsets().bottom;
  const recuoTabBar = Platform.OS === 'web' ? 0 : insetBaixo;
  // Refinamento visual 09/09: label fixa em 10/600 (regra "icon 22 + label 10/600").
  const tabFontSize = 10;

  // Audit A7-perf: `screenListeners.state` dispara a CADA mudança de navegação e
  // getFinanceiroStatus faz 4 queries sequenciais — throttle de 5s (o wrapper já
  // cacheia 2s, mas o status financeiro não muda a cada tela).
  const lastFinCheckRef = useRef(0);
  const checkFinanceiro = useCallback(() => {
    const now = Date.now();
    if (now - lastFinCheckRef.current < 5000) return;
    lastFinCheckRef.current = now;
    getFinanceiroStatusRecente().then(s => setFinPendente(!s.completo)).catch(() => {});
  }, []);

  // Tour v6 (B8): estado restaurado no F5 (web) já traz a aba; o 1º frame do
  // desktop (WebHeader/Sidebar) usa ela em vez de cair em "Painel geral".
  const abaRestaurada = route.state?.routes?.[route.state.index ?? 0]?.name;
  const initialTabName = abaRestaurada && VALID_TABS.includes(abaRestaurada)
    ? abaRestaurada
    : (savedTab && VALID_TABS.includes(savedTab) ? savedTab : 'Início');
  const tabNavigator = (
    <Tab.Navigator
      initialRouteName={initialTabName}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused }) => (
          <TabIcon label={route.name} focused={focused} badge={route.name === 'Mais' && finPendente} baseSize={tabIconSize} />
        ),
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          ...(isDesktop ? { display: 'none' } : {}),
          height: tabBarHeightMobile + recuoTabBar,
          paddingBottom: (densityCompact ? 6 : 8) + recuoTabBar,
          paddingTop: densityCompact ? 6 : 8,
          backgroundColor: colors.surface,
          borderTopWidth: 1, borderTopColor: colors.border + '80',
          ...Platform.select({
            web: { boxShadow: '0 -2px 12px rgba(0,77,71,0.06)' },
            default: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 8 },
          }),
        },
        tabBarLabelStyle: { fontSize: tabFontSize, fontWeight: '600', fontFamily: fontFamily.semiBold, marginTop: 2 },
        tabBarItemStyle: { paddingHorizontal: isNarrow ? 0 : 2 },
        tabBarAllowFontScaling: false,
      })}
      screenListeners={({ navigation, route }) => ({
        state: (e) => {
          checkFinanceiro();
          // Save last active tab
          const state = navigation.getState();
          const tabRoute = state?.routes?.[state.index];
          const currentTab = tabRoute?.name;
          if (currentTab && VALID_TABS.includes(currentTab)) {
            const valor = codificarAbaSalva(userIdTabs, currentTab);
            if (valor) AsyncStorage.setItem(LAST_TAB_KEY, valor).catch(() => {});
          }
          // Sessão 28.X — também persistimos o screen ativo dentro do MaisStack
          // para que refresh em /Configuracoes, /AtualizarPrecos etc. restaure
          // exatamente a tela onde o user estava. Sem isso o user caía sempre
          // em MaisMain (lista de Ferramentas), parecendo "tela que sumiu".
          if (currentTab === 'Mais' && tabRoute?.state) {
            const innerStack = tabRoute.state;
            const innerScreen = innerStack?.routes?.[innerStack.index]?.name;
            if (innerScreen && RESTORABLE_MAIS_SCREENS.has(innerScreen)) {
              AsyncStorage.setItem(LAST_MAIS_SCREEN_KEY, innerScreen).catch(() => {});
            }
          }
        },
        // Sessão 28.60 — fix: ao tocar na tab Mais (ou qualquer outra) quando
        // o stack interno tem alguma tela empurrada (FinanceiroMain, Ranking, etc.),
        // o usuário esperava voltar pra MaisMain. Antes o popToTop em setTimeout
        // não estava funcionando confiavelmente. Agora navegamos explicitamente
        // pra screen inicial do stack via { screen: initialRouteName }.
        // 17/12/2026: também quando a pilha tem UMA tela que não é a inicial
        // (ex.: Início → Financeiro monta o Mais só com [FinanceiroMain]); antes
        // o toque em "Mais" reabria a última ferramenta em vez da lista.
        tabPress: (e) => {
          const state = navigation.getState();
          const tab = state.routes.find(r => r.name === route.name);
          const inner = tab?.state;
          const initialScreen = inner?.routeNames && inner.routeNames[0];
          const foraDoInicio = !!inner && (inner.index > 0 || (initialScreen && inner.routes?.[0]?.name !== initialScreen));
          if (foraDoInicio && initialScreen) {
            e.preventDefault();
            if (inner.key) {
              navigation.dispatch({ ...CommonActions.reset({ index: 0, routes: [{ name: initialScreen }] }), target: inner.key });
            }
            navigation.navigate(route.name);
          }
        },
      })}
    >
      {/*
        Ordem das abas (22/12/2026, decisão do Erick): a mesma da trilha da
        Home. Início, Ingredientes, Receitas, Produtos, Mais. Embalagens fica
        depois das Receitas no computador e some da barra no celular (vai para
        o Mais). Nada depende do índice da aba (a última aba é salva pelo nome).
      */}
      <Tab.Screen name="Início" component={HomeStack} />
      {/* Com 5 abas, a 360dp cada uma tem 72dp e "Ingredientes" (10/600, ~58dp) cabe;
          abaixo de 340dp volta a "Ingred.". */}
      <Tab.Screen name="Insumos" component={InsumosStack} options={{ tabBarLabel: !isDesktop && width < 340 ? 'Ingred.' : 'Ingredientes' }} />
      {/* UX audit 09/09 — rótulos de balcão; route names ficam (persistência/hrefs). */}
      <Tab.Screen name="Preparos" component={PreparosStack} options={{ tabBarLabel: !isDesktop ? 'Receitas' : 'Receitas base' }} />
      {/* 16/12/2026: no celular a aba some da barra (vai para o Mais); a rota fica para os links. */}
      <Tab.Screen name="Embalagens" component={EmbalagensStack} options={{ tabBarLabel: 'Embalagens', ...(!isDesktop ? { tabBarButton: () => null, tabBarItemStyle: { display: 'none' } } : {}) }} />
      <Tab.Screen name="Produtos" component={ProdutosStack} />
      {/* Sprint 1 Q3 — tabBarLabel "Ferramentas" sem renomear route name (quebraria persistência). */}
      {/* Sessão 28 — Em mobile volta para "Mais" para evitar truncamento de "Ferramentas". */}
      <Tab.Screen name="Mais" component={MaisStack} options={{ tabBarLabel: !isDesktop ? 'Mais' : 'Ferramentas' }} />
    </Tab.Navigator>
  );

  // Janela de assinatura (só leitura, pagamento vencido, tentativa de gravar):
  // uma instância só, fora das stacks.
  // + comemoração do 2º/3º produto (src/components/ComemoracaoProduto.js).
  const popupPagamento = (
    <>
      <AcessoAviso modo="popup" />
      <ComemoracaoProdutoHost navigation={rootNavigation} />
      {/* Tour 11 (F06b): "Margem em risco" depois de subir o preço de um ingrediente. */}
      <AvisoMargemHost navigation={rootNavigation} />
    </>
  );

  if (Platform.OS === 'web') {
    // UX audit 09/09: até o Tab.Navigator publicar seu estado no pai, WebHeader e
    // Sidebar não sabem qual aba está focada (fallback "Painel geral" com conteúdo
    // de outra aba após restaurar LAST_TAB_KEY). A aba inicial resolve o 1º frame.
    // Web re-check v3 (14, 15): no navegador a moldura fica SEMPRE montada (só
    // some no celular) para o Tab.Navigator não remontar ao cruzar 1024 px.
    return <WebLayout initialTab={initialTabName} moldura={isDesktop}>{tabNavigator}{popupPagamento}</WebLayout>;
  }

  return <>{tabNavigator}{popupPagamento}</>;
}

const AuthStack = createNativeStackNavigator();

function AuthNavigator({ initialRouteName = 'Login' }) {
  return (
    <AuthStack.Navigator initialRouteName={initialRouteName} screenOptions={{ headerShown: false }}>
      {/* Sessão 28.8 — Landing institucional vive em projeto Vercel separado
          (`precificai-site` em precificaiapp.com). O app abre direto em Login. */}
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
      <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <AuthStack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </AuthStack.Navigator>
  );
}

function AppContent({ navegacaoRestaurada = false, aoRotaInicialFora }) {
  const { user: userAtual } = useAuth() || {};
  const userIdAtual = userAtual?.id || null;
  const [initialRoute, setInitialRoute] = useState(null);
  const [savedTab, setSavedTab] = useState(null);
  // F1-J1-03: erro de resolução de rota (ex.: getSetupStatus falhou).
  // Quando setado, exibimos uma tela de erro com retry antes de navegar
  // para evitar deixar o usuário num app vazio sem feedback.
  const [routeError, setRouteError] = useState(null);
  // attempt count força re-execução do effect quando o usuário clica retry.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Auditoria Play 12/2026: depois do prazo de 5 s o app já abriu nas abas;
    // um ERRO que chega depois não pode trocar o app inteiro pela tela de erro.
    // Um resultado normal tardio continua sendo aplicado, como antes (ignorá-lo
    // por completo deixou a navegação travada num carregamento lento).
    let prazoEstourou = false;
    // C01/I01: conta nova na mesma abertura do app: a Home volta a poder abrir a Entrada.
    reiniciarEntradaConferida();
    setRouteError(null);
    setInitialRoute(null);
    const timeout = setTimeout(() => {
      if (cancelled) return;
      prazoEstourou = true;
      setInitialRoute('MainTabs');
    }, 5000);
    determineInitialRouteSafe().then(({ route, routeError: err }) => {
      if (cancelled) return;
      clearTimeout(timeout);
      // Se houve erro de DB/setup status, NÃO navega ainda — mostra retry
      // (só antes do prazo; depois dele o app já está aberto e segue).
      if (err) {
        if (!prazoEstourou) setRouteError(err);
        return;
      }
      setInitialRoute(route);
    }).catch((err) => {
      if (cancelled || prazoEstourou) return;
      clearTimeout(timeout);
      // Falha catastrófica: log + tela de erro.
      console.error('[AppContent.determineRoute]', err);
      setRouteError(err);
    });
    // Load last active tab
    // Sessão 28.X — restaurar screen interno do MaisStack para que refresh
    // em telas como /Configuracoes não caia em MaisMain. O valor é lido pelo
    // MaisStack via module-level var no momento do mount (initialRouteName).
    // 17/12/2026: só no navegador e só quando o app reabre JÁ na aba Mais
    // (F5 numa ferramenta). Antes, abrindo no Início, o 1º toque em "Mais"
    // reabria a última ferramenta (Financeiro/Delivery) em vez da lista.
    // Tour v6 (B8): no navegador o estado inteiro da navegação já voltou
    // (initialState do NavigationContainer); a aba/ferramenta salvas ficam
    // para o app instalado e para a 1ª abertura da aba do navegador.
    if (!navegacaoRestaurada) Promise.all([
      AsyncStorage.getItem(LAST_TAB_KEY).catch(() => null),
      AsyncStorage.getItem(LAST_MAIS_SCREEN_KEY).catch(() => null),
    ]).then(([raw, screen]) => {
      // Tour 14: só a MESMA conta e só no navegador (F5); o app instalado e
      // a troca de conta pelo link mágico abrem no Início.
      const tab = abaParaRestaurar(raw, userIdAtual, { web: Platform.OS === 'web', validas: VALID_TABS });
      if (tab) setSavedTab(tab);
      if (Platform.OS === 'web' && tab === 'Mais' && screen && RESTORABLE_MAIS_SCREENS.has(screen)) {
        __pendingMaisRestore = screen;
      }
    }).catch(() => {});
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [attempt]);

  // Tour v6 (B8): o F5 restaurou as abas, mas a abertura pede outro fluxo
  // (Entrada, "Seu negócio", tour): esse fluxo vence. Roda depois que a
  // pilha raiz montou (antes disso só existe a tela de abertura).
  const rotaForaAplicada = useRef(false);
  useEffect(() => {
    if (!navegacaoRestaurada || rotaForaAplicada.current) return;
    if (!initialRoute || initialRoute === 'MainTabs') return;
    rotaForaAplicada.current = true;
    aoRotaInicialFora?.(initialRoute);
  }, [initialRoute, navegacaoRestaurada, aoRotaInicialFora]);

  // F1-J1-03: tela de erro com retry. Substitui o "splash em branco" antigo
  // que aparecia quando getSetupStatus falhava silenciosamente.
  if (routeError) {
    return (
      <View onLayout={() => liberarSplash()} style={{
        flex: 1, backgroundColor: colors.background,
        justifyContent: 'center', alignItems: 'center', padding: 24,
      }}>
        <Icon name="alert-circle" size={36} color={colors.warning || colors.primary} />
        <Text style={{
          marginTop: 12, fontSize: 16, color: colors.text,
          textAlign: 'center', fontFamily: fontFamily.semiBold,
        }}>
          Não foi possível carregar seus dados
        </Text>
        <Text style={{
          marginTop: 6, fontSize: 13, color: colors.textSecondary,
          textAlign: 'center', maxWidth: 320, lineHeight: 18,
        }}>
          Verifique sua conexão e tente novamente. Se o problema continuar, fale com o suporte.
        </Text>
        <TouchableOpacity
          onPress={() => setAttempt(a => a + 1)}
          activeOpacity={0.8}
          style={{
            marginTop: 20, backgroundColor: colors.primary,
            paddingVertical: 10, paddingHorizontal: 24, borderRadius: 8,
          }}
          accessibilityRole="button"
          accessibilityLabel="Tentar novamente"
        >
          <Text style={{ color: '#fff', fontFamily: fontFamily.semiBold, fontSize: 14 }}>
            Tentar novamente
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!initialRoute) {
    // Tour 21 (rodada 22): conta nova por link mágico a frio ficava ~3,7 s
    // nesta tela bege vazia (parecia travado). Mesmo carregando neutro, sem
    // nada da conta.
    // Abertura (22/12/2026): a mesma cara da abertura nativa, que continua
    // por cima até a 1ª tela de verdade desenhar.
    return <TelaAbertura />;
  }

  // A Home (MainTabs) esconde a abertura sozinha quando desenha (com o cache
  // ou a carga). As outras rotas iniciais (Entrada, "Seu negócio", tour)
  // escondem quando o layout da pilha termina; a Entrada é carregada sob
  // demanda, por isso um respiro curto antes.
  const aoDesenharRaiz = initialRoute === 'MainTabs' ? undefined : () => liberarSplash({ atrasoMs: 120 });

  return (
    <View style={{ flex: 1 }} onLayout={aoDesenharRaiz}>
    <RootStack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
      {initialRoute === 'WelcomeTour' && (
        <RootStack.Screen name="WelcomeTour" component={WelcomeTourScreen} />
      )}
      {/* "Seu negócio" é a 1ª tela da conta nova (rodada 6): registrada sempre,
          porque o fluxo pode chegar nela vindo de outra rota inicial. */}
      {/* Tour v5 (#026): sem a barra verde; a tela desenha o topo igual ao da Entrada. */}
      <RootStack.Screen name="ProfileSetup" component={PerfilScreen} options={{ headerShown: false, title: 'Seu negócio' }} />
      {/* Auditoria Play 12/2026: "Configuração do app" (Início) navega para
          'Onboarding' — a rota agora existe sempre (antes faltava quando a rota
          inicial era 'Entrada', e o toque não fazia nada). */}
      <RootStack.Screen name="Onboarding" component={OnboardingScreen} options={comCabecalhoDaMarca({ title: 'Configuração inicial' })} />
      {/* 16/10/2026: vídeo de 1 min depois do perfil (substitui o Kit no setup). */}
      {/* Registrado sempre: a Home simples tem "Ver o vídeo de 1 minuto". */}
      <RootStack.Screen name="ComoFunciona" component={ComoFuncionaScreen} options={{ headerShown: false, title: 'Como funciona' }} />
      {/* Preço rápido: primeiro acesso e cartão da Home simples (16/10/2026). */}
      <RootStack.Screen name="PrecoRapido" component={PrecoRapidoScreen} options={{ headerShown: false, title: 'Seu preço em 30 segundos' }} />
      {/* Escada dos 3 preços: recompensa do 3º preço e atalho em "Mais" (17/10/2026). */}
      <RootStack.Screen name="TabelaPrecos" component={TabelaPrecosScreen} options={{ headerShown: false, title: 'Tabela de preços' }} />
      {/* Momento de valor logo depois do 1º Preço rápido salvo (19/10/2026). */}
      <RootStack.Screen name="PrimeiroPreco" component={PrimeiroPrecoScreen} options={{ headerShown: false, title: 'Preço salvo' }} />
      {/* Montar a receita tocando nos ingredientes, aberta pelo Preço rápido (21/10/2026). */}
      <RootStack.Screen name="MontarReceita" component={MontarReceitaScreen} options={{ headerShown: false, title: 'Montar a receita' }} />
      {/* Onboarding v2 (10/12/2026): conta nova ou vazia começa aqui; 2º/3º produto com { modo: 'proximo' }. */}
      <RootStack.Screen name="Entrada" component={EntradaScreen} options={{ headerShown: false, title: 'Seu primeiro preço' }} />
      {/* Importar nota fiscal com IA (10/12/2026): Ingredientes, Embalagens e a jornada. */}
      <RootStack.Screen name="ImportarNota" component={ImportarNotaScreen} options={{ headerShown: false, title: 'Importar nota' }} />
      <RootStack.Screen name="MainTabs" component={MainTabs} initialParams={{ initialTab: savedTab }} />
    </RootStack.Navigator>
    </View>
  );
}

const APP_NAME = 'Precificaí';

const linking = {
  // O esquema do app é `precificai` (app.json). `precificaiapp://` nunca casava.
  prefixes: ['https://app.precificaiapp.com', 'precificai://'],
  // A volta do login com Google (precificai://auth-callback?code=…) é lida
  // pelo WebBrowser.openAuthSessionAsync, não é uma tela.
  filter: (url) => !String(url || '').includes('auth-callback'),
  config: {
    screens: {
      Register: 'register',
      Login: 'login',
      ForgotPassword: 'forgot-password',
      ResetPassword: 'reset-password',
    },
  },
};

export default function AppNavigator() {
  const { user, loading, passwordRecovery } = useAuth();
  const navRef = useRef(null);
  const persistirWeb = Platform.OS === 'web' && !!user?.id && !passwordRecovery;
  // Lido uma vez por conta (o container remonta pelo `key` quando a conta muda).
  const estadoInicialWeb = React.useMemo(
    () => (persistirWeb ? lerNavegacaoDoNavegador(user.id) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id, persistirWeb],
  );
  const aoRotaInicialFora = useCallback((rota) => {
    try { navRef.current?.resetRoot({ index: 0, routes: [{ name: rota }] }); } catch {}
  }, []);

  // Volta do checkout do Asaas (callback.successUrl = /?assinatura=ok).
  //
  // Antes disto ninguém lia o parâmetro: a pessoa pagava, via o sucesso na
  // página do Asaas, esperava o redirecionamento e caía numa Home muda. O
  // plano até atualizava sozinho, mas em silêncio — nenhuma confirmação de que
  // os R$ 29,90 viraram alguma coisa.
  //
  // Forçamos o sync (não esperar o ciclo normal) e confirmamos na tela. Depois
  // limpamos o parâmetro, senão um F5 repete o aviso de um pagamento antigo.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !user) return undefined;
    if (parseAssinaturaRetorno(window.location.href) !== 'ok') return undefined;

    let cancelado = false;
    (async () => {
      try { await syncPlanFromServer(); } catch {}
      if (cancelado) return;
      showToast({
        message: 'Pagamento confirmado. Seu plano já está ativo.',
        icon: 'check-circle',
        durationMs: 6000,
      });
    })();

    const limpa = hrefSemParametroAssinatura(window.location.href);
    if (limpa) {
      try { window.history.replaceState(null, '', limpa); } catch {}
    }
    return () => { cancelado = true; };
  }, [user]);

  // Tour v7 (003): logado (fora da recuperação de senha), o endereço não fica
  // em "/login": o linking só existe nas rotas de entrada, então ninguém mais
  // atualizava a URL. replaceState (não push): o "voltar" não leva ao login.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!user?.id || passwordRecovery) return;
    const limpa = hrefSemRotaDeEntrada(window.location.href);
    if (limpa) {
      try { window.history.replaceState(window.history.state, '', limpa); } catch {}
    }
  }, [user?.id, passwordRecovery]);

  if (loading) {
    // Abertura (22/12/2026): era uma tela verde com spinner entre a abertura
    // e a 1ª tela. Agora é a mesma cara da abertura nativa (fica por baixo dela).
    return <TelaAbertura />;
  }

  // Sessão 28.9 — APP-01: durante recovery de senha, força AuthNavigator
  // (que tem ResetPassword), mesmo que o user esteja "logado" via sessão de recovery.
  // Sem isso, o app cairia em rotas autenticadas e a tela de redefinir senha
  // nunca apareceria pro usuário que clicou no link do email.
  const isAuthRoutes = !user || passwordRecovery;

  // Link de redefinir senha que cai na RAIZ (`/#access_token=…&type=recovery`)
  // em vez de `/reset-password` — acontece quando o e-mail é disparado pelo
  // painel do Supabase (usa o Site URL) ou por um cliente de e-mail que
  // reescreve o link. O caminho não casa com nenhuma rota e o AuthStack abria
  // em Login, com a sessão de recuperação valendo por baixo. Durante a
  // recuperação a tela inicial é sempre ResetPassword, sem depender da URL;
  // o `key` remonta o stack caso a intenção só seja detectada depois do mount.
  const recovering = !!passwordRecovery;

  return (
    <NavigationContainer
      ref={navRef}
      // Tour v6 (B8): F5 no navegador volta para a tela em que a pessoa estava
      // (padrão do React Navigation: initialState + onStateChange), só logada,
      // só a mesma conta, em sessionStorage. Ver utils/navegacaoPersistida.js.
      initialState={estadoInicialWeb}
      onStateChange={persistirWeb ? (st) => gravarNavegacaoNoNavegador(user.id, st) : undefined}
      // C01/I01: `key` pela conta. Outra conta entrando (com ou sem passar
      // pelo login) recomeça a navegação do zero, pela rota inicial calculada
      // para ela, em vez de herdar a aba/tela da sessão anterior (o container
      // guarda o estado e o reaproveitaria num navigator remontado).
      key={user?.id || 'sem-conta'}
      // Login/recuperação: a 1ª tela já está pronta → esconde a abertura nativa.
      onReady={isAuthRoutes ? () => liberarSplash() : undefined}
      linking={isAuthRoutes && !recovering ? linking : undefined}
      // UX walkthrough: sem formatter, o React Navigation usa `options.title ?? route.name`
      // e a aba do browser mostrava "HomeMain" após o voltar do header.
      documentTitle={{
        formatter: (options, route) => tituloDaAbaDoNavegador(options, route),
      }}
    >
      {isAuthRoutes
        ? <AuthNavigator key={recovering ? 'recovery' : 'auth'} initialRouteName={recovering ? 'ResetPassword' : 'Login'} />
        : <AppContent navegacaoRestaurada={!!estadoInicialWeb} aoRotaInicialFora={aoRotaInicialFora} />}
    </NavigationContainer>
  );
}
