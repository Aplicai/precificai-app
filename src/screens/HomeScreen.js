import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator, Modal, Image, Platform, TextInput, RefreshControl, Animated } from 'react-native';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../components/Icon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDatabase } from '../database/database';
import { useAuth } from '../contexts/AuthContext';
import { colors, spacing, fonts, fontFamily, borderRadius, typography, numeric, radius, compact } from '../utils/theme';
import { hitSlopPara } from '../utils/alvoToque';
import { aplicarForaDoFoco } from '../utils/foraDoFoco';
import { formatCurrency, formatPercent, converterParaBase, calcDespesasFixasPercentual, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, calcCMVPercentual, parseDecimalBR, formatNumberBR, formatMargem, aceitarDigitacaoPercentual } from '../utils/calculations';
import { calcSobraMes, calcLucroPorVenda, calcMinimoPorDia } from '../utils/breakeven';
import { reaisDeCem } from '../utils/relatorios';
import { CHAVE_CACHE_HOME, serializarCacheHome, lerCacheHome, usarCacheNaAbertura } from '../utils/cacheHome';
import { liberarSplash } from '../utils/splashApp';
import { anteciparTrilha } from '../services/trilha';
import { categoriaFixa } from '../utils/onboardingV2';
import { saudacaoHome, saudacaoPorHora, nomeParaSaudacao } from '../utils/saudacao';
import { montarStatusFinanceiro, publicarStatusFinanceiro, assinarStatusFinanceiro } from '../utils/financeiroStatus';
import { liberarAvisoInstalar } from '../utils/avisoInstalar';
import { askConsent } from '../utils/marketing';
import { mostrarInicioSimples, CHAVE_PAINEL_ESCOLHIDO } from '../utils/escadaPrecos';
import { resolverMargemMeta, isMargemBaixa, classificarMargem, textoStatusMargemBaixa } from '../utils/margemMeta';
import { avaliarIndicadores, indicadorEmAlerta, cmvPesaNoLucro, CMV_META_PADRAO } from '../utils/painelSaude';
import { sincronizarCustosPreparos } from '../services/cascadeRecalc';
import { getSetupStatus, soFaltamEtapasOpcionais } from '../utils/setupStatus';
import { deveAbrirEntradaNaHome } from '../utils/initialRoute';
import { acaoDaConferenciaEntrada, podeRodarCargaDeFundo } from '../utils/perfilSetup';
import { nomeNegocioSessao, guardarNomeNegocioSessao } from '../utils/nomeNegocioSessao';
import { dadoEhDaContaAtual } from '../utils/linkInicial';
import { rowsOrThrow, countOrThrow, isErrorResult } from '../database/dbResult';
import { SQL_RECEITA, juntarItensReceita } from '../database/leiturasReceita';
import { clearQueryCache } from '../database/supabaseDb';
import InfoTooltip from '../components/InfoTooltip';
import TutorialHomeCard from '../components/TutorialHomeCard';
import Jornada, { LinhaHome, anteciparJornada } from '../components/Jornada';
import Trilha from '../components/trilha/Trilha';
import { LARGURA_DESKTOP } from '../utils/layoutDesktop';
import PreciDica from '../components/preci/PreciDica';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import { falaPendencias } from '../utils/preciHome';
import { textoDoTopo, etapasConcluidas, deveFocarTrilha, chaveFocoDispensado, mascararReais } from '../utils/trilha';
import { useReduzirMovimento } from '../hooks/useReduzirMovimento';
import HomeInstallBanner from '../components/HomeInstallBanner';
import PlanoVencendoBanner from '../components/PlanoVencendoBanner';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useFeatureFlag from '../hooks/useFeatureFlag';
import useListDensity from '../hooks/useListDensity';
import useAvatar from '../hooks/useAvatar';
import TecladoNoModal from '../components/TecladoNoModal';
import Skeleton from '../components/Skeleton';
import { MSG_SEM_CONEXAO, PRAZO_AVISO_CARGA_MS, PRAZO_NOVA_TENTATIVA_MS, dadosOkHome, mensagemSemConexao, ehErroDeConexao } from '../utils/cargaSegura';
import { aoVoltarAoApp } from '../utils/aoVoltarAoApp';
import { subscribeDataChanged, notifyDataChanged } from '../utils/dataSync';
import { homeRecarregaAoMudar, releJornadaAoReconectar, resumoDesatualizado, TABELAS_QUE_MUDAM_A_HOME } from '../utils/recargaHome';
import { assinarEscritas, versaoEscritas } from '../database/frescorLeitura';
import { StatusBarDaTela } from '../components/TelaSemCabecalho';
import { mixDeCusto, vendasPorProduto } from '../utils/mixDeCusto';

const GAP = spacing.sm;

// Chaves AsyncStorage para metas configuráveis no Home (não estão no schema
// SQLite porque são preferências de UI, não regra de negócio compartilhada).
// Margem também espelha em `configuracao.lucro_desejado` (regra de negócio).
const PREF_CMV_META = '@pref:cmv_meta_pct';
const PREF_MARGEM_META = '@pref:margem_meta_pct';

// Range válido para metas — evita valores impossíveis (>100%) ou inúteis (<5%)
// que quebrariam fórmulas downstream (ex: pontoEquilibrio = totalFixas / (1 - cmv - var)
// com cmv > 1 dá denominador negativo).
const META_MIN = 5;
const META_MAX = 95;

// Meta em % como texto do campo: "15" ou "17,5" (uma casa, vírgula).
function textoMeta(pct) {
  const n = Math.round(Number(pct) * 10) / 10;
  return Number.isInteger(n) ? String(n) : formatNumberBR(n, 1);
}

function clampMeta(v) {
  const n = parseDecimalBR(v);
  if (!isFinite(n)) return null;
  if (n < META_MIN) return String(META_MIN);
  if (n > META_MAX) return String(META_MAX);
  return textoMeta(n);
}

function getGreeting() {
  return saudacaoPorHora(new Date().getHours());
}

/** 0.2 → "20%", 0.175 → "17,5%" (metas, sem os ",00" do formatPercent). */
function pctMeta(frac) {
  const v = Math.round((Number(frac) || 0) * 1000) / 10;
  return `${String(v).replace('.', ',')}%`;
}

/** Resumo das etapas de configuração (banner "Configuração do app"). */
function montarSetup(etapas) {
  const concluidas = etapas.filter(e => e.done).length;
  return {
    etapas, concluidas, total: etapas.length,
    completo: concluidas === etapas.length, progresso: concluidas / etapas.length,
    proximaEtapa: etapas.find(e => !e.done) || null,
    financeiroCompleto: !!etapas.find(e => e.key === 'financeiro')?.done,
    soFaltamOpcionais: soFaltamEtapasOpcionais(etapas),
  };
}

/**
 * Novo onboarding (10/12/2026): a Jornada (src/components/Jornada.js) é o
 * ÚNICO "o que fazer agora" da Home. Saíram InicioSimples, EscadaSimples,
 * OnboardingChecklist, MobileOnboardingOverlay e o "Como começar a precificar".
 */

const inicioStyles = StyleSheet.create({
  caixa: { maxWidth: 560, width: '100%', alignSelf: 'center', paddingTop: spacing.md },
  // Computador (revisão desktop 23/12/2026): uma coluna só, a trilha na mesma
  // largura do resumo, atalhos e produtos (antes 560 × 880, desalinhado).
  caixaDesktop: { maxWidth: '100%' },
  ola: { fontSize: 20, lineHeight: 26, fontFamily: fontFamily.bold, color: colors.text, marginBottom: spacing.md },
  video: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.md },
  manualTexto: { color: colors.textSecondary, fontSize: fonts.small, fontFamily: fontFamily.medium, textDecorationLine: 'underline' },
  trilhaSub: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.medium, color: colors.textSecondary, marginTop: -spacing.sm, marginBottom: spacing.sm },
});

export default function HomeScreen({ navigation, route }) {
  const { user } = useAuth() || {};
  // Tour v5 (102): a Entrada manda { abrirTrilha: true } depois do 1º preço.
  // A trilha inteira abre uma vez, com a Precí explicando os próximos passos.
  const [abrirTrilhaK, setAbrirTrilhaK] = useState(null);
  const pedidoTrilha = route?.params?.abrirTrilha;
  useEffect(() => {
    if (!pedidoTrilha) return;
    setAbrirTrilhaK(Date.now());
    try { navigation.setParams({ abrirTrilha: undefined }); } catch (_) {}
  }, [pedidoTrilha, route?.params?.k, navigation]);
  // Foto do Perfil no topo (store compartilhado com PerfilScreen).
  const avatarUri = useAvatar(user?.id);
  // URI que falhou ao carregar (arquivo apagado etc.) → mostra a inicial.
  const [avatarFalhou, setAvatarFalhou] = useState(null);
  const { isDesktop, isMobile, width } = useResponsiveLayout();
  // Quem não respondeu o aviso de cookies no cadastro vê de novo aqui (some ao
  // responder). No celular fica acima da barra de abas.
  useEffect(() => {
    if (Platform.OS === 'web') askConsent({ bottom: isDesktop ? 8 : 80 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Conta nova que caiu aqui (rota inicial pelo prazo, sessão antiga): abre a
  // abertura do onboarding, uma vez por sessão (rodada 3, 17/12/2026).
  // Tour 15 (rodada 16): sem internet a conferência fica "desconhecida" e é
  // refeita depois de cada carga boa (ver loadAll): a conta nova aberta
  // offline vai para "Seu negócio" quando a conexão volta.
  const homeScrollRef = useRef(null); // Tour v8: a trilha rola até a parada da vez no app
  const vivoRef = useRef(true);
  useEffect(() => () => { vivoRef.current = false; }, []);
  // Tour 17 (rodada 18): a 1ª conferência fica guardada; as cargas de fundo
  // (Jornada antecipada, sincronização das receitas base) esperam por ela e
  // não rodam quando a Home vai abrir "Seu negócio"/Entrada por cima.
  const conferenciaRef = useRef(null);
  const conferirEntrada = () => {
    const p = deveAbrirEntradaNaHome().then((rota) => {
      const acao = vivoRef.current ? acaoDaConferenciaEntrada(rota) : null;
      if (!acao) return false;
      try {
        if (acao.tipo === 'reset') {
          // Tour 16 (rodada 17): "Seu negócio" vira a raiz (sem ‹, sem Home vazia atrás).
          let raiz = navigation;
          while (raiz.getParent && raiz.getParent()) raiz = raiz.getParent();
          raiz.dispatch(CommonActions.reset({ index: acao.index, routes: acao.routes }));
        } else navigation.navigate(acao.name);
      } catch (_) { /* rota indisponível */ }
      return true;
    }).catch(() => false);
    if (!conferenciaRef.current) conferenciaRef.current = p;
    return p;
  };
  useEffect(() => {
    conferirEntrada();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Sessão polish — KPIs estouravam em 320pt por causa de minWidth: 150.
  // ≤360pt: 1 coluna (100%); demais mobile: 2 colunas (48%); desktop usa kpiCardDesktop.
  const kpiCardWidth = width <= 360 ? '100%' : '48%';
  // Sessão 28.6 — densidade aplicada em cards e títulos da Home
  const { isCompact, cardPadding, sectionGap } = useListDensity();
  const [loading, setLoading] = useState(true);
  const [d, setD] = useState({
    listaProdutos: [],
    totalInsumos: 0, totalEmbalagens: 0, totalPreparos: 0, totalProdutos: 0,
    margemMedia: 0, custoTotal: 0, impactoDelivery: 0, resultadoFinanceiro: 0, sobraSoFixas: true, temSalario: false,
    produtosMargBaixa: [], produtosSemPreco: [], prodsComPreco: 0,
    // Meta de margem = lucro_desejado do Financeiro (src/utils/margemMeta.js).
    margemMeta: resolverMargemMeta(null),
    cmvPercent: 0, pontoEquilibrio: 0, fatMedio: 0,
    insights: [],
    // APP-43 — vendas por canal (vem da configuracao)
    vendasMesBalcao: 0, vendasMesDelivery: 0,
    // APP-44 — modo compacto dos gráficos (default ON)
  });
  // APP-42 — filtro do painel: 'geral' | 'balcao' | 'delivery'
  // Sessão 28.48: state canalView removido — user pediu só visão Geral.
  // APP-44 — modo compacto pra gráficos / "ver detalhe"
  const [graficosExpandidos, setGraficosExpandidos] = useState(false);
  const [alertas, setAlertas] = useState([]);
  const [finStatus, setFinStatus] = useState(null);
  const [setupStatus, setSetupStatus] = useState(null);
  const [showNotif, setShowNotif] = useState(false);
  const [showCmvMeta, setShowCmvMeta] = useState(false);
  const [cmvMetaValue, setCmvMetaValue] = useState('35');
  const [showMargemMeta, setShowMargemMeta] = useState(false);
  const showMargemMetaRef = useRef(false);
  showMargemMetaRef.current = showMargemMeta;
  const loadSeqRef = useRef(0);
  // C18 (tour 9): seq do último load APLICADO. Antes só o load mais novo tirava
  // o esqueleto: cada recarga disparada no meio da 1ª (foco de novo, sincronização
  // das receitas base) empurrava o fim do carregamento (~12 s na conta do cardápio).
  // Agora qualquer load mais novo que o último aplicado entra; um antigo nunca
  // sobrescreve um mais novo.
  const aplicadoSeqRef = useRef(0);
  const [margemMetaValue, setMargemMetaValue] = useState('15');
  const [loadError, setLoadError] = useState(null);
  // Tour 12 (H10i): "Tentar de novo" limpava o erro na hora e, enquanto a nova
  // carga não voltava (servidor fora), a Home desenhava a de CONTA VAZIA com os
  // totais zerados do estado inicial. Agora: o erro só sai quando uma carga dá
  // certo, e nada de "conta nova" é decidido sem uma carga boa (carregouOk).
  // O último conteúdo bom continua na tela.
  const [carregouOk, setCarregouOk] = useState(false);
  // Tour v5 (prints 239/312): depois de mudar o Financeiro o "Seu negócio no
  // mês" ficava com os números velhos. Versão das gravações (concluídas) nas
  // tabelas que mudam a Home: a carga guarda a versão de quando começou; se
  // algo foi gravado depois, ou se a tela veio da Home guardada no aparelho,
  // o cartão diz "Atualizando…" até a carga nova chegar.
  const [versaoEscritasAtual, setVersaoEscritasAtual] = useState(() => versaoEscritas(TABELAS_QUE_MUDAM_A_HOME));
  const [versaoAplicada, setVersaoAplicada] = useState(() => versaoEscritas(TABELAS_QUE_MUDAM_A_HOME));
  const [veioDoCache, setVeioDoCache] = useState(false);
  // Tour 14: última Home boa desta conta (AsyncStorage), usada só quando a
  // carga falha (abrir o app sem internet). Ver src/utils/cacheHome.js.
  const userIdRef = useRef(user?.id || null);
  userIdRef.current = user?.id || null;
  const nomeNegocioRef = useRef('');
  const ultimaCargaRef = useRef(null);
  function guardarCacheHome(payload) {
    ultimaCargaRef.current = payload;
    const raw = serializarCacheHome(userIdRef.current, { ...payload, nomeNegocio: nomeNegocioRef.current });
    if (raw) AsyncStorage.setItem(CHAVE_CACHE_HOME, raw).catch(() => {});
  }
  async function usarCacheHomeSeVazio(seq) {
    // Já tem uma carga boa nesta abertura: ela continua na tela.
    if (aplicadoSeqRef.current > 0) return;
    let p = null;
    try { p = lerCacheHome(await AsyncStorage.getItem(CHAVE_CACHE_HOME), userIdRef.current); } catch (_) { p = null; }
    if (!p || !p.d || aplicadoSeqRef.current > 0 || seq !== loadSeqRef.current) return;
    aplicarCacheHome(p);
  }
  // Última Home boa desta conta na tela (cache). Como a de uma carga boa
  // (carregouOk), porque veio de uma: o mesmo que já valia sem internet.
  function aplicarCacheHome(p) {
    setD((prev) => ({ ...prev, ...p.d }));
    if (p.finStatus) setFinStatus(p.finStatus);
    if (p.setupStatus) setSetupStatus(p.setupStatus);
    if (Array.isArray(p.alertas)) setAlertas(p.alertas);
    setEscolheuPainel(!!p.escolheuPainel);
    if (p.nomeNegocio) setNomeNegocio((atual) => atual || p.nomeNegocio);
    setVeioDoCache(true);
    setCarregouOk(true);
    setLoading(false);
  }
  const [tentando, setTentando] = useState(false);
  // Escada dos 3 preços: tocou em "Ver painel completo" antes do 3º preço.
  const [escolheuPainel, setEscolheuPainel] = useState(false);
  // Trilha da Home (22/12/2026): o topo diz "Sua trilha, etapa X de 6".
  const [topoTrilha, setTopoTrilha] = useState('');
  // UX 1.0.1 (foco na trilha): etapas feitas, para escurecer o resto da Home.
  const [etapasFeitas, setEtapasFeitas] = useState(null);
  const aoMudarTrilha = useCallback((t) => { setTopoTrilha(textoDoTopo(t)); setEtapasFeitas(etapasConcluidas(t)); }, []);
  // Quem está começando (< 3 etapas) vê só a trilha em destaque; o resto fica
  // a 35%, sem toque, até "Ver tudo" (guardado por conta). Começa como
  // dispensado até ler o AsyncStorage (sem escurecer e clarear à toa);
  // leitura com erro = não dispensado.
  const [focoDispensado, setFocoDispensado] = useState(true);
  useEffect(() => {
    let vivo = true;
    setFocoDispensado(true);
    AsyncStorage.getItem(chaveFocoDispensado(user?.id))
      .then((v) => { if (vivo) setFocoDispensado(v === '1'); })
      .catch(() => { if (vivo) setFocoDispensado(false); });
    return () => { vivo = false; };
  }, [user?.id]);
  const dispensarFoco = useCallback(() => {
    setFocoDispensado(true);
    AsyncStorage.setItem(chaveFocoDispensado(userIdRef.current), '1').catch(() => {});
  }, []);
  const reduzirMovimento = useReduzirMovimento();
  // Só depois dos números carregados (prodsComPreco começa em 0 e acenderia
  // o foco numa conta antiga até a leitura terminar).
  const focoAtivo = !loadError && dadosOkHome({ loading, carregouOk }) && deveFocarTrilha({
    etapasConcluidas: etapasFeitas, focoDispensado, prodsComPreco: d.prodsComPreco,
    contaCriadaEm: user?.created_at,
  });
  const opacidadeForaDoFoco = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const alvo = focoAtivo ? OPACIDADE_FORA_DO_FOCO : 1;
    if (reduzirMovimento) { opacidadeForaDoFoco.setValue(alvo); return undefined; }
    const a = Animated.timing(opacidadeForaDoFoco, { toValue: alvo, duration: 200, useNativeDriver: Platform.OS !== 'web' });
    a.start();
    return () => a.stop();
  }, [focoAtivo, reduzirMovimento, opacidadeForaDoFoco]);
  // "Ver mais números": painel completo (saúde da precificação e análises), fechado por padrão.
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  // Sessão 26 — flags escondem etapas/CTAs de Delivery e BCG até user habilitar
  const [usaDelivery] = useFeatureFlag('usa_delivery');
  const [analiseAvancada] = useFeatureFlag('modo_avancado_analise');

  // Hidrata a meta de CMV persistida (P1: antes o "Aplicar" do CMV era no-op).
  // A meta de margem NÃO vem mais daqui: a fonte é `configuracao.lucro_desejado`
  // (loadAll). O AsyncStorage dela podia ficar em 15% com o Financeiro em 20%.
  useEffect(() => {
    (async () => {
      try {
        const cmv = await AsyncStorage.getItem(PREF_CMV_META);
        if (cmv) setCmvMetaValue(cmv);
      } catch {}
    })();
  }, []);

  // Status do Financeiro salvo em outra tela chega aqui na hora: antes a Home
  // mostrava o card antigo "Configuração pendente" por alguns segundos, até o
  // loadAll (pesado) terminar.
  useEffect(() => assinarStatusFinanceiro((s) => {
    setFinStatus(s);
    setSetupStatus(prev => (prev ? montarSetup(prev.etapas.map(e => (
      e.key === 'financeiro' ? { ...e, done: !!s.completo, progresso: s.progresso } : e
    ))) : prev));
  }), []);

  // Receitas base: Home, Delivery, Ranking, simuladores e relatórios leem o
  // custo GRAVADO em `preparos`. Uma vez por montagem, em segundo plano,
  // regrava os que divergem dos preços atuais e recarrega se algo mudou.
  const syncPreparosFeitoRef = useRef(false);

  useFocusEffect(useCallback(() => {
    // Tour 11 (velocidade): sem o getFinanceiroStatus aqui — eram 4 leituras
    // a mais disputando a rede com a carga da Home, e o loadAll já calcula e
    // publica o mesmo status (publicarStatusFinanceiro) com as linhas que lê.
    const primeiraCarga = loadAll();
    if (!syncPreparosFeitoRef.current) {
      syncPreparosFeitoRef.current = true;
      // Tour 16 (rodada 17): "Seu próximo passo" chegava depois da Home (a
      // Jornada só começava a ler ao montar, quando a Home terminava). Na
      // abertura a leitura dela sai junto com a da Home e a Jornada a pega ao
      // montar. Só na 1ª vez: nas outras a Jornada já está na tela e lê sozinha.
      // Tour 17 (rodada 18): conta nova (a Home abre "Seu negócio"/Entrada por
      // cima) não antecipa nada: essas leituras e a sincronização abaixo
      // disputavam a rede com "Seu negócio" e com o "Montando seu preço".
      // Com onboarding_done a leitura sai na hora (não espera a conferência).
      const conferenciaP = conferenciaRef.current || conferirEntrada();
      const jornadaP = AsyncStorage.getItem('onboarding_done').catch(() => null)
        .then((feito) => (feito === 'true' ? false : conferenciaP))
        .then((vaiAbrir) => {
          if (vaiAbrir || !vivoRef.current) return null;
          // Abertura (22/12/2026): a leitura da trilha também sai junto com a
          // da Home (antes só começava quando a Home saía do esqueleto e a
          // Trilha montava). Mesma regra: conta nova indo para a Entrada não lê.
          anteciparTrilha(userIdRef.current, getDatabase);
          return anteciparJornada(userIdRef.current);
        });
      // Lentidão da Home (17/12/2026): a sincronização baixa as tabelas
      // inteiras de receitas base e ingredientes e disputava a rede com a 1ª
      // carga. Agora roda DEPOIS dela, em segundo plano.
      // Rodada 17: e depois da Jornada também (6 tabelas inteiras disputavam
      // a rede com o "Seu próximo passo").
      (async () => {
        await primeiraCarga;
        await Promise.resolve(jornadaP).catch(() => null);
        const vaiAbrir = await conferenciaP;
        let focada = true;
        try { focada = navigation.isFocused ? navigation.isFocused() : true; } catch (_) { focada = true; }
        if (!podeRodarCargaDeFundo({ vivo: vivoRef.current, focada, abreOnboarding: vaiAbrir })) {
          // Volta a valer no próximo foco da Home (depois do onboarding).
          syncPreparosFeitoRef.current = false;
          return;
        }
        const custos = await sincronizarCustosPreparos(await getDatabase());
        if (custos && custos.alterados > 0) loadAll();
      })().catch(() => { /* custo gravado continua valendo */ });
    }
  }, []));

  // Nome do negócio para a saudação da Home simples (início).
  // Tour 16 (rodada 17): começa com o nome já conhecido nesta abertura ("Seu
  // negócio" acabou de gravar) ou com o da última Home guardada desta conta.
  const [nomeNegocio, setNomeNegocio] = useState(() => nomeNegocioSessao(user?.id));
  // Abertura do app (22/12/2026): a última Home boa DESTA conta aparece na
  // hora (antes: esqueleto até as 13 leituras do loadAll voltarem) e a carga
  // nova troca sem aviso. Nunca passa por cima de uma carga desta abertura
  // (usarCacheNaAbertura); a conferência da Entrada e os fluxos de conta nova
  // não dependem destes números.
  const [cacheLido, setCacheLido] = useState(false);
  useEffect(() => {
    const dono = userIdRef.current;
    AsyncStorage.getItem(CHAVE_CACHE_HOME).then((raw) => {
      // Tour 20 (rodada 21): só com a conta logada ainda igual à dona do cache.
      if (!vivoRef.current) return;
      if (!dadoEhDaContaAtual(dono, userIdRef.current)) return;
      const p = lerCacheHome(raw, dono);
      if (p && p.nomeNegocio && !nomeNegocioRef.current) setNomeNegocio((atual) => atual || p.nomeNegocio);
      if (usarCacheNaAbertura(p, aplicadoSeqRef.current)) aplicarCacheHome(p);
    }).catch(() => {}).finally(() => { if (vivoRef.current) setCacheLido(true); });
  }, []);
  // A abertura nativa sai quando a Home desenhou (com o cache ou com a carga);
  // sem cache (1ª abertura no aparelho), quando o esqueleto está pronto.
  useEffect(() => {
    if (!loading || cacheLido) liberarSplash();
  }, [loading, cacheLido]);
  // Olho do resumo (padrão de banco): esconde os valores; lembra a escolha.
  const [ocultarValores, setOcultarValores] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem('home_ocultar_valores').then((v) => { if (v === '1') setOcultarValores(true); }).catch(() => {});
  }, []);
  const alternarValores = () => setOcultarValores((v) => {
    AsyncStorage.setItem('home_ocultar_valores', v ? '0' : '1').catch(() => {});
    return !v;
  });
  useFocusEffect(useCallback(() => {
    let vivo = true;
    const dono = userIdRef.current;
    (async () => {
      try {
        const db = await getDatabase();
        // Mesma leitura da Jornada (missoesDerivadas): as duas viram uma ida ao servidor.
        const rows = await db.getAllAsync('SELECT nome_negocio, telefone FROM perfil LIMIT 1');
        // Tour 12 (H10i): leitura com erro não apaga o nome que já estava na tela.
        // Tour 20 (rodada 21): leitura de outra conta (troca no meio) não vale.
        if (vivo && dadoEhDaContaAtual(dono, userIdRef.current) && Array.isArray(rows) && !isErrorResult(rows)) {
          const nome = (rows[0]?.nome_negocio || '').trim();
          setNomeNegocio(nome);
          nomeNegocioRef.current = nome;
          guardarNomeNegocioSessao(userIdRef.current, nome);
          if (ultimaCargaRef.current) guardarCacheHome(ultimaCargaRef.current);
        }
      } catch (_) { /* saudação genérica */ }
    })();
    return () => { vivo = false; };
  }, []));

  // Tour 15 (rodada 16): sem conexão (com ou sem a última Home guardada na
  // tela), tenta de novo sozinha: a cada 15 s, quando o navegador volta a
  // ficar online e quando o app volta para a frente. Assim que uma carga dá
  // certo, a conferência da Entrada roda de novo (conta nova → "Seu negócio").
  const semConexao = !!loadError;
  const loadAllRef = useRef(null);
  loadAllRef.current = loadAll;
  // Tour 19 (rodada 20): mudança gravada com a Home na tela (a gravação de
  // saída do produto termina depois do foco): relê, juntando avisos seguidos.
  useEffect(() => {
    let t = null;
    const agendar = (tabela) => {
      let focada = false;
      try { focada = navigation.isFocused ? navigation.isFocused() : false; } catch (_) { focada = false; }
      if (!homeRecarregaAoMudar(tabela, { focada })) return;
      if (t) clearTimeout(t);
      t = setTimeout(() => { t = null; if (vivoRef.current) { try { loadAllRef.current && loadAllRef.current(); } catch (_) {} } }, 250);
    };
    const sair = subscribeDataChanged((tabela) => { agendar(tabela); });
    // Tour v5: gravação CONCLUÍDA no banco (o Financeiro não avisa o dataSync;
    // a gravação de saída dele termina depois que a Home já releu).
    const sairEscritas = assinarEscritas((tabela) => {
      if (!TABELAS_QUE_MUDAM_A_HOME.includes(tabela)) return;
      if (vivoRef.current) setVersaoEscritasAtual(versaoEscritas(TABELAS_QUE_MUDAM_A_HOME));
      agendar(tabela);
    });
    return () => { if (t) clearTimeout(t); sair(); sairEscritas(); };
  }, [navigation]);
  // Tour 20 (rodada 21): voltou a conexão com a Home na tela → relê a Jornada
  // ("Seu próximo passo" sumia até a próxima visita).
  const semConexaoAntesRef = useRef(semConexao);
  useEffect(() => {
    const antes = semConexaoAntesRef.current;
    semConexaoAntesRef.current = semConexao;
    let focada = false;
    try { focada = navigation.isFocused ? navigation.isFocused() : false; } catch (_) { focada = false; }
    if (releJornadaAoReconectar({ semConexaoAntes: antes, semConexaoAgora: semConexao, focada })) {
      try { notifyDataChanged('jornada_missoes'); } catch (_) {}
    }
  }, [semConexao]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!semConexao) return undefined;
    const tentar = () => { try { loadAllRef.current && loadAllRef.current(); } catch (_) {} };
    const t = setInterval(tentar, PRAZO_NOVA_TENTATIVA_MS);
    const pararApp = aoVoltarAoApp(tentar);
    let pararWeb = () => {};
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', tentar);
      pararWeb = () => window.removeEventListener('online', tentar);
    }
    return () => { clearInterval(t); pararApp(); pararWeb(); };
  }, [semConexao]);

  async function handleRefresh() {
    // Puxar para atualizar = ler de novo do servidor (o cache de 45 s pode ter
    // o que mudou em outro aparelho).
    try { clearQueryCache(); } catch (_) {}
    setRefreshing(true);
    try { await loadAll(); } finally { setRefreshing(false); }
  }

  async function loadAll() {
    // Foco + recarga pós-sincronização podem rodar juntos: só o load mais
    // novo aplica resultado (um load antigo terminando depois traria custos velhos).
    const seq = ++loadSeqRef.current;
    const versaoInicio = versaoEscritas(TABELAS_QUE_MUDAM_A_HOME);
    // Tour 12 (H10g): esqueleto por mais de ~10 s = servidor fora ou muito
    // lento. Mostra o aviso de conexão (com "Tentar de novo") sem cancelar a carga.
    const avisoDemora = setTimeout(() => {
      if (seq === loadSeqRef.current && aplicadoSeqRef.current < seq) {
        setLoadError(MSG_SEM_CONEXAO);
        usarCacheHomeSeVazio(seq);
      }
    }, PRAZO_AVISO_CARGA_MS);
    try {
      const db = await getDatabase();

      // Load ALL data in a single parallel batch.
      // Audit perf: contadores usam COUNT(*) (head request) em vez de baixar a
      // tabela inteira só p/ `.length` — com 2.400 insumos isso era MBs por load.
      // UX 1.0.1 (24/12/2026): itens de receita com o MESMO SQL de Produtos
      // (SQL_RECEITA) — mesma chave do cache do supabaseDb, então ir do Início
      // para Produtos (e voltar) reaproveita as 6 leituras. A junção é em memória.
      const [insumosN, embsN, prepsN, prodsR, delProdsN, combosN, fixas, variaveis, fat, rIngs, rMps, rEmbsItens, rEmbs, rPrepsItens, rPreps, configs, vendasRows] = await Promise.all([
        countOrThrow(db, 'SELECT COUNT(*) as n FROM materias_primas'),
        countOrThrow(db, 'SELECT COUNT(*) as n FROM embalagens'),
        countOrThrow(db, 'SELECT COUNT(*) as n FROM preparos'),
        db.getAllAsync('SELECT * FROM produtos'),
        countOrThrow(db, 'SELECT COUNT(*) as n FROM delivery_produtos'),
        countOrThrow(db, 'SELECT COUNT(*) as n FROM delivery_combos'),
        db.getAllAsync('SELECT * FROM despesas_fixas'),
        db.getAllAsync('SELECT * FROM despesas_variaveis'),
        db.getAllAsync('SELECT * FROM faturamento_mensal'),
        db.getAllAsync(SQL_RECEITA.ingredientes),
        db.getAllAsync(SQL_RECEITA.materias),
        db.getAllAsync(SQL_RECEITA.embalagensItens),
        db.getAllAsync(SQL_RECEITA.embalagens),
        db.getAllAsync(SQL_RECEITA.preparosItens),
        db.getAllAsync(SQL_RECEITA.preparos),
        db.getAllAsync('SELECT * FROM configuracao'),
        // Tour v5b: pesa a média de custo pelo que cada produto vendeu (mixDeCusto).
        // Sem vendas ou erro de leitura: cai na conta do cardápio (nunca quebra a Home).
        Promise.resolve(db.getAllAsync('SELECT produto_id, quantidade FROM vendas')).catch(() => []),
      ]);
      // Falha de leitura vira erro (banner "Tentar de novo"), nunca "conta vazia".
      [prodsR, fixas, variaveis, fat, rIngs, rMps, rEmbsItens, rEmbs, rPrepsItens, rPreps, configs].forEach(rowsOrThrow);
      const { ingredientes: allProdIngs, embalagens: allProdEmbs, preparos: allProdPreps } = juntarItensReceita({
        ingredientes: rIngs, materias: rMps, embalagensItens: rEmbsItens, embalagens: rEmbs, preparosItens: rPrepsItens, preparos: rPreps,
      });
      // Compute financeiro + setup status inline (avoid separate queries)
      const config = configs?.[0];
      const lucroOk = config != null && config.lucro_desejado > 0;
      const faturamentoOk = fat.filter(f => f.valor > 0).length >= 1;
      const fixasOk = fixas.length > 0;
      const variaveisOk = variaveis.length > 0;
      // Regra única (financeiroStatus.js): completo = margem + faturamento +
      // custos do mês + custos por venda (todos obrigatórios desde 14/10/2026).
      const status = montarStatusFinanceiro({ lucroOk, faturamentoOk, fixasOk, variaveisOk });
      const finCompleto = status.completo;
      setFinStatus(status);
      publicarStatusFinanceiro(status); // mantém o banner global em dia

      const deliveryOk = delProdsN > 0 || combosN > 0;
      const setupEtapas = [
        { key: 'financeiro', label: 'Financeiro', icon: 'dollar-sign', desc: 'Margem, quanto vende por mês e seus custos', done: finCompleto, obrigatoria: true, tab: 'Financeiro', progresso: status.progresso },
        { key: 'insumos', label: 'Ingredientes', icon: 'shopping-bag', desc: 'Cadastre seus ingredientes', done: insumosN > 0, tab: 'Insumos', count: insumosN },
        // UX audit 09/09 (Fase B, item 16): `opcional: true` = não segura o
        // banner "Configuração do app" sozinha (ver soFaltamEtapasOpcionais).
        { key: 'embalagens', label: 'Embalagens', icon: 'package', desc: 'Cadastre embalagens', done: embsN > 0, opcional: true, tab: 'Embalagens', count: embsN },
        { key: 'preparos', label: 'Receitas base', icon: 'layers', desc: 'Cadastre receitas base', done: prepsN > 0, opcional: true, tab: 'Preparos', count: prepsN },
        { key: 'produtos', label: 'Produtos', icon: 'box', desc: 'Monte fichas técnicas', done: prodsR.length > 0, tab: 'Produtos', count: prodsR.length },
        // Sessão 26 — etapa de Delivery só aparece se user marcou que faz delivery
        ...(usaDelivery ? [{ key: 'delivery', label: 'Delivery', icon: 'truck', desc: 'Configure delivery', done: deliveryOk, opcional: true, tab: 'Delivery', count: delProdsN + combosN }] : []),
      ];
      const setupObj = montarSetup(setupEtapas);
      setSetupStatus(setupObj);

      const totalInsumos = insumosN;
      const totalEmbalagens = embsN;
      const totalPreparos = prepsN;
      const totalProdutos = prodsR.length;
      const impactoDelivery = delProdsN + combosN;

      const totalFixas = fixas.reduce((a, x) => a + (x.valor || 0), 0);
      const totalVar = variaveis.reduce((a, x) => a + (x.percentual || 0), 0);
      const mesesComFat = fat.filter(f => f.valor > 0);
      const fatMedio = mesesComFat.length > 0 ? mesesComFat.reduce((a, f) => a + f.valor, 0) / mesesComFat.length : 0;
      const dfPerc = calcDespesasFixasPercentual(totalFixas, fatMedio);
      // Perdas (margem_seguranca): o preço paga custo × (1 + perdas); o lucro
      // também tira. Mesma conta da tela do resultado da Entrada.
      const perdasPerc = Math.max(0, Number(config?.margem_seguranca) || 0);
      const temSalario = fixas.some((f) => (f.valor || 0) > 0 && categoriaFixa(f.descricao) === 'salario');
      const lucroDe = (preco, custo) => calcLucroPorVenda({ preco, custo, fixasPerc: dfPerc, variaveisPerc: totalVar, perdasPerc });
      // Meta única de margem (src/utils/margemMeta.js): "margem baixa", "Carteira
      // saudável" e o card "Quanto sobra por venda" usam o mesmo corte.
      const margemMeta = resolverMargemMeta(config?.lucro_desejado);
      const metaTxt = pctMeta(margemMeta);

      // Build lookup maps for O(1) access
      const ingsByProd = {};
      allProdIngs.forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
      const embsByProd = {};
      allProdEmbs.forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });
      const prepsByProd = {};
      allProdPreps.forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });

      let somaMargens = 0, somaCustos = 0, somaPrecos = 0, prodsComPreco = 0;
      const produtosMargBaixa = [];
      const produtosSemPreco = [];
      const itensMix = []; // custo e preço de cada produto com receita e preço (mixDeCusto)
      const listaProdutos = []; // "Seus produtos" da Home: preço e lucro por venda

      for (const p of prodsR) {
        const ings = ingsByProd[p.id] || [];
        const custoIng = ings.reduce((a, i) => {
          return a + calcCustoIngrediente(i.preco_por_kg || 0, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida);
        }, 0);
        const embs = embsByProd[p.id] || [];
        const custoEmb = embs.reduce((a, e) => a + (e.preco_unitario || 0) * e.quantidade_utilizada, 0);
        const prepsQ = prepsByProd[p.id] || [];
        const custoPr = prepsQ.reduce((a, pp) => {
          return a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g');
        }, 0);

        const custoUnit = (custoIng + custoPr + custoEmb) / getDivisorRendimento(p);
        // Produto sem receita (veio do cardápio, ainda sem ingrediente): custo 0
        // inflaria a margem média e o CMV. Fica fora até ganhar a receita.
        if (!ings.length && !embs.length && !prepsQ.length) continue;

        if (p.preco_venda > 0) {
          // AUDITORIA QA: só produtos COM preço entram no CMV Médio. Antes
          // somaCustos somava TODOS os produtos mas somaPrecos só os com preço,
          // então produtos a R$0 (típico do Kit) inflavam o CMV (ex.: 244%).
          somaCustos += custoUnit;
          somaPrecos += p.preco_venda;
          itensMix.push({ id: p.id, nome: p.nome, custo: custoUnit, preco: p.preco_venda });
          // Lucro da venda com TUDO tirado (ingredientes, embalagem, perdas,
          // salário e contas, taxas): breakeven.calcLucroPorVenda.
          const { lucro, margem, margemParaMeta } = lucroDe(p.preco_venda, custoUnit);
          somaMargens += margem;
          prodsComPreco++;
          if (isMargemBaixa(margemParaMeta, margemMeta)) produtosMargBaixa.push({ id: p.id, nome: p.nome, margem });
          listaProdutos.push({ id: p.id, nome: p.nome, preco: p.preco_venda, lucro, margem });
        } else {
          produtosSemPreco.push(p.nome);
        }
      }

      const margemMedia = prodsComPreco > 0 ? somaMargens / prodsComPreco : 0;
      // Tour v5b (print 047): média de custo pesada pelas vendas; sem vendas,
      // produto que custa mais que o preço não arrasta a média (utils/mixDeCusto).
      // Auditoria diff v5 (B3): [] do wrapper pode ser ERRO. Não derruba a
      // Home (vendas é opcional), mas registra e cai explícito no "sem vendas".
      if (isErrorResult(vendasRows)) console.warn('[HomeScreen.loadAll] leitura de vendas falhou; média sem pesos de venda');
      const mix = mixDeCusto(itensMix, vendasPorProduto(isErrorResult(vendasRows) ? [] : vendasRows));
      const cmvPercent = mix.perc;
      // Tour 14: "De cada R$ 100" pela MESMA conta dos Relatórios (reaisDeCem:
      // Σ custo com perdas / Σ preço, maior resto). Antes era a média simples
      // das margens arredondada sozinha: R$ 16 aqui, R$ 17 nos Relatórios.
      const lucroDe100 = mix.preco > 0
        ? reaisDeCem({ ingredientes: cmvPercent * (1 + perdasPerc), fixas: dfPerc, variaveis: totalVar }).lucro
        : 0;
      const denominador = 1 - cmvPercent * (1 + perdasPerc) - totalVar;
      const pontoEquilibrio = denominador > 0 ? totalFixas / denominador : 0;
      // Audit 09/09 [B10]: "Sobra do mês" descontava só as fixas e podia dizer
      // "Receita cobre custos" ao lado de "Falta R$ …" no card do PE. Agora
      // desconta também CMV médio e variáveis (mesma base do pontoEquilibrio);
      // sem produto com preço cai pra faturamento − fixas e o card avisa.
      const { sobra: resultadoFinanceiro, soFixas: sobraSoFixas } = calcSobraMes({
        faturamento: fatMedio, fixas: totalFixas, variaveisPerc: totalVar, cmvPerc: cmvPercent, perdasPerc, temProdutos: prodsComPreco > 0,
      });

      // Deduplicate products by name, keep worst margin
      const uniqueProds = [];
      const seenNames = new Set();
      produtosMargBaixa.sort((a, b) => a.margem - b.margem).forEach(p => {
        if (!seenNames.has(p.nome)) { seenNames.add(p.nome); uniqueProds.push(p); }
      });

      // Build unified pendências list.
      // Trilha da Home (22/12/2026): o lembrete do faturamento do mês passado,
      // a revisão das contas no começo do mês e o Financeiro incompleto viraram
      // paradas da trilha e o fechamento do mês. Não se repetem aqui.
      const pendencias = [];
      // M1-Estoque: alerta de estoque baixo/zerado.
      // Reintroduzido condicionalmente na Fase B3 (atrás de flag.modo_avancado_estoque).
      // Quando a flag estiver ativa, os alertas levarão à tab Insumos com saldo expandido.
      if (produtosSemPreco.length > 0) pendencias.push({ tipo: 'warning', texto: `${produtosSemPreco.length} produto(s) sem preço de venda`, descricao: 'Sem preço não dá para ver o lucro de cada venda', acao: 'Produtos' });
      // "Delivery ainda não configurado" saiu (17/12/2026): a missão de delivery
      // foi tirada da jornada de propósito e o aviso aparecia para conta nova.
      // Quem usa delivery já tem produto lá (impactoDelivery > 0), então nunca via.
      // Add top 5 products with worst margin
      const top5 = uniqueProds.slice(0, 5);
      top5.forEach(p => {
        const isNeg = p.margem < 0;
        pendencias.push({
          tipo: isNeg ? 'error' : 'warning',
          texto: p.nome,
          // Tour v5 (199): sem jargão ("margem"), na língua de quem vende.
          descricao: isNeg
            ? 'Cada venda dá prejuízo, o preço não paga os custos e as contas'
            : `Sobra ${formatMargem(p.margem)} de lucro em cada venda, menos que os ${metaTxt} que você quer`,
          produtoId: p.id,
        });
      });
      if (uniqueProds.length > 5) {
        pendencias.push({
          tipo: 'warning',
          texto: `Mais ${uniqueProds.length - 5} produtos com lucro baixo`,
          descricao: 'Ver todos os produtos com lucro baixo',
          acao: 'MargemBaixa',
        });
      }

      // Generate insights using already-loaded data (ZERO additional queries)
      const insights = [];
      if (prodsComPreco > 0) {
        // Compute margin per product using cached lookup maps
        let bestProd = null, bestMargem = -Infinity;
        let worstProd = null, worstMargem = Infinity, worstMeta = Infinity;
        let healthyCount = 0;

        for (const p of prodsR) {
          if (p.preco_venda <= 0) continue;
          const pIngs = ingsByProd[p.id] || [];
          if (!pIngs.length && !(embsByProd[p.id] || []).length && !(prepsByProd[p.id] || []).length) continue; // sem receita
          const pCustoIng = pIngs.reduce((a, i) => {
            return a + calcCustoIngrediente(i.preco_por_kg || 0, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida);
          }, 0);
          const pCustoEmb = (embsByProd[p.id] || []).reduce((a, e) => a + (e.preco_unitario || 0) * e.quantidade_utilizada, 0);
          const pCustoPr = (prepsByProd[p.id] || []).reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
          const custoU = (pCustoIng + pCustoPr + pCustoEmb) / getDivisorRendimento(p);
          const { margem: marg, margemParaMeta: margMeta } = lucroDe(p.preco_venda, custoU);
          if (marg > bestMargem) { bestMargem = marg; bestProd = p; }
          if (marg < worstMargem) { worstMargem = marg; worstProd = p; worstMeta = margMeta; }
          if (!isMargemBaixa(margMeta, margemMeta)) healthyCount++;
        }

        // Priority: 1 = critical (color coral/red, push for action), 2 = warning, 3 = positive/info
        // UX audit 09/09 (Fase B, item 11): copy curta (1 linha, sem parênteses).
        // O "como calculo" vai pro `hint` (tooltip no card), não pro texto.
        const hintMargem = { title: 'Como calculamos', text: 'Lucro por venda = preço menos ingredientes, embalagem, perdas, seu salário, contas do mês e taxas por venda.' };
        if (worstProd && worstMargem < 0) {
          insights.push({ key: 'pior_produto', priority: 1, icon: 'alert-triangle', color: colors.error, title: 'Você paga pra vender', text: `${worstProd.nome} · prejuízo de ${formatMargem(Math.abs(worstMargem))} por venda`, hint: hintMargem, action: { tab: 'ProdutoFormHome', id: worstProd.id, label: 'Ajustar preço' } });
        } else if (worstProd && classificarMargem(worstMeta, margemMeta) === 'abaixo') {
          insights.push({ key: 'pior_produto', priority: 1, icon: 'alert-triangle', color: colors.coral, title: 'Lucro quase zero', text: `${worstProd.nome} · lucro de só ${formatMargem(worstMargem)} por venda`, hint: hintMargem, action: { tab: 'ProdutoFormHome', id: worstProd.id, label: 'Ajustar preço' } });
        } else if (worstProd && isMargemBaixa(worstMeta, margemMeta)) {
          insights.push({ key: 'pior_produto', priority: 2, icon: 'alert-triangle', color: colors.coral, title: 'Lucro baixo', text: `${worstProd.nome} · lucro de ${formatMargem(worstMargem)}, sua meta é ${metaTxt}`, hint: hintMargem, action: { tab: 'ProdutoFormHome', id: worstProd.id, label: 'Ver produto' } });
        }
        // Audit P1 (Fase 2 - Fix #5): TODO insight precisa de action navegável.
        if (bestProd) insights.push({ key: 'campeao', priority: 3, icon: 'award', color: colors.success, title: 'Produto campeão', text: `${bestProd.nome} · lucro de ${formatMargem(bestMargem)} por venda`, hint: hintMargem, action: { tab: 'ProdutoFormHome', id: bestProd.id, label: 'Ver produto' } });
        insights.push({ key: 'carteira', priority: 3, icon: 'pie-chart', color: colors.accent, title: 'Carteira saudável', text: `${healthyCount} de ${prodsComPreco} produtos com lucro de ${metaTxt} ou mais`, action: { tab: 'Produtos', label: 'Ver produtos' } });
      }
      if (produtosSemPreco.length > 0) {
        const nSem = produtosSemPreco.length;
        insights.push({ key: 'sem_preco', priority: 1, icon: 'tag', color: colors.warning, title: nSem === 1 ? '1 produto sem preço' : `${nSem} produtos sem preço`, text: 'Defina o preço pra ver o lucro de cada venda', action: { tab: 'Produtos', label: 'Definir preços' } });
      }
      // Sem produto com preço o CMV fica de fora e o "mínimo" sai baixo demais.
      if (prodsComPreco > 0 && pontoEquilibrio > 0 && fatMedio > 0 && fatMedio < pontoEquilibrio) {
        insights.push({ key: 'minimo', priority: 1, icon: 'target', color: colors.coral, title: 'Faturamento abaixo do mínimo', text: `Faltam ${formatCurrency(pontoEquilibrio - fatMedio)} por mês pra pagar as contas`, hint: { title: 'Mínimo pra pagar as contas', text: `Você precisa faturar ${formatCurrency(pontoEquilibrio / 30)} por dia. Conta: custos do mês divididos pelo que sobra de cada venda depois dos ingredientes e taxas.` }, action: { tab: 'Financeiro', label: 'Abrir financeiro' } });
      } else if (prodsComPreco > 0 && pontoEquilibrio > 0) {
        insights.push({ key: 'minimo', priority: 3, icon: 'target', color: colors.purple, title: 'Mínimo pra pagar as contas', text: `${formatCurrency(pontoEquilibrio / 30)} por dia`, hint: { title: 'Mínimo pra pagar as contas', text: 'Faturamento mínimo pra cobrir os custos do mês. Conta: custos do mês divididos pelo que sobra de cada venda depois dos ingredientes e taxas.' }, action: { tab: 'Financeiro', label: 'Ver financeiro' } });
      }
      // "Ingredientes pesando no preço" é montado no render, a partir da MESMA
      // cor do card de CMV (meta editável no card; ver painelSaude.js).

      // APP-43 — volumes por canal. Vêm da mesma linha de `configuracao` já lida
      // acima (antes: mais uma ida ao servidor, em sequência, no fim da carga).
      const vendasMesBalcao = Number(config?.vendas_mes_balcao) || 0;
      const vendasMesDelivery = Number(config?.vendas_mes_delivery) || 0;
      let painelEscolhido = false;
      try { painelEscolhido = (await AsyncStorage.getItem(CHAVE_PAINEL_ESCOLHIDO)) === 'true'; } catch (_) {}
      if (seq < aplicadoSeqRef.current) return;
      aplicadoSeqRef.current = seq;
      // O aviso "Instale o app" é liberado no primeiro preço (antes, no 3º):
      // quem instala volta 4x mais (Rodada 1: 38% contra 10%).
      if (prodsComPreco >= 1) liberarAvisoInstalar();
      setLoadError(null);
      setVersaoAplicada(versaoInicio);
      setVeioDoCache(false);
      setCarregouOk(true);
      setEscolheuPainel(painelEscolhido);
      // Conferência que ficou sem resposta (offline): refaz agora (no-op se já feita).
      conferirEntrada();
      const novoD = { totalInsumos, totalEmbalagens, totalPreparos, totalProdutos, margemMedia, lucroDe100, custoTotal: somaCustos, impactoDelivery, resultadoFinanceiro, sobraSoFixas, temSalario, produtosMargBaixa: uniqueProds, produtosSemPreco, prodsComPreco, margemMeta,
        // Prejuízo primeiro (o que pede ação), depois quem mais dá lucro por venda.
        listaProdutos: listaProdutos.sort((a, b) => ((a.lucro < 0) !== (b.lucro < 0) ? (a.lucro < 0 ? -1 : 1) : (a.lucro < 0 ? a.lucro - b.lucro : b.lucro - a.lucro))).slice(0, 5), cmvPercent, pontoEquilibrio, fatMedio, insights, vendasMesBalcao, vendasMesDelivery };
      setD(novoD);
      guardarCacheHome({ d: novoD, finStatus: status, setupStatus: setupObj, alertas: pendencias, escolheuPainel: painelEscolhido });
      // Não sobrescreve o que a pessoa está digitando no modal da meta.
      if (!showMargemMetaRef.current) setMargemMetaValue(textoMeta(margemMeta * 100));
      setAlertas(pendencias);
    } catch (e) {
      // Antes: catch silencioso → usuário via tudo zerado sem entender por quê.
      // Agora: banner vermelho com mensagem + botão "Tentar de novo".
      clearTimeout(avisoDemora);
      if (seq !== loadSeqRef.current) return;
      // Auditoria Play 12/2026: a faixa mostrava a mensagem técnica crua
      // (ex.: "TypeError: …"). O detalhe vai para o console; a pessoa lê isto:
      setLoadError(MSG_SEM_CONEXAO);
      if (typeof console !== 'undefined' && console.error) console.error('[HomeScreen.loadAll]', e);
      await usarCacheHomeSeVazio(seq);
    }
    clearTimeout(avisoDemora);
    if (seq === loadSeqRef.current || seq === aplicadoSeqRef.current) setLoading(false);
  }

  // Rodada 4 (H01-H04/I08): no celular a ferramenta abre na pilha do Início
  // (o voltar retorna para cá e a aba Mais continua no menu). No computador
  // segue no Mais, com o menu lateral.
  function abrirFerramenta(screen, params) {
    if (!isDesktop) { navigation.navigate(screen, params); return; }
    navigation.getParent()?.navigate('Mais', { screen, params, initial: false });
  }

  function nav(tab) {
    if (tab === 'Configuracoes') { navigation.navigate('Configuracoes'); return; }
    if (tab === 'MargemBaixa') { navigation.navigate('MargemBaixa'); return; }
    if (tab === 'ProdutoFormHome') {
      // AUDITORIA UX: unifica os 2 fluxos de criar produto — abre o MESMO
      // EntityCreateModal da lista de Produtos (antes ia pra tela cheia
      // ProdutoFormScreen, gerando inconsistência de experiência).
      navigation.getParent()?.navigate('Produtos', { screen: 'ProdutosList', params: { openNovoProduto: true } });
      return;
    }
    if (tab === 'Onboarding') { navigation.getParent()?.navigate('Onboarding'); return; }
    // Novo onboarding: rota raiz da 1ª entrada (src/screens/onboarding/EntradaScreen.js).
    if (tab === 'Entrada') { navigation.navigate('Entrada'); return; }
    if (tab === 'NovoIngrediente') { navigation.getParent()?.navigate('Insumos', { screen: 'MateriaPrimaForm' }); return; }
    // Rodada 4 (#7): no celular, Atualizar preços abre na pilha do Início
    // (seta volta para cá). No computador continua no Mais (menu lateral).
    if (tab === 'AtualizarPrecos' && !isDesktop) { navigation.navigate('AtualizarPrecos'); return; }
    const ferramentasScreens = ['Financeiro', 'BCG', 'Delivery', 'AtualizarPrecos', 'ListaCompras'];
    const screenMap = { 'Financeiro': 'FinanceiroMain', 'BCG': 'MatrizBCG', 'Delivery': 'DeliveryHub', 'AtualizarPrecos': 'AtualizarPrecos', 'ListaCompras': 'ListaCompras' };
    if (ferramentasScreens.includes(tab)) {
      abrirFerramenta(screenMap[tab]);
      return;
    }
    navigation.getParent()?.navigate(tab);
  }

  function navToProduto(produtoId) {
    // Rodada 4 (#7): abre na pilha do Início, então o voltar traz de volta
    // para a Home (antes abria na aba Produtos e voltava para a lista).
    navigation.navigate('ProdutoFormHome', { id: produtoId });
  }

  function navToMargemBaixa() {
    navigation.navigate('MargemBaixa');
  }

  const pendente = finStatus && !finStatus.completo;
  const baseIncompleta = d.totalInsumos === 0 || d.totalProdutos === 0;
  // Primeiro preço antes do Financeiro (15/10/2026): de 43 cadastros, 1 chegou
  // a um produto com preço; quem era mandado ao Financeiro primeiro preenchia
  // números e saía sem ver resultado. Enquanto nenhum produto tem preço, o
  // passo principal é o produto; o Financeiro vem depois ("deixe o preço mais
  // certo"). Com erro de carga, mantém a ordem antiga.
  const semPrimeiroPreco = dadosOkHome({ loading, carregouOk })
    && (d.totalProdutos === 0 || d.produtosSemPreco.length >= d.totalProdutos);
  const financeiroNaFrente = pendente && !semPrimeiroPreco;
  // Home simples (só saudação + Jornada) até 3 produtos com preço, a menos
  // que a pessoa tenha escolhido o painel completo.
  const modoComeco = mostrarInicioSimples({ dadosOk: dadosOkHome({ loading, carregouOk }), prodsComPreco: d.prodsComPreco, escolheuPainel });
  // Com erro de carga os totais ficam em 0 por falta de dados, não por conta
  // nova: nenhum estado de "comece aqui" é mostrado enquanto houver loadError.
  // Tour 12 (H10i): com erro DEPOIS de uma carga boa, mantém o último conteúdo
  // (o banner vermelho avisa). Sem nenhuma carga boa, nada de "conta vazia".
  const dadosOk = dadosOkHome({ loading, carregouOk });
  // Saúde da Precificação: cards, veredito e insights leem as MESMAS cores
  // (src/utils/painelSaude.js). Antes dava "Operação saudável" com o CMV vermelho.
  const cmvParsed = parseDecimalBR(cmvMetaValue);
  const cmvMeta = Number.isFinite(cmvParsed) && cmvParsed > 0 ? cmvParsed / 100 : CMV_META_PADRAO;
  const ind = avaliarIndicadores({
    pendente: !!pendente, prodsComPreco: d.prodsComPreco, custoComPreco: d.custoTotal,
    cmvPercent: d.cmvPercent, cmvMeta, margemMedia: d.margemMedia, margemMeta: d.margemMeta,
    sobraMes: d.resultadoFinanceiro, fatMedio: d.fatMedio, pontoEquilibrio: d.pontoEquilibrio,
  });
  const alertaIndicador = indicadorEmAlerta(ind);

  // Status (o que aparece aqui não se repete como insight logo abaixo)
  let StatusIcon, statusColor, statusText, statusBg, statusOnPress, statusKey;
  if (financeiroNaFrente) {
    statusKey = 'financeiro';
    StatusIcon = () => <Icon name="settings" size={20} color="#fff" />;
    statusColor = colors.coral; statusText = 'Configuração pendente'; statusBg = colors.coral;
    statusOnPress = () => nav('Financeiro');
  } else if (baseIncompleta) {
    statusKey = 'base';
    StatusIcon = () => <Icon name="clipboard" size={20} color="#fff" />;
    statusColor = colors.yellow; statusText = 'Base incompleta'; statusBg = colors.yellow;
    // Leva pro que realmente falta: só produtos faltando → Produtos.
    statusOnPress = () => nav(d.totalInsumos === 0 ? 'Insumos' : 'Produtos');
  } else if (d.produtosMargBaixa.length > 0) {
    statusKey = 'margem_baixa';
    StatusIcon = () => <Icon name="alert-triangle" size={20} color="#fff" />;
    statusColor = colors.coral;
    // Tour v6 (001): produto com lucro negativo é prejuízo, não "lucro baixo".
    statusText = textoStatusMargemBaixa(d.produtosMargBaixa);
    statusBg = colors.coral;
    // Navigate to dedicated MargemBaixa screen within HomeStack
    statusOnPress = () => navToMargemBaixa();
  } else if (d.produtosSemPreco.length > 0) {
    statusKey = 'sem_preco';
    // AUDITORIA QA: operação não é "saudável" enquanto houver produtos sem preço
    // (não dá pra saber a margem deles). Antes caía direto no else "saudável".
    StatusIcon = () => <Icon name="tag" size={20} color="#fff" />;
    statusColor = colors.yellow;
    statusText = `${d.produtosSemPreco.length} produto${d.produtosSemPreco.length > 1 ? 's' : ''} sem preço`;
    statusBg = colors.yellow;
    statusOnPress = () => nav('Produtos');
  } else if (alertaIndicador) {
    // Algum card de "Saúde da Precificação" está vermelho: nunca "saudável".
    const ALERTAS = {
      sobra: { texto: 'Receita abaixo dos custos', tab: 'Financeiro', icon: 'trending-down' },
      minimo: { texto: 'Faturamento abaixo do mínimo', tab: 'Financeiro', icon: 'target' },
      cmv: { texto: 'Ingredientes pesando no preço', tab: 'Insumos', icon: 'trending-up' },
      margem: { texto: 'Lucro abaixo da meta', tab: 'MargemBaixa', icon: 'alert-triangle' },
    };
    const a = ALERTAS[alertaIndicador];
    statusKey = alertaIndicador;
    StatusIcon = () => <Icon name={a.icon} size={20} color="#fff" />;
    statusColor = colors.coral; statusText = a.texto; statusBg = colors.coral;
    statusOnPress = () => nav(a.tab);
  } else {
    statusKey = 'ok';
    StatusIcon = () => <Icon name="check-circle" size={20} color="#fff" />;
    statusColor = colors.success; statusText = 'Operação saudável'; statusBg = colors.success;
    statusOnPress = null;
  }

  // Início enxuto: configuração pendente é sempre o próximo passo (sem Jornada
  // em cima). Fora isso, o status só vai para o topo quando a Jornada não tem passo.
  const statusCritico = statusKey === 'financeiro' || statusKey === 'base';

  // Insights: o de CMV nasce da mesma cor do card (meta editável no card).
  // Só com problema de verdade (cmvPesaNoLucro): ingrediente caro com o preço
  // cobrindo tudo e dando o lucro da meta não é alerta.
  const cmvInsight = cmvPesaNoLucro(ind)
    ? { key: 'cmv', priority: 2, icon: 'trending-up', color: colors.coral, title: 'Ingredientes pesando no preço', text: `Custo em ${formatPercent(d.cmvPercent)} · sua meta é até ${pctMeta(cmvMeta)}`, action: { tab: 'Insumos', label: 'Revisar ingredientes' } }
    : null;
  // Com o Financeiro pendente as análises ficam travadas ("Análises
  // indisponíveis"): nada de "Análises Rápidas" calculadas sem os custos.
  // Sobra negativa e faturamento abaixo do mínimo são o mesmo recado.
  const chavesDoStatus = statusKey === 'sobra' ? ['sobra', 'minimo'] : [statusKey];
  const insightsTodos = pendente ? [] : [...(d.insights || []), cmvInsight]
    .filter(Boolean)
    .filter(i => !chavesDoStatus.includes(i.key)) // "5 produtos sem preço" aparecia 2x
    .sort((a, b) => (a.priority || 3) - (b.priority || 3));
  const featuredInsight = insightsTodos[0] || null;
  // UX walkthrough: o insight em destaque (banner) NÃO repete em "Análises Rápidas"
  // ("Produto campeão" aparecia duas vezes na mesma tela).
  const featuredShown = !!(featuredInsight && !pendente && !baseIncompleta);
  const insightsLista = featuredShown ? insightsTodos.slice(1) : insightsTodos;

  // CTA
  let ctaLabel = null, ctaAction = null;
  if (financeiroNaFrente) { ctaLabel = 'Configurar o Financeiro'; ctaAction = 'Financeiro'; }
  else if (d.totalInsumos === 0 && d.totalProdutos === 0) { ctaLabel = 'Calcular meu primeiro preço'; ctaAction = 'Entrada'; }
  else if (d.totalInsumos === 0) { ctaLabel = 'Cadastre seu primeiro ingrediente'; ctaAction = 'NovoIngrediente'; }
  // UX audit 09/09 (Fase B, item 6): vazio com exemplo concreto.
  else if (d.totalProdutos === 0) { ctaLabel = 'Monte seu primeiro produto, ex.: Bolo de cenoura'; ctaAction = 'Produtos'; }
  else if (semPrimeiroPreco) { ctaLabel = 'Coloque o preço do seu primeiro produto'; ctaAction = 'Produtos'; }
  else if (pendente) { ctaLabel = 'Deixe seu preço mais certo: configure o Financeiro'; ctaAction = 'Financeiro'; }

  // Quick actions
  const acoes = [];
  if (financeiroNaFrente) acoes.push({ label: 'Financeiro', icon: 'dollar-sign', set: 'feather', tab: 'Financeiro' });
  if (d.totalInsumos === 0) acoes.push({ label: 'Cadastrar ingrediente', icon: 'apple', set: 'feather', tab: 'Insumos' });
  if (d.totalEmbalagens === 0 && acoes.length < 4) acoes.push({ label: 'Cadastrar embalagem', icon: 'package', set: 'feather', tab: 'Embalagens' });
  if (d.totalPreparos === 0 && acoes.length < 4) acoes.push({ label: 'Nova receita base', icon: 'pot', set: 'feather', tab: 'Preparos' });
  if (d.totalProdutos === 0 && acoes.length < 4) acoes.push({ label: 'Novo produto', icon: 'box', set: 'feather', tab: 'ProdutoFormHome' });
  if (usaDelivery && d.impactoDelivery === 0 && d.totalProdutos > 0 && acoes.length < 4) acoes.push({ label: 'Configurar delivery', icon: 'moped', set: 'feather', tab: 'Delivery' });
  // Defaults proativos. Ordem reflete frequência de uso:
  // 1) Atualizar preços (alta) → 2) Novo produto (média) →
  // 3) Engenharia do cardápio (análise, atrás da flag) → 4) Delivery (atrás da flag).
  // Estoque foi removido daqui — vira ação inline na lista de Insumos quando
  // flag.modo_avancado_estoque estiver ativa (Fase B3).
  const defaults = [
    { label: 'Atualizar preços', icon: 'refresh-cw', set: 'feather', tab: 'AtualizarPrecos' },
    { label: 'Novo produto', icon: 'box', set: 'feather', tab: 'ProdutoFormHome' },
    // Sprint 1 Q4 — "Ranking de Produtos" (linguagem clara para usuário leigo).
    ...(analiseAvancada ? [{ label: 'Ranking de produtos', icon: 'award', set: 'feather', tab: 'BCG' }] : []),
    ...(usaDelivery ? [{ label: 'Delivery', icon: 'moped', set: 'feather', tab: 'Delivery' }] : []),
    { label: 'Lista de compras', icon: 'shopping-cart', set: 'feather', tab: 'ListaCompras' }, // CORE — Sessão 26
  ];
  for (const def of defaults) {
    if (acoes.length >= 4) break;
    if (!acoes.find(a => a.tab === def.tab)) acoes.push(def);
  }

  // Base cards
  const baseCards = [
    // UX audit 09/09: contadores na cor da marca (cor só quando tem significado).
    { label: 'Ingredientes', value: d.totalInsumos, icon: 'apple', set: 'feather', color: colors.primary, tab: 'Insumos' },
    { label: 'Embalagens', value: d.totalEmbalagens, icon: 'package', set: 'feather', color: colors.primary, tab: 'Embalagens' },
    { label: 'Receitas base', value: d.totalPreparos, icon: 'pot', set: 'feather', color: colors.primary, tab: 'Preparos' },
    { label: 'Produtos', value: d.totalProdutos, icon: 'box', set: 'feather', color: colors.primary, tab: 'Produtos' },
  ];

  // Alert icons
  const alertIcon = (tipo) => {
    if (tipo === 'error') return { name: 'alert-circle', color: colors.error };
    if (tipo === 'warning') return { name: 'alert-triangle', color: colors.coral };
    return { name: 'info', color: colors.primary };
  };

  // Rodada 5 (D01-D07): resumo CLARO (sem a caixona verde-escura) com três
  // números pequenos lado a lado: lucro em cada R$ 100, produtos com preço e o
  // mínimo por dia para pagar as contas do mês (ponto de equilíbrio ÷ 30).
  // Aparece também na Home simples, a partir do 1º preço.
  const mostrarResumo = dadosOk && !pendente && d.prodsComPreco > 0;
  const de100 = d.lucroDe100 || 0;
  const resumoPositivo = de100 >= 0;
  const minimoDia = calcMinimoPorDia(d.pontoEquilibrio);
  const reaisInteiros = (v) => `R$ ${formatNumberBR(Math.round(Math.abs(v)), 0)}`;
  // Rodada 6 (A54/D10): 3 mini-caixas lado a lado, cada uma com fundo claro
  // diferente (verde, amarelo, coral ~10%), rótulo curto em cima e valor
  // embaixo. Uma ideia por caixa; a frase longa de baixo saiu.
  // Tour 6 (A58/D01): o lucro do mês saía da sobra com os preços arredondados
  // ao centavo (R$ 601,10 com 1 produto, R$ 600,50 com 2), ao lado de "R$ 15
  // a cada R$ 100" de R$ 4.000 = R$ 600. Agora é a mesma conta do número ao
  // lado: vendas do mês × lucro a cada R$ 100. Sem produto com preço, segue
  // vendas − contas.
  // Tour 10 (D13/L09): "No mês R$ 600" (vendas × R$ 15 arredondado) brigava
  // com "Lucro no mês R$ 593" dos Relatórios. O certo é o lucro dos preços de
  // hoje (margem real 14,8%, não os 15 inteiros do "De cada R$ 100"): as duas
  // telas usam calcSobraMes, a mesma conta.
  const lucroMes = d.resultadoFinanceiro || 0;
  // Tour v5: números sabidamente velhos (Home guardada no aparelho ou gravação
  // depois da carga na tela) aparecem esmaecidos com "Atualizando…". Sem
  // conexão a faixa de cima já explica; aqui não fica "atualizando" para sempre.
  const resumoAtualizando = !loadError && resumoDesatualizado({ versaoAtual: versaoEscritasAtual, versaoAplicada, veioDoCache });
  const resumoNumeros = [
    {
      k: 'lucro', icon: 'trending-up',
      valor: ocultarValores ? 'R$ ••' : `${resumoPositivo ? '' : '−'}R$ ${Math.abs(de100)}`,
      cor: resumoPositivo ? colors.primary : colors.error,
      // Tour 9 (A31/L01/L09): rótulos curtos que cabem em 1 linha no padrão;
      // a frase completa vem no subtítulo pequeno embaixo do valor.
      // NBSP: com fonte grande quebra 'De cada / R$ 100' (nunca '100' sozinho).
      rotulo: 'De cada R$\u00a0100',
      sub: resumoPositivo ? 'de lucro' : 'de prejuízo',
      a11y: resumoPositivo ? 'Lucro a cada R$ 100' : 'Prejuízo a cada R$ 100',
    },
    {
      k: 'mes', icon: 'calendar',
      valor: ocultarValores ? 'R$ ••' : reaisInteiros(lucroMes),
      cor: lucroMes >= 0 ? colors.text : colors.error,
      rotulo: 'No mês',
      sub: lucroMes >= 0 ? 'de lucro' : 'faltando',
      a11y: lucroMes >= 0 ? 'Lucro no mês' : 'Falta no mês',
    },
    {
      k: 'minimo', icon: 'target',
      valor: minimoDia > 0 ? (ocultarValores ? 'R$ ••' : reaisInteiros(minimoDia)) : '–',
      cor: colors.text,
      rotulo: 'Vendas por\u00a0dia',
      sub: 'no mínimo',
      a11y: 'Mínimo de vendas por dia',
    },
  ];
  const resumo = mostrarResumo ? (
    <TouchableOpacity
      style={simplesStyles.resumo}
      activeOpacity={0.8}
      onPress={() => abrirFerramenta('Relatorios')}
      accessibilityRole="button"
      accessibilityLabel={resumoAtualizando ? 'Resumo do mês atualizando. Ver relatórios' : ocultarValores ? 'Resumo do mês com valores escondidos. Ver relatórios' : `Resumo do mês: ${resumoNumeros.map((n) => `${n.a11y} ${n.valor}`).join(', ')}${d.temSalario ? ', depois do seu salário e das contas' : ''}. Ver relatórios`}
    >
      <View style={simplesStyles.resumoTopo}>
        <Text style={simplesStyles.resumoRotulo}>Seu negócio no mês</Text>
        {resumoAtualizando ? (
          <View style={simplesStyles.resumoAtualizando} accessibilityLiveRegion="polite">
            <ActivityIndicator size="small" color={colors.textSecondary} />
            <Text style={simplesStyles.resumoAtualizandoTexto}>Atualizando…</Text>
          </View>
        ) : (
          <Icon name="chevron-right" size={16} color={colors.textSecondary} />
        )}
      </View>
      <View style={[simplesStyles.resumoNumeros, resumoAtualizando && { opacity: 0.45 }]}>
        {resumoNumeros.map((n, i) => (
          // Tour v5 (312): as 3 caixas de cores diferentes ficavam esquisitas.
          // Agora 3 colunas iguais no mesmo cartão, separadas por um fio, com
          // o ícone do app em cima de cada rótulo.
          <View key={n.k} style={[simplesStyles.resumoNumero, i > 0 && simplesStyles.resumoNumeroDivisor]}>
            <Icon name={n.icon} size={16} color={colors.primary} />
            {/* Sem numberOfLines: com fonte grande o rótulo cresce em altura
                (nunca reticências). O valor encolhe um pouco antes de cortar. */}
            <Text style={simplesStyles.resumoNumeroRotulo}>{n.rotulo}</Text>
            {/* Valor + subtítulo no pé da caixa: alinhados com os vizinhos
                mesmo quando um rótulo quebra em 2 linhas. */}
            <View>
              <Text style={[simplesStyles.resumoValor, numeric, { color: n.cor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{n.valor}</Text>
              <Text style={simplesStyles.resumoNumeroSub}>{n.sub}</Text>
            </View>
          </View>
        ))}
      </View>
    </TouchableOpacity>
  ) : null;

  // Seus produtos (16/12/2026, como o histórico do Nubank): preço e lucro de
  // cada venda (a mesma conta da tela do resultado). Prejuízo em vermelho,
  // primeiro. Aparece também no início (modo começo) a partir do 1º preço.
  const seusProdutos = dadosOk && !pendente && d.listaProdutos.length > 0 ? (
    <View style={simplesStyles.secao}>
      <View style={simplesStyles.secaoTopo}>
        <Text style={simplesStyles.secaoTitulo}>Seus produtos</Text>
        <TouchableOpacity onPress={() => nav('Produtos')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button">
          <Text style={simplesStyles.secaoLink}>Ver todos</Text>
        </TouchableOpacity>
      </View>
      <View style={simplesStyles.produtosCartao}>
      {d.listaProdutos.map((p, idx) => (
        <TouchableOpacity key={p.id} style={[simplesStyles.produto, idx > 0 && simplesStyles.produtoDivisor]} onPress={() => navToProduto(p.id)} activeOpacity={0.6} accessibilityRole="button"
          // Rodada 2 Android: com o olho fechado o leitor de tela também não lê os valores.
          accessibilityLabel={(() => { const rotulo = `${p.nome}: preço ${formatCurrency(p.preco)}, ${p.lucro >= 0 ? 'lucro de' : 'prejuízo de'} ${formatCurrency(Math.abs(p.lucro))} por venda`; return ocultarValores ? mascararReais(rotulo) : rotulo; })()}>
          {/* Rodada 5: linha de ~48 px. Nome à esquerda; preço e lucro de cada
              unidade (verde) à direita. */}
          <View style={[simplesStyles.produtoInicial, p.lucro < 0 && simplesStyles.produtoInicialRuim]}>
            <Text style={[simplesStyles.produtoInicialTexto, p.lucro < 0 && { color: colors.error }]}>{(p.nome || '?').trim().charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={[simplesStyles.produtoNome, { flex: 1 }]} numberOfLines={1}>{p.nome}</Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[simplesStyles.produtoPreco, numeric]}>{ocultarValores ? 'R$ ••' : formatCurrency(p.preco)}</Text>
            <Text style={[simplesStyles.produtoLucro, numeric, { color: p.lucro >= 0 ? colors.success : colors.error }]} numberOfLines={1}>
              {ocultarValores ? '••••' : p.lucro >= 0 ? `lucro ${formatCurrency(p.lucro)}` : `prejuízo ${formatCurrency(Math.abs(p.lucro))}`}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
      </View>
    </View>
  ) : null;

  // Atalhos 4×1 (rodada 5, D10): no painel completo E na Home simples (a partir
  // do 1º produto). Todos no mesmo fundo claro do tema com traço primary e
  // duotone padrão, todos iguais (o WhatsApp também, desde o tour 7).
  // Tour 9 (I03): a conta sem produto também tem atalhos — só os que fazem
  // sentido sem produto (cadastrar produto, ingredientes, contas do mês).
  const atalhosSemProduto = [
    { label: 'Novo produto', a11y: 'Novo produto', icon: 'plus-circle', onPress: () => navigation.navigate('Entrada', { modo: 'proximo', k: Date.now() }) },
    { label: 'Ingredientes', a11y: 'Ingredientes', icon: 'apple', onPress: () => nav('Insumos') },
    { label: 'Financeiro', a11y: 'Financeiro: contas do mês', icon: 'dollar-sign', onPress: () => nav('Financeiro') },
  ];
  const atalhos = (
    <View style={simplesStyles.atalhos}>
      {(d.totalProdutos === 0 ? atalhosSemProduto : [
        // Rodada 2 Android: com 1+ produto a Entrada (sem o Financeiro completo)
        // reabria "Vamos descobrir o preço certo do seu primeiro produto". A
        // partir do 1º produto o atalho abre o cadastro normal (o mesmo "Novo
        // produto" da lista de Produtos e das ações da Home).
        { label: 'Novo produto', a11y: 'Novo produto', icon: 'plus-circle', onPress: () => nav('ProdutoFormHome') },
        // Tour v5 (112): "Subir uma nota fiscal" também direto da Home.
        { label: 'Subir nota', a11y: 'Subir uma nota fiscal e atualizar os preços', icon: 'file-text', onPress: () => navigation.navigate('ImportarNota') },
        { label: 'Preços', a11y: 'Atualizar preços das compras', icon: 'refresh-cw', onPress: () => nav('AtualizarPrecos') },
        // Tour 7 (D01): o verde cheio destoava; agora igual aos outros atalhos.
        { label: 'WhatsApp', a11y: 'Mandar a tabela de preços no WhatsApp', icon: 'whatsapp', onPress: () => navigation.navigate('TabelaPrecos') },
        { label: 'Relatórios', a11y: 'Relatórios', icon: 'bar-chart-2', onPress: () => abrirFerramenta('Relatorios') },
      ]).map((a) => (
        <TouchableOpacity key={a.label} style={simplesStyles.atalho} onPress={a.onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={a.a11y}>
          {/* Tour v6 (B1): no computador o ícone de 20 px sumia no círculo claro. */}
          <View style={[simplesStyles.atalhoCirculo, isDesktop && simplesStyles.atalhoCirculoDesktop, a.fundo ? { backgroundColor: a.fundo } : null]}>
            <Icon name={a.icon} size={isDesktop ? 28 : 20} color={a.cor || colors.primary} duotone={!a.fundo} />
          </View>
          {/* Tour 9 (L09): sem encolher — com fonte grande quebra em 2 linhas,
              no mesmo tamanho dos vizinhos (largura igual: flex 1). Teto de
              1,3× para "WhatsApp"/"Relatórios" não partirem no meio. */}
          <Text style={simplesStyles.atalhoTexto} numberOfLines={2} maxFontSizeMultiplier={1.3}>{a.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  // Topo da Home (17/12/2026, refeito): fundo claro, perfil dela à esquerda
  // (inicial do negócio), "Olá!" + nome do negócio do Perfil, logo pequeno e
  // discreto em cima. O número de lucro saiu da faixa verde e virou um cartão
  // branco menor logo abaixo. Aparece já no 1º quadro, com ou sem dados.
  const inicialNegocio = (nomeNegocio || '').trim().charAt(0).toUpperCase();
  const mostrarFoto = !!avatarUri && avatarFalhou !== avatarUri;
  const topo = !isDesktop ? (
    <View style={[topoStyles.topo, { paddingTop: insets.top + 12 }]}>
      <StatusBarDaTela />
      <Image source={require('../../assets/images/logo-header-green.png')} style={topoStyles.logo} resizeMode="contain" accessibilityLabel="Precificaí" />
      <View style={topoStyles.linha}>
        <TouchableOpacity onPress={() => navigation.navigate('Perfil')} style={topoStyles.avatar} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Seu perfil">
          {mostrarFoto ? (
            <Image
              source={{ uri: avatarUri }}
              style={topoStyles.avatarFoto}
              onError={() => setAvatarFalhou(avatarUri)}
              accessibilityIgnoresInvertColors
            />
          ) : inicialNegocio
            ? <Text style={topoStyles.avatarLetra}>{inicialNegocio}</Text>
            : <Icon name="user" size={18} color={colors.primary} duotone={false} />}
        </TouchableOpacity>
        <TouchableOpacity style={{ flex: 1 }} onPress={() => navigation.navigate('Perfil')} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={nomeNegocio ? `${nomeNegocio}. Abrir perfil` : 'Abrir perfil'}>
          {/* Trilha da Home (mock aprovado 22/12/2026): "Bom dia, <negócio>" e,
              embaixo, "Sua trilha, etapa X de 6". Sem nome, só a saudação. */}
          {/* Tour v7 Android (032): o nome da pessoa ("Ana"); sem ele, o do negócio. */}
          {(() => { const quem = nomeParaSaudacao({ nomeNegocio, user }); return <Text style={topoStyles.nome} numberOfLines={1}>{quem ? `${getGreeting()}, ${quem}` : `${getGreeting()}!`}</Text>; })()}
          {topoTrilha ? <Text style={topoStyles.sub} numberOfLines={2}>{topoTrilha}</Text> : null}
        </TouchableOpacity>
        {!loading && (mostrarResumo || (modoComeco && seusProdutos)) ? (
          <TouchableOpacity onPress={alternarValores} style={[styles.headerIconBtn, styles.headerIconCirculo]} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={ocultarValores ? 'Mostrar valores' : 'Esconder valores'}>
            <Icon name={ocultarValores ? 'eye-off' : 'eye'} size={18} color={colors.primary} duotone={false} />
          </TouchableOpacity>
        ) : null}
        {/* Rodada 4: o sino fica sempre no mesmo lugar, num círculo; o número
            só aparece quando há pendência. */}
        {/* Tour 11 (C20): o sino existe desde o 1º quadro (antes só depois de
            carregar — e o toque nesse lugar caía no nome do negócio, abrindo o
            Perfil). Enquanto carrega, fica apagado e ignora o toque. */}
        <TouchableOpacity onPress={loading ? undefined : () => setShowNotif(true)} disabled={loading} style={[styles.headerIconBtn, styles.headerIconCirculo, loading && { opacity: 0.45 }]} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ disabled: loading }} accessibilityLabel={loading ? 'Pendências: carregando' : (alertas.length > 0 ? `Pendências: ${alertas.length}` : 'Pendências: nenhuma')}>
          <Icon name="bell" size={18} color={colors.primary} duotone={false} />
          {!loading && alertas.length > 0 ? (
            <View style={[styles.bellBadge, { borderColor: colors.background }]}>
              <Text style={styles.bellBadgeText}>{alertas.length > 9 ? '9+' : alertas.length}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>
    </View>
  ) : null;

  // Sem internet, a Precí do aviso fala (uma Precí por tela): a trilha não carrega mesmo.
  const semConexaoHome = !!loadError && (loadError === MSG_SEM_CONEXAO || ehErroDeConexao(loadError));
  const trilhaEl = semConexaoHome ? null : (
    <Trilha
      navigation={navigation} abrirFerramenta={abrirFerramenta} isDesktop={isDesktop} onEstado={aoMudarTrilha} abrirAgora={abrirTrilhaK} foco={focoAtivo}
      ocultarValores={ocultarValores}
      rolagemRef={homeScrollRef}
      // Tour v8 (Android 20/22): o atalho fica no topo da trilha, na 1ª tela.
      // Erick 26/12 (A4-001): havia dois links (topo e embaixo) e
      // ninguém entendia o que faziam. Agora é um aviso só, que explica por
      // que o resto está apagado e como mostrar.
      topo={focoAtivo ? (
        <View style={styles.focoAviso}>
          <Text style={styles.focoAvisoTexto}>
            Para você começar sem distração, deixei o resto da tela apagado.
          </Text>
          <TouchableOpacity onPress={dispensarFoco} style={styles.verTudoTopo} hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Mostrar a tela inteira">
            <Text style={styles.verTudoTexto}>Mostrar a tela inteira</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    />
  );
  // UX 1.0.1: o que fica abaixo da trilha. Em foco: 35%, sem toque e fora do
  // leitor de tela; o aviso no topo da trilha ("Mostrar a tela inteira")
  // devolve a Home inteira. Erick 26/12: o "Ver tudo" de baixo saiu (repetia).


  // Tour v6 (316): sem internet, a Precí esperando + "Tentar de novo" (o mesmo
  // aviso de Produtos e Atualizar preços); vermelho só para erro que não é de rede.
  const bannerErro = (loadError === MSG_SEM_CONEXAO || ehErroDeConexao(loadError)) ? (
    <PreciSemConexao
      temDados={!!carregouOk}
      tentando={tentando}
      onRetry={async () => { if (tentando) return; setTentando(true); try { await loadAll(); } finally { setTentando(false); } }}
    />
  ) : (
        <View style={styles.errorBanner}>
          <Icon name="alert-triangle" size={16} color={colors.error} style={{ marginTop: 1 }} duotone={false} />
          <View style={{ flex: 1 }}>
            <Text style={styles.errorBannerTitle}>Não conseguimos atualizar seus indicadores</Text>
            <Text style={styles.errorBannerDesc} numberOfLines={3}>{loadError === MSG_SEM_CONEXAO ? mensagemSemConexao({ temDados: carregouOk }) : loadError}</Text>
          </View>
          <TouchableOpacity
            onPress={async () => { if (tentando) return; setTentando(true); try { await loadAll(); } finally { setTentando(false); } }}
            disabled={tentando}
            style={[styles.errorBannerBtn, tentando && { opacity: 0.6 }]}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={{ disabled: tentando, busy: tentando }}
          >
            <Text style={styles.errorBannerBtnText}>{tentando ? 'Tentando…' : 'Tentar de novo'}</Text>
          </TouchableOpacity>
        </View>
  );

  if (loading) {
    // Esqueleto na hora (antes: ~8 s de "Calculando seus indicadores...").
    return (
      <View style={styles.container}>
        {topo}
        <View style={[styles.content, isMobile && styles.contentMobile, isDesktop && styles.contentDesktop]} accessibilityLabel="Carregando" accessibilityLiveRegion="polite">
          {/* Tour 12 (H10g): ~10 s no esqueleto → aviso de conexão com "Tentar de novo". */}
          {loadError ? bannerErro : null}
          <View style={[simplesStyles.resumo, { gap: 10 }]}>
            <Skeleton width="55%" height={13} />
            <Skeleton width={96} height={26} />
            <Skeleton width="80%" height={13} />
          </View>
          <View style={simplesStyles.atalhos}>
            {[0, 1, 2, 3, 4].map((k) => (
              <View key={k} style={[simplesStyles.atalho, { gap: 8 }]}>
                <Skeleton width={40} height={40} radius={12} />
                <Skeleton width={64} height={12} />
              </View>
            ))}
          </View>
          <Skeleton width={140} height={18} style={{ marginTop: spacing.md, marginBottom: spacing.sm }} />
          <Skeleton.List count={3} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
    {topo}

    <ScrollView
      ref={homeScrollRef}
      style={{ flex: 1 }}
      contentContainerStyle={[styles.content, isMobile && styles.contentMobile, isDesktop && styles.contentDesktop]}
      refreshControl={Platform.OS !== 'web' ? (
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} colors={[colors.primary]} />
      ) : undefined}
    >

      {/* UX audit 09/09: aviso de preços estimados vive aqui (abaixo do header),
          só em Início e Insumos — antes era global e ficava acima do header. */}
      <PlanoVencendoBanner />
      {/* 17/12/2026: o teste grátis só avisa no último dia (faixa global). */}

      {/* Trilha da Home (22/12/2026, .specs/plans/trilha-home.design.md): o
          topo da Home para todas as contas, logo abaixo da saudação. Substitui
          a Jornada (lista/cartão de missões); dela fica só a linha "Falta a
          receita" dos produtos do cardápio. */}
      {modoComeco ? (
        <View style={[inicioStyles.caixa, isDesktop && inicioStyles.caixaDesktop]}>
          {isDesktop ? <Text style={inicioStyles.ola}>{saudacaoHome({ nomeNegocio, user, exclamacao: true })}</Text> : null}
          {isDesktop && topoTrilha ? <Text style={inicioStyles.trilhaSub}>{topoTrilha}</Text> : null}
          {/* Tour 13 (Q02b): a Home simples não tinha o aviso — puxar para
              atualizar sem internet sumia em silêncio com os números velhos. */}
          {loadError ? bannerErro : null}
          {trilhaEl}
          <ForaDoFoco focoAtivo={focoAtivo} opacidade={opacidadeForaDoFoco}>
          <Jornada linhas soFila />
          {resumo}
          {dadosOk ? atalhos : null}
          {seusProdutos}
          {/* Sem produto com preço o painel não tem o que mostrar (C04: o link
              parecia quebrado). Aparece a partir do 1º preço.
              Tour 7 (D23): "Ver painel completo" só trocava a Home de modo
              (sumia e não tinha volta). Agora abre os Relatórios, com Voltar. */}
          {d.prodsComPreco > 0 ? (
            <TouchableOpacity style={inicioStyles.video} onPress={() => abrirFerramenta('Relatorios')} accessibilityRole="button" accessibilityLabel="Ver relatórios do negócio">
              <Text style={inicioStyles.manualTexto}>Ver relatórios do negócio</Text>
            </TouchableOpacity>
          ) : null}
          </ForaDoFoco>
        </View>
      ) : (<>

      {/* HomeInstallBanner: movido pra depois de "Ações Rápidas" (UX walkthrough —
          no desktop ocupava o slot mais nobre, acima da saudação). */}

      {/* Trilha no topo (22/12/2026). O aviso de erro do loadAll fica acima
          dela (P1 da auditoria HomeScreen). */}
      {loadError ? bannerErro : null}
      {trilhaEl}

      <ForaDoFoco focoAtivo={focoAtivo} opacidade={opacidadeForaDoFoco}>
      {/* Sem produto ainda: o vídeo de primeiros passos ocupa o lugar do
          "Por onde começar?" (mesmo papel, agora mostrando em vez de listar). */}
      {/* Só decide depois de carregar, senão um pisca no lugar do outro. */}
      {dadosOk && d.totalProdutos === 0 ? <TutorialHomeCard /> : null}

      {/* UX audit 09/09: removidos MobileDesktopHint ("use no computador") e o
          2º banner de instalação. A Home mobile chegava a 5 avisos antes do
          conteúdo; agora: 1 de onboarding + 1 de instalação, ambos dispensáveis. */}

      {/* Cartão branco do lucro (celular e computador), logo abaixo do topo. */}
      {resumo}

      {/* "Configuração do app" saiu (22/12/2026): a trilha mostra o que falta. */}

      {/* Seu próximo passo: UM só. Configuração pendente vem primeiro; senão a
          Jornada compacta (produto sem receita ou a missão da vez); sem passo
          nela, o cartão de status (margem baixa, alerta ou "tudo certo"). */}
      {/* Atalhos (grade 4×1): os mesmos da Home simples. */}
      {dadosOk && d.prodsComPreco > 0 ? atalhos : null}

      {/* Pendências como linhas simples (sem caixas): próximo passo da jornada,
          produtos sem receita e o alerta da vez (Financeiro, sem preço, prejuízo). */}
      {dadosOk && (
        <View style={simplesStyles.linhas}>
          {/* Financeiro e 1º produto são paradas da trilha: só os outros alertas. */}
          {statusKey !== 'ok' && !statusCritico ? (
            <LinhaHome
              icone={statusCritico ? 'settings' : 'alert-triangle'}
              cor={statusCritico ? colors.primary : colors.coral}
              titulo={statusText}
              detalhe={statusKey === 'financeiro' ? 'Custos e quanto você vende no mês' : statusKey === 'base' ? 'Comece pelo primeiro produto' : statusKey === 'margem_baixa' ? ((d.produtosMargBaixa || []).some((p) => Number(p?.margem) < 0) ? 'Cada venda no prejuízo tira dinheiro do seu bolso' : `Abaixo dos ${pctMeta(d.margemMeta)} de lucro que você quer`) : statusKey === 'sem_preco' ? 'Sem preço não dá para ver o lucro' : 'Veja o que fazer'}
              onPress={statusOnPress || (() => nav('Produtos'))}
            />
          ) : null}
          <Jornada linhas soFila />
        </View>
      )}

      {seusProdutos}

      {/* Insights — lista completa de análises rápidas (P1-12: o featured banner
          já mostra o mais urgente acima; aqui o usuário vê todos os outros).
          Audit P1 (Fase 2 - Fix #5): cards agora são clicáveis e levam ao
          contexto correto (produto específico, financeiro, insumos, etc.). */}
      {/* Banner de instalação PWA — abaixo do conteúdo principal (não compete
          com saudação/status). Mobile e desktop compartilham este JSX. */}
      <HomeInstallBanner />
      </ForaDoFoco>

      </>)}

      <View style={{ height: 20 }} />
    </ScrollView>

    {/* Notification Panel Modal — Sessão 28.16: layout responsivo (centered modal no desktop, bottom sheet no mobile) */}
    <Modal visible={showNotif} transparent animationType="fade" onRequestClose={() => setShowNotif(false)}>
      <View style={Platform.OS === 'web' ? styles.notifOverlayWeb : styles.notifOverlay}>
        <TouchableOpacity style={Platform.OS === 'web' ? styles.notifBackdropWeb : styles.notifBackdrop} activeOpacity={1} onPress={() => setShowNotif(false)} accessibilityLabel="Fechar pendências" />
        <View style={Platform.OS === 'web' ? styles.notifPanelWeb : styles.notifPanel}>
          <View style={styles.notifHandle} />
          <View style={styles.notifHeader}>
            <View style={styles.notifHeaderLeft}>
              <Icon name="bell" size={18} color={colors.primary} />
              <Text style={styles.notifTitle}>Pendências</Text>
              {/* D04: sem pendência, sem selo vermelho com "0". */}
              {alertas.length > 0 ? (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{alertas.length}</Text>
                </View>
              ) : null}
            </View>
            <TouchableOpacity onPress={() => setShowNotif(false)} hitSlop={hitSlopPara(20)} accessibilityRole="button" accessibilityLabel="Fechar pendências">
              <Icon name="x" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.notifList} showsVerticalScrollIndicator={false}>
            {/* Tour v5 (199): a Precí fala das pendências (prejuízo: 'fraco'). */}
            {(() => {
              const f = falaPendencias(alertas);
              return (
                <PreciDica
                  naJanela
                  texto={f.texto}
                  titulo={f.titulo}
                  tom={f.tom}
                  reacao={f.reacao}
                  layout={alertas.length === 0 ? 'cima' : 'lado'}
                  tamanho={alertas.length === 0 ? 96 : 64}
                  style={styles.notifPreci}
                />
              );
            })()}
            {alertas.map((a, i) => {
              const ai = alertIcon(a.tipo);
              const hasAction = a.acao || a.produtoId;
              return (
                <TouchableOpacity
                  key={i}
                  style={[styles.notifItem, i < alertas.length - 1 && styles.notifItemBorder]}
                  activeOpacity={hasAction ? 0.6 : 1}
                  onPress={() => {
                    setShowNotif(false);
                    setTimeout(() => {
                      if (a.produtoId) navToProduto(a.produtoId);
                      else if (a.acao) nav(a.acao);
                    }, 300);
                  }}
                >
                  <View style={[styles.notifIcon, { backgroundColor: ai.color + '12' }]}>
                    <Icon name={ai.name} size={14} color={ai.color} duotone={false} />
                  </View>
                  <View style={styles.notifBody}>
                    <Text style={styles.notifItemTitle} numberOfLines={2}>{a.texto}</Text>
                    {a.descricao && <Text style={styles.notifItemDesc} numberOfLines={3}>{a.descricao}</Text>}
                  </View>
                  {hasAction && <Icon name="chevron-right" size={14} color={colors.disabled} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>

    {/* CMV Meta Modal */}
    <Modal visible={showCmvMeta} transparent animationType="fade" onRequestClose={() => setShowCmvMeta(false)}>
      <TecladoNoModal>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ backgroundColor: '#fff', maxWidth: 340, width: '90%', borderRadius: borderRadius.lg, padding: spacing.lg }}>
          <Text style={{ fontSize: 15, fontFamily: fontFamily.bold, color: colors.text, marginBottom: spacing.sm }}>Meta de custo dos ingredientes</Text>
          <Text style={{ fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 18 }}>
            Quanto do preço de venda, no máximo, pode ir para ingredientes e embalagem. O comum no setor é 30-35%.
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: borderRadius.md, paddingHorizontal: spacing.sm, height: 44 }}>
              <Text style={{ fontSize: 15, fontFamily: fontFamily.bold, color: colors.text }}>Meta: </Text>
              <TextInput
                value={cmvMetaValue}
                onChangeText={(t) => setCmvMetaValue((ant) => aceitarDigitacaoPercentual(ant, t))}
                keyboardType="numeric"
                style={{ flex: 1, fontSize: 18, fontFamily: fontFamily.bold, color: colors.primary, textAlign: 'center', paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center' }}
                maxLength={4}
              />
              <Text style={{ fontSize: 15, fontFamily: fontFamily.bold, color: colors.text }}>%</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}>
            {['25', '30', '35', '40'].map(v => (
              <TouchableOpacity key={v} onPress={() => setCmvMetaValue(v)}
                style={{ paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', borderRadius: 22, backgroundColor: cmvMetaValue === v ? colors.primary : colors.background }}>
                <Text style={{ fontSize: 13, fontFamily: fontFamily.semiBold, color: cmvMetaValue === v ? '#fff' : colors.text }}>{v}%</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.md }}>
            <TouchableOpacity onPress={() => setShowCmvMeta(false)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: colors.background, borderRadius: borderRadius.md }}>
              <Text style={{ color: colors.textSecondary, fontFamily: fontFamily.semiBold, fontSize: 14 }}>Fechar</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={async () => {
              // P1 fix: antes só fechava o modal sem salvar. Agora valida range
              // (5-95%) e persiste em AsyncStorage para sobreviver ao reload.
              const safe = clampMeta(cmvMetaValue);
              if (safe == null) { setShowCmvMeta(false); return; }
              setCmvMetaValue(safe);
              try { await AsyncStorage.setItem(PREF_CMV_META, safe); } catch {}
              setShowCmvMeta(false);
            }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: colors.primary, borderRadius: borderRadius.md }}>
              <Text style={{ color: '#fff', fontFamily: fontFamily.semiBold, fontSize: 14 }}>Aplicar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      </TecladoNoModal>
    </Modal>

    {/* Margem Meta Modal */}
    <Modal visible={showMargemMeta} transparent animationType="fade" onRequestClose={() => { setMargemMetaValue(textoMeta(d.margemMeta * 100)); setShowMargemMeta(false); }}>
      <TecladoNoModal>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ backgroundColor: '#fff', maxWidth: 340, width: '90%', borderRadius: borderRadius.lg, padding: spacing.lg }}>
          <Text style={{ fontSize: 15, fontFamily: fontFamily.bold, color: colors.text, marginBottom: spacing.sm }}>Meta de lucro</Text>
          <Text style={{ fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 18 }}>
            Defina a margem de lucro mínima desejada. Ao salvar, atualiza também o Financeiro.
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: borderRadius.md, paddingHorizontal: spacing.sm, height: 44, marginBottom: spacing.md }}>
            <Text style={{ fontSize: 15, fontFamily: fontFamily.bold, color: colors.text }}>Meta: </Text>
            <TextInput
              value={margemMetaValue}
              onChangeText={(t) => setMargemMetaValue((ant) => aceitarDigitacaoPercentual(ant, t))}
              keyboardType="numeric"
              style={{ flex: 1, fontSize: 18, fontFamily: fontFamily.bold, color: colors.success, textAlign: 'center', paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center' }}
              maxLength={4}
            />
            <Text style={{ fontSize: 15, fontFamily: fontFamily.bold, color: colors.text }}>%</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.md }}>
            {['10', '15', '20', '25'].map(v => (
              <TouchableOpacity key={v} onPress={() => setMargemMetaValue(v)}
                style={{ paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', borderRadius: 22, backgroundColor: margemMetaValue === v ? colors.success : colors.background }}>
                <Text style={{ fontSize: 13, fontFamily: fontFamily.semiBold, color: margemMetaValue === v ? '#fff' : colors.text }}>{v}%</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}>
            <TouchableOpacity onPress={() => { setMargemMetaValue(textoMeta(d.margemMeta * 100)); setShowMargemMeta(false); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: colors.background, borderRadius: borderRadius.md }}>
              <Text style={{ color: colors.textSecondary, fontFamily: fontFamily.semiBold, fontSize: 14 }}>Fechar</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={async () => {
              // P2 fix: clamp para 5-95% antes de tocar em DB e AsyncStorage —
              // 150% ou negativo quebrava cálculo de pontoEquilibrio downstream.
              const safe = clampMeta(margemMetaValue);
              if (safe == null) { setShowMargemMeta(false); return; }
              setMargemMetaValue(safe);
              const val = parseDecimalBR(safe) / 100;
              // Sem mudança: não regrava (evita trocar 17,5% por 18% ao só abrir e salvar).
              const mudou = !(Math.abs(val - (Number(d.margemMeta) || 0)) < 0.0005);
              try {
                const db = await getDatabase();
                if (val > 0 && mudou) await db.runAsync('UPDATE configuracao SET lucro_desejado = ? WHERE id > 0', [val]);
              } catch (e) {
                if (typeof console !== 'undefined' && console.error) console.error('[HomeScreen.saveMargemMeta]', e);
              }
              try { await AsyncStorage.setItem(PREF_MARGEM_META, safe); } catch {}
              setShowMargemMeta(false);
              loadAll();
            }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: colors.success, borderRadius: borderRadius.md }}>
              <Text style={{ color: '#fff', fontFamily: fontFamily.semiBold, fontSize: 14 }}>Salvar e aplicar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      </TecladoNoModal>
    </Modal>
  </View>
  );
}

// Topo claro da Home (17/12/2026).
// Tour 7 (D01/I06): sem fontWeight '700' junto do DMSans-Bold. No Android o
// par faz o sistema procurar "DMSans-Bold_bold" e cair no Roboto Bold; o peso
// já vem da própria família (vale mesmo se o wrapper de Text não pegar).
const topoStyles = StyleSheet.create({
  topo: { backgroundColor: colors.background, paddingHorizontal: spacing.lg, paddingBottom: 4 },
  // Logo discreto: pequeno, em cima, longe do avatar (não parece a foto dela).
  logo: { width: 80, height: 19, marginBottom: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceTint, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarLetra: { fontSize: 16, fontFamily: fontFamily.bold, color: colors.primary },
  // Foto do Perfil dentro do círculo (36×36); se não carregar, volta a inicial.
  avatarFoto: { width: 36, height: 36, borderRadius: 18 },
  ola: { fontSize: 12, lineHeight: 16, fontFamily: fontFamily.regular, color: colors.textSecondary },
  nome: { fontSize: 17, lineHeight: 22, fontFamily: fontFamily.bold, color: colors.text },
  sub: { fontSize: 13, lineHeight: 17, fontFamily: fontFamily.medium, color: colors.textSecondary },
});

// Rodada 5 (regra nº 1): tudo menor na vertical. Cartão de resumo claro,
// números 18, linhas de produto ~48 px, atalhos 4×1 com círculo 40.
const simplesStyles = StyleSheet.create({
  resumo: {
    backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    padding: compact.cardPadding, marginTop: spacing.sm, marginBottom: spacing.sm,
  },
  resumoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  resumoRotulo: { flexShrink: 1, color: colors.text, fontSize: 13, lineHeight: 18, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  resumoNumeros: { flexDirection: 'row' },
  resumoAtualizando: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resumoAtualizandoTexto: { color: colors.textSecondary, fontSize: 12, fontFamily: fontFamily.medium },
  // Tour 8 (D01): rótulos no mesmo tamanho (antes "Lucro a cada R$ 100"
  // encolhia para caber numa linha); o que não cabe vai para 2 linhas e o
  // valor fica no pé da caixa, alinhado com os vizinhos.
  // Tour 9: rótulo curto em cima, valor, subtítulo pequeno embaixo.
  resumoNumero: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 4, gap: 2, justifyContent: 'space-between' },
  resumoNumeroDivisor: { borderLeftWidth: 1, borderLeftColor: colors.border },
  resumoValor: { fontSize: 17, lineHeight: 22, fontFamily: fontFamily.bold },
  resumoNumeroRotulo: { fontSize: 12, lineHeight: 15, fontFamily: fontFamily.medium, color: colors.textSecondary },
  resumoNumeroSub: { fontSize: 11, lineHeight: 14, fontFamily: fontFamily.regular, color: colors.textSecondary },
  atalhos: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  atalho: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  atalhoCirculo: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surfaceTint, alignItems: 'center', justifyContent: 'center' },
  atalhoCirculoDesktop: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primaryPale + '33' },
  // Passada final web 1.0.1 (print 003): em 360 px "WhatsApp" partia em "WhatsAp / p"; 11 px sem recuo cabe.
  atalhoTexto: { fontSize: 11, lineHeight: 14, fontFamily: fontFamily.medium, color: colors.text, textAlign: 'center', paddingHorizontal: 0 },
  secao: { marginBottom: 12 },
  secaoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, paddingBottom: 6 },
  secaoTitulo: { fontSize: compact.sectionTitle, fontFamily: fontFamily.bold, color: colors.text },
  secaoLink: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.primary },
  produtosCartao: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: compact.cardPadding },
  produto: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, minHeight: 48 },
  produtoDivisor: { borderTopWidth: 1, borderTopColor: colors.border },
  produtoInicial: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary + '14', alignItems: 'center', justifyContent: 'center' },
  produtoInicialRuim: { backgroundColor: colors.error + '14' },
  produtoInicialTexto: { fontSize: 13, fontFamily: fontFamily.bold, color: colors.primary },
  produtoNome: { fontSize: compact.body, fontFamily: fontFamily.medium, color: colors.text },
  produtoLucro: { fontSize: 11, lineHeight: 14, fontFamily: fontFamily.medium, marginTop: 1 },
  produtoPreco: { fontSize: compact.body, lineHeight: 18, fontFamily: fontFamily.semiBold, color: colors.text },
  linhas: { borderTopWidth: 1, borderTopColor: colors.border, marginBottom: 12 },
});

// UX 1.0.1 (foco na trilha): o resto da Home enquanto a pessoa está começando.
const OPACIDADE_FORA_DO_FOCO = 0.35;
function ForaDoFoco({ focoAtivo, opacidade, children }) {
  // Web: pointerEvents não tira do Tab — aria-hidden + inert no nó DOM.
  const ref = useRef(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const no = ref.current;
    aplicarForaDoFoco(no, focoAtivo);
    return () => aplicarForaDoFoco(no, false);
  }, [focoAtivo]);
  return (
    <Animated.View
      ref={ref}
      style={{ opacity: opacidade }}
      pointerEvents={focoAtivo ? 'none' : 'auto'}
      accessibilityElementsHidden={focoAtivo}
      importantForAccessibility={focoAtivo ? 'no-hide-descendants' : 'auto'}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Tour v8 (d-light-31): longe do "Fechar a trilha inteira" (eram colados).
  focoAviso: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm,
    paddingVertical: 6, paddingLeft: 12, paddingRight: 8,
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  focoAvisoTexto: { flex: 1, fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  verTudoTopo: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  verTudoTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.primary, textDecorationLine: 'underline' },
  doisNumeros: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  numeroCard: {
    flex: 1, backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md, minHeight: 96,
  },
  numeroRotulo: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  numeroValor: { fontSize: 18, fontFamily: fontFamily.bold, fontWeight: '700', marginTop: 4 },
  numeroSub: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  verMais: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    alignSelf: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    marginTop: spacing.md, minHeight: 44,
  },
  verMaisTexto: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary },
  container: { flex: 1, backgroundColor: colors.background },
  // Sessão 28 — paddingBottom 40→100 garante último card visível acima do BottomTab
  content: { padding: spacing.md, paddingBottom: 100, maxWidth: 960, alignSelf: 'center', width: '100%' },
  // Computador: a coluna padrão das telas de uma coluna (LARGURA_DESKTOP.coluna).
  contentDesktop: { maxWidth: LARGURA_DESKTOP.coluna + spacing.md * 2, paddingHorizontal: spacing.md, paddingTop: spacing.lg },
  // 17/12/2026: margens de 24 px no celular (antes 8 — "tudo muito junto").
  contentMobile: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 100 },

  // Sessão 29 — overrides mobile (apenas spacing). Áreas de toque ≥ 44pt preservadas.
  greetingRowMobile: { marginBottom: spacing.sm },
  greetingTextMobile: { fontSize: 18 },
  statusCardMobile: { padding: spacing.sm + 2, marginBottom: spacing.sm + 2 },
  kpiRowMobile: { gap: 6, marginBottom: spacing.sm + 2 },
  kpiCardMobile: { padding: spacing.sm + 2 },
  resumoRowMobile: { paddingVertical: spacing.sm, marginBottom: spacing.sm + 2 },
  acoesRowMobile: { marginBottom: spacing.sm + 2 },
  // Reduz altura da row mantendo área de toque mínima de 44pt (sm + 4 + ~24 do conteúdo ≈ 44).
  acaoBtnMobile: { paddingVertical: spacing.sm + 2 },
  featuredInsightMobile: { padding: spacing.sm + 2, marginBottom: spacing.sm + 2 },

  // APP-42 — segmented control filtro canal
  canalToggleRow: {
    flexDirection: 'row', gap: 6,
    backgroundColor: colors.surface,
    padding: 4, borderRadius: 22,
    marginBottom: spacing.sm,
    alignSelf: 'flex-start',
  },
  canalTogglePill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 18,
  },
  canalTogglePillActive: { backgroundColor: colors.primary },
  canalTogglePillText: { fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.semiBold },
  canalTogglePillTextActive: { color: '#fff' },

  // Greeting
  greetingRow: { marginBottom: spacing.md },
  greetingText: { fontSize: typography.title, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  greetingDesc: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },

  // Error banner — usado quando loadAll() falha. Cor coral/error + retry inline.
  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.error + '10', borderColor: colors.error + '40', borderWidth: 1,
    borderRadius: borderRadius.md, padding: spacing.sm + 2, marginBottom: spacing.md,
  },
  errorBannerTitle: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.error },
  errorBannerDesc: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  errorBannerBtn: {
    paddingHorizontal: spacing.sm + 2, paddingVertical: 6,
    backgroundColor: colors.error, borderRadius: borderRadius.sm,
  },
  errorBannerBtnText: { color: '#fff', fontSize: fonts.tiny, fontFamily: fontFamily.semiBold },

  // Custom header
  customHeader: {
    backgroundColor: colors.primary,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.md, paddingBottom: 10,
    minHeight: 56,
  },
  // Auditoria Play 12/2026: 36 → 44 (alvo de toque mínimo).
  headerIconBtn: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  // Rodada 4: sino e olho dentro de um círculo claro (40 visíveis, toque 44 com hitSlop).
  headerIconCirculo: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceTint, marginLeft: 2 },
  bellBadge: {
    position: 'absolute', top: 0, right: -2,
    backgroundColor: colors.error, borderRadius: 8,
    minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: colors.primary,
  },
  bellBadgeText: { fontSize: 10, fontWeight: '700', color: '#fff' },

  // Setup banner
  setupBanner: {
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, marginBottom: spacing.md,
  },
  setupBannerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  setupBannerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  setupIconCircle: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary + '12',
    alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm,
  },
  setupBannerTitle: { fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  setupBannerDetail: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary },
  setupBannerPct: { fontSize: 15, fontFamily: fontFamily.extraBold, fontWeight: '800', color: colors.primary },
  setupBarBg: { height: 6, backgroundColor: colors.primary + '12', borderRadius: 3, overflow: 'hidden' },
  setupBarFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  setupFinAlert: {
    marginTop: spacing.sm, backgroundColor: colors.coral + '10', borderRadius: borderRadius.sm,
    padding: spacing.sm, flexDirection: 'row', alignItems: 'center',
  },
  setupFinAlertText: { fontSize: fonts.tiny, fontFamily: fontFamily.medium, color: colors.primary, flex: 1 },

  // Status — refinamento visual 09/09: sem sombra, borda 1px (regra: sombra só em modal/FAB).
  statusCard: {
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, marginBottom: spacing.lg,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center' },
  statusIconCircle: {
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm,
  },
  statusBody: { flex: 1 },
  statusText: { fontSize: fonts.body, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  statusDetail: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  progressBarBg: {
    height: 4, backgroundColor: colors.border, borderRadius: 2, marginTop: spacing.sm, overflow: 'hidden',
  },
  progressBarFill: { height: 4, borderRadius: 2 },
  ctaBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: spacing.sm, borderRadius: borderRadius.md, marginTop: spacing.sm,
  },
  ctaBtnText: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff', flexShrink: 1, textAlign: 'center' },

  // KPIs — refinamento visual 09/09: título de seção vem do token único
  // (13/600 uppercase, tracking 0.6, 8px abaixo) em vez da escala por densidade.
  sectionTitle: {
    fontSize: typography.section, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.6,
    marginBottom: 8, marginTop: spacing.xs,
  },
  kpiRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: GAP, marginBottom: spacing.md,
  },
  kpiRowDesktop: {
    gap: 16,
  },
  // Refinamento visual 09/09: sem sombra; borda 1px + raio 10 (mesmo tratamento dos cards de lista).
  kpiCard: {
    width: '48.5%', minWidth: 150,
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
    padding: spacing.md,
    minHeight: 96,
  },
  kpiCardDesktop: {
    width: undefined, flex: 1, minWidth: 200,
  },
  kpiHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  kpiLabel: { flex: 1, fontSize: typography.caption, fontFamily: fontFamily.medium, color: colors.textSecondary },
  kpiCaption: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.disabled },
  kpiValue: { fontSize: typography.value, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  kpiMeta: { fontSize: typography.caption, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 6 },
  kpiBenchBar: { height: 4, borderRadius: 2, marginTop: 10 },
  benchmarkRef: { fontSize: 10, fontFamily: fontFamily.regular, color: colors.textSecondary, marginBottom: spacing.sm, marginTop: -4 },

  // Resumo — "tira de contadores": 4 números, sem borda de card (regra: cor só com significado).
  resumoRow: {
    flexDirection: 'row', justifyContent: 'space-around',
    paddingVertical: spacing.md, marginBottom: spacing.lg,
  },
  resumoItem: { alignItems: 'center', flex: 1 },
  resumoValue: { fontSize: typography.value, fontFamily: fontFamily.semiBold, fontWeight: '600', ...numeric },
  resumoLabel: { fontSize: typography.caption, fontFamily: fontFamily.medium, color: colors.textSecondary, marginTop: 2 },

  // Alertas / Pendências
  alertsCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, overflow: 'hidden',
    marginBottom: spacing.lg,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 1,
  },
  alertRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2,
  },
  alertRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  alertIconCircle: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm,
  },
  alertBody: { flex: 1, marginRight: spacing.xs },
  alertText: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  alertDesc: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },

  // Analysis locked
  analysisLocked: {
    backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, alignItems: 'center', marginBottom: spacing.md,
  },
  lockedIconCircle: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: colors.border + '40',
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm,
  },
  analysisLockedTitle: { fontSize: fonts.body, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 4 },
  analysisLockedDesc: { fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', lineHeight: 18 },
  analysisLockedCta: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md, marginTop: spacing.md,
  },
  analysisLockedCtaText: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff' },

  // Ações rápidas — botões secundários em linha (desktop) / grade 2x2 (mobile).
  acoesRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm,
  },
  acoesRowMobile: {
    gap: spacing.sm,
  },
  acaoBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.sm + 4, minHeight: 44,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    backgroundColor: colors.surface,
    flexGrow: 1, flexBasis: '23%', minWidth: 150,
  },
  acaoBtnMobile: {
    flexBasis: '47%', minWidth: 0,
  },
  acaoLabel: { fontSize: typography.body, fontFamily: fontFamily.medium, color: colors.text, textAlign: 'center' },

  // Insights
  insightCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    padding: 12, backgroundColor: colors.surface, borderRadius: 10,
    marginBottom: 6, borderLeftWidth: 3,
  },
  insightTitle: {
    fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.text, marginBottom: 2, lineHeight: 18,
  },
  insightText: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary, lineHeight: 17 },
  // Audit P1 (Fase 2 - Fix #5): CTA inline em insights navegáveis.
  insightCta: {
    fontSize: 12, fontFamily: fontFamily.semiBold, fontWeight: '600',
    marginTop: 4,
  },

  // Featured Insight Banner (P1-12) — destaque visual no topo da Home
  featuredInsight: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    padding: spacing.md, borderRadius: borderRadius.md,
    borderLeftWidth: 4, marginBottom: spacing.md,
  },
  featuredInsightIcon: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  featuredInsightTitle: {
    fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.text, marginBottom: 3,
  },
  featuredInsightText: {
    fontSize: fonts.small, fontFamily: fontFamily.regular,
    color: colors.textSecondary, lineHeight: 18,
  },
  featuredInsightCta: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600',
    marginTop: 6,
  },

  // Notification panel — mobile (bottom sheet)
  notifOverlay: {
    flex: 1, justifyContent: 'flex-end',
  },
  notifBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.4)',
  },
  // 2ª rodada web 26/12: no web o fundo ficava com largura 0 (o overlay
  // centraliza os filhos): não escurecia e tocar fora não fechava.
  notifBackdropWeb: {
    ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)',
  },
  notifPanel: {
    backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    maxHeight: '70%', paddingBottom: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15, shadowRadius: 12, elevation: 10,
  },
  // Sessão 28.16: web/desktop — modal centralizado com largura limitada (não mais barra full-width feia)
  notifOverlayWeb: {
    flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20,
  },
  notifPanelWeb: {
    backgroundColor: colors.surface, borderRadius: 16,
    width: '100%', maxWidth: 480, maxHeight: '80%',
    paddingBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18, shadowRadius: 24, elevation: 14,
    overflow: 'hidden',
    position: 'absolute', top: '10%', alignSelf: 'center',
  },
  notifHandle: {
    width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: 'center', marginTop: 10, marginBottom: 6,
  },
  notifHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm + 4,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  notifHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notifTitle: { fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  notifBadge: {
    backgroundColor: colors.error, borderRadius: 10,
    minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 6,
  },
  notifBadgeText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  notifList: { paddingHorizontal: spacing.lg },
  notifItem: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.sm + 4,
  },
  notifItemBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  notifIcon: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm,
  },
  notifBody: { flex: 1, marginRight: spacing.xs },
  notifItemTitle: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, lineHeight: 20 },
  notifItemDesc: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2, lineHeight: 18 },
  notifPreci: { marginTop: spacing.sm, marginBottom: spacing.xs },
});
