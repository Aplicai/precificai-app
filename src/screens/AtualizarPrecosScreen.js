import React, { useState, useCallback, useRef } from 'react';
import { View, Text, FlatList, ScrollView, StyleSheet, TextInput, TouchableOpacity, Modal, Keyboard, Platform, ActivityIndicator } from 'react-native';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import { useFocusEffect } from '@react-navigation/native';
import { comPrazo, PRAZO_CARGA_MS } from '../utils/cargaSegura';
import { getDatabase } from '../database/database';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, layout } from '../utils/theme';
import { formatCurrency, normalizeSearch, calcPrecoBase, safeNum, parseMoneyBR, aceitarDigitacaoDinheiro } from '../utils/calculations';
import { firstOrThrow, rowsOrThrow } from '../database/dbResult';
import { formatInsumoNome } from '../utils/insumoDisplay';
import { formatDecimalBR } from '../utils/insumoFormHelpers';
import { tabelaDaAba, createLatestOnly, tomVariacaoPreco } from '../utils/atualizarPrecos';
import { rotuloDoPreco, erroDoNovoPreco } from '../utils/rotuloPrecoCompra';
import TecladoNoModal, { TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import { notifyDataChanged } from '../utils/dataSync';
import SearchBar from '../components/SearchBar';
import EmptyState from '../components/EmptyState';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import PreciDica from '../components/preci/PreciDica';
import { falaAtualizarPrecos, ROTULO_VARIACAO, AVISO_VARIACAO_GRANDE } from '../utils/preciGestao';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import usePersistedState from '../hooks/usePersistedState';
import useListDensity from '../hooks/useListDensity';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../contexts/AuthContext';
import { CHAVE_CACHE_PRECOS, serializarCachePrecos, listaDoCachePrecos } from '../utils/cacheTelas';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { corDaCategoria } from '../utils/corCategoria';
import { contaDoProduto, contaDeTodosOsProdutos, lucroComPreco } from '../services/lucroProduto';
import { classificarMargem, resolverMargemMeta } from '../utils/margemMeta';
import { ordenarSecoesCategoria } from '../utils/ordenarPorNome';


const TABS = [
  { key: 'insumos', label: 'Ingredientes', icon: 'package' },
  { key: 'embalagens', label: 'Embalagens', icon: 'box' },
  { key: 'produtos', label: 'Produtos', icon: 'tag' },
  { key: 'combos', label: 'Combos', icon: 'layers' },
];

// Tour 13 (Q06): última lista que carregou por aba (memória do app). Sem
// conexão, a tela reaberta mostra estes itens com o aviso, em vez de
// "Nenhum item cadastrado" (que contradizia o aviso de conexão).
const _ultimaListaPorAba = new Map();
/** Tour v6 (337): a lista da conta que saiu não aparece (sem conexão) na próxima. */
export function esquecerUltimasListasPrecos() { _ultimaListaPorAba.clear(); }

// Texto do estado vazio: nome da aba como aparece na tela ("ingredientes",
// não "insumos", que é jargão).
function nomeDaAba(key) {
  const t = TABS.find((x) => x.key === key);
  return t ? t.label : key;
}

export default function AtualizarPrecosScreen({ navigation }) {
  const { isDesktop } = useResponsiveLayout();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  // Um só controle: no desktop a grade (ScrollView), no celular a FlatList.
  const rolagem = useRolagemWeb();
  const { isCompact, rowMinHeight, titleFontSize, listItemFontSize } = useListDensity();
  const [activeTab, setActiveTab] = useState('insumos');
  const [items, setItems] = useState([]);
  // Tour v6 (item 11): custo de cada produto + config do Financeiro, para o
  // lucro por item (a mesma conta da lista de Produtos). null = sem a conta.
  const [contaProdutos, setContaProdutos] = useState(null);
  // Audit P1: persistir busca entre navegações (padrão da casa).
  const [busca, setBusca] = usePersistedState('atualizarPrecos.busca', '');
  // Audit P0: estados de loading/erro (era silent + sem feedback).
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);

  // Modal state
  const [editModal, setEditModal] = useState(null); // { item, value }
  const [editError, setEditError] = useState(null); // P1: feedback inline no modal
  const [recentSaved, setRecentSaved] = useState({}); // { id: true }
  const [collapsedDesktop, setCollapsedDesktop] = useState({});
  const inputRef = useRef(null);
  // Só o load mais recente aplica resultado. O guard antigo (isLoadingRef)
  // DESCARTAVA o load novo: trocar de aba durante o carregamento deixava a
  // lista da aba anterior com a aba nova ativa.
  const loadSeqRef = useRef(null);
  // Tour 14: a lista guardada é da CONTA (troca de conta não mostra a de outra).
  const { user } = useAuth() || {};
  const chaveCache = (aba) => `${user?.id || '-'}:${aba}`;
  if (!loadSeqRef.current) loadSeqRef.current = createLatestOnly();

  // Tour 14: aba nunca aberta, sem conexão: aviso no lugar da lista (antes a
  // área ficava em branco abaixo da faixa; Ingredientes tinha a lista guardada).
  // Tour v6 (316/318): o mesmo aviso de sem internet do Início, Ingredientes e
  // Produtos (PreciSemConexao), aqui no lugar da lista vazia.
  const semConexaoVazio = (
    <PreciSemConexao
      texto={`Fiquei sem internet, e os preços de ${nomeDaAba(activeTab).toLowerCase()} aparecem aqui quando ela voltar.`}
      onRetry={loadData}
      style={{ marginTop: spacing.md }}
    />
  );

  function toggleDesktopSection(key) { setCollapsedDesktop(prev => ({...prev, [key]: !prev[key]})); }

  useFocusEffect(useCallback(() => {
    loadData();
  }, [activeTab, busca]));

  async function loadData() {
    const token = loadSeqRef.current.next();
    const aba = activeTab;
    setLoading(true);
    setLoadError(null);
    try {
      // Tour 12 (H10a–H10f): com o servidor fora ficava "Carregando preços…"
      // para sempre. Prazo de 12 s e erro de leitura vira o aviso com "Tentar
      // de novo" (nunca "Nenhum item cadastrado").
      let rows = await comPrazo((async () => {
      const db = await getDatabase();
      let rows = [];

      if (aba === 'insumos') {
        rows = rowsOrThrow(await db.getAllAsync('SELECT id, nome, marca, valor_pago, quantidade_bruta, unidade_medida, categoria_id FROM materias_primas ORDER BY nome'));
        const cats = rowsOrThrow(await db.getAllAsync('SELECT id, nome FROM categorias_insumos'));
        const catMap = Object.fromEntries(cats.map(c => [c.id, c.nome]));
        rows = rows.map(r => ({ ...r, displayName: formatInsumoNome(r.nome, r.marca), priceField: 'valor_pago', price: safeNum(r.valor_pago), categoria: catMap[r.categoria_id] || 'Sem categoria' }));
      } else if (aba === 'embalagens') {
        rows = rowsOrThrow(await db.getAllAsync('SELECT id, nome, marca, preco_embalagem, quantidade, unidade_medida, categoria_id FROM embalagens ORDER BY nome'));
        const cats = rowsOrThrow(await db.getAllAsync('SELECT id, nome FROM categorias_embalagens'));
        const catMap = Object.fromEntries(cats.map(c => [c.id, c.nome]));
        rows = rows.map(r => ({ ...r, displayName: formatInsumoNome(r.nome, r.marca), priceField: 'preco_embalagem', price: safeNum(r.preco_embalagem), categoria: catMap[r.categoria_id] || 'Sem categoria' }));
      } else if (aba === 'produtos') {
        rows = rowsOrThrow(await db.getAllAsync('SELECT id, nome, preco_venda, categoria_id FROM produtos ORDER BY nome'));
        // O lucro por item não bloqueia a lista: chega quando chegar.
        contaDeTodosOsProdutos(db)
          .then((c) => { if (loadSeqRef.current.isLatest(token)) setContaProdutos(c); })
          .catch(() => {});
        const cats = rowsOrThrow(await db.getAllAsync('SELECT id, nome FROM categorias_produtos'));
        const catMap = Object.fromEntries(cats.map(c => [c.id, c.nome]));
        rows = rows.map(r => ({ ...r, priceField: 'preco_venda', price: safeNum(r.preco_venda), categoria: catMap[r.categoria_id] || 'Sem categoria' }));
      } else if (aba === 'combos') {
        rows = rowsOrThrow(await db.getAllAsync('SELECT id, nome, preco_venda FROM delivery_combos ORDER BY nome'));
        rows = rows.map(r => ({ ...r, priceField: 'preco_venda', price: safeNum(r.preco_venda), categoria: 'Combos' }));
      }
      return rows;
      })(), PRAZO_CARGA_MS);

      if (busca.trim()) {
        const termo = normalizeSearch(busca);
        rows = rows.filter(r => normalizeSearch(r.displayName || r.nome).includes(termo));
      }

      // Load mais novo já disparou (troca de aba/busca): descarta este.
      if (!loadSeqRef.current.isLatest(token)) return;
      // Cada linha carrega a aba de onde veio — o save usa a tabela DELA.
      const lista = rows.map(r => ({ ...r, aba }));
      if (!busca.trim()) {
        _ultimaListaPorAba.set(chaveCache(aba), lista);
        // Tour 20 (rodada 21): também no aparelho, por conta (app reaberto sem internet).
        const uid = user?.id || null;
        if (uid) {
          AsyncStorage.getItem(CHAVE_CACHE_PRECOS)
            .then((raw) => {
              const novo = serializarCachePrecos(uid, raw, aba, lista);
              return novo ? AsyncStorage.setItem(CHAVE_CACHE_PRECOS, novo) : null;
            })
            .catch(() => {});
        }
      }
      setItems(lista);
    } catch (err) {
      if (!loadSeqRef.current.isLatest(token)) return;
      // Audit P0: era silent — agora loga e mostra banner.
      console.error('[AtualizarPrecos.loadData]', err);
      setLoadError('Sem conexão com o servidor. Seus dados estão salvos. Toque aqui para tentar de novo.');
      // Tour 20 (rodada 21): app reaberto sem internet — a lista guardada no
      // aparelho (desta conta) quando a memória do app não tem esta aba.
      let guardada = _ultimaListaPorAba.get(chaveCache(aba)) || null;
      if (!guardada && user?.id) {
        try { guardada = listaDoCachePrecos(await AsyncStorage.getItem(CHAVE_CACHE_PRECOS), user.id, aba); } catch (_) { guardada = null; }
        if (!loadSeqRef.current.isLatest(token)) return;
      }
      // Lista de outra aba não fica na tela com a aba nova ativa.
      setItems((prev) => {
        const mesmaAba = prev.filter((it) => it.aba === aba);
        if (mesmaAba.length) return mesmaAba;
        const ultima = guardada || [];
        if (!busca.trim()) return ultima;
        const termo = normalizeSearch(busca);
        return ultima.filter(r => normalizeSearch(r.displayName || r.nome).includes(termo));
      });
    } finally {
      if (loadSeqRef.current.isLatest(token)) setLoading(false);
    }
  }

  // "Valor pago" sozinho não dizia de quanto (auditoria pré-Play).
  function getPriceLabel(item) {
    return rotuloDoPreco(item);
  }

  // Tour desktop v6 (080): a Precí promete "eu confiro o lucro"; no produto
  // a janela mostra o lucro com o preço digitado e o preço sugerido.
  const [contaModal, setContaModal] = useState(null); // { id, conta }
  const contaSeq = useRef(0);

  function openEditModal(item) {
    const formatted = item.price ? Number(item.price).toFixed(2).replace('.', ',') : '0,00';
    setEditModal({ item, value: formatted });
    setEditError(null);
    setTimeout(() => inputRef.current?.focus(), 100);
    const seq = ++contaSeq.current;
    setContaModal(null);
    if (activeTab === 'produtos' && item?.id) {
      (async () => {
        try {
          const db = await getDatabase();
          const conta = await contaDoProduto(db, item.id);
          if (seq === contaSeq.current && conta) setContaModal({ id: item.id, conta });
        } catch (_) { /* sem a conta: a janela fica como antes */ }
      })();
    }
  }

  async function confirmSave() {
    if (!editModal) return;
    const { item, value } = editModal;
    // Audit P1: validar input antes de gravar — antes "abc" virava 0 silent.
    // R$: "1.200" é mil e duzentos (parseDecimalBR leria 1,2).
    const parsed = parseMoneyBR(value);
    // Tabela da aba de onde a LINHA veio, nunca da aba ativa.
    const aba = item.aba;
    // Ingrediente/embalagem com preço 0 zeraria o custo das receitas.
    const erroValor = erroDoNovoPreco(parsed, aba);
    if (erroValor) {
      setEditError(erroValor);
      return;
    }
    const numericValue = parsed;
    const table = tabelaDaAba(aba);
    if (!table) {
      setEditError('Não foi possível identificar o item. Feche e tente novamente.');
      return;
    }
    try {
      const db = await getDatabase();

      if (aba === 'insumos') {
        // firstOrThrow: leitura que falha lança (antes virava null e o preço
        // não era gravado, mas a tela mostrava "salvo").
        const row = await firstOrThrow(db, 'SELECT * FROM materias_primas WHERE id = ?', [item.id]);
        if (!row) throw new Error('Item não encontrado');
        // Sessão 28.44 — bug #2: usa calcPrecoBase pra converter unidade.
        const qtdLiquida = safeNum(row.quantidade_liquida) || safeNum(row.quantidade_bruta) || 1;
        const precoPorKg = calcPrecoBase(numericValue, qtdLiquida, row.unidade_medida || 'g');
        await db.runAsync('UPDATE materias_primas SET valor_pago = ?, preco_por_kg = ? WHERE id = ?', [numericValue, precoPorKg, item.id]);
        // Sessão 28.47 — bug #10: registra histórico de preço quando muda.
        // Antes: AtualizarPrecos só gravava materias_primas, ignorando historico_precos
        // → relatório de "Tendências/Últimas mudanças" exibia preços antigos/errados.
        try {
          const oldValor = safeNum(row.valor_pago);
          if (Math.abs(oldValor - numericValue) > 0.001) {
            await db.runAsync(
              'INSERT INTO historico_precos (materia_prima_id, valor_pago, preco_por_kg) VALUES (?,?,?)',
              [item.id, numericValue, precoPorKg]
            );
          }
        } catch (_) { /* tabela pode não existir em ambientes legados */ }
      } else if (aba === 'embalagens') {
        // Lê ANTES de gravar: se a leitura falhasse depois do UPDATE do preço do
        // pacote, o preco_unitario ficava velho (e os produtos com custo errado).
        const row = await firstOrThrow(db, 'SELECT * FROM embalagens WHERE id = ?', [item.id]);
        if (!row) throw new Error('Item não encontrado');
        await db.runAsync(`UPDATE ${table} SET ${item.priceField} = ? WHERE id = ?`, [numericValue, item.id]);
        // AUDITORIA: antes, se `quantidade` fosse 0/ausente, o preco_unitario
        // NÃO era atualizado → produtos ficavam com custo de embalagem velho.
        // Agora sempre atualiza: sem qtd, o preço do pacote = preço unitário.
        const qtd = safeNum(row.quantidade);
        const precoUnit = qtd > 0 ? numericValue / qtd : numericValue;
        await db.runAsync('UPDATE embalagens SET preco_unitario = ? WHERE id = ?', [safeNum(precoUnit), item.id]);
      } else {
        await db.runAsync(`UPDATE ${table} SET ${item.priceField} = ? WHERE id = ?`, [numericValue, item.id]);
      }

      // Sessão 28.51 — perf: cascade roda em BACKGROUND (não bloqueia UI).
      // Antes: await bloqueava o user esperando recalc de TODOS os preparos + combos
      // (latência de 5s+ pra contas grandes). Agora: modal fecha imediatamente,
      // recalc acontece em segundo plano e notifyDataChanged informa as listas.
      const runCascadeBackground = () => {
        const task = (async () => {
          try {
            if (aba === 'insumos' || aba === 'embalagens') {
              const { cascadeFromInsumo } = await import('../services/cascadeRecalc');
              await cascadeFromInsumo(db);
              const { clearQueryCache } = await import('../database/supabaseDb');
              clearQueryCache();
            } else if (aba === 'preparos') {
              const { recalcularTodosCombos } = await import('../services/cascadeRecalc');
              await recalcularTodosCombos(db);
            }
            // Notifica DEPOIS do cascade pra listas verem valores recalculados
            try {
              const { notifyDataChanged } = await import('../utils/dataSync');
              notifyDataChanged('preparos');
              notifyDataChanged('produtos');
              notifyDataChanged('delivery_combos');
            } catch (_) {}
          } catch (e) { console.warn('[AtualizarPrecos.cascade.bg]', e); }
        });
        // Dispara sem await
        task();
      };
      runCascadeBackground();

      // Sessão 28.43: notifica todas as telas que listam essa tabela pra
      // recarregarem. Antes a list de Insumos mostrava preço velho até o
      // user clicar no item de novo (useFocusEffect do RN era flaky no web).
      try {
        const tableMap = {
          insumos: 'materias_primas',
          embalagens: 'embalagens',
          preparos: 'preparos',
          produtos: 'produtos',
          combos: 'delivery_combos',
        };
        const tableName = tableMap[aba];
        if (tableName) notifyDataChanged(tableName);
        // Cascade afetou preparos/combos também — notifica essas tabs
        if (aba === 'insumos' || aba === 'embalagens') {
          notifyDataChanged('preparos');
          notifyDataChanged('produtos');
          notifyDataChanged('delivery_combos');
        } else if (aba === 'preparos') {
          notifyDataChanged('delivery_combos');
        }
      } catch (e) { console.warn('[AtualizarPrecos.notifyDataChanged]', e); }

      // Update local state
      setItems(prev => prev.map(i => (i.id === item.id && i.aba === aba) ? { ...i, price: numericValue } : i));
      setRecentSaved(prev => ({ ...prev, [item.id]: true }));
      setTimeout(() => setRecentSaved(prev => { const n = { ...prev }; delete n[item.id]; return n; }), 2000);
      setEditModal(null);
      setEditError(null);
    } catch (err) {
      // Audit P0: salvar silent fazia o usuário pensar que gravou e perder dados.
      console.error('[AtualizarPrecos.confirmSave]', err);
      setEditError('Falha ao salvar. Verifique sua conexão e tente novamente.');
      setSaveError('Não foi possível salvar o preço. Tente novamente.');
      setTimeout(() => setSaveError(null), 3500);
    }
  }

  const isWeb = Platform.OS === 'web';

  // Tour v6 (item 11): lucro do produto como na lista de Produtos ("lucro 15%",
  // verde/amarelo/vermelho pela meta do Financeiro). Recalcula com o preço da
  // linha, então muda na hora depois de salvar.
  function renderLucroProduto(item) {
    if (item.aba !== 'produtos' || !contaProdutos?.custos) return null;
    const r = lucroComPreco(item.price, contaProdutos.custos[item.id], contaProdutos.pc);
    if (!r) return null;
    const faixa = classificarMargem(Math.round(r.margemParaMeta * 1000) / 1000, resolverMargemMeta(contaProdutos.lucroDesejado));
    const cor = faixa === 'acima' ? colors.success : faixa === 'medio' ? '#E6A800' : colors.error;
    const texto = r.lucro < 0
      ? `prejuízo de ${formatCurrency(Math.abs(r.lucro))} por venda`
      : `lucro ${Math.round(r.margem * 100)}% · ${formatCurrency(r.lucro)} por venda`;
    return (
      <Text style={[styles.rowSub, { color: cor, fontFamily: fontFamily.semiBold }]} numberOfLines={2}>{texto}</Text>
    );
  }

  function renderItem({ item, index }) {
    const isSaved = recentSaved[item.id];

    return (
      <TouchableOpacity
        style={[
          styles.row,
          isDesktop && styles.rowDesktop,
          index === 0 && !isDesktop && styles.rowFirst,
          index === items.length - 1 && !isDesktop && styles.rowLast,
          index < items.length - 1 && !isDesktop && styles.rowBorder,
          isWeb && { cursor: 'pointer' },
          { minHeight: rowMinHeight, paddingVertical: isCompact ? 8 : 14 },
        ]}
        activeOpacity={0.7}
        onPress={() => openEditModal(item)}
      >
        <View style={styles.rowInner}>
          <View style={{ flex: 1, minWidth: 0, marginRight: spacing.sm }}>
            <Text style={[styles.rowNome, isDesktop && styles.rowNomeDesktop, { fontSize: isDesktop ? 14 : listItemFontSize, flex: 0, marginRight: 0 }]} numberOfLines={2}>
              {item.displayName || item.nome}
            </Text>
            {(item.aba === 'insumos' || item.aba === 'embalagens') ? (
              <Text style={styles.rowSub} numberOfLines={2}>{getPriceLabel(item)}</Text>
            ) : renderLucroProduto(item)}
          </View>
          <View style={styles.rowRight}>
            {isSaved && (
              <View
                style={styles.savedBadge}
                accessibilityRole="text"
                accessibilityLabel={`Preço de ${item.displayName || item.nome} salvo com sucesso`}
                accessibilityLiveRegion="polite"
              >
                <Icon name="check" size={12} color={colors.success} />
                <Text style={styles.savedText}>Salvo</Text>
              </View>
            )}
            <Text style={[styles.priceText, isDesktop && styles.priceTextDesktop, isSaved && { color: colors.success }]}>
              {formatCurrency(item.price || 0)}
            </Text>
            <View style={[styles.editIcon, isWeb && { cursor: 'pointer' }]}>
              <Icon name="edit-2" size={13} color={colors.primary} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // For desktop multi-column grid layout
  function renderDesktopGrid() {
    if (!isDesktop || items.length === 0) return null;

    return (
      <View style={styles.desktopGrid}>
        {(() => {
          const grouped = {};
          items.forEach(item => {
            const cat = item.categoria || 'Sem categoria';
            if (!grouped[cat]) grouped[cat] = [];
            grouped[cat].push(item);
          });
          return ordenarSecoesCategoria(Object.entries(grouped)).map(([cat, catItems], catIdx) => (
            <View key={cat} style={{ marginBottom: spacing.md }}>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6, marginTop: catIdx > 0 ? 16 : 0 }}
                onPress={() => toggleDesktopSection(cat)}
              >
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: corDaCategoria(cat) }} />
                <Text style={styles.gridCatTitle}>{cat}</Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary }}>({catItems.length})</Text>
                <Icon name={collapsedDesktop[cat] ? 'chevron-right' : 'chevron-down'} size={14} color={colors.disabled} />
              </TouchableOpacity>
              {!collapsedDesktop[cat] && (<View style={styles.gridContainer}>
                {catItems.map((item) => {
                  const isSaved = recentSaved[item.id];
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.gridCard, isSaved && { borderColor: colors.success + '40', backgroundColor: colors.success + '04' }, isWeb && { cursor: 'pointer' }]}
                      activeOpacity={0.7}
                      onPress={() => openEditModal(item)}
                    >
                      {/* Revisão desktop (23/12/2026): 2 colunas, nome inteiro à
                          esquerda e "Valor pago por kg  R$ 4,99" à direita (com 4
                          colunas o nome cortava e o rótulo colava no preço). */}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.gridCardName, { flex: 0 }]} numberOfLines={2}>{item.displayName || item.nome}</Text>
                        {renderLucroProduto(item)}
                      </View>
                      <View style={styles.gridCardValor}>
                        {(item.aba === 'insumos' || item.aba === 'embalagens') ? (
                          <Text style={styles.gridCardRotulo} numberOfLines={1}>{getPriceLabel(item)}</Text>
                        ) : null}
                        <Text style={[styles.gridCardPrice, isSaved && { color: colors.success }]}>
                          {formatCurrency(item.price || 0)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>)}
            </View>
          ));
        })()}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header with tabs and search */}
      <View style={[styles.headerBar, isDesktop && styles.headerBarDesktop]}>
        <View style={[styles.headerInner, isDesktop && styles.headerInnerDesktop]}>
          {/* Tabs */}
          {/* Rodada 5 (D12/H10): mesma fonte em todas as abas (sem encolher
              "Ingredientes"/"Embalagens"); se não couber, a fileira rola de lado. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={[styles.tabsRow, isDesktop && styles.tabsRowDesktop, { flexGrow: 1 }]}
          >
            {TABS.map(tab => {
              const isActive = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.tab,
                    isDesktop && styles.tabDesktop,
                    isActive && styles.tabActive,
                    isActive && isDesktop && styles.tabActiveDesktop,
                    isWeb && { cursor: 'pointer' },
                  ]}
                  onPress={() => {
                    // Lista da aba anterior sai na hora (não fica clicável
                    // enquanto a aba nova carrega).
                    if (tab.key !== activeTab) setItems([]);
                    setActiveTab(tab.key);
                    setBusca('');
                  }}
                  activeOpacity={0.7}
                >
                  {isDesktop && (
                    <Icon
                      name={tab.icon}
                      size={14}
                      color={isActive ? colors.primary : colors.textSecondary}
                      style={{ marginRight: 6 }}
                    />
                  )}
                  <Text numberOfLines={1} style={[
                    styles.tabText,
                    isDesktop && styles.tabTextDesktop,
                    isActive && styles.tabTextActive,
                    isActive && isDesktop && styles.tabTextActiveDesktop,
                  ]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Search */}
          <View style={isDesktop ? styles.searchWrapDesktop : styles.searchWrapMobile}>
            <SearchBar value={busca} onChangeText={setBusca} placeholder="Buscar..." />
          </View>
        </View>
      </View>

      {/* Audit P0: banners de erro. Tour 15 (rodada 16): lista vazia sem
          conexão já mostra o aviso "Sem conexão agora" no lugar dela; a
          faixa vermelha repetia a mesma mensagem logo acima. */}
      {/* Tour v6 (316/318): buscando (a Precí do topo some), o aviso de sem
          internet também é a Precí, não a faixa vermelha. */}
      {loadError && !(items.length === 0 && !loading) && !(items.length > 0 && !busca.trim()) ? (
        <PreciSemConexao temDados={items.length > 0} onRetry={loadData} style={{ marginHorizontal: spacing.md, marginTop: spacing.sm }} />
      ) : null}
      {saveError ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Icon name="alert-circle" size={16} color="#dc2626" style={{ marginRight: 8 }} />
          <Text style={styles.errorBannerText}>{saveError}</Text>
        </View>
      ) : null}

      {/* Tour v5 (251/252/314): a Precí do topo, uma por tela. Some na busca e
          com a lista vazia (o EmptyState já traz a dela). Nas abas de compra,
          "Subir nota fiscal": a nota é lida e a pessoa só confirma. */}
      {items.length > 0 && !busca.trim() ? (() => {
        // Tour v6 (324): sem conexão com a lista guardada, a Precí avisa (no
        // lugar da faixa vermelha) e oferece tentar de novo.
        const f = loadError
          ? { texto: 'Fiquei sem internet, então mostro os últimos preços e você salva quando ela voltar.', reacao: 'espera' }
          : falaAtualizarPrecos(activeTab);
        return (
          <View style={[styles.preciWrap, isDesktop && styles.preciWrapDesktop]}>
            <PreciDica
              texto={f.texto}
              reacao={f.reacao}
              tamanho={isDesktop ? 64 : 56}
              botao={loadError
                ? { texto: 'Tentar de novo', onPress: loadData }
                : f.nota && navigation ? { texto: 'Subir nota fiscal', onPress: () => navigation.navigate('ImportarNota') } : undefined}
            />
          </View>
        );
      })() : null}

      {/* Item count + AUDITORIA UX: rótulo do que o valor representa, pra não
          confundir com o preço por kg/unidade mostrado na tela de Insumos. */}
      {items.length > 0 && (
        <View style={[styles.countBar, isDesktop && styles.countBarDesktop]}>
          <Text style={styles.countText}>
            {items.length} {items.length === 1 ? 'item' : 'itens'}
            {activeTab === 'insumos' || activeTab === 'embalagens'
              ? ' · preço que você pagou no pacote'
              : ' · preço de venda'}
          </Text>
        </View>
      )}

      {/* Audit P0: loading indicator (era tela em branco) */}
      {loading && items.length === 0 && !loadError ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingText}>Carregando preços...</Text>
        </View>
      ) : null}

      {/* Content */}
      {isDesktop ? (
        <ScrollView ref={rolagem.ref} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} {...rolagem.props()}>
          <View style={styles.desktopContentWrap}>
            <View style={styles.desktopContentInner}>
              {items.length === 0 ? (loading ? null : loadError ? semConexaoVazio : (
                <View style={{ alignItems: 'center' }}>
                  <EmptyState
                    icon={busca.trim() ? 'search' : (activeTab === 'combos' ? 'layers' : 'dollar-sign')}
                    title={busca.trim() ? undefined : (activeTab === 'combos' ? 'Nenhum combo cadastrado' : 'Nenhum item cadastrado')}
                    semResultado={busca.trim() ? busca : null}
                    description={busca.trim()
                      ? `Nenhum resultado para “${busca}”.`
                      : (activeTab === 'combos'
                        ? 'Combos são pacotes de produtos vendidos juntos (combo executivo, kit lanche, café da manhã).'
                        : `Cadastre itens em ${nomeDaAba(activeTab)} para atualizar os preços aqui.`)}
                    comPreci={busca.trim() ? null : (activeTab === 'combos' ? 'combos' : 'atualizar_precos')}
                  />
                  {/* Sessão 28.8 — CTA criar combo direto da tab */}
                  {!busca.trim() && activeTab === 'combos' && navigation && (
                    <TouchableOpacity
                      style={styles.emptyCtaBtn}
                      activeOpacity={0.7}
                      onPress={() => navigation.navigate('CombosScreen')}
                      accessibilityRole="button"
                      accessibilityLabel="Criar primeiro combo"
                    >
                      <Icon name="plus" size={14} color="#fff" />
                      <Text style={styles.emptyCtaBtnText}>Criar primeiro combo</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )) : (
                renderDesktopGrid()
              )}
            </View>
          </View>
        </ScrollView>
      ) : (
        <FlatList
          ref={rolagem.ref}
          {...rolagem.props()}
          data={items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={loading ? null : loadError ? semConexaoVazio : (
            <View style={{ alignItems: 'center' }}>
              <EmptyState
                icon={busca.trim() ? 'search' : (activeTab === 'combos' ? 'layers' : 'dollar-sign')}
                title={busca.trim() ? undefined : (activeTab === 'combos' ? 'Nenhum combo cadastrado' : 'Nenhum item cadastrado')}
                    semResultado={busca.trim() ? busca : null}
                description={busca.trim()
                  ? `Nenhum resultado para “${busca}”.`
                  : (activeTab === 'combos'
                    ? 'Combos são pacotes de produtos vendidos juntos (combo executivo, kit lanche, café da manhã).'
                    : `Cadastre itens em ${nomeDaAba(activeTab)} para atualizar os preços aqui.`)}
                comPreci={busca.trim() ? null : (activeTab === 'combos' ? 'combos' : 'atualizar_precos')}
              />
              {/* Sessão 28.8 — CTA criar combo direto da tab */}
              {!busca.trim() && activeTab === 'combos' && navigation && (
                <TouchableOpacity
                  style={styles.emptyCtaBtn}
                  activeOpacity={0.7}
                  onPress={() => navigation.navigate('CombosScreen')}
                  accessibilityRole="button"
                  accessibilityLabel="Criar primeiro combo"
                >
                  <Icon name="plus" size={14} color="#fff" />
                  <Text style={styles.emptyCtaBtnText}>Criar primeiro combo</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          ListFooterComponent={<View style={{ height: 20 }} />}
        />
      )}
      <BotoesRolagem rolagem={rolagem} />

      {/* Edit Price Modal */}
      <Modal visible={!!editModal} transparent animationType="fade" onRequestClose={() => setEditModal(null)}>
        <TecladoNoModal>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setEditModal(null)}>
          <TouchableOpacity activeOpacity={1} style={[styles.modalContent, isDesktop && styles.modalContentDesktop]} onPress={Keyboard.dismiss}>
            <Text style={styles.modalTitle}>Atualizar preço</Text>
            <Text style={styles.modalItemName} numberOfLines={2}>{editModal?.item?.nome}</Text>
            <Text style={styles.modalPriceLabel}>{getPriceLabel(editModal?.item)}</Text>

            <View style={styles.modalInputRow}>
              <Text style={styles.modalPrefix}>R$</Text>
              <TextInput
                ref={inputRef}
                style={styles.modalInput}
                value={editModal?.value || ''}
                onChangeText={(text) => {
                  // Limpa erro ao usuário corrigir entrada.
                  if (editError) setEditError(null);
                  // 2ª rodada web 26/12: uma vírgula e 2 casas, senão mantém o anterior.
                  setEditModal(prev => prev ? { ...prev, value: aceitarDigitacaoDinheiro(prev.value, text) } : null);
                }}
                keyboardType="decimal-pad"
                {...selecionarTudoAoFocarProps(Platform.OS)}
                autoFocus
                onSubmitEditing={confirmSave}
                accessibilityLabel="Novo preço"
              />
            </View>

            {/* Audit P1: feedback inline de validação no modal */}
            {/* Tour v5 (322): o aviso de validação é a Precí falando. */}
            {editError ? (
              <PreciDica naJanela texto={editError} reacao="validacao" tamanho={48} style={{ marginBottom: spacing.sm }} />
            ) : null}

            {editModal?.item?.price > 0 && (
              <Text style={styles.modalOldPrice}>
                Preço cadastrado: {formatCurrency(editModal.item.price)}
              </Text>
            )}

            {/* Tour desktop v6 (080): lucro com o preço digitado + sugerido. */}
            {(() => {
              const c = contaModal && editModal?.item?.id === contaModal.id ? contaModal.conta : null;
              if (!c) return null;
              const novo = parseMoneyBR(editModal?.value || '0');
              const lucro = c.lucroCom(novo);
              const sug = c.sugerido;
              return (
                <View style={styles.modalContaBox}>
                  {lucro != null ? (
                    <View style={styles.modalContaLinha}>
                      <Text style={styles.modalContaRotulo}>{lucro < 0 ? 'Prejuízo por venda' : 'Lucro por venda'}</Text>
                      <Text style={[styles.modalContaValor, { color: lucro < 0 ? colors.error : colors.success }]}>
                        {formatCurrency(Math.abs(lucro))}
                      </Text>
                    </View>
                  ) : null}
                  {sug > 0 ? (
                    <View style={styles.modalContaLinha}>
                      <Text style={styles.modalContaRotulo}>Preço sugerido</Text>
                      <TouchableOpacity
                        onPress={() => setEditModal((prev) => (prev ? { ...prev, value: sug.toFixed(2).replace('.', ',') } : null))}
                        accessibilityRole="button"
                        accessibilityLabel={`Usar o preço sugerido de ${formatCurrency(sug)}`}
                        hitSlop={6}
                      >
                        <Text style={[styles.modalContaValor, { color: colors.primary }]}>
                          {formatCurrency(sug)}{Math.abs(sug - novo) > 0.005 ? '  · usar' : ''}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              );
            })()}

            {/* Audit P1 (Fase 2 - Fix #4): preview de delta antes de salvar */}
            {(() => {
              // parse PT-BR completo ("1.000,50"); replace(',', '.') quebrava milhar.
              // Mesmo leitor do salvar (parseMoneyBR): "1.200" é mil e duzentos.
              const novoPreco = parseMoneyBR(editModal?.value || '0');
              const oldPreco = safeNum(editModal?.item?.price);
              if (!(novoPreco > 0) || !(oldPreco > 0)) return null;
              const delta = novoPreco - oldPreco;
              const deltaPerc = oldPreco > 0 ? (delta / oldPreco) * 100 : 0;
              if (Math.abs(delta) < 0.005) return null;
              const isUp = delta > 0;
              const isDramatic = Math.abs(deltaPerc) >= 30;
              // Tour v5 (247): aumento de CUSTO não é verde (tomVariacaoPreco).
              const tom = tomVariacaoPreco(activeTab, delta, deltaPerc);
              const cor = tom === 'perigo' ? colors.error : tom === 'alerta' ? colors.warning : colors.success;
              const sinal = isUp ? '+' : '−';
              const valorAbs = Math.abs(delta);
              const percAbs = Math.abs(deltaPerc);
              return (
                // Tour v5 (247): diz em relação a quê (o preço cadastrado) e
                // usa a mesma fonte/cor do resto da janela.
                <View style={styles.modalDeltaBox}>
                  <Text style={styles.modalDeltaLabel}>{ROTULO_VARIACAO}</Text>
                  <View style={styles.modalDeltaRow}>
                    <Text style={styles.modalDeltaTransition}>
                      {formatCurrency(oldPreco)} → <Text style={styles.modalDeltaNovo}>{formatCurrency(novoPreco)}</Text>
                    </Text>
                    <View style={[styles.modalDeltaPill, { backgroundColor: cor + '1A' }]}>
                      <Icon name={isUp ? 'trending-up' : 'trending-down'} size={13} color={cor} />
                      <Text style={[styles.modalDeltaValue, { color: cor }]}>
                        {sinal}{formatCurrency(valorAbs)} ({sinal}{formatDecimalBR(percAbs, 1)}%)
                      </Text>
                    </View>
                  </View>
                  {isDramatic ? (
                    <PreciDica naJanela texto={AVISO_VARIACAO_GRANDE} reacao="valorEstranho" tamanho={44} style={{ marginTop: spacing.sm, marginBottom: 0 }} />
                  ) : null}
                </View>
              );
            })()}

            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setEditModal(null)}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={confirmSave}>
                <Icon name="check" size={16} color="#fff" />
                <Text style={styles.modalSaveText}>Salvar</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
        </TecladoNoModal>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // Audit P0: banners de erro + loading
  errorBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fef2f2', padding: 10,
    marginHorizontal: spacing.md, marginTop: spacing.sm,
    borderRadius: borderRadius.sm,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
  },
  errorBannerText: { color: '#dc2626', fontSize: fonts.small, flex: 1, fontFamily: fontFamily.regular },
  loadingBox: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    padding: spacing.lg, gap: 8,
  },
  loadingText: { fontSize: fonts.small, color: colors.textSecondary, fontFamily: fontFamily.regular },
  // Audit P1: erro inline no modal de edição
  modalErrorText: {
    fontSize: fonts.tiny, color: '#dc2626', fontFamily: fontFamily.medium,
    textAlign: 'center', marginBottom: spacing.sm,
  },

  // ── Header ──
  headerBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingTop: spacing.xs,
    paddingBottom: 0,
  },
  headerBarDesktop: {
    paddingTop: spacing.sm,
    paddingBottom: 0,
  },
  headerInner: {},
  headerInnerDesktop: {
    maxWidth: 1200,
    width: '100%',
  },

  // ── Tabs ──
  // Rodada 4 (B61-B65): abas dividem a largura (nada cortado na direita).
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: layout.screenX,
    paddingTop: spacing.sm,
    // Tour 8 (D06): com 6 de vão e 10 de recuo a 4ª aba ("Combos") encostava
    // na borda num celular de 411 dp; 4 + 8 cabe com folga.
    gap: 4,
    marginBottom: 0,
  },
  tabsRowDesktop: {
    gap: 0,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexWrap: 'nowrap',
  },
  tab: {
    flexGrow: 1,
    flexShrink: 0,
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 18,
    backgroundColor: colors.inputBg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.xs,
  },
  tabDesktop: {
    flexGrow: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
    marginRight: spacing.sm,
    marginBottom: 0,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabActiveDesktop: {
    backgroundColor: 'transparent',
    borderBottomColor: colors.primary,
  },
  tabText: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tabTextDesktop: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: '#fff',
  },
  tabTextActiveDesktop: {
    color: colors.primary,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },

  // ── Search ──
  searchWrapMobile: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  searchWrapDesktop: {
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    maxWidth: 500,
  },

  // ── Count bar ──
  countBar: {
    paddingHorizontal: layout.screenX,
    paddingVertical: spacing.xs + 2,
  },
  countBarDesktop: {
    maxWidth: 1200,
    width: '100%',
  },
  countText: {
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },

  // ── Mobile list ──
  // Sessão 28.8 — CTA dentro do empty state da tab Combos
  emptyCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: borderRadius.sm,
    minHeight: 40,
    marginTop: -spacing.md,
    marginBottom: spacing.md,
  },
  emptyCtaBtnText: {
    color: '#fff',
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
  list: {
    paddingHorizontal: layout.screenX,
    paddingTop: spacing.xs,
    paddingBottom: 80,
  },
  row: {
    backgroundColor: colors.surface,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    // Sessão 28+ — garante touch target ≥ 44pt em mobile-web
    minHeight: 44,
    justifyContent: 'center',
  },
  rowDesktop: {
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    marginBottom: 2,
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowFirst: {
    borderTopLeftRadius: borderRadius.md,
    borderTopRightRadius: borderRadius.md,
  },
  rowLast: {
    borderBottomLeftRadius: borderRadius.md,
    borderBottomRightRadius: borderRadius.md,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowNome: {
    fontSize: 13,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    color: colors.text,
    flex: 1,
    marginRight: spacing.sm,
  },
  rowNomeDesktop: {
    fontSize: 14,
  },
  rowSub: {
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    marginTop: 2,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  priceText: {
    fontSize: 13,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
  },
  priceTextDesktop: {
    fontSize: 14,
  },
  editIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary + '0A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.success + '12',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  savedText: {
    fontSize: 10,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.success,
  },

  // ── Desktop table layout ──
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
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'flex-start',
  },
  gridCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    // Revisão desktop (23/12/2026): 2 por linha (com 4 o nome cortava em
    // "Chocolate e…" e o rótulo do valor espremia o preço).
    width: '49%',
    minWidth: 0,
    flexGrow: 0,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  gridCardValor: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexShrink: 0 },
  gridCardRotulo: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary },
  gridCardName: {
    fontSize: 14,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    color: colors.text,
    flex: 1,
    minWidth: 0,
  },
  gridCardPrice: {
    fontSize: 14,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
    flexShrink: 0,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.inputBg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableHeaderText: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    flex: 1,
  },
  tableHeaderPrice: {
    flex: 0,
    width: 120,
    textAlign: 'right',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    minHeight: 44,
  },
  tableRowEven: {
    backgroundColor: colors.inputBg + '80',
  },
  tableCellName: {
    flex: 1,
    fontSize: 14,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    color: colors.text,
    marginRight: spacing.md,
  },
  tableCellPriceWrap: {
    width: 120,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  tableCellPrice: {
    fontSize: 14,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
    textAlign: 'right',
  },
  savedBadgeInline: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.success + '15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableCellAction: {
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Modal ──
  modalContaBox: { gap: 6, marginBottom: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.inputBg || colors.background },
  modalContaLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  modalContaRotulo: { fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.textSecondary },
  modalContaValor: { fontSize: fonts.regular, fontFamily: fontFamily.semiBold, color: colors.text },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  modalContentDesktop: {
    maxWidth: 400,
    padding: spacing.lg,
  },
  modalTitle: {
    fontSize: fonts.large,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  modalItemName: {
    fontSize: fonts.body,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.primary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  modalPriceLabel: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  modalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: colors.primary + '30',
    marginBottom: spacing.sm,
    paddingBottom: 4,
  },
  modalPrefix: {
    fontSize: 20,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.textSecondary,
    marginRight: 6,
  },
  modalInput: {
    flex: 1,
    fontSize: 22,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
    paddingVertical: 8,
    textAlign: 'left',
    outlineStyle: 'none',
    borderWidth: 0,
  },
  modalOldPrice: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  // Audit P1 (Fase 2 - Fix #4): preview de delta no modal de edição
  modalDeltaBox: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  modalDeltaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 4,
  },
  modalDeltaLabel: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  modalDeltaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  modalDeltaValue: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
  },
  modalDeltaTransition: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  modalDeltaNovo: {
    fontFamily: fontFamily.semiBold,
    color: colors.text,
  },
  preciWrap: {
    paddingHorizontal: layout.screenX,
    paddingTop: spacing.xs,
  },
  preciWrapDesktop: {
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalSaveText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: '#fff',
  },
});
