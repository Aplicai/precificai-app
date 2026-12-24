import React, { useState, useCallback, useEffect, useRef } from 'react';
import { contagemSemOcultos } from '../utils/secoesOtimistas';
import { View, Text, SectionList, ScrollView, StyleSheet, TouchableOpacity, Alert, TextInput, Modal, Platform, RefreshControl } from 'react-native';
import { aoVoltarAoApp } from '../utils/aoVoltarAoApp';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDatabase } from '../database/database';
import { clearQueryCache } from '../database/supabaseDb';
import { excluirPaiPrimeiro } from '../utils/gravacaoSegura';
import FAB from '../components/FAB';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import { aplicarCustosPreparos } from '../services/cascadeRecalc';
import { formatCurrency, formatPercentBR, converterParaBase, normalizeSearch, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, calcCMVPercentual, getTipoVenda, buildPricingConfig, formatMargem } from '../utils/calculations';
import { calcLucroVendaConfig } from '../utils/breakeven';
import SearchBar from '../components/SearchBar';
import EmptyState from '../components/EmptyState';
import Skeleton from '../components/Skeleton';
import UndoToast from '../components/UndoToast';
import SortMenu from '../components/SortMenu';
import BulkActionBar from '../components/BulkActionBar';
import CategoryPickerModal from '../components/CategoryPickerModal';
import InfoToast from '../components/InfoToast';
import HighlightedText from '../components/HighlightedText';
import usePersistedState from '../hooks/usePersistedState';
import useListDensity from '../hooks/useListDensity';
import BulkPriceAdjustModal from '../components/BulkPriceAdjustModal';
import { exportToCSV, isCsvExportSupported } from '../utils/exportCsv';
import ItemPreviewModal from '../components/ItemPreviewModal';
import EntityCreateModal from '../components/EntityCreateModal';
import { tipoDeVazio } from '../utils/vazioDaLista';
import { embalagemDeliveryDoProduto } from '../utils/deliveryAdapter';
import { rowsOrThrow } from '../database/dbResult';
import { formatTimeAgo } from '../utils/timeAgo';
import ViewModeToggle from '../components/ViewModeToggle';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useUndoableDelete from '../hooks/useUndoableDelete';
import useBulkSelection from '../hooks/useBulkSelection';
import { mensagemErroSalvar } from '../utils/planGate';
import { exigirEscrita } from '../utils/somenteLeitura';
// Sprint 2 S5 — checagem central de dependências antes de delete (audit P0-05).
// Para produtos, o blocker crítico é "vendas registradas" — aviso de soft-delete recomendado.
import { contarDependencias, formatarMensagemDeps } from '../services/dependenciesService';
import { t } from '../i18n/pt-BR';
import { subscribeDataChanged } from '../utils/dataSync';
import { supabase } from '../config/supabase';
import { checkActivation, checkPrimeiroPreco } from '../utils/marketing';
import { resolverMargemMeta, classificarMargem, FAIXA_ATENCAO_MARGEM } from '../utils/margemMeta';
import TecladoNoModal from '../components/TecladoNoModal';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { itemDoProduto } from '../utils/cardapio';
import { showToast } from '../utils/toastBus';
import { planoOrganizarCategorias } from '../utils/categoriaAutomatica';
import { categoriaAutomaticaId } from '../services/montarReceitaService';
import { contagem } from '../utils/plural';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../contexts/AuthContext';
import PreciToFraco from '../components/preci/PreciToFraco';
import PreciFaixa from '../components/preci/PreciFaixa';
import PreciDica from '../components/preci/PreciDica';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import { ehErroDeConexao, aparelhoOnline } from '../utils/cargaSegura';
import { dicaDaTela, faixaVisivel } from '../components/preci/faixa';
import { toFracoAgora, toFracoJaMostrado, marcarToFracoMostrado, produtoNoPrejuizo } from '../components/preci/regras';
import { estaSomenteLeitura } from '../utils/somenteLeitura';
import { CHAVE_CACHE_PRODUTOS, TEXTO_PRODUTOS_OFFLINE, podeGuardarCacheProdutos, serializarCacheProdutos, lerCacheProdutos, secoesDoCacheProdutos } from '../utils/cacheProdutos';
import { corDaCategoria, COR_SEM_CATEGORIA } from '../utils/corCategoria';
import useReduzirMovimento from '../hooks/useReduzirMovimento';
import { alternarExpandido, linhasDoProdutoExpandido } from '../utils/produtoExpandido';
import { animarProximoLayout } from '../utils/animarLayout';
import { hitSlopPara, CHIP_TOCAVEL_MINIMO } from '../utils/alvoToque';

const YELLOW = '#E6A800';

// Faixas da meta de margem: regra única em utils/margemMeta.js (a mesma do
// Painel e de "Margem Baixa"). -1 = sem preço cadastrado; -2 = sem receita
// (produto do cardápio ainda sem ingrediente: custo 0 daria lucro de mentira).
const MARGEM_SEM_RECEITA = -2;
function getMargemClass(margem, meta) {
  if (margem === MARGEM_SEM_RECEITA) return 'sem_receita';
  if (margem === -1) return 'sem_preco';
  // E09: classifica pelo percentual como aparece na tela (uma casa decimal):
  // quem mostra "15,0%" cai em "15% ou mais", nunca na faixa de baixo.
  const m = typeof margem === 'number' && Number.isFinite(margem) ? Math.round(margem * 1000) / 1000 : margem;
  return classificarMargem(m, meta) || 'sem_preco';
}

const HEALTH = {
  acima: { cor: colors.success, bg: colors.success + '12', borda: colors.success + '50' },
  medio: { cor: YELLOW, bg: YELLOW + '18', borda: YELLOW + '60' },
  abaixo: { cor: colors.error, bg: colors.error + '12', borda: colors.error + '50' },
  sem_preco: { cor: colors.disabled, bg: colors.disabled + '0C', borda: colors.disabled + '40' },
  sem_receita: { cor: colors.primary, bg: colors.primary + '08', borda: colors.primary + '45' },
};

function getHealthColor(margem, meta) { return HEALTH[getMargemClass(margem, meta)].cor; }
function getHealthBgColor(margem, meta) { return HEALTH[getMargemClass(margem, meta)].bg; }
function getHealthBorderColor(margem, meta) { return HEALTH[getMargemClass(margem, meta)].borda; }

// Ordenação da lista (P1-22). Module-level pra rodar também na renderização:
// trocar pra "Menor margem" reordena na hora, sem esperar o loadData (que é
// throttled e podia nem rodar de novo).
const cmpNome = (a, b) => (a || '').localeCompare(b || '', 'pt-BR', { sensitivity: 'base' });
const PRODUTO_SORT_FNS = {
  nome_asc: (a, b) => cmpNome(a.nome, b.nome),
  nome_desc: (a, b) => cmpNome(b.nome, a.nome),
  recentes: (a, b) => (b.id || 0) - (a.id || 0),
  modificados: (a, b) => {
    // P3-I — updated_at DESC (mais recentes primeiro). Strings ISO comparam corretamente
    const au = a.updated_at || '';
    const bu = b.updated_at || '';
    if (au === bu) return cmpNome(a.nome, b.nome);
    return bu.localeCompare(au);
  },
  favoritos: (a, b) => {
    // P3-H — favoritos primeiro, depois nome ASC
    const fa = a.favorito ? 1 : 0, fb = b.favorito ? 1 : 0;
    if (fa !== fb) return fb - fa;
    return cmpNome(a.nome, b.nome);
  },
  preco_desc: (a, b) => (b.precoVenda || 0) - (a.precoVenda || 0),
  preco_asc: (a, b) => (a.precoVenda || 0) - (b.precoVenda || 0),
  lucro_desc: (a, b) => (b.lucro || 0) - (a.lucro || 0),
  margem_asc: (a, b) => {
    // Margem -1 (sem preço) e -2 (sem receita) vão para o fim
    const am = a.margem === -1 || a.margem === -2 ? Infinity : a.margem;
    const bm = b.margem === -1 || b.margem === -2 ? Infinity : b.margem;
    if (am === bm) return cmpNome(a.nome, b.nome);
    return am - bm;
  },
};
function getProdutoSortFn(sortBy) {
  return PRODUTO_SORT_FNS[sortBy] || PRODUTO_SORT_FNS.nome_asc;
}

// Duplicar/Excluir da grade: cresce até 48 na vertical e 4 de cada lado
// (os dois ficam a 8 um do outro, sem sobrepor a área de clique).
const HIT_ACAO_GRADE = { ...hitSlopPara(48, 32), left: 4, right: 4 };

/**
 * Tour v5 (207): a fala da Precí na espiada do produto, conforme o lucro dele.
 * Prejuízo de verdade é a única com a reação 'fraco'.
 */
function falaPreviewProduto(p, margemMeta) {
  if (!p) return null;
  if (p.semReceita || p.margem === -2) return { texto: 'Falta a receita desse produto e sem ela eu não sei quanto ele custa.', reacao: 'atencao' };
  if (!(Number(p.preco_venda) > 0) || p.margem === -1) return { texto: 'Esse produto ainda está sem preço de venda, toque em Editar para colocar.', reacao: 'lupa' };
  if (Number(p.lucro) < 0) return { texto: 'Cada venda desse produto tira dinheiro do seu bolso, toque em Editar que eu ajudo.', reacao: 'fraco' };
  if (getMargemClass(p.margemParaMeta ?? p.margem, margemMeta) === 'abaixo') return { texto: 'O lucro desse produto está apertado, vale rever o preço.', reacao: 'preocupa' };
  return { texto: 'Esse produto está com o preço no ponto, pode vender sem medo!', reacao: 'lucro' };
}

export default function ProdutosListScreen({ navigation, route }) {
  const { isDesktop } = useResponsiveLayout();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const [sections, setSections] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [filtroCategoria, setFiltroCategoria] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [novaCategoria, setNovaCategoria] = useState('');
  // Tour v5 (prints 151/152): fechar o "Nova categoria" sem salvar deixava o
  // texto guardado, e ele se juntava ao da vez seguinte ("LaticiniosLaticinios").
  // Fechou (cancelar, fundo, voltar do Android ou salvar) → campo limpo.
  useEffect(() => { if (!modalVisible) setNovaCategoria(''); }, [modalVisible]);
  const [busca, setBusca] = useState('');
  // margemMeta null até a config chegar: os chips de filtro não mostram um
  // "Lucro ≥15%" provisório que depois vira 20%.
  const [config, setConfig] = useState({ despFixasPerc: 0, despVarPerc: 0, margemMeta: null });
  const [confirmDelete, setConfirmDelete] = useState(null);
  const undoDelete = useUndoableDelete();
  const [sortBy, setSortBy] = usePersistedState('produtos.sortBy', 'nome_asc');
  const [viewMode, setViewMode] = usePersistedState('produtos.viewMode', 'list');
  // Sessão 28.x — filtro por faixa de lucro clicável. Valores: null | 'acima' | 'medio' | 'abaixo' | 'sem_preco'.
  // Persiste entre navegações pela mesma chave usada pra sortBy/viewMode.
  const [filtroLucro, setFiltroLucro] = usePersistedState('produtos.filtroLucro', null);
  const [totalSemReceita, setTotalSemReceita] = useState(0);
  const [planoCategorias, setPlanoCategorias] = useState([]);
  const [organizando, setOrganizando] = useState(false);
  // Celular: categorias e faixas de lucro ficam numa janela "Filtrar" (antes
  // eram 2 faixas de chips + "Importar cardápio" + números acima da lista).
  const [filtroSheetVisible, setFiltroSheetVisible] = useState(false);
  // Bug fix: no mobile o grid renderiza apenas chips com preço (sem nome). Força lista no mobile.
  const isGrid = isDesktop;
  const { rowOverride, nameOverride, isCompact, rowMinHeight, titleFontSize, listItemSubtitleFontSize } = useListDensity();
  const bulk = useBulkSelection();
  const [totalProdutos, setTotalProdutos] = useState(0);
  // Mapa de cores por categoria ID
  const [catColorMap, setCatColorMap] = useState({});
  // Seções recolhidas
  const [collapsedSections, setCollapsedSections] = useState({});
  // Desktop grid seções recolhidas
  const [collapsedDesktop, setCollapsedDesktop] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  // Tour 18 (rodada 19): aberta sem internet, a lista mostra a última carga
  // boa desta conta (utils/cacheProdutos) com o aviso de sem conexão.
  const { user: usuario } = useAuth() || {};
  const userIdRef = useRef(usuario?.id || null);
  userIdRef.current = usuario?.id || null;
  const carregouOkRef = useRef(false);
  const [mostrandoCache, setMostrandoCache] = useState(false);
  const [loadErrorRede, setLoadErrorRede] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  // UX 1.0.1 ("expandir no lugar"): no celular, tocar num produto abre os
  // números dele no próprio cartão (um por vez); "Abrir ficha" leva à ficha.
  const [expandidoId, setExpandidoId] = useState(null);
  const reduzirMovimento = useReduzirMovimento();
  const [infoToast, setInfoToast] = useState(null);
  // Sessão 28.9 — modal popup pra Novo / Editar Produto (substitui navegação à tela cheia)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  // Teste grátis / só leitura (10/12/2026): não há mais teto de produtos. No
  // só leitura, criar/duplicar/editar abre a janela de assinatura
  // (exigirEscrita); excluir continua liberado.
  function abrirCriacao() {
    if (!exigirEscrita()) return;
    setEditingId(null);
    setShowCreateModal(true);
  }
  function abrirEdicao(id) { setEditingId(id); setShowCreateModal(true); }
  // Fase B da Precí (.specs/plans/preci-interacoes.md): "Opa, prejuízo!" no produto
  // que mais perde por venda. 1 vez por sessão do app, só com a lista pronta
  // (sem erro/cache, sem busca, filtro ou seleção em massa). Some ao sair da tela.
  const [toFraco, setToFraco] = useState(null);
  // Cardápio com IA (docs/ia-importar/contrato.md): a Entrada abre já na escolha do arquivo.
  function importarCardapio() {
    if (!exigirEscrita()) return;
    try { navigation.navigate('Entrada', { modo: 'proximo', abrirCardapio: true, k: Date.now() }); } catch (_) { /* rota indisponível */ }
  }
  // "Montar com IA" (rodada 3): o mesmo fluxo da Entrada no modo próximo
  // produto; com o nome já digitado no novo produto, começa montando ele.
  function montarComIA(nome) {
    if (!exigirEscrita()) return;
    const pedido = String(nome || '').trim();
    setShowCreateModal(false);
    setEditingId(null);
    try { navigation.navigate('Entrada', { modo: 'proximo', ...(pedido.length >= 2 ? { pedido } : {}), k: Date.now() }); } catch (_) { /* rota indisponível */ }
  }
  // Produto sem receita (veio do cardápio): a Entrada monta a receita e completa ESTE produto.
  function calcularReceita(item) {
    if (!exigirEscrita()) return;
    try { navigation.navigate('Entrada', { modo: 'proximo', itemCardapio: itemDoProduto(item), k: Date.now() }); } catch (_) { /* rota indisponível */ }
  }
  // Início › "N produtos sem receita" › Ver todos: abre já filtrado.
  useEffect(() => {
    const f = route?.params?.filtro;
    if (f === 'sem_receita') setFiltroLucro('sem_receita');
  }, [route?.params?.filtro, route?.params?.k]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleDesktopSection(key) { setCollapsedDesktop(prev => ({...prev, [key]: !prev[key]})); }

  async function handleRefresh() {
    // Puxar para atualizar = ler de novo do servidor (o cache de 45 s pode ter
    // o que mudou em outro aparelho).
    try { clearQueryCache(); } catch (_) {}
    setRefreshing(true);
    try { await loadData(true); } finally { setRefreshing(false); }
  }

  // Sessão 28.54 — throttle: useFocusEffect + focus listener + visibilitychange
  // estavam chamando loadData 3x sequenciais a cada focus (12 queries × 3 = 36
  // queries em milissegundos). Throttle 500ms reduz a apenas 1 carga.
  const lastLoadRef = useRef(0);
  // Ref pro loadData da renderização atual: o useCallback([]) prendia o
  // loadData do 1º render (sortBy/filtro/busca antigos).
  const loadDataRef = useRef(null);
  loadDataRef.current = loadData;
  const loadDataThrottled = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastLoadRef.current < 500) return;
    lastLoadRef.current = now;
    return loadDataRef.current && loadDataRef.current();
  }, []);

  // Sessão 28.46: extraído pra rodar via useFocusEffect E via focus listener
  // (useFocusEffect flaky no web). Antes user voltava de criar embalagem/insumo
  // dentro do modal e a aba ficava na list (Embalagens/Insumos) ao invés de
  // reabrir o modal aqui.
  const checkReopenAndOpen = useCallback(async () => {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
      if (!raw) return;
      const info = JSON.parse(raw);
      // Cascata 3 níveis: NÃO consumir a flag se for de OUTRA tab. Antes
      // removíamos sempre, então uma flag mode 'preparo' que aterrissasse aqui
      // (ou vice-versa) era destruída e o retorno do pai não reabria o modal.
      if (info?.mode !== 'produto') return;
      await AsyncStorage.removeItem('reopenEntityModalAfterEdit');
      if (!info?.ts || (Date.now() - info.ts) > 5 * 60 * 1000) return;
      if (info.draft) {
        try { await AsyncStorage.setItem('entityDraftToRestore', JSON.stringify({ mode: 'produto', editId: info.editId || null, draft: info.draft, ts: Date.now() })); } catch {}
      }
      // Sessão 28.52: cascata 3 níveis — se vem com reopenNestedPreparo,
      // guarda em key separada pra EntityCreateModal abrir o nested ao montar.
      // Sessão 28.36: incluir parentProdutoId pra escopo (evita reabrir em produto errado).
      if (info.reopenNestedPreparo) {
        try {
          await AsyncStorage.setItem('reopenNestedPreparoOnMount', JSON.stringify({
            ...info.reopenNestedPreparo,
            parentProdutoId: info.editId || null,
            ts: Date.now(),
          }));
        } catch {}
      }
      setEditingId(info.editId || null);
      setShowCreateModal(true);
    } catch {}
  }, []);

  // Sessão 28.46: focus listener fallback + dataSync subscribe + visibilitychange
  // Sessão 28.54: usar loadDataThrottled (skip se carregou nos últimos 500ms)
  useEffect(() => {
    const unsub = subscribeDataChanged((table) => {
      if (table === 'produtos') loadDataThrottled();
    });
    const unsubFocus = navigation.addListener('focus', () => {
      loadDataThrottled();
      checkReopenAndOpen();
    });
    let onVis;
    if (typeof document !== 'undefined' && document.addEventListener) {
      onVis = () => {
        if (!document.hidden) {
          loadDataThrottled();
          checkReopenAndOpen();
        }
      };
      document.addEventListener('visibilitychange', onVis);
    }
    // App instalado: o mesmo recarregamento quando o app volta ao primeiro plano.
    const pararAoVoltar = aoVoltarAoApp(() => { loadDataThrottled(); checkReopenAndOpen(); });
    return () => {
      pararAoVoltar();
      unsub();
      unsubFocus();
      if (onVis && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [navigation, checkReopenAndOpen, loadDataThrottled]);

  useEffect(() => {
    if (!isFocused || toFracoJaMostrado()) return;
    const p = toFracoAgora({
      produtos: sections.flatMap((sec) => sec.data || []),
      carregando: loading, erro: !!loadError, offline: mostrandoCache, selecionando: bulk.active,
      buscando: !!busca.trim(), filtrando: !!filtroLucro || filtroCategoria !== null,
      leitura: estaSomenteLeitura(),
    });
    if (p) { marcarToFracoMostrado(); setToFraco(p); }
  }, [isFocused, sections, loading, loadError, mostrandoCache, bulk.active, busca, filtroLucro, filtroCategoria]);
  useEffect(() => { if (!isFocused) setToFraco(null); }, [isFocused]);

  useFocusEffect(useCallback(() => {
    loadDataThrottled();
    checkReopenAndOpen();
    // Sessão 28.17: deep-link de outras telas (Relatório etc) que querem abrir
    // a edição do produto direto no modal — uso o param `openProductEdit`.
    try {
      const navState = navigation.getState && navigation.getState();
      const route = navState?.routes?.[navState.index];
      const productEditId = route?.params?.openProductEdit;
      if (productEditId) {
        setEditingId(productEditId);
        setShowCreateModal(true);
        // Limpa o param pra não reabrir em focos futuros
        navigation.setParams({ openProductEdit: undefined });
      }
      // AUDITORIA UX: unifica os 2 fluxos de criar produto — o "Novo produto" do
      // Painel agora abre ESTE modal (via openNovoProduto) em vez da tela cheia.
      if (route?.params?.openNovoProduto) {
        navigation.setParams({ openNovoProduto: undefined });
        abrirCriacao();
      }
    } catch {}
    return () => setConfirmDelete(null);
  }, [filtroCategoria, busca, sortBy, navigation, checkReopenAndOpen, loadDataThrottled]));

  async function loadData() {
    setLoading(true);
    setLoadError(null);
    try {
    const db = await getDatabase();

    const [fixas, variaveis, fat, cats, prods, rawProdIngs, rawMPs, rawProdPreps, rawPreparos, rawProdEmbs, rawEmbalagens, configRows] = await Promise.all([
      db.getAllAsync('SELECT * FROM despesas_fixas'),
      db.getAllAsync('SELECT * FROM despesas_variaveis'),
      db.getAllAsync('SELECT * FROM faturamento_mensal'),
      db.getAllAsync('SELECT * FROM categorias_produtos ORDER BY nome'),
      db.getAllAsync('SELECT * FROM produtos ORDER BY nome'),
      db.getAllAsync('SELECT * FROM produto_ingredientes'),
      db.getAllAsync('SELECT * FROM materias_primas'),
      db.getAllAsync('SELECT * FROM produto_preparos'),
      // Custo das receitas base refeito dos preços atuais (gravado pode estar velho).
      db.getAllAsync('SELECT * FROM preparos').then(rows => aplicarCustosPreparos(db, rows)),
      db.getAllAsync('SELECT * FROM produto_embalagens'),
      db.getAllAsync('SELECT * FROM embalagens'),
      db.getAllAsync('SELECT * FROM configuracao'),
    ]);
    // Falha de leitura vira erro (banner "Tentar de novo"), nunca "Nenhum produto ainda".
    [fixas, variaveis, fat, cats, prods, rawProdIngs, rawMPs, rawProdPreps, rawPreparos, rawProdEmbs, rawEmbalagens, configRows].forEach(rowsOrThrow);

    // Build lookup maps for JOINs in JS
    const mpMap = {};
    (rawMPs || []).forEach(mp => { mpMap[mp.id] = mp; });
    const prepMap = {};
    (rawPreparos || []).forEach(pr => { prepMap[pr.id] = pr; });
    const embMap = {};
    (rawEmbalagens || []).forEach(em => { embMap[em.id] = em; });

    const allIngs = (rawProdIngs || []).map(pi => {
      const mp = mpMap[pi.materia_prima_id] || {};
      return { produto_id: pi.produto_id, quantidade_utilizada: pi.quantidade_utilizada, preco_por_kg: mp.preco_por_kg || 0, unidade_medida: mp.unidade_medida || 'g' };
    });
    const allPreps = (rawProdPreps || []).map(pp => {
      const pr = prepMap[pp.preparo_id] || {};
      return { produto_id: pp.produto_id, quantidade_utilizada: pp.quantidade_utilizada, custo_por_kg: pr.custo_por_kg || 0, unidade_medida: pr.unidade_medida || 'g' };
    });
    const allEmbs = (rawProdEmbs || []).map(pe => {
      const em = embMap[pe.embalagem_id] || {};
      return { produto_id: pe.produto_id, quantidade_utilizada: pe.quantidade_utilizada, preco_unitario: em.preco_unitario || 0 };
    });

    // Mesma config do preço (buildPricingConfig): custos do mês %, custos por
    // venda % e perdas (margem_seguranca). O lucro tira TUDO, igual à Home.
    const pc = buildPricingConfig({ cfgs: configRows, fixas, vars: variaveis, fat });
    const dfPerc = pc.despFixasPerc;
    const totalVar = pc.despVarPerc;
    const margemMeta = resolverMargemMeta(configRows?.[0]?.lucro_desejado);
    setConfig({ despFixasPerc: dfPerc, despVarPerc: totalVar, margemMeta });

    setCategorias(cats);

    // Monta mapa de cores fixo por ID
    const colorMap = {};
    // Uma fonte de cor por categoria (utils/corCategoria): a mesma em todas as telas.
    cats.forEach((c) => { colorMap[c.id] = corDaCategoria(c.nome); });
    colorMap['null'] = COR_SEM_CATEGORIA;
    setCatColorMap(colorMap);

    // Build lookup maps for O(1) access
    const ingsByProd = {};
    (allIngs || []).forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
    const prepsByProd = {};
    (allPreps || []).forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });
    const embsByProd = {};
    (allEmbs || []).forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });

    let prodsFiltrados = prods;
    if (busca.trim()) {
      const termo = normalizeSearch(busca);
      prodsFiltrados = prods.filter(p => normalizeSearch(p.nome).includes(termo));
    }

    const result = [];
    for (const p of prodsFiltrados) {
      const ings = ingsByProd[p.id] || [];
      const custoIng = ings.reduce((a, i) => {
        return a + calcCustoIngrediente(i.preco_por_kg, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida);
      }, 0);

      const preps = prepsByProd[p.id] || [];
      const custoPr = preps.reduce((a, pp) => {
        return a + calcCustoPreparo(pp.custo_por_kg, pp.quantidade_utilizada, pp.unidade_medida || 'g');
      }, 0);

      const embs = embsByProd[p.id] || [];
      const custoEmb = embs.reduce((a, e) => a + e.preco_unitario * e.quantidade_utilizada, 0);

      const custoTotal = custoIng + custoPr + custoEmb;
      // Sem nenhum item: "Falta a receita" (custo 0 daria um lucro que não existe).
      const semReceita = !ings.length && !preps.length && !embs.length;
      const custoUn = custoTotal / getDivisorRendimento(p);
      const precoVenda = p.preco_venda || 0;
      // Sessão 28.9 — Auditoria P0-02: usar funções centrais
      const despFixasVal = precoVenda * dfPerc;
      const despVarVal = precoVenda * totalVar;
      // Lucro da venda com ingredientes, embalagem, perdas, custos do mês e
      // taxas tirados (breakeven.calcLucroVendaConfig, a conta da Home).
      const venda = calcLucroVendaConfig(precoVenda, custoUn, pc);
      const lucro = precoVenda > 0 ? venda.lucro : -custoUn * (1 + (pc.margemSeguranca || 0));
      const cmv = calcCMVPercentual(custoUn, precoVenda);
      // -1 = sentinel "sem preço" (a margem seria 0, mas a UI distingue)
      const margem = semReceita ? MARGEM_SEM_RECEITA : precoVenda > 0 ? venda.margem : -1;
      // Para comparar com a meta: o preço gravado é arredondado ao centavo e
      // pode ficar meio centavo abaixo do exato (Home faz igual).
      const margemParaMeta = semReceita || !(precoVenda > 0) ? margem : venda.margemParaMeta;
      // Design embalagem-delivery-no-produto (2026-09-09) — ícone de delivery no
      // card quando o produto tem embalagem de delivery própria. embMap já
      // carrega TODAS as embalagens (usado acima pra custo de balcão).
      // 2026-10: o produto pode levar várias (embalagens_delivery) — o helper
      // soma todas e cai no par legado em produto salvo antes da lista.
      const embDelivery = embalagemDeliveryDoProduto(p, embMap);
      const embDeliveryCusto = embDelivery.custo;
      const temEmbDelivery = embDelivery.itens.length > 0;
      result.push({ ...p, custoTotal: custoUn, precoVenda, lucro: semReceita ? null : lucro, cmv, despFixasVal, despVarVal, margem, margemParaMeta, semReceita, embDeliveryCusto, temEmbDelivery });
    }

    setTotalProdutos(result.length);
    setTotalSemReceita(result.filter((x) => x.semReceita).length);
    setPlanoCategorias(planoOrganizarCategorias(result));
    checkPrimeiroPreco(supabase);
    checkActivation(supabase);

    // Aplicar ordenação P1-22
    result.sort(getProdutoSortFn(sortBy));

    const grouped = {};
    const semCategoria = { id: null, nome: 'Sem categoria' };

    cats.forEach(c => { grouped[c.id] = { ...c, data: [] }; });
    grouped['null'] = { ...semCategoria, data: [] };

    result.forEach(p => {
      const catId = p.categoria_id || 'null';
      if (grouped[catId]) {
        // Tour v6 (226): a prévia e o CSV liam categoria_nome, que o SELECT *
        // de produtos não traz — saía "Sem categoria" para quem está em BOLOS.
        if (catId !== 'null' && !p.categoria_nome) p.categoria_nome = grouped[catId].nome;
        grouped[catId].data.push(p);
      } else {
        grouped['null'].data.push(p);
      }
    });

    let secs = Object.values(grouped)
      .filter(g => g.data.length > 0 || (filtroCategoria !== null && filtroCategoria === g.id))
      .sort((a, b) => {
        if (a.id === null) return 1;
        if (b.id === null) return -1;
        return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
      })
      .map((g) => ({
        title: g.nome,
        catId: g.id,
        catColor: colorMap[g.id] || colors.disabled,
        data: g.data,
        totalCount: g.data.length,
      }));

    if (filtroCategoria !== null) {
      secs = secs.filter(s => s.catId === filtroCategoria);
    }

    setSections(secs);
    carregouOkRef.current = true;
    setMostrandoCache(false);
    if (podeGuardarCacheProdutos({ busca, filtroCategoria, total: result.length })) {
      const raw = serializarCacheProdutos(userIdRef.current, {
        sections: secs, categorias: cats, catColorMap: colorMap,
        config: { despFixasPerc: dfPerc, despVarPerc: totalVar, margemMeta },
        totalProdutos: result.length, totalSemReceita: result.filter((x) => x.semReceita).length,
      });
      if (raw) AsyncStorage.setItem(CHAVE_CACHE_PRODUTOS, raw).catch(() => {});
    }
    } catch (e) {
      const msg = (e && e.message) ? e.message : 'Falha ao carregar produtos.';
      setLoadErrorRede(ehErroDeConexao(e, { online: aparelhoOnline() }));
      setLoadError(msg);
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutosListScreen.loadData]', e);
      // Nada carregou nesta abertura: mostra a última lista boa desta conta.
      if (!carregouOkRef.current) {
        try {
          const p = lerCacheProdutos(await AsyncStorage.getItem(CHAVE_CACHE_PRODUTOS), userIdRef.current);
          if (p && !carregouOkRef.current) {
            setSections(secoesDoCacheProdutos(p, filtroCategoria));
            if (Array.isArray(p.categorias)) setCategorias(p.categorias);
            if (p.catColorMap) setCatColorMap(p.catColorMap);
            if (p.config) setConfig(p.config);
            setTotalProdutos(Number(p.totalProdutos) || 0);
            setTotalSemReceita(Number(p.totalSemReceita) || 0);
            setMostrandoCache(true);
          }
        } catch (_) { /* sem cache: fica o aviso de erro */ }
      }
    } finally {
      setLoading(false);
    }
  }

  async function solicitarExclusao(id, nome) {
    // Sprint 2 S5 — antes de excluir, mostra ao usuário em quantas vendas/configs delivery
    // o produto aparece. Com vendas registradas, recomenda-se soft-delete (preserva histórico).
    let mensagemExtra = null;
    try {
      const db = await getDatabase();
      const deps = await contarDependencias(db, 'produto', id);
      if (deps.total > 0) {
        mensagemExtra = formatarMensagemDeps(deps, { acao: 'excluir', entidade: 'produto' });
      }
    } catch (e) {
      console.error('[ProdutosListScreen.solicitarExclusao.deps]', e);
    }
    setConfirmDelete({
      comDesfazer: true, // tem DESFAZER logo depois
      titulo: 'Excluir produto',
      nome,
      aviso: mensagemExtra,
      onConfirm: async () => {
        setConfirmDelete(null);
        await undoDelete.requestDelete({
          id,
          message: `Produto “${nome}” excluído`,
          commit: async () => {
            const db = await getDatabase();
            // Pai primeiro (junctions têm ON DELETE CASCADE): o commit roda no
            // pagehide, e com 4 requests a aba podia fechar no meio deixando um
            // produto sem composição na lista (ver utils/gravacaoSegura).
            await excluirPaiPrimeiro(db, { tabela: 'produtos', id }, [
              { tabela: 'produto_ingredientes', coluna: 'produto_id' },
              { tabela: 'produto_preparos', coluna: 'produto_id' },
              { tabela: 'produto_embalagens', coluna: 'produto_id' },
            ]);
          },
          onCommitted: () => loadData(),
        });
      },
    });
  }

  async function solicitarExclusaoEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    let mensagemExtra = null;
    try {
      const db = await getDatabase();
      let totalRefs = 0;
      let comVendas = 0;
      for (const id of ids) {
        const deps = await contarDependencias(db, 'produto', id);
        totalRefs += deps.total;
        if (deps.temBloqueio) comVendas++;
      }
      if (totalRefs > 0) {
        const partes = [`${totalRefs} referência${totalRefs === 1 ? '' : 's'} ${totalRefs === 1 ? 'será afetada' : 'serão afetadas'} ao excluir esses produtos.`];
        // Tour v6 (052): mesma frase da exclusão de um produto, sem travessão.
        if (comVendas > 0) partes.push(comVendas === 1
          ? '1 produto tem vendas anotadas e sai do ranking e dos relatórios dos meses em que vendeu.'
          : `${comVendas} produtos têm vendas anotadas e saem do ranking e dos relatórios dos meses em que venderam.`);
        mensagemExtra = partes.join('\n\n');
      }
    } catch (e) {
      console.error('[ProdutosListScreen.solicitarExclusaoEmMassa.deps]', e);
    }
    setConfirmDelete({
      comDesfazer: true, // tem DESFAZER logo depois
      titulo: ids.length === 1 ? 'Excluir produto' : `Excluir ${ids.length} produtos`,
      nome: ids.length === 1 ? null : `${ids.length} itens selecionados`,
      aviso: mensagemExtra,
      onConfirm: async () => {
        setConfirmDelete(null);
        await undoDelete.requestDelete({
          id: ids,
          message: ids.length === 1 ? '1 produto excluído' : `${ids.length} produtos excluídos`,
          commit: async () => {
            const db = await getDatabase();
            const placeholders = ids.map(() => '?').join(',');
            // Cascade delete from join tables first, then main entity
            await db.runAsync(`DELETE FROM produto_ingredientes WHERE produto_id IN (${placeholders})`, ids);
            await db.runAsync(`DELETE FROM produto_preparos WHERE produto_id IN (${placeholders})`, ids);
            await db.runAsync(`DELETE FROM produto_embalagens WHERE produto_id IN (${placeholders})`, ids);
            await db.runAsync(`DELETE FROM produtos WHERE id IN (${placeholders})`, ids);
          },
          onCommitted: () => loadData(),
        });
        bulk.clear();
      },
    });
  }

  // Celular: abre a ficha simplificada (mesma tela da Home). A janela de
  // edição rápida fica no computador, onde há espaço (revisão 16/12/2026).
  function abrirFicha(id) {
    if (!isDesktop) navigation.navigate('ProdutoForm', { id });
    else abrirEdicao(id);
  }
  // Grade do computador: o toque segue abrindo a edição rápida.
  function handleRowPress(item) {
    if (bulk.active) bulk.toggle(item.id);
    else abrirFicha(item.id);
  }
  // Lista do celular: o toque abre/fecha o cartão no lugar.
  function handleRowPressLista(item) {
    if (bulk.active) { bulk.toggle(item.id); return; }
    animarProximoLayout(reduzirMovimento);
    setExpandidoId((atual) => alternarExpandido(atual, item.id));
  }
  function handleRowLongPress(item) { setExpandidoId(null); bulk.enter(item.id); }

  async function moverEmMassa(catId) {
    const ids = Array.from(bulk.selectedIds);
    setShowMoveModal(false);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    try {
      const db = await getDatabase();
      const placeholders = ids.map(() => '?').join(',');
      await db.runAsync(
        `UPDATE produtos SET categoria_id = ? WHERE id IN (${placeholders})`,
        [catId, ...ids]
      );
      bulk.clear();
      setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'produto movido' : 'produtos movidos'}`, icon: 'folder' });
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutosListScreen.moverEmMassa]', e);
      setInfoToast({ message: 'Não foi possível mover os produtos.', icon: 'alert-triangle' });
    } finally {
      loadData();
    }
  }

  async function duplicarEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    // Toque duplo na barra não cria cópias em dobro.
    if (duplicandoRef.current) return;
    duplicandoRef.current = true;
    try {
      const db = await getDatabase();
      const placeholders = ids.map(() => '?').join(',');
      const itens = await db.getAllAsync(
        `SELECT * FROM produtos WHERE id IN (${placeholders})`, ids
      );
      for (const produto of rowsOrThrow(itens)) {
        const [ings, preps, embs] = (await Promise.all([
          db.getAllAsync('SELECT * FROM produto_ingredientes WHERE produto_id = ?', [produto.id]),
          db.getAllAsync('SELECT * FROM produto_preparos WHERE produto_id = ?', [produto.id]),
          db.getAllAsync('SELECT * FROM produto_embalagens WHERE produto_id = ?', [produto.id]),
        ])).map(rowsOrThrow);
        const result = await db.runAsync(
          'INSERT INTO produtos (nome, categoria_id, rendimento_total, unidade_rendimento, rendimento_unidades, preco_venda, margem_lucro_produto) VALUES (?,?,?,?,?,?,?)',
          [produto.nome + ' (cópia)', produto.categoria_id, produto.rendimento_total, produto.unidade_rendimento, produto.rendimento_unidades, produto.preco_venda, produto.margem_lucro_produto]
        );
        const newId = result?.lastInsertRowId;
        if (!newId) continue;
        await Promise.all([
          ...ings.map(ing => db.runAsync('INSERT INTO produto_ingredientes (produto_id, materia_prima_id, quantidade_utilizada) VALUES (?,?,?)', [newId, ing.materia_prima_id, ing.quantidade_utilizada])),
          ...preps.map(pr => db.runAsync('INSERT INTO produto_preparos (produto_id, preparo_id, quantidade_utilizada) VALUES (?,?,?)', [newId, pr.preparo_id, pr.quantidade_utilizada])),
          ...embs.map(em => db.runAsync('INSERT INTO produto_embalagens (produto_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)', [newId, em.embalagem_id, em.quantidade_utilizada])),
        ]);
      }
      bulk.clear();
      setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'produto duplicado' : 'produtos duplicados'}`, icon: 'copy' });
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutosListScreen.duplicarEmMassa]', e);
      setInfoToast({ message: e?.isDbReadError ? 'Não conseguimos ler os itens de um produto. A duplicação parou; confira a lista e tente de novo.' : mensagemErroSalvar(e, 'Não foi possível duplicar os produtos.'), icon: 'alert-triangle' });
    } finally {
      duplicandoRef.current = false;
    }
    loadData();
  }

  async function reajustarEmMassa({ mode, value, sign }) {
    const ids = Array.from(bulk.selectedIds);
    setShowPriceModal(false);
    if (ids.length === 0 || !value) return;
    try {
      const db = await getDatabase();
      const placeholders = ids.map(() => '?').join(',');
      const itens = await db.getAllAsync(`SELECT * FROM produtos WHERE id IN (${placeholders})`, ids);
      const factor = mode === 'percent' ? 1 + (sign * value) / 100 : null;
      // P1: tracking de produtos que ficariam com margem negativa (preço abaixo do CMV)
      // — não bloqueia, mas avisa; o usuário pode estar fazendo promoção consciente.
      let abaixoDoCusto = 0;
      // Map de custo total por id (já calculado no loadData via visibleItems)
      const custoMap = {};
      visibleItems.forEach((it) => { custoMap[it.id] = Number(it.custoTotal) || 0; });
      await Promise.all(itens.map((item) => {
        const oldPreco = Number(item.preco_venda) || 0;
        let novoPreco = mode === 'percent' ? oldPreco * factor : oldPreco + sign * value;
        if (novoPreco < 0) novoPreco = 0;
        const cmv = custoMap[item.id] || 0;
        if (cmv > 0 && novoPreco > 0 && novoPreco < cmv) abaixoDoCusto++;
        return db.runAsync(
          'UPDATE produtos SET preco_venda = ? WHERE id = ?',
          [novoPreco, item.id]
        );
      }));
      bulk.clear();
      const sigStr = sign === 1 ? '+' : '−';
      const valStr = mode === 'percent' ? `${String(value).replace('.', ',')}%` : formatCurrency(value);
      if (abaixoDoCusto > 0) {
        setInfoToast({
          message: `${ids.length} reajustado (${sigStr}${valStr}) — ${abaixoDoCusto} ficou abaixo do custo`,
          icon: 'alert-triangle',
        });
      } else {
        setInfoToast({
          message: `${ids.length} ${ids.length === 1 ? 'produto reajustado' : 'produtos reajustados'} (${sigStr}${valStr})`,
          icon: 'trending-up',
        });
      }
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutosListScreen.reajustarEmMassa]', e);
      setInfoToast({ message: 'Não foi possível reajustar os preços.', icon: 'alert-triangle' });
    } finally {
      loadData();
    }
  }

  async function favoritarEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    const itens = visibleItems.filter((i) => bulk.isSelected(i.id));
    const allFav = itens.every((i) => Number(i.favorito) === 1);
    const novoVal = allFav ? 0 : 1;
    const db = await getDatabase();
    await Promise.all(ids.map((id) =>
      db.runAsync('UPDATE produtos SET favorito = ? WHERE id = ?', [novoVal, id])
    ));
    bulk.clear();
    setInfoToast({
      message: novoVal === 1
        ? `${ids.length} ${ids.length === 1 ? 'produto favoritado' : 'produtos favoritados'}`
        : `${ids.length} ${ids.length === 1 ? 'produto desfavoritado' : 'produtos desfavoritados'}`,
      icon: 'star',
    });
    loadData();
  }

  async function toggleFavoritoSingular(item) {
    if (!exigirEscrita()) return;
    const novo = Number(item.favorito) === 1 ? 0 : 1;
    // Revisão UX (8): falha ao gravar avisa (antes era uma rejeição solta).
    try {
      const db = await getDatabase();
      await db.runAsync('UPDATE produtos SET favorito = ? WHERE id = ?', [novo, item.id]);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutosList.toggleFavoritoSingular]', e);
      setInfoToast({ message: mensagemErroSalvar(e, 'Não foi possível atualizar o favorito.'), icon: 'alert-triangle' });
      return;
    }
    // Só atualiza a espiada se ela estiver aberta neste produto (o cartão
    // expandido da lista também favorita e não deve abrir a janela).
    setPreviewItem((prev) => (prev && prev.id === item.id ? { ...item, favorito: novo } : prev));
    loadData();
  }

  async function exportarCSVEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const itens = visibleItems.filter((it) => idSet.has(it.id));
    if (itens.length === 0) return;
    const rows = itens.map((it) => ({
      nome: it.nome,
      categoria: (it.categoria_nome || it.categoria || 'Sem categoria'),
      preco_venda: it.preco_venda,
      cmv: it.custoTotal,
      margem_percent: typeof it.margem === 'number' && it.margem !== -1 && it.margem !== -2 ? Number((it.margem * 100).toFixed(2)) : '',
      lucro_unidade: typeof it.lucro === 'number' ? it.lucro : '',
    }));
    const ok = exportToCSV('produtos.csv', rows, [
      { key: 'nome', label: 'Nome' },
      { key: 'categoria', label: 'Categoria' },
      { key: 'preco_venda', label: 'Preço de venda (R$)' },
      { key: 'cmv', label: 'Custo (R$)' },
      { key: 'margem_percent', label: 'Margem (%)' },
      { key: 'lucro_unidade', label: 'Lucro por unidade (R$)' },
    ]);
    if (ok) {
      bulk.clear();
      setInfoToast({ message: `${itens.length} ${itens.length === 1 ? 'produto exportado' : 'produtos exportados'}`, icon: 'download' });
    }
  }

  async function adicionarCategoria() {
    if (!novaCategoria.trim()) return Alert.alert(t.alertAttention, t.validation.requiredCategoryName);
    const db = await getDatabase();
    await db.runAsync('INSERT INTO categorias_produtos (nome, icone) VALUES (?, ?)', [novaCategoria.trim(), 'tag']);
    setNovaCategoria('');
    setModalVisible(false);
    loadData();
  }

  // Web re-check v3 (18, 19): cada clique no ícone criava uma cópia na hora
  // (fechar com X não desfazia) e a lista só mostrava as cópias no reload.
  // Agora: pergunta antes, uma cópia por confirmação, e a lista relê em seguida.
  const duplicandoRef = useRef(false);
  function duplicarProduto(produto) {
    if (!exigirEscrita()) return;
    if (duplicandoRef.current) return;
    Alert.alert(
      'Duplicar produto?',
      `Vamos criar "${produto.nome} (cópia)" com os mesmos itens e preço.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Duplicar', onPress: () => { criarCopiaDoProduto(produto); } },
      ],
    );
  }

  async function criarCopiaDoProduto(produto) {
    if (duplicandoRef.current) return;
    duplicandoRef.current = true;
    try {
      const db = await getDatabase();
      // Composição lida ANTES de criar a cópia (rowsOrThrow): erro de leitura
      // vinha como [] e a cópia saía vazia.
      const [ings, preps, embs] = (await Promise.all([
        db.getAllAsync('SELECT * FROM produto_ingredientes WHERE produto_id = ?', [produto.id]),
        db.getAllAsync('SELECT * FROM produto_preparos WHERE produto_id = ?', [produto.id]),
        db.getAllAsync('SELECT * FROM produto_embalagens WHERE produto_id = ?', [produto.id]),
      ])).map(rowsOrThrow);
      const result = await db.runAsync(
        'INSERT INTO produtos (nome, categoria_id, rendimento_total, unidade_rendimento, rendimento_unidades, preco_venda, margem_lucro_produto) VALUES (?,?,?,?,?,?,?)',
        [produto.nome + ' (cópia)', produto.categoria_id, produto.rendimento_total, produto.unidade_rendimento, produto.rendimento_unidades, produto.preco_venda, produto.margem_lucro_produto]
      );
      const newId = result?.lastInsertRowId;
      if (!newId) return;
      // Insert all related data in parallel
      await Promise.all([
        ...ings.map(ing => db.runAsync('INSERT INTO produto_ingredientes (produto_id, materia_prima_id, quantidade_utilizada) VALUES (?,?,?)', [newId, ing.materia_prima_id, ing.quantidade_utilizada])),
        ...preps.map(pr => db.runAsync('INSERT INTO produto_preparos (produto_id, preparo_id, quantidade_utilizada) VALUES (?,?,?)', [newId, pr.preparo_id, pr.quantidade_utilizada])),
        ...embs.map(em => db.runAsync('INSERT INTO produto_embalagens (produto_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)', [newId, em.embalagem_id, em.quantidade_utilizada])),
      ]);
      setInfoToast({ message: 'Cópia criada', icon: 'copy' });
      await loadData();
      abrirEdicao(newId);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutosListScreen.duplicarProduto]', e);
      setInfoToast({ message: e?.isDbReadError ? 'Não conseguimos ler os itens do produto, então nada foi duplicado. Tente de novo.' : mensagemErroSalvar(e, 'Não foi possível duplicar o produto.'), icon: 'alert-triangle' });
      loadData();
    } finally {
      duplicandoRef.current = false;
    }
  }

  function removerCategoria(catId) {
    const cat = categorias.find(c => c.id === catId);
    setConfirmDelete({
      titulo: 'Excluir categoria',
      nome: cat ? cat.nome : 'esta categoria',
      aviso: 'Os produtos dela continuam salvos, só ficam sem categoria.',
      onConfirm: async () => {
        try {
          const db = await getDatabase();
          // P2: single bulk UPDATE em vez de loop N+1
          await db.runAsync('UPDATE produtos SET categoria_id = NULL WHERE categoria_id = ?', [catId]);
          await db.runAsync('DELETE FROM categorias_produtos WHERE id = ?', [catId]);
          if (filtroCategoria === catId) setFiltroCategoria(null);
        } catch (e) {
          if (typeof console !== 'undefined' && console.error) console.error('[ProdutosListScreen.removerCategoria]', e);
          setInfoToast({ message: 'Não foi possível remover a categoria.', icon: 'alert-triangle' });
        } finally {
          setConfirmDelete(null);
          loadData();
        }
      },
    });
  }

  const isWeb = Platform.OS === 'web';

  function renderDesktopGrid() {
    if (!isDesktop || visibleSections.length === 0) return null;
    return (
      <View style={{ marginTop: spacing.xs }}>
        {visibleSections.map((section, catIdx) => (
          <View key={section.catId} style={{ marginBottom: spacing.md }}>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6, marginTop: catIdx > 0 ? 16 : 0 }}
              onPress={() => toggleDesktopSection(section.title)}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: section.catColor }} />
              <Text style={styles.gridCatTitle}>{section.title}</Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>({section.totalCount})</Text>
              <Icon name={collapsedDesktop[section.title] ? 'chevron-right' : 'chevron-down'} size={14} color={colors.disabled} />
            </TouchableOpacity>
            {!collapsedDesktop[section.title] && (<View style={styles.gridContainer}>
              {section.data.map((item) => {
                const selected = bulk.isSelected(item.id);
                return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.gridCard, { backgroundColor: getHealthBgColor(item.margemParaMeta ?? item.margem, config.margemMeta), borderLeftWidth: 3, borderLeftColor: getHealthBorderColor(item.margemParaMeta ?? item.margem, config.margemMeta) }, isWeb && { cursor: 'pointer' }, selected && styles.rowSelected]}
                  activeOpacity={0.7}
                  onPress={() => handleRowPress(item)}
                  onLongPress={() => handleRowLongPress(item)}
                >
                  <View style={styles.gridCardTop}>
                    {bulk.active && (
                      <View style={[styles.checkbox, selected && styles.checkboxChecked, { marginRight: 8 }]}>
                        {selected && <Icon name="check" size={12} color="#fff" />}
                      </View>
                    )}
                    {Number(item.favorito) === 1 && (
                      <Icon name="star" size={11} color={colors.yellow || '#FFC83A'} style={{ marginRight: 4 }} />
                    )}
                    <HighlightedText text={item.nome} query={busca} style={styles.gridCardName} numberOfLines={1} />
                  </View>
                  {/* UX audit 09/09: card em 2 linhas — o nome (informação principal)
                      ganha a largura toda; preço + ações ficam na linha de baixo.
                      Antes, em ~210px de card, sobravam ~50px pro nome ("E2E-…"). */}
                  <View style={styles.gridCardBottom}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                      <Text style={styles.gridCardPrice}>
                        {formatCurrency(item.precoVenda)}
                      </Text>
                      {/* Design embalagem-delivery-no-produto (2026-09-09) — indica que
                          o produto tem embalagem de delivery própria cadastrada. */}
                      {item.temEmbDelivery && (
                        <Icon
                          name="truck"
                          size={12}
                          color={colors.textSecondary}
                          {...(isWeb ? { title: `Delivery: + ${formatCurrency(item.embDeliveryCusto)} de embalagem` } : {})}
                        />
                      )}
                      {/* Fix walkthrough #3 — card do grid só mostrava nome+preço, sem
                          nenhum indício de saúde de margem (só dava pra ver a cor de
                          fundo/borda, sutil). Pill "sobra X%" reusa os mesmos helpers/
                          thresholds já usados no fundo/borda do card. */}
                      {item.semReceita ? (
                        <TouchableOpacity
                          onPress={(e) => { e.stopPropagation && e.stopPropagation(); calcularReceita(item); }}
                          style={[styles.calcularBtn, { paddingVertical: 4, minHeight: 26 }]}
                          accessibilityRole="button"
                          accessibilityLabel={`Calcular o preço de ${item.nome}`}
                        >
                          <Text style={[styles.calcularTexto, { fontSize: 12 }]}>Calcular</Text>
                        </TouchableOpacity>
                      ) : null}
                      {typeof item.margem === 'number' && item.margem !== -1 && item.margem !== -2 && (
                        <View style={[styles.gridCardMargemPill, {
                          backgroundColor: getHealthBgColor(item.margemParaMeta ?? item.margem, config.margemMeta),
                          borderColor: getHealthBorderColor(item.margemParaMeta ?? item.margem, config.margemMeta),
                        }]}>
                          <Text style={[styles.gridCardMargemPillText, { color: getHealthColor(item.margemParaMeta ?? item.margem, config.margemMeta) }]}>
                            lucro {Math.round(item.margem * 100)}%
                          </Text>
                        </View>
                      )}
                    </View>
                    {!bulk.active && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 6, gap: 8 }}>
                        <TouchableOpacity
                          onPress={(e) => { e.stopPropagation && e.stopPropagation(); duplicarProduto(item); }}
                          style={styles.gridAcaoBtn}
                          hitSlop={HIT_ACAO_GRADE}
                          accessibilityRole="button"
                          accessibilityLabel="Duplicar produto"
                          {...(isWeb ? { title: 'Duplicar produto' } : {})}
                        >
                          <Icon name="copy" size={12} color={colors.disabled} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={(e) => { e.stopPropagation && e.stopPropagation(); solicitarExclusao(item.id, item.nome); }}
                          style={styles.gridAcaoBtn}
                          hitSlop={HIT_ACAO_GRADE}
                          accessibilityRole="button"
                          accessibilityLabel="Excluir produto"
                          {...(isWeb ? { title: 'Excluir produto' } : {})}
                        >
                          <Icon name="trash-2" size={12} color={colors.error || '#dc2626'} />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
                );
              })}
            </View>)}
          </View>
        ))}
      </View>
    );
  }

  // Filtra linhas em janela de undo (P1-11) e por faixa de lucro (filtroLucro).
  const visibleSections = sections
    .map((s) => ({
      ...s,
      totalCount: contagemSemOcultos(s, undoDelete.hiddenIds),
      data: s.data.filter((it) => {
        if (undoDelete.hiddenIds.has(it.id)) return false;
        if (filtroLucro && getMargemClass(it.margemParaMeta ?? it.margem, config.margemMeta) !== filtroLucro) return false;
        // Walkthrough 10/09 (P0): o filtro de busca só entrava quando o loadData
        // assíncrono voltava; nesse intervalo a lista mostrava TUDO e o 1º "Excluir"
        // visível podia ser outro item (apagou um produto QA no e2e). Filtra na
        // renderização também — imediato e independente do banco.
        if (busca.trim() && !normalizeSearch(it.nome).includes(normalizeSearch(busca))) return false;
        return true;
      }).sort(getProdutoSortFn(sortBy)),
    }))
    .filter((s) => s.data.length > 0 || (filtroCategoria !== null && filtroCategoria === s.catId));

  // UX audit 09/09: estado vazio com exemplo real quando não há NADA; variante de
  // busca/filtro quando a lista está vazia só por causa de busca ou faixa de lucro.
  // Re-check v3 (web 16): sem filtro ligado (ou sem produto restante) é o vazio normal.
  const vazioTipo = tipoDeVazio({ busca, filtroLucro, filtroCategoria, totalProdutos, ocultos: undoDelete.hiddenIds.size });
  const emptyProps = vazioTipo === 'busca'
    ? { icon: 'search', semResultado: busca.trim() } // Tour v5 (147): Precí decepcionada
    : vazioTipo === 'primeiro'
      ? {
          icon: 'box',
          title: 'Seu primeiro produto',
          description: 'Cadastre o que você vende e veja quanto você lucra em cada venda.',
          ctaLabel: 'Criar produto',
          onPress: () => abrirCriacao(),
          comPreci: 'produtos',
        }
      : {
          icon: 'filter',
          title: 'Nenhum produto com esse filtro',
          description: 'Tente outro filtro ou mostre todos.',
          ctaLabel: 'Limpar filtros',
          ctaIcon: 'x',
          onPress: () => { setFiltroLucro(null); setFiltroCategoria(null); },
        };

  // Conta sem produto nenhum: "Importar cardápio" logo abaixo do "Criar produto".
  const vazioDeVerdade = vazioTipo === 'primeiro';
  const botaoImportarVazio = (
    <View style={styles.atalhosVazio}>
      <TouchableOpacity style={styles.importarVazio} onPress={() => montarComIA()} accessibilityRole="button" accessibilityLabel="Montar com a nossa IA">
        <Icon name="zap" size={16} color={colors.primary} style={{ marginRight: 6 }} />
        <Text style={styles.importarTexto}>Montar com a nossa IA</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.importarVazio} onPress={importarCardapio} accessibilityRole="button" accessibilityLabel="Importar cardápio">
        <Icon name="book-open" size={16} color={colors.primary} style={{ marginRight: 6 }} />
        <Text style={styles.importarTexto}>Importar cardápio</Text>
      </TouchableOpacity>
    </View>
  );

  const visibleItems = visibleSections.flatMap((s) => s.data);
  // "Opa, prejuízo!": some se o preço já foi acertado (a lista recarregou sem prejuízo).
  const itemFraco = toFraco ? sections.flatMap((sec) => sec.data || []).find((x) => x.id === toFraco.id) : null;
  const alertaFraco = itemFraco && produtoNoPrejuizo(itemFraco) && !bulk.active ? (
    <PreciToFraco
      produto={toFraco}
      onAcertar={() => { setToFraco(null); handleRowPress(itemFraco); }}
      onFechar={() => setToFraco(null)}
    />
  ) : null;
  // Faixa com dica da Precí (src/components/preci/faixa.js). Com o "Opa, prejuízo!"
  // aberto ela não aparece (um aviso da Precí por vez; o alerta tem prioridade).
  // "Falta a receita" já tem o chip da lista: a faixa não repete.
  const todosProdutos = sections.flatMap((sec) => sec.data || []);
  const resumoPreci = {
    abaixo: todosProdutos.filter((x) => !x.semReceita && x.precoVenda > 0 && getMargemClass(x.margemParaMeta ?? x.margem, config.margemMeta) === 'abaixo').length,
    semPreco: todosProdutos.filter((x) => !x.semReceita && !(x.precoVenda > 0)).length,
    // Tour v6 (218): mesma régua do "Prejuízo de R$ X por venda" da linha.
    prejuizo: todosProdutos.filter((x) => !x.semReceita && x.precoVenda > 0 && x.margem !== -1 && Number(x.lucro) < 0).length,
    podeFiltrar: config.margemMeta != null,
  };
  const faixaPreci = (
    <PreciFaixa
      tela="produtos"
      visivel={faixaVisivel({
        carregando: loading, erro: !!loadError, offline: mostrandoCache, buscando: !!busca.trim(),
        filtrando: !!filtroLucro || filtroCategoria !== null, selecionando: bulk.active,
        vazio: totalProdutos === 0, outroAviso: !!alertaFraco,
      })}
      dica={dicaDaTela('produtos', resumoPreci)}
      acoes={{ filtro_abaixo: () => setFiltroLucro('abaixo'), filtro_sem_preco: () => setFiltroLucro('sem_preco') }}
      style={styles.faixaPreci}
    />
  );
  // Tour v5 (201): com um filtro de lucro ligado a faixa some (a pessoa está
  // numa tarefa); a Precí diz o que fazer com a lista filtrada. Uma Precí por
  // tela: não aparece com o "Opa, prejuízo!" nem selecionando em massa.
  const DICA_FILTRO = {
    abaixo: { texto: 'Esses estão com o preço baixo, toque em cada um que eu ajudo a acertar.', reacao: 'preocupa' },
    medio: { texto: 'Esses estão quase no lucro que você quer, um ajuste pequeno já resolve.', reacao: 'meta' },
    acima: { texto: 'Esses estão com o preço no ponto, pode vender sem medo!', reacao: 'estilosa' },
    sem_preco: { texto: 'Esses ainda não têm preço de venda, toque em cada um para colocar.', reacao: 'lupa' },
    sem_receita: { texto: 'Esses estão sem receita e sem ela eu não sei quanto custam.', reacao: 'atencao' },
  };
  const dicaFiltro = filtroLucro && !alertaFraco && !bulk.active && !busca.trim() && visibleItems.length > 0
    ? DICA_FILTRO[filtroLucro] : null;
  const preciFiltro = dicaFiltro ? (
    <PreciDica texto={dicaFiltro.texto} reacao={dicaFiltro.reacao} style={styles.faixaPreci} />
  ) : null;
  // Simplificação 12/2026: a faixa de números (Produtos / Margem média /
  // Lucro/un. total) saiu do celular. Conteúdo primeiro; os números por
  // produto estão na própria linha e no detalhe.

  // Celular (auditoria Play 12/2026): só a busca + ordenação ficam fixas numa
  // linha; categorias, "Importar cardápio" e faixas de lucro rolam com a lista
  // (ListHeaderComponent) — antes eram 4 faixas fixas (~180 dp) acima da lista.
  // Desktop continua com tudo fixo no topo.
  const filtrosCategoria = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.filtrosList}
      nestedScrollEnabled
    >
      {[{ id: null, nome: 'Todos' }, ...categorias].map((item, index) => {
        const isActive = filtroCategoria === item.id;
        const chipColor = item.id === null ? colors.primary : corDaCategoria(item.nome);
        return (
          <TouchableOpacity
            key={String(item.id)}
            style={[styles.filtroChip, isActive && { backgroundColor: chipColor, borderColor: chipColor }]}
            onPress={() => setFiltroCategoria(item.id === filtroCategoria ? null : item.id)}
            hitSlop={hitSlopPara(48, CHIP_TOCAVEL_MINIMO)}
            onLongPress={() => { if (item.id !== null) { setFiltroSheetVisible(false); removerCategoria(item.id); } }}
          >
            {item.id === null ? (
              <Icon name="list" size={11} color={isActive ? '#fff' : colors.textSecondary} style={{ marginRight: 3 }} />
            ) : (
              <View style={[styles.chipDot, { backgroundColor: isActive ? '#fff' : chipColor }]} />
            )}
            <Text style={[styles.filtroTexto, isActive && styles.filtroTextoAtivo]} numberOfLines={1}>
              {item.nome}
            </Text>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity style={styles.addCatBtn} onPress={() => { if (exigirEscrita()) { setFiltroSheetVisible(false); setModalVisible(true); } }} hitSlop={hitSlopPara(28)} accessibilityRole="button" accessibilityLabel="Nova categoria">
        <Icon name="plus" size={14} color={colors.primary} />
      </TouchableOpacity>
    </ScrollView>
  );

  const botaoImportarCardapio = totalProdutos > 0 ? (
    <View style={styles.atalhosIA}>
      <TouchableOpacity style={styles.importarChip} onPress={() => montarComIA()} accessibilityRole="button" accessibilityLabel="Montar com a nossa IA">
        <Icon name="zap" size={13} color={colors.primary} style={{ marginRight: 5 }} />
        <Text style={styles.importarChipTexto} numberOfLines={1}>Montar com a nossa IA</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.importarChip} onPress={importarCardapio} accessibilityRole="button" accessibilityLabel="Importar cardápio">
        <Icon name="book-open" size={13} color={colors.primary} style={{ marginRight: 5 }} />
        <Text style={styles.importarChipTexto} numberOfLines={1}>Importar cardápio</Text>
      </TouchableOpacity>
    </View>
  ) : null;

  // Faixas de lucro em linguagem simples ("Lucro de 20% ou mais"). Mesmas chaves
  // de filtro de antes (acima/medio/abaixo/sem_preco/sem_receita).
  function itensFaixaLucro() {
    if (config.margemMeta == null) return null;
    const metaPct = Math.round(config.margemMeta * 100);
    const limiteInf = Math.max(0, metaPct - Math.round(FAIXA_ATENCAO_MARGEM * 100));
    const items = [
      { key: 'acima', label: `Lucro de ${metaPct}% ou mais`, bg: colors.success + '12', border: colors.success + '50', active: colors.success },
      { key: 'medio', label: `Lucro de ${limiteInf} a ${metaPct}%`, bg: YELLOW + '18', border: YELLOW + '60', active: YELLOW },
      { key: 'abaixo', label: `Lucro abaixo de ${limiteInf}%`, bg: colors.error + '12', border: colors.error + '50', active: colors.error },
      { key: 'sem_preco', label: 'Sem preço', bg: colors.disabled + '0C', border: colors.disabled + '40', active: colors.disabled },
    ];
    if (totalSemReceita > 0 || filtroLucro === 'sem_receita') {
      items.unshift({ key: 'sem_receita', label: `Falta a receita (${totalSemReceita})`, bg: colors.primary + '08', border: colors.primary + '45', active: colors.primary });
    }
    return items;
  }
  // E11: na folha "Filtrar" do celular os chips quebram linha (antes rolavam de
  // lado e o último saía cortado na borda direita). No computador, uma linha só.
  const renderFaixasLucro = (quebrar) => {
    if (config.margemMeta == null) return null;
    const items = itensFaixaLucro();
    const Caixa = quebrar ? View : ScrollView;
    const caixaProps = quebrar
      ? { style: [styles.lucroFiltroRow, { flexWrap: 'wrap' }] }
      : { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: styles.lucroFiltroRow, nestedScrollEnabled: true };
    return (
      <Caixa {...caixaProps}>
        <TouchableOpacity
          key="todos"
          onPress={() => setFiltroLucro(null)}
          hitSlop={hitSlopPara(48, CHIP_TOCAVEL_MINIMO)}
          accessibilityRole="button"
          accessibilityLabel="Mostrar todos os produtos"
          style={[
            styles.lucroChip,
            filtroLucro === null && { backgroundColor: colors.primary + '15', borderColor: colors.primary, borderWidth: 1.5 },
          ]}
        >
          {filtroLucro === null && (
            <Icon name="check" size={11} color={colors.primary} style={{ marginRight: 4 }} />
          )}
          <Text style={[styles.lucroChipText, filtroLucro === null && { color: colors.primary, fontWeight: '700' }]}>
            Todos
          </Text>
        </TouchableOpacity>
        {items.map((it) => {
          const isActive = filtroLucro === it.key;
          return (
            <TouchableOpacity
              key={it.key}
              onPress={() => setFiltroLucro(isActive ? null : it.key)}
              hitSlop={hitSlopPara(48, CHIP_TOCAVEL_MINIMO)}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Filtrar por ${it.label}${isActive ? ' (ativo, toque para limpar)' : ''}`}
              style={[
                styles.lucroChip,
                { backgroundColor: it.bg, borderLeftWidth: 3, borderLeftColor: it.border },
                isActive && { borderWidth: 1.5, borderColor: it.active, backgroundColor: it.active + '22' },
              ]}
            >
              {isActive && (
                <Icon name="check" size={11} color={it.active} style={{ marginRight: 4 }} />
              )}
              <Text style={[styles.lucroChipText, isActive && { color: it.active, fontWeight: '700' }]}>
                {it.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </Caixa>
    );
  };
  const faixasLucro = renderFaixasLucro(false);

  const menuOrdenar = (
    <SortMenu
      value={sortBy}
      onChange={setSortBy}
      compact
      options={[
        { key: 'favoritos', label: 'Favoritos primeiro', icon: 'star' },
        { key: 'nome_asc', label: 'Nome (A→Z)', icon: 'arrow-down' },
        { key: 'nome_desc', label: 'Nome (Z→A)', icon: 'arrow-up' },
        { key: 'recentes', label: 'Mais recentes', icon: 'clock' },
        { key: 'modificados', label: 'Editados recentemente', icon: 'edit-2' },
        { key: 'preco_desc', label: 'Preço (maior)', icon: 'trending-up' },
        { key: 'preco_asc', label: 'Preço (menor)', icon: 'trending-down' },
        { key: 'lucro_desc', label: 'Mais lucro', icon: 'award' },
        { key: 'margem_asc', label: 'Menos lucro (%)', icon: 'alert-triangle' },
      ]}
    />
  );

  // Celular: o filtro ativo aparece numa linha só, com "x" para tirar.
  const filtrosAtivos = [];
  if (filtroCategoria !== null) {
    const cat = categorias.find((c) => c.id === filtroCategoria);
    filtrosAtivos.push({ key: 'cat', label: cat ? cat.nome : 'Categoria', onClear: () => setFiltroCategoria(null) });
  }
  if (filtroLucro) {
    const faixa = (itensFaixaLucro() || []).find((it) => it.key === filtroLucro);
    const label = filtroLucro === 'sem_receita' ? 'Falta a receita' : faixa ? faixa.label : 'Filtro de lucro';
    filtrosAtivos.push({ key: 'lucro', label, onClear: () => setFiltroLucro(null) });
  }

  const botaoFiltrar = (
    <TouchableOpacity
      style={[styles.filtrarBtn, filtrosAtivos.length > 0 && styles.filtrarBtnAtivo]}
      onPress={() => setFiltroSheetVisible(true)}
      hitSlop={hitSlopPara(40)}
      accessibilityRole="button"
      accessibilityLabel={filtrosAtivos.length > 0 ? `Filtrar (${filtrosAtivos.length} ${filtrosAtivos.length === 1 ? 'filtro ativo' : 'filtros ativos'})` : 'Filtrar por categoria ou lucro'}
    >
      <Icon name="sliders" size={16} color={filtrosAtivos.length > 0 ? colors.primary : colors.textSecondary} />
    </TouchableOpacity>
  );

  // Antes da lista no celular: no máximo o filtro ativo OU o atalho "Falta a receita".
  // Rodada 4 (B10): com 2+ produtos sem categoria que dá para adivinhar pelo
  // nome, oferece organizar tudo de uma vez (Doces, Bolos, Salgados...).
  async function organizarEmCategorias() {
    if (!exigirEscrita()) return;
    setOrganizando(true);
    try {
      const db = await getDatabase();
      for (const item of planoCategorias) {
        const nome = sections.flatMap((sec) => sec.data).find((p) => p.id === item.produtoId)?.nome || item.categoria;
        const catId = await categoriaAutomaticaId(db, nome);
        if (catId) await db.runAsync('UPDATE produtos SET categoria_id = ? WHERE id = ?', [catId, item.produtoId]);
      }
      try { showToast('Produtos organizados em categorias', 'check-circle'); } catch (_) {}
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutosListScreen.organizarEmCategorias]', e);
      try { showToast('Não deu para organizar agora. Tente de novo.', 'alert-circle', 3500); } catch (_) {}
    } finally {
      setOrganizando(false);
      loadData();
    }
  }
  const botaoOrganizar = planoCategorias.length >= 2 ? (
    <TouchableOpacity
      style={styles.organizarBtn}
      onPress={organizarEmCategorias}
      disabled={organizando}
      accessibilityRole="button"
      accessibilityLabel={`Organizar ${contagem(planoCategorias.length, 'produto')} em categorias`}
    >
      <Icon name="folder" size={14} color={colors.primary} />
      <Text style={styles.organizarTexto} numberOfLines={1}>
        {organizando ? 'Organizando…' : `Organizar em categorias (${planoCategorias.length})`}
      </Text>
    </TouchableOpacity>
  ) : null;

  const linhaFiltroMobile = filtrosAtivos.length > 0 ? (
    <View style={styles.filtroAtivoLinha}>
      {filtrosAtivos.map((f) => (
        <TouchableOpacity
          key={f.key}
          style={styles.filtroAtivoChip}
          onPress={f.onClear}
          hitSlop={hitSlopPara(48, 32)}
          accessibilityRole="button"
          accessibilityLabel={`Tirar o filtro ${f.label}`}
        >
          <Text style={styles.filtroAtivoTexto} numberOfLines={1}>{f.label}</Text>
          <Icon name="x" size={12} color={colors.primary} style={{ marginLeft: 4 }} />
        </TouchableOpacity>
      ))}
    </View>
  ) : totalSemReceita > 0 ? (
    <View style={styles.filtroAtivoLinha}>
      <TouchableOpacity
        style={styles.semReceitaChip}
        onPress={() => setFiltroLucro('sem_receita')}
        accessibilityRole="button"
        accessibilityLabel={totalSemReceita === 1 ? 'Ver o produto em que falta a receita' : `Ver os ${totalSemReceita} produtos em que falta a receita`}
      >
        <Text style={styles.filtroAtivoTexto}>Falta a receita ({totalSemReceita})</Text>
      </TouchableOpacity>
    </View>
  ) : null;

  return (
    <View style={styles.container}>
      {/* Filtros + busca */}
      <View style={styles.headerBar}>
        {isDesktop && filtrosCategoria}
        <View style={[styles.searchSortRow, !isDesktop && styles.searchSortRowMobile]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchBar style={{ marginRight: spacing.xs }} value={busca} onChangeText={setBusca} placeholder={isDesktop ? 'Buscar...' : 'Buscar produto...'} />
          </View>
          {isDesktop ? (
            <View style={[styles.sortMenuWrap, styles.sortImportarLinha]}>
              {menuOrdenar}
              {botaoImportarCardapio}
            </View>
          ) : (
            <View style={[styles.sortMenuWrapMobile, styles.filtrarOrdenarLinha]}>
              {botaoFiltrar}
              {menuOrdenar}
            </View>
          )}
        </View>
        {/* Chips clicáveis de filtro por faixa de lucro (substituem a legenda passiva).
            Toggle: tocar no chip ativo limpa o filtro. "Todos" também limpa. */}
        {isDesktop && faixasLucro}
      </View>


      {/* Tour v6 (323): sem conexão com a lista guardada, a Precí explica no
          lugar da faixa vermelha (a faixa de dicas some offline: uma Precí só). */}
      {/* Tour v6 (316/318): mesmo aviso (PreciSemConexao) do Início e de
          Ingredientes; sem cache e sem rede também é a Precí, não o vermelho. */}
      {loadError && (mostrandoCache || loadErrorRede) ? (
        <PreciSemConexao
          temDados={mostrandoCache}
          texto={mostrandoCache ? 'Fiquei sem internet, então mostro a última lista que carregou até ela voltar.' : undefined}
          onRetry={() => loadData()}
          style={styles.preciOffline}
        />
      ) : null}
      {/* Banner de erro de carregamento (P1) */}
      {loadError && !mostrandoCache && !loadErrorRede && (
        <View style={styles.errorBanner}>
          <Icon name="alert-triangle" size={16} color={colors.error || '#c0392b'} style={{ marginRight: 8, marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.errorBannerTitle}>{mostrandoCache ? 'Sem conexão agora' : 'Não conseguimos carregar seus produtos'}</Text>
            {/* Tour 19 (rodada 20): texto curto e sem limite de linhas (cortava em "…quando a internet v"). */}
            <Text style={styles.errorBannerDesc}>{mostrandoCache ? TEXTO_PRODUTOS_OFFLINE : loadError}</Text>
          </View>
          <TouchableOpacity onPress={() => loadData()} style={styles.errorBannerBtn}>
            <Text style={styles.errorBannerBtnText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* UX audit 09/09: barra tracejada "Novo produto" removida — CTA duplicada com o FAB. */}

      {/* Content */}
      {isGrid ? (
        <ScrollView ref={rolagem.ref} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} {...rolagem.props()}>
          <View style={styles.desktopContentWrap}>
            <View style={styles.desktopContentInner}>
              {visibleSections.length === 0 ? (
                loading ? (
                  <Skeleton.List count={6} />
                ) : loadError ? null : (
                  <>
                    <EmptyState {...emptyProps}>{vazioDeVerdade ? botaoImportarVazio : null}</EmptyState>
                  </>
                )
              ) : (
                <>
                  {alertaFraco}
                  {faixaPreci}
                  {preciFiltro}
                  {renderDesktopGrid()}
                </>
              )}
            </View>
          </View>
        </ScrollView>
      ) : (
        <SectionList
          sections={visibleSections.map(s => ({
            ...s,
            data: collapsedSections[s.catId] ? [] : s.data,
          }))}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={true}
          ListHeaderComponent={<>{faixaPreci}{linhaFiltroMobile}{preciFiltro}{botaoOrganizar}{alertaFraco}</>}
          refreshControl={
            Platform.OS !== 'web' ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            ) : undefined
          }
          ListEmptyComponent={
            loading ? (
              <Skeleton.List count={6} />
            ) : loadError ? null : (
              <>
                <EmptyState {...emptyProps}>{vazioDeVerdade ? botaoImportarVazio : null}</EmptyState>
              </>
            )
          }
          renderSectionHeader={({ section }) => {
            const isCollapsed = collapsedSections[section.catId];
            return (
              <TouchableOpacity
                style={[styles.sectionHeader, isCompact && { paddingTop: 8, paddingBottom: 4 }]}
                onPress={() => setCollapsedSections(prev => ({ ...prev, [section.catId]: !prev[section.catId] }))}
                activeOpacity={0.6}
              >
                <View style={[styles.sectionDot, { backgroundColor: section.catColor }]} />
                <Text style={[styles.sectionTitle, { fontSize: isCompact ? 11 : titleFontSize }]}>{section.title}</Text>
                <Text style={styles.sectionCount}>{section.totalCount}</Text>
                <Icon
                  name={isCollapsed ? 'chevron-right' : 'chevron-down'}
                  size={14}
                  color={colors.disabled}
                  style={{ marginLeft: 6 }}
                />
              </TouchableOpacity>
            );
          }}
          renderItem={({ item, index, section }) => {
            const isFirst = index === 0;
            const isLast = index === section.data.length - 1;
            const selected = bulk.isSelected(item.id);
            // Linha = nome + 1 detalhe cinza + preço. Duplicar/Excluir saíram da
            // linha: seguram-se no toque longo (barra de ações) e no detalhe.
            const porQue = getTipoVenda(item) === 'kg' ? 'por kg' : getTipoVenda(item) === 'litro' ? 'por litro' : 'por venda';
            const prejuizo = !item.semReceita && item.margem !== -1 && item.lucro < 0;
            const sobraBaixa = !item.semReceita && getMargemClass(item.margemParaMeta ?? item.margem, config.margemMeta) === 'abaixo';
            const detalhe = item.semReceita
              ? (item.precoVenda > 0 ? `Falta a receita · vende a ${formatCurrency(item.precoVenda)}` : 'Falta a receita')
              : item.margem === -1
                ? 'Sem preço de venda'
                : prejuizo
                  ? `Prejuízo de ${formatCurrency(Math.abs(item.lucro))} ${porQue}`
                  : `Lucro ${formatCurrency(item.lucro)} ${porQue}`;

            const expandido = !bulk.active && expandidoId === item.id;
            return (
              <View>
              <TouchableOpacity
                style={[
                  styles.row,
                  isFirst && styles.rowFirst,
                  isLast && !expandido && styles.rowLast,
                  !isLast && !expandido && styles.rowBorder,
                  selected && styles.rowSelected,
                  rowOverride,
                  { minHeight: rowMinHeight },
                ]}
                onPress={() => handleRowPressLista(item)}
                onLongPress={() => handleRowLongPress(item)}
                activeOpacity={0.6}
                accessibilityState={bulk.active ? { selected } : { expanded: expandido }}
                accessibilityHint={expandido ? 'Toque para fechar. Toque e segure para selecionar, duplicar ou excluir' : 'Toque para ver custo e lucro. Toque e segure para selecionar, duplicar ou excluir'}
              >
                {bulk.active && (
                  <View style={[styles.checkbox, selected && styles.checkboxChecked, { marginRight: spacing.sm }]}>
                    {selected && <Icon name="check" size={14} color="#fff" />}
                  </View>
                )}

                {/* Info */}
                <View style={styles.rowInfo}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {Number(item.favorito) === 1 && (
                      <Icon name="star" size={11} color={colors.yellow || '#FFC83A'} />
                    )}
                    <HighlightedText text={item.nome} query={busca} style={[styles.rowNome, nameOverride]} numberOfLines={1} />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[styles.itemMetaText, styles.itemMeta, (prejuizo || sobraBaixa) && { color: colors.error }]}
                  >
                    {detalhe}
                  </Text>
                </View>

                {/* Preço (sem receita: botão para calcular) */}
                {item.semReceita ? (
                  <TouchableOpacity
                    onPress={() => calcularReceita(item)}
                    style={styles.calcularBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Calcular o preço de ${item.nome}`}
                  >
                    <Text style={styles.calcularTexto}>Calcular</Text>
                  </TouchableOpacity>
                ) : item.precoVenda > 0 ? (
                  <Text style={styles.itemPreco}>{formatCurrency(item.precoVenda)}</Text>
                ) : null}
              </TouchableOpacity>
              {expandido ? (
                <View style={[styles.expandido, isLast && styles.rowLast, !isLast && styles.rowBorder]}>
                  <View style={styles.expandidoGrade}>
                    {linhasDoProdutoExpandido(item).map((l) => (
                      <View key={l.label} style={styles.expandidoCelula}>
                        <Text style={styles.expandidoRotulo} numberOfLines={1}>{l.label}</Text>
                        <Text style={[styles.expandidoValor, l.negativo && { color: colors.error }]} numberOfLines={1}>{l.valor}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.expandidoAcoes}>
                    <TouchableOpacity
                      style={styles.expandidoFavorito}
                      onPress={() => toggleFavoritoSingular(item)}
                      activeOpacity={0.6}
                      accessibilityRole="button"
                      accessibilityLabel={Number(item.favorito) === 1 ? `Tirar ${item.nome} dos favoritos` : `Favoritar ${item.nome}`}
                    >
                      <Icon name="star" size={20} color={Number(item.favorito) === 1 ? (colors.yellow || '#FFC83A') : colors.disabled} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.expandidoAbrir}
                      onPress={() => { setExpandidoId(null); abrirFicha(item.id); }}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`Abrir a ficha de ${item.nome}`}
                    >
                      <Text style={styles.expandidoAbrirTexto}>Abrir ficha</Text>
                      <Icon name="chevron-right" size={16} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
              </View>
            );
          }}
          ListFooterComponent={
            botaoImportarCardapio && visibleSections.length > 0
              ? <View style={styles.rodapeLista}>{botaoImportarCardapio}</View>
              : <View style={{ height: 20 }} />
          }
          ref={rolagem.ref}
          {...rolagem.props()}
        />
      )}
      <BotoesRolagem rolagem={rolagem} baixo={isDesktop ? 90 : 156} />

      {!bulk.active && (
        <FAB onPress={() => abrirCriacao()} label={isDesktop ? 'Novo produto' : undefined} />
      )}

      <BulkActionBar
        visible={bulk.active}
        count={bulk.count}
        totalVisible={visibleSections.reduce((acc, s) => acc + s.data.length, 0)}
        onSelectAll={() => bulk.selectAll(visibleSections.flatMap((s) => s.data.map((d) => d.id)))}
        onCancel={bulk.clear}
        onDelete={solicitarExclusaoEmMassa}
        actions={[
          ...(bulk.count === 1 ? [{ icon: 'eye', label: 'Visualizar', onPress: () => {
            const onlyId = Array.from(bulk.selectedIds)[0];
            const item = visibleItems.find((i) => i.id === onlyId);
            if (!item) return;
            if (isGrid) { setPreviewItem(item); return; }
            // Celular: mostra no próprio cartão (expandir no lugar). Revisão UX
            // (8): com a categoria recolhida o cartão não existia — abre ela antes.
            bulk.clear();
            animarProximoLayout(reduzirMovimento);
            const secao = visibleSections.find((s) => s.data.some((d) => d.id === item.id));
            if (secao && collapsedSections[secao.catId]) {
              setCollapsedSections((prev) => ({ ...prev, [secao.catId]: false }));
            }
            setExpandidoId(item.id);
          } }] : []),
          { icon: 'folder', label: 'Mover', onPress: () => { if (exigirEscrita()) setShowMoveModal(true); } },
          { icon: 'copy', label: 'Duplicar', onPress: duplicarEmMassa },
          {
            icon: 'star',
            label: (() => {
              const sel = visibleItems.filter((i) => bulk.isSelected(i.id));
              const allFav = sel.length > 0 && sel.every((i) => Number(i.favorito) === 1);
              return allFav ? 'Desfavoritar' : 'Favoritar';
            })(),
            onPress: favoritarEmMassa,
          },
          { icon: 'trending-up', label: 'Reajustar', onPress: () => { if (exigirEscrita()) setShowPriceModal(true); } },
          ...(isCsvExportSupported() ? [{ icon: 'download', label: 'Planilha (Excel)', onPress: exportarCSVEmMassa }] : []),
        ]}
      />

      {/* Celular: categorias e faixas de lucro (antes 2 faixas de chips acima da lista). */}
      {!isDesktop && (
        <Modal visible={filtroSheetVisible} transparent animationType="fade" onRequestClose={() => setFiltroSheetVisible(false)}>
          <View style={styles.sheetOverlay}>
            <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setFiltroSheetVisible(false)} accessibilityRole="button" accessibilityLabel="Fechar filtros" />
            <View style={[styles.sheetContent, { paddingBottom: spacing.lg + (insets?.bottom || 0) }]}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Filtrar</Text>
                {filtrosAtivos.length > 0 && (
                  <TouchableOpacity onPress={() => { setFiltroCategoria(null); setFiltroLucro(null); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button">
                    <Text style={styles.sheetLimpar}>Mostrar todos</Text>
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.sheetLabel}>Categoria</Text>
              {filtrosCategoria}
              {faixasLucro ? (
                <>
                  <Text style={styles.sheetLabel}>Lucro</Text>
                  {renderFaixasLucro(true)}
                </>
              ) : null}
              <TouchableOpacity style={styles.sheetPronto} onPress={() => setFiltroSheetVisible(false)} accessibilityRole="button">
                <Text style={styles.sheetProntoTexto}>Ver produtos</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      <CategoryPickerModal
        visible={showMoveModal}
        title="Mover produtos para..."
        subtitle={`${bulk.count} ${bulk.count === 1 ? 'item selecionado' : 'itens selecionados'}`}
        categorias={categorias}
        onSelect={moverEmMassa}
        onCancel={() => setShowMoveModal(false)}
      />

      <BulkPriceAdjustModal
        visible={showPriceModal}
        title="Reajustar preço de venda"
        subtitle={`${bulk.count} ${bulk.count === 1 ? 'item selecionado' : 'itens selecionados'}`}
        currentLabel="preços de venda"
        onConfirm={reajustarEmMassa}
        onCancel={() => setShowPriceModal(false)}
      />

      <InfoToast
        visible={!!infoToast}
        message={infoToast?.message}
        icon={infoToast?.icon}
        onDismiss={() => setInfoToast(null)}
      />

      <ItemPreviewModal
        visible={!!previewItem}
        title={previewItem?.nome}
        subtitle={previewItem?.categoria_nome || previewItem?.categoria || 'Sem categoria'}
        icon="box"
        iconColor={colors.success}
        meta={previewItem?.updated_at ? `Editado ${formatTimeAgo(previewItem.updated_at)}` : null}
        favorito={previewItem ? Number(previewItem.favorito) : 0}
        onToggleFavorite={previewItem ? () => toggleFavoritoSingular(previewItem) : undefined}
        fields={previewItem ? [
          { label: 'Categoria', value: previewItem.categoria_nome || previewItem.categoria || 'Sem categoria' },
          { label: 'Preço de venda', value: formatCurrency(previewItem.preco_venda) },
          { label: 'Custo dos itens', value: formatCurrency(previewItem.custoTotal) },
          // Tour v5 (207): prejuízo na cor de perigo do tema (antes -63,1% saía verde).
          { label: 'Lucro por venda', value: previewItem.semReceita ? 'Falta a receita' : formatCurrency(previewItem.lucro), color: !previewItem.semReceita && Number(previewItem.lucro) < 0 ? colors.error : undefined },
          { label: 'Lucro (%)', value: previewItem.margem === -2 ? 'Falta a receita' : previewItem.margem === -1 ? 'Sem preço' : typeof previewItem.margem === 'number' ? formatMargem(previewItem.margem) : '-', accent: true, color: typeof previewItem.margem === 'number' && previewItem.margem < 0 && previewItem.margem !== -1 && previewItem.margem !== -2 ? colors.error : undefined },
        ] : []}
        onEdit={() => {
          const id = previewItem?.id;
          setPreviewItem(null);
          bulk.clear();
          if (id) abrirEdicao(id);
        }}
        onClose={() => setPreviewItem(null)}
        preci={previewItem ? falaPreviewProduto(previewItem, config.margemMeta) : null}
      />

      {/* Sessão 28.9 — Modal popup pra Novo / Editar Produto */}
      <EntityCreateModal
        visible={showCreateModal}
        mode="produto"
        editId={editingId}
        onMontarComIA={montarComIA}
        defaultCategoriaId={filtroCategoria}
        onClose={() => { setShowCreateModal(false); setEditingId(null); }}
        onSaved={() => loadData()}
        // Botão "Excluir produto" no footer do modal (modo edit). Fecha o
        // modal primeiro pra ConfirmDeleteModal ficar visível por cima sem
        // empilhar duas Modals do RN-web (que pode ter z-index issue).
        onRequestDelete={({ id, nome }) => {
          setShowCreateModal(false);
          setEditingId(null);
          // microtask: deixa o modal de edit fechar antes de abrir o confirm
          setTimeout(() => { solicitarExclusao(id, nome); }, 50);
        }}
      />

      {/* Modal nova categoria */}
      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        {/* Auditoria Play 12/2026: no app instalado o teclado cobria o campo e os botões. */}
        <TecladoNoModal>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalVisible(false)}>
          <TouchableOpacity activeOpacity={1} style={styles.modalContent} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Icon name="folder-plus" size={18} color={colors.primary} />
              <Text style={styles.modalTitle}>Nova categoria</Text>
            </View>
            {/* Tour v5 (151): a Precí explica para que serve. */}
            <PreciDica naJanela texto="Categoria deixa o cardápio arrumadinho, tipo bolos, doces e salgados." reacao="lista" style={{ marginBottom: spacing.sm }} />

            <Text style={styles.modalLabel}>Nome da categoria</Text>
            <TextInput
              style={styles.modalInput}
              value={novaCategoria}
              onChangeText={setNovaCategoria}
              placeholder="Ex: Bolos, Salgados..."
              placeholderTextColor={colors.placeholder}
              autoFocus
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={adicionarCategoria}>
                <Icon name="check" size={14} color="#fff" style={{ marginRight: 4 }} />
                <Text style={styles.modalSaveText}>Adicionar</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
        </TecladoNoModal>
      </Modal>

      <ConfirmDeleteModal
        visible={!!confirmDelete}
        comDesfazer={!!confirmDelete?.comDesfazer}
        isFocused={isFocused}
        titulo={confirmDelete?.titulo}
        nome={confirmDelete?.nome}
        aviso={confirmDelete?.aviso}
        onConfirm={confirmDelete?.onConfirm}
        onCancel={() => setConfirmDelete(null)}
      />

      <UndoToast
        visible={!!undoDelete.pending}
        message={undoDelete.pending?.message}
        onUndo={undoDelete.undo}
        onTimeout={undoDelete.onTimeout}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // Banner de erro de carregamento (P1)
  preciOffline: { marginHorizontal: spacing.md, marginTop: spacing.sm },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: (colors.error || '#c0392b') + '12',
    borderWidth: 1,
    borderColor: (colors.error || '#c0392b') + '40',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
  },
  errorBannerTitle: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    color: colors.error || '#c0392b',
    marginBottom: 2,
  },
  errorBannerDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
  },
  errorBannerBtn: {
    backgroundColor: colors.error || '#c0392b',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    marginLeft: spacing.sm,
    alignSelf: 'center',
  },
  errorBannerBtnText: {
    color: '#fff',
    fontSize: 12,
    fontFamily: fontFamily.semiBold,
  },

  // Header
  headerBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },

  // Filtros
  filtrosList: { paddingHorizontal: layout.screenX, gap: 2 },
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingRight: layout.screenX,
  },
  // Celular: busca e ordenação na MESMA linha (ordenação só com ícone).
  searchSortRowMobile: {
    gap: spacing.xs,
  },
  sortMenuWrap: {
    paddingTop: spacing.xs,
  },
  sortImportarLinha: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  importarChip: {
    flexDirection: 'row', alignItems: 'center', height: 34, paddingHorizontal: spacing.sm + 2,
    borderRadius: borderRadius.full || 999, borderWidth: 1, borderColor: colors.primary + '55', backgroundColor: colors.surface,
  },
  importarChipTexto: { fontSize: fonts.tiny + 1, fontFamily: fontFamily.semiBold, color: colors.primary },
  // Tour v5 (334): botões do vazio empilhados com respiro (dentro do EmptyState).
  atalhosVazio: { alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  atalhosIA: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  importarVazio: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    minHeight: 44, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md, borderWidth: 1.5, borderColor: colors.primary,
  },
  importarTexto: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary },
  sortMenuWrapMobile: {
    paddingTop: 0,
    paddingHorizontal: 0,
    paddingBottom: 0,
  },
  // Anula o padding da lista para categorias / importar / faixas ficarem
  // alinhados com a busca (mesmo recuo de quando eram fixos).
  cabecalhoRolavel: {
    marginHorizontal: -layout.screenX,
    marginTop: -spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  importarLinhaMobile: { flexDirection: 'row', paddingHorizontal: layout.screenX, paddingTop: spacing.xs },
  // Celular: botão "Filtrar" ao lado da ordenação + linha do filtro ativo.
  filtrarOrdenarLinha: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  filtrarBtn: {
    width: 40, height: 40, borderRadius: borderRadius.md,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  filtrarBtnAtivo: { borderColor: colors.primary, backgroundColor: colors.primary + '10' },
  filtroAtivoLinha: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: -spacing.xs, marginBottom: spacing.xs },
  organizarBtn: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6,
    minHeight: 36, paddingHorizontal: 12, marginBottom: spacing.sm,
    borderRadius: 18, backgroundColor: colors.primary + '0F',
  },
  organizarTexto: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.primary },
  filtroAtivoChip: {
    flexDirection: 'row', alignItems: 'center', maxWidth: '100%',
    paddingHorizontal: spacing.sm + 2, minHeight: 32,
    borderRadius: 16, backgroundColor: colors.primary + '12',
  },
  semReceitaChip: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.sm + 2, minHeight: 32,
    borderRadius: 16, borderWidth: 1, borderColor: colors.primary + '55', backgroundColor: colors.surface,
  },
  filtroAtivoTexto: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.primary },
  rodapeLista: { alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.lg },
  // Janela "Filtrar" (celular)
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheetContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.lg || 16, borderTopRightRadius: borderRadius.lg || 16,
    paddingTop: spacing.md, paddingBottom: spacing.lg,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, marginBottom: spacing.xs },
  sheetTitle: { fontSize: fonts.regular, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  sheetLimpar: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.primary },
  sheetLabel: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.textSecondary, paddingHorizontal: spacing.md, marginTop: spacing.sm, marginBottom: spacing.xs },
  sheetPronto: {
    marginHorizontal: spacing.md, marginTop: spacing.md, minHeight: 44,
    borderRadius: borderRadius.md, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  sheetProntoTexto: { color: '#fff', fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  filtroChip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.inputBg,
    paddingHorizontal: spacing.sm + 2, paddingVertical: 5,
    // UX 1.0.1 (Fitts): chip tocável com 40 de altura + hitSlop até 48.
    minHeight: CHIP_TOCAVEL_MINIMO,
    borderRadius: 20, borderWidth: 1, borderColor: colors.border, marginRight: 2,
  },
  chipDot: {
    width: 6, height: 6, borderRadius: 3, marginRight: 4,
  },
  filtroTexto: {
    fontSize: 11, fontWeight: '600', color: colors.text, maxWidth: 90,
    fontFamily: fontFamily.semiBold,
  },
  filtroTextoAtivo: { color: '#fff' },
  addCatBtn: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.primary + '10', borderWidth: 1.5,
    borderColor: colors.primary, borderStyle: 'dashed',
    justifyContent: 'center', alignItems: 'center', marginLeft: 4,
  },

  // Lista
  // Auditoria Play 12/2026: ≥ 96 para a última linha não ficar sob o FAB.
  list: { padding: spacing.md, paddingHorizontal: layout.screenX, paddingBottom: 96 },
  // A lista já tem o recuo lateral: a faixa da Precí só ganha espaço embaixo.
  faixaPreci: { marginHorizontal: 0, marginTop: 0, marginBottom: spacing.sm },

  // Seção header
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center',
    paddingTop: spacing.md, paddingBottom: 6,
    paddingHorizontal: 2,
    backgroundColor: colors.background,
  },
  sectionDot: {
    width: 8, height: 8, borderRadius: 4, marginRight: 6,
  },
  sectionTitle: {
    fontSize: 12, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.textSecondary, flex: 1, textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionCount: {
    fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.disabled,
  },

  // Rows agrupados
  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 10, paddingLeft: spacing.md, paddingRight: spacing.md,
    backgroundColor: colors.surface,
  },
  rowFirst: {
    borderTopLeftRadius: borderRadius.md, borderTopRightRadius: borderRadius.md,
  },
  rowLast: {
    borderBottomLeftRadius: borderRadius.md, borderBottomRightRadius: borderRadius.md,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 3, elevation: 1,
    marginBottom: 2,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },

  // Legenda semáforo (mantida por compat, mas hoje a UI usa chips clicáveis abaixo).
  legendRow: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: spacing.md, paddingTop: 6, paddingBottom: 2,
  },
  legendSwatch: { width: 20, height: 14, borderRadius: 3 },
  legendText: { fontSize: 11, color: colors.text, fontFamily: fontFamily.medium, fontWeight: '500', marginRight: 10 },

  // Chips clicáveis de filtro por faixa de lucro (substituem a legenda passiva).
  lucroFiltroRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingTop: 6, paddingBottom: 4, gap: 6,
  },
  lucroChip: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 5,
    minHeight: CHIP_TOCAVEL_MINIMO,
    borderRadius: 20, borderWidth: 1, borderColor: 'transparent',
    backgroundColor: colors.surface || '#f5f5f5',
  },
  lucroChipText: {
    fontSize: 11, color: colors.text,
    fontFamily: fontFamily.medium, fontWeight: '500',
  },

  // Checkbox bulk
  checkbox: {
    width: 22, height: 22, borderRadius: 6,
    borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  // Tour v8 (Android 32): cor translúcida + sombra (elevation) do cartão
  // mostrava dois tons de verde no Android. Mesma cor, opaca.
  rowSelected: {
    backgroundColor: '#F1F5F5',
  },

  // Ponto de cor da categoria (substitui o avatar-letra — UX audit 09/09, item 13)
  catDot: {
    width: 8, height: 8, borderRadius: 4,
    marginRight: spacing.sm,
    flexShrink: 0,
  },

  // Info
  rowInfo: {
    flex: 1, minWidth: 0, marginRight: spacing.sm,
  },
  rowNome: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.text,
  },
  itemMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 1 },
  itemMetaText: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary },
  itemMetaSep: { fontSize: 12, color: colors.disabled, marginHorizontal: 4 },

  // Lucro
  rowRight: {
    alignItems: 'flex-end', marginRight: 2,
  },
  itemLucro: { fontSize: 14, fontFamily: fontFamily.bold, fontWeight: '700' },
  itemPreco: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, flexShrink: 0 },
  itemLucroLabel: { fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary, textTransform: 'uppercase' },
  // Botão claro: numa lista com vários "sem receita", um botão escuro por
  // linha pesava a tela (revisão 16/12/2026).
  calcularBtn: {
    backgroundColor: colors.surfaceTint, borderRadius: 999,
    paddingVertical: 6, paddingHorizontal: 12, minHeight: 32,
    alignItems: 'center', justifyContent: 'center', marginRight: 2,
  },
  calcularTexto: { color: colors.primary, fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600' },

  // Duplicar/Excluir do cartão da grade (computador): 32 de alvo + folga
  // vertical; o espaço de 8 entre os dois evita que um roube o clique do outro.
  gridAcaoBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },

  // UX 1.0.1: cartão do produto aberto no lugar (custo, preço, lucro + ficha).
  expandido: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md, paddingBottom: spacing.md, paddingTop: 2,
  },
  expandidoGrade: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm },
  expandidoCelula: { width: '50%', paddingRight: spacing.sm },
  expandidoRotulo: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary },
  expandidoValor: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginTop: 1 },
  expandidoAcoes: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  expandidoFavorito: {
    width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceTint,
  },
  expandidoAbrir: {
    flex: 1, minHeight: 48, borderRadius: 999,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: colors.primary,
  },
  expandidoAbrirTexto: { color: '#fff', fontSize: 15, fontFamily: fontFamily.semiBold, fontWeight: '600' },

  // Duplicar
  copyBtn: {
    padding: 8,
  },
  // Excluir
  deleteBtn: {
    padding: 8,
  },

  // Desktop grid
  desktopContentWrap: {
    flex: 1,
  },
  desktopContentInner: {
    maxWidth: 1200,
    width: '100%',
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'flex-start',
  },
  gridCard: {
    position: 'relative',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    // UX audit 09/09: largura mínima — em telas ~1250px o card caía a ~210px e
    // o nome sumia. 3 ou 4 por linha conforme couber.
    // Tour desktop v6 (#026/#029/#036): com flexGrow o card sozinho na linha
    // (ou o último) esticava até 2 colunas. Agora cada card tem a largura de
    // uma coluna (1/4 menos o espaço entre eles) e não cresce.
    width: Platform.OS === 'web' ? 'calc(25% - 4.5px)' : '23.5%',
    minWidth: 220,
    flexGrow: 0,
    maxWidth: 420,
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  gridCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  gridCardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gridCardName: {
    fontSize: 13,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    color: colors.text,
    flex: 1,
  },
  gridCardPrice: {
    fontSize: 13,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
    flexShrink: 0,
  },
  // Fix walkthrough #3 — pill "sobra X%" no rodapé do card do grid desktop.
  gridCardMargemPill: {
    borderWidth: 1,
    borderRadius: borderRadius.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
    flexShrink: 0,
  },
  gridCardMargemPillText: {
    fontSize: 10,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
  gridCatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  gridCatTitle: {
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },


  // Modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', padding: spacing.md,
  },
  modalContent: {
    backgroundColor: '#fff', borderRadius: borderRadius.md,
    padding: spacing.lg, width: '100%', maxWidth: 400,
  },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs, marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: fonts.large, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.text,
  },
  modalLabel: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.textSecondary, marginBottom: spacing.xs, marginTop: spacing.sm,
  },
  modalInput: {
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, padding: spacing.sm + 4, fontSize: fonts.regular,
    color: colors.text, fontFamily: fontFamily.regular,
  },
  modalActions: {
    flexDirection: 'row', justifyContent: 'space-between',
    marginTop: spacing.lg, gap: spacing.sm,
  },
  modalCancelBtn: {
    flex: 1, padding: spacing.sm + 2, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    color: colors.textSecondary, fontFamily: fontFamily.semiBold,
    fontWeight: '600', fontSize: fonts.regular,
  },
  modalSaveBtn: {
    flex: 1, padding: spacing.sm + 2, borderRadius: borderRadius.sm,
    backgroundColor: colors.primary, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center',
  },
  modalSaveText: {
    color: colors.textLight, fontFamily: fontFamily.bold,
    fontWeight: '700', fontSize: fonts.regular,
  },
});
