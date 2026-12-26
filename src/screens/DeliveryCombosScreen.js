import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, FlatList, ScrollView, StyleSheet, TouchableOpacity, Modal, Platform, TextInput, Pressable, ActivityIndicator, Alert } from 'react-native';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import PreciReacao from '../components/preci/PreciReacao';
import UndoToast from '../components/UndoToast';
import useUndoableDelete from '../hooks/useUndoableDelete';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import { rowsOrThrow } from '../database/dbResult';
import { serializarSalvamento, aguardarSalvamento, excluirPaiPrimeiro } from '../utils/gravacaoSegura';
import FAB from '../components/FAB';
import SearchBar from '../components/SearchBar';
import EmptyState from '../components/EmptyState';
import PreciFaixa from '../components/preci/PreciFaixa';
import PreciDica from '../components/preci/PreciDica';
import { falaFormCombo } from '../components/preci/formularios';
import { dicaDaTela, faixaVisivel, resumoCombos } from '../components/preci/faixa';
import InputField from '../components/InputField';
import SaveStatus from '../components/SaveStatus';
import Icon from '../components/Icon';
import { showToast } from '../utils/toastBus';
import { ordenarPorNome } from '../utils/ordenarPorNome';
import { colors, spacing, fonts, fontFamily, borderRadius, layout, compact } from '../utils/theme';
import { formatCurrency, normalizeSearch, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, safeNum, parseDecimalBR, parseMoneyBR, formatPercentBR, formatNumberBR, aceitarDigitacaoDinheiro } from '../utils/calculations';
import { classificarMargem } from '../utils/margemMeta';
import { avaliarPrecoDaFicha, textoPrecoForaDoNormal, rotuloConfirmarPreco } from '../utils/precoFichaPlausivel';
import { buildContextoFinanceiro, embalagemDeliveryDoProduto, parseEmbalagensDelivery, normalizarEmbalagensDelivery } from '../utils/deliveryAdapter';
import ScreenInModal from '../components/ScreenInModal';
import EmbalagemFormScreen from './EmbalagemFormScreen';
// APP-22: usar engine unificada também para combos (antes era markup fixo 35% sem contar fixos/variáveis)
import { calcularPrecoCombo } from '../utils/precificacao';
// Auditoria de Combos (2026-09-09) — fórmulas puras extraídas e testadas em
// __tests__/comboPricing.test.mjs. Corrige bug de unidade (g fixo em vez da
// unidade nativa do item) e centraliza lucro/margem líquida + economia do cliente.
import {
  resolveCustoUnitarioItemCombo,
  calcCustoTotalCombo,
  calcLucroLiquidoCombo,
  calcMargemLiquidaCombo,
  calcSomaPrecoAvulsoProdutos,
  calcEconomiaCombo,
  economiaVisivel,
  arredondarCentavos,
  calcCustoLinhaCombo,
  calcCustoComboPorTipo,
  formatarPrecoInputCombo,
  precoAutoCombo,
  camposComboMudaram,
  adicionarOuSomarItemCombo,
} from '../utils/comboPricing';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useKeyboardInset from '../hooks/useKeyboardInset';
import { calcSheetMaxHeight } from '../utils/keyboardInset';
import usePersistedState from '../hooks/usePersistedState';
import { mensagemErroSalvar } from '../utils/planGate';
import { exigirEscrita, estaSomenteLeitura } from '../utils/somenteLeitura';
import SomenteLeituraFaixa from '../components/SomenteLeituraFaixa';
import TecladoNoModal, { TOQUES_COM_TECLADO, RodapeSeguro } from '../components/TecladoNoModal';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import useSegmentoDaConta from '../hooks/useSegmentoDaConta';
import { exemploDoCadastro } from '../utils/exemplosCadastro';
import { hitSlopPara } from '../utils/alvoToque';
import Skeleton from '../components/Skeleton';

// ─── Numeric helpers (audit P0 — defesa contra NaN/Infinity) ─────────────
function parseInputNumber(raw) {
  if (raw === null || raw === undefined) return null;
  if (String(raw).trim() === '') return null;
  // parseDecimalBR trata milhar PT-BR ("1.000,50") e EN-US; retorna NaN se inválido.
  const n = parseDecimalBR(raw);
  return Number.isFinite(n) ? n : null;
}

// Color cycling for combo avatars
const COMBO_COLORS = [
  colors.primary, colors.accent, colors.coral, colors.purple,
  colors.yellow, colors.success, colors.info, colors.red,
  colors.primaryLight, colors.accentLight, colors.coralLight, colors.purpleLight,
];

function getComboColor(index) {
  return COMBO_COLORS[index % COMBO_COLORS.length];
}

// Cor da margem do combo (em pontos %) contra a meta da conta (utils/margemMeta).
function corMargemCombo(margemPct, meta) {
  const faixa = classificarMargem(safeNum(margemPct) / 100, meta);
  return faixa === 'acima' ? colors.success : faixa === 'medio' ? colors.accent : colors.error;
}

// Type badge colors
function getTipoBadgeInfo(tipo) {
  if (tipo === 'materia_prima') return { label: 'ingrediente', color: colors.primary };
  if (tipo === 'preparo') return { label: 'receita base', color: colors.accent };
  if (tipo === 'produto' || tipo === 'delivery_produto') return { label: 'produto', color: colors.purple };
  if (tipo === 'embalagem') return { label: 'embalagem', color: colors.yellow };
  return { label: tipo, color: colors.disabled };
}

// Tour 10 (H17): "R$ 1,37 · R$ 0,68 × 2" não fechava (0,684 × 2 = 1,37).
// Tour v6 (270): 3 casas ("R$ 0,483 × 2") assustava; sempre 2 casas. Quando o
// unitário arredondado vezes a quantidade não dá a linha, vira "≈ R$ 0,48 cada"
// (sem prometer uma conta que não fecha).
function rotuloCustoUnitCombo(custoUnit, qtd, totalLinha) {
  const centavos = Math.round(custoUnit * 100) / 100;
  if (Math.abs(centavos * qtd - totalLinha) < 0.005) return `${formatCurrency(custoUnit)} × ${qtd}`;
  return `≈ ${formatCurrency(custoUnit)} cada`;
}

export default function DeliveryCombosScreen() {
  // Tour v6 (item 8): exemplo do nome pelo ramo da conta.
  const segmentoConta = useSegmentoDaConta();
  const isFocused = useIsFocused();
  const { isDesktop } = useResponsiveLayout();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  // KeyboardAvoidingView é no-op no react-native-web, e o Modal vira um overlay
  // position:fixed — no navegador do celular ele fica DESENHADO ATRÁS do teclado.
  // Medimos o visual viewport e levantamos a folha. Sem teclado isto é 0/null e
  // nada muda. Ver src/utils/keyboardInset.js.
  const keyboardInset = useKeyboardInset();
  const sheetMaxHeight = calcSheetMaxHeight(
    typeof window !== 'undefined' ? window.innerHeight : 0,
    keyboardInset,
  );
  const [combos, setCombos] = useState([]);
  // APP-22: contexto financeiro pra alimentar a fórmula completa do combo
  const [contextoFin, setContextoFin] = useState({ lucroPerc: 0.15, fixoPerc: 0, variavelPerc: 0, margemSegurancaPerc: 0 });
  const [busca, setBusca] = usePersistedState('deliveryCombos.busca', '');
  const [confirmRemove, setConfirmRemove] = useState(null);
  const undoDelete = useUndoableDelete();

  // Audit P0: error states + race-guard
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const isLoadingRef = useRef(false);
  // Tour v8 (d-light-61): antes do 1º carregamento a lista ficava vazia e a
  // tela dizia "Nenhum combo criado" enquanto a leitura não voltava (conexão
  // lenta/caída levava até o prazo do fetch). Até a 1ª resposta: esqueleto.
  const [listaCarregada, setListaCarregada] = useState(false);
  const saveErrorTimerRef = useRef(null);

  function showSaveError(msg) {
    setSaveError(msg);
    if (saveErrorTimerRef.current) clearTimeout(saveErrorTimerRef.current);
    saveErrorTimerRef.current = setTimeout(() => setSaveError(null), 4000);
  }

  // APP-38 — aviso de sucesso. Tour v5 (print 265): era uma faixa NO MEIO da
  // lista que sumia em 2,5 s e puxava os cartões para cima; o toque na lixeira
  // do cartão caía no corpo do cartão (que abre a edição). Agora é o toast
  // global, flutuante: a lista não se mexe.
  // Tour v6 (conf-mobile 057): no celular o toast ficava em cima do "+"
  // (FAB); `alto` o leva para cima do botão.
  function showSaveSuccess(msg) {
    showToast(msg, 'check-circle', undefined, { alto: true });
  }

  // Modal state
  const [showComboModal, setShowComboModal] = useState(false);
  const [editingCombo, setEditingCombo] = useState(null); // null = creating, object = editing
  const [novoCombo, setNovoCombo] = useState({ nome: '', preco_venda: '', itens: [] });
  const [showIncompleteModal, setShowIncompleteModal] = useState(false);
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  const [buscaItem, setBuscaItem] = useState('');
  // Embalagens de delivery do combo (novoCombo.embalagensDelivery): lista de
  // marcar aberta/fechada, busca dela e o cadastro de embalagem em cascata.
  const [embDeliveryAberto, setEmbDeliveryAberto] = useState(false);
  const [buscaEmbDelivery, setBuscaEmbDelivery] = useState('');
  const [cadastroEmbDeliveryVisible, setCadastroEmbDeliveryVisible] = useState(false);
  // Sessão 28.8 — filtro por tipo no modal de adicionar item
  const [filtroTipoItem, setFiltroTipoItem] = useState(null);
  // Sessão 28.9 — categorias colapsáveis (start: TODAS recolhidas para "limpar" o modal)
  // Cada chave = tipo de categoria. Toggle via setinha.
  const [catExpanded, setCatExpanded] = useState({
    produto: false,
    preparo: false,
    materia_prima: false,
    embalagem: false,
  });
  const toggleCat = (key) => setCatExpanded(prev => ({ ...prev, [key]: !prev[key] }));
  // Tour 13 (H13b): ao tocar "+", o item entra na lista de cima (e aparecem o
  // resumo e o preço sugerido), o conteúdo cresce acima do grupo e a folha
  // "pulava". Guardamos a rolagem e, quando o conteúdo cresce por causa do
  // "+", rolamos a mesma diferença: o grupo fica aberto e no mesmo lugar.
  const folhaScrollRef = useRef(null);
  const folhaYRef = useRef(0);
  const folhaAlturaRef = useRef(0);
  const manterPosicaoRef = useRef(false);

  // Sessão 28.9 — auto-expandir categoria quando filtro específico é selecionado
  useEffect(() => {
    if (!filtroTipoItem) return; // "Tudo" — mantém estado atual
    setCatExpanded(prev => ({ ...prev, [filtroTipoItem]: true }));
  }, [filtroTipoItem]);

  // Auto-save state (edit mode)
  const [saveStatus, setSaveStatus] = useState(null); // null | 'saving' | 'saved'
  // Tour v6 (269): tocou "Salvar combo" faltando nome/produto → a Precí avisa.
  const [tentouSalvarCombo, setTentouSalvarCombo] = useState(false);
  // Tour v6 (271): combo novo gravando → botão "Salvando…" (a folha ficava
  // parada 7+ s sem sinal nenhum).
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  useEffect(() => { if (!showComboModal) setTentouSalvarCombo(false); }, [showComboModal]);
  const [loaded, setLoaded] = useState(false);
  const saveTimerRef = useRef(null);
  const novoComboRef = useRef(novoCombo);
  novoComboRef.current = novoCombo;
  const editingComboRef = useRef(editingCombo);
  editingComboRef.current = editingCombo;
  // Nome/preço do último estado aberto ou mandado gravar (modo edição). O
  // autosave por debounce só roda quando o formulário difere disso: abrir um
  // combo sem mexer em nada não pode disparar "Salvando...".
  const baseSalvaRef = useRef(null);
  // Rodada 2 Android (GRAVE): "99999999" no preço do combo era gravado pelo
  // autosave (R$ 100.000.000,00), mesmo tocando em "Fechar". Mesma regra da
  // ficha do produto (utils/precoFichaPlausivel): preço vazio/0 ou fora do
  // normal (>10× ou <1/10 do sugerido, ou do salvo) não é gravado até a pessoa
  // confirmar; enquanto isso o combo segue com o preço salvo.
  const precoGravadoComboRef = useRef(null);
  const precoSugeridoComboRef = useRef(0);
  const precoConfirmadoComboRef = useRef(null);
  const [, setPrecoComboConfirmado] = useState(null);
  // Aponta pra versão mais recente de descarregarAutoSavePendente (usada no
  // cleanup do foco, que é criado uma vez só).
  const descarregarAutoSaveRef = useRef(null);

  // Available items for picker
  const [allProdutos, setAllProdutos] = useState([]);
  const [allDeliveryProdutos, setAllDeliveryProdutos] = useState([]);
  const [allMaterias, setAllMaterias] = useState([]);
  const [allEmbalagens, setAllEmbalagens] = useState([]);
  const [allPreparos, setAllPreparos] = useState([]);

  useFocusEffect(
    useCallback(() => {
      loadData();
      return () => {
        // Sair da tela com edição ainda no debounce: grava em vez de descartar.
        descarregarAutoSaveRef.current?.();
        setConfirmRemove(null); setShowComboModal(false); setEditingCombo(null); setLoaded(false);
      };
    }, [])
  );

  // Auto-save: debounce 600ms after form changes (edit mode only)
  useEffect(() => {
    if (!editingComboRef.current || !loaded) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    // `loaded` virando true ao abrir o combo também roda este efeito: sem
    // mudança real em nome/preço, não agenda gravação nenhuma.
    if (!camposComboMudaram(baseSalvaRef.current, novoComboRef.current)) return;

    setSaveStatus(null);
    saveTimerRef.current = setTimeout(() => {
      autoSave();
    }, 600);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [novoCombo.nome, loaded]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  async function loadData() {
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    setLoadError(null);
    try {
    const db = await getDatabase();

    const [prods, allIngs, allPreps, allEmbs, embalagensList, preparosList, materiasList,
           combosList, allComboItens, dProds, allDProdItens,
           cfgRows, fixasRows, varsRows, fatRows] = await Promise.all([
      db.getAllAsync('SELECT * FROM produtos ORDER BY nome'),
      db.getAllAsync('SELECT pi.produto_id, pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id'),
      db.getAllAsync('SELECT pp.produto_id, pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id'),
      db.getAllAsync('SELECT pe.produto_id, pe.quantidade_utilizada, em.preco_unitario FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id'),
      db.getAllAsync('SELECT id, nome, preco_unitario FROM embalagens ORDER BY nome'),
      // Auditoria 2026-09-09: faltava unidade_medida — sem ela, receita base
      // media SEMPRE em grama por padrão (resolveCustoUnitarioItemCombo cai em 'g'),
      // mesmo quando a receita rende/é usada em kg ou litro.
      db.getAllAsync('SELECT id, nome, custo_por_kg, unidade_medida FROM preparos ORDER BY nome'),
      db.getAllAsync('SELECT id, nome, preco_por_kg, unidade_medida FROM materias_primas ORDER BY nome'),
      db.getAllAsync('SELECT * FROM delivery_combos ORDER BY nome'),
      db.getAllAsync('SELECT * FROM delivery_combo_itens'),
      db.getAllAsync('SELECT * FROM delivery_produtos ORDER BY nome'),
      db.getAllAsync('SELECT * FROM delivery_produto_itens'),
      // APP-22: contexto financeiro pra fórmula completa do combo
      db.getAllAsync('SELECT * FROM configuracao'),
      db.getAllAsync('SELECT valor FROM despesas_fixas'),
      db.getAllAsync('SELECT percentual FROM despesas_variaveis'),
      db.getAllAsync('SELECT valor FROM faturamento_mensal WHERE valor > 0'),
    ]);
    // Falha de leitura vira erro (banner "Tentar de novo"), nunca "Nenhum combo criado".
    [prods, allIngs, allPreps, allEmbs, embalagensList, preparosList, materiasList,
     combosList, allComboItens, dProds, allDProdItens, cfgRows, fixasRows, varsRows, fatRows].forEach(rowsOrThrow);

    // Sessão 28.26: usa builder unificado em deliveryAdapter
    // Combos são precificados pelo modelo BALCÃO (lucro_desejado, sem comissão)
    try {
      const ctx = buildContextoFinanceiro({
        cfgRows, fixasRows, varsRows, fatRows,
        options: { usarLucroDelivery: false },
      });
      setContextoFin({
        lucroPerc: ctx.lucroPerc,
        fixoPerc: ctx.fixoPerc,
        variavelPerc: ctx.variavelPerc,
        // Faltava: o preço sugerido do combo ignorava a margem de segurança
        // configurada no Financeiro (produtos já a usam no preço sugerido).
        margemSegurancaPerc: ctx.margemSegurancaPerc,
      });
    } catch (e) { console.warn('[DeliveryCombos.contextoFin] falha ao montar:', e); }

    // Build lookup maps
    const ingsByProd = {};
    (allIngs || []).forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
    const prepsByProd = {};
    (allPreps || []).forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });
    const embsByProd = {};
    (allEmbs || []).forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });

    const prodResults = [];
    for (const p of prods) {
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
      const custoUnitario = custoTotal / getDivisorRendimento(p);
      // unidade_rendimento/rendimento_total: pra getTipoVenda() detectar corretamente
      // se o produto é vendido por kg/litro/unidade (badge de unidade no combo).
      // embDeliveryCusto: embalagens de delivery de UMA unidade do produto — o combo
      // sem embalagem própria herda essas no delivery (ver embalagemDeliveryDoCombo).
      prodResults.push({ id: p.id, nome: p.nome, precoVenda: p.preco_venda || 0, custoUnitario, unidade_rendimento: p.unidade_rendimento, rendimento_total: p.rendimento_total, embDeliveryCusto: embalagemDeliveryDoProduto(p, embalagensList).custo });
    }
    setAllProdutos(prodResults);
    setAllMaterias(materiasList);
    setAllEmbalagens(embalagensList);
    setAllPreparos(preparosList);

    // Build delivery product costs (delivery_produtos is a separate table)
    const dProdItensByDProd = {};
    (allDProdItens || []).forEach(i => { (dProdItensByDProd[i.delivery_produto_id] = dProdItensByDProd[i.delivery_produto_id] || []).push(i); });

    const deliveryProdResults = [];
    for (const dp of (dProds || [])) {
      const itens = dProdItensByDProd[dp.id] || [];
      let custo = 0;
      for (const item of itens) {
        // Auditoria 2026-09-09: usa resolveCustoUnitarioItemCombo em vez de fixar
        // 'g' no argumento de unidade — antes ingrediente/preparo medido em kg/L/un
        // saía até 1000× errado (ver comboPricing.js e comboPricing.test.mjs).
        if (item.tipo === 'produto') {
          const prod = prodResults.find(p => p.id === item.item_id);
          if (prod) custo += resolveCustoUnitarioItemCombo('produto', prod).custo * item.quantidade;
        } else if (item.tipo === 'embalagem') {
          const emb = embalagensList.find(e => e.id === item.item_id);
          if (emb) custo += resolveCustoUnitarioItemCombo('embalagem', emb).custo * item.quantidade;
        } else if (item.tipo === 'preparo') {
          const prep = preparosList.find(p => p.id === item.item_id);
          if (prep) custo += resolveCustoUnitarioItemCombo('preparo', prep).custo * item.quantidade;
        } else if (item.tipo === 'materia_prima') {
          const mp = materiasList.find(m => m.id === item.item_id);
          if (mp) custo += resolveCustoUnitarioItemCombo('materia_prima', mp).custo * item.quantidade;
        }
      }
      deliveryProdResults.push({ id: dp.id, nome: dp.nome, precoVenda: dp.preco_venda || 0, custoUnitario: custo });
    }
    setAllDeliveryProdutos(deliveryProdResults);

    // Build combo items lookup
    const comboItensByCombo = {};
    (allComboItens || []).forEach(i => { (comboItensByCombo[i.combo_id] = comboItensByCombo[i.combo_id] || []).push(i); });

    const combosWithCost = [];
    for (const combo of combosList) {
      const itens = comboItensByCombo[combo.id] || [];
      let custo = 0;
      // Auditoria 2026-09-09: usa resolveCustoUnitarioItemCombo (unidade nativa do
      // item nos dois lados da conversão) em vez de fixar 'g' — mesmo fix do bloco
      // de delivery_produtos acima. Também soma o preço de venda avulso dos
      // produtos do combo, pra calcular "quanto o cliente economiza" no modal.
      let somaAvulso = 0;
      for (const item of itens) {
        if (item.tipo === 'produto') {
          const prod = prodResults.find(p => p.id === item.item_id);
          if (prod) {
            custo += calcCustoLinhaCombo({ custoUnit: resolveCustoUnitarioItemCombo('produto', prod).custo, quantidade: item.quantidade });
            if (safeNum(prod.precoVenda) > 0) somaAvulso += safeNum(prod.precoVenda) * item.quantidade;
          }
        } else if (item.tipo === 'delivery_produto') {
          const dp = deliveryProdResults.find(p => p.id === item.item_id);
          if (dp) {
            custo += calcCustoLinhaCombo({ custoUnit: resolveCustoUnitarioItemCombo('delivery_produto', dp).custo, quantidade: item.quantidade });
            if (safeNum(dp.precoVenda) > 0) somaAvulso += safeNum(dp.precoVenda) * item.quantidade;
          }
        } else if (item.tipo === 'materia_prima') {
          const mp = materiasList.find(m => m.id === item.item_id);
          if (mp) custo += calcCustoLinhaCombo({ custoUnit: resolveCustoUnitarioItemCombo('materia_prima', mp).custo, quantidade: item.quantidade });
        } else if (item.tipo === 'embalagem') {
          const emb = embalagensList.find(e => e.id === item.item_id);
          if (emb) custo += calcCustoLinhaCombo({ custoUnit: resolveCustoUnitarioItemCombo('embalagem', emb).custo, quantidade: item.quantidade });
        } else if (item.tipo === 'preparo') {
          const prep = preparosList.find(p => p.id === item.item_id);
          if (prep) custo += calcCustoLinhaCombo({ custoUnit: resolveCustoUnitarioItemCombo('preparo', prep).custo, quantidade: item.quantidade });
        }
      }
      // Linhas em centavos (calcCustoLinhaCombo), igual ao modal: o custo do
      // card bate com o "Custo dos itens" do modal.
      combosWithCost.push({ ...combo, itens, custo: arredondarCentavos(custo), somaAvulso });
    }
    setCombos(combosWithCost);
    } catch (e) {
      console.error('[DeliveryCombosScreen.loadData]', e);
      setLoadError('Não foi possível carregar os combos. Tente novamente.');
    } finally {
      isLoadingRef.current = false;
      setListaCarregada(true);
    }
  }

  function parseInputValue(text) {
    const n = parseInputNumber(text);
    return n !== null && n >= 0 ? n : 0;
  }

  // Preço do combo (R$): "1.200" é mil e duzentos — parseInputValue (quantidade)
  // leria R$ 1,20.
  function parsePrecoInput(text) {
    if (text === null || text === undefined || String(text).trim() === '') return 0;
    const n = parseMoneyBR(text);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  // Filtered combos for search (também esconde itens com exclusão pendente de undo)
  // Tour v6 (item 9): ordem alfabética no cliente; o combo recém-salvo já
  // aparece no lugar certo e não pula quando o recarregamento chega.
  const combosFiltrados = ordenarPorNome((busca.trim()
    ? combos.filter(c => normalizeSearch(c.nome).includes(normalizeSearch(busca)))
    : combos
  ).filter(c => !undoDelete.hiddenIds.has(c.id)));

  // Faixa com dica da Precí no topo da lista (src/components/preci/faixa.js).
  // Antes do 1º carregamento a lista está vazia: a faixa espera (vazio).
  const faixaPreci = (
    <PreciFaixa
      tela="combos"
      visivel={faixaVisivel({ erro: !!loadError || !!saveError, buscando: !!busca.trim(), vazio: combosFiltrados.length === 0 })}
      dica={dicaDaTela('combos', resumoCombos(combosFiltrados))}
      style={isDesktop ? { marginTop: 0, marginHorizontal: 0 } : { marginTop: 0 }}
    />
  );

  // Open modal for creating
  async function abrirCriarCombo() {
    // Só leitura (fim do teste / pagamento vencido): abre a assinatura.
    if (!exigirEscrita()) return;
    setEditingCombo(null);
    // Tour 11 (H16): o filtro de tipo dos itens e as categorias abertas não
    // ficam lembrados da vez anterior — cada abertura começa em "Tudo".
    setFiltroTipoItem(null);
    setCatExpanded({ produto: false, preparo: false, materia_prima: false, embalagem: false });
    setBuscaItem('');
    setEmbDeliveryAberto(false);
    setBuscaEmbDelivery('');
    setShowIncompleteModal(false);
    setSaveStatus(null);
    setLoaded(false);
    // Sessão 28.51: tenta restaurar draft persistido (proteção contra perda)
    let restored = null;
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const raw = await AsyncStorage.getItem('deliveryComboDraft');
      if (raw) {
        const info = JSON.parse(raw);
        if (info?.ts && (Date.now() - info.ts) < 30 * 60 * 1000 && info.data) {
          restored = info.data;
        } else {
          await AsyncStorage.removeItem('deliveryComboDraft');
        }
      }
    } catch (_) {}
    // precoAuto: o campo de preço acompanha o preço sugerido (recalculado a
    // cada item) até a usuária digitar um valor. Draft antigo sem a flag e com
    // preço preenchido → trata o preço como digitado.
    setNovoCombo(restored
      ? { ...restored, precoAuto: restored.precoAuto ?? !restored.preco_venda }
      : { nome: '', preco_venda: '', itens: [], precoAuto: true });
    setShowComboModal(true);
  }

  // Open modal for editing
  function abrirEditarCombo(combo) {
    setEditingCombo(combo);
    // Tour 11 (H16): o filtro de tipo dos itens e as categorias abertas não
    // ficam lembrados da vez anterior — cada abertura começa em "Tudo".
    setFiltroTipoItem(null);
    setCatExpanded({ produto: false, preparo: false, materia_prima: false, embalagem: false });
    // Auditoria 2026-09-09: usa resolveCustoUnitarioItemCombo (mesma função usada
    // ao adicionar item e ao carregar a lista) — antes esta função recalculava o
    // custo com 'g' fixo, deixando o custo de um item recém-adicionado (correto)
    // diferente do custo do MESMO item após fechar e reabrir o combo (errado).
    // Também preenche `unidade` (faltava aqui — o badge de unidade só aparecia
    // em itens adicionados na sessão atual, nunca nos já salvos) e
    // `precoVendaAvulso` (preço de venda solo do produto, usado no cálculo de
    // "quanto o cliente economiza" comprando o combo).
    const itensComNome = combo.itens.map(item => {
      let nome = '';
      let dados = null;
      let precoVendaAvulso = 0;
      if (item.tipo === 'produto') {
        const p = allProdutos.find(x => x.id === item.item_id);
        nome = p ? p.nome : 'Produto';
        dados = p;
        precoVendaAvulso = p ? safeNum(p.precoVenda) : 0;
      } else if (item.tipo === 'delivery_produto') {
        const dp = allDeliveryProdutos.find(x => x.id === item.item_id);
        nome = dp ? dp.nome : 'Produto do delivery';
        dados = dp;
        precoVendaAvulso = dp ? safeNum(dp.precoVenda) : 0;
      } else if (item.tipo === 'materia_prima') {
        const mp = allMaterias.find(x => x.id === item.item_id);
        nome = mp ? mp.nome : 'Ingrediente';
        dados = mp;
      } else if (item.tipo === 'embalagem') {
        const e = allEmbalagens.find(x => x.id === item.item_id);
        nome = e ? e.nome : 'Embalagem';
        dados = e;
      } else if (item.tipo === 'preparo') {
        const p = allPreparos.find(x => x.id === item.item_id);
        nome = p ? p.nome : 'Receita base';
        dados = p;
      }
      const { custo: custoUnit, unidade } = resolveCustoUnitarioItemCombo(item.tipo, dados || {});
      return { tipo: item.tipo, item_id: item.item_id, quantidade: item.quantidade, nome, custoUnit, unidade, precoVendaAvulso };
    });
    // Combo existente: mostra o preço SALVO, nunca preenche com a sugestão
    // (precoAuto false). A base do autosave é o que acabou de ser aberto.
    const formAberto = {
      nome: combo.nome,
      preco_venda: String(combo.preco_venda || '').replace('.', ','),
      itens: itensComNome,
      embalagensDelivery: (parseEmbalagensDelivery(combo.embalagens_delivery) || [])
        .map(e => ({ id: e.id, quantidade: String(e.qtd).replace('.', ',') })),
      precoAuto: false,
    };
    baseSalvaRef.current = { nome: formAberto.nome, preco_venda: formAberto.preco_venda };
    precoGravadoComboRef.current = safeNum(combo.preco_venda) || null;
    precoConfirmadoComboRef.current = null;
    setPrecoComboConfirmado(null);
    setNovoCombo(formAberto);
    setEmbDeliveryAberto(false);
    setBuscaEmbDelivery('');
    setBuscaItem('');
    setShowIncompleteModal(false);
    setSaveStatus(null);
    setShowComboModal(true);
    // Mark as loaded after a small delay to prevent immediate auto-save
    setTimeout(() => setLoaded(true), 150);
  }

  // Lista própria de embalagens de delivery do combo pronta pra gravar em
  // delivery_combos.embalagens_delivery (null = sem lista própria → o combo usa
  // as dos produtos). Embalagem que não existe mais é descartada; só filtra com
  // a lista de embalagens carregada (não vazia).
  function embsDeliveryParaSalvar(data) {
    const ids = new Set(allEmbalagens.map(e => e.id));
    return normalizarEmbalagensDelivery(
      (data?.embalagensDelivery || [])
        .filter(e => ids.size === 0 || ids.has(e.id))
        .map(e => ({ id: e.id, qtd: parseInputValue(e.quantidade) > 0 ? parseInputValue(e.quantidade) : 1 }))
    );
  }

  // Mesmo padrão dos itens: em edição salva na hora; em criação guarda no rascunho.
  function atualizarEmbsDelivery(fn) {
    setNovoCombo(prev => {
      const updated = { ...prev, embalagensDelivery: fn(prev.embalagensDelivery || []) };
      if (editingComboRef.current && loaded) {
        autoSaveImmediate(updated);
      }
      persistDraftCombo(updated);
      return updated;
    });
  }

  // Auto-save for edit mode (name/price changes via debounce)
  async function autoSave() {
    const combo = editingComboRef.current;
    const data = novoComboRef.current;
    if (!combo) return;
    if (!data.nome.trim()) return; // don't save without name
    // Já gravado por outro caminho (item mexido, fechar) enquanto o debounce corria.
    if (!camposComboMudaram(baseSalvaRef.current, data)) return;
    return salvarComboEditado(combo, data, 'autoSave');
  }

  // Bug das gravações (combo com itens duplicados, custo dobrado): autosave
  // (debounce), autoSaveImmediate (cada item mexido) e "Salvar e voltar"
  // rodavam a regravação dos itens EM PARALELO. Cada execução lia os mesmos
  // ids antigos, inseria o seu conjunto e apagava só os antigos → sobravam dois
  // conjuntos novos. Agora todas passam pela fila do combo: nunca duas ao mesmo
  // tempo, e um pedido feito durante uma gravação roda UMA vez depois, com o
  // estado mais recente (ver utils/gravacaoSegura).
  function avaliarPrecoCombo(data) {
    const texto = String(data?.preco_venda ?? '').trim();
    return avaliarPrecoDaFicha({
      preco: texto === '' ? 0 : parsePrecoInput(texto),
      sugerido: precoSugeridoComboRef.current,
      gravado: precoGravadoComboRef.current,
      confirmado: precoConfirmadoComboRef.current,
    });
  }
  function confirmarPrecoCombo() {
    const v = parsePrecoInput(novoComboRef.current.preco_venda);
    precoConfirmadoComboRef.current = v;
    setPrecoComboConfirmado(v);
  }

  function salvarComboEditado(combo, data, origem) {
    // Só leitura: autosave/flush não gravam (o banco recusaria).
    if (estaSomenteLeitura()) return Promise.resolve();
    // Preço vazio ou fora do normal sem confirmar: grava o preço salvo.
    // Verificação final Android: o autosave (nome/itens) e o fechar gravavam o
    // preço DIGITADO — um "9" de passagem ao apagar 99999999 virava R$ 9,00.
    // O preço novo agora só é gravado por um pedido explícito ("Salvar e
    // voltar" ou o "Salvar R$ X" da pergunta ao fechar); o resto regrava o salvo.
    const explicito = origem === 'explicito';
    const precoParaGravar = explicito
      ? avaliarPrecoCombo(data).precoParaGravar
      : (precoGravadoComboRef.current > 0 ? precoGravadoComboRef.current : avaliarPrecoCombo(data).precoParaGravar);
    // Base do autosave = o que foi mandado gravar (no pedido, não no fim:
    // desfazer a edição durante a gravação também precisa ser gravado).
    if (editingComboRef.current?.id === combo.id) {
      baseSalvaRef.current = { nome: data.nome, preco_venda: explicito ? data.preco_venda : (baseSalvaRef.current?.preco_venda ?? data.preco_venda) };
    }
    return serializarSalvamento(`combo:${combo.id}`, async () => {
      setSaveStatus('saving');
      try {
        const db = await getDatabase();
        await db.runAsync(
          'UPDATE delivery_combos SET nome = ?, preco_venda = ?, embalagens_delivery = ? WHERE id = ?',
          [data.nome.trim(), precoParaGravar, embsDeliveryParaSalvar(data), combo.id]
        );
        if (editingComboRef.current?.id === combo.id) precoGravadoComboRef.current = precoParaGravar > 0 ? precoParaGravar : null;
        // P1 — perda de dados no WEB: sem transação, DELETE-then-INSERT podia esvaziar o
        // combo se um INSERT falhasse. Padrão "insere primeiro, apaga depois, com rollback".
        const ok = await reinsertComboItens(db, combo.id, data.itens);
        if (!ok) {
          setSaveStatus(null);
          baseSalvaRef.current = null; // próxima mudança grava tudo de novo
          showSaveError('Não foi possível salvar. O combo anterior foi mantido, tente de novo.');
          return;
        }
        setSaveStatus('saved');
      } catch (e) {
        console.error(`[DeliveryCombosScreen.${origem}]`, e);
        setSaveStatus(null);
        baseSalvaRef.current = null;
        showSaveError('Falha ao salvar combo. Tente novamente.');
      }
    });
  }

  // P1 — re-grava os itens do combo de forma segura no WEB (sem transação):
  //  1) captura ids ANTIGOS; 2) insere NOVOS guardando lastInsertRowId;
  //  3) se TODOS ok, apaga ANTIGOS um a um e retorna true;
  //  4) se algum falhar, apaga só os NOVOS (rollback), mantém ANTIGOS, retorna false.
  // Só deve rodar dentro de salvarComboEditado (fila do combo).
  async function reinsertComboItens(db, comboId, itens) {
    // Leitura que falha vira `[]` no wrapper: sem o rowsOrThrow, "nenhum id
    // antigo" fazia inserir os novos SEM apagar os antigos (itens duplicados).
    // Aqui a falha aborta antes de inserir qualquer coisa — combo fica como estava.
    let oldIds;
    try {
      oldIds = rowsOrThrow(await db.getAllAsync('SELECT id FROM delivery_combo_itens WHERE combo_id = ?', [comboId])).map(r => r.id);
    } catch (readErr) {
      console.error('[DeliveryCombosScreen.reinsertComboItens.read]', readErr);
      return false;
    }
    const newIds = [];
    try {
      for (const item of itens) {
        const r = await db.runAsync(
          'INSERT INTO delivery_combo_itens (combo_id, tipo, item_id, quantidade) VALUES (?, ?, ?, ?)',
          [comboId, item.tipo, item.item_id, safeNum(item.quantidade) || 1]
        );
        if (r?.lastInsertRowId != null) newIds.push(r.lastInsertRowId);
      }
    } catch (insertErr) {
      for (const id of newIds) { try { await db.runAsync('DELETE FROM delivery_combo_itens WHERE id = ?', [id]); } catch (_) {} }
      console.error('[DeliveryCombosScreen.reinsertComboItens.rollback]', insertErr);
      return false;
    }
    for (const id of oldIds) { try { await db.runAsync('DELETE FROM delivery_combo_itens WHERE id = ?', [id]); } catch (_) {} }
    return true;
  }

  // Immediate save for item add/remove/quantity changes (edit mode)
  // Accepts optional override data to avoid race conditions with state updates
  async function autoSaveImmediate(overrideData, origem = 'autoSaveImmediate') {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    const combo = editingComboRef.current;
    const data = overrideData || novoComboRef.current;
    if (!combo || !loaded) return;
    if (!data.nome.trim()) return;
    return salvarComboEditado(combo, data, origem);
  }

  // Save for NEW combos only
  async function salvarNovo() {
    if (salvandoNovo) return;
    if (!novoCombo.nome.trim() || novoCombo.itens.length === 0) {
      // Tour v6 (269): antes não fazia nada. A Precí do topo diz o que falta
      // e o aviso aparece por cima (a Precí pode estar fora da tela).
      setTentouSalvarCombo(true);
      return;
    }
    // APP-38 — loading state: spinner durante request, toast sucesso/erro, otimistic update
    setSaveStatus('saving');
    setSalvandoNovo(true);
    const t0 = Date.now();
    try {
      const db = await getDatabase();
      const res = await db.runAsync(
        'INSERT INTO delivery_combos (nome, preco_venda, embalagens_delivery) VALUES (?, ?, ?)',
        [novoCombo.nome.trim(), parsePrecoInput(novoCombo.preco_venda), embsDeliveryParaSalvar(novoCombo)]
      );
      const comboId = res.lastInsertRowId;
      // Tour v6 (271): itens em paralelo (eram uma ida ao servidor por item, em fila).
      await Promise.all(novoCombo.itens.map((item) => db.runAsync(
        'INSERT INTO delivery_combo_itens (combo_id, tipo, item_id, quantidade) VALUES (?, ?, ?, ?)',
        [comboId, item.tipo, item.item_id, safeNum(item.quantidade) || 1]
      )));
      // APP-38 — otimistic update: insere o combo na lista local antes do reload completo
      const elapsed = Date.now() - t0;
      if (elapsed > 3000 && typeof console !== 'undefined' && console.warn) {
        console.warn('[DeliveryCombos.salvarNovo] save lento:', elapsed, 'ms');
      }
      // AUDITORIA (D6): usa o custo JÁ calculado dos itens no modal em vez de 0.
      // Antes `custo: 0` deixava o card com margem ~100% até o loadData() resolver
      // (custoUnit dos itens já é conhecido aqui via calcSomaItens).
      setCombos(prev => [{ id: comboId, nome: novoCombo.nome.trim(), preco_venda: parsePrecoInput(novoCombo.preco_venda), itens: novoCombo.itens, custo: calcSomaItens() }, ...prev]);
      setShowComboModal(false);
      setEditingCombo(null);
      setNovoCombo({ nome: '', preco_venda: '', itens: [], precoAuto: true });
      // Tour 10 (H19): o rascunho do combo novo ficava no AsyncStorage depois
      // de salvar, e o "+" seguinte restaurava o combo recém-criado já
      // preenchido (risco de duplicar). Salvou → o rascunho acabou.
      try {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        await AsyncStorage.removeItem('deliveryComboDraft');
      } catch (_) {}
      setSaveStatus('saved');
      // Toast de sucesso visível
      try { showSaveSuccess && showSaveSuccess('Combo criado com sucesso'); } catch (_) {}
      setLoaded(false);
      loadData();
    } catch (e) {
      console.error('[DeliveryCombosScreen.salvarNovo]', e);
      setSaveStatus('error');
      showSaveError(mensagemErroSalvar(e, 'Falha ao criar combo. Tente novamente.'));
    } finally {
      setSalvandoNovo(false);
    }
  }

  // Fechar o modal (ou sair da tela) com nome/preço ainda no debounce de 600 ms
  // limpava o timer e a última edição se perdia. Agora grava na hora o que
  // estiver diferente do último estado gravado (pela fila do combo, então
  // o aguardarSalvamento logo depois espera por esta gravação também).
  function descarregarAutoSavePendente() {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    const combo = editingComboRef.current;
    const data = novoComboRef.current;
    if (!combo || !data?.nome?.trim()) return;
    if (!camposComboMudaram(baseSalvaRef.current, data)) return;
    salvarComboEditado(combo, data, 'flushOnClose');
  }
  descarregarAutoSaveRef.current = descarregarAutoSavePendente;

  // Handle closing modal with validation
  function handleCloseModal() {
    const isEditing = editingCombo !== null;

    if (isEditing) {
      // Edit mode: check if name is empty (incomplete)
      if (!novoCombo.nome.trim()) {
        setShowIncompleteModal(true);
        return;
      }
      // Preço novo digitado e ainda não salvo: pergunta (antes gravava sozinho).
      const pvNovo = parsePrecoInput(novoCombo.preco_venda);
      const pvSalvo = Number(precoGravadoComboRef.current) || 0;
      if (!precoComboPendente && pvNovo > 0 && Math.abs(pvNovo - pvSalvo) >= 0.005 && !estaSomenteLeitura()) {
        Alert.alert(
          'Salvar o preço novo?',
          pvSalvo > 0 ? `O preço salvo é ${formatCurrency(pvSalvo)}.` : 'Este combo ainda não tem preço salvo.',
          [
            { text: pvSalvo > 0 ? `Manter ${formatCurrency(pvSalvo)}` : 'Sair sem salvar', style: 'cancel', onPress: () => fecharComboEditado() },
            { text: `Salvar ${formatCurrency(pvNovo)}`, onPress: () => { salvarComboEditado(editingComboRef.current, novoComboRef.current, 'explicito'); fecharComboEditado(); } },
          ]
        );
        return;
      }
      fecharComboEditado();
    } else {
      fecharComboNovoOuPerguntar();
    }
  }

  function fecharComboEditado() {
    {
      const comboId = editingComboRef.current?.id;
      descarregarAutoSavePendente();
      setShowComboModal(false);
      setEditingCombo(null);
      setNovoCombo({ nome: '', preco_venda: '', itens: [] });
      setLoaded(false);
      // Recarrega só depois da gravação em andamento (se houver): no meio da
      // regravação os itens novos e antigos coexistem e a lista mostraria o
      // custo dobrado até o próximo reload.
      aguardarSalvamento(`combo:${comboId}`).then(() => loadData());
    }
  }

  function fecharComboNovoOuPerguntar() {
    {
      // Sessão 28.51: proteção contra perda — se tem nome/itens preenchidos,
      // pergunta confirmação. Antes fechava direto.
      const hasContent = novoCombo.nome.trim() || novoCombo.itens.length > 0 || String(novoCombo.preco_venda || '').trim();
      if (hasContent) {
        // Tour 9 (H16f) / tour 14: janela própria do app em todo lugar (web
        // inclusive), a mesma do voltar do Android e do "Cancelar".
        setConfirmarDescarte(true);
        return;
      }
      fecharComboNovo();
    }
  }

  // Fecha o modal de combo novo DESCARTANDO o rascunho (quem chama já
  // perguntou). Tour 14: antes, com nome preenchido, o "Cancelar" só fechava
  // e o próximo "+" reabria com o rascunho; agora sempre zera estado e draft.
  function fecharComboNovo() {
    setShowComboModal(false);
    setEditingCombo(null);
    setNovoCombo({ nome: '', preco_venda: '', itens: [] });
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      AsyncStorage.removeItem('deliveryComboDraft').catch(() => {});
    } catch (_) {}
  }

  // Incomplete modal actions
  function handleContinueEditing() {
    setShowIncompleteModal(false);
  }

  async function handleDeleteAndExit() {
    setShowIncompleteModal(false);
    const isEditing = editingCombo !== null;
    try {
      if (isEditing && editingCombo.id) {
        await aguardarSalvamento(`combo:${editingCombo.id}`);
        const db = await getDatabase();
        await excluirComboDoBanco(db, editingCombo.id);
      }
      setShowComboModal(false);
      setEditingCombo(null);
      setNovoCombo({ nome: '', preco_venda: '', itens: [] });
      setLoaded(false);
      loadData();
    } catch (e) {
      console.error('[DeliveryCombosScreen.handleDeleteAndExit]', e);
      showSaveError('Falha ao excluir combo. Tente novamente.');
    }
  }

  async function duplicarCombo(combo) {
    // Só leitura: abre a assinatura em vez de duplicar.
    if (!exigirEscrita()) return;
    try {
      const db = await getDatabase();
      // Lê os itens ANTES de criar a cópia e depois da gravação em andamento
      // (no meio dela itens novos e antigos coexistem → a cópia sairia dobrada).
      // Leitura com erro aborta — antes virava `[]` e criava uma cópia vazia.
      await aguardarSalvamento(`combo:${combo.id}`);
      const itens = rowsOrThrow(await db.getAllAsync('SELECT * FROM delivery_combo_itens WHERE combo_id = ?', [combo.id]));
      const result = await db.runAsync('INSERT INTO delivery_combos (nome, preco_venda, embalagens_delivery) VALUES (?,?,?)', [combo.nome + ' (cópia)', combo.preco_venda, parseEmbalagensDelivery(combo.embalagens_delivery)]);
      const newId = result?.lastInsertRowId;
      if (newId) {
        await Promise.all(itens.map(item =>
          db.runAsync('INSERT INTO delivery_combo_itens (combo_id, tipo, item_id, quantidade) VALUES (?,?,?,?)', [newId, item.tipo, item.item_id, item.quantidade])
        ));
      }
      loadData();
      // Sessão 28.53 — feedback visual após duplicar
      showSaveSuccess(`Combo “${combo.nome}” duplicado`);
    } catch (e) {
      console.error('[DeliveryCombosScreen.duplicarCombo]', e);
      showSaveError(mensagemErroSalvar(e, 'Falha ao duplicar combo. Tente novamente.'));
    }
  }

  function removerCombo(id, nome) {
    setConfirmRemove({
      id, nome,
      onConfirm: async () => {
        setConfirmRemove(null);
        await undoDelete.requestDelete({
          id,
          message: `Combo “${nome}” excluído`,
          commit: async () => {
            const db = await getDatabase();
            await excluirComboDoBanco(db, id);
          },
          onCommitted: () => loadData(),
        });
      },
    });
  }

  // Excluir combo e fechar a aba logo em seguida (o commit do "desfazer" roda no
  // pagehide) deixava um combo VAZIO no banco: eram dois requests — itens, depois
  // o combo — e a aba morria entre eles. delivery_combo_itens.combo_id tem
  // ON DELETE CASCADE, então apagar o COMBO primeiro leva os itens no mesmo
  // statement: ou some tudo, ou nada muda (ver utils/gravacaoSegura).
  function excluirComboDoBanco(db, id) {
    return excluirPaiPrimeiro(db, { tabela: 'delivery_combos', id }, [{ tabela: 'delivery_combo_itens', coluna: 'combo_id' }]);
  }

  // Sessão 28.51 — bug crítico do combo: custo era calculado SEMPRE em 'g',
  // ignorando a unidade nativa do item (kg/L/mL/un). Resultado: combo com
  // "1 kg de farinha" virava custo de "1 grama" → 1000x errado em alguns casos.
  // Fix: usar unidade NATIVA do item em ambos os argumentos de calcCustoIngrediente.
  // Também devolvemos a unidade pra exibir na UI ("1 kg", "1 un", etc).
  // Auditoria 2026-09-09: lógica movida para src/utils/comboPricing.js
  // (resolveCustoUnitarioItemCombo), testada em __tests__/comboPricing.test.mjs,
  // e reaproveitada em loadData()/abrirEditarCombo() — antes cada um desses 3
  // lugares tinha sua própria cópia com pequenas diferenças (bug de unidade).
  function getItemCustoEUnidade(tipo, item) {
    return resolveCustoUnitarioItemCombo(tipo, item);
  }

  // Mantido pra retrocompatibilidade (chamadores antigos)
  function getItemCusto(tipo, item) {
    return getItemCustoEUnidade(tipo, item).custo;
  }

  function adicionarItemAoCombo(tipo, item) {
    const { custo: custoUnit, unidade } = getItemCustoEUnidade(tipo, item);
    // Preço de venda avulso (só produto/delivery_produto) — usado no cálculo
    // de "quanto o cliente economiza" comprando o combo em vez dos itens separados.
    const precoVendaAvulso = (tipo === 'produto' || tipo === 'delivery_produto') ? safeNum(item.precoVenda) : 0;
    const newItem = { tipo, item_id: item.id, quantidade: 1, nome: item.nome, custoUnit, unidade, precoVendaAvulso };
    manterPosicaoRef.current = true;
    setCatExpanded(prev => (prev[tipo] ? prev : { ...prev, [tipo]: true }));
    setNovoCombo(prev => {
      // Tour 14: "+" de novo no mesmo item soma na linha (não cria outra).
      const updated = { ...prev, itens: adicionarOuSomarItemCombo(prev.itens, newItem) };
      // Auto-save imediato com dados atualizados (modo edição)
      if (editingComboRef.current && loaded) {
        autoSaveImmediate(updated);
      }
      // Sessão 28.51: também persiste draft em criação (proteção contra perda)
      persistDraftCombo(updated);
      return updated;
    });
  }

  // Sessão 28.51: draft persistido em AsyncStorage durante criação.
  // Restaurado em loadData se houver flag ativa < 30min. Protege contra
  // click-fora acidental, refresh, etc.
  async function persistDraftCombo(data) {
    if (editingComboRef.current) return; // só pra modo criação
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      // Só persistir se tem algo significativo
      const hasContent = (data?.nome && data.nome.trim()) || (data?.itens && data.itens.length > 0);
      if (hasContent) {
        await AsyncStorage.setItem('deliveryComboDraft', JSON.stringify({ data, ts: Date.now() }));
      } else {
        await AsyncStorage.removeItem('deliveryComboDraft');
      }
    } catch (_) {}
  }

  function removerItemDoCombo(index) {
    setNovoCombo(prev => {
      const updated = { ...prev, itens: prev.itens.filter((_, i) => i !== index) };
      if (editingComboRef.current && loaded) {
        autoSaveImmediate(updated);
      }
      persistDraftCombo(updated);
      return updated;
    });
  }

  function alterarQuantidadeItem(index, val) {
    // 🔧 Sessão 28.73 — permite FRAÇÃO. Mantém o valor cru como STRING enquanto
    // o usuário digita (preserva vírgula/ponto) em vez de coagir pra 1 a cada
    // tecla (antes "0," virava "1" → impossível digitar 0,5). safeNum cuida do
    // cálculo; os INSERTs coagem com safeNum(...)||1. (mesmo padrão do EntityCreateModal)
    const cleaned = String(val).replace(/[^0-9.,]/g, '');
    setNovoCombo(prev => {
      const updated = {
        ...prev,
        itens: prev.itens.map((it, i) => i === index ? { ...it, quantidade: cleaned } : it),
      };
      if (editingComboRef.current && loaded) {
        autoSaveImmediate(updated);
      }
      persistDraftCombo(updated);
      return updated;
    });
  }

  // Auditoria 2026-09-09: usa calcCustoTotalCombo (comboPricing.js) — mesma
  // fórmula testada em __tests__/comboPricing.test.mjs.
  function calcSomaItens() {
    return calcCustoTotalCombo(novoCombo.itens);
  }

  const custoTotal = calcSomaItens();
  const precoVendaModal = parsePrecoInput(novoCombo.preco_venda);
  // Auditoria 2026-09-09 — bug de "margem bruta exibida como líquida": o card
  // da lista (renderComboCard/renderDesktopGridCard) rotula "Lucro Líquido" e
  // "Margem Líq." mas calculava só preço−custo, sem descontar despesas fixas e
  // variáveis (contextoFin.fixoPerc/variavelPerc, já carregadas em loadData).
  // Agora o resumo do modal e os cards usam a mesma fórmula líquida
  // (preço − custo − preço×(fixo%+variável%)) que o preço sugerido já usa.
  const lucroCombo = calcLucroLiquidoCombo(precoVendaModal, custoTotal, contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc);
  const margemModal = calcMargemLiquidaCombo(precoVendaModal, custoTotal, contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc) * 100;
  const isEditing = editingCombo !== null;
  const avaliacaoPrecoCombo = isEditing ? avaliarPrecoCombo(novoCombo) : null;
  const precoComboPendente = !!(avaliacaoPrecoCombo && avaliacaoPrecoCombo.precisaConfirmar);

  // Breakdown by type
  // Mesma regra do total (soma das linhas já arredondadas em centavos): o
  // resumo bate com a soma dos valores exibidos em cada item.
  const {
    produtos: custoProdutos,
    insumos: custoInsumos,
    preparos: custoPreparosCombo,
    embalagens: custoEmbalagensCombo,
  } = calcCustoComboPorTipo(novoCombo.itens);
  // APP-22: preço sugerido do combo agora usa fórmula completa (markup divisor) com
  // lucro + custos fixos + variáveis, não mais markup fixo de 35%.
  // Antes: combo de R$ 9,88 sugeria R$ 11; agora ~R$ 22+ porque inclui fixos+variáveis+lucro real.
  const sugCombo = calcularPrecoCombo({
    cmvCombo: custoTotal,
    lucroPerc: contextoFin.lucroPerc,
    fixoPerc: contextoFin.fixoPerc,
    variavelPerc: contextoFin.variavelPerc,
    margemSegurancaPerc: contextoFin.margemSegurancaPerc || 0,
  });
  const precoSugerido = sugCombo?.preco || 0;
  precoSugeridoComboRef.current = precoSugerido;

  // Auditoria 2026-09-09 — "Cliente economiza": soma do preço de venda avulso
  // dos produtos do combo (precoVendaAvulso, preenchido em adicionarItemAoCombo/
  // abrirEditarCombo) menos o preço do combo. Só faz sentido quando há pelo
  // menos um produto com preço avulso > 0 — combo só de ingredientes/embalagens
  // não tem "preço separado" pra comparar.
  const somaPrecoAvulso = calcSomaPrecoAvulsoProdutos(novoCombo.itens);
  const economiaCombo = calcEconomiaCombo(somaPrecoAvulso, precoVendaModal);
  const mostrarEconomia = somaPrecoAvulso > 0 && precoVendaModal > 0 && economiaVisivel(economiaCombo);

  // Combo NOVO, preço ainda não digitado (precoAuto): o campo acompanha o
  // preço sugerido ATUAL, recalculado a cada item/quantidade. Antes era
  // preenchido uma única vez (com a sugestão do 1º item) e ficava velho:
  // combo de R$ 50,67 de custo salvo a R$ 1,20. Combo existente nunca é
  // preenchido (mostra o preço salvo).
  const precoAutoAtual = precoAutoCombo({ qtdItens: novoCombo.itens.length, precoSugerido });
  useEffect(() => {
    if (!showComboModal || editingCombo || !novoCombo.precoAuto) return;
    if (novoCombo.preco_venda === precoAutoAtual) return;
    setNovoCombo(prev => (prev.precoAuto ? { ...prev, preco_venda: precoAutoAtual } : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showComboModal, editingCombo, novoCombo.precoAuto, precoAutoAtual]);
  const precoSugeridoInput = precoSugerido > 0 ? formatarPrecoInputCombo(precoSugerido) : '';
  const podeUsarSugerido = novoCombo.itens.length > 0 && !!precoSugeridoInput
    && parsePrecoInput(novoCombo.preco_venda) !== parsePrecoInput(precoSugeridoInput);

  function usarPrecoSugerido() {
    // Em combo novo volta a acompanhar a sugestão; em edição grava o valor (autosave).
    setNovoCombo(prev => {
      const updated = { ...prev, preco_venda: precoSugeridoInput, precoAuto: !editingComboRef.current };
      persistDraftCombo(updated);
      return updated;
    });
  }

  // ─── RENDER ───────────────────────────────────────────────

  function renderComboCard({ item: combo, index }) {
    const precoV = safeNum(combo.preco_venda);
    const custoC = safeNum(combo.custo);
    // Auditoria 2026-09-09: o card rotula "Lucro Líquido"/"Margem Líq." — antes
    // calculava só preço−custo (margem BRUTA, calcMargem), sem descontar despesas
    // fixas/variáveis (contextoFin), inflando o lucro exibido. Agora usa a mesma
    // fórmula líquida do resumo do modal e do preço sugerido.
    const lucro = calcLucroLiquidoCombo(precoV, custoC, contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc);
    const margem = calcMargemLiquidaCombo(precoV, custoC, contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc) * 100;
    // Preço com centavos arredondados pode ficar meio centavo abaixo da meta
    // (mesma folga de calcLucroPorVenda.margemParaMeta).
    const margemColor = corMargemCombo(precoV > 0
      ? calcMargemLiquidaCombo(precoV + 0.005, custoC, contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc) * 100
      : margem, contextoFin.lucroPerc);
    const comboColor = getComboColor(index);
    const itens = combo.itens || [];
    const itemCount = itens.length;
    // Sessão 28.8 — breakdown por tipo pra subtitle informativo
    const counts = { produto: 0, preparo: 0, materia_prima: 0, embalagem: 0 };
    itens.forEach(it => { if (counts[it.tipo] !== undefined) counts[it.tipo]++; });
    const subtitleParts = [];
    if (counts.produto) subtitleParts.push(`${counts.produto} ${counts.produto === 1 ? 'produto' : 'produtos'}`);
    if (counts.preparo) subtitleParts.push(`${counts.preparo} ${counts.preparo === 1 ? 'receita base' : 'receitas base'}`);
    if (counts.materia_prima) subtitleParts.push(`${counts.materia_prima} ${counts.materia_prima === 1 ? 'ingrediente' : 'ingredientes'}`);
    if (counts.embalagem) subtitleParts.push(`${counts.embalagem} ${counts.embalagem === 1 ? 'embalagem' : 'embalagens'}`);
    // Auditoria 2026-09-09 (item f): a tela precisa mostrar "o número de itens"
    // no card — antes `itemCount` era calculado e nunca usado (dead code).
    // Rodada 5 (H32): "3 unidades" quando o combo é só de produtos (2 brigadeiros
    // + 1 beijinho), em vez de "2 itens · 2 produtos".
    const soProdutos = itemCount > 0 && itens.every(it => it.tipo === 'produto' || it.tipo === 'delivery_produto');
    const unidadesCombo = itens.reduce((a, it) => a + (safeNum(it.quantidade) || 0), 0);
    const subtitle = itemCount === 0
      ? 'Combo vazio'
      : soProdutos && unidadesCombo > 0
        ? `${formatNumberBR(unidadesCombo, Number.isInteger(unidadesCombo) ? 0 : 1)} ${unidadesCombo === 1 ? 'unidade' : 'unidades'}`
        : subtitleParts.join(', ');

    return (
      <TouchableOpacity
        style={styles.comboCardV2}
        onPress={() => abrirEditarCombo(combo)}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={`Editar combo ${combo.nome}`}
      >
        {/* Header: ícone + nome + delete */}
        <View style={styles.comboCardV2Header}>
          <View style={[styles.comboCardV2Icon, { backgroundColor: comboColor + '18', borderColor: comboColor + '40' }]}>
            <Icon name="layers" size={16} color={comboColor} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.comboCardV2Nome} numberOfLines={1}>{combo.nome || '(sem nome)'}</Text>
            <Text style={styles.comboCardV2Subtitle} numberOfLines={1}>{subtitle}</Text>
          </View>
          <TouchableOpacity
            onPress={() => removerCombo(combo.id, combo.nome)}
            style={styles.comboCardV2DeleteBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={`Remover combo ${combo.nome}`}
          >
            <Icon name="trash-2" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Rodada 5 (H32): sem tabela de 4 colunas em caixa alta; uma linha
            com preço e custo e o lucro em verde. */}
        <View style={styles.comboCardV2Metrics}>
          <Text style={styles.comboLinhaTexto} numberOfLines={1}>
            Vende por <Text style={styles.comboLinhaForte}>{formatCurrency(precoV)}</Text>, custa {formatCurrency(custoC)}
          </Text>
          <Text style={[styles.comboLinhaLucro, { color: lucro >= 0 ? colors.primary : colors.error }]}>
            {precoV > 0 ? (lucro >= 0 ? `lucro ${formatCurrency(lucro)}` : `perde ${formatCurrency(Math.abs(lucro))}`) : 'sem preço'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }

  function renderDesktopGridCard({ item: combo, index }) {
    const precoV = safeNum(combo.preco_venda);
    const custoC = safeNum(combo.custo);
    // Auditoria 2026-09-09: mesmo fix de renderComboCard — margem LÍQUIDA (com
    // despesas fixas/variáveis), não bruta.
    const lucro = calcLucroLiquidoCombo(precoV, custoC, contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc);
    const margem = calcMargemLiquidaCombo(precoV, custoC, contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc) * 100;
    // Preço com centavos arredondados pode ficar meio centavo abaixo da meta
    // (mesma folga de calcLucroPorVenda.margemParaMeta).
    const margemColor = corMargemCombo(precoV > 0
      ? calcMargemLiquidaCombo(precoV + 0.005, custoC, contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc) * 100
      : margem, contextoFin.lucroPerc);
    const comboColor = getComboColor(index);
    const itens = combo.itens || [];
    const itemCount = itens.length;
    const counts = { produto: 0, preparo: 0, materia_prima: 0, embalagem: 0 };
    itens.forEach(it => { if (counts[it.tipo] !== undefined) counts[it.tipo]++; });
    const subtitleParts = [];
    if (counts.produto) subtitleParts.push(`${counts.produto} produto${counts.produto > 1 ? 's' : ''}`);
    if (counts.preparo) subtitleParts.push(`${counts.preparo} ${counts.preparo > 1 ? 'receitas base' : 'receita base'}`);
    if (counts.materia_prima) subtitleParts.push(`${counts.materia_prima} ingrediente${counts.materia_prima > 1 ? 's' : ''}`);
    if (counts.embalagem) subtitleParts.push(`${counts.embalagem} ${counts.embalagem > 1 ? 'embalagens' : 'embalagem'}`);
    // Auditoria 2026-09-09 (item f): mostra o número de itens no card (antes
    // itemCount era calculado e nunca usado).
    const subtitle = itemCount === 0
      ? 'Combo vazio'
      : `${itemCount} ${itemCount === 1 ? 'item' : 'itens'} · ${subtitleParts.join(' · ')}`;

    return (
      <TouchableOpacity
        style={[styles.comboCardV2, styles.comboCardV2Desktop]}
        onPress={() => abrirEditarCombo(combo)}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={`Editar combo ${combo.nome}`}
      >
        <View style={styles.comboCardV2Header}>
          <View style={[styles.comboCardV2Icon, { backgroundColor: comboColor + '18', borderColor: comboColor + '40' }]}>
            <Icon name="layers" size={16} color={comboColor} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.comboCardV2Nome} numberOfLines={1}>{combo.nome || '(sem nome)'}</Text>
            <Text style={styles.comboCardV2Subtitle} numberOfLines={1}>{subtitle}</Text>
          </View>
          <TouchableOpacity
            onPress={() => removerCombo(combo.id, combo.nome)}
            style={styles.comboCardV2DeleteBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={`Remover combo ${combo.nome}`}
          >
            <Icon name="trash-2" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <View style={styles.comboCardV2Metrics}>
          <Text style={styles.comboLinhaTexto} numberOfLines={1}>
            Vende por <Text style={styles.comboLinhaForte}>{formatCurrency(precoV)}</Text>, custa {formatCurrency(custoC)}
          </Text>
          <Text style={[styles.comboLinhaLucro, { color: lucro >= 0 ? colors.primary : colors.error }]}>
            {precoV > 0 ? (lucro >= 0 ? `lucro ${formatCurrency(lucro)}` : `perde ${formatCurrency(Math.abs(lucro))}`) : 'sem preço'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }

  // Sessão 28.8 — totais para o header (KPIs rápidos)
  // Tour v6 (282): o combo com exclusão pendente (toast de desfazer) já não conta.
  const combosNaoExcluidos = combos.filter(c => !undoDelete.hiddenIds.has(c.id));
  const totalCombos = combosNaoExcluidos.length;
  // Auditoria 2026-09-09: lucro LÍQUIDO (desconta fixo/variável), igual ao card
  // e ao resumo do modal — antes somava preço−custo (bruto), inflando o "lucro
  // potencial" mostrado no cabeçalho da tela.
  const totalLucroPotencial = combosNaoExcluidos.reduce((acc, c) => {
    const lp = calcLucroLiquidoCombo(safeNum(c.preco_venda), safeNum(c.custo), contextoFin.fixoPerc, contextoFin.variavelPerc, contextoFin.margemSegurancaPerc);
    return acc + (lp > 0 ? lp : 0);
  }, 0);

  return (
    <View style={styles.container}>
      {/* Sessão 28.8 — Header refinado: título + KPIs + search */}
      <View style={[styles.screenHeader, isDesktop && { maxWidth: 1200, alignSelf: 'center', width: '100%' }]}>
        {/* Revisão desktop (23/12/2026): no computador o título "Combos" já está
            na barra de cima; o bloco "Combos e kits" repetia. Fica só a busca,
            com a contagem discreta ao lado. */}
        {isDesktop ? null : (
        <View style={styles.screenHeaderTop}>
          <View style={styles.screenHeaderIconCircle}>
            <Icon name="layers" size={isDesktop ? 22 : 18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.screenHeaderTitle}>Combos e kits</Text>
            </View>
            <Text style={styles.screenHeaderSubtitle}>
              {totalCombos === 0
                ? 'Produtos vendidos juntos, como uma caixinha com 4 brigadeiros'
                : `${totalCombos} ${totalCombos === 1 ? 'combo' : 'combos'}`}
            </Text>
          </View>
        </View>
        )}
        <View style={[styles.screenHeaderSearch, isDesktop && styles.screenHeaderSearchDesktop]}>
          <View style={isDesktop ? { flex: 1, minWidth: 0 } : null}>
            <SearchBar value={busca} onChangeText={setBusca} placeholder="Buscar combo..." />
          </View>
          {isDesktop && totalCombos > 0 ? (
            <Text style={styles.contagemDesktop}>{`${totalCombos} ${totalCombos === 1 ? 'combo' : 'combos'}`}</Text>
          ) : null}
        </View>
      </View>

      {/* Audit P0: error banners */}
      {loadError && (
        <View
          style={styles.errorBanner}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.errorBannerText}>{loadError}</Text>
          <TouchableOpacity
            onPress={loadData}
            style={styles.errorRetryBtn}
            accessibilityRole="button"
            accessibilityLabel="Tentar carregar combos novamente"
          >
            <Text style={styles.errorRetryText}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      )}
      {saveError && (
        <View
          style={styles.errorBanner}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.errorBannerText}>{saveError}</Text>
        </View>
      )}
      {/* Combo list */}
      {isDesktop ? (
        <ScrollView ref={rolagem.ref} {...rolagem.props()} contentContainerStyle={[styles.list, { maxWidth: 1200, alignSelf: 'center', width: '100%', paddingHorizontal: spacing.md }]}>
          {loadError ? null : !listaCarregada ? (
            <Skeleton.List count={4} />
          ) : combosFiltrados.length === 0 ? (
            <EmptyState
              icon={busca.trim() ? 'search' : 'layers'}
              title={busca.trim() ? undefined : 'Nenhum combo criado'}
              semResultado={busca.trim() || null}
              description={busca.trim()
                ? `Não encontramos resultados para “${busca}”.`
                : 'Junte produtos num kit com preço especial, como uma caixa com 4 brigadeiros e 2 beijinhos.'}
              ctaLabel={!busca.trim() ? 'Criar primeiro combo' : undefined}
              onPress={!busca.trim() ? abrirCriarCombo : undefined}
              comPreci={busca.trim() ? null : 'combos'}
            />
          ) : (
            <>
            {faixaPreci}
            <View style={styles.gridContainer}>
              {combosFiltrados.map((combo, index) => (
                <React.Fragment key={combo.id}>
                  {renderDesktopGridCard({ item: combo, index })}
                </React.Fragment>
              ))}
            </View>
            </>
          )}
          <View style={{ height: 20 }} />
        </ScrollView>
      ) : (
        <FlatList
          data={combosFiltrados}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderComboCard}
          contentContainerStyle={styles.list}
          ListHeaderComponent={faixaPreci}
          ListEmptyComponent={loadError ? null : !listaCarregada ? <Skeleton.List count={4} /> : (
            <EmptyState
              icon={busca.trim() ? 'search' : 'layers'}
              title={busca.trim() ? undefined : 'Nenhum combo criado'}
              semResultado={busca.trim() || null}
              description={busca.trim()
                ? `Não encontramos resultados para “${busca}”.`
                : 'Junte produtos num kit com preço especial, como uma caixa com 4 brigadeiros e 2 beijinhos.'}
              ctaLabel={!busca.trim() ? 'Criar primeiro combo' : undefined}
              onPress={!busca.trim() ? abrirCriarCombo : undefined}
              comPreci={busca.trim() ? null : 'combos'}
            />
          )}
          ListFooterComponent={(
            <View style={{ paddingBottom: 20 }}>
              {combosFiltrados.length > 0 && (
                <Text style={styles.comboOndeAparece}>
                  Seus combos também aparecem nos preços do Delivery, nos Relatórios, nas Fichas técnicas e no Ranking de produtos.
                </Text>
              )}
            </View>
          )}
          ref={rolagem.ref}
          {...rolagem.props()}
        />
      )}
      <BotoesRolagem rolagem={rolagem} baixo={combos.length > 0 ? (isDesktop ? 90 : 156) : 24} />

      {/* FAB (rodada 4: some com a lista vazia; o "Criar primeiro combo" já está na tela) */}
      {combos.length > 0 && <FAB onPress={abrirCriarCombo} label={isDesktop ? 'Novo combo' : undefined} />}

      {/* Delete confirmation */}
      <ConfirmDeleteModal
        visible={!!confirmRemove}
        comDesfazer
        isFocused={isFocused}
        titulo="Excluir combo"
        nome={confirmRemove?.nome}
        onConfirm={confirmRemove?.onConfirm}
        onCancel={() => setConfirmRemove(null)}
        confirmLabel="Excluir"
      />

      {/* Create / Edit modal — Sessão 28.8: full-sheet mobile, 2 colunas desktop */}
      <Modal
        visible={showComboModal && isFocused}
        transparent
        animationType={isDesktop ? 'fade' : 'slide'}
        onRequestClose={handleCloseModal}
      >
        {/* App instalado: useKeyboardInset só mede no web; no Android o teclado
            cobria os campos da folha. TecladoNoModal empurra a folha para cima. */}
        <TecladoNoModal>
        {/* Tour 12 (H13): a folha era um TouchableOpacity dentro de outro; o
            de fora pegava o toque e a lista só rolava com arrasto lento. Agora
            o fundo é um Pressable atrás e a folha é uma View comum. */}
        <View
          style={[
            styles.modalOverlay,
            !isDesktop && styles.modalOverlayMobile,
            !isDesktop && keyboardInset > 0 && { paddingBottom: keyboardInset },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={handleCloseModal} accessibilityRole="button" accessibilityLabel="Fechar" />
          <View
            style={[
              styles.modalContent,
              isDesktop ? styles.modalContentDesktop : styles.modalContentMobile,
              !isDesktop && sheetMaxHeight != null && { maxHeight: sheetMaxHeight },
            ]}
          >
            {/* Sessão 28.8 — Modal header com ícone, título e X claro */}
            <View style={styles.modalHeader}>
                <View style={styles.modalHeaderIcon}>
                  <Icon name="layers" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    {isEditing ? (novoCombo.nome || 'Editar combo') : 'Novo combo'}
                  </Text>
                  {isEditing && <SaveStatus status={saveStatus} variant="badge" />}
                </View>
                <TouchableOpacity
                  style={styles.modalHeaderCloseBtn}
                  onPress={handleCloseModal}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Fechar"
                >
                  <Icon name="x" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              {/* Sessão 28.8 — body com 2 colunas no desktop, scroll vertical mobile */}
              <ScrollView
                ref={folhaScrollRef}
                style={styles.modalBody}
                nestedScrollEnabled
                keyboardShouldPersistTaps={TOQUES_COM_TECLADO}
                scrollEventThrottle={16}
                onScroll={(e) => { folhaYRef.current = e.nativeEvent.contentOffset.y; }}
                onContentSizeChange={(_w, h) => {
                  const antes = folhaAlturaRef.current;
                  folhaAlturaRef.current = h;
                  if (!manterPosicaoRef.current) return;
                  manterPosicaoRef.current = false;
                  const delta = h - antes;
                  if (antes > 0 && delta > 0 && !isDesktop) {
                    folhaScrollRef.current?.scrollTo({ y: folhaYRef.current + delta, animated: false });
                  }
                }}
                contentContainerStyle={[
                  { paddingBottom: spacing.md },
                  isDesktop && styles.modalBodyTwoCol,
                ]}
              >
              <View style={isDesktop ? styles.modalColLeft : null}>
              <SomenteLeituraFaixa />
              {/* Tour v5 (261): UMA Precí no topo do combo; começou e falta algo, ela avisa. */}
              {(() => {
                const editando = editingCombo !== null;
                // Tour v7 desktop (037): o que falta só aparece depois de tentar
                // salvar (antes, ao digitar o nome ela já dizia "Faltou… produto").
                const faltas = !editando && tentouSalvarCombo
                  ? [!novoCombo.nome.trim() && 'o nome', novoCombo.itens.length === 0 && 'pelo menos um produto']
                  : (editando && !novoCombo.nome.trim() ? ['o nome'] : []);
                const f = falaFormCombo({ editando, faltas });
                return <PreciDica naJanela texto={f.texto} reacao={f.reacao} style={{ marginBottom: spacing.sm }} />;
              })()}
              <InputField
                label="Nome do combo"
                value={novoCombo.nome}
                onChangeText={(val) => setNovoCombo(prev => {
                  const updated = { ...prev, nome: val };
                  persistDraftCombo(updated);
                  return updated;
                })}
                placeholder={exemploDoCadastro('combo', segmentoConta)}
              />

              <InputField
                label="Preço de venda (R$)"
                value={novoCombo.preco_venda}
                onChangeText={(val) => setNovoCombo(prev => {
                  // A partir daqui o campo é "da usuária": nunca mais
                  // sobrescrever com o preço sugerido automaticamente.
                  // 2ª rodada web 26/12: uma vírgula e 2 casas, senão mantém o anterior.
                  const preco = aceitarDigitacaoDinheiro(prev.preco_venda, val);
                  if (preco === String(prev.preco_venda ?? '') && preco !== val) return prev;
                  const updated = { ...prev, preco_venda: preco, precoAuto: false };
                  persistDraftCombo(updated);
                  return updated;
                })}
                keyboardType="decimal-pad"
                placeholder={precoSugeridoInput || '0,00'}
              />
              {precoComboPendente && (
                <View style={styles.precoComboConferir} accessibilityLiveRegion="polite">
                  <Text style={styles.precoComboConferirT}>
                    {textoPrecoForaDoNormal({ preco: parsePrecoInput(novoCombo.preco_venda), referencia: avaliacaoPrecoCombo.referencia, referenciaEhSugerido: avaliacaoPrecoCombo.referenciaEhSugerido })} {avaliacaoPrecoCombo.semPreco ? 'Ainda não apagamos o preço.' : 'Ainda não salvamos este preço.'}
                  </Text>
                  <Pressable
                    onPress={() => { confirmarPrecoCombo(); autoSaveImmediate(); }}
                    style={styles.precoComboConferirBtn}
                    accessibilityRole="button"
                    accessibilityLabel={rotuloConfirmarPreco(parsePrecoInput(novoCombo.preco_venda))}
                  >
                    <Text style={styles.precoComboConferirBtnT}>{rotuloConfirmarPreco(parsePrecoInput(novoCombo.preco_venda))}</Text>
                  </Pressable>
                </View>
              )}
              {!isEditing && novoCombo.precoAuto && !!novoCombo.preco_venda && (
                <Text style={styles.comboPrecoAutoHint}>
                  Já veio com o preço sugerido, que acompanha os itens até você digitar outro valor.
                </Text>
              )}

              {/* Rodada 6 (H16): os três números em mini-caixas lado a lado, com
                  fundos claros diferentes (custo, preço sugerido, lucro), e uma
                  frase curta embaixo. Antes eram duas caixas altas com número 18-24. */}
              {novoCombo.itens.length > 0 && (
                <View style={styles.comboNumeros}>
                  {/* Tour 7: rosa/coral só para valor negativo; custo fica neutro. */}
                  <View style={[styles.comboMiniCaixa, { backgroundColor: colors.surfaceTint }]}>
                    <Text style={styles.comboMiniRotulo}>Custo dos itens</Text>
                    <Text style={styles.comboMiniValor} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{formatCurrency(custoTotal)}</Text>
                  </View>
                  <View style={[styles.comboMiniCaixa, { backgroundColor: colors.yellowPale + '80' }]}>
                    <Text style={styles.comboMiniRotulo}>Preço sugerido</Text>
                    <Text style={styles.comboMiniValor} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{formatCurrency(precoSugerido)}</Text>
                    {podeUsarSugerido && (
                      <TouchableOpacity
                        onPress={usarPrecoSugerido}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel="Usar o preço sugerido como preço de venda"
                      >
                        <Text style={styles.comboUsarSugeridoText}>Usar</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <View style={[styles.comboMiniCaixa, { backgroundColor: precoVendaModal > 0 && lucroCombo < 0 ? colors.coral + '1A' : colors.success + '14' }]}>
                    <Text style={styles.comboMiniRotulo}>Lucro por combo</Text>
                    <Text
                      style={[styles.comboMiniValor, { color: !(precoVendaModal > 0) ? colors.textSecondary : lucroCombo >= 0 ? colors.primary : colors.error }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {precoVendaModal > 0 ? formatCurrency(lucroCombo) : '\u2014'}
                    </Text>
                  </View>
                </View>
              )}
              {novoCombo.itens.length > 0 && (
                <View style={styles.comboFrases}>
                  <Text style={styles.comboResumoFrase}>
                    {!(precoVendaModal > 0)
                      ? 'Coloque o preço de venda para ver quanto você lucra em cada combo.'
                      : lucroCombo >= 0
                        ? `Já descontados ingredientes, contas do mês e taxas.`
                        : `Nesse preço você perde ${formatCurrency(Math.abs(lucroCombo))} em cada combo, depois de pagar ingredientes, contas e taxas.`}
                  </Text>
                  {/* Tour 10 (H17): sugerido 9,28 × soma dos preços 9,19 sem
                      explicação. O sugerido sai do custo de hoje com a meta de
                      lucro; a soma usa os preços gravados de cada produto. */}
                  {somaPrecoAvulso > 0 && precoSugerido > 0 && Math.abs(precoSugerido - somaPrecoAvulso) >= 0.01 && (
                    <Text style={styles.comboResumoFrase}>
                      {`O preço sugerido (${formatCurrency(precoSugerido)}) sai do custo de hoje com a sua meta de lucro; os produtos separados somam ${formatCurrency(somaPrecoAvulso)} pelos preços que você cobra hoje.`}
                    </Text>
                  )}
                  {mostrarEconomia && (
                    <Text style={styles.comboEconomiaText}>
                      O cliente economiza {formatCurrency(economiaCombo.valor)} ({(economiaCombo.percentual * 100).toFixed(0)}%) em vez de comprar separado.
                    </Text>
                  )}
                  <View style={styles.comboResumoBreakdown}>
                    {custoProdutos > 0 && <Text style={styles.comboResumoBreakdownItem}>Produtos {formatCurrency(custoProdutos)}</Text>}
                    {custoProdutos > 0 && custoInsumos > 0 && <Text style={styles.comboResumoBreakdownSep}>{'\u00B7'}</Text>}
                    {custoInsumos > 0 && <Text style={styles.comboResumoBreakdownItem}>Ingredientes {formatCurrency(custoInsumos)}</Text>}
                    {(custoProdutos > 0 || custoInsumos > 0) && custoPreparosCombo > 0 && <Text style={styles.comboResumoBreakdownSep}>{'\u00B7'}</Text>}
                    {custoPreparosCombo > 0 && <Text style={styles.comboResumoBreakdownItem}>Receitas base {formatCurrency(custoPreparosCombo)}</Text>}
                    {(custoProdutos > 0 || custoInsumos > 0 || custoPreparosCombo > 0) && custoEmbalagensCombo > 0 && <Text style={styles.comboResumoBreakdownSep}>{'\u00B7'}</Text>}
                    {custoEmbalagensCombo > 0 && <Text style={styles.comboResumoBreakdownItem}>Embalagens {formatCurrency(custoEmbalagensCombo)}</Text>}
                  </View>
                </View>
              )}

              <Text style={styles.modalSubtitle}>Itens do combo</Text>
              {novoCombo.itens.length === 0 && (
                <EmptyState
                  compact
                  icon="package"
                  title="Combo vazio"
                  description="Busque e adicione os produtos para montar este combo."
                />
              )}
              {novoCombo.itens.map((item, index) => {
                const badgeInfo = getTipoBadgeInfo(item.tipo);
                const custoUnit = safeNum(item.custoUnit);
                const qtd = safeNum(item.quantidade) || 1;
                // Mesmo valor arredondado que entra no total do combo.
                const totalItem = calcCustoLinhaCombo(item);
                return (
                  <View key={index} style={styles.modalItemV2}>
                    {/* Linha 1 — badge tipo + nome + lixeira */}
                    <View style={styles.modalItemV2Header}>
                      <View style={[styles.tipoBadgeV2, { backgroundColor: badgeInfo.color + '15' }]}>
                        <Text style={[styles.tipoBadgeV2Text, { color: badgeInfo.color }]}>{badgeInfo.label}</Text>
                      </View>
                      <Text style={styles.modalItemV2Name} numberOfLines={1}>{item.nome}</Text>
                      <TouchableOpacity
                        onPress={() => removerItemDoCombo(index)}
                        style={styles.modalItemV2DeleteBtn}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Remover ${item.nome}`}
                      >
                        <Icon name="trash-2" size={15} color={colors.textSecondary} />
                      </TouchableOpacity>
                    </View>
                    {/* Linha 2 — stepper + custo */}
                    <View style={styles.modalItemV2Footer}>
                      <View style={styles.stepperV2}>
                        <TouchableOpacity
                          style={styles.stepperV2Btn}
                          onPress={() => alterarQuantidadeItem(index, String(Math.max(1, qtd - 1)))}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel="Diminuir quantidade"
                        >
                          <Icon name="minus" size={14} color={colors.text} />
                        </TouchableOpacity>
                        <TextInput
                          value={String(item.quantidade)}
                          onChangeText={(val) => alterarQuantidadeItem(index, val)}
                          keyboardType="decimal-pad"
                          style={styles.stepperV2Input}
                          accessibilityLabel="Quantidade"
                        />
                        <TouchableOpacity
                          style={styles.stepperV2Btn}
                          onPress={() => alterarQuantidadeItem(index, String(qtd + 1))}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel="Aumentar quantidade"
                        >
                          <Icon name="plus" size={14} color={colors.text} />
                        </TouchableOpacity>
                      </View>
                      {/* Sessão 28.54: unidade FORA do stepper (era visualmente "colada" no botão +). */}
                      {item.unidade && (
                        <View style={styles.unidadeBadgeCombo}>
                          <Text style={styles.unidadeBadgeComboText}>{item.unidade}</Text>
                        </View>
                      )}
                      <View style={{ flex: 1, alignItems: 'flex-end' }}>
                        <Text style={styles.modalItemV2CustoTotal}>{formatCurrency(totalItem)}</Text>
                        {qtd > 1 && (
                          <Text style={styles.modalItemV2CustoUnit}>{rotuloCustoUnitCombo(custoUnit, qtd, totalItem)}</Text>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}

              {/* Embalagens de delivery do combo. Sem lista própria, o combo usa no
                  delivery as embalagens de delivery de cada produto que leva. */}
              {(() => {
                const embsDel = novoCombo.embalagensDelivery || [];
                const linhas = embsDel.map(e => {
                  const emb = allEmbalagens.find(x => x.id === e.id) || null;
                  const preco = emb ? safeNum(emb.preco_unitario) : 0;
                  const apagada = !emb && allEmbalagens.length > 0;
                  return {
                    id: e.id,
                    quantidade: e.quantidade,
                    nome: emb?.nome || (apagada ? 'Embalagem apagada' : 'Embalagem'),
                    apagada,
                    preco,
                    custo: preco * parseInputValue(e.quantidade),
                  };
                });
                const custoProprio = linhas.reduce((a, l) => a + l.custo, 0);
                const custoDosProdutos = novoCombo.itens
                  .filter(i => i.tipo === 'produto')
                  .reduce((a, i) => a + safeNum(allProdutos.find(p => p.id === i.item_id)?.embDeliveryCusto) * (safeNum(i.quantidade) || 1), 0);
                const custoEmbDelivery = linhas.length > 0 ? custoProprio : custoDosProdutos;
                const opcoes = allEmbalagens.filter(e => !buscaEmbDelivery.trim() || normalizeSearch(e.nome).includes(normalizeSearch(buscaEmbDelivery)));
                const btnCadastrar = {
                  flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10,
                  borderRadius: 6, borderWidth: 1, borderColor: colors.primary + '40', backgroundColor: colors.primary + '10',
                };
                return (
                  <View style={styles.comboResumo}>
                    <View style={styles.comboResumoHeader}>
                      <Icon name="truck" size={14} color={colors.primary} />
                      <Text style={styles.comboResumoTitle}>Embalagens do delivery</Text>
                    </View>
                    {linhas.length === 0 && (
                      <Text style={{ fontSize: fonts.small, color: colors.textSecondary, lineHeight: 18, marginBottom: spacing.sm }}>
                        {custoDosProdutos > 0
                          ? `Este combo ainda não tem embalagem própria. No delivery ele usa as embalagens de cada produto: ${formatCurrency(custoDosProdutos)}.`
                          : 'Nenhuma embalagem de delivery neste combo nem nos produtos dele.'}
                      </Text>
                    )}
                    {linhas.map(l => (
                      <View
                        key={l.id}
                        style={{
                          flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
                          backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
                          borderRadius: borderRadius.sm, paddingVertical: 6, paddingHorizontal: spacing.sm, marginBottom: 6,
                        }}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ fontSize: fonts.regular, color: l.apagada ? colors.error : colors.text }} numberOfLines={1}>{l.nome}</Text>
                          <Text style={{ fontSize: fonts.tiny, color: colors.textSecondary }} numberOfLines={1}>
                            {l.apagada ? 'Não existe mais, remova da lista' : `${formatCurrency(l.preco)} cada • ${formatCurrency(l.custo)} no pedido`}
                          </Text>
                        </View>
                        <TextInput
                          value={String(l.quantidade ?? '')}
                          onChangeText={(v) => atualizarEmbsDelivery(lista => lista.map(e => (e.id === l.id ? { ...e, quantidade: String(v).replace(/[^0-9.,]/g, '') } : e)))}
                          keyboardType="decimal-pad"
                          {...selecionarTudoAoFocarProps(Platform.OS)}
                          accessibilityLabel={`Quantidade de ${l.nome}`}
                          style={{
                            width: 56, textAlign: 'center', backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
                            borderRadius: borderRadius.sm, paddingVertical: 6, paddingHorizontal: 4, fontSize: fonts.regular, color: colors.text,
                          }}
                          placeholder="1"
                          placeholderTextColor={colors.placeholder}
                        />
                        <TouchableOpacity hitSlop={hitSlopPara(24)}
                          onPress={() => atualizarEmbsDelivery(lista => lista.filter(e => e.id !== l.id))}
                          accessibilityRole="button"
                          accessibilityLabel={`Remover ${l.nome} do delivery`}
                          style={{ padding: 4 }}
                        >
                          <Icon name="x" size={16} color={colors.error} />
                        </TouchableOpacity>
                      </View>
                    ))}
                    {!embDeliveryAberto && (
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                          borderWidth: 1, borderColor: colors.primary + '60', borderStyle: 'dashed',
                          borderRadius: borderRadius.sm, height: 36, paddingHorizontal: spacing.sm, marginBottom: spacing.sm,
                        }}
                        onPress={() => { setBuscaEmbDelivery(''); setEmbDeliveryAberto(true); }}
                        accessibilityRole="button"
                        accessibilityLabel="Adicionar embalagens do delivery ao combo"
                      >
                        <Icon name="plus" size={14} color={colors.primary} />
                        <Text style={{ fontSize: 13, color: colors.primary, fontFamily: fontFamily.semiBold }}>
                          {linhas.length > 0 ? 'Adicionar mais embalagens' : 'Adicionar embalagens'}
                        </Text>
                      </TouchableOpacity>
                    )}
                    {embDeliveryAberto && (
                      <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.sm, backgroundColor: colors.surface, marginBottom: spacing.sm, overflow: 'hidden' }}>
                        <TextInput
                          value={buscaEmbDelivery}
                          onChangeText={setBuscaEmbDelivery}
                          placeholder="Buscar embalagem..."
                          placeholderTextColor={colors.placeholder}
                          style={{ padding: spacing.sm + 2, fontSize: fonts.regular, color: colors.text, borderBottomWidth: 1, borderBottomColor: colors.border }}
                        />
                        <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                          {opcoes.map(e => {
                            const marcada = embsDel.some(x => x.id === e.id);
                            return (
                              <TouchableOpacity
                                key={e.id}
                                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border + '80' }}
                                onPress={() => atualizarEmbsDelivery(lista => (
                                  lista.some(x => x.id === e.id)
                                    ? lista.filter(x => x.id !== e.id)
                                    : [...lista, { id: e.id, quantidade: '1' }]
                                ))}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: marcada }}
                                accessibilityLabel={e.nome}
                              >
                                <Icon
                                  name={marcada ? 'check-square' : 'square'}
                                  size={18}
                                  color={marcada ? colors.primary : colors.textSecondary}
                                  style={{ marginRight: spacing.sm }}
                                />
                                <Text style={{ flex: 1, fontSize: fonts.regular, color: colors.text }} numberOfLines={1}>{e.nome}</Text>
                                <Text style={{ fontSize: fonts.small, color: colors.textSecondary }}>{formatCurrency(safeNum(e.preco_unitario))}</Text>
                              </TouchableOpacity>
                            );
                          })}
                          {opcoes.length === 0 && (
                            <Text style={{ color: colors.textSecondary, fontSize: fonts.small, textAlign: 'center', padding: spacing.md }}>
                              {allEmbalagens.length === 0 ? 'Nenhuma embalagem cadastrada ainda.' : 'Nenhuma embalagem encontrada.'}
                            </Text>
                          )}
                        </ScrollView>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.sm, backgroundColor: colors.primary + '06' }}>
                          <TouchableOpacity
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 }}
                            onPress={() => setCadastroEmbDeliveryVisible(true)}
                            accessibilityRole="button"
                            accessibilityLabel="Cadastrar nova embalagem para o delivery"
                          >
                            <Icon name="plus-circle" size={14} color={colors.primary} />
                            <Text style={{ fontSize: fonts.small, color: colors.primary, fontFamily: fontFamily.semiBold }}>Cadastrar embalagem</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={{ backgroundColor: colors.primary, borderRadius: borderRadius.sm, paddingVertical: 6, paddingHorizontal: spacing.md }}
                            onPress={() => { setEmbDeliveryAberto(false); setBuscaEmbDelivery(''); }}
                            accessibilityRole="button"
                            accessibilityLabel="Concluir seleção de embalagens"
                          >
                            <Text style={{ fontSize: fonts.small, color: '#fff', fontFamily: fontFamily.bold }}>
                              {embsDel.length > 0 ? `Concluir (${embsDel.length})` : 'Concluir'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                    {custoEmbDelivery > 0 && (
                      <Text style={{ fontSize: fonts.small, color: colors.text, marginBottom: spacing.xs }}>
                        Custo no delivery: {formatCurrency(custoTotal)} + {formatCurrency(custoEmbDelivery)} de embalagens = <Text style={{ fontFamily: fontFamily.semiBold }}>{formatCurrency(custoTotal + custoEmbDelivery)}</Text>
                      </Text>
                    )}
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
                      <Text style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 16, flex: 1, minWidth: 180 }}>
                        {linhas.length > 0
                          ? 'Estas embalagens valem para o combo inteiro e substituem as de cada produto. Não tem a embalagem cadastrada? Cadastre aqui.'
                          : 'O combo vai numa sacola ou caixa só? Escolha as embalagens dele. Não tem a embalagem cadastrada? Cadastre aqui.'}
                      </Text>
                      <TouchableOpacity
                        style={btnCadastrar}
                        onPress={() => setCadastroEmbDeliveryVisible(true)}
                        accessibilityRole="button"
                        accessibilityLabel="Cadastrar nova embalagem para o delivery"
                      >
                        <Icon name="plus" size={11} color={colors.primary} />
                        <Icon name="package" size={11} color={colors.primary} />
                        <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.primary }}>Cadastrar embalagem</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })()}

              </View>{/* /modalColLeft */}

              <View style={isDesktop ? styles.modalCol : null}>
              <Text style={styles.modalSubtitle}>Adicionar itens</Text>

              <SearchBar
                value={buscaItem}
                onChangeText={setBuscaItem}
                placeholder="Buscar..."
                inset="modal"
              />

              {/* Sessão 28.8 — chips de filtro por tipo (touch targets WCAG 36pt) */}
              {/* Tour 7 (H17): uma linha só, com rolagem lateral (quebrava em 2 linhas). */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.tipoFilterScroll}
                contentContainerStyle={styles.tipoFilterRow}
                keyboardShouldPersistTaps="handled"
              >
                {[
                  { key: 'todos', label: 'Tudo', icon: 'grid' },
                  { key: 'produto', label: 'Produtos', icon: 'tag' },
                  { key: 'preparo', label: 'Receitas base', icon: 'pot' },
                  { key: 'materia_prima', label: 'Ingredientes', icon: 'shopping-bag' },
                  { key: 'embalagem', label: 'Embalagens', icon: 'package' },
                ].map(opt => {
                  const isActive = (filtroTipoItem || 'todos') === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.tipoFilterChip, isActive && styles.tipoFilterChipActive]}
                      onPress={() => setFiltroTipoItem(opt.key === 'todos' ? null : opt.key)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      accessibilityLabel={opt.label}
                    >
                      <Icon name={opt.icon} size={12} color={isActive ? '#fff' : colors.textSecondary} duotone={!isActive} style={{ marginRight: 4 }} />
                      <Text style={[styles.tipoFilterChipText, isActive && styles.tipoFilterChipTextActive]} numberOfLines={1}>{opt.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {(() => {
                const termo = buscaItem.trim().toLowerCase();
                const tipoOn = (t) => !filtroTipoItem || filtroTipoItem === t;
                const filteredProdutos = tipoOn('produto') ? allProdutos.filter(p => !termo || p.nome.toLowerCase().includes(termo)) : [];
                const filteredMaterias = tipoOn('materia_prima') ? allMaterias.filter(m => !termo || m.nome.toLowerCase().includes(termo)) : [];
                const filteredEmbalagens = tipoOn('embalagem') ? allEmbalagens.filter(e => !termo || e.nome.toLowerCase().includes(termo)) : [];
                const filteredPreparos = tipoOn('preparo') ? allPreparos.filter(p => !termo || p.nome.toLowerCase().includes(termo)) : [];

                const renderRow = (item, key, tipo, custoFn) => {
                  const badgeInfo = getTipoBadgeInfo(tipo);
                  const custo = custoFn ? custoFn(item) : 0;
                  return (
                    <TouchableOpacity
                      key={key}
                      style={styles.modalAddItemV2}
                      onPress={() => adicionarItemAoCombo(tipo, item)}
                      activeOpacity={0.65}
                      accessibilityRole="button"
                      accessibilityLabel={`Adicionar ${item.nome}`}
                    >
                      <View style={[styles.modalAddItemV2Badge, { backgroundColor: badgeInfo.color + '15' }]}>
                        <Text style={[styles.modalAddItemV2BadgeText, { color: badgeInfo.color }]}>{badgeInfo.label}</Text>
                      </View>
                      <Text style={styles.modalAddItemV2Name} numberOfLines={1}>{item.nome}</Text>
                      {custo > 0 && (
                        <Text style={styles.modalAddItemV2Custo}>{formatCurrency(custo)}</Text>
                      )}
                      <View style={styles.modalAddItemV2PlusBtn}>
                        <Icon name="plus" size={14} color={colors.primary} />
                      </View>
                    </TouchableOpacity>
                  );
                };

                const total = filteredProdutos.length + filteredMaterias.length + filteredEmbalagens.length + filteredPreparos.length;

                if (total === 0) {
                  return (
                    <Text style={styles.modalEmptyResults}>
                      {termo ? `Nenhum resultado para “${buscaItem}”` : 'Nenhum item disponível para adicionar'}
                    </Text>
                  );
                }

                // Sessão 28.9 — Header colapsável: setinha + nome + count
                // Quando user busca, força aberto pra mostrar resultados.
                const renderCatBlock = (key, label, items, renderFn) => {
                  if (!items || items.length === 0) return null;
                  const expanded = !!termo || catExpanded[key];
                  return (
                    <View style={styles.modalCatBlock}>
                      <TouchableOpacity
                        style={styles.modalCatHeader}
                        onPress={() => toggleCat(key)}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityState={{ expanded }}
                        accessibilityLabel={`${label}, ${items.length} ${items.length === 1 ? 'item' : 'itens'}`}
                      >
                        <Icon
                          name={expanded ? 'chevron-down' : 'chevron-right'}
                          size={14}
                          color={colors.textSecondary}
                        />
                        <Text style={styles.modalCatHeaderLabel}>{label}</Text>
                        <View style={styles.modalCatHeaderCount}>
                          <Text style={styles.modalCatHeaderCountText}>{items.length}</Text>
                        </View>
                      </TouchableOpacity>
                      {expanded && items.map(renderFn)}
                    </View>
                  );
                };

                return (
                  <>
                    {/* Auditoria 2026-09-09: `preco_venda`/`custo_total` não existem nesses
                        objetos (allProdutos usa `precoVenda`; preparos não têm `custo_total`
                        carregado aqui) — a dica de preço/custo ao lado do item nunca aparecia
                        (sempre 0). Produtos: mostra preço de venda avulso; receitas base: custo
                        de 1 unidade nativa via resolveCustoUnitarioItemCombo. */}
                    {renderCatBlock('produto', 'Produtos', filteredProdutos, (p) => renderRow(p, `prod-${p.id}`, 'produto', (x) => safeNum(x.precoVenda)))}
                    {renderCatBlock('preparo', 'Receitas base', filteredPreparos, (pr) => renderRow(pr, `prep-${pr.id}`, 'preparo', (x) => resolveCustoUnitarioItemCombo('preparo', x).custo))}
                    {renderCatBlock('materia_prima', 'Ingredientes', filteredMaterias, (m) => renderRow(m, `mp-${m.id}`, 'materia_prima', (x) => safeNum(x.preco_por_kg)))}
                    {renderCatBlock('embalagem', 'Embalagens', filteredEmbalagens, (e) => renderRow(e, `emb-${e.id}`, 'embalagem', (x) => safeNum(x.preco_unitario)))}
                  </>
                );
              })()}

              </View>{/* /modalCol direita */}
              </ScrollView>

              {/* Sessão 28.8 — Footer sticky-like com hierarquia clara */}
              {isEditing ? (
                <RodapeSeguro style={styles.editModalFooter}>
                  {novoCombo.nome.trim() !== '' && (
                    <TouchableOpacity
                      style={styles.duplicarBtn}
                      onPress={async () => {
                        await duplicarCombo(editingCombo);
                        setShowComboModal(false);
                        setEditingCombo(null);
                        setNovoCombo({ nome: '', preco_venda: '', itens: [] });
                        setLoaded(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Duplicar combo"
                    >
                      <Icon name="copy" size={14} color={colors.textSecondary} />
                      <Text style={styles.duplicarBtnText}>Duplicar combo</Text>
                    </TouchableOpacity>
                  )}
                  <View style={styles.editModalFooterRow}>
                    <TouchableOpacity
                      style={styles.modalCloseBtnFull}
                      onPress={handleCloseModal}
                      accessibilityRole="button"
                      accessibilityLabel={precoComboPendente ? 'Fechar sem salvar o preço novo' : 'Fechar'}
                    >
                      <Text style={styles.modalCloseText}>Fechar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.saveBackBtn}
                      onPress={async () => {
                        // Só leitura: o autosave não grava, então abre a assinatura.
                        if (!exigirEscrita()) return;
                        const salvarEVoltar = async () => {
                          try { await autoSaveImmediate(undefined, 'explicito'); } catch(e) { console.error('[DeliveryCombosScreen.saveBackBtn]', e); }
                          handleCloseModal();
                        };
                        // Preço vazio ou fora do normal: pergunta antes de gravar.
                        if (precoComboPendente) {
                          const pv = parsePrecoInput(novoCombo.preco_venda);
                          Alert.alert(
                            'Confira o preço',
                            textoPrecoForaDoNormal({ preco: pv, referencia: avaliacaoPrecoCombo.referencia, referenciaEhSugerido: avaliacaoPrecoCombo.referenciaEhSugerido }),
                            [
                              { text: 'Corrigir', style: 'cancel' },
                              { text: rotuloConfirmarPreco(pv), onPress: () => { confirmarPrecoCombo(); salvarEVoltar(); } },
                            ]
                          );
                          return;
                        }
                        await salvarEVoltar();
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Salvar e voltar"
                    >
                      <Icon name="check" size={16} color="#fff" />
                      <Text style={styles.saveBackBtnText}>Salvar e voltar</Text>
                    </TouchableOpacity>
                  </View>
                </RodapeSeguro>
              ) : (
                <>
                {/* Tour v6 (269): o aviso fica junto do botão (a Precí do topo pode estar fora da tela). */}
                {tentouSalvarCombo && (!novoCombo.nome.trim() || novoCombo.itens.length === 0) ? (
                  <Text style={styles.avisoSalvarCombo} accessibilityRole="alert" accessibilityLiveRegion="polite">
                    {falaFormCombo({ faltas: [!novoCombo.nome.trim() && 'o nome', novoCombo.itens.length === 0 && 'pelo menos um produto'] }).texto}
                  </Text>
                ) : null}
                <RodapeSeguro style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={handleCloseModal}
                    accessibilityRole="button"
                    accessibilityLabel="Cancelar"
                  >
                    <Text style={styles.modalCancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalSaveBtn, salvandoNovo && { opacity: 0.7 }]}
                    onPress={salvarNovo}
                    disabled={salvandoNovo}
                    accessibilityRole="button"
                    accessibilityLabel={salvandoNovo ? 'Salvando combo' : 'Salvar combo'}
                    accessibilityState={{ busy: salvandoNovo, disabled: salvandoNovo }}
                  >
                    {salvandoNovo ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="check" size={14} color="#fff" />}
                    <Text style={styles.modalSaveText}>{salvandoNovo ? 'Salvando…' : 'Salvar combo'}</Text>
                  </TouchableOpacity>
                </RodapeSeguro>
                </>
              )}
          </View>
        </View>
        </TecladoNoModal>
        {/* Cadastro de embalagem em cascata: o formulário completo abre empilhado
            por cima do combo e a embalagem criada já entra nas do delivery. */}
        <ScreenInModal
          visible={cadastroEmbDeliveryVisible}
          screen={EmbalagemFormScreen}
          params={{
            __name: 'EmbalagemForm',
            asModal: true,
            onSavedModal: (em) => {
              setCadastroEmbDeliveryVisible(false);
              if (!em || typeof em !== 'object' || !em.id) return;
              setAllEmbalagens(prev => (prev.some(e => e.id === em.id) ? prev : [...prev, { id: em.id, nome: em.nome, preco_unitario: em.preco_unitario }]));
              atualizarEmbsDelivery(lista => (lista.some(e => e.id === em.id) ? lista : [...lista, { id: em.id, quantidade: '1' }]));
            },
            onCloseModal: () => setCadastroEmbDeliveryVisible(false),
          }}
          onClose={() => setCadastroEmbDeliveryVisible(false)}
        />
      </Modal>

      {/* Tour v5 (178): descartar no padrão único (ConfirmDeleteModal), com a Precí triste. */}
      <ConfirmDeleteModal
        visible={confirmarDescarte}
        reacao="descartar"
        titulo="Descartar este combo?"
        mensagem="O que você preencheu vai ser perdido."
        confirmLabel="Descartar"
        onConfirm={() => { setConfirmarDescarte(false); fecharComboNovo(); }}
        onCancel={() => setConfirmarDescarte(false)}
      />

      {/* Modal de campos incompletos */}
      <Modal visible={showIncompleteModal} transparent animationType="fade" onRequestClose={handleContinueEditing}>
        <View style={styles.incompleteOverlay}>
          <View style={styles.incompleteModal}>
            {/* Tour v5: a Precí no lugar do ícone (regra 1: ela é a porta-voz). */}
            <PreciReacao naJanela reacao="ops" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>Campos obrigatórios</Text>
            <Text style={styles.incompleteDesc}>
              O nome do combo é obrigatório. Deseja continuar editando ou excluir este combo?
            </Text>
            <TouchableOpacity
              style={styles.incompleteBtnEdit}
              onPress={handleContinueEditing}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Continuar editando"
            >
              <Icon name="edit-2" size={15} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Continuar editando</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.incompleteBtnDelete}
              onPress={handleDeleteAndExit}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Excluir combo"
            >
              <Icon name="trash-2" size={15} color={colors.error} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnDeleteText}>Excluir combo</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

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

  // Audit P0: error banners
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#fef2f2',
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    // Tour 10 (H18): mesma margem lateral dos cartões (layout.screenX).
    marginHorizontal: layout.screenX, marginTop: spacing.xs,
    borderRadius: 4,
  },
  // Tour 11 (H15): a faixa de sucesso tem o mesmo contorno dos cartões (borda
  // de 1 px em volta e cantos de 12) — a tarja de 3 px à esquerda a deixava
  // visualmente deslocada para fora da coluna dos cartões.
  successBanner: {
    backgroundColor: '#dcfce7',
    borderLeftWidth: 1, borderWidth: 1, borderColor: '#86efac', borderLeftColor: '#86efac',
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: spacing.sm,
    marginTop: spacing.sm, marginBottom: -4,
  },
  errorBannerText: {
    flex: 1,
    color: '#991b1b',
    fontSize: fonts.small,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
  },
  errorRetryBtn: {
    paddingHorizontal: spacing.sm, paddingVertical: 4,
    backgroundColor: '#dc2626', borderRadius: 4, marginLeft: spacing.xs,
  },
  errorRetryText: {
    color: '#fff', fontSize: fonts.tiny, fontWeight: '700',
    fontFamily: fontFamily.bold,
  },

  // Header (legacy)
  headerBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  // Sessão 28.8 — Header refinado da tela
  screenHeader: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  screenHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  screenHeaderIconCircle: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primary + '12',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.primary + '30',
  },
  screenHeaderTitle: {
    fontSize: 16,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    lineHeight: 20,
  },
  screenHeaderSubtitle: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 14,
    marginTop: 1,
  },
  screenHeaderSearch: {
    paddingHorizontal: 4,
  },
  screenHeaderSearchDesktop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  contagemDesktop: { fontSize: 13, fontFamily: fontFamily.medium, color: colors.textSecondary },

  // List
  list: { paddingTop: 12, paddingBottom: 80 },

  // Combo row (MateriasPrimas pattern)
  // Sessão 28.8 — Cards de combo V2 (informativos com 4 métricas)
  comboCardV2: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: layout.screenX,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  // Override aplicado inline no desktop pelo renderDesktopGridCard
  // Sessão 28.8 — flexGrow 0 + maxWidth pra evitar card sozinho na última
  // linha esticar pra width inteira do container.
  comboCardV2Desktop: {
    minWidth: 280,
    maxWidth: 380,
    flexBasis: 320,
    flexGrow: 0,
    flexShrink: 1,
    marginHorizontal: 0,
    marginBottom: 0,
  },
  comboCardV2Header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  comboCardV2Icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  comboCardV2Nome: {
    fontSize: 14,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  comboCardV2Subtitle: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 14,
  },
  comboCardV2DeleteBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comboLinhaTexto: { flex: 1, fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.regular },
  comboLinhaForte: { color: colors.text, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  comboLinhaLucro: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  comboCardV2Metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  comboCardV2Metric: {
    flex: 1,
    minWidth: '22%',
    paddingVertical: 2,
  },
  comboCardV2MetricLabel: {
    fontSize: 11,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  comboCardV2MetricValue: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    color: colors.text,
  },
  comboCardV2Badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  comboCardV2BadgeText: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },
  // Item dentro do modal (item do combo) V2 — stepper, melhor hierarquia
  modalItemV2: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalItemV2Header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  modalItemV2Name: {
    flex: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  modalItemV2DeleteBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalItemV2Footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  // Sessão 28.54: badge da unidade SEPARADO do stepper (antes o texto colava no "+").
  unidadeBadgeCombo: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: colors.primary + '12',
    minWidth: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unidadeBadgeComboText: {
    fontSize: 11,
    color: colors.primary,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
  modalItemV2CustoTotal: {
    fontSize: fonts.small,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
  },
  modalItemV2CustoUnit: {
    fontSize: 11,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  // Stepper [- N +]
  stepperV2: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  // Android: TextInput de 32 dp cortava o número (padding vertical padrão).
  stepperV2Btn: {
    width: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperV2Input: {
    width: 48,
    height: 40,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    color: colors.text,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
    paddingVertical: 0,
  },
  // Badge de tipo V2 (mais visível)
  tipoBadgeV2: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  tipoBadgeV2Text: {
    fontSize: 10,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  // Filtro tipo (chips) no modal
  tipoFilterScroll: {
    flexGrow: 0,
    marginTop: 6,
    marginBottom: spacing.sm,
  },
  tipoFilterRow: {
    flexDirection: 'row',
    gap: 6,
    paddingRight: spacing.sm,
  },
  tipoFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 30,
  },
  tipoFilterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tipoFilterChipText: {
    fontSize: 11,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  tipoFilterChipTextActive: {
    color: '#fff',
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
  // Categoria block (Produtos / Preparos / etc)
  modalCatBlock: {
    marginTop: spacing.sm,
  },
  // Sessão 28.9 — Header colapsável da categoria
  modalCatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: colors.background,
    gap: 6,
    minHeight: 36,
  },
  modalCatHeaderLabel: {
    flex: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  modalCatHeaderCount: {
    minWidth: 22,
    height: 18,
    paddingHorizontal: 6,
    borderRadius: 9,
    backgroundColor: colors.primary + '15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCatHeaderCountText: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
    color: colors.primary,
  },
  // Linha de adicionar item V2 (touch target adequado, badge tipo, custo)
  modalAddItemV2: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: colors.background,
    borderRadius: borderRadius.sm,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 44,
  },
  modalAddItemV2Badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  modalAddItemV2BadgeText: {
    fontSize: 10,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  modalAddItemV2Name: {
    flex: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.text,
  },
  modalAddItemV2Custo: {
    fontSize: 11,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  modalAddItemV2PlusBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary + '15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalEmptyResults: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.md,
    fontStyle: 'italic',
  },
  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface,
    paddingVertical: 10, paddingLeft: spacing.sm + 2, paddingRight: 4,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 3, elevation: 1,
  },

  // Avatar
  avatar: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
    marginRight: spacing.sm,
  },
  avatarText: {
    fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700',
  },

  // Info
  rowInfo: {
    flex: 1, marginRight: spacing.sm,
  },
  rowNome: {
    fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.text,
  },
  rowSubtitle: {
    fontSize: 11, fontFamily: fontFamily.regular,
    color: colors.textSecondary, marginTop: 1,
  },

  // Price + margin
  rowRight: {
    alignItems: 'flex-end', marginRight: 2,
  },
  rowPreco: {
    fontSize: 14, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.primary,
  },
  margemBadge: {
    paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6, marginTop: 2,
  },
  margemBadgeText: {
    fontSize: 10, fontFamily: fontFamily.bold, fontWeight: '700',
  },

  // Delete
  deleteBtn: {
    padding: 8,
  },

  // Sessão 28.8 — Modal refinado: full-sheet mobile, centrado desktop
  // Sessão 28.53 — alinhado ao padrão visual de EntityCreateModal (cores, paddings, shadow)
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center',
    ...Platform.select({ web: { zIndex: 1000 }, default: {} }),
  },
  modalOverlayMobile: {
    justifyContent: 'flex-end', // sheet vindo de baixo
    alignItems: 'stretch',
    padding: 0,
  },
  modalContent: {
    backgroundColor: colors.surface,
    overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 20px 60px rgba(0,0,0,0.18)' },
      default: { elevation: 12 },
    }),
  },
  modalContentDesktop: {
    width: '92%',
    maxWidth: 1100,
    maxHeight: '88%',
    borderRadius: borderRadius.lg,
  },
  modalContentMobile: {
    width: '100%',
    maxHeight: '92%',
    borderTopLeftRadius: borderRadius.lg,
    borderTopRightRadius: borderRadius.lg,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  // Sessão 28.8 — body com 2 colunas desktop / vertical mobile
  // Sessão 28.53 — paddings alinhados ao EntityCreateModal
  // #4 (Android): a folha só tem maxHeight (sem altura), então um ScrollView
  // com flex: 1 colapsava para 0 no Yoga nativo e o "Novo combo" abria vazio.
  // Sem flexGrow ele mede o conteúdo e só encolhe quando passa do maxHeight.
  modalBody: {
    flexGrow: 0,
    flexShrink: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  modalBodyTwoCol: {
    flexDirection: 'row',
    gap: spacing.lg,
    alignItems: 'flex-start',
  },
  modalCol: {
    flex: 1,
    minWidth: 0,
  },
  modalColLeft: {
    flex: 1,
    minWidth: 0,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    paddingRight: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalHeaderIcon: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.primary + '12',
    alignItems: 'center', justifyContent: 'center',
  },
  modalHeaderCloseBtn: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.background,
  },
  modalTitle: {
    fontSize: compact.sectionTitle, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.text,
  },
  modalSubtitle: {
    fontSize: 13, fontWeight: '700', fontFamily: fontFamily.bold,
    color: colors.text,
    marginTop: 12, marginBottom: 8,
  },
  emptyItemsText: {
    textAlign: 'center', color: colors.textSecondary, fontSize: fonts.regular,
    fontFamily: fontFamily.regular, paddingVertical: spacing.sm,
  },

  // Auto-save inline indicator
  autoSaveInline: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    marginLeft: spacing.xs,
  },
  autoSaveInlineText: {
    fontSize: fonts.tiny, fontFamily: fontFamily.medium, fontWeight: '500',
    color: colors.textSecondary,
  },

  // Modal item row
  modalItem: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  modalItemAvatar: {
    width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
    marginRight: 6,
  },
  modalItemAvatarText: {
    fontSize: 11, fontFamily: fontFamily.bold, fontWeight: '700',
  },
  modalItemName: {
    flex: 1, fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.text,
  },
  modalItemCusto: {
    fontSize: fonts.tiny, fontFamily: fontFamily.semiBold, color: colors.textSecondary,
    marginRight: spacing.xs, minWidth: 60, textAlign: 'right',
  },

  // Result chips (cost summary)
  resultBar: {
    flexDirection: 'row', gap: spacing.xs,
    marginTop: spacing.sm,
  },
  resultChip: {
    flex: 1, borderRadius: borderRadius.sm,
    paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.sm,
    alignItems: 'center',
  },
  resultChipLabel: {
    fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary,
    marginBottom: 1,
  },
  resultChipValue: {
    fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700',
  },

  // Type badge
  tipoBadge: {
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6,
  },
  tipoBadgeText: {
    fontSize: 10, fontFamily: fontFamily.bold, fontWeight: '700',
  },

  // Item picker
  modalCatLabel: {
    fontSize: fonts.small, fontWeight: '600', fontFamily: fontFamily.semiBold,
    color: colors.primary, marginTop: spacing.sm, marginBottom: spacing.xs,
  },
  modalItemList: { flexDirection: 'row', flexWrap: 'wrap' },
  modalAddItem: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    marginRight: spacing.xs, marginBottom: spacing.xs,
  },
  modalAddItemText: { fontSize: fonts.tiny, color: colors.primary, fontWeight: '600', fontFamily: fontFamily.semiBold },

  // Modal actions
  // Sessão 28.53 — paddings alinhados ao EntityCreateModal footer
  modalActions: {
    flexDirection: 'row', gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  modalCancelBtn: {
    flex: 1, paddingVertical: spacing.sm + 4, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  modalCancelText: {
    color: colors.textSecondary, fontFamily: fontFamily.semiBold,
    fontWeight: '600', fontSize: fonts.small,
  },
  modalSaveBtn: {
    flex: 2, paddingVertical: spacing.sm + 4, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.primary, flexDirection: 'row', gap: 6,
    alignItems: 'center', justifyContent: 'center',
    minHeight: 44,
  },
  avisoSalvarCombo: {
    color: colors.error, fontFamily: fontFamily.medium, fontSize: fonts.small,
    paddingHorizontal: spacing.md, paddingTop: spacing.sm,
  },
  modalSaveText: {
    color: colors.textLight, fontFamily: fontFamily.bold,
    fontWeight: '700', fontSize: fonts.small,
  },
  modalCloseBtnFull: {
    flex: 1, paddingVertical: spacing.sm + 4, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  modalCloseText: {
    color: colors.textSecondary, fontFamily: fontFamily.semiBold,
    fontWeight: '600', fontSize: fonts.small,
  },

  // Sessão 28.8 — Edit modal footer com hierarquia clara
  // Sessão 28.53 — padding alinhado ao EntityCreateModal footer
  editModalFooter: {
    padding: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.border,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  editModalFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  autoSaveBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, marginBottom: spacing.sm,
  },
  autoSaveText: {
    fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary,
  },
  duplicarBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, paddingVertical: spacing.sm + 4, paddingHorizontal: spacing.md,
    minHeight: 44, flex: 1, gap: 4,
  },
  duplicarBtnText: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary,
  },
  saveBackBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: colors.primary, paddingVertical: spacing.sm + 4, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    minHeight: 44, flex: 2,
  },
  saveBackBtnText: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff',
  },

  // Tour 9 (H16f): janela "Descartar este combo?" (padrão do "Sair da conta")
  descFundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  descCaixa: { width: '100%', maxWidth: 380, backgroundColor: '#fff', borderRadius: 16, padding: 20, alignItems: 'center' },
  descIcone: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.error + '14', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  descTitulo: { fontSize: 18, lineHeight: 24, fontFamily: fontFamily.bold, color: colors.text, textAlign: 'center' },
  descTexto: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  descBotao: { alignSelf: 'stretch', minHeight: 48, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  descBotaoTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: '#fff', textAlign: 'center' },
  descCancelar: { alignSelf: 'stretch', minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  descCancelarTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.error },

  // Incomplete modal
  incompleteOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', padding: spacing.sm,
  },
  incompleteModal: {
    backgroundColor: '#fff', borderRadius: borderRadius.md,
    padding: spacing.lg, width: '100%', maxWidth: 340,
    alignItems: 'center',
  },
  incompleteIconCircle: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: colors.error + '12',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: spacing.md,
  },
  incompleteTitle: {
    fontSize: fonts.large, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.text, marginBottom: spacing.xs, textAlign: 'center',
  },
  incompleteDesc: {
    fontSize: fonts.small, fontFamily: fontFamily.regular,
    color: colors.textSecondary, textAlign: 'center',
    lineHeight: 20, marginBottom: spacing.lg,
  },
  incompleteBtnEdit: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary, borderRadius: borderRadius.sm,
    paddingVertical: spacing.sm + 2, width: '100%', marginBottom: spacing.sm,
  },
  incompleteBtnEditText: {
    color: '#fff', fontFamily: fontFamily.bold, fontWeight: '700',
    fontSize: fonts.regular,
  },
  incompleteBtnDelete: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderWidth: 1, borderColor: colors.error + '40',
    borderRadius: borderRadius.sm, paddingVertical: spacing.sm + 2, width: '100%',
  },
  incompleteBtnDeleteText: {
    color: colors.error, fontFamily: fontFamily.semiBold, fontWeight: '600',
    fontSize: fonts.regular,
  },

  // Desktop grid
  // Sessão 28.8 — grid responsivo desktop (2-3 cards por linha)
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'flex-start',
    paddingHorizontal: spacing.md,
  },
  gridCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    width: 'calc(25% - 6px)',
    minWidth: 180,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 3, elevation: 1,
  },
  gridCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  gridAvatar: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  gridAvatarText: {
    fontSize: 14, fontFamily: fontFamily.bold, fontWeight: '700',
  },
  gridDeleteBtn: {
    padding: 6,
  },
  gridNome: {
    fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.text, marginBottom: 2,
  },
  gridSubtitle: {
    fontSize: 11, fontFamily: fontFamily.regular,
    color: colors.textSecondary, marginBottom: spacing.xs,
  },
  gridBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 'auto',
  },
  gridPreco: {
    fontSize: 14, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.primary,
  },

  // Combo Resumo de Custos (full cost report card)
  comboResumo: {
    backgroundColor: colors.primary + '0F',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary + '20',
    padding: 12,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  comboResumoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
    marginBottom: 4,
  },
  comboResumoValor: { fontSize: 18, fontFamily: fontFamily.bold, fontWeight: '700' },
  comboResumoFrase: { fontSize: 12, lineHeight: 18, color: colors.textSecondary, fontFamily: fontFamily.regular },
  // Rodada 6 (H16): 3 mini-caixas lado a lado (custo, preço sugerido, lucro).
  comboNumeros: { flexDirection: 'row', gap: 8, marginTop: 4, marginBottom: 8 },
  comboMiniCaixa: { flex: 1, minWidth: 0, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, justifyContent: 'space-between' },
  comboMiniRotulo: { fontSize: 11, lineHeight: 14, color: colors.textSecondary, fontFamily: fontFamily.medium, marginBottom: 4 },
  comboMiniValor: { fontSize: 16, lineHeight: 20, color: colors.text, fontFamily: fontFamily.bold, fontWeight: '700' },
  comboFrases: { marginBottom: 8, gap: 4 },
  comboOndeAparece: { fontSize: 12, lineHeight: 17, color: colors.textSecondary, fontFamily: fontFamily.regular, textAlign: 'center', marginHorizontal: layout.screenX, marginTop: 4 },
  comboResumoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    fontFamily: fontFamily.bold,
  },
  comboResumoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  comboResumoCell: {
    width: '50%',
    paddingVertical: spacing.xs,
  },
  comboResumoCellLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    marginBottom: 2,
  },
  comboResumoCellValue: {
    fontSize: fonts.large,
    fontWeight: '700',
    color: colors.text,
    fontFamily: fontFamily.bold,
  },
  comboResumoBreakdown: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.primary + '15',
    gap: 4,
  },
  comboResumoBreakdownItem: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  comboResumoBreakdownSep: {
    fontSize: 11,
    color: colors.disabled,
  },
  comboUsarSugeridoText: {
    fontSize: 12,
    fontFamily: fontFamily.medium,
    color: colors.primary,
    textDecorationLine: 'underline',
    marginTop: 2,
  },
  precoComboConferir: {
    backgroundColor: colors.surfaceTint,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.warningDark,
    padding: spacing.sm,
    marginTop: -spacing.xs,
    marginBottom: 10,
    gap: 8,
  },
  precoComboConferirT: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
  },
  precoComboConferirBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.warningDark,
    minHeight: 40,
    justifyContent: 'center',
  },
  precoComboConferirBtnT: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    color: colors.warningDark,
  },
  comboPrecoAutoHint: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
    marginTop: -spacing.xs,
    marginBottom: 10,
  },
  // Auditoria 2026-09-09 — linha de "Cliente economiza R$X (Y%)" no resumo do combo.
  comboEconomiaText: {
    fontSize: 12,
    fontFamily: fontFamily.medium,
    color: colors.success,
    marginTop: spacing.xs,
  },
});
