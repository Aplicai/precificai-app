import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, SectionList, ScrollView, StyleSheet, TouchableOpacity, Pressable, Alert, TextInput, Modal, Platform, RefreshControl, BackHandler } from 'react-native';
import { aoVoltarAoApp } from '../utils/aoVoltarAoApp';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import { clearQueryCache } from '../database/supabaseDb';
import { rowsOrThrow } from '../database/dbResult';
import FAB from '../components/FAB';
// Sprint 4 F1 — FABMenu expõe "Lançar compra" / "Ajustar saldo" quando
// modo_avancado_estoque on; antes estavam escondidos dentro dos cards a 15px.
import FABMenu from '../components/FABMenu';
import { exigirEscrita } from '../utils/somenteLeitura';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, radius, numeric, layout } from '../utils/theme';
import { corDaCategoria, COR_SEM_CATEGORIA } from '../utils/corCategoria';
import { formatCurrency, getTipoUnidade, normalizeSearch, calcPrecoBase } from '../utils/calculations';
import { refTituloWeb } from '../utils/tituloWeb';
import { subscribeDataChanged, aplicarLinhasRecentes } from '../utils/dataSync';

// APP-14: marcador interno do Kit pra valor pré-preenchido (não exibir como marca).
const MARCA_VALOR_ESTIMADO = '__VALOR_ESTIMADO_KIT__';
const isMarcaEstimada = (m) => m === MARCA_VALOR_ESTIMADO;
const marcaVisivel = (m) => (m && !isMarcaEstimada(m) ? m : '');
// UX audit 09/09 (item 12): "estimado" vira tag neutra; vermelho só pra preço zerado.
const isSemPreco = (item) => !(Number(item && item.preco_por_kg) > 0);
function StatusTag({ item }) {
  if (isSemPreco(item)) {
    return (
      <View style={[styles.statusTag, styles.statusTagError]} accessibilityLabel="Sem preço">
        <Text style={[styles.statusTagText, styles.statusTagTextError]}>sem preço</Text>
      </View>
    );
  }
  if (isMarcaEstimada(item && item.marca)) {
    return (
      <View style={styles.statusTag} accessibilityLabel="Valor estimado">
        <Text style={styles.statusTagText}>estimado</Text>
      </View>
    );
  }
  return null;
}
import SearchBar from '../components/SearchBar';
import PreciFaixa from '../components/preci/PreciFaixa';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import { ehErroDeConexao, aparelhoOnline } from '../utils/cargaSegura';
import PreciDica from '../components/preci/PreciDica';
import { dicaDaTela, faixaVisivel, resumoIngredientes } from '../components/preci/faixa';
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
import useFeatureFlag from '../hooks/useFeatureFlag';
import { statusEstoque } from '../services/estoque';
import BulkPriceAdjustModal from '../components/BulkPriceAdjustModal';
import ListStatsStrip from '../components/ListStatsStrip';
import { exportToCSV, isCsvExportSupported } from '../utils/exportCsv';
import ItemPreviewModal from '../components/ItemPreviewModal';
import ViewModeToggle from '../components/ViewModeToggle';
import { formatTimeAgo } from '../utils/timeAgo';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useUndoableDelete from '../hooks/useUndoableDelete';
import useBulkSelection from '../hooks/useBulkSelection';
import { t } from '../i18n/pt-BR';
import TecladoNoModal from '../components/TecladoNoModal';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { hitSlopPara } from '../utils/alvoToque';



// Cor da badge de unidade
function getUnidadeInfo(unidade) {
  const tipo = getTipoUnidade(unidade);
  if (tipo === 'peso') return { label: 'kg', color: colors.primary };
  if (tipo === 'volume') return { label: 'L', color: colors.accent };
  return { label: 'un', color: colors.purple };
}

function getUnidadeLabel(unidade) {
  const tipo = getTipoUnidade(unidade);
  return tipo === 'peso' ? '/kg' : tipo === 'volume' ? '/L' : '/un';
}

// Cascade-warning: lista produtos e preparos que usam o(s) insumo(s).
// Retorna { produtos: [{id,nome}], preparos: [{id,nome}], total } ou null se nada.
async function getInsumoDependencies(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return null;
  try {
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    // Audit A1: tabela principal = junction (o filtro `materia_prima_id IN` é dela);
    // antes o filtro caía em `produtos` → 42703 → [] → aviso nunca aparecia.
    const dedupe = (rows, key) => {
      const seen = new Set();
      return (rows || [])
        .filter(r => r[key] != null && !seen.has(r[key]) && seen.add(r[key]))
        .map(r => ({ id: r[key], nome: r.nome }))
        .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || '')));
    };
    const produtos = dedupe(await db.getAllAsync(
      `SELECT pi.produto_id, p.nome FROM produto_ingredientes pi
       INNER JOIN produtos p ON p.id = pi.produto_id
       WHERE pi.materia_prima_id IN (${placeholders})`,
      ids
    ), 'produto_id');
    const preparos = dedupe(await db.getAllAsync(
      `SELECT pi.preparo_id, p.nome FROM preparo_ingredientes pi
       INNER JOIN preparos p ON p.id = pi.preparo_id
       WHERE pi.materia_prima_id IN (${placeholders})`,
      ids
    ), 'preparo_id');
    const total = (produtos?.length || 0) + (preparos?.length || 0);
    if (total === 0) return null;
    return { produtos: produtos || [], preparos: preparos || [], total };
  } catch (e) {
    if (typeof console !== 'undefined' && console.error) console.error('[MateriasPrimasScreen.getInsumoDependencies]', e);
    return null;
  }
}

function buildCascadeAviso(deps) {
  if (!deps || deps.total === 0) return null;
  const linhas = [];
  if (deps.produtos.length > 0) {
    const nomes = deps.produtos.slice(0, 3).map(p => `• ${p.nome}`).join('\n');
    const extra = deps.produtos.length > 3 ? `\n+${deps.produtos.length - 3} outros` : '';
    linhas.push(`${deps.produtos.length} ${deps.produtos.length === 1 ? 'produto usa' : 'produtos usam'} este ingrediente:\n${nomes}${extra}`);
  }
  if (deps.preparos.length > 0) {
    const nomes = deps.preparos.slice(0, 3).map(p => `• ${p.nome}`).join('\n');
    const extra = deps.preparos.length > 3 ? `\n+${deps.preparos.length - 3} outros` : '';
    linhas.push(`${deps.preparos.length} ${deps.preparos.length === 1 ? 'receita base usa' : 'receitas base usam'} este ingrediente:\n${nomes}${extra}`);
  }
  return `${linhas.join('\n\n')}\n\nO ingrediente será removido deles. Custo e preço sugerido podem ficar desatualizados.`;
}

export default function MateriasPrimasScreen({ navigation }) {
  const { isDesktop } = useResponsiveLayout();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  const isWeb = Platform.OS === 'web';
  const isFocused = useIsFocused();
  const [sections, setSections] = useState([]);
  const [totalInsumos, setTotalInsumos] = useState(0);
  const [categorias, setCategorias] = useState([]);
  const [filtroCategoria, setFiltroCategoria] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [novaCategoria, setNovaCategoria] = useState('');
  // Tour v5 (prints 151/152): fechar o "Nova categoria" sem salvar deixava o
  // texto guardado, e ele se juntava ao da vez seguinte ("LaticiniosLaticinios").
  // Fechou (cancelar, fundo, voltar do Android ou salvar) → campo limpo.
  useEffect(() => { if (!modalVisible) setNovaCategoria(''); }, [modalVisible]);
  const [novoIcone, setNovoIcone] = useState('tag');
  const [busca, setBusca] = useState('');
  // UX audit 09/09 (item 12): filtro "Só estimados (N)"
  const [soEstimados, setSoEstimados] = useState(false);
  const [estimadosCount, setEstimadosCount] = useState(0);
  // Faixa com dica da Precí (src/components/preci/faixa.js): contagens da lista inteira.
  const [resumoPreci, setResumoPreci] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  // Mapa de cores por categoria ID
  const [catColorMap, setCatColorMap] = useState({});
  // Seções recolhidas
  const [collapsedSections, setCollapsedSections] = useState({});
  // Desktop grid seções recolhidas
  const [collapsedDesktop, setCollapsedDesktop] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  // Tour v6 (318): erro de rede vira a Precí esperando (vermelho só para os outros).
  const [loadErrorRede, setLoadErrorRede] = useState(false);
  // Soft-delete via UndoToast (P1-11)
  const undoDelete = useUndoableDelete();
  // Ordenação (P1-22)
  const [sortBy, setSortBy] = usePersistedState('insumos.sortBy', 'nome_asc');
  const [viewMode, setViewMode] = usePersistedState('insumos.viewMode', 'list');
  // Bug fix: no mobile o grid renderiza apenas chips com preço (sem nome), o que não faz sentido.
  // Força layout de lista no mobile; toggle só aparece em desktop (onde grid é o default).
  const isGrid = isDesktop;
  // Densidade global (P3-G) — Sessão 28.6 expõe tokens dimensionais novos
  const { rowOverride, nameOverride, isCompact, rowMinHeight, titleFontSize, listItemSubtitleFontSize, sectionGap } = useListDensity();
  // Sessão 26 — Estoque absorvido em Insumos atrás do flag (default OFF)
  const [estoqueOn] = useFeatureFlag('modo_avancado_estoque');
  // Seleção múltipla (P1-21)
  const bulk = useBulkSelection();
  // Mover em massa (P2-B)
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const [infoToast, setInfoToast] = useState(null);
  // Simplificação 12/2026: ordenar, categorias, nota fiscal e resumo ficam
  // atrás do botão "Filtrar" (lista primeiro, como Nubank/Shopify).
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  // Tour 10 (F21): com o filtro aberto, o voltar do Android fecha o filtro
  // (antes saía da aba Ingredientes para o Início).
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android' || !filtrosAbertos) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setFiltrosAbertos(false); return true; });
    return () => sub.remove();
  }, [filtrosAbertos]));

  function toggleDesktopSection(key) { setCollapsedDesktop(prev => ({...prev, [key]: !prev[key]})); }

  async function handleRefresh() {
    // Puxar para atualizar = ler de novo do servidor (o cache de 45 s pode ter
    // o que mudou em outro aparelho).
    try { clearQueryCache(); } catch (_) {}
    setRefreshing(true);
    try { await loadData(); } finally { setRefreshing(false); }
  }

  // Sessão 28.46: extraído pra função pra rodar via useFocusEffect E via focus listener
  // (useFocusEffect flaky no web). Antes: user terminava de cadastrar insumo
  // de dentro de um produto e ficava em MateriasPrimasScreen ao invés de voltar.
  const checkReopenFlag = useCallback(async () => {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      // Sessão 28.50: cascata retorno pro PreparoForm full-screen
      try {
        const rawPrep = await AsyncStorage.getItem('reopenPreparoFormAfterEdit');
        if (rawPrep) {
          const infoPrep = JSON.parse(rawPrep);
          if (infoPrep?.ts && (Date.now() - infoPrep.ts) < 5 * 60 * 1000) {
            await AsyncStorage.removeItem('reopenPreparoFormAfterEdit');
            navigation.navigate('Preparos', {
              screen: 'PreparoForm',
              params: infoPrep.preparoId ? { id: infoPrep.preparoId } : {},
            });
            return;
          }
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
      if (info.mode === 'produto') navigation.navigate('Produtos', { screen: 'ProdutosList' });
      else if (info.mode === 'preparo') navigation.navigate('Preparos', { screen: 'Preparos' });
    } catch {}
  }, [navigation]);

  // Sessão 28.43/28.46: dataSync subscribe + focus listener + visibilitychange
  // + reopen flag check (em todos os caminhos pra cobrir RN focus flake).
  // Audit UX (limpeza QA 09/09): estes listeners eram registrados UMA vez e
  // capturavam o `loadData` do PRIMEIRO render — ou seja, recarregavam a lista
  // com `busca`/filtro/ordenação vazios. Sintoma: fechar um modal (ou trocar de
  // aba do navegador) devolvia a lista COMPLETA enquanto a caixa de busca
  // continuava com o texto digitado, e o item clicado deixava de ser o que
  // estava na tela. `loadDataRef` mantém sempre a versão atual.
  const loadDataRef = useRef(loadData);
  useEffect(() => { loadDataRef.current = loadData; });

  useEffect(() => {
    const unsub = subscribeDataChanged((table, linha) => {
      if (table !== 'materias_primas') return;
      // Tour 12 (F06): o item salvo troca na lista já (antes ficava ~0,5-2 s
      // com o preço antigo até a releitura voltar). Mesma categoria só; se
      // mudou de categoria, a releitura logo abaixo põe no grupo certo.
      if (linha && linha.id != null) {
        setSections((secs) => secs.map((sec) => {
          const i = sec.data.findIndex((m) => String(m.id) === String(linha.id));
          if (i < 0) return sec;
          const atual = sec.data[i];
          if (linha.categoria_id !== undefined && (linha.categoria_id || null) !== (atual.categoria_id || null)) return sec;
          const data = sec.data.slice();
          data[i] = { ...atual, ...linha };
          return { ...sec, data };
        }));
      }
      loadDataRef.current();
    });
    const unsubFocus = navigation.addListener('focus', () => {
      loadDataRef.current();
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
  }, [filtroCategoria, busca, sortBy, soEstimados, checkReopenFlag]));

  async function loadData() {
    const inicioLeitura = Date.now();
    setLoading(true);
    setLoadError(null);
    try {
      const db = await getDatabase();
      // Ordenação dinâmica via sortBy (P1-22 + P3-H/I)
      const orderClauses = {
        nome_asc: 'nome COLLATE NOCASE ASC',
        nome_desc: 'nome COLLATE NOCASE DESC',
        recentes: 'id DESC',
        preco_desc: 'preco_por_kg DESC',
        preco_asc: 'preco_por_kg ASC',
        modificados: 'updated_at DESC', // P3-I
        favoritos: 'nome COLLATE NOCASE ASC', // P3-H — busca por nome, sort final em JS
      };
      const orderBy = orderClauses[sortBy] || orderClauses.nome_asc;
      // Tour 19 (rodada 20): categorias e ingredientes numa leva só (antes um
      // esperava o outro; a lista ainda carregava aos 3 s).
      const [catsRaw, materiasRaw] = await Promise.all([
        db.getAllAsync('SELECT * FROM categorias_insumos ORDER BY nome'),
        db.getAllAsync(`SELECT * FROM materias_primas ORDER BY ${orderBy}`),
      ]);
      const cats = rowsOrThrow(catsRaw);
      setCategorias(cats);

      // Monta mapa de cores fixo por ID
      const colorMap = {};
      cats.forEach((c) => { colorMap[c.id] = corDaCategoria(c.nome); });
      colorMap['null'] = COR_SEM_CATEGORIA;
      setCatColorMap(colorMap);

      let materias = rowsOrThrow(materiasRaw);
      // Leitura que saiu antes de uma gravação não devolve o preço velho (F06).
      materias = aplicarLinhasRecentes('materias_primas', materias, inicioLeitura);
      // P3-H: re-sort em JS para colocar favoritos no topo (parser SQL não suporta multi-col ORDER BY)
      if (sortBy === 'favoritos') {
        materias = [...materias].sort((a, b) => {
          const fa = a.favorito ? 1 : 0, fb = b.favorito ? 1 : 0;
          if (fa !== fb) return fb - fa;
          return String(a.nome || '').localeCompare(String(b.nome || ''));
        });
      }
      setTotalInsumos(materias.length);
      setEstimadosCount(materias.filter(m => isMarcaEstimada(m.marca)).length);
      setResumoPreci(resumoIngredientes(materias));

      let materiasFiltradas = materias;
      if (soEstimados) {
        materiasFiltradas = materiasFiltradas.filter(m => isMarcaEstimada(m.marca));
      }
      if (busca.trim()) {
        const termo = normalizeSearch(busca);
        materiasFiltradas = materias.filter(m =>
          normalizeSearch(m.nome).includes(termo) ||
          (m.marca && normalizeSearch(m.marca).includes(termo))
        );
      }

      const grouped = {};
      const semCategoria = { id: null, nome: 'Sem categoria', icone: 'inbox' };

      cats.forEach(c => { grouped[c.id] = { ...c, data: [] }; });
      grouped['null'] = { ...semCategoria, data: [] };

      materiasFiltradas.forEach(m => {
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
          return String(a.nome || '').localeCompare(String(b.nome || ''));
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
    } catch (e) {
      const msg = (e && e.message) ? e.message : 'Falha ao carregar ingredientes.';
      setLoadErrorRede(ehErroDeConexao(e, { online: aparelhoOnline() }));
      setLoadError(msg);
      if (typeof console !== 'undefined' && console.error) console.error('[MateriasPrimasScreen.loadData]', e);
    } finally {
      setLoading(false);
    }
  }

  // Só leitura: criar/duplicar/editar abre a assinatura (exigirEscrita).
  function novoIngrediente() {
    if (!exigirEscrita()) return;
    navigation.navigate('MateriaPrimaForm', {});
  }

  async function duplicarInsumo(item) {
    if (!exigirEscrita()) return;
    let result;
    try {
      const db = await getDatabase();
      result = await db.runAsync(
        'INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
        [item.nome + ' (cópia)', item.marca, item.categoria_id, item.quantidade_bruta, item.quantidade_liquida, item.fator_correcao, item.unidade_medida, item.valor_pago, item.preco_por_kg]
      );
    } catch (e) {
      // Auditoria Play 12/2026: antes o erro sumia (toque sem resposta).
      console.error('[MateriasPrimas.duplicarInsumo]', e);
      setInfoToast({ message: 'Não foi possível duplicar o ingrediente. Confira a internet e tente de novo.', icon: 'alert-circle' });
      return;
    }
    // Navigate to the new item instead of full reload
    const newId = result?.lastInsertRowId;
    if (newId) {
      navigation.navigate('MateriaPrimaForm', { id: newId });
    } else {
      loadData();
    }
  }

  async function solicitarExclusao(id, nome) {
    const deps = await getInsumoDependencies([id]);
    const aviso = buildCascadeAviso(deps);
    setConfirmDelete({
      comDesfazer: true, // tem DESFAZER logo depois
      titulo: 'Excluir ingrediente',
      nome,
      aviso,
      onConfirm: async () => {
        setConfirmDelete(null);
        // Soft-delete: esconde imediatamente, oferece desfazer por 5s (P1-11)
        await undoDelete.requestDelete({
          id,
          message: `Ingrediente “${nome}” excluído`,
          commit: async () => {
            const db = await getDatabase();
            await db.runAsync('DELETE FROM materias_primas WHERE id = ?', [id]);
          },
          onCommitted: () => loadData(),
        });
      },
    });
  }

  // Exclusão em massa (P1-21)
  async function solicitarExclusaoEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    const deps = await getInsumoDependencies(ids);
    const aviso = buildCascadeAviso(deps);
    setConfirmDelete({
      comDesfazer: true, // tem DESFAZER logo depois
      titulo: ids.length === 1 ? 'Excluir ingrediente' : `Excluir ${ids.length} ingredientes`,
      nome: ids.length === 1 ? null : `${ids.length} itens selecionados`,
      aviso,
      onConfirm: async () => {
        setConfirmDelete(null);
        // Hook já adiciona todos os ids ao hiddenIds (suporta array)
        await undoDelete.requestDelete({
          id: ids,
          message: ids.length === 1 ? '1 ingrediente excluído' : `${ids.length} ingredientes excluídos`,
          commit: async () => {
            const db = await getDatabase();
            const placeholders = ids.map(() => '?').join(',');
            await db.runAsync(`DELETE FROM materias_primas WHERE id IN (${placeholders})`, ids);
          },
          onCommitted: () => loadData(),
        });
        bulk.clear();
      },
    });
  }

  // Handlers de tap/long-press considerando modo bulk (P1-21)
  function handleRowPress(item) {
    if (bulk.active) {
      bulk.toggle(item.id);
    } else {
      navigation.navigate('MateriaPrimaForm', { id: item.id });
    }
  }
  function handleRowLongPress(item) {
    bulk.enter(item.id);
  }

  async function moverEmMassa(catId) {
    const ids = Array.from(bulk.selectedIds);
    setShowMoveModal(false);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    await db.runAsync(
      `UPDATE materias_primas SET categoria_id = ? WHERE id IN (${placeholders})`,
      [catId, ...ids]
    );
    bulk.clear();
    setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'ingrediente movido' : 'ingredientes movidos'}`, icon: 'folder' });
    loadData();
  }

  async function duplicarEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    if (!exigirEscrita()) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(
      `SELECT * FROM materias_primas WHERE id IN (${placeholders})`, ids
    );
    await Promise.all(itens.map(item => db.runAsync(
      'INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
      [item.nome + ' (cópia)', item.marca, item.categoria_id, item.quantidade_bruta, item.quantidade_liquida, item.fator_correcao, item.unidade_medida, item.valor_pago, item.preco_por_kg]
    )));
    bulk.clear();
    setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'ingrediente duplicado' : 'ingredientes duplicados'}`, icon: 'copy' });
    loadData();
  }

  async function reajustarEmMassa({ mode, value, sign }) {
    const ids = Array.from(bulk.selectedIds);
    setShowPriceModal(false);
    if (ids.length === 0 || !value) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(`SELECT * FROM materias_primas WHERE id IN (${placeholders})`, ids);
    const factor = mode === 'percent' ? 1 + (sign * value) / 100 : null;
    await Promise.all(itens.map((item) => {
      const oldValor = Number(item.valor_pago) || 0;
      let novoValor = mode === 'percent' ? oldValor * factor : oldValor + sign * value;
      if (novoValor < 0) novoValor = 0;
      // Audit A3: mesma conversão de unidade do AtualizarPrecosScreen — antes
      // dividia por quantidade_liquida crua (insumo em g/mL ficava 1000× menor).
      const qtdLiq = Number(item.quantidade_liquida) || 1;
      const novoPrecoKg = calcPrecoBase(novoValor, qtdLiq, item.unidade_medida);
      return db.runAsync(
        'UPDATE materias_primas SET valor_pago = ?, preco_por_kg = ? WHERE id = ?',
        [novoValor, novoPrecoKg, item.id]
      );
    }));
    // Receitas base que usam esses ingredientes têm o custo refeito (antes só a tela de
    // edição individual/Atualizar Preços faziam o cascade). Em segundo plano.
    (async () => {
      try {
        const { sincronizarCustosPreparos } = await import('../services/cascadeRecalc');
        await sincronizarCustosPreparos(db);
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('preparos');
        notifyDataChanged('produtos');
      } catch (e) { console.warn('[MateriasPrimas.reajuste.cascade]', e); }
    })();
    bulk.clear();
    const sigStr = sign === 1 ? '+' : '−';
    const valStr = mode === 'percent' ? `${String(value).replace('.', ',')}%` : formatCurrency(value);
    setInfoToast({
      message: `${ids.length} ${ids.length === 1 ? 'ingrediente reajustado' : 'ingredientes reajustados'} (${sigStr}${valStr})`,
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
    // Se TODOS os selecionados já são favoritos, desfavorita; senão, favorita todos
    const allFav = itens.every((i) => Number(i.favorito) === 1);
    const novoVal = allFav ? 0 : 1;
    await Promise.all(ids.map((id) =>
      db.runAsync('UPDATE materias_primas SET favorito = ? WHERE id = ?', [novoVal, id])
    ));
    bulk.clear();
    setInfoToast({
      message: novoVal === 1
        ? `${ids.length} ${ids.length === 1 ? 'ingrediente favoritado' : 'ingredientes favoritados'}`
        : `${ids.length} ${ids.length === 1 ? 'ingrediente desfavoritado' : 'ingredientes desfavoritados'}`,
      icon: 'star',
    });
    loadData();
  }

  async function toggleFavoritoSingular(item) {
    if (!item) return;
    if (!exigirEscrita()) return;
    const db = await getDatabase();
    const novo = Number(item.favorito) === 1 ? 0 : 1;
    await db.runAsync('UPDATE materias_primas SET favorito = ? WHERE id = ?', [novo, item.id]);
    setPreviewItem({ ...item, favorito: novo });
    loadData();
  }

  async function exportarCSVEmMassa() {
    const ids = Array.from(bulk.selectedIds);
    if (ids.length === 0) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const itens = await db.getAllAsync(
      `SELECT m.*, c.nome AS categoria_nome FROM materias_primas m LEFT JOIN categorias_insumos c ON c.id = m.categoria_id WHERE m.id IN (${placeholders}) ORDER BY m.nome`,
      ids
    );
    const rows = itens.map((it) => ({
      nome: it.nome,
      marca: it.marca || '',
      categoria: it.categoria_nome || 'Sem categoria',
      unidade: it.unidade_medida,
      quantidade_liquida: it.quantidade_liquida,
      valor_pago: it.valor_pago,
      preco_por_kg: it.preco_por_kg,
    }));
    const ok = exportToCSV('insumos.csv', rows, [
      { key: 'nome', label: 'Nome' },
      { key: 'marca', label: 'Marca' },
      { key: 'categoria', label: 'Categoria' },
      { key: 'unidade', label: 'Unidade' },
      { key: 'quantidade_liquida', label: 'Quantidade líquida' },
      { key: 'valor_pago', label: 'Valor pago (R$)' },
      { key: 'preco_por_kg', label: 'Preço por kg/L (R$)' },
    ]);
    if (ok) {
      bulk.clear();
      setInfoToast({ message: `${ids.length} ${ids.length === 1 ? 'ingrediente exportado' : 'ingredientes exportados'}`, icon: 'download' });
    }
  }

  async function adicionarCategoria() {
    if (!novaCategoria.trim()) return Alert.alert(t.alertAttention, t.validation.requiredCategoryName);
    const db = await getDatabase();
    const nomeCat = novaCategoria.trim();
    const r = await db.runAsync('INSERT INTO categorias_insumos (nome, icone) VALUES (?, ?)', [nomeCat, novoIcone]);
    // Tour v6 (180): a categoria nova entra no filtro na hora — com a internet
    // lenta, a releitura demorava e, com outro filtro ligado, ela parecia não
    // ter sido criada (só aparecia depois de tocar em "Todos").
    const novoId = r && r.lastInsertRowId;
    if (novoId != null) {
      setCategorias((prev) => (prev.some((c) => c.id === novoId) ? prev
        : [...prev, { id: novoId, nome: nomeCat, icone: novoIcone }]
          .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'))));
    }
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
      aviso: 'Os ingredientes dela continuam salvos, só ficam sem categoria.',
      onConfirm: async () => {
        try {
          const db = await getDatabase();
          // P2: single bulk UPDATE em vez de loop N+1
          await db.runAsync('UPDATE materias_primas SET categoria_id = NULL WHERE categoria_id = ?', [catId]);
          await db.runAsync('DELETE FROM categorias_insumos WHERE id = ?', [catId]);
          if (filtroCategoria === catId) setFiltroCategoria(null);
        } catch (e) {
          if (typeof console !== 'undefined' && console.error) console.error('[MateriasPrimasScreen.removerCategoria]', e);
          setInfoToast({ message: 'Não foi possível remover a categoria.', icon: 'alert-triangle' });
        } finally {
          setConfirmDelete(null);
          loadData();
        }
      },
    });
  }

  // Filtra linhas em janela de undo (P1-11)
  // Walkthrough 10/09 (P0): filtro de busca também na renderização (ver ProdutosListScreen).
  const termoBusca = normalizeSearch(busca);
  const casaBusca = (it) => !termoBusca || normalizeSearch(it.nome).includes(termoBusca) || normalizeSearch(it.marca || '').includes(termoBusca);
  const visibleSections = sections
    .map((s) => ({ ...s, data: s.data.filter((it) => !undoDelete.hiddenIds.has(it.id) && casaBusca(it)) }))
    .filter((s) => s.data.length > 0 || (filtroCategoria !== null && filtroCategoria === s.catId));

  const soSemCategoria = visibleSections.length === 1 && (visibleSections[0].catId === null || visibleSections[0].catId === 'null');

  // UX audit 09/09: estado vazio com exemplo real quando não há NADA; variante de
  // busca/filtro quando a lista está vazia só por causa de busca ou "Só estimados".
  const buscaAtiva = !!busca.trim();
  const emptyProps = buscaAtiva
    // Tour v5 (147): busca sem resultado tem a Precí decepcionada.
    ? { icon: 'search', semResultado: busca.trim() }
    : totalInsumos === 0
      ? {
          icon: 'shopping-bag',
          title: 'Nenhum ingrediente ainda',
          description: 'Anote o que você compra e quanto pagou.',
          ctaLabel: 'Cadastre seu primeiro ingrediente',
          onPress: novoIngrediente,
          comPreci: 'ingredientes',
        }
      : {
          icon: 'filter',
          title: 'Nenhum ingrediente com esse filtro',
          description: soEstimados ? 'Todos os ingredientes visíveis já têm preço próprio.' : 'Tente outra categoria.',
          ctaLabel: 'Limpar filtros',
          ctaIcon: 'x',
          onPress: () => { setSoEstimados(false); setFiltroCategoria(null); },
        };

  // Rodada 4 (B30): saiu a faixa "Ingredientes / Médio por kg / Total compras".
  // "Total compras" somava preços por kg de coisas diferentes e o "médio por
  // kg" misturava kg, litro e unidade; nenhum dos dois dizia nada.
  const statsList = [];
  const visibleItems = visibleSections.flatMap((s) => s.data);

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
              // Refinamento visual 09/09: cor de categoria só no ponto — o
              // chip selecionado usa o verde-escuro da marca, não a cor da categoria.
              <View style={[styles.chipDot, { backgroundColor: chipColor }]} />
            )}
            <Text style={[styles.filtroTexto, isActive && styles.filtroTextoAtivo]} numberOfLines={1}>
              {item.nome}
            </Text>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity
        style={styles.addCatBtn}
        onPress={() => { if (exigirEscrita()) setModalVisible(true); }}
        hitSlop={{ top: 11, bottom: 11, left: 8, right: 11 }}
        accessibilityRole="button"
        accessibilityLabel="Nova categoria"
      >
        <Icon name="plus" size={12} color={colors.primary} />
      </TouchableOpacity>
      {/* UX audit 09/09 (item 12): filtro discreto em vez de alerta em cada linha */}
      {estimadosCount > 0 && (
        <TouchableOpacity
          style={[styles.filtroChip, styles.estimadosChip, soEstimados && styles.estimadosChipAtivo]}
          onPress={() => setSoEstimados((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ selected: soEstimados }}
          accessibilityLabel={`Só estimados, ${estimadosCount}`}
        >
          <Icon name="tag" size={11} color={soEstimados ? '#fff' : colors.textSecondary} style={{ marginRight: 3 }} />
          <Text style={[styles.filtroTexto, { maxWidth: 140 }, soEstimados ? styles.filtroTextoAtivo : { color: colors.textSecondary }]} numberOfLines={1}>
            Só estimados ({estimadosCount})
          </Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );

  // Importar nota fiscal: rodada 5 (F04) saiu de dentro do "Filtrar" (ninguém
  // achava) e virou botão visível ao lado da busca. O "+" segue indo direto ao
  // cadastro; com estoque avançado, o menu do "+" também oferece a nota.
  const abrirImportarNota = () => { if (exigirEscrita()) navigation.navigate('ImportarNota'); };
  const botaoImportarNota = (
    <TouchableOpacity
      style={[styles.filtrarBtn, { marginLeft: spacing.xs }]}
      onPress={abrirImportarNota}
      accessibilityRole="button"
      accessibilityLabel="Importar nota fiscal"
    >
      <Icon name="file-text" size={14} color={colors.primary} />
      <Text style={styles.filtrarTexto}>Nota fiscal</Text>
    </TouchableOpacity>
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
        { key: 'preco_desc', label: 'Maior preço/kg', icon: 'trending-up' },
        { key: 'preco_asc', label: 'Menor preço/kg', icon: 'trending-down' },
      ]}
    />
  );

  const filtrosAtivos = (filtroCategoria !== null ? 1 : 0) + (soEstimados ? 1 : 0);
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
      {statsList.length > 0 ? <ListStatsStrip stats={statsList} /> : null}
    </View>
  ) : null;

  // Painel fechado com filtro ligado: mostra qual é, com "x" para tirar.
  const catFiltrada = filtroCategoria !== null ? categorias.find((c) => c.id === filtroCategoria) : null;
  const chipsAtivos = [];
  if (filtroCategoria !== null) chipsAtivos.push({ key: 'cat', label: catFiltrada ? catFiltrada.nome : 'Categoria', onClear: () => setFiltroCategoria(null) });
  if (soEstimados) chipsAtivos.push({ key: 'est', label: 'Só estimados', onClear: () => setSoEstimados(false) });
  const linhaFiltroAtivo = !filtrosAbertos && chipsAtivos.length > 0 ? (
    <View style={styles.filtroAtivoLinha}>
      {chipsAtivos.map((f) => (
        <TouchableOpacity hitSlop={hitSlopPara(48, 32)}
          key={f.key}
          style={styles.filtroAtivoChip}
          onPress={f.onClear}
          accessibilityRole="button"
          accessibilityLabel={`Tirar o filtro ${f.label}`}
        >
          <Text style={styles.filtroAtivoTexto} numberOfLines={1}>{f.label}</Text>
          <Icon name="x" size={12} color={colors.primary} />
        </TouchableOpacity>
      ))}
    </View>
  ) : null;

  // Faixa com dica da Precí no topo (no lugar do antigo PrecosZeradosBanner, que
  // era a mesma fala "N ingredientes sem o seu preço": uma faixa só, sem empilhar).
  const faixaPreci = (
    <PreciFaixa
      tela="ingredientes"
      visivel={faixaVisivel({
        carregando: loading, erro: !!loadError, buscando: buscaAtiva,
        filtrando: filtroCategoria !== null || soEstimados, selecionando: bulk.active, vazio: totalInsumos === 0,
      })}
      dica={dicaDaTela('ingredientes', resumoPreci || {})}
      acoes={{ so_estimados: () => setSoEstimados(true), importar_nota: abrirImportarNota }}
      style={isDesktop ? styles.faixaPreciDesktop : undefined}
    />
  );

  return (
    <View style={styles.container}>
      {/* Desktop: aviso, categorias, busca e nota fiscal ficam fixos no topo.
          Celular (11/12/2026): só a busca + ordenação ficam fixas; o resto rola
          junto com a lista (ListHeaderComponent) — antes a lista começava na
          metade de baixo da tela e sobravam ~5 linhas para rolar. */}
      {/* Revisão desktop (23/12/2026): a faixa da Precí fica embaixo da busca e
          dos filtros, logo acima da lista (igual a Receitas base e Embalagens). */}

      {/* Busca + Filtrar (o resto fica no painel recolhido) */}
      <View style={styles.headerBar}>
        <View style={styles.searchSortRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchBar style={{ marginRight: spacing.xs }} value={busca} onChangeText={setBusca} placeholder="Buscar" accessibilityLabel="Buscar ingrediente" />
          </View>
          {botaoFiltrar}
          {/* Tour v6 (327): lista vazia já mostra "Ou importe uma nota fiscal". */}
          {totalInsumos === 0 && !loading && !loadError ? null : botaoImportarNota}
        </View>
        {linhaFiltroAtivo}
        {painelFiltros}
      </View>

      {/* Banner de erro de carregamento (P1) */}
      {loadError && loadErrorRede ? (
        <PreciSemConexao temDados={totalInsumos > 0} onRetry={() => loadData()} style={{ marginHorizontal: spacing.md, marginTop: spacing.sm }} />
      ) : null}
      {loadError && !loadErrorRede && (
        <View style={styles.errorBanner}>
          <Icon name="alert-triangle" size={16} color={colors.error || '#c0392b'} style={{ marginRight: 8, marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.errorBannerTitle}>Não conseguimos carregar seus ingredientes</Text>
            <Text style={styles.errorBannerDesc} numberOfLines={3}>{loadError}</Text>
          </View>
          <TouchableOpacity onPress={() => loadData()} style={styles.errorBannerBtn}>
            <Text style={styles.errorBannerBtnText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* UX audit 09/09: barra tracejada "Novo Insumo" removida — CTA duplicada com o FAB. */}

      {/* Lista agrupada */}
      {isGrid ? (
        <ScrollView ref={rolagem.ref} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} {...rolagem.props()}>
          <View style={styles.desktopContentWrap}>
            <View style={styles.desktopContentInner}>
              {loading ? null : faixaPreci}
              {loading ? (
                <Skeleton.List count={6} />
              ) : visibleSections.length === 0 ? (
                loadError ? null : <EmptyState {...emptyProps}>{!buscaAtiva && totalInsumos === 0 ? (<TouchableOpacity style={[styles.importarNotaBtn, { alignSelf: 'center' }]} onPress={abrirImportarNota} accessibilityRole="button" accessibilityLabel="Importar nota fiscal"><Icon name="file-text" size={14} color={colors.primary} /><Text style={styles.importarNotaTexto}>Ou importe uma nota fiscal</Text></TouchableOpacity>) : null}</EmptyState>
              ) : (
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
                            style={({ hovered }) => [
                              styles.gridCard,
                              isWeb && { cursor: 'pointer' },
                              selected && styles.rowSelected,
                              selected && { borderColor: colors.primary },
                            ]}
                            onPress={() => handleRowPress(item)}
                            onLongPress={() => handleRowLongPress(item)}
                            delayLongPress={300}
                          >
                            {({ hovered }) => {
                              // Refinamento visual 09/09: duplicar/excluir só aparecem no
                              // hover no desktop (mobile usa a lista, sempre visível).
                              const showActions = !isWeb || hovered;
                              return (
                              <>
                            <View style={styles.gridCardTop}>
                              {bulk.active && (
                                <View style={[styles.checkbox, selected && styles.checkboxChecked, { marginRight: 8, marginLeft: 0 }]}>
                                  {selected && <Icon name="check" size={12} color="#fff" />}
                                </View>
                              )}
                              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }} ref={refTituloWeb(item.nome + (marcaVisivel(item.marca) ? ' (' + marcaVisivel(item.marca) + ')' : ''))}>
                                {Number(item.favorito) === 1 && (
                                  <Icon name="star" size={11} color={colors.yellow || '#FFC83A'} style={{ marginRight: 4 }} />
                                )}
                                <HighlightedText text={item.nome} query={busca} style={[styles.gridCardName, { flexShrink: 1 }]} numberOfLines={1} />
                                {marcaVisivel(item.marca) ? <Text style={[styles.gridCardName, { color: colors.textSecondary, fontWeight: '400', flexShrink: 1, marginLeft: 4 }]} numberOfLines={1}>({marcaVisivel(item.marca)})</Text> : null}
                                <StatusTag item={item} />
                              </View>
                            </View>
                            {/* UX audit 09/09: 2 linhas (nome inteiro em cima) + duplicar/excluir no
                                desktop, como em Preparos/Produtos — antes não havia como excluir
                                um insumo direto da tela no desktop. */}
                            <View style={styles.gridCardBottom}>
                              {/* Tour desktop v6 (029): preço com a unidade, igual ao celular ("R$ 4,99/kg"). */}
                              <Text style={styles.gridCardPrice} numberOfLines={1}>
                                {formatCurrency(item.preco_por_kg)}
                                <Text style={styles.rowPrecoUn}>/{getUnidadeInfo(item.unidade_medida).label}</Text>
                              </Text>
                              {!bulk.active && (
                                <View style={[{ flexDirection: 'row', alignItems: 'center', marginLeft: 6, gap: 2 }, !showActions && { opacity: 0 }]}>
                                  <TouchableOpacity
                                    onPress={(e) => { e.stopPropagation && e.stopPropagation(); duplicarInsumo(item); }}
                                    style={{ padding: 4 }}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                    accessibilityRole="button"
                                    accessibilityLabel="Duplicar ingrediente"
                                    {...(isWeb ? { title: 'Duplicar ingrediente' } : {})}
                                  >
                                    <Icon name="copy" size={12} color={colors.disabled} />
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    onPress={(e) => { e.stopPropagation && e.stopPropagation(); solicitarExclusao(item.id, item.nome); }}
                                    style={{ padding: 4 }}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                    accessibilityRole="button"
                                    accessibilityLabel="Excluir ingrediente"
                                    {...(isWeb ? { title: 'Excluir ingrediente' } : {})}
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
          ListHeaderComponent={
            <View style={styles.cabecalhoRolavel}>
              {faixaPreci}
            </View>
          }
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
              <EmptyState {...emptyProps}>{!buscaAtiva && totalInsumos === 0 ? (<TouchableOpacity style={[styles.importarNotaBtn, { alignSelf: 'center' }]} onPress={abrirImportarNota} accessibilityRole="button" accessibilityLabel="Importar nota fiscal"><Icon name="file-text" size={14} color={colors.primary} /><Text style={styles.importarNotaTexto}>Ou importe uma nota fiscal</Text></TouchableOpacity>) : null}</EmptyState>
            )
          }
          renderSectionHeader={({ section }) => {
            // Sem categorias criadas: não mostra o cabeçalho "Sem categoria".
            if (soSemCategoria) return <View style={{ height: spacing.xs }} />;
            const isCollapsed = collapsedSections[section.catId];
            // Excluir categoria saiu daqui: fica no painel "Filtrar" (escolha a
            // categoria e toque em "Excluir esta categoria").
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
            // Excluir/duplicar saíram da linha: ficam na tela do ingrediente
            // (botões "Duplicar" e "Excluir") e no modo seleção (segurar a linha).
            // Entrada/ajuste de estoque: pelo botão "+" (menu) desta tela.
            let detalhe = null;
            if (isSemPreco(item)) {
              detalhe = <Text style={[styles.rowMarca, { fontSize: listItemSubtitleFontSize, color: colors.error }]} numberOfLines={1}>Sem preço</Text>;
            } else if (isMarcaEstimada(item.marca)) {
              detalhe = <Text style={[styles.rowMarca, { fontSize: listItemSubtitleFontSize }]} numberOfLines={1}>Preço estimado</Text>;
            } else if (estoqueOn) {
              const st = statusEstoque(item);
              const stColor = st === 'zerado' ? (colors.red || '#E74C3C') : st === 'baixo' ? (colors.coral || '#F39C12') : colors.textSecondary;
              const q = Number(item.quantidade_estoque) || 0;
              detalhe = (
                <Text style={[styles.rowMarca, { fontSize: listItemSubtitleFontSize, color: stColor }]} numberOfLines={1}>
                  Estoque: {q.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {String(item.unidade_medida || '').trim()}
                </Text>
              );
            } else if (marcaVisivel(item.marca)) {
              detalhe = <HighlightedText text={marcaVisivel(item.marca)} query={busca} style={[styles.rowMarca, { fontSize: listItemSubtitleFontSize }]} numberOfLines={1} />;
            }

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
                delayLongPress={300}
                activeOpacity={0.6}
                accessibilityHint="Toque para editar. Segure para selecionar vários."
              >
                {bulk.active && (
                  <View style={[styles.checkbox, selected && styles.checkboxChecked]}>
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
                  {detalhe}
                </View>

                {/* Sem preço: o detalhe vermelho já diz; "R$ 0,00" repetia o recado. */}
                {isSemPreco(item) ? (
                  <Text style={[styles.rowPrecoUn, { color: colors.primary }]}>Colocar preço</Text>
                ) : (
                  <Text style={styles.rowPreco} numberOfLines={1}>
                    {formatCurrency(item.preco_por_kg)}
                    <Text style={styles.rowPrecoUn}>/{unidadeInfo.label}</Text>
                  </Text>
                )}
              </TouchableOpacity>
            );
          }}
          ListFooterComponent={<View style={{ height: 20 }} />}
          ref={rolagem.ref}
          {...rolagem.props()}
        />
      )}
      <BotoesRolagem rolagem={rolagem} baixo={isDesktop ? 90 : 156} />

      {/* Sprint 4 F1 — Quando modo_avancado_estoque on, FAB vira menu com
          atalhos descobríveis para Lançar Compra e Ajustar Saldo (antes
          escondidos a 15px dentro de cada card). Quando off, FAB simples. */}
      {/* Tour v6 (327): lista vazia já tem "Cadastre seu primeiro ingrediente"; sem FAB repetido. */}
      {!bulk.active && !(totalInsumos === 0 && !loading && !loadError) && (
        estoqueOn ? (
          <FABMenu
            primary={{
              label: 'Novo ingrediente',
              icon: 'plus',
              onPress: novoIngrediente,
            }}
            actions={[
              {
                key: 'nota',
                label: 'Importar nota fiscal',
                icon: 'file-text',
                onPress: abrirImportarNota,
              },
              {
                key: 'compra',
                label: 'Lançar compra',
                icon: 'shopping-bag',
                onPress: () => { if (exigirEscrita()) navigation.navigate('EntradaEstoque', { returnTo: { tab: 'Insumos', screen: 'MateriasPrimas' } }); },
              },
              {
                key: 'ajuste',
                label: 'Ajustar saldo',
                icon: 'sliders',
                onPress: () => { if (exigirEscrita()) navigation.navigate('AjusteEstoque', { returnTo: { tab: 'Insumos', screen: 'MateriasPrimas' } }); },
              },
            ]}
          />
        ) : (
          <FAB onPress={novoIngrediente} label={isDesktop ? 'Novo ingrediente' : undefined} />
        )
      )}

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
            <PreciDica naJanela texto="Categoria deixa a lista arrumadinha, tipo laticínios, secos e frutas." reacao="lista" style={{ marginBottom: spacing.sm }} />

            <Text style={styles.modalLabel}>Nome da categoria</Text>
            <TextInput
              style={styles.modalInput}
              value={novaCategoria}
              onChangeText={setNovaCategoria}
              placeholder="Ex: Laticínios, Temperos..."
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

      {/* Barra de ações em massa (P1-21) */}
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

      {/* Modal de mover em massa (P2-B) */}
      <CategoryPickerModal
        visible={showMoveModal}
        title="Mover ingredientes para..."
        subtitle={`${bulk.count} ${bulk.count === 1 ? 'item selecionado' : 'itens selecionados'}`}
        categorias={categorias}
        onSelect={moverEmMassa}
        onCancel={() => setShowMoveModal(false)}
      />

      <BulkPriceAdjustModal
        visible={showPriceModal}
        title="Reajustar valor de compra"
        subtitle={`${bulk.count} ${bulk.count === 1 ? 'item selecionado' : 'itens selecionados'}`}
        currentLabel="valores pagos"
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
        subtitle={marcaVisivel(previewItem?.marca) || (previewItem?.categoria_nome || 'Sem categoria')}
        meta={previewItem?.updated_at ? `Editado ${formatTimeAgo(previewItem.updated_at)}` : null}
        favorito={previewItem ? Number(previewItem.favorito) : 0}
        onToggleFavorite={previewItem ? () => toggleFavoritoSingular(previewItem) : undefined}
        icon="shopping-bag"
        iconColor={colors.primary}
        fields={previewItem ? [
          { label: 'Categoria', value: previewItem.categoria_nome || 'Sem categoria' },
          { label: 'Marca', value: marcaVisivel(previewItem.marca) },
          { label: 'Unidade', value: previewItem.unidade_medida },
          { label: 'Quantidade líquida', value: previewItem.quantidade_liquida },
          { label: 'Valor pago', value: formatCurrency(previewItem.valor_pago) },
          { label: 'Preço por kg/L', value: formatCurrency(previewItem.preco_por_kg), accent: true },
        ] : []}
        extraActions={previewItem ? [
          {
            icon: 'folder',
            label: 'Mudar categoria',
            onPress: () => {
              // Sessão 28.9 — APP-05: ação direta de mover 1 insumo entre categorias.
              // Usa o mesmo fluxo do bulk: marca SÓ esse item como selecionado e abre o picker.
              bulk.clear();
              bulk.enter(previewItem.id);
              setPreviewItem(null);
              setShowMoveModal(true);
            },
          },
        ] : []}
        onEdit={() => {
          const id = previewItem?.id;
          setPreviewItem(null);
          bulk.clear();
          if (id) navigation.navigate('MateriaPrimaForm', { id });
        }}
        onClose={() => setPreviewItem(null)}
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

  // Banner de erro de carregamento (P1)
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
  painelFiltros: { paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: spacing.sm },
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
  // Anula o padding da lista para o aviso, as categorias e o botão de nota
  // ficarem alinhados com a busca (mesmo recuo de antes, quando eram fixos).
  cabecalhoRolavel: {
    marginHorizontal: -layout.screenX,
    marginTop: -spacing.md,
    paddingBottom: spacing.xs,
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
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.primary + '10', borderWidth: 1,
    borderColor: colors.primary, borderStyle: 'dashed',
    justifyContent: 'center', alignItems: 'center', marginLeft: 4,
  },

  // Lista
  // Auditoria Play 12/2026: ≥ 96 para a última linha não ficar sob o FAB.
  list: { padding: spacing.md, paddingHorizontal: layout.screenX, paddingBottom: 96 },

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

  // Tags "estimado" (neutra) / "sem preço" (erro) — UX audit 09/09, item 12
  statusTag: {
    backgroundColor: colors.textSecondary + '14',
    borderRadius: 8,
    paddingHorizontal: 6, paddingVertical: 1,
    marginLeft: 4,
    flexShrink: 0,
  },
  statusTagText: {
    fontSize: 10, lineHeight: 14,
    fontFamily: fontFamily.medium, fontWeight: '500',
    color: colors.textSecondary,
  },
  statusTagError: { backgroundColor: colors.error + '14' },
  statusTagTextError: { color: colors.error },
  estimadosChip: { marginLeft: 8 },
  estimadosChipAtivo: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },

  // Bulk selection (P1-21)
  checkbox: {
    width: 22, height: 22, borderRadius: 6,
    borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
    marginRight: spacing.sm + 8,
    marginLeft: 6,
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
  // Desktop: alinhada à grade (mesmo estilo de Receitas base e Embalagens).
  faixaPreciDesktop: { marginHorizontal: 0, marginTop: 0, marginBottom: spacing.sm },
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
    color: colors.primary,
    flexShrink: 0,
    textAlign: 'right',
    ...numeric,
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
