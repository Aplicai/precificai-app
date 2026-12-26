import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, TextInput, Platform, Alert } from 'react-native';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import { rowsOrThrow } from '../database/dbResult';
import { planoSalvarVenda } from '../utils/planoSalvarVenda';
import { useFocusEffect } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import BCGQuadranteModal from '../components/BCGQuadranteModal';
import Loader from '../components/Loader';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import usePersistedState from '../hooks/usePersistedState';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, layout, compact } from '../utils/theme';
import { formatCurrency, formatPercent, converterParaBase, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, safeNum, buildPricingConfig, parseDecimalBROrZero, aceitarDigitacaoQuantidade } from '../utils/calculations';
import { classificarMatrizBCG, medianaMargemBCG, nivelMargemBCG, classeExibidaBCG, contarClassesBCG, suavizarRankingBCG, SEM_VENDAS, ACOMPANHAR, rotuloA11yRanking, lucroPercExibidoBCG } from '../utils/bcgClassify';
// Auditoria 2026-09-09 [B3]: custo unitário de item de combo por TIPO (unidade
// nativa) — mesma função das telas de Delivery/Combos.
import { custosDosCombos } from '../utils/combosCusto';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import ProPreviewBanner from '../components/ProPreviewBanner';
import RankingImportarVendas from './RankingImportarVendas';
import RankingAcaoSheet from '../components/RankingAcaoSheet';
import PreciDica from '../components/preci/PreciDica';
import Botao from '../components/Botao';
import { falaTopoRanking, proximoCampo } from '../utils/rankingPreci';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import { contagem } from '../utils/plural';
import { isDbErrorResult } from '../database/supabaseDb';
import { calcLucroVendaConfig } from '../utils/breakeven';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { corDaCategoria } from '../utils/corCategoria';
import { hitSlopPara } from '../utils/alvoToque';

// Classification config (audit P1-07): nomes afetivos em vez de jargão BCG.
// Chaves mantidas em português gastronômico para compatibilidade com dados
// salvos; LABELS exibidos seguem a linguagem do audit (mina de ouro, aposta...).
const CLASSIFICATIONS = {
  'Estrela': {
    icon: 'star', label: 'Estrelas', emoji: '',
    bg: '#FFFFFF', border: '#D4A017', color: '#B8860B',
    desc: 'Vendem muito E dão lucro alto. São seus campeões: mantenha sempre disponíveis e destaque no cardápio.',
    acao: 'Promover e manter',
    short: 'Estrela',
  },
  'Cavalo de Batalha': {
    icon: 'trending-up', label: 'Mina de ouro', emoji: '',
    bg: '#FFFFFF', border: '#388E3C', color: '#2E7D32',
    desc: 'Vendem muito mas sobra pouco. Renegocie ingredientes ou suba o preço aos poucos.',
    acao: 'Otimizar custos',
    short: 'Mina',
  },
  'Quebra-Cabeça': {
    icon: 'help-circle', label: 'Apostas', emoji: '',
    bg: '#FFFFFF', border: '#1565C0', color: '#1565C0',
    desc: 'Sobra bem mas vendem pouco. Vale divulgar mais, fazer combo ou colocar em destaque: o potencial está aí.',
    acao: 'Divulgar mais',
    short: 'Aposta',
  },
  'Abacaxi': {
    icon: 'alert-triangle', label: 'Repensar', emoji: '',
    bg: '#FFFFFF', border: '#C62828', color: '#C62828',
    desc: 'Dão prejuízo, ou vendem pouco e dão pouco lucro. Hora de decidir: reformular a receita, subir o preço ou tirar do cardápio.',
    acao: 'Reformular ou retirar',
    short: 'Repensar',
  },
};

const CLASSIFICATION_ORDER = ['Estrela', 'Cavalo de Batalha', 'Quebra-Cabeça', 'Abacaxi'];

// 17/12/2026: produto sem venda anotada fica fora dos 4 grupos (não é "Repensar").
CLASSIFICATIONS[SEM_VENDAS] = {
  icon: 'clock', label: 'Sem vendas', emoji: '',
  bg: '#FFFFFF', border: '#90A4AE', color: '#5F706E',
  desc: 'Ainda sem venda anotada no mês anterior. Anote as vendas para o ranking avaliar.',
  acao: 'Anotar vendas',
  short: 'Sem vendas',
};
// Tour 7 (H55): "Repensar" com poucos produtos ou margem igual à média vira
// "Acompanhar" (neutro) — ver suavizarRankingBCG.
const CFG_ACOMPANHAR = {
  icon: 'eye', label: 'Acompanhar', emoji: '',
  bg: '#FFFFFF', border: '#90A4AE', color: '#5F706E',
  desc: 'Vendeu menos que os outros, mas ainda há poucos dados para julgar.',
  acao: 'Acompanhar as vendas',
  short: 'Acompanhar',
};
// Tour 8 (H35): entra no resumo/filtro como classe própria (antes o resumo
// contava "Repensar 1" e a lista mostrava "Acompanhar").
CLASSIFICATIONS[ACOMPANHAR] = CFG_ACOMPANHAR;
const cfgDe = (p) => (CLASSIFICATIONS[classeExibidaBCG(p)] || CLASSIFICATIONS['Abacaxi']);

// Mapeia a chave interna de classificação (PT gastronômico) para a chave aceita
// pelo BCGQuadranteModal (semântica BCG). Isso desacopla o domínio (nomes
// afetivos exibidos ao usuário) da pedagogia BCG do modal.
//   Estrela          → alta margem + alta vendagem      → 'estrela'
//   Cavalo de Batalha→ baixa margem + alta vendagem     → 'interrogacao'
//   Quebra-Cabeça    → alta margem + baixa vendagem     → 'vaca'
//   Abacaxi          → baixa margem + baixa vendagem    → 'abacaxi'
const CLASSIFICATION_TO_QUADRANTE = {
  'Estrela': 'estrela',
  'Cavalo de Batalha': 'interrogacao',
  'Quebra-Cabeça': 'vaca',
  'Abacaxi': 'abacaxi',
};

// Cor da margem pela MESMA régua da classificação e do texto (mediana dos seus
// produtos). Antes: verde fixo a partir de 40% ao lado de "a margem de 48% é baixa".
function getMarginColor(margin, medianaMargem) {
  const nivel = nivelMargemBCG(margin, medianaMargem);
  if (nivel === 'alta') return colors.success;
  if (nivel === 'baixa') return '#D4A017';
  return colors.error;
}

// "agosto de 2026" → "Agosto de 2026" — só a 1ª letra maiúscula. Usar
// textTransform:'capitalize' no CSS maiuscula TODA palavra, incluindo "de"
// ("Agosto De 2026", errado em PT-BR).
function capitalizeFirst(str) {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export default function MatrizBCGScreen({ navigation }) {
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  const [produtos, setProdutos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [vendasMap, setVendasMap] = useState({});
  const [prevVendasMap, setPrevVendasMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [showVendas, setShowVendas] = useState(false);
  // Tour desktop v6 (074): ao abrir "Vendas de <mês>" a página pulava para o
  // fim e a pessoa não via a seção que abriu. No navegador, leva a seção para
  // o topo da área visível logo depois de abrir.
  const vendasSecaoRef = useRef(null);
  // Passada final web 1.0.1 (prints 065/104): sem vendas no mês a seção já
  // abre sozinha e a rolagem escondia o mês e a Precí. Só rola quando a
  // pessoa toca para abrir.
  const abriuVendasNoToque = useRef(false);
  const abrirVendasNoToque = () => { abriuVendasNoToque.current = true; setShowVendas(true); };
  useEffect(() => {
    if (!showVendas || Platform.OS !== 'web' || !abriuVendasNoToque.current) return undefined;
    abriuVendasNoToque.current = false;
    const t = setTimeout(() => {
      try { vendasSecaoRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); } catch (_) { /* sem DOM */ }
    }, 120);
    return () => clearTimeout(t);
  }, [showVendas]);
  const [needsUpdate, setNeedsUpdate] = useState(false);
  const [carriedFrom, setCarriedFrom] = useState(null); // rótulo do mês de onde as unidades foram puxadas na virada, ou null
  const [filterClass, setFilterClass] = usePersistedState('bcg.filterClass', null);
  const [sortBy, setSortBy] = usePersistedState('bcg.sortBy', 'classificacao');
  const [sortDir, setSortDir] = usePersistedState('bcg.sortDir', 'asc');
  const [searchText, setSearchText] = useState('');
  const [quadranteModal, setQuadranteModal] = useState(null); // chave do BCGQuadranteModal ou null
  // Rodada 6 (H33): importar vendas por planilha, PDF ou foto.
  const [showImportar, setShowImportar] = useState(false);
  const [preenchidos, setPreenchidos] = useState(0);
  // Tour v5 (282): texto digitado por produto ("5," sobrevive à digitação) e
  // refs dos campos para o "próximo" do teclado pular de linha em linha.
  const [textoVendas, setTextoVendas] = useState({});
  const camposVenda = useRef({});
  // Tour v5 (285): produto tocado → folha com a ação sugerida pela Precí.
  const [acaoItem, setAcaoItem] = useState(null);
  const { isDesktop, isMobile } = useResponsiveLayout();
  // Planos: o ranking inteiro aparece pra quem está no Grátis (com as vendas da
  // própria conta). Só a ação — abrir o produto a partir do ranking — é Pro.
  const { hasFeature } = usePlan();
  const [upgradeModal, setUpgradeModal] = useState(null);
  // Sessão auditoria 09/09 — bug fix: era 1 timer COMPARTILHADO por todos os produtos.
  // Editar produto A e depois produto B antes de 800ms cancelava o save de A → ao
  // clicar "Atualizar análise" o valor de A nunca chegava no banco. Agora é 1 timer
  // por produto (dict prodId → timeoutId) e handleSairVendas faz flush de todos.
  const saveTimers = useRef({});

  // Date strings memoizados.
  // Sessão 28.49: BCG é SEMPRE sobre o mês ANTERIOR (mais estável; mês corrente
  // ainda não fechou e distorce ranking). User pediu pra UI deixar isso explícito.
  // - `currentMonth` agora contém o MÊS ANTERIOR (ex.: hoje maio → abril)
  // - `monthName` é "abril de 2026"
  // - `prevMonthStr` agora é DOIS MESES atrás (usado só pro comparativo "antes")
  // - `prevMonthName` é "março"
  // Sessão 25/06: mês NAVEGÁVEL (seletor + histórico). `currentMonth` virou STATE
  // (default = último mês fechado = mês anterior). `maxMonth` é o teto (não navega
  // pro futuro além do último fechado). monthName/prevMonth derivam do selecionado.
  const maxMonth = useMemo(() => {
    const r = new Date(); r.setMonth(r.getMonth() - 1);
    return r.toISOString().slice(0, 7);
  }, []);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const r = new Date(); r.setMonth(r.getMonth() - 1);
    return r.toISOString().slice(0, 7);
  });
  const { monthName, mesCurto, prevMonthStr, prevMonthName } = useMemo(() => {
    const d = new Date(currentMonth + '-01T12:00:00');
    const prev = new Date(d); prev.setMonth(prev.getMonth() - 1);
    return {
      monthName: d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
      mesCurto: d.toLocaleDateString('pt-BR', { month: 'long' }),
      prevMonthStr: prev.toISOString().slice(0, 7),
      prevMonthName: prev.toLocaleDateString('pt-BR', { month: 'long' }),
    };
  }, [currentMonth]);
  function changeMonth(delta) {
    const d = new Date(currentMonth + '-01T12:00:00');
    d.setMonth(d.getMonth() + delta);
    const next = d.toISOString().slice(0, 7);
    if (next > maxMonth) return; // não navega pro futuro além do último mês fechado
    setCurrentMonth(next);
  }

  useFocusEffect(useCallback(() => { loadData(); }, [currentMonth]));

  async function saveVenda(prodId, qty) {
    // Sessão 28.47 — bug #5: combos têm prodId negativo (sentinel) e não
    // podem ir pra `vendas` (FK constraint produtos.id). Roteamos pra tabela
    // dedicada `vendas_combos`.
    // Auditoria Play 12/2026: antes apagava e depois inseria — se o INSERT
    // falhasse, o número antigo sumia (nos combos o erro era engolido). Agora
    // atualiza a linha que já existe (ou insere) e só então apaga duplicadas.
    const ehCombo = prodId < 0;
    const tabela = ehCombo ? 'vendas_combos' : 'vendas';
    const coluna = ehCombo ? 'combo_id' : 'produto_id';
    const id = ehCombo ? -prodId : prodId;
    try {
      const db = await getDatabase();
      const existentes = rowsOrThrow(await db.getAllAsync(
        `SELECT id FROM ${tabela} WHERE ${coluna} = ? AND data = ?`, [id, currentMonth]));
      const plano = planoSalvarVenda(existentes, qty);
      if (plano.tipo === 'update') {
        await db.runAsync(`UPDATE ${tabela} SET quantidade = ? WHERE id = ?`, [qty, plano.id]);
        for (const velho of plano.apagarIds) {
          await db.runAsync(`DELETE FROM ${tabela} WHERE id = ?`, [velho]);
        }
      } else if (plano.tipo === 'insert') {
        await db.runAsync(`INSERT INTO ${tabela} (${coluna}, data, quantidade) VALUES (?,?,?)`, [id, currentMonth, qty]);
      } else if (plano.tipo === 'delete') {
        await db.runAsync(`DELETE FROM ${tabela} WHERE ${coluna} = ? AND data = ?`, [id, currentMonth]);
      }
    } catch (e) {
      console.warn('[BCG.saveVenda]', e);
      const nome = (produtos.find((p) => p.id === prodId) || {}).nome;
      Alert.alert(
        'Venda não salva',
        `Não foi possível salvar a venda${nome ? ` de ${nome}` : ''}. Confira a internet e digite o número de novo.`
      );
      return;
    }
    // Sessão 28.27 BUG FIX: NÃO reclassifica enquanto o user está em modo "Vendas".
    // Antes (28.17): salvava → loadData() rodava → matriz re-renderizava → form
    // colapsava → user tinha que clicar em "Vendas" de novo a cada produto.
    // Agora: persiste a venda, mas só reclassifica DEPOIS que o user fecha
    // o modo Vendas (handleSairVendas). O state local (vendasMap) já reflete
    // a digitação imediata, então UX continua responsiva.
    if (!showVendas) {
      try { await loadData(); } catch {}
    }
  }

  function handleVendaChange(prodId, value) {
    // Tour v5: parse PT-BR ("5", "5,5", "1.000,5"); o texto fica como digitado.
    const texto = String(value).replace(/[^0-9.,]/g, '');
    setTextoVendas(prev => ({ ...prev, [prodId]: texto }));
    agendarVenda(prodId, Math.max(0, parseDecimalBROrZero(texto)));
  }

  function agendarVenda(prodId, qty) {
    setVendasMap(prev => ({ ...prev, [prodId]: qty }));
    if (saveTimers.current[prodId]) clearTimeout(saveTimers.current[prodId]);
    saveTimers.current[prodId] = setTimeout(() => {
      delete saveTimers.current[prodId];
      saveVenda(prodId, qty);
    }, 800);
  }

  // Rodada 6 (H33): quantidades vindas da importação entram como se tivessem
  // sido digitadas (mesmo salvamento por produto); o que não veio fica como está.
  function aplicarVendasImportadas(mapa) {
    const chaves = Object.keys(mapa || {});
    // Número já vem limpo da importação: não passa pelo parse do texto.
    chaves.forEach((k) => agendarVenda(Number(k), Math.max(0, Number(mapa[k]) || 0)));
    setTextoVendas((prev) => {
      const novo = { ...prev };
      chaves.forEach((k) => { delete novo[k]; });
      return novo;
    });
    setPreenchidos(chaves.length);
  }

  // Sessão 28.27: chamado quando user sai do modo Vendas → faz a reclassificação
  // pendente UMA vez (em vez de a cada venda).
  async function handleSairVendas() {
    setShowVendas(false);
    setPreenchidos(0);
    // Flush de TODOS os saves pendentes (1 por produto) antes de recarregar —
    // sem isso, loadData() sobrescreve vendasMap com o valor antigo do banco.
    const pendingIds = Object.keys(saveTimers.current);
    pendingIds.forEach((id) => clearTimeout(saveTimers.current[id]));
    saveTimers.current = {};
    try {
      await Promise.all(pendingIds.map((id) => saveVenda(Number(id), vendasMap[id] || 0)));
    } catch {}
    try { await loadData(); } catch {}
  }

  async function loadData() {
    setLoading(true);
    setLoadError(null);
    try {
      const db = await getDatabase();
      const [prods, allIngs, allPreps, allEmbs, vendas, prevVendas, cats, comboRows, comboItensRows, vendasCombos, prevVendasCombos] = await Promise.all([
        db.getAllAsync('SELECT * FROM produtos ORDER BY nome'),
        db.getAllAsync('SELECT pi.produto_id, pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id'),
        db.getAllAsync('SELECT pp.produto_id, pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id'),
        db.getAllAsync('SELECT pe.produto_id, pe.quantidade_utilizada, em.preco_unitario FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id'),
        // Sessão 28.44 — security: placeholder ao invés de interpolar string em SQL
        db.getAllAsync('SELECT * FROM vendas WHERE data = ?', [currentMonth]),
        db.getAllAsync('SELECT * FROM vendas WHERE data = ?', [prevMonthStr]),
        db.getAllAsync('SELECT * FROM categorias_produtos ORDER BY nome'),
        db.getAllAsync('SELECT * FROM delivery_combos ORDER BY nome'),
        db.getAllAsync('SELECT * FROM delivery_combo_itens'),
        // Sessão 28.47 — bug #5: vendas de combos vêm de tabela dedicada
        db.getAllAsync('SELECT * FROM vendas_combos WHERE data = ?', [currentMonth]).catch(() => []),
        db.getAllAsync('SELECT * FROM vendas_combos WHERE data = ?', [prevMonthStr]).catch(() => []),
      ]);
      // Auditoria 2026-09-09 [B3]: catálogos pra custear itens de combo que NÃO
      // são produto (embalagem / insumo / receita base / produto delivery / adicional).
      // Antes qualquer item caía em prodCostMap[item_id] → embalagem id 3 herdava
      // o custo do produto id 3. Tabelas opcionais (schema legado) → [].
      const [embRows, mpRows, prepRows, dpRows, dpItensRows, addRows] = await Promise.all([
        db.getAllAsync('SELECT id, preco_unitario FROM embalagens').catch(() => []),
        db.getAllAsync('SELECT id, preco_por_kg, unidade_medida FROM materias_primas').catch(() => []),
        db.getAllAsync('SELECT id, custo_por_kg, unidade_medida FROM preparos').catch(() => []),
        db.getAllAsync('SELECT * FROM delivery_produtos').catch(() => []),
        db.getAllAsync('SELECT * FROM delivery_produto_itens').catch(() => []),
        db.getAllAsync('SELECT id, custo FROM delivery_adicionais').catch(() => []),
      ]);
      // Tour 14: lucro de cada venda (depois de contas, taxas e perdas), o
      // mesmo % do resto do app, para o rótulo de acessibilidade do cartão
      // (antes dizia "margem 81%", a margem bruta que o cartão nem mostra).
      const [cfgRows, fixasRows, varRows, fatRows] = await Promise.all([
        db.getAllAsync('SELECT * FROM configuracao').catch(() => []),
        db.getAllAsync('SELECT * FROM despesas_fixas').catch(() => []),
        db.getAllAsync('SELECT * FROM despesas_variaveis').catch(() => []),
        db.getAllAsync('SELECT * FROM faturamento_mensal').catch(() => []),
      ]);
      const lista = (r) => (Array.isArray(r) && !isDbErrorResult(r) ? r : []);
      const pricingConfig = buildPricingConfig({ cfgs: lista(cfgRows), fixas: lista(fixasRows), vars: lista(varRows), fat: lista(fatRows) });
      const margemVendaDe = (preco, custo) => (preco > 0 ? calcLucroVendaConfig(preco, custo, pricingConfig).margem : null);
      setCategorias(cats || []);

      const ingsByProd = {}, prepsByProd = {}, embsByProd = {};
      (allIngs || []).forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
      (allPreps || []).forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });
      (allEmbs || []).forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });

      const vMap = {};
      (vendas || []).forEach(v => { vMap[v.produto_id] = safeNum(v.quantidade); });
      // Sessão 28.47 — bug #5: combos têm key negativa (-combo_id) no vMap
      (vendasCombos || []).forEach(v => { vMap[-v.combo_id] = safeNum(v.quantidade); });

      const hasCurrentMonth = (vendas && vendas.length > 0) || (vendasCombos && vendasCombos.length > 0);

      // VIRADA DE MÊS (carry-forward): se o mês de referência ainda não tem vendas
      // lançadas, PUXA as unidades do último mês que tem dados, em vez de zerar a
      // matriz toda. A cliente só ajusta o que mudou. NÃO persiste (fica só no vMap
      // em memória até ela salvar em "Vendas"); o rótulo deixa claro que é o mês
      // anterior. Resolve o "não joga as unidades por mês" na virada.
      let carriedMonth = null;
      if (!hasCurrentMonth && currentMonth === maxMonth) {
        try {
          const lastV = await db.getFirstAsync('SELECT data FROM vendas WHERE data < ? ORDER BY data DESC LIMIT 1', [currentMonth]);
          const lastVC = await db.getFirstAsync('SELECT data FROM vendas_combos WHERE data < ? ORDER BY data DESC LIMIT 1', [currentMonth]).catch(() => null);
          const cand = [lastV && lastV.data, lastVC && lastVC.data].filter(Boolean).sort().pop();
          if (cand) {
            const [cv, cvc] = await Promise.all([
              db.getAllAsync('SELECT * FROM vendas WHERE data = ?', [cand]),
              db.getAllAsync('SELECT * FROM vendas_combos WHERE data = ?', [cand]).catch(() => []),
            ]);
            (cv || []).forEach(v => { vMap[v.produto_id] = safeNum(v.quantidade); });
            (cvc || []).forEach(v => { vMap[-v.combo_id] = safeNum(v.quantidade); });
            carriedMonth = new Date(cand + '-01T12:00:00').toLocaleDateString('pt-BR', { month: 'long' });
          }
        } catch (e) { if (typeof console !== 'undefined') console.warn('[BCG.carryForward]', e); }
      }
      setVendasMap(vMap);
      setTextoVendas({});
      setCarriedFrom(carriedMonth);

      const pvMap = {};
      (prevVendas || []).forEach(v => { pvMap[v.produto_id] = safeNum(v.quantidade); });
      (prevVendasCombos || []).forEach(v => { pvMap[-v.combo_id] = safeNum(v.quantidade); });
      setPrevVendasMap(pvMap);

      // Ainda precisa atualizar (o mês de referência não foi salvo), mas com carry
      // NÃO forçamos o modo Vendas — mostramos a matriz (não zerada) + o aviso.
      setNeedsUpdate(!hasCurrentMonth);
      setShowVendas(!hasCurrentMonth && !carriedMonth);

      const result = [];
      for (const p of prods) {
        const ings = ingsByProd[p.id] || [];
        const custoIng = ings.reduce((a, i) => a + safeNum(calcCustoIngrediente(safeNum(i.preco_por_kg), i.quantidade_utilizada, i.unidade_medida, i.unidade_medida)), 0);
        const preps = prepsByProd[p.id] || [];
        const custoPr = preps.reduce((a, pp) => a + safeNum(calcCustoPreparo(safeNum(pp.custo_por_kg), pp.quantidade_utilizada, pp.unidade_medida || 'g')), 0);
        const embs = embsByProd[p.id] || [];
        const custoEmb = embs.reduce((a, e) => a + safeNum(e.preco_unitario) * safeNum(e.quantidade_utilizada), 0);
        const divisor = getDivisorRendimento(p);
        const custoUnitario = divisor > 0 ? safeNum((custoIng + custoPr + custoEmb) / divisor) : 0;
        const precoVenda = safeNum(p.preco_venda);
        const margemPerc = precoVenda > 0 ? safeNum(((precoVenda - custoUnitario) / precoVenda) * 100) : 0;
        // `qtdVendida` = mês de referência (mês anterior já fechado), o mesmo que
        // o usuário digita/vê e que a classificação usa. `currentMonth` já é o
        // mês anterior (ver memo de datas no topo), então é estável p/ ranking.
        const qtdVendida = safeNum(vMap[p.id]);
        result.push({ ...p, custoUnitario, margemPerc, margemVenda: margemVendaDe(precoVenda, custoUnitario), precoVenda, qtdVendida, isCombo: false });
      }

      // Add combos — custo pela mesma conta dos Relatórios (utils/combosCusto,
      // rodada 6): item de combo resolvido pelo TIPO (unidade nativa), igual às
      // telas de Combos e Delivery.
      const custosCombos = custosDosCombos({
        produtos: result, combos: comboRows, comboItens: comboItensRows,
        embalagens: embRows, materias: mpRows, preparos: prepRows,
        deliveryProdutos: dpRows, deliveryProdutoItens: dpItensRows, adicionais: addRows,
      });
      for (const { combo: c, custoUnitario, precoVenda } of custosCombos) {
        if (precoVenda <= 0) continue;
        const margemPerc = safeNum(((precoVenda - custoUnitario) / precoVenda) * 100);
        // Use negative ID for combo vendas to avoid collision with product IDs
        const comboVendaKey = -c.id;
        const qtdVendida = safeNum(vMap[comboVendaKey]);
        result.push({
          ...c, id: comboVendaKey, nome: c.nome + ' (Combo)', custoUnitario, margemPerc, margemVenda: margemVendaDe(precoVenda, custoUnitario),
          precoVenda, qtdVendida, isCombo: true, comboId: c.id,
        });
      }

      // Classificação BCG (margem x vendas via mediana) extraída para util puro
      // testável (src/utils/bcgClassify.js). FIX sessão atual: classifica por
      // `qtdVendida` (mês de referência que o usuário digita/vê) — antes lia o
      // mês -2 (`qtdVendidaRanking`) e ignorava as vendas recém-cadastradas.
      setProdutos(suavizarRankingBCG(classificarMatrizBCG(result)));
    } catch (e) {
      console.error('[MatrizBCG.loadData]', e);
      setLoadError('Não foi possível carregar a análise. Verifique seus dados e tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  function navigateToProduto(item) {
    setAcaoItem(null);
    if (!hasFeature('ranking_bcg')) {
      setUpgradeModal({
        requiredPlan: 'pro',
        title: 'Ranking de produtos é um recurso Pro',
        message: 'Ver o ranking é grátis. Para abrir e ajustar cada produto a partir dele, assine:',
        highlights: ['Ranking de produtos', 'Delivery, Lista de compras, Relatórios e PDF'],
      });
      return;
    }
    if (item.isCombo) {
      // Combos: navega para o Delivery Hub (que tem acesso aos combos)
      navigation.navigate('DeliveryHub');
    } else if (item.id > 0) {
      // Sessão 28.49: abre o EntityCreateModal popup novo (mesma rota usada
      // por RelatorioInsumos, etc). Antes navegava pra BCGProdutoForm — tela
      // antiga full-screen. Padrão `openProductEdit` é detectado pelo
      // ProdutosListScreen.useFocusEffect e reabre o modal de edição.
      // Rodada 2 Android: ir para a aba Produtos fazia o voltar cair na lista
      // de produtos. Agora a ficha abre por cima do Ranking (BCGProdutoForm
      // existe nas duas pilhas que têm o Ranking) e o voltar retorna a ele.
      navigation.navigate('BCGProdutoForm', { id: item.id, returnTo: 'MatrizBCG' });
    }
  }

  const medianaMargem = useMemo(() => medianaMargemBCG(produtos), [produtos]);

  // Sort & filter logic
  const sortedProducts = useMemo(() => {
    let filtered = produtos.filter(p => p.precoVenda > 0);
    if (filterClass) {
      filtered = filtered.filter(p => classeExibidaBCG(p) === filterClass);
    }
    if (searchText.trim()) {
      const term = searchText.toLowerCase().trim();
      filtered = filtered.filter(p => p.nome.toLowerCase().includes(term));
    }
    const classOrder = { 'Estrela': 0, 'Cavalo de Batalha': 1, 'Quebra-Cabeça': 2, 'Abacaxi': 3, [ACOMPANHAR]: 4, [SEM_VENDAS]: 5 };
    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'nome') cmp = (a.nome || '').localeCompare(b.nome || '');
      else if (sortBy === 'margem') cmp = lucroPercExibidoBCG(a) - lucroPercExibidoBCG(b);
      else if (sortBy === 'vendas') cmp = a.qtdVendida - b.qtdVendida;
      else if (sortBy === 'classificacao') cmp = (classOrder[classeExibidaBCG(a)] ?? 6) - (classOrder[classeExibidaBCG(b)] ?? 6);
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return filtered;
  }, [produtos, searchText, sortBy, sortDir, filterClass]);

  function handleSort(col) {
    if (sortBy === col) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(col);
      setSortDir(col === 'nome' || col === 'classificacao' ? 'asc' : 'desc');
    }
  }

  // Count by classification
  const counts = useMemo(() => {
    return contarClassesBCG(produtos);
  }, [produtos]);

  const vendasProducts = useMemo(() => produtos.filter(p => p.precoVenda > 0), [produtos]);


  const vendasByCategory = useMemo(() => {
    const prods = produtos.filter(p => p.precoVenda > 0);
    const catMap = {};
    categorias.forEach(c => { catMap[c.id] = c.nome; });

    const groups = {};
    prods.forEach(p => {
      const catName = p.isCombo ? 'Combos' : (catMap[p.categoria_id] || 'Sem categoria');
      if (!groups[catName]) groups[catName] = [];
      groups[catName].push(p);
    });

    // Sort category names, but put "Sem categoria" last and "Combos Delivery" before it
    const sortedKeys = Object.keys(groups).sort((a, b) => {
      if (a === 'Sem categoria') return 1;
      if (b === 'Sem categoria') return -1;
      if (a === 'Combos') return 1;
      if (b === 'Combos') return -1;
      return a.localeCompare(b);
    });

    return sortedKeys.map((catName, idx) => ({
      catName,
      color: corDaCategoria(catName),
      products: groups[catName],
    }));
  }, [produtos, categorias]);

  // Ordem dos campos de venda na tela (o "próximo" do teclado segue esta ordem).
  const idsVenda = useMemo(() => vendasByCategory.flatMap((g) => g.products.map((p) => p.id)), [vendasByCategory]);
  const textoDaVenda = (id) => (textoVendas[id] != null
    ? textoVendas[id]
    : (vendasMap[id] ? String(vendasMap[id]).replace('.', ',') : ''));

  // Tour v5: a única Precí da tela. Fala conforme o momento.
  const falaTopo = loading ? null : falaTopoRanking({
    vazio: produtos.length === 0,
    editando: showVendas,
    faltaMes: needsUpdate,
    puxadoDe: carriedFrom,
    temPrejuizo: produtos.some((p) => p.prejuizo),
    mes: mesCurto,
    preenchidos,
  });

  function renderSortIcon(col) {
    if (sortBy !== col) return null;
    return <Icon name={sortDir === 'asc' ? 'chevron-up' : 'chevron-down'} size={12} color={colors.primary} style={{ marginLeft: 2 }} />;
  }

  return (
    // Auditoria Play 12/2026: no app instalado o teclado cobria os campos de vendas.
    <TelaComTeclado>
    <View style={{ flex: 1 }}>
    <ScrollView
      ref={rolagem.ref}
      style={styles.container}
      contentContainerStyle={[styles.content, isDesktop && { maxWidth: 1200, alignSelf: 'center', width: '100%' }]}
      keyboardShouldPersistTaps={TOQUES_COM_TECLADO}
      {...rolagem.props()}
    >
      <ProPreviewBanner
        feature="ranking_bcg"
        tela="Ranking de produtos"
        acao="abrir e ajustar cada produto a partir do ranking"
        style={{ marginHorizontal: 0, marginTop: 0, marginBottom: spacing.sm }}
      />

      {!loading && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginBottom: 14 }}>
          <TouchableOpacity onPress={() => changeMonth(-1)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ padding: 6 }} accessibilityLabel="Mês anterior">
            <Icon name="chevron-left" size={22} color={colors.primary} />
          </TouchableOpacity>
          <View style={{ alignItems: 'center', minWidth: 150 }}>
            <Text style={{ fontSize: 15, fontFamily: fontFamily.bold, color: colors.text }}>{capitalizeFirst(monthName)}</Text>
            {currentMonth === maxMonth && (
              <Text style={{ fontSize: 11, fontFamily: fontFamily.regular, color: colors.textSecondary }}>mês da análise</Text>
            )}
          </View>
          <TouchableOpacity onPress={() => changeMonth(1)} disabled={currentMonth >= maxMonth} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ padding: 6, opacity: currentMonth >= maxMonth ? 0.3 : 1 }} accessibilityLabel="Próximo mês">
            <Icon name="chevron-right" size={22} color={colors.primary} />
          </TouchableOpacity>
        </View>
      )}

      {loadError ? (
        <View style={styles.errorBanner}>
          <Icon name="alert-octagon" size={16} color={colors.error} />
          <Text style={styles.errorBannerText}>{loadError}</Text>
          <TouchableOpacity style={styles.errorBannerBtn} onPress={loadData} activeOpacity={0.7}>
            <Text style={styles.errorBannerBtnText}>Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Tour v5: o texto cinza e o "?" viraram a Precí falando (uma só na tela). */}
      {/* Tour v6 (334): ranking vazio ganha a ação, a Precí leva a cadastrar. */}
      {falaTopo ? (
        <PreciDica
          texto={falaTopo.texto}
          reacao={falaTopo.reacao}
          style={styles.preciTopo}
        />
      ) : null}
      {/* Tour v6 (B5): conta vazia, "Cadastrar produto" é botão (era link no balão). */}
      {!loading && !loadError && produtos.length === 0 ? (
        <Botao
          texto="Cadastrar produto"
          icone="plus"
          onPress={() => navigation.navigate('Produtos', { screen: 'ProdutosList', params: { openNovoProduto: true } })}
          style={{ alignSelf: 'center', marginTop: spacing.xs, marginBottom: spacing.md }}
        />
      ) : null}

      {/* Sales CTA - always visible when not editing */}
      {!showVendas && !loading && produtos.length > 0 && (
        <TouchableOpacity
          style={[styles.vendasCta, needsUpdate && styles.vendasCtaAviso]}
          activeOpacity={0.7}
          onPress={abrirVendasNoToque}
          accessibilityRole="button"
        >
          <Icon name={needsUpdate ? 'alert-circle' : 'edit-2'} size={18} color={needsUpdate ? colors.warning : colors.primary} />
          <Text style={styles.vendasCtaTexto} numberOfLines={1}>
            {needsUpdate ? `Anotar as vendas de ${mesCurto}` : `Mudar as vendas de ${mesCurto}`}
          </Text>
          <Icon name="chevron-right" size={18} color={needsUpdate ? colors.warning : colors.primary} />
        </TouchableOpacity>
      )}

      {/* Step 2: Sales input (collapsible). Tour v5 (282): lista densa, uma
          linha por produto, e o "próximo" do teclado pula para a linha de baixo. */}
      {/* Tour v6 (338): sem produto com preço, importar/atualizar não fazem nada. */}
      {showVendas && !loading && vendasProducts.length > 0 && (
        <View ref={vendasSecaoRef} style={styles.vendasSection}>
          <View style={styles.vendasHeaderRow}>
            <Text style={styles.vendasTitle} numberOfLines={1}>Vendas de {mesCurto}</Text>
            <TouchableOpacity
              onPress={handleSairVendas}
              style={styles.collapseBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Fechar a lista de vendas e atualizar a análise"
            >
              <Icon name="chevron-up" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Rodada 6 (H33) + Tour v5 (282): importar do sistema (PDF/Excel) ou foto, a IA preenche. */}
          <TouchableOpacity
            style={styles.importarBtn}
            onPress={() => { setPreenchidos(0); setShowImportar(true); }}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Importar vendas do seu sistema: PDF, Excel ou foto"
          >
            <Icon name="upload" size={18} color="#fff" />
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.importarBtnText} numberOfLines={1}>Importar vendas do seu sistema</Text>
              <Text style={styles.importarBtnSub} numberOfLines={1}>PDF, Excel ou foto</Text>
            </View>
          </TouchableOpacity>

          {vendasByCategory.map((group) => (
            <View key={group.catName} style={[styles.vendasGrupo, isDesktop && styles.vendasGridDesktop]}>
              {vendasByCategory.length > 1 && (
                <View style={[styles.vendasCatHeader, isDesktop && { width: '100%' }]}>
                  <View style={[styles.vendasCatDot, { backgroundColor: group.color }]} />
                  <Text style={styles.vendasCatName} numberOfLines={1}>{group.catName}</Text>
                </View>
              )}
              {group.products.map((p) => {
                const prevQty = prevVendasMap[p.id] || 0;
                const proximo = proximoCampo(idsVenda, p.id);
                return (
                  <View key={p.id} style={[styles.vendasCard, isDesktop && styles.vendasCardDesktop]}>
                    <Text style={styles.vendasCardName} numberOfLines={1}>{p.nome}</Text>
                    {prevQty > 0 && (
                      <Text style={styles.vendasCardPrev} numberOfLines={1}>
                        {prevMonthName.slice(0, 3)}: {prevQty}
                      </Text>
                    )}
                    <TextInput
                      ref={(r) => { if (r) camposVenda.current[p.id] = r; else delete camposVenda.current[p.id]; }}
                      style={[styles.vendaInput, Platform.OS === 'web' && { outlineStyle: 'none' }]}
                      value={textoDaVenda(p.id)}
                      onChangeText={(v) => handleVendaChange(p.id, aceitarDigitacaoQuantidade(textoDaVenda(p.id), v))}
                      // iOS: o teclado numérico não tem tecla "próximo".
                      keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
                      returnKeyType={proximo != null ? 'next' : 'done'}
                      blurOnSubmit={proximo == null}
                      onSubmitEditing={() => { if (proximo != null && camposVenda.current[proximo]) camposVenda.current[proximo].focus(); }}
                      {...selecionarTudoAoFocarProps(Platform.OS)}
                      placeholder={prevQty > 0 ? String(prevQty) : '0'}
                      placeholderTextColor={colors.placeholder}
                      accessibilityLabel={`Unidades de ${p.nome} vendidas`}
                    />
                  </View>
                );
              })}
            </View>
          ))}

          <TouchableOpacity
            style={styles.updateBtn}
            activeOpacity={0.7}
            onPress={handleSairVendas}
          >
            <Icon name="refresh-cw" size={14} color="#fff" />
            <Text style={styles.updateBtnText}>Atualizar análise</Text>
          </TouchableOpacity>
        </View>
      )}

      <RankingImportarVendas
        visible={showImportar}
        onClose={() => setShowImportar(false)}
        itens={vendasProducts.map((p) => ({ chave: p.id, nome: p.nome, isCombo: !!p.isCombo }))}
        onPreencher={aplicarVendasImportadas}
        mesNome={capitalizeFirst(monthName)}
      />

      {loading ? (
        <View style={styles.emptyState}>
          <Loader message="Classificando seu cardápio..." />
        </View>
      ) : produtos.length === 0 ? null /* a Precí do topo explica */ : (
        <>
          {/* Rodada 4 (B81): os 5 contadores coloridos lado a lado viraram uma
              lista simples, com nome do grupo e quantidade. Tocar filtra. */}
          <View style={styles.summaryList}>
            {[...CLASSIFICATION_ORDER, ...(counts[ACOMPANHAR] > 0 ? [ACOMPANHAR] : []), ...(counts[SEM_VENDAS] > 0 ? [SEM_VENDAS] : [])].map((key, i) => {
              const cfg = CLASSIFICATIONS[key];
              const isActive = filterClass === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.summaryItem, i > 0 && styles.summaryItemBorda, isActive && { backgroundColor: cfg.bg }]}
                  activeOpacity={0.7}
                  onPress={() => setFilterClass(isActive ? null : key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${cfg.label}: ${contagem(counts[key], 'produto')}. ${isActive ? 'Filtro ativo, toque para limpar' : 'Toque para filtrar'}`}
                >
                  <Icon name={cfg.icon} size={16} color={cfg.color} />
                  <Text style={styles.summaryItemLabel} numberOfLines={1}>{cfg.label}</Text>
                  <Text style={[styles.summaryItemCount, { color: counts[key] > 0 ? cfg.color : colors.textSecondary }]}>{counts[key]}</Text>
                  {isActive ? <Icon name="x" size={14} color={colors.textSecondary} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Edit vendas toggle moved to header */}

          {/* Step 4: Product table */}
          <View style={styles.tableCard}>
            <Text style={styles.tableTitle}>Classificação dos produtos</Text>

            {/* Search bar */}
            <View style={styles.searchRow}>
              <Icon name="search" size={14} color={colors.textSecondary} />
              <TextInput
                style={[styles.searchInput, Platform.OS === 'web' && { outlineStyle: 'none' }]}
                placeholder="Buscar produto..."
                placeholderTextColor={colors.placeholder}
                value={searchText}
                onChangeText={setSearchText}
              />
              {searchText.length > 0 && (
                <TouchableOpacity hitSlop={hitSlopPara(14)} onPress={() => setSearchText('')} activeOpacity={0.7}>
                  <Icon name="x" size={14} color={colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>

            {/* Sort selector — mobile vê dropdown-style; desktop usa table header */}
            {isMobile ? (
              // Tour 10 (H36b): com fonte grande o chip "Nome" caía sozinho na
              // 2ª linha; agora a fileira rola para o lado.
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.mobileSortScroll}
                contentContainerStyle={styles.mobileSortRow}
              >
                <Text style={styles.mobileSortLabel}>Ordenar:</Text>
                {[
                  { key: 'classificacao', label: 'Grupo' },
                  { key: 'margem', label: 'Lucro' },
                  { key: 'vendas', label: 'Vendas' },
                  { key: 'nome', label: 'Nome' },
                ].map(opt => {
                  const active = sortBy === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.mobileSortChip, active && styles.mobileSortChipActive]}
                      onPress={() => handleSort(opt.key)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`Ordenar por ${opt.label}${active ? ` (${sortDir === 'asc' ? 'crescente' : 'decrescente'})` : ''}`}
                    >
                      <Text style={[styles.mobileSortChipText, active && styles.mobileSortChipTextActive]}>
                        {opt.label}
                      </Text>
                      {active && (
                        <Icon
                          name={sortDir === 'asc' ? 'chevron-up' : 'chevron-down'}
                          size={12}
                          color="#fff"
                          style={{ marginLeft: 2 }}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.tableHeaderRow}>
                <TouchableOpacity style={[styles.tableHeaderCell, { flex: 2 }]} onPress={() => handleSort('nome')} activeOpacity={0.7}>
                  <Text style={styles.tableHeaderText}>Produto</Text>
                  {renderSortIcon('nome')}
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tableHeaderCell, { flex: 1, justifyContent: 'center' }]} onPress={() => handleSort('margem')} activeOpacity={0.7}>
                  {/* Tour v6 (076): lucro de cada venda (depois de contas, taxas e perdas),
                      o mesmo % do resto do app; antes era a sobra bruta. */}
                  <Text style={styles.tableHeaderText}>Lucro</Text>
                  {renderSortIcon('margem')}
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tableHeaderCell, { flex: 1, justifyContent: 'center' }]} onPress={() => handleSort('vendas')} activeOpacity={0.7}>
                  <Text style={styles.tableHeaderText}>Vendas</Text>
                  {renderSortIcon('vendas')}
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tableHeaderCell, { flex: 1.3, justifyContent: 'center' }]} onPress={() => handleSort('classificacao')} activeOpacity={0.7}>
                  <Text style={styles.tableHeaderText}>Grupo</Text>
                  {renderSortIcon('classificacao')}
                </TouchableOpacity>
                <View style={{ flex: 1.1 }} />
              </View>
            )}

            {/* Rows / Cards */}
            {sortedProducts.length === 0 ? (
              <View style={styles.noResultsRow}>
                <Text style={styles.noResultsText}>Nenhum produto encontrado</Text>
              </View>
            ) : isMobile ? (
              /* Tour v5 (285): linha enxuta e tocável; a ação sugerida abre na folha da Precí. */
              <View style={styles.cardList}>
                {sortedProducts.map((p, idx) => {
                  const cfg = cfgDe(p);
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.card, idx > 0 && styles.cardBorda]}
                      activeOpacity={0.7}
                      onPress={() => setAcaoItem(p)}
                      accessibilityRole="button"
                      accessibilityLabel={`${rotuloA11yRanking(p, cfg.label, contagem(p.qtdVendida, 'venda no mês', 'vendas no mês'))}. Toque para ver o que fazer`}
                    >
                      <View style={[styles.cardIcone, { backgroundColor: cfg.border + '1F' }]}>
                        <Icon name={cfg.icon} size={16} color={cfg.color} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.cardHeader}>
                          <Text style={styles.cardTitle} numberOfLines={1}>{p.nome}</Text>
                          {p.isCombo && (
                            <View style={styles.kit}>
                              <Text style={styles.kitTexto}>KIT</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.cardSub} numberOfLines={1}>
                          <Text style={{ color: cfg.color, fontFamily: fontFamily.semiBold }}>{cfg.label}</Text>
                          {`  ·  ${p.qtdVendida} un  ·  ${formatCurrency(p.precoVenda)}`}
                        </Text>
                      </View>
                      <Text style={styles.verAcao} numberOfLines={1}>O que fazer</Text>
                      <Icon name="chevron-right" size={16} color={colors.primary} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              sortedProducts.map((p, idx) => {
                const cfg = cfgDe(p);
                // Tour v6 (076): o % é o lucro de cada venda (o mesmo do Painel e
                // da folha "O que fazer"); prejuízo sempre vermelho.
                const lucroPerc = lucroPercExibidoBCG(p);
                const marginColor = (p.prejuizo || lucroPerc <= 0) ? colors.error : getMarginColor(p.margemPerc, medianaMargem);
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.tableRowContainer, idx < sortedProducts.length - 1 && styles.tableRowBorder]}
                    activeOpacity={0.6}
                    onPress={() => setAcaoItem(p)}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.nome}, ${cfg.label}. Toque para ver o que fazer`}
                  >
                    <View style={styles.tableRow}>
                      <View style={[styles.tableCell, { flex: 2 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text style={styles.prodName} numberOfLines={1}>{p.nome}</Text>
                          {p.isCombo && (
                            <View style={styles.kit}>
                              <Text style={styles.kitTexto}>KIT</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.prodPrice}>{formatCurrency(p.precoVenda)}</Text>
                      </View>
                      <View style={[styles.tableCell, { flex: 1, alignItems: 'center' }]}>
                        <View style={[styles.marginBadge, { backgroundColor: marginColor + '18' }]}>
                          <Text style={[styles.marginText, { color: marginColor }]}>
                            {`${lucroPerc < 0 ? '−' : ''}${Math.abs(lucroPerc).toFixed(0)}%`}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.tableCell, { flex: 1, alignItems: 'center' }]}>
                        <Text style={styles.salesText}>{p.qtdVendida}</Text>
                        <Text style={styles.salesUnit}>un/mês</Text>
                      </View>
                      <View style={[styles.tableCell, { flex: 1.3, alignItems: 'center' }]}>
                        <View
                          style={[styles.classBadge, { backgroundColor: cfg.bg, borderColor: cfg.border }]}
                          accessibilityLabel={`Grupo: ${cfg.label}`}
                        >
                          <Icon name={cfg.icon} size={15} color={cfg.color} />
                          <Text style={[styles.classBadgeText, { color: cfg.color }]} numberOfLines={1}>
                            {cfg.short}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.tableCell, { flex: 1.1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }]}>
                        <Text style={styles.verAcao} numberOfLines={1}>O que fazer</Text>
                        <Icon name="chevron-right" size={16} color={colors.primary} />
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>

          {/* Tour v5: o quadro 2x2 cheio de texto virou uma lista curta; o
              detalhe de cada grupo abre com a Precí (BCGQuadranteModal). */}
          <Text style={styles.sectionTitle}>Entenda os grupos</Text>
          <View style={styles.summaryList}>
            {['Estrela', 'Cavalo de Batalha', 'Quebra-Cabeça', 'Abacaxi'].map((key, i) => {
              const cfg = CLASSIFICATIONS[key];
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.summaryItem, i > 0 && styles.summaryItemBorda]}
                  activeOpacity={0.7}
                  onPress={() => setQuadranteModal(CLASSIFICATION_TO_QUADRANTE[key])}
                  accessibilityRole="button"
                  accessibilityLabel={`Entender o grupo ${cfg.label}`}
                >
                  <Icon name={cfg.icon} size={16} color={cfg.color} />
                  <Text style={styles.summaryItemLabel} numberOfLines={1}>{cfg.label}</Text>
                  <Text style={[styles.entendaAcao, { color: cfg.color }]} numberOfLines={1}>{cfg.acao}</Text>
                  <Icon name="chevron-right" size={14} color={colors.textSecondary} />
                </TouchableOpacity>
              );
            })}
          </View>

        </>
      )}
      <View style={{ height: 40 }} />

      <RankingAcaoSheet
        item={acaoItem}
        cfg={acaoItem ? cfgDe(acaoItem) : null}
        medianaMargem={medianaMargem}
        mesCurto={mesCurto}
        onClose={() => setAcaoItem(null)}
        onAbrir={navigateToProduto}
      />
      <BCGQuadranteModal
        visible={quadranteModal !== null}
        quadrante={quadranteModal}
        onClose={() => setQuadranteModal(null)}
      />
      <UpgradeModal
        visible={!!upgradeModal}
        onClose={() => setUpgradeModal(null)}
        requiredPlan={upgradeModal?.requiredPlan}
        title={upgradeModal?.title}
        message={upgradeModal?.message}
        highlights={upgradeModal?.highlights || []}
      />
    </ScrollView>
    <BotoesRolagem rolagem={rolagem} />
    </View>
    </TelaComTeclado>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenX, paddingTop: spacing.md, paddingBottom: 100 },

  // Header
  // Rodada 4 (B81): título e subtítulo um embaixo do outro (o subtítulo era
  // cortado na direita quando ficava ao lado do título).
  header: {
    flexDirection: 'column', alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  headerLeft: { flex: 1, marginRight: spacing.sm },
  title: { fontSize: 18, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 4, lineHeight: 19 },

  // Update banner
  updateBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.warning + '12', borderWidth: 1, borderColor: colors.warning + '40',
    borderRadius: borderRadius.md, padding: spacing.sm, marginBottom: spacing.md,
  },
  updateBannerText: { flex: 1, fontSize: 12, fontFamily: fontFamily.medium, color: colors.warning },

  // Vendas section
  vendasSection: {
    backgroundColor: colors.surface, borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 10, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  vendasHeaderRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    marginBottom: 8,
  },
  vendasTitle: { flex: 1, fontSize: fonts.body, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  vendasMonthLabel: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  collapseBtn: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.background,
  },
  vendasCatHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingTop: 8, paddingBottom: 2,
  },
  vendasGrupo: { marginBottom: 2 },
  vendasCatDot: {
    width: 8, height: 8, borderRadius: 4,
  },
  vendasCatName: {
    fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4, flex: 1,
  },
  vendasCatCount: {
    fontSize: 11, fontFamily: fontFamily.medium, color: colors.textSecondary,
    backgroundColor: colors.background, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1,
  },
  vendasGrid: {
    flexDirection: 'column', gap: 0,
  },
  vendasGridDesktop: {
    flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md,
  },
  // Tour v5 (282): linha densa: nome, mês anterior e o campo, sem cartão.
  vendasCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40,
    paddingVertical: 3, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  vendasCardDesktop: {
    width: '31%',
  },
  vendasCardName: {
    flex: 1, minWidth: 0, fontSize: 14, fontFamily: fontFamily.regular, color: colors.text,
  },
  vendasCardPrev: {
    fontSize: 11, fontFamily: fontFamily.regular, color: colors.textSecondary,
  },
  vendasCardInputRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  vendasCardUnit: {
    fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary,
  },
  vendasTableHeader: {
    flexDirection: 'row', alignItems: 'center',
    paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.border,
    marginBottom: 2,
  },
  vendasColHeader: {
    fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5,
  },
  vendaRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 10,
  },
  vendaRowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border + '60' },
  vendaName: {
    flex: 1, fontSize: 13, fontFamily: fontFamily.medium, color: colors.text,
  },
  vendaPrevQty: {
    width: 70, textAlign: 'center',
    fontSize: 12, fontFamily: fontFamily.regular, color: colors.disabled,
  },
  vendaInputWrap: { width: 80, alignItems: 'center' },
  // Android: padding vertical padrão cortava o número com 34 dp → 40 + sem padding.
  vendaInput: {
    width: 64, height: 32, borderWidth: 1, borderColor: colors.border,
    paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center',
    borderRadius: borderRadius.sm, textAlign: 'center',
    fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text,
    backgroundColor: colors.inputBg, paddingHorizontal: 4,
  },
  importarBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    minHeight: compact.buttonHeight, borderRadius: compact.radius,
    backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 6, marginBottom: 4,
  },
  importarBtnText: { fontSize: compact.buttonFont, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff' },
  importarBtnSub: { fontSize: 12, fontFamily: fontFamily.regular, color: '#fff', opacity: 0.85 },
  preciTopo: { marginTop: 0, marginBottom: spacing.sm },
  vendasCta: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48,
    borderWidth: 1, borderColor: colors.primary + '30', backgroundColor: colors.primary + '08',
    borderRadius: borderRadius.lg, paddingHorizontal: spacing.md, marginBottom: spacing.md,
  },
  vendasCtaAviso: { borderColor: colors.warning, backgroundColor: colors.warning + '12' },
  vendasCtaTexto: { flex: 1, fontSize: 14, fontFamily: fontFamily.bold, color: colors.text },
  updateBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: compact.radius,
    minHeight: compact.buttonHeight, marginTop: spacing.md,
  },
  updateBtnText: { fontSize: compact.buttonFont, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff' },

  // Edit vendas link
  editVendasBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    marginBottom: spacing.md, paddingVertical: 4,
  },
  editVendasText: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.primary },

  // Empty
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: fonts.body, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginTop: spacing.md },
  emptyDesc: { fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },

  // Summary badges
  summaryRow: {
    flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm,
  },
  summaryList: {
    backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    overflow: 'hidden', marginBottom: spacing.md,
  },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 16, paddingVertical: 10 },
  summaryItemBorda: { borderTopWidth: 1, borderTopColor: colors.border },
  summaryItemLabel: { flex: 1, fontSize: 14, fontFamily: fontFamily.medium, color: colors.text },
  summaryItemCount: { fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700' },
  summaryBadge: {
    flex: 1, alignItems: 'center', borderRadius: borderRadius.md, borderWidth: 1.5,
    paddingVertical: spacing.sm, paddingHorizontal: 4,
  },
  summaryEmoji: { fontSize: 16 },
  summaryCount: { fontSize: fonts.xlarge || 22, fontFamily: fontFamily.bold, fontWeight: '700', marginTop: 2 },
  summaryLabel: { fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600', textAlign: 'center', marginTop: 1 },

  // Product table card
  tableCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.md, marginBottom: spacing.md,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 1,
  },
  tableTitle: { fontSize: fonts.body, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },

  // Search
  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm, paddingVertical: Platform.OS === 'ios' ? 10 : 0,
    marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border + '60',
  },
  searchInput: {
    flex: 1, fontSize: 13, fontFamily: fontFamily.regular, color: colors.text,
    paddingVertical: 8,
  },

  // Table header
  tableHeaderRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingBottom: 8, borderBottomWidth: 1.5, borderBottomColor: colors.border,
    paddingHorizontal: 4,
  },
  tableHeaderCell: {
    flexDirection: 'row', alignItems: 'center',
  },
  tableHeaderText: {
    // Sessão 28 — 11→12 para legibilidade mobile (WCAG)
    fontSize: 12, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.3,
  },

  // Table row
  tableRowContainer: {
    paddingVertical: 14, paddingHorizontal: 4, // Sessão 28 — 12→14 (touch target ~48pt)
    minHeight: 48,
  },
  tableRow: {
    flexDirection: 'row', alignItems: 'center',
  },
  tableRowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border + '50' },
  tableCell: { justifyContent: 'center' },
  noResultsRow: { paddingVertical: 24, alignItems: 'center' },
  noResultsText: { fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.disabled },

  // Sessão 28 — bump fontSize para mobile readability
  prodName: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  prodPrice: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },

  marginBadge: {
    borderRadius: borderRadius.sm, paddingHorizontal: 8, paddingVertical: 3,
  },
  marginText: { fontSize: 13, fontFamily: fontFamily.bold, fontWeight: '700' },

  salesText: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  salesUnit: { fontSize: 11, fontFamily: fontFamily.regular, color: colors.disabled, marginTop: 1 },

  // Tour v6 (B5): selo legível (era 10 px com ícone de 11).
  classBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderRadius: borderRadius.sm, borderWidth: 1,
    paddingHorizontal: 9, paddingVertical: 5,
  },
  classBadgeEmoji: { fontSize: 11 },
  classBadgeText: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  acaoSuggestion: { fontSize: 11, fontFamily: fontFamily.regular, marginTop: 3 },

  // Explicação didática por item
  explicacaoRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 5,
    backgroundColor: colors.surface, borderLeftWidth: 2,
    borderRadius: 4, paddingVertical: 5, paddingHorizontal: 8,
    marginTop: 6, width: '100%',
  },
  explicacaoText: {
    fontSize: 11, fontFamily: fontFamily.regular, lineHeight: 14, flex: 1,
  },

  // Section title
  sectionTitle: {
    fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.text, marginBottom: spacing.sm, marginTop: spacing.xs,
  },

  // Quadrant mini cards
  quadrantRow: {
    marginBottom: spacing.md,
  },
  quadrantRowDesktop: {
    flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap',
  },
  quadrantMiniCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    padding: spacing.sm + 2, marginBottom: spacing.xs,
    borderLeftWidth: 3,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 2, elevation: 1,
  },
  quadrantMiniHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4,
  },
  quadrantMiniEmoji: { fontSize: 14 },
  quadrantMiniTitle: { fontSize: 13, fontFamily: fontFamily.bold, fontWeight: '700', flex: 1 },
  quadrantMiniCount: {
    borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1,
  },
  quadrantMiniCountText: { fontSize: 11, fontFamily: fontFamily.bold, fontWeight: '700' },
  quadrantMiniDesc: { fontSize: 11, fontFamily: fontFamily.regular, color: colors.textSecondary, lineHeight: 16 },

  // Error banner (audit P0 — feedback de carga)
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#fee2e2', borderLeftWidth: 3, borderLeftColor: colors.error,
    borderRadius: borderRadius.md, padding: spacing.sm, marginBottom: spacing.md,
  },
  errorBannerText: {
    flex: 1, fontSize: 12, fontFamily: fontFamily.medium, color: colors.error,
  },
  errorBannerBtn: {
    backgroundColor: colors.error, borderRadius: borderRadius.sm,
    paddingHorizontal: 10, paddingVertical: 6,
  },
  errorBannerBtnText: {
    fontSize: 11, fontFamily: fontFamily.semiBold, color: '#fff',
  },

  // ── Sessão 28+ — mobile-web cards (substitui tabela apertada em < 1024px) ──
  cardList: {
    marginTop: spacing.xs,
  },
  // Tour v5 (285): linha tocável, sem a caixa de texto; a ação abre na folha.
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    minHeight: 56, paddingVertical: 8,
  },
  cardBorda: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cardIcone: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cardSub: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  kit: { backgroundColor: colors.accent + '20', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, marginLeft: 6 },
  kitTexto: { fontSize: 10, fontFamily: fontFamily.semiBold, color: colors.accent },
  verAcao: { fontSize: 12, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.primary },
  entendaAcao: { fontSize: 12, fontFamily: fontFamily.semiBold, fontWeight: '600', maxWidth: '45%' },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  cardBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: spacing.sm,
    alignItems: 'center',
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    minHeight: 24,
  },
  cardLabel: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  cardValue: {
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  mobileSortScroll: {
    flexGrow: 0,
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  mobileSortRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    paddingRight: spacing.sm,
  },
  mobileSortLabel: {
    fontSize: 12,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
    marginRight: 4,
  },
  mobileSortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.inputBg || colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  mobileSortChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  mobileSortChipText: {
    fontSize: 12,
    fontFamily: fontFamily.semiBold,
    color: colors.text,
  },
  mobileSortChipTextActive: {
    color: '#fff',
  },

});
