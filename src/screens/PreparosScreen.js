import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { contagemSemOcultos } from '../utils/secoesOtimistas';
import { View, Text, SectionList, ScrollView, StyleSheet, TouchableOpacity, Pressable, Alert, TextInput, Modal, Platform, RefreshControl } from 'react-native';
import { aoVoltarAoApp } from '../utils/aoVoltarAoApp';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import { useFocusEffect, useIsFocused, useRoute } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import { clearQueryCache } from '../database/supabaseDb';
import { rowsOrThrow } from '../database/dbResult';
import FAB from '../components/FAB';
import SearchBar from '../components/SearchBar';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, radius, numeric, layout } from '../utils/theme';
import { corDaCategoria, COR_SEM_CATEGORIA } from '../utils/corCategoria';
import { formatCurrency, getTipoUnidade, normalizeSearch, calcCustoListaPreparo, formatCustoListaPreparo, calcCustoTotalPreparo, reajusteCustoPreparo, formatRendimentoPreparo } from '../utils/calculations';
import { aplicarCustosPreparos, sincronizarCustosPreparos } from '../services/cascadeRecalc';
import { subscribeDataChanged } from '../utils/dataSync';
import EmptyState from '../components/EmptyState';
import PreciFaixa from '../components/preci/PreciFaixa';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import { ehErroDeConexao, aparelhoOnline } from '../utils/cargaSegura';
import PreciDica from '../components/preci/PreciDica';
import { dicaDaTela, faixaVisivel, resumoReceitas } from '../components/preci/faixa';
import Skeleton from '../components/Skeleton';
import UndoToast from '../components/UndoToast';
import SortMenu from '../components/SortMenu';
import BulkActionBar from '../components/BulkActionBar';
import CategoryPickerModal from '../components/CategoryPickerModal';
import InfoToast from '../components/InfoToast';
import HighlightedText from '../components/HighlightedText';
import usePersistedState from '../hooks/usePersistedState';
import useListDensity from '../hooks/useListDensity';
import ListStatsStrip from '../components/ListStatsStrip';
import BulkPriceAdjustModal from '../components/BulkPriceAdjustModal';
import { exportToCSV, isCsvExportSupported } from '../utils/exportCsv';
import ItemPreviewModal from '../components/ItemPreviewModal';
import EntityCreateModal from '../components/EntityCreateModal';
import { exigirEscrita } from '../utils/somenteLeitura';
import { formatTimeAgo } from '../utils/timeAgo';
import ViewModeToggle from '../components/ViewModeToggle';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useUndoableDelete from '../hooks/useUndoableDelete';
import useBulkSelection from '../hooks/useBulkSelection';
import { t } from '../i18n/pt-BR';
// Sprint 2 S5 — checagem central de dependências antes de delete (audit P0-05).
import { contarDependencias, formatarMensagemDeps } from '../services/dependenciesService';
import TecladoNoModal from '../components/TecladoNoModal';
import { refTituloWeb } from '../utils/tituloWeb';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { hitSlopPara } from '../utils/alvoToque';



// Cor da badge de unidade
function getUnidadeInfo(unidade) {
  const tipo = getTipoUnidade(unidade);
  if (tipo === 'peso') return { label: 'kg', color: colors.primary };
  if (tipo === 'volume') return { label: 'L', color: colors.accent };
  return { label: 'un', color: colors.purple };
}

// Rendimento com unidade real (g/kg, mL/L, unidades) — aceita legado "Grama(s)".
const formatRendimento = formatRendimentoPreparo;

// Área 4 (Preparos) — strip de stats adaptada pro mobile.
// O ListStatsStrip global usa flex:1 sem minWidth:0, então valores grandes
// (ex: R$ 1.234.567,89/kg) invadiam a coluna ao lado. Aqui cada métrica fica
// em coluna (label em cima, valor embaixo) e o texto é truncado com
// numberOfLines={1} + ellipsizeMode="tail" + flexShrink. Mantém 3 colunas
// equivalentes ao desktop, mas sem overflow.
function PreparosStatsStripMobile({ stats = [] }) {
  if (!stats || stats.length === 0) return null;
  return (
    <View style={mobileStatsStyles.strip}>
      {stats.map((stat, idx) => (
        <React.Fragment key={`${stat.label}-${idx}`}>
          {idx > 0 && <View style={mobileStatsStyles.separator} />}
          <View style={mobileStatsStyles.cell}>
            <View style={mobileStatsStyles.labelRow}>
              {!!stat.icon && (
                <Icon
                  name={stat.icon}
                  size={11}
                  color={stat.color || colors.primary}
                  style={{ marginRight: 3 }}
                />
              )}
              <Text style={mobileStatsStyles.label}>
                {stat.label}
              </Text>
            </View>
            <Text
              style={[mobileStatsStyles.value, stat.color && { color: stat.color }]}
              numberOfLines={1}
              ellipsizeMode="tail"
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {stat.value}
            </Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

const mobileStatsStyles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surface || '#fff',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border || '#EEF1F4',
  },
  cell: {
    flex: 1,
    minWidth: 0,           // crítico: permite que o filho com text truncado encolha
    flexDirection: 'column',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  separator: {
    width: 1,
    backgroundColor: colors.border || '#EEF1F4',
    marginHorizontal: 2,
  },
  label: {
    fontSize: 10,
    color: colors.textSecondary,
    fontFamily: fontFamily.medium,
    flexShrink: 1,
  },
  value: {
    fontSize: 13,
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    flexShrink: 1,
  },
});

export default function PreparosScreen({ navigation }) {
  const { isDesktop } = useResponsiveLayout();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  const isFocused = useIsFocused();
  // Sessão 28.30 BUG FIX: pra ler params do deep-link `openPreparoEdit`,
  // precisamos do useRoute() que sempre retorna a rota DESTA tela. Antes
  // usávamos navigation.getState() que pegava a rota do navigator pai
  // (Tab "Preparos") em vez da rota interna (PreparosMain), então
  // route.params ficava undefined e o modal de edição não abria.
  const currentRoute = useRoute();
  const [sections, setSections] = useState([]);
  const [totalPreparos, setTotalPreparos] = useState(0);
  const [categorias, setCategorias] = useState([]);
  const [filtroCategoria, setFiltroCategoria] = usePersistedState('preparos.filtroCategoria', null);
  const [loadError, setLoadError] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [novaCategoria, setNovaCategoria] = useState('');
  // Tour v5 (prints 151/152): fechar o "Nova categoria" sem salvar deixava o
  // texto guardado, e ele se juntava ao da vez seguinte ("LaticiniosLaticinios").
  // Fechou (cancelar, fundo, voltar do Android ou salvar) → campo limpo.
  useEffect(() => { if (!modalVisible) setNovaCategoria(''); }, [modalVisible]);
  const [novoIcone, setNovoIcone] = useState('tag');
  const [busca, setBusca] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const undoDelete = useUndoableDelete();
  const [sortBy, setSortBy] = usePersistedState('preparos.sortBy', 'nome_asc');
  const [viewMode, setViewMode] = usePersistedState('preparos.viewMode', 'list');
  // Bug fix: no mobile o grid renderiza apenas chips com preço (sem nome). Força lista no mobile.
  const isGrid = isDesktop;
  const { rowOverride, nameOverride, isCompact, rowMinHeight, titleFontSize, listItemSubtitleFontSize } = useListDensity();
  const bulk = useBulkSelection();
  // Mapa de cores por categoria ID
  const [catColorMap, setCatColorMap] = useState({});
  // Seções recolhidas
  const [collapsedSections, setCollapsedSections] = useState({});
  // Desktop grid seções recolhidas
  const [collapsedDesktop, setCollapsedDesktop] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const [infoToast, setInfoToast] = useState(null);
  // Simplificação 12/2026: ordenar, categorias e resumo ficam atrás do
  // botão "Filtrar" (lista primeiro, como Nubank/Shopify).
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  // Sessão 28.9 — modal popup pra Novo / Editar Preparo
  const [showCreateModal, setShowCreateModal] = useState(false);
  const voltarAoCancelarRef = useRef(null);
  const salvouRef = useRef(false);
  const [editingId, setEditingId] = useState(null);
  // Só leitura: criar/duplicar/editar abre a assinatura (exigirEscrita).
  // Nome que já vem no "Nova receita base" (deep-link da Entrada).
  const [nomeNovo, setNomeNovo] = useState(null);
  // Tour 6 (B05): ingredientes e rendimento que a IA montou ("Criar como receita base").
  const [prefillNovo, setPrefillNovo] = useState(null);
  function abrirCriacao() {
    if (!exigirEscrita()) return;
    setEditingId(null);
    setShowCreateModal(true);
  }
  function abrirEdicao(id) { setNomeNovo(null); setPrefillNovo(null); setEditingId(id); setShowCreateModal(true); }

  function toggleDesktopSection(key) { setCollapsedDesktop(prev => ({...prev, [key]: !prev[key]})); }

  async function handleRefresh() {
    // Puxar para atualizar = ler de novo do servidor (o cache de 45 s pode ter
    // o que mudou em outro aparelho).
    try { clearQueryCache(); } catch (_) {}
    setRefreshing(true);
    try { await loadData(); } finally { setRefreshing(false); }
  }

  // Sessão 28.46: extraído pra rodar via useFocusEffect E focus listener
  // (useFocusEffect flaky no web). Preserva DRAFT igual 28.35 fix.
  const checkReopenAndOpen = useCallback(async () => {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
      if (!raw) return;
      const info = JSON.parse(raw);
      // Cascata 3 níveis: NÃO consumir a flag se ela é de OUTRA tab (ex.: produto
      // editando um preparo via openPreparoEdit aterrissa aqui mas a flag mode
      // 'produto' precisa sobreviver pro ProdutosListScreen reabrir o produto).
      // Antes removíamos a flag SEMPRE, destruindo o retorno do produto.
      if (info?.mode !== 'preparo') return;
      await AsyncStorage.removeItem('reopenEntityModalAfterEdit');
      if (!info?.ts || (Date.now() - info.ts) > 5 * 60 * 1000) return;
      if (info.draft) {
        try {
          await AsyncStorage.setItem('entityDraftToRestore', JSON.stringify({
            mode: 'preparo',
            editId: info.editId || null,
            draft: info.draft,
            ts: Date.now(),
          }));
        } catch {}
      }
      setEditingId(info.editId || null);
      setShowCreateModal(true);
    } catch {}
  }, []);

  // Sessão 28.46: focus listener fallback + dataSync subscribe + visibilitychange
  // Audit UX (limpeza QA 09/09): estes listeners eram registrados UMA vez e
  // capturavam o `loadData` do PRIMEIRO render — ou seja, recarregavam a lista
  // com `busca`/filtro/ordenação vazios. Sintoma: fechar um modal (ou trocar de
  // aba do navegador) devolvia a lista COMPLETA enquanto a caixa de busca
  // continuava com o texto digitado, e o item clicado deixava de ser o que
  // estava na tela. `loadDataRef` mantém sempre a versão atual.
  const loadDataRef = useRef(loadData);
  useEffect(() => { loadDataRef.current = loadData; });

  useEffect(() => {
    const unsub = subscribeDataChanged((table) => {
      if (table === 'preparos') loadDataRef.current();
    });
    const unsubFocus = navigation.addListener('focus', () => {
      loadDataRef.current();
      checkReopenAndOpen();
    });
    let onVis;
    if (typeof document !== 'undefined' && document.addEventListener) {
      onVis = () => {
        if (!document.hidden) {
          loadDataRef.current();
          checkReopenAndOpen();
        }
      };
      document.addEventListener('visibilitychange', onVis);
    }
    // App instalado: o mesmo recarregamento quando o app volta ao primeiro plano.
    const pararAoVoltar = aoVoltarAoApp(() => { loadDataRef.current(); checkReopenAndOpen(); });
    return () => {
      pararAoVoltar();
      unsub();
      unsubFocus();
      if (onVis && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [navigation, checkReopenAndOpen]);

  useFocusEffect(useCallback(() => {
    loadData();
    checkReopenAndOpen();
    return () => setConfirmDelete(null);
  }, [filtroCategoria, busca, sortBy, navigation, checkReopenAndOpen]));

  // Sessão 28.30: deep-link `openPreparoEdit` em useEffect SEPARADO pra reagir
  // a mudança de params (antes ficava dentro do useFocusEffect e a stale
  // closure não via params atualizados).
  useEffect(() => {
    const preparoEditId = currentRoute?.params?.openPreparoEdit;
    if (preparoEditId) {
      voltarAoCancelarRef.current = currentRoute?.params?.voltarAoCancelar || null;
      salvouRef.current = false;
      if (currentRoute?.params?.voltarAoCancelar) { try { navigation.setParams({ voltarAoCancelar: undefined }); } catch {} }
      setEditingId(preparoEditId);
      setShowCreateModal(true);
      // Limpa o param pra não reabrir em focus subsequentes
      try { navigation.setParams({ openPreparoEdit: undefined }); } catch {}
    }
  }, [currentRoute?.params?.openPreparoEdit, navigation]);

  // Sessão 28.32: deep-link `abrirNovoPreparo` (vindo do EntityCreateModal de produto
  // → "+ Preparo") abre o modal de criação de preparo direto.
  useEffect(() => {
    const novo = currentRoute?.params?.abrirNovoPreparo;
    if (novo) {
      // B06: "Criar como receita base" do Montar com IA manda a aba de origem;
      // fechar sem salvar volta para lá.
      voltarAoCancelarRef.current = currentRoute?.params?.voltarAoCancelar || null;
      salvouRef.current = false;
      const itensIniciais = currentRoute?.params?.itensIniciais;
      const rendeInicial = currentRoute?.params?.rendeInicial;
      try { navigation.setParams({ abrirNovoPreparo: undefined, voltarAoCancelar: undefined, itensIniciais: undefined, rendeInicial: undefined }); } catch {}
      // Rodada 3: a Entrada manda o nome ("Massa de brigadeiro") quando o
      // pedido é uma receita base; o modal já abre com ele.
      setNomeNovo(typeof novo === 'string' ? novo : null);
      setPrefillNovo(Array.isArray(itensIniciais) && itensIniciais.length ? { itens: itensIniciais, rende: Number(rendeInicial) || 0 } : null);
      abrirCriacao();
    }
  }, [currentRoute?.params?.abrirNovoPreparo, navigation]);

  // Tour 20 (rodada 21): depois de salvar, a lista ficava 3–6 s no esqueleto
  // (categorias → receitas → custo refeito, uma ida atrás da outra). Agora as
  // duas leituras vão juntas, a lista aparece com o custo gravado e o custo
  // refeito dos preços atuais troca os números quando chega. Só a carga mais
  // nova aplica o resultado (salvar + aviso + foco chamam juntos).
  const cargaSeqRef = useRef(0);
  function montarSecoes(cats, preparosLidos, colorMap) {
    let preparos = preparosLidos;
    if (sortBy === 'favoritos') {
      preparos = [...preparos].sort((a, b) => {
        const fa = a.favorito ? 1 : 0, fb = b.favorito ? 1 : 0;
        if (fa !== fb) return fb - fa;
        return String(a.nome || '').localeCompare(String(b.nome || ''));
      });
    }
    let preparosFiltrados = preparos;
    if (busca.trim()) {
      const termo = normalizeSearch(busca);
      preparosFiltrados = preparos.filter(p => normalizeSearch(p.nome).includes(termo));
    }

    const grouped = {};
    const semCategoria = { id: null, nome: 'Sem categoria', icone: 'inbox' };

    cats.forEach(c => { grouped[c.id] = { ...c, data: [] }; });
    grouped['null'] = { ...semCategoria, data: [] };

    preparosFiltrados.forEach(p => {
      const catId = p.categoria_id || 'null';
      if (grouped[catId]) {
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
        return (a.nome || '').localeCompare(b.nome || '');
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
    return { secs, total: preparos.length };
  }

  async function loadData() {
    const seq = ++cargaSeqRef.current;
    const atual = () => seq === cargaSeqRef.current;
    setLoading(true);
    setLoadError(false);
    try {
    const db = await getDatabase();
    // Ordenação dinâmica via sortBy (P1-22 + P3-H/I)
    const orderClauses = {
      nome_asc: 'nome COLLATE NOCASE ASC',
      nome_desc: 'nome COLLATE NOCASE DESC',
      recentes: 'id DESC',
      modificados: 'updated_at DESC', // P3-I
      favoritos: 'nome COLLATE NOCASE ASC', // P3-H — re-sort em JS
    };
    const orderBy = orderClauses[sortBy] || orderClauses.nome_asc;
    const [catsLidas, preparosLidos] = await Promise.all([
      db.getAllAsync('SELECT * FROM categorias_preparos ORDER BY nome'),
      db.getAllAsync(`SELECT * FROM preparos ORDER BY ${orderBy}`),
    ]);
    const cats = rowsOrThrow(catsLidas);
    const gravados = rowsOrThrow(preparosLidos);
    if (!atual()) return;
    setCategorias(cats);

    // Monta mapa de cores fixo por ID
    const colorMap = {};
    cats.forEach((c) => { colorMap[c.id] = corDaCategoria(c.nome); });
    colorMap['null'] = COR_SEM_CATEGORIA;
    setCatColorMap(colorMap);

    // 1º: a lista com o custo gravado (sem esperar o recálculo).
    const primeira = montarSecoes(cats, gravados, colorMap);
    setTotalPreparos(primeira.total);
    setSections(primeira.secs);
    setLoading(false);

    // Custo gravado pode estar velho (Kit antigo, reajuste de insumo sem cascade):
    // refaz a partir dos preços atuais e regrava o que divergir.
    const preparos = await aplicarCustosPreparos(db, gravados);
    if (!atual() || preparos === gravados) return;
    const final = montarSecoes(cats, preparos, colorMap);
    setTotalPreparos(final.total);
    setSections(final.secs);
    } catch (e) {
      if (!atual()) return;
      console.error('[PreparosScreen.loadData]', e);
      // Tour v6 (316/318): sem internet vira a Precí esperando, não o vermelho.
      setLoadError(ehErroDeConexao(e, { online: aparelhoOnline() }) ? 'rede' : true);
    } finally {
      if (atual()) setLoading(false);
    }
  }

  async function duplicarPreparo(item) {
    if (!exigirEscrita()) return;
    try {
      const db = await getDatabase();
      const result = await db.runAsync(
        'INSERT INTO preparos (nome, categoria_id, rendimento_total, unidade_medida, custo_total, custo_por_kg, updated_at) VALUES (?,?,?,?,?,?,?)',
        [item.nome + ' (cópia)', item.categoria_id, item.rendimento_total, item.unidade_medida, calcCustoTotalPreparo(item.custo_por_kg, item.rendimento_total, item.unidade_medida), item.custo_por_kg, new Date().toISOString()]
      );
      const newId = result?.lastInsertRowId;
      if (newId) {
        // Sessão 28.36 BUG FIX: bulk INSERT (`VALUES (?,?,?,?),(?,?,?,?)...`) é
        // silenciosamente quebrado pelo Supabase wrapper (só insere a 1ª tupla).
        // Loop single-row é compatível com web (Supabase) e mobile (SQLite).
        const ings = await db.getAllAsync('SELECT * FROM preparo_ingredientes WHERE preparo_id = ?', [item.id]);
        for (const ing of ings) {
          await db.runAsync(
            'INSERT INTO preparo_ingredientes (preparo_id, materia_prima_id, quantidade_utilizada, custo) VALUES (?,?,?,?)',
            [newId, ing.materia_prima_id, ing.quantidade_utilizada, ing.custo]
          );
        }
        abrirEdicao(newId);
      } else {
        loadData();
      }
    } catch (e) {
      console.error('[PreparosScreen.duplicarPreparo]', e);
      Alert.alert('Erro', 'Não foi possível duplicar a receita base.');
    }
  }

  async function solicitarExclusao(id, nome) {
    // Sprint 2 S5 — antes de excluir, conta produtos/sub-preparos que usam este preparo.
    let mensagemExtra = null;
    try {
      const db = await getDatabase();
      const deps = await contarDependencias(db, 'preparo', id);
      if (deps.total > 0) {
        mensagemExtra = formatarMensagemDeps(deps, { acao: 'excluir', entidade: 'receita base', artigo: 'esta' });
      }
    } catch (e) {
      console.error('[PreparosScreen.solicitarExclusao.deps]', e);
    }
    setConfirmDelete({
      comDesfazer: true, // tem DESFAZER logo depois
      titulo: 'Excluir receita base',
      nome,
      aviso: mensagemExtra,
      onConfirm: async () => {
        setConfirmDelete(null);
        await undoDelete.requestDelete({
          id,
          message: `Receita base “${nome}” excluída`,
          commit: async () => {
            const db = await getDatabase();
            await db.runAsync('DELETE FROM preparos WHERE id = ?', [id]);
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
      for (const id of ids) {
        const deps = await contarDependencias(db, 'preparo', id);
        totalRefs += deps.total;
      }
      if (totalRefs > 0) {
        mensagemExtra = `${totalRefs} referência${totalRefs === 1 ? '' : 's'} ${totalRefs === 1 ? 'será afetada' : 'serão afetadas'} (os produtos perdem essa receita base no custo).`;
      }
    } catch (e) {
      console.error('[PreparosScreen.solicitarExclusaoEmMassa.deps]', e);
    }
    setConfirmDelete({
      comDesfazer: true, // tem DESFAZER logo depois
      titulo: ids.length === 1 ? 'Excluir receita base' : `Excluir ${ids.length} receitas base`,
      nome: ids.length === 1 ? null : `${ids.length} itens selecionados`,
      aviso: mensagemExtra,
      onConfirm: async () => {
        setConfirmDelete(null);
        await undoDelete.requestDelete({
          id: ids,
          message: ids.length === 1 ? '1 receita base excluída' : `${ids.length} receitas base excluídas`,
          commit: async () => {
            const db = await getDatabase();
            const placeholders = ids.map(() => '?').join(',');
            await db.runAsync(`DELETE FROM preparos WHERE id IN (${placeholders})`, ids);
          },
          onCommitted: () => loadData(),
        });
        bulk.clear();
      },
    });
  }

  function handleRowPress(item) {
    if (bulk.active) bulk.toggle(item.id);
    else abrirEdicao(item.id);
  }
  function handleRowLongPress(item) { bulk.enter(item.id); }

  async function moverEmMassa(catId) {
    const ids = Array.from(bulk.selectedIds);
    setShowMoveModal(false);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    await db.runAsync(
      `UPDATE preparos SET categoria_id = ? WHERE id IN (${placeholders})`,
      [catId, ...ids]
    );
    bulk.clear();
    setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'receita base movida' : 'receitas base movidas'}`, icon: 'folder' });
    loadData();
  }

  async function duplicarEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(
      `SELECT * FROM preparos WHERE id IN (${placeholders})`, ids
    );
    for (const item of itens) {
      const result = await db.runAsync(
        'INSERT INTO preparos (nome, categoria_id, rendimento_total, unidade_medida, custo_total, custo_por_kg) VALUES (?,?,?,?,?,?)',
        [item.nome + ' (cópia)', item.categoria_id, item.rendimento_total, item.unidade_medida, calcCustoTotalPreparo(item.custo_por_kg, item.rendimento_total, item.unidade_medida), item.custo_por_kg]
      );
      const newId = result?.lastInsertRowId;
      if (newId) {
        const ings = await db.getAllAsync('SELECT * FROM preparo_ingredientes WHERE preparo_id = ?', [item.id]);
        await Promise.all(ings.map(ing => db.runAsync(
          'INSERT INTO preparo_ingredientes (preparo_id, materia_prima_id, quantidade_utilizada, custo) VALUES (?,?,?,?)',
          [newId, ing.materia_prima_id, ing.quantidade_utilizada, ing.custo]
        )));
      }
    }
    bulk.clear();
    setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'receita base duplicada' : 'receitas base duplicadas'}`, icon: 'copy' });
    loadData();
  }

  async function reajustarEmMassa({ mode, value, sign }) {
    const ids = Array.from(bulk.selectedIds);
    setShowPriceModal(false);
    if (ids.length === 0 || !value) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(`SELECT * FROM preparos WHERE id IN (${placeholders})`, ids);
    // Receita com ingredientes/sub-receitas/embalagens tem custo CALCULADO dos
    // preços atuais (aplicarCustosPreparos refaz a cada carga) — reajustar à mão
    // seria desfeito no próximo load. Só receitas sem linhas (custo digitado)
    // recebem o reajuste; as demais são avisadas no toast.
    let calculadas = null;
    try { calculadas = await sincronizarCustosPreparos(db); } catch (_) { calculadas = null; }
    const ajustaveis = calculadas ? itens.filter(item => !calculadas.has(item.id)) : itens;
    const puladas = itens.length - ajustaveis.length;
    await Promise.all(ajustaveis.map((item) => {
      const novo = reajusteCustoPreparo(item, mode, sign, value);
      return db.runAsync(
        'UPDATE preparos SET custo_total = ?, custo_por_kg = ? WHERE id = ?',
        [novo.custo_total, novo.custo_por_kg, item.id]
      );
    }));
    bulk.clear();
    const sigStr = sign === 1 ? '+' : '−';
    const valStr = mode === 'percent' ? `${String(value).replace('.', ',')}%` : formatCurrency(value);
    const n = ajustaveis.length;
    const msgAjuste = n > 0
      ? `${n} ${n === 1 ? 'receita base reajustada' : 'receitas base reajustadas'} (${sigStr}${valStr})`
      : 'Nenhuma receita base reajustada';
    const msgPuladas = puladas > 0
      ? `. ${puladas} ${puladas === 1 ? 'tem' : 'têm'} ingredientes: o custo segue o preço deles — reajuste os ingredientes.`
      : '';
    setInfoToast({
      message: msgAjuste + msgPuladas,
      icon: 'trending-up',
    });
    loadData();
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
      db.runAsync('UPDATE preparos SET favorito = ? WHERE id = ?', [novoVal, id])
    ));
    bulk.clear();
    setInfoToast({
      message: novoVal === 1
        ? `${ids.length} ${ids.length === 1 ? 'receita base favoritada' : 'receitas base favoritadas'}`
        : `${ids.length} ${ids.length === 1 ? 'receita base desfavoritada' : 'receitas base desfavoritadas'}`,
      icon: 'star',
    });
    loadData();
  }

  async function toggleFavoritoSingular(item) {
    if (!exigirEscrita()) return;
    const novo = Number(item.favorito) === 1 ? 0 : 1;
    const db = await getDatabase();
    await db.runAsync('UPDATE preparos SET favorito = ? WHERE id = ?', [novo, item.id]);
    setPreviewItem({ ...item, favorito: novo });
    loadData();
  }

  async function exportarCSVEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(
      `SELECT p.*, c.nome AS categoria_nome FROM preparos p LEFT JOIN categorias_preparos c ON c.id = p.categoria_id WHERE p.id IN (${placeholders}) ORDER BY p.nome`,
      ids
    );
    const rows = itens.map((it) => ({
      nome: it.nome,
      categoria: it.categoria_nome || 'Sem categoria',
      unidade: it.unidade_medida,
      rendimento_total: it.rendimento_total,
      custo_total: calcCustoTotalPreparo(it.custo_por_kg, it.rendimento_total, it.unidade_medida),
      custo_por_kg: it.custo_por_kg,
    }));
    const ok = exportToCSV('preparos.csv', rows, [
      { key: 'nome', label: 'Nome' },
      { key: 'categoria', label: 'Categoria' },
      { key: 'unidade', label: 'Unidade' },
      { key: 'rendimento_total', label: 'Rendimento total' },
      { key: 'custo_total', label: 'Custo total (R$)' },
      { key: 'custo_por_kg', label: 'Custo por kg/L (R$)' },
    ]);
    if (ok) {
      bulk.clear();
      setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'receita base exportada' : 'receitas base exportadas'}`, icon: 'download' });
    }
  }

  async function adicionarCategoria() {
    if (!novaCategoria.trim()) return Alert.alert(t.alertAttention, t.validation.requiredCategoryName);
    const db = await getDatabase();
    await db.runAsync('INSERT INTO categorias_preparos (nome, icone) VALUES (?, ?)', [novaCategoria.trim(), novoIcone]);
    setNovaCategoria('');
    setNovoIcone('tag');
    setModalVisible(false);
    loadData();
  }

  function removerCategoria(catId) {
    const cat = categorias.find(c => c.id === catId);
    setConfirmDelete({
      titulo: 'Excluir categoria',
      nome: cat ? cat.nome : 'esta categoria',
      aviso: 'As receitas base dela continuam salvas, só ficam sem categoria.',
      onConfirm: async () => {
        const db = await getDatabase();
        const preparos = await db.getAllAsync('SELECT * FROM preparos WHERE categoria_id = ?', [catId]);
        for (const p of preparos) {
          await db.runAsync('UPDATE preparos SET categoria_id=? WHERE id=?', [null, p.id]);
        }
        await db.runAsync('DELETE FROM categorias_preparos WHERE id = ?', [catId]);
        if (filtroCategoria === catId) setFiltroCategoria(null);
        setConfirmDelete(null);
        loadData();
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
                <Pressable
                  key={item.id}
                  style={[styles.gridCard, isWeb && { cursor: 'pointer' }, selected && styles.rowSelected]}
                  onPress={() => handleRowPress(item)}
                  onLongPress={() => handleRowLongPress(item)}
                >
                  {({ hovered }) => {
                    // Refinamento visual 09/09: duplicar/excluir só no hover (desktop web).
                    const showActions = !isWeb || hovered;
                    return (
                  <>
                  {/* Tour v7 desktop (013): nome longo cortado mostra o nome inteiro ao passar o mouse. */}
                  <View style={styles.gridCardTop} ref={refTituloWeb(item.nome)}>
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
                  {/* UX audit 09/09: 2 linhas — nome inteiro em cima, custo + ações embaixo. */}
                  <View style={styles.gridCardBottom}>
                    <View style={{ flexShrink: 1 }}>
                      <Text style={[styles.gridCardPrice, { textAlign: 'left' }]}>
                        {formatCustoListaPreparo(item.custo_por_kg, item.unidade_medida)}
                      </Text>
                      <Text style={styles.gridCardRende} numberOfLines={1}>
                        Rende {formatRendimento(item.rendimento_total, item.unidade_medida)}
                      </Text>
                    </View>
                    {!bulk.active && (
                      <View style={[{ flexDirection: 'row', alignItems: 'center', marginLeft: 6, gap: 2 }, !showActions && { opacity: 0 }]}>
                        <TouchableOpacity
                          onPress={(e) => { e.stopPropagation && e.stopPropagation(); duplicarPreparo(item); }}
                          style={{ padding: 4 }}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel="Duplicar receita base"
                        >
                          <Icon name="copy" size={12} color={colors.disabled} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={(e) => { e.stopPropagation && e.stopPropagation(); solicitarExclusao(item.id, item.nome); }}
                          style={{ padding: 4 }}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel="Excluir receita base"
                        >
                          <Icon name="trash-2" size={12} color={colors.error || '#dc2626'} />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                  </>
                    );
                  }}
                </Pressable>
                );
              })}
            </View>)}
          </View>
        ))}
      </View>
    );
  }

  // Filtra linhas em janela de undo (P1-11) — memoizado para evitar map+filter a cada render.
  // Walkthrough 10/09 (P0): filtro de busca também na renderização (ver ProdutosListScreen).
  const termoBusca = normalizeSearch(busca);
  const visibleSections = useMemo(() => sections
    .map((s) => ({ ...s, totalCount: contagemSemOcultos(s, undoDelete.hiddenIds), data: s.data.filter((it) => !undoDelete.hiddenIds.has(it.id) && (!termoBusca || normalizeSearch(it.nome).includes(termoBusca))) }))
    .filter((s) => s.data.length > 0 || (filtroCategoria !== null && filtroCategoria === s.catId)),
    [sections, undoDelete.hiddenIds, filtroCategoria, termoBusca]);

  const soSemCategoria = visibleSections.length === 1 && (visibleSections[0].catId === null || visibleSections[0].catId === 'null');

  // UX audit 09/09: estado vazio com exemplo real quando não há NADA; variante de busca
  // quando a lista está vazia só por causa da busca.
  const emptyProps = busca.trim()
    ? { icon: 'search', semResultado: busca.trim() } // Tour v5 (147): Precí decepcionada
    : {
        icon: 'layers',
        title: 'Nenhuma receita base ainda',
        description: 'Massas, recheios e caldas que entram nos seus produtos.',
        ctaLabel: 'Cadastre sua primeira receita base',
        onPress: () => abrirCriacao(),
        comPreci: 'receitas',
      };

  // P3-B Stats summary — flatMap + reduces só recomputam quando visibleSections muda.
  const visibleItems = useMemo(() => visibleSections.flatMap((s) => s.data), [visibleSections]);

  const statsList = useMemo(() => {
    const visCount = visibleItems.length;
    if (visCount === 0) return [];
    const avgKg = visibleItems.reduce((acc, it) => acc + (Number(it.custo_por_kg) || 0), 0) / visCount;
    // Total derivado de custo_por_kg (o que os produtos usam) — custo_total gravado pode estar desatualizado.
    const totalCusto = visibleItems.reduce((acc, it) => acc + calcCustoTotalPreparo(it.custo_por_kg, it.rendimento_total, it.unidade_medida), 0);
    return [
      { icon: 'layers', label: 'Receitas base', value: String(visCount), color: colors.primary },
      { icon: 'tag', label: 'Médio/kg', value: formatCurrency(avgKg), color: colors.accent || '#FFD37A' },
      { icon: 'shopping-cart', label: 'Custo total', value: formatCurrency(totalCusto), color: colors.success || '#1a8a4f' },
    ];
  }, [visibleItems]);

  // Simplificação 12/2026: antes da lista só a busca + "Filtrar". Categorias,
  // ordenação e o resumo moram no painel que abre no botão.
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
            style={[styles.filtroChip, isActive && styles.filtroChipAtivo]}
            onPress={() => setFiltroCategoria(item.id === filtroCategoria ? null : item.id)}
            onLongPress={() => item.id !== null ? removerCategoria(item.id) : null}
          >
            {item.id === null ? (
              <Icon name="list" size={11} color={isActive ? '#fff' : colors.textSecondary} style={{ marginRight: 3 }} />
            ) : (
              <View style={[styles.chipDot, { backgroundColor: chipColor }]} />
            )}
            <Text style={[styles.filtroTexto, isActive && styles.filtroTextoAtivo]} numberOfLines={1}>
              {item.nome}
            </Text>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity style={styles.addCatBtn} onPress={() => { if (exigirEscrita()) setModalVisible(true); }} hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }} accessibilityRole="button" accessibilityLabel="Nova categoria">
        <Icon name="plus" size={14} color={colors.primary} />
      </TouchableOpacity>
    </ScrollView>
  );

  const menuOrdenar = (
    <SortMenu
      value={sortBy}
      onChange={setSortBy}
      options={[
        { key: 'favoritos', label: 'Favoritos primeiro', icon: 'star' },
        { key: 'nome_asc', label: 'Nome (A→Z)', icon: 'arrow-down' },
        { key: 'nome_desc', label: 'Nome (Z→A)', icon: 'arrow-up' },
        { key: 'recentes', label: 'Mais recentes', icon: 'clock' },
        { key: 'modificados', label: 'Editados recentemente', icon: 'edit-2' },
      ]}
    />
  );

  const filtrosAtivos = filtroCategoria !== null ? 1 : 0;
  const botaoFiltrar = (
    <TouchableOpacity
      style={[styles.filtrarBtn, (filtrosAbertos || filtrosAtivos > 0) && styles.filtrarBtnAtivo]}
      onPress={() => setFiltrosAbertos((v) => !v)}
      accessibilityRole="button"
      accessibilityState={{ expanded: filtrosAbertos }}
      accessibilityLabel="Filtrar e ordenar"
    >
      <Icon name="sliders" size={14} color={colors.primary} />
      <Text style={styles.filtrarTexto}>{filtrosAtivos > 0 ? `Filtrar (${filtrosAtivos})` : 'Filtrar'}</Text>
    </TouchableOpacity>
  );

  const painelFiltros = filtrosAbertos ? (
    <View style={styles.painelFiltros}>
      <View style={styles.painelLinha}>{menuOrdenar}</View>
      {filtrosCategoria}
      {filtroCategoria !== null ? (
        <TouchableOpacity hitSlop={hitSlopPara(48, 36)}
          style={styles.painelLink}
          onPress={() => removerCategoria(filtroCategoria)}
          accessibilityRole="button"
          accessibilityLabel="Excluir esta categoria"
        >
          <Icon name="x" size={14} color={colors.error} />
          <Text style={[styles.painelLinkTexto, { color: colors.error }]}>Excluir esta categoria</Text>
        </TouchableOpacity>
      ) : null}
      {statsList.length > 0 ? (
        isDesktop
          ? <ListStatsStrip stats={statsList} />
          : <PreparosStatsStripMobile stats={statsList} />
      ) : null}
    </View>
  ) : null;

  // Painel fechado com filtro ligado: mostra qual é, com "x" para tirar.
  const catFiltrada = filtroCategoria !== null ? categorias.find((c) => c.id === filtroCategoria) : null;
  const linhaFiltroAtivo = !filtrosAbertos && filtroCategoria !== null ? (
    <View style={styles.filtroAtivoLinha}>
      <TouchableOpacity hitSlop={hitSlopPara(48, 32)}
        style={styles.filtroAtivoChip}
        onPress={() => setFiltroCategoria(null)}
        accessibilityRole="button"
        accessibilityLabel={`Tirar o filtro ${catFiltrada ? catFiltrada.nome : 'de categoria'}`}
      >
        <Text style={styles.filtroAtivoTexto} numberOfLines={1}>{catFiltrada ? catFiltrada.nome : 'Categoria'}</Text>
        <Icon name="x" size={12} color={colors.primary} />
      </TouchableOpacity>
    </View>
  ) : null;

  // Faixa com dica da Precí no topo da lista (src/components/preci/faixa.js).
  const faixaPreci = (
    <PreciFaixa
      tela="receitas"
      visivel={faixaVisivel({
        carregando: loading, erro: !!loadError, buscando: !!busca.trim(),
        filtrando: filtroCategoria !== null, selecionando: bulk.active, vazio: totalPreparos === 0,
      })}
      dica={dicaDaTela('receitas', resumoReceitas(sections.flatMap((sec) => sec.data || [])))}
      style={styles.faixaPreci}
    />
  );

  return (
    <View style={styles.container}>
      {loadError === 'rede' ? (
        <PreciSemConexao temDados={totalPreparos > 0} onRetry={loadData} style={{ marginHorizontal: spacing.md, marginTop: spacing.sm }} />
      ) : null}
      {loadError && loadError !== 'rede' && (
        <View style={styles.errorBanner}>
          <Icon name="alert-triangle" size={16} color={colors.error} style={{ marginRight: 8 }} />
          <Text style={styles.errorBannerText}>Não foi possível carregar as receitas base.</Text>
          <TouchableOpacity onPress={loadData} style={styles.errorBannerBtn} activeOpacity={0.7}>
            <Text style={styles.errorBannerBtnText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      )}
      {/* Busca + Filtrar (o resto fica no painel recolhido) */}
      <View style={styles.headerBar}>
        <View style={styles.searchSortRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchBar style={{ marginRight: spacing.xs }} value={busca} onChangeText={setBusca} placeholder="Buscar receita..." />
          </View>
          {botaoFiltrar}
        </View>
        {linhaFiltroAtivo}
        {painelFiltros}
      </View>

      {/* UX audit 09/09: barra tracejada "Novo Preparo" removida — CTA duplicada com o FAB. */}

      {/* Content */}
      {isGrid ? (
        <ScrollView ref={rolagem.ref} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} {...rolagem.props()}>
          <View style={styles.desktopContentWrap}>
            <View style={styles.desktopContentInner}>
              {visibleSections.length === 0 ? (
                loading ? (
                  <Skeleton.List count={6} />
                ) : loadError ? null : (
                  <EmptyState {...emptyProps} />
                )
              ) : (
                <>
                  {faixaPreci}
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
          ListHeaderComponent={faixaPreci}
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
              <EmptyState {...emptyProps} />
            )
          }
          renderSectionHeader={({ section }) => {
            // Sem categorias criadas: não mostra o cabeçalho "Sem categoria".
            if (soSemCategoria) return <View style={{ height: spacing.xs }} />;
            const isCollapsed = collapsedSections[section.catId];
            return (
              <TouchableOpacity
                style={[styles.sectionHeader, isCompact && { paddingTop: 8, paddingBottom: 4 }]}
                onPress={() => setCollapsedSections(prev => ({ ...prev, [section.catId]: !prev[section.catId] }))}
                activeOpacity={0.6}
              >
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
            const unidadeInfo = getUnidadeInfo(item.unidade_medida);
            const selected = bulk.isSelected(item.id);

            // Simplificação 12/2026: linha = nome + 1 detalhe cinza + valor.
            // Duplicar/excluir saíram da linha: ficam na tela da receita base
            // (botões "Duplicar" e "Excluir") e no modo seleção (segurar a linha).
            return (
              <TouchableOpacity
                style={[
                  styles.row,
                  isFirst && styles.rowFirst,
                  isLast && styles.rowLast,
                  !isLast && styles.rowBorder,
                  selected && styles.rowSelected,
                  rowOverride,
                  { minHeight: rowMinHeight },
                ]}
                onPress={() => handleRowPress(item)}
                onLongPress={() => handleRowLongPress(item)}
                activeOpacity={0.6}
                accessibilityHint="Toque para editar. Segure para selecionar várias."
              >
                {bulk.active && (
                  <View style={[styles.checkbox, selected && styles.checkboxChecked, { marginRight: spacing.sm }]}>
                    {selected && <Icon name="check" size={14} color="#fff" />}
                  </View>
                )}

                <View style={styles.rowInfo}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} ref={refTituloWeb(item.nome)}>
                    {Number(item.favorito) === 1 && (
                      <Icon name="star" size={11} color={colors.yellow || '#FFC83A'} />
                    )}
                    <HighlightedText text={item.nome} query={busca} style={[styles.rowNome, nameOverride, { flexShrink: 1 }]} numberOfLines={2} />
                  </View>
                  <Text style={[styles.rowMarca, { fontSize: listItemSubtitleFontSize }]} numberOfLines={1}>
                    Rende {formatRendimento(item.rendimento_total, item.unidade_medida)}
                  </Text>
                </View>

                <Text style={styles.rowPreco} numberOfLines={1}>
                  {formatCurrency(calcCustoListaPreparo(item.custo_por_kg, item.unidade_medida))}
                  <Text style={styles.rowPrecoUn}>/{unidadeInfo.label}</Text>
                </Text>
              </TouchableOpacity>
            );
          }}
          ListFooterComponent={<View style={{ height: 20 }} />}
          ref={rolagem.ref}
          {...rolagem.props()}
        />
      )}
      <BotoesRolagem rolagem={rolagem} baixo={isDesktop ? 90 : 156} />

      {!bulk.active && (
        <FAB onPress={() => abrirCriacao()} label={isDesktop ? 'Nova receita base' : undefined} />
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
            if (item) setPreviewItem(item);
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

      <CategoryPickerModal
        visible={showMoveModal}
        title="Mover receitas base para..."
        subtitle={`${bulk.count} ${bulk.count === 1 ? 'item selecionado' : 'itens selecionados'}`}
        categorias={categorias}
        onSelect={moverEmMassa}
        onCancel={() => setShowMoveModal(false)}
      />

      <BulkPriceAdjustModal
        visible={showPriceModal}
        title="Reajustar custo de receita base"
        subtitle={`${bulk.count} ${bulk.count === 1 ? 'item selecionado' : 'itens selecionados'} · só receitas sem ingredientes`}
        currentLabel="custos de receita base"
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
        subtitle={previewItem?.categoria_nome || 'Sem categoria'}
        icon="layers"
        iconColor={colors.accent}
        meta={previewItem?.updated_at ? `Editado ${formatTimeAgo(previewItem.updated_at)}` : null}
        favorito={previewItem ? Number(previewItem.favorito) : 0}
        onToggleFavorite={previewItem ? () => toggleFavoritoSingular(previewItem) : undefined}
        fields={previewItem ? [
          { label: 'Categoria', value: previewItem.categoria_nome || 'Sem categoria' },
          { label: 'Unidade', value: previewItem.unidade_medida },
          { label: 'Rendimento', value: formatRendimento(previewItem.rendimento_total, previewItem.unidade_medida) },
          { label: 'Custo total', value: formatCurrency(calcCustoTotalPreparo(previewItem.custo_por_kg, previewItem.rendimento_total, previewItem.unidade_medida)) },
          { label: 'Custo por kg/L', value: formatCurrency(previewItem.custo_por_kg), accent: true },
        ] : []}
        onEdit={() => {
          const id = previewItem?.id;
          setPreviewItem(null);
          bulk.clear();
          if (id) abrirEdicao(id);
        }}
        onClose={() => setPreviewItem(null)}
      />

      {/* Sessão 28.9 — Modal popup pra Novo / Editar Preparo */}
      <EntityCreateModal
        visible={showCreateModal}
        mode="preparo"
        editId={editingId}
        nomeInicial={editingId ? null : nomeNovo}
        itensIniciais={editingId ? null : prefillNovo?.itens || null}
        rendimentoInicial={editingId ? null : prefillNovo?.rende || null}
        defaultCategoriaId={filtroCategoria}
        onClose={async () => {
          setShowCreateModal(false);
          setEditingId(null);
          setNomeNovo(null);
          setPrefillNovo(null);
          const voltarPara = voltarAoCancelarRef.current;
          voltarAoCancelarRef.current = null;
          if (voltarPara && !salvouRef.current) {
            try { navigation.navigate(voltarPara); } catch (_) { /* fica em Receitas */ }
            return;
          }
          // Cascata 3 níveis (produto → preparo): se este modal de preparo foi
          // aberto a partir da edição de um preparo DENTRO de um produto, sobra
          // uma flag reopenEntityModalAfterEdit com mode 'produto'. Ao fechar/
          // salvar aqui, voltamos pra tab Produtos pra o produto reabrir.
          try {
            const AsyncStorage = require('@react-native-async-storage/async-storage').default;
            const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
            if (raw) {
              const info = JSON.parse(raw);
              if (info?.mode === 'produto' && info?.ts && (Date.now() - info.ts) < 5 * 60 * 1000) {
                navigation.navigate('Produtos', { screen: 'ProdutosList' });
              }
            }
          } catch (_) {}
        }}
        onSaved={() => { salvouRef.current = true; loadData(); }}
        // Bug A fix — botão Excluir no footer do modal (modo edit). Fecha o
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
            <PreciDica naJanela texto="Categoria deixa a lista arrumadinha, tipo massas, recheios e caldas." reacao="lista" style={{ marginBottom: spacing.sm }} />

            <Text style={styles.modalLabel}>Nome da categoria</Text>
            <TextInput
              style={styles.modalInput}
              value={novaCategoria}
              onChangeText={setNovaCategoria}
              placeholder="Ex: Recheios, Caldas..."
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

  // Header
  headerBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },

  // Simplificação 12/2026: botão "Filtrar" + painel recolhido (mesmo padrão
  // em Ingredientes, Embalagens e Receitas base).
  filtrarBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 40, paddingHorizontal: 12, marginTop: spacing.xs,
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
  },
  filtrarBtnAtivo: { borderColor: colors.primary, backgroundColor: colors.primary + '0E' },
  filtrarTexto: { fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.primary },
  painelFiltros: { paddingTop: spacing.xs, gap: spacing.xs },
  painelLinha: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: layout.screenX },
  painelLink: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4,
    minHeight: 36, paddingHorizontal: spacing.md,
  },
  painelLinkTexto: { fontSize: fonts.small, fontFamily: fontFamily.medium },
  filtroAtivoLinha: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingHorizontal: layout.screenX, marginBottom: spacing.xs },
  filtroAtivoChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    minHeight: 32, paddingHorizontal: 12,
    borderRadius: 16, backgroundColor: colors.primary + '14',
  },
  filtroAtivoTexto: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.primary, maxWidth: 200 },
  rowPrecoUn: { fontSize: 14, fontFamily: fontFamily.regular, fontWeight: '400', color: colors.textSecondary },
  // Filtros
  filtrosList: { paddingHorizontal: layout.screenX, gap: 2 },
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingRight: layout.screenX,
  },
  // Refinamento visual 09/09: chips 30px de altura, raio 15, sem preenchimento
  // quando não selecionados; selecionado = verde-escuro da marca + texto branco.
  filtroChip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    height: 30,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.sm + 2,
    borderRadius: 15, borderWidth: 1, borderColor: colors.border, marginRight: 2,
  },
  filtroChipAtivo: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  chipDot: {
    width: 8, height: 8, borderRadius: 4, marginRight: 4,
  },
  filtroTexto: {
    fontSize: 12, fontWeight: '500', color: colors.text, maxWidth: 90,
    fontFamily: fontFamily.medium,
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
  sectionTitle: {
    fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.textSecondary, flex: 1, textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sectionCount: {
    fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.disabled,
  },

  // Rows agrupados
  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface,
    paddingVertical: 10, paddingLeft: spacing.sm + 2, paddingRight: spacing.sm + 2,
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
  // Tour v8 (Android 32): opaca (translúcida + elevation = dois tons no Android).
  rowSelected: {
    backgroundColor: '#F1F5F5',
  },


  // Info
  rowInfo: {
    flex: 1, marginRight: spacing.sm,
  },
  rowNome: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.text,
  },
  rowMarca: {
    fontSize: 12, fontFamily: fontFamily.regular,
    color: colors.textSecondary, marginTop: 1,
  },

  // Rodada 4 (A101): preço em peso normal e "/kg" do mesmo tamanho, em cinza.
  rowPreco: {
    fontSize: 14, fontFamily: fontFamily.medium, fontWeight: '500',
    color: colors.text,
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
    borderRadius: radius.md,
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
    fontSize: 14,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    color: colors.text,
    flex: 1,
  },
  gridCardPrice: {
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.primary,
    flexShrink: 0,
    textAlign: 'right',
    ...numeric,
  },
  gridCardRende: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },
  gridCatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  gridCatTitle: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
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
  errorBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fee2e2', borderLeftWidth: 3, borderLeftColor: colors.error,
    padding: spacing.sm + 2, marginHorizontal: spacing.md, marginTop: spacing.sm,
    borderRadius: borderRadius.sm,
  },
  errorBannerText: {
    flex: 1, color: colors.error, fontFamily: fontFamily.semiBold,
    fontWeight: '600', fontSize: fonts.small,
  },
  errorBannerBtn: {
    paddingHorizontal: spacing.sm + 2, paddingVertical: 6,
    backgroundColor: colors.error, borderRadius: borderRadius.sm,
  },
  errorBannerBtnText: {
    color: '#fff', fontFamily: fontFamily.bold, fontWeight: '700', fontSize: fonts.small,
  },
});
