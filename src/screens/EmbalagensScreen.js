import React, { useState, useCallback, useEffect, useRef } from 'react';
import { marcaReal } from '../utils/insumoDisplay';
import { View, Text, SectionList, ScrollView, StyleSheet, TouchableOpacity, Pressable, Alert, TextInput, Modal, Platform, RefreshControl } from 'react-native';
import { aoVoltarAoApp } from '../utils/aoVoltarAoApp';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import { clearQueryCache } from '../database/supabaseDb';
import { rowsOrThrow } from '../database/dbResult';
import FAB from '../components/FAB';
import { exigirEscrita } from '../utils/somenteLeitura';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, radius, numeric, layout } from '../utils/theme';
import { corDaCategoria, COR_SEM_CATEGORIA } from '../utils/corCategoria';
import { formatCurrency, formatCurrencyUnit, normalizeSearch } from '../utils/calculations';
import { refTituloWeb } from '../utils/tituloWeb';
import { subscribeDataChanged } from '../utils/dataSync';
import { inserirLinhaNaSecao, contagemSemOcultos } from '../utils/secoesOtimistas';
import SearchBar from '../components/SearchBar';
import EmptyState from '../components/EmptyState';
import PreciFaixa from '../components/preci/PreciFaixa';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import { ehErroDeConexao, aparelhoOnline } from '../utils/cargaSegura';
import PreciDica from '../components/preci/PreciDica';
import { dicaDaTela, faixaVisivel, resumoEmbalagens } from '../components/preci/faixa';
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
import ListStatsStrip from '../components/ListStatsStrip';
import { exportToCSV, isCsvExportSupported } from '../utils/exportCsv';
import ItemPreviewModal from '../components/ItemPreviewModal';
import { formatTimeAgo } from '../utils/timeAgo';
// Sprint 2 S5 — checagem central de dependências antes de delete (audit P0-05).
import { contarDependencias, formatarMensagemDeps } from '../services/dependenciesService';
import ViewModeToggle from '../components/ViewModeToggle';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useUndoableDelete from '../hooks/useUndoableDelete';
import useBulkSelection from '../hooks/useBulkSelection';
import { t } from '../i18n/pt-BR';
import TecladoNoModal from '../components/TecladoNoModal';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { hitSlopPara } from '../utils/alvoToque';



// Cor da badge de unidade
// Sessão Mobile-29 — bug fix: antes usava getTipoUnidade(), que retornava
// 'peso' (label "kg") como fallback para qualquer unidade não-mapeada
// ("Unidades", "Metros", "Rolos"). Resultado: TODA embalagem cadastrada
// em "Unidades" aparecia como "kg" na lista. Agora respeitamos o valor
// real cadastrado em item.unidade_medida e usamos 'un' como fallback
// quando vazio (NUNCA 'kg').
function getUnidadeInfo(unidade) {
  const raw = (unidade || '').toString().trim();
  if (!raw) return { label: 'un', color: colors.purple };
  const lower = raw.toLowerCase();
  // Mapas curtos pra unidades comuns do form de embalagem.
  if (lower.startsWith('unidad')) return { label: 'un', color: colors.purple };
  if (lower.startsWith('metro')) return { label: 'm', color: colors.accent };
  if (lower.startsWith('rolo')) return { label: 'rolo', color: colors.coral };
  if (lower === 'kg' || lower === 'quilograma' || lower === 'quilo') return { label: 'kg', color: colors.primary };
  if (lower === 'g' || lower === 'grama' || lower === 'gramas') return { label: 'g', color: colors.primary };
  if (lower === 'l' || lower === 'litro' || lower === 'litros') return { label: 'L', color: colors.accent };
  if (lower === 'ml') return { label: 'mL', color: colors.accent };
  // Para qualquer outra string, mostra os 4 primeiros chars do que foi cadastrado.
  return { label: raw.slice(0, 4), color: colors.purple };
}

export default function EmbalagensScreen({ navigation }) {
  const { isDesktop } = useResponsiveLayout();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  const isWeb = Platform.OS === 'web';
  const isFocused = useIsFocused();
  const [sections, setSections] = useState([]);
  const [totalEmbalagens, setTotalEmbalagens] = useState(0);
  const [categorias, setCategorias] = useState([]);
  const [filtroCategoria, setFiltroCategoria] = usePersistedState('embalagens.filtroCategoria', null);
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
  const [sortBy, setSortBy] = usePersistedState('embalagens.sortBy', 'nome_asc');
  const [viewMode, setViewMode] = usePersistedState('embalagens.viewMode', 'list');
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
  // Simplificação 12/2026: ordenar, categorias, nota fiscal e resumo ficam
  // atrás do botão "Filtrar" (lista primeiro, como Nubank/Shopify).
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  function toggleDesktopSection(key) { setCollapsedDesktop(prev => ({...prev, [key]: !prev[key]})); }

  async function handleRefresh() {
    // Puxar para atualizar = ler de novo do servidor (o cache de 45 s pode ter
    // o que mudou em outro aparelho).
    try { clearQueryCache(); } catch (_) {}
    setRefreshing(true);
    try { await loadData(); } finally { setRefreshing(false); }
  }

  // Sessão 28.46: lógica de redirect pro Produto/Preparo quando user voltou
  // de uma edição via modal. Extraída pra função pra rodar via useFocusEffect
  // E via focus listener (useFocusEffect flaky no web — Sessão 28.27/28.43).
  // Antes: ficava só dentro do useFocusEffect → user terminava de criar
  // embalagem e ficava em EmbalagensScreen ao invés de voltar pro produto.
  //
  // Sessão Mobile-29 — bug fix: clicar no tab Embalagens reabria o form que
  // estava sendo editado. Causa: flags stale (reopenEntityModalAfterEdit/
  // reopenPreparoFormAfterEdit) sobreviviam entre navegações. Agora só
  // executamos o redirect se o flag for explicitamente uma cascata recente
  // (existe `pendingAddType === 'embalagem'` OU `reopenNestedPreparo`).
  // Flags sem pendingAddType ou de cascata já concluída → ignoramos e limpamos.
  const checkReopenFlag = useCallback(async () => {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      // Sessão 28.50: também detecta retorno pro PreparoForm full-screen.
      // Caso user tenha clicado "Cadastrar nova embalagem" de DENTRO de um
      // PreparoFormScreen (não popup), volta pra ele com o id preservado.
      try {
        const rawPrep = await AsyncStorage.getItem('reopenPreparoFormAfterEdit');
        if (rawPrep) {
          const infoPrep = JSON.parse(rawPrep);
          // Só considera válido se for cascata recente E pendente (pendingAddType=embalagem).
          const isCascadaPendente = infoPrep?.pendingAddType === 'embalagem'
            && infoPrep?.ts && (Date.now() - infoPrep.ts) < 5 * 60 * 1000;
          if (isCascadaPendente) {
            await AsyncStorage.removeItem('reopenPreparoFormAfterEdit');
            navigation.navigate('Preparos', {
              screen: 'PreparoForm',
              params: infoPrep.preparoId ? { id: infoPrep.preparoId } : {},
            });
            return;
          }
          // Flag stale ou já consumida → limpa.
          await AsyncStorage.removeItem('reopenPreparoFormAfterEdit');
        }
      } catch {}

      const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
      if (!raw) return;
      const info = JSON.parse(raw);
      if (!info?.ts || (Date.now() - info.ts) > 5 * 60 * 1000) {
        await AsyncStorage.removeItem('reopenEntityModalAfterEdit');
        return;
      }
      // Só redireciona se ainda há cascata pendente (pendingAddType=embalagem
      // direto OU dentro de reopenNestedPreparo). Senão é flag stale → limpa.
      const cascataDireta = info?.pendingAddType === 'embalagem';
      const cascataNested = info?.reopenNestedPreparo?.pendingAddType === 'embalagem';
      if (!cascataDireta && !cascataNested) {
        await AsyncStorage.removeItem('reopenEntityModalAfterEdit');
        return;
      }
      if (info.mode === 'produto') navigation.navigate('Produtos', { screen: 'ProdutosList' });
      else if (info.mode === 'preparo') navigation.navigate('Preparos', { screen: 'Preparos' });
    } catch {}
  }, [navigation]);

  // Sessão 28.43/28.46: subscribe pra mudanças em embalagens (AtualizarPrecos)
  // + focus listener fallback (RN useFocusEffect flaky no web) + reopen flag check.
  // Audit UX (limpeza QA 09/09): estes listeners eram registrados UMA vez e
  // capturavam o `loadData` do PRIMEIRO render — ou seja, recarregavam a lista
  // com `busca`/filtro/ordenação vazios. Sintoma: fechar um modal (ou trocar de
  // aba do navegador) devolvia a lista COMPLETA enquanto a caixa de busca
  // continuava com o texto digitado, e o item clicado deixava de ser o que
  // estava na tela. `loadDataRef` mantém sempre a versão atual.
  const loadDataRef = useRef(loadData);
  useEffect(() => { loadDataRef.current = loadData; });
  // Tour v6 (240): embalagem nova entra na lista na hora (a releitura vem atrás).
  const inserirNaListaRef = useRef(null);
  inserirNaListaRef.current = (linha) => {
    if (!linha || linha.id == null || busca.trim() || filtroCategoria !== null) return;
    setSections((secs) => inserirLinhaNaSecao(secs, linha));
  };

  useEffect(() => {
    const unsub = subscribeDataChanged((table, linha) => {
      if (table !== 'embalagens') return;
      if (linha) inserirNaListaRef.current?.(linha);
      loadDataRef.current();
    });
    const unsubFocus = navigation.addListener('focus', () => {
      loadDataRef.current();
      // Sessão 28.46: também checa flag aqui (web)
      checkReopenFlag();
    });
    let onVis;
    if (typeof document !== 'undefined' && document.addEventListener) {
      onVis = () => {
        if (!document.hidden) {
          loadDataRef.current();
          checkReopenFlag();
        }
      };
      document.addEventListener('visibilitychange', onVis);
    }
    // App instalado: o mesmo recarregamento quando o app volta ao primeiro plano.
    const pararAoVoltar = aoVoltarAoApp(() => { loadDataRef.current(); checkReopenFlag(); });
    return () => {
      pararAoVoltar();
      unsub();
      unsubFocus();
      if (onVis && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [navigation, checkReopenFlag]);

  useFocusEffect(useCallback(() => {
    loadData();
    checkReopenFlag();
    return () => setConfirmDelete(null);
  }, [filtroCategoria, busca, sortBy, checkReopenFlag]));

  // Tour v6 (Frente A, item 2): o esqueleto só na 1ª carga. Voltar para a
  // tela, buscar ou trocar a ordem relê por trás com a lista na tela (antes
  // cada foco/tecla trocava tudo pelo esqueleto por ~3 s).
  const carregouRef = useRef(false);
  async function loadData() {
    if (!carregouRef.current) setLoading(true);
    setLoadError(false);
    try {
    const db = await getDatabase();
    // Tour v6 (240): categorias e embalagens juntas (eram uma ida ao servidor atrás da outra).
    const orderClausesJ = {
      nome_asc: 'nome COLLATE NOCASE ASC',
      nome_desc: 'nome COLLATE NOCASE DESC',
      recentes: 'id DESC',
      preco_desc: 'preco_unitario DESC',
      preco_asc: 'preco_unitario ASC',
      modificados: 'updated_at DESC', // P3-I
      favoritos: 'nome COLLATE NOCASE ASC', // P3-H — re-sort em JS
    };
    const [catsRaw, embsRaw] = await Promise.all([
      db.getAllAsync('SELECT * FROM categorias_embalagens ORDER BY nome'),
      db.getAllAsync(`SELECT * FROM embalagens ORDER BY ${orderClausesJ[sortBy] || orderClausesJ.nome_asc}`),
    ]);
    const cats = rowsOrThrow(catsRaw);
    setCategorias(cats);

    // Monta mapa de cores fixo por ID
    const colorMap = {};
    cats.forEach((c) => { colorMap[c.id] = corDaCategoria(c.nome); });
    colorMap['null'] = COR_SEM_CATEGORIA;
    setCatColorMap(colorMap);

    let embalagens = rowsOrThrow(embsRaw);
    if (sortBy === 'favoritos') {
      embalagens = [...embalagens].sort((a, b) => {
        const fa = a.favorito ? 1 : 0, fb = b.favorito ? 1 : 0;
        if (fa !== fb) return fb - fa;
        return String(a.nome || '').localeCompare(String(b.nome || ''));
      });
    }
    setTotalEmbalagens(embalagens.length);

    let embalagensFiltradas = embalagens;
    if (busca.trim()) {
      const termo = normalizeSearch(busca);
      embalagensFiltradas = embalagens.filter(m =>
        normalizeSearch(m.nome).includes(termo) ||
        (m.marca && normalizeSearch(m.marca).includes(termo))
      );
    }

    const grouped = {};
    const semCategoria = { id: null, nome: 'Sem categoria', icone: 'inbox' };

    cats.forEach(c => { grouped[c.id] = { ...c, data: [] }; });
    grouped['null'] = { ...semCategoria, data: [] };

    embalagensFiltradas.forEach(m => {
      const catId = m.categoria_id || 'null';
      if (grouped[catId]) {
        grouped[catId].data.push(m);
      } else {
        grouped['null'].data.push(m);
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

    setSections(secs);
    carregouRef.current = true;
    } catch (e) {
      console.error('[EmbalagensScreen.loadData]', e);
      // Tour v6 (316/318): sem internet vira a Precí esperando, não o vermelho.
      setLoadError(ehErroDeConexao(e, { online: aparelhoOnline() }) ? 'rede' : true);
    } finally {
      setLoading(false);
    }
  }

  // Só leitura: criar/duplicar/editar abre a assinatura (exigirEscrita).
  function novaEmbalagem() {
    if (!exigirEscrita()) return;
    navigation.navigate('EmbalagemForm', {});
  }

  async function duplicarEmbalagem(item) {
    if (!exigirEscrita()) return;
    try {
      const db = await getDatabase();
      const result = await db.runAsync(
        'INSERT INTO embalagens (nome, marca, categoria_id, quantidade, unidade_medida, preco_embalagem, preco_unitario, updated_at) VALUES (?,?,?,?,?,?,?,?)',
        [item.nome + ' (cópia)', item.marca, item.categoria_id, item.quantidade, item.unidade_medida, item.preco_embalagem, item.preco_unitario, new Date().toISOString()]
      );
      const newId = result?.lastInsertRowId;
      if (newId) {
        navigation.navigate('EmbalagemForm', { id: newId });
      } else {
        loadData();
      }
    } catch (e) {
      console.error('[EmbalagensScreen.duplicarEmbalagem]', e);
      Alert.alert('Erro', 'Não foi possível duplicar a embalagem.');
    }
  }

  async function solicitarExclusao(id, nome) {
    // Sprint 2 S5 — antes de excluir, mostra ao usuário em quantos produtos esta
    // embalagem aparece. Não bloqueia, mas evita órfãos silenciosos.
    let mensagemExtra = null;
    try {
      const db = await getDatabase();
      const deps = await contarDependencias(db, 'embalagem', id);
      if (deps.total > 0) {
        mensagemExtra = formatarMensagemDeps(deps, { acao: 'excluir', entidade: 'embalagem', artigo: 'esta' });
      }
    } catch (e) {
      console.error('[EmbalagensScreen.solicitarExclusao.deps]', e);
    }
    setConfirmDelete({
      comDesfazer: true, // tem DESFAZER logo depois
      titulo: 'Excluir embalagem',
      nome,
      mensagemExtra,
      onConfirm: async () => {
        setConfirmDelete(null);
        await undoDelete.requestDelete({
          id,
          message: `Embalagem “${nome}” excluída`,
          commit: async () => {
            const db = await getDatabase();
            await db.runAsync('DELETE FROM embalagens WHERE id = ?', [id]);
          },
          onCommitted: () => loadData(),
        });
      },
    });
  }

  async function solicitarExclusaoEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    // Sprint 2 S5 — soma dependências de todos os ids selecionados.
    let mensagemExtra = null;
    try {
      const db = await getDatabase();
      let totalRefs = 0;
      for (const id of ids) {
        const deps = await contarDependencias(db, 'embalagem', id);
        totalRefs += deps.total;
      }
      if (totalRefs > 0) {
        mensagemExtra = `${totalRefs} referência${totalRefs === 1 ? '' : 's'} ${totalRefs === 1 ? 'será afetada' : 'serão afetadas'} ao excluir essas embalagens (produtos perderão essa embalagem do cálculo de custo).`;
      }
    } catch (e) {
      console.error('[EmbalagensScreen.solicitarExclusaoEmMassa.deps]', e);
    }
    setConfirmDelete({
      comDesfazer: true, // tem DESFAZER logo depois
      titulo: ids.length === 1 ? 'Excluir embalagem' : `Excluir ${ids.length} embalagens`,
      nome: ids.length === 1 ? null : `${ids.length} itens selecionados`,
      mensagemExtra,
      onConfirm: async () => {
        setConfirmDelete(null);
        await undoDelete.requestDelete({
          id: ids,
          message: ids.length === 1 ? '1 embalagem excluída' : `${ids.length} embalagens excluídas`,
          commit: async () => {
            const db = await getDatabase();
            const placeholders = ids.map(() => '?').join(',');
            await db.runAsync(`DELETE FROM embalagens WHERE id IN (${placeholders})`, ids);
          },
          onCommitted: () => loadData(),
        });
        bulk.clear();
      },
    });
  }

  function handleRowPress(item) {
    if (bulk.active) bulk.toggle(item.id);
    else navigation.navigate('EmbalagemForm', { id: item.id });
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
      `UPDATE embalagens SET categoria_id = ? WHERE id IN (${placeholders})`,
      [catId, ...ids]
    );
    bulk.clear();
    setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'embalagem movida' : 'embalagens movidas'}`, icon: 'folder' });
    loadData();
  }

  async function duplicarEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(
      `SELECT * FROM embalagens WHERE id IN (${placeholders})`, ids
    );
    await Promise.all(itens.map(item => db.runAsync(
      'INSERT INTO embalagens (nome, marca, categoria_id, quantidade, unidade_medida, preco_embalagem, preco_unitario) VALUES (?,?,?,?,?,?,?)',
      [item.nome + ' (cópia)', item.marca, item.categoria_id, item.quantidade, item.unidade_medida, item.preco_embalagem, item.preco_unitario]
    )));
    bulk.clear();
    setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'embalagem duplicada' : 'embalagens duplicadas'}`, icon: 'copy' });
    loadData();
  }

  async function reajustarEmMassa({ mode, value, sign }) {
    const ids = Array.from(bulk.selectedIds);
    setShowPriceModal(false);
    if (ids.length === 0 || !value) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(`SELECT * FROM embalagens WHERE id IN (${placeholders})`, ids);
    const factor = mode === 'percent' ? 1 + (sign * value) / 100 : null;
    await Promise.all(itens.map((item) => {
      const oldPreco = Number(item.preco_embalagem) || 0;
      let novoPreco = mode === 'percent' ? oldPreco * factor : oldPreco + sign * value;
      if (novoPreco < 0) novoPreco = 0;
      const qtd = Number(item.quantidade) || 0;
      // Sessão 28.44 — bug #10: se qtd<=0 (legado/corrompido), MANTÉM o
      // preco_unitario antigo em vez de zerar. Antes: zerava silenciosamente,
      // sobrescrevendo valor legítimo anterior.
      const oldUnit = Number(item.preco_unitario) || 0;
      const novoUnit = qtd > 0 ? novoPreco / qtd : oldUnit;
      return db.runAsync(
        'UPDATE embalagens SET preco_embalagem = ?, preco_unitario = ? WHERE id = ?',
        [novoPreco, novoUnit, item.id]
      );
    }));
    // Receitas base que usam essas embalagens têm o custo refeito (antes só a tela de
    // edição individual/Atualizar preços faziam o cascade). Em segundo plano.
    (async () => {
      try {
        const { sincronizarCustosPreparos } = await import('../services/cascadeRecalc');
        await sincronizarCustosPreparos(db);
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('preparos');
        notifyDataChanged('produtos');
      } catch (e) { console.warn('[Embalagens.reajuste.cascade]', e); }
    })();
    bulk.clear();
    const sigStr = sign === 1 ? '+' : '−';
    const valStr = mode === 'percent' ? `${String(value).replace('.', ',')}%` : formatCurrency(value);
    setInfoToast({
      message: `${ids.length} ${ids.length === 1 ? 'embalagem reajustada' : 'embalagens reajustadas'} (${sigStr}${valStr})`,
      icon: 'trending-up',
    });
    loadData();
  }

  // P3-H Favoritar/Desfavoritar em massa
  async function favoritarEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    const db = await getDatabase();
    const itens = visibleItems.filter((i) => bulk.isSelected(i.id));
    const allFav = itens.every((i) => Number(i.favorito) === 1);
    const novoVal = allFav ? 0 : 1;
    await Promise.all(ids.map((id) =>
      db.runAsync('UPDATE embalagens SET favorito = ? WHERE id = ?', [novoVal, id])
    ));
    bulk.clear();
    setInfoToast({
      message: novoVal === 1
        ? `${ids.length} ${ids.length === 1 ? 'embalagem favoritada' : 'embalagens favoritadas'}`
        : `${ids.length} ${ids.length === 1 ? 'embalagem desfavoritada' : 'embalagens desfavoritadas'}`,
      icon: 'star',
    });
    loadData();
  }

  async function toggleFavoritoSingular(item) {
    if (!item) return;
    if (!exigirEscrita()) return;
    const db = await getDatabase();
    const novo = Number(item.favorito) === 1 ? 0 : 1;
    await db.runAsync('UPDATE embalagens SET favorito = ? WHERE id = ?', [novo, item.id]);
    setPreviewItem({ ...item, favorito: novo });
    loadData();
  }

  async function exportarCSVEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(
      `SELECT e.*, c.nome AS categoria_nome FROM embalagens e LEFT JOIN categorias_embalagens c ON c.id = e.categoria_id WHERE e.id IN (${placeholders}) ORDER BY e.nome`,
      ids
    );
    const rows = itens.map((it) => ({
      nome: it.nome,
      marca: it.marca || '',
      categoria: it.categoria_nome || 'Sem categoria',
      unidade: it.unidade_medida,
      quantidade: it.quantidade,
      preco_embalagem: it.preco_embalagem,
      preco_unitario: it.preco_unitario,
    }));
    const ok = exportToCSV('embalagens.csv', rows, [
      { key: 'nome', label: 'Nome' },
      { key: 'marca', label: 'Marca' },
      { key: 'categoria', label: 'Categoria' },
      { key: 'unidade', label: 'Unidade' },
      { key: 'quantidade', label: 'Quantidade' },
      { key: 'preco_embalagem', label: 'Preço da embalagem (R$)' },
      { key: 'preco_unitario', label: 'Preço unitário (R$)' },
    ]);
    if (ok) {
      bulk.clear();
      setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'embalagem exportada' : 'embalagens exportadas'}`, icon: 'download' });
    }
  }

  async function adicionarCategoria() {
    if (!novaCategoria.trim()) return Alert.alert(t.alertAttention, t.validation.requiredCategoryName);
    const db = await getDatabase();
    await db.runAsync('INSERT INTO categorias_embalagens (nome, icone) VALUES (?, ?)', [novaCategoria.trim(), novoIcone]);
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
      mensagemExtra: 'As embalagens dela continuam salvas, só ficam sem categoria.',
      onConfirm: async () => {
        try {
          const db = await getDatabase();
          // single bulk UPDATE em vez de loop N+1
          await db.runAsync('UPDATE embalagens SET categoria_id=NULL, updated_at=? WHERE categoria_id=?', [new Date().toISOString(), catId]);
          await db.runAsync('DELETE FROM categorias_embalagens WHERE id = ?', [catId]);
          if (filtroCategoria === catId) setFiltroCategoria(null);
          setConfirmDelete(null);
          setInfoToast?.({ message: 'Categoria removida', tone: 'info' });
          loadData();
        } catch (e) {
          console.error('[EmbalagensScreen.removerCategoria]', e);
          setConfirmDelete(null);
          Alert.alert('Erro', 'Não foi possível remover a categoria.');
        }
      },
    });
  }

  // Filtra linhas em janela de undo (P1-11)
  // Walkthrough 10/09 (P0): filtro de busca também na renderização (ver ProdutosListScreen).
  const termoBusca = normalizeSearch(busca);
  const casaBusca = (it) => !termoBusca || normalizeSearch(it.nome).includes(termoBusca) || normalizeSearch(it.marca || '').includes(termoBusca);
  const visibleSections = sections
    .map((s) => ({ ...s, totalCount: contagemSemOcultos(s, undoDelete.hiddenIds), data: s.data.filter((it) => !undoDelete.hiddenIds.has(it.id) && casaBusca(it)) }))
    .filter((s) => s.data.length > 0 || (filtroCategoria !== null && filtroCategoria === s.catId));

  const soSemCategoria = visibleSections.length === 1 && (visibleSections[0].catId === null || visibleSections[0].catId === 'null');

  // UX audit 09/09: estado vazio com exemplo real quando não há NADA; variante de busca
  // quando a lista está vazia só por causa da busca.
  const emptyProps = busca.trim()
    ? { icon: 'search', semResultado: busca.trim() } // Tour v5 (147): Precí decepcionada
    : {
        icon: 'package',
        title: 'Nenhuma embalagem ainda',
        description: 'Caixas, potes e sacos que você usa para entregar.',
        ctaLabel: 'Cadastre sua primeira embalagem',
        onPress: novaEmbalagem,
        comPreci: 'embalagens',
      };

  // P3-B Stats summary
  const visibleItems = visibleSections.flatMap((s) => s.data);
  const visCount = visibleItems.length;
  const avgUnit = visCount
    ? visibleItems.reduce((acc, it) => acc + (Number(it.preco_unitario) || 0), 0) / visCount
    : 0;
  const totalEmb = visibleItems.reduce((acc, it) => acc + (Number(it.preco_embalagem) || 0), 0);
  const statsList = visCount > 0 ? [
    { icon: 'package', label: 'Itens', value: String(visCount), color: colors.primary },
    { icon: 'tag', label: 'Médio/un.', value: formatCurrency(avgUnit), color: colors.accent || '#FFD37A' },
    { icon: 'shopping-cart', label: 'Total estoque', value: formatCurrency(totalEmb), color: colors.success || '#1a8a4f' },
  ] : [];

  // Simplificação 12/2026: antes da lista só a busca + "Filtrar". Categorias,
  // ordenação, nota fiscal e o resumo moram no painel que abre no botão.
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
        { key: 'preco_desc', label: 'Preço (maior)', icon: 'trending-up' },
        { key: 'preco_asc', label: 'Preço (menor)', icon: 'trending-down' },
      ]}
    />
  );

  // Importar nota fiscal (10/12/2026): entrada secundária; o "+" segue indo direto ao cadastro.
  const botaoImportarNota = (
    <View style={styles.importarNotaWrap}>
      <TouchableOpacity
        style={styles.importarNotaBtn}
        onPress={() => { if (exigirEscrita()) navigation.navigate('ImportarNota'); }}
        accessibilityRole="button"
        accessibilityLabel="Importar nota fiscal"
      >
        <Icon name="file-text" size={14} color={colors.primary} />
        <Text style={styles.importarNotaTexto}>Importar nota fiscal</Text>
      </TouchableOpacity>
    </View>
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
      {botaoImportarNota}
      {statsList.length > 0 ? <ListStatsStrip stats={statsList} /> : null}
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
      tela="embalagens"
      visivel={faixaVisivel({
        carregando: loading, erro: !!loadError, buscando: !!busca.trim(),
        filtrando: filtroCategoria !== null, selecionando: bulk.active, vazio: totalEmbalagens === 0,
      })}
      dica={dicaDaTela('embalagens', resumoEmbalagens(sections.flatMap((sec) => sec.data || [])))}
      style={styles.faixaPreci}
    />
  );

  return (
    <View style={styles.container}>
      {loadError === 'rede' ? (
        <PreciSemConexao temDados={totalEmbalagens > 0} onRetry={loadData} style={{ marginHorizontal: spacing.md, marginTop: spacing.sm }} />
      ) : null}
      {loadError && loadError !== 'rede' && (
        <View style={styles.errorBanner}>
          <Icon name="alert-triangle" size={16} color={colors.error} style={{ marginRight: 8 }} />
          <Text style={styles.errorBannerText}>Não foi possível carregar as embalagens.</Text>
          <TouchableOpacity onPress={loadData} style={styles.errorBannerBtn} activeOpacity={0.7}>
            <Text style={styles.errorBannerBtnText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      )}
      {/* Busca + Filtrar (o resto fica no painel recolhido) */}
      <View style={styles.headerBar}>
        <View style={styles.searchSortRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchBar style={{ marginRight: spacing.xs }} value={busca} onChangeText={setBusca} placeholder="Buscar embalagem..." />
          </View>
          {botaoFiltrar}
        </View>
        {linhaFiltroAtivo}
        {painelFiltros}
      </View>

      {/* UX audit 09/09: barra tracejada "Nova embalagem" removida — CTA duplicada com o FAB. */}

      {/* Lista agrupada */}
      {isGrid ? (
        <ScrollView ref={rolagem.ref} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} {...rolagem.props()}>
          <View style={styles.desktopContentWrap}>
            <View style={styles.desktopContentInner}>
              {loading ? (
                <Skeleton.List count={6} />
              ) : visibleSections.length === 0 ? (
                loadError ? null : <EmptyState {...emptyProps}>{!busca.trim() ? (<TouchableOpacity style={[styles.importarNotaBtn, { alignSelf: 'center' }]} onPress={() => { if (exigirEscrita()) navigation.navigate('ImportarNota'); }} accessibilityRole="button" accessibilityLabel="Importar nota fiscal"><Icon name="file-text" size={14} color={colors.primary} /><Text style={styles.importarNotaTexto}>Ou importe uma nota fiscal</Text></TouchableOpacity>) : null}</EmptyState>
              ) : (
                <>
                {faixaPreci}
                <View style={styles.desktopGrid}>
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
                            <View style={styles.gridCardTop}>
                              {bulk.active && (
                                <View style={[styles.checkbox, selected && styles.checkboxChecked, { marginRight: 8, marginLeft: 0 }]}>
                                  {selected && <Icon name="check" size={12} color="#fff" />}
                                </View>
                              )}
                              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }} ref={refTituloWeb(item.nome + (item.marca ? ' (' + item.marca + ')' : ''))}>
                                {Number(item.favorito) === 1 && (
                                  <Icon name="star" size={11} color={colors.yellow || '#FFC83A'} style={{ marginRight: 4 }} />
                                )}
                                <HighlightedText text={item.nome} query={busca} style={styles.gridCardName} numberOfLines={1} />
                                {item.marca ? <Text style={[styles.gridCardName, { color: colors.textSecondary, fontWeight: '400', flexShrink: 1, marginLeft: 4 }]} numberOfLines={1}>({item.marca})</Text> : null}
                              </View>
                            </View>
                            {/* UX audit 09/09: 2 linhas (nome inteiro em cima) + duplicar/excluir no
                                desktop, como em Preparos/Produtos — antes não havia como excluir
                                uma embalagem direto da tela no desktop. */}
                            <View style={styles.gridCardBottom}>
                              <Text style={styles.gridCardPrice}>{formatCurrencyUnit(item.preco_unitario)}<Text style={styles.rowPrecoUn}>/{getUnidadeInfo(item.unidade_medida).label}</Text></Text>
                              {!bulk.active && (
                                <View style={[{ flexDirection: 'row', alignItems: 'center', marginLeft: 6, gap: 2 }, !showActions && { opacity: 0 }]}>
                                  <TouchableOpacity
                                    onPress={(e) => { e.stopPropagation && e.stopPropagation(); duplicarEmbalagem(item); }}
                                    style={{ padding: 4 }}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                    accessibilityRole="button"
                                    accessibilityLabel="Duplicar embalagem"
                                    {...(isWeb ? { title: 'Duplicar embalagem' } : {})}
                                  >
                                    <Icon name="copy" size={12} color={colors.disabled} />
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    onPress={(e) => { e.stopPropagation && e.stopPropagation(); solicitarExclusao(item.id, item.nome); }}
                                    style={{ padding: 4 }}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                    accessibilityRole="button"
                                    accessibilityLabel="Excluir embalagem"
                                    {...(isWeb ? { title: 'Excluir embalagem' } : {})}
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
              <EmptyState {...emptyProps}>{!busca.trim() ? (<TouchableOpacity style={[styles.importarNotaBtn, { alignSelf: 'center' }]} onPress={() => { if (exigirEscrita()) navigation.navigate('ImportarNota'); }} accessibilityRole="button" accessibilityLabel="Importar nota fiscal"><Icon name="file-text" size={14} color={colors.primary} /><Text style={styles.importarNotaTexto}>Ou importe uma nota fiscal</Text></TouchableOpacity>) : null}</EmptyState>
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
            // Duplicar/excluir saíram da linha: ficam na tela da embalagem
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {Number(item.favorito) === 1 && (
                      <Icon name="star" size={11} color={colors.yellow || '#FFC83A'} />
                    )}
                    <HighlightedText text={item.nome} query={busca} style={[styles.rowNome, nameOverride, { flexShrink: 1 }]} numberOfLines={2} />
                  </View>
                  {item.marca ? (
                    <HighlightedText text={item.marca} query={busca} style={[styles.rowMarca, { fontSize: listItemSubtitleFontSize }]} numberOfLines={1} />
                  ) : null}
                </View>

                <Text style={styles.rowPreco} numberOfLines={1}>
                  {formatCurrencyUnit(item.preco_unitario)}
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

      {/* Tour v6 (327): lista vazia já tem "Cadastre sua primeira embalagem"; sem FAB repetido. */}
      {!bulk.active && !(totalEmbalagens === 0 && !loading && !loadError) && (
        <FAB onPress={novaEmbalagem} label={isDesktop ? 'Nova embalagem' : undefined} />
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
          { icon: 'star', label: (() => {
            const sel = visibleItems.filter((i) => bulk.isSelected(i.id));
            return sel.length > 0 && sel.every((i) => Number(i.favorito) === 1) ? 'Desfavoritar' : 'Favoritar';
          })(), onPress: favoritarEmMassa },
          { icon: 'trending-up', label: 'Reajustar', onPress: () => { if (exigirEscrita()) setShowPriceModal(true); } },
          ...(isCsvExportSupported() ? [{ icon: 'download', label: 'Planilha (Excel)', onPress: exportarCSVEmMassa }] : []),
        ]}
      />

      <CategoryPickerModal
        visible={showMoveModal}
        title="Mover embalagens para..."
        subtitle={`${bulk.count} ${bulk.count === 1 ? 'item selecionado' : 'itens selecionados'}`}
        categorias={categorias}
        onSelect={moverEmMassa}
        onCancel={() => setShowMoveModal(false)}
      />

      <BulkPriceAdjustModal
        visible={showPriceModal}
        title="Reajustar preço de embalagens"
        subtitle={`${bulk.count} ${bulk.count === 1 ? 'item selecionado' : 'itens selecionados'}`}
        currentLabel="preços de embalagem"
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
        subtitle={marcaReal(previewItem?.marca) || (previewItem?.categoria_nome || 'Sem categoria')}
        meta={previewItem?.updated_at ? `Editado ${formatTimeAgo(previewItem.updated_at)}` : null}
        favorito={previewItem ? Number(previewItem.favorito) : 0}
        onToggleFavorite={previewItem ? () => toggleFavoritoSingular(previewItem) : undefined}
        icon="package"
        iconColor={colors.primary}
        fields={previewItem ? [
          { label: 'Categoria', value: previewItem.categoria_nome || 'Sem categoria' },
          { label: 'Marca', value: marcaReal(previewItem.marca) },
          { label: 'Unidade', value: previewItem.unidade_medida },
          { label: 'Quantidade', value: previewItem.quantidade },
          { label: 'Preço da embalagem', value: formatCurrency(previewItem.preco_embalagem) },
          { label: 'Preço unitário', value: formatCurrencyUnit(previewItem.preco_unitario), accent: true },
        ] : []}
        onEdit={() => {
          const id = previewItem?.id;
          setPreviewItem(null);
          bulk.clear();
          if (id) navigation.navigate('EmbalagemForm', { id });
        }}
        onClose={() => setPreviewItem(null)}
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
            <PreciDica naJanela texto="Categoria deixa a lista arrumadinha, tipo caixas, potes e sacolas." reacao="lista" style={{ marginBottom: spacing.sm }} />

            <Text style={styles.modalLabel}>Nome da categoria</Text>
            <TextInput
              style={styles.modalInput}
              value={novaCategoria}
              onChangeText={setNovaCategoria}
              placeholder="Ex: Caixas, Potes..."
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
        aviso={confirmDelete?.mensagemExtra}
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
  importarNotaBtn: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6,
    minHeight: 36, paddingHorizontal: 12, marginTop: spacing.sm,
    borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.md, backgroundColor: colors.surface,
  },
  importarNotaTexto: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary },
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
  filtroAtivoLinha: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingHorizontal: layout.screenX, marginBottom: spacing.xs },
  filtroAtivoChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    minHeight: 32, paddingHorizontal: 12,
    borderRadius: 16, backgroundColor: colors.primary + '14',
  },
  filtroAtivoTexto: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.primary, maxWidth: 200 },
  painelLinkTexto: { fontSize: fonts.small, fontFamily: fontFamily.medium },
  rowPrecoUn: { fontSize: 14, fontFamily: fontFamily.regular, fontWeight: '400', color: colors.textSecondary },
  // Filtros
  filtrosList: { paddingHorizontal: layout.screenX, gap: 2 },
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingRight: layout.screenX,
  },
  importarNotaWrap: { paddingHorizontal: layout.screenX },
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
  desktopGrid: {
    marginTop: spacing.xs,
  },
  gridCatTitle: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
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
    flexShrink: 1,
  },
  gridCardPrice: {
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    textAlign: 'right',
    ...numeric,
    color: colors.primary,
    flexShrink: 0,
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
