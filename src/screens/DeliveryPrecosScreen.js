import React, { useState, useCallback, useMemo, useRef } from 'react';
import { ScrollView, View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import Icon from '../components/Icon';
import Card from '../components/Card';
import InputField from '../components/InputField';
import SearchBar from '../components/SearchBar';
import InfoTooltip from '../components/InfoTooltip';
import Chip from '../components/Chip';
import EmptyState from '../components/EmptyState';
import InviabilidadeModal from '../components/InviabilidadeModal';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { formatCurrency, normalizeSearch, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, calcMargem, safeNum, parseMoneyBR, formatPercentBR } from '../utils/calculations';
// Sprint 2 S3 — fórmula canônica única em src/utils/deliveryPricing.js
import { calcLucroDeliveryLiquido, calcTaxaMaximaPlataforma, calcSugestaoDeliveryCompleta, calcPrecoMesmoLucroReais, calcPrecoMesmoLucroDoBalcao, isItemComboDelivery } from '../utils/deliveryPricing';
// Auditoria 2026-09-09 [B2]: custo de 1 unidade NATIVA (kg/L/un/g) de item de
// combo / produto delivery — mesma função do modal de combos.
import { resolveCustoUnitarioItemCombo } from '../utils/comboPricing';
import { comissaoPendente } from '../utils/deliveryPlataformasPadrao';
// APP-25: extrair imposto separado das demais variáveis (maquininha não entra no delivery)
// Design embalagem-delivery-no-produto (2026-09-09): custoDelivery = cmv + embalagem de delivery.
import { buildContextoFinanceiro, custoDelivery, embalagemDeliveryDoProduto, embalagemDeliveryDoCombo, custosPorUnidadeDaPlataforma } from '../utils/deliveryAdapter';
import ComoCalculadoModal from '../components/ComoCalculadoModal';
import usePersistedState from '../hooks/usePersistedState';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { mensagemErroSalvar } from '../utils/planGate';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';

// Numeric helpers (defesa contra NaN/Infinity em precificação)
// Só para PREÇOS (R$): "1.200" é mil e duzentos.
function parseInputNumber(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const parsed = parseMoneyBR(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

// Color cycling for avatars and category headers (matches MateriasPrimasScreen)
const CATEGORY_COLORS = [
  colors.primary, colors.accent, colors.coral, colors.purple,
  colors.yellow, colors.success, colors.info, colors.red,
  colors.primaryLight, colors.accentLight, colors.coralLight, colors.purpleLight,
];

function getCategoryColor(index) {
  return CATEGORY_COLORS[index % CATEGORY_COLORS.length];
}

// Auditoria 2026-09-09 [B5] — monta o `resultado` no formato que o
// ComoCalculadoModal espera (composicao + percentuais) a partir do preço
// "mesmo lucro" (calcPrecoMesmoLucroReais não devolve composição).
// Identidade: cmv + perdasR + absolutos + lucroR + fixoR + variavelR = preco.
function buildResultadoMesmoLucro(r, { cmv, lucroAlvo, plat, contexto }) {
  const preco = safeNum(r?.preco);
  const perdasR = safeNum(cmv) * Math.max(0, safeNum(contexto?.margemSegurancaPerc));
  // Bug 12/2026: contas do mês = o R$ que a unidade carrega no balcão
  // (r.fixoReais), não fixo% do preço do delivery. fixoPerc = fatia no preço.
  const fixoR = Number.isFinite(Number(r?.fixoReais)) ? Number(r.fixoReais) : preco * safeNum(contexto?.fixoPerc);
  const fixoPerc = preco > 0 ? fixoR / preco : 0;
  const impostoPerc = safeNum(contexto?.impostoPerc);
  // Mesma partição de calcPrecoMesmoLucroReais: comissão = taxa_plataforma + comissao_app; outros separado.
  const comissaoPerc = (safeNum(plat?.taxa_plataforma) + safeNum(plat?.comissao_app)) / 100;
  const outrosPerc = safeNum(plat?.outros_perc) / 100;
  const variavelPerc = impostoPerc + comissaoPerc + outrosPerc;
  // Cupom/entrega por pedido ÷ unidades no pedido + mensalidade ÷ unidades no mês.
  const porUn = custosPorUnidadeDaPlataforma(plat);
  const custosAbsolutos = porUn.cupomR + porUn.freteR + porUn.mensalidadeR;
  return {
    ...r,
    lucroPerc: preco > 0 ? lucroAlvo / preco : 0,
    fixoPerc,
    variavelPerc,
    composicao: {
      cmv: safeNum(cmv),
      cmvPercDoPreco: preco > 0 ? safeNum(cmv) / preco : 0,
      perdasR,
      custosAbsolutos,
      lucroR: lucroAlvo,
      fixoR,
      variavelR: preco * variavelPerc,
      delivery: {
        impostoR: preco * impostoPerc,
        comissaoR: preco * comissaoPerc,
        taxaPagamentoOnlineR: preco * outrosPerc,
      },
    },
    validacao: r?.validacao?.ok === false ? r.validacao : {
      ok: true,
      nivel: 'ok',
      mensagem: `Com esse preço sobra ${formatCurrency(lucroAlvo)} líquido por venda — o mesmo que você ganha hoje no balcão.`,
    },
  };
}

function roundUpTo50(value) {
  return Math.ceil(value * 2) / 2;
}

export default function DeliveryPrecosScreen() {
  const [plataformas, setPlataformas] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [combos, setCombos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [searchText, setSearchText] = usePersistedState('deliveryPrecos.busca', '');
  const [expandedCats, setExpandedCats] = useState({});
  const [expandedItems, setExpandedItems] = useState({});
  const [customPrices, setCustomPrices] = usePersistedState('deliveryPrecos.customPrices', {});
  // D-22: preços salvos no DB por produto×plataforma (substitui customPrices local quando preenchido)
  const [precosSalvos, setPrecosSalvos] = useState({}); // { `${produto_id}-${plataforma_id}`: preco }
  const [showLegend, setShowLegend] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [inviabilidadeInfo, setInviabilidadeInfo] = useState(null);
  // APP-25: contexto financeiro pra entrar na fórmula completa do delivery
  // (lucro delivery, custos fixos %, imposto %).
  const [contextoFinanceiro, setContextoFinanceiro] = useState({ lucroPerc: 0.15, fixoPerc: 0, impostoPerc: 0, variavelPerc: 0, margemSegurancaPerc: 0 });
  // APP-19/24b: modal de transparência
  const [comoCalculado, setComoCalculado] = useState(null); // { resultado, titulo } | null
  const isLoadingRef = useRef(false);
  const { isMobile } = useResponsiveLayout();

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  async function loadData() {
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    setLoadError(null);
    try {
      const db = await getDatabase();

    const [plats, cats, prods, allIngs, allPreps, allEmbs,
           embalagensList, preparosList, materiasList, adicionaisList,
           dProds, allDProdItens, combosList, allComboItens,
           cfgRows, fixasRows, varsRows, fatRows] = await Promise.all([
      db.getAllAsync('SELECT * FROM delivery_config WHERE ativo = 1 ORDER BY id'),
      db.getAllAsync('SELECT * FROM categorias_produtos ORDER BY nome'),
      db.getAllAsync('SELECT * FROM produtos ORDER BY nome'),
      db.getAllAsync('SELECT pi.produto_id, pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id'),
      db.getAllAsync('SELECT pp.produto_id, pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id'),
      db.getAllAsync('SELECT pe.produto_id, pe.quantidade_utilizada, em.preco_unitario FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id'),
      db.getAllAsync('SELECT id, nome, preco_unitario FROM embalagens ORDER BY nome'),
      db.getAllAsync('SELECT id, nome, custo_por_kg, unidade_medida FROM preparos ORDER BY nome'),
      db.getAllAsync('SELECT id, nome, preco_por_kg, unidade_medida FROM materias_primas ORDER BY nome'),
      db.getAllAsync('SELECT * FROM delivery_adicionais ORDER BY nome'),
      db.getAllAsync('SELECT * FROM delivery_produtos ORDER BY nome'),
      db.getAllAsync('SELECT * FROM delivery_produto_itens'),
      db.getAllAsync('SELECT * FROM delivery_combos ORDER BY nome'),
      db.getAllAsync('SELECT * FROM delivery_combo_itens'),
      // APP-25: contexto financeiro pra fórmula completa
      db.getAllAsync('SELECT * FROM configuracao'),
      db.getAllAsync('SELECT valor FROM despesas_fixas'),
      db.getAllAsync('SELECT descricao, percentual FROM despesas_variaveis'),
      db.getAllAsync('SELECT valor FROM faturamento_mensal WHERE valor > 0'),
    ]);

    setPlataformas(plats);
    setCategorias(cats);

    // D-22: carrega preços salvos por produto×plataforma
    try {
      const precos = await db.getAllAsync('SELECT produto_id, plataforma_id, preco_venda FROM produto_preco_delivery');
      const map = {};
      (precos || []).forEach(p => { map[`${p.produto_id}-${p.plataforma_id}`] = p.preco_venda; });
      setPrecosSalvos(map);
    } catch (_) { /* tabela pode não existir ainda */ }

    // Sessão 28.26: usa builder unificado em deliveryAdapter
    try {
      const ctx = buildContextoFinanceiro({
        cfgRows, fixasRows, varsRows, fatRows,
        options: { usarLucroDelivery: true },
      });
      setContextoFinanceiro({
        lucroPerc: ctx.lucroPerc,
        fixoPerc: ctx.fixoPerc,
        impostoPerc: ctx.impostoPerc,
        // [B5] variáveis do balcão — entram no lucro líquido que o "mesmo lucro" iguala.
        variavelPerc: ctx.variavelPerc,
        margemSegurancaPerc: ctx.margemSegurancaPerc,
      });
    } catch (e) {
      console.warn('[DeliveryPrecos.contextoFinanceiro] falha ao montar:', e);
    }

    // Build lookup maps
    const ingsByProd = {};
    (allIngs || []).forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
    const prepsByProd = {};
    (allPreps || []).forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });
    const embsByProd = {};
    (allEmbs || []).forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });

    const result = [];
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

      // Design embalagem-delivery-no-produto (2026-09-09) — Custo no delivery =
      // ingredientes + embalagem de delivery do produto (embalagensList já
      // carregado acima; produtos.embalagem_delivery_id/_quantidade vêm do SELECT *).
      const embDelivery = embalagemDeliveryDoProduto(p, embalagensList);
      const custoDeliveryUnitario = custoDelivery({
        cmv: custoUnitario,
        embalagemDeliveryPreco: embDelivery.preco,
        embalagemDeliveryQtd: embDelivery.qtd,
      });

      result.push({
        id: p.id,
        nome: p.nome,
        precoVenda: p.preco_venda || 0,
        custoUnitario,
        custoDelivery: custoDeliveryUnitario,
        embDeliveryCusto: embDelivery.custo,
        categoria_id: p.categoria_id || null,
        tipo: 'produto',
      });
    }
    setProdutos(result);

    // Build delivery product items lookup
    const dProdItensByDProd = {};
    (allDProdItens || []).forEach(i => { (dProdItensByDProd[i.delivery_produto_id] = dProdItensByDProd[i.delivery_produto_id] || []).push(i); });

    const dProdsWithCost = [];
    for (const dp of dProds) {
      const itens = dProdItensByDProd[dp.id] || [];
      let custo = 0;
      for (const item of itens) {
        if (item.tipo === 'produto') {
          const prod = result.find(p => p.id === item.item_id);
          if (prod) custo += prod.custoUnitario * item.quantidade;
        } else if (item.tipo === 'embalagem') {
          const emb = embalagensList.find(e => e.id === item.item_id);
          if (emb) custo += emb.preco_unitario * item.quantidade;
        } else if (item.tipo === 'preparo') {
          // Auditoria 2026-09-09 [B2]: `quantidade` está na unidade NATIVA (kg/L/un/g)
          // — antes fixava 'g' e "1 kg" custava 1000× menos que no modal de combos.
          const prep = preparosList.find(p => p.id === item.item_id);
          if (prep) custo += resolveCustoUnitarioItemCombo('preparo', prep).custo * item.quantidade;
        } else if (item.tipo === 'materia_prima') {
          const mp = materiasList.find(m => m.id === item.item_id);
          if (mp) custo += resolveCustoUnitarioItemCombo('materia_prima', mp).custo * item.quantidade;
        } else if (item.tipo === 'adicional') {
          const add = adicionaisList.find(a => a.id === item.item_id);
          if (add) custo += add.custo * item.quantidade;
        }
      }
      dProdsWithCost.push({ ...dp, custo });
    }

    // Build combo items lookup
    const comboItensByCombo = {};
    (allComboItens || []).forEach(i => { (comboItensByCombo[i.combo_id] = comboItensByCombo[i.combo_id] || []).push(i); });

    const combosResult = [];
    for (const combo of combosList) {
      const itens = comboItensByCombo[combo.id] || [];
      let custo = 0;
      for (const item of itens) {
        if (item.tipo === 'produto') {
          const prod = result.find(p => p.id === item.item_id);
          if (prod) custo += prod.custoUnitario * item.quantidade;
        } else if (item.tipo === 'delivery_produto') {
          const dp = dProdsWithCost.find(d => d.id === item.item_id);
          if (dp) custo += dp.custo * item.quantidade;
        } else if (item.tipo === 'materia_prima') {
          // Auditoria 2026-09-09 [B2]: unidade NATIVA do item (ver bloco acima).
          const mp = materiasList.find(m => m.id === item.item_id);
          if (mp) custo += resolveCustoUnitarioItemCombo('materia_prima', mp).custo * item.quantidade;
        } else if (item.tipo === 'embalagem') {
          const emb = embalagensList.find(e => e.id === item.item_id);
          if (emb) custo += emb.preco_unitario * item.quantidade;
        } else if (item.tipo === 'preparo') {
          const prep = preparosList.find(p => p.id === item.item_id);
          if (prep) custo += resolveCustoUnitarioItemCombo('preparo', prep).custo * item.quantidade;
        } else if (item.tipo === 'adicional') {
          const add = adicionaisList.find(a => a.id === item.item_id);
          if (add) custo += add.custo * item.quantidade;
        }
      }
      // Embalagens de delivery do combo (as dele; sem elas, as de cada produto).
      const embDeliveryCombo = embalagemDeliveryDoCombo({
        combo, itens, embalagens: embalagensList,
        custoEmbDeliveryDoProduto: (id) => result.find(p => p.id === id)?.embDeliveryCusto,
      });
      combosResult.push({
        id: `combo-${combo.id}`,
        nome: combo.nome,
        precoVenda: safeNum(combo.preco_venda),
        custoUnitario: safeNum(custo),
        custoDelivery: safeNum(custo) + embDeliveryCombo.custo,
        embDeliveryCusto: embDeliveryCombo.custo,
        tipo: 'combo',
      });
    }
    setCombos(combosResult);
    } catch (e) {
      console.error('[DeliveryPrecosScreen.loadData]', e);
      setLoadError('Não conseguimos carregar os dados de precificação. Verifique sua conexão e tente novamente.');
    } finally {
      isLoadingRef.current = false;
    }
  }

  // Auditoria 2026-09-09 [B5] — "Sugerido" desta tela = MESMO número da Visão
  // Geral / popup "Mesmo lucro" do Hub: preço nesta plataforma que rende o mesmo
  // lucro líquido em R$ do balcão (calcPrecoMesmoLucroReais). Antes usava
  // calcSugestaoDeliveryCompleta (lucro % sobre o preço) enquanto a legenda
  // prometia "mesmo lucro do balcão" — a R$ 9,22 sobrava ~R$ 1,4 contra R$ 12,30
  // no balcão, e o próprio app marcava "erro de cálculo" por ficar abaixo do balcão.
  // Fallback (sem preço balcão, ou balcão sem lucro líquido): fórmula por
  // margem % (calcSugestaoDeliveryCompleta), rotulada como tal na linha.
  // Também usado no resumo ("Lucro médio"), que antes somava lucros do break-even
  // (calcPrecoBreakEven) — números que não eram os exibidos nas linhas [B8].
  function calcSugestaoLinha(item, plat) {
    // Design embalagem-delivery-no-produto (2026-09-09): produtos usam o custo
    // NO DELIVERY (ingredientes + embalagem de delivery); combos não têm
    // embalagem de delivery própria e caem no custoUnitario normal.
    const cmv = safeNum(item?.custoDelivery ?? item?.custoUnitario);
    const precoBalcao = safeNum(item?.precoVenda);
    if (cmv <= 0) return { preco: null, modo: 'nenhum', lucroAlvo: 0, resultado: null };
    // Auditoria 12/2026: o lucro do BALCÃO usa o custo do balcão (sem a
    // embalagem de delivery), igual à Visão geral e à janela "Quanto cobro" do
    // Hub. Antes usava o custo no delivery e o sugerido saía menor que lá.
    const m = calcPrecoMesmoLucroDoBalcao({
      precoBalcao,
      cmvBalcao: safeNum(item?.custoUnitario),
      cmvDelivery: cmv,
      plat,
      contexto: contextoFinanceiro,
    });
    if (m.lucroAlvo > 0) {
      return {
        preco: m.preco,
        modo: 'mesmo_lucro',
        lucroAlvo: m.lucroAlvo,
        resultado: buildResultadoMesmoLucro(m.resultado, { cmv, lucroAlvo: m.lucroAlvo, plat, contexto: contextoFinanceiro }),
      };
    }
    const r = calcSugestaoDeliveryCompleta({ cmv, plat, contexto: contextoFinanceiro, precoBalcao });
    return { preco: r?.preco > 0 ? r.preco : null, modo: 'margem', lucroAlvo: 0, resultado: r };
  }

  function toggleCategory(catId) {
    setExpandedCats(prev => ({ ...prev, [catId]: !prev[catId] }));
  }

  function toggleItem(itemId) {
    setExpandedItems(prev => ({ ...prev, [itemId]: !prev[itemId] }));
  }

  function handleCustomPrice(itemId, platId, value) {
    setCustomPrices(prev => ({ ...prev, [`${itemId}-${platId}`]: value }));
  }

  // D-22: salva preço no DB (persiste por produto×plataforma)
  async function salvarPrecoDelivery(itemId, platId, value) {
    // Nunca grava id de combo ("combo-5") em produto_preco_delivery.produto_id.
    if (isItemComboDelivery({ id: itemId })) {
      Alert.alert('Preço do combo', 'Ajuste o preço do combo na tela Combos.');
      return;
    }
    const preco = parseMoneyBR(value);
    if (!Number.isFinite(preco) || preco < 0) {
      Alert.alert('Valor inválido', 'Informe um preço válido.');
      return;
    }
    try {
      const db = await getDatabase();
      // Upsert manual (compatível com SQLite + Supabase)
      const existing = await db.getFirstAsync('SELECT id FROM produto_preco_delivery WHERE produto_id = ? AND plataforma_id = ?', [itemId, platId]);
      if (existing) {
        await db.runAsync('UPDATE produto_preco_delivery SET preco_venda = ?, updated_at = ? WHERE id = ?', [preco, new Date().toISOString(), existing.id]);
      } else {
        await db.runAsync('INSERT INTO produto_preco_delivery (produto_id, plataforma_id, preco_venda) VALUES (?, ?, ?)', [itemId, platId, preco]);
      }
      setPrecosSalvos(prev => ({ ...prev, [`${itemId}-${platId}`]: preco }));
      // Limpa customPrice local pra não conflitar
      setCustomPrices(prev => { const n = { ...prev }; delete n[`${itemId}-${platId}`]; return n; });
    } catch (e) {
      console.error('[DeliveryPrecosScreen.salvarPrecoDelivery]', e);
      Alert.alert('Erro', mensagemErroSalvar(e, 'Não foi possível salvar o preço. Tente novamente.'));
    }
  }

  function getEffectivePrice(itemId, platId, suggestedPrice) {
    const key = `${itemId}-${platId}`;
    // D-22: prioridade — input local (não-salvo) > preço salvo no DB > sugerido
    const custom = customPrices[key];
    if (custom !== undefined && custom !== '') {
      const parsed = parseInputNumber(custom);
      if (parsed !== null && parsed >= 0) return parsed;
    }
    if (precosSalvos[key] != null && precosSalvos[key] >= 0) return precosSalvos[key];
    return suggestedPrice;
  }

  const allItems = useMemo(() => [...produtos, ...combos], [produtos, combos]);

  const filteredItems = useMemo(() => {
    if (!searchText.trim()) return allItems;
    const normalized = normalizeSearch(searchText.trim());
    return allItems.filter(p => normalizeSearch(p.nome).includes(normalized));
  }, [allItems, searchText]);

  const groupedProducts = useMemo(() => {
    const groups = {};
    const noCatKey = '__sem_categoria__';
    const comboKey = '__combos__';

    for (const item of filteredItems) {
      if (item.tipo === 'combo') {
        if (!groups[comboKey]) groups[comboKey] = [];
        groups[comboKey].push(item);
      } else {
        const key = item.categoria_id || noCatKey;
        if (!groups[key]) groups[key] = [];
        groups[key].push(item);
      }
    }

    const result = [];
    for (const cat of categorias) {
      if (groups[cat.id]) {
        result.push({ id: cat.id, nome: cat.nome, items: groups[cat.id] });
      }
    }
    if (groups[noCatKey]) {
      result.push({ id: noCatKey, nome: 'Sem categoria', items: groups[noCatKey] });
    }
    if (groups[comboKey]) {
      result.push({ id: comboKey, nome: 'Combos', items: groups[comboKey] });
    }

    return result;
  }, [filteredItems, categorias]);

  // Summary stats
  const summaryStats = useMemo(() => {
    if (plataformas.length === 0 || allItems.length === 0) return null;
    let totalLucro = 0;
    let countItems = 0;
    let negativos = 0;
    let inviaveis = 0;
    for (const item of allItems) {
      const precoVenda = safeNum(item.precoVenda);
      if (precoVenda <= 0) continue;
      const custoUn = safeNum(item.custoDelivery ?? item.custoUnitario);
      for (const plat of plataformas) {
        const suggested = calcSugestaoLinha(item, plat).preco;
        const price = getEffectivePrice(item.id, plat.id, suggested);
        // price pode ser null (inviável). Conta como inviável e pula soma.
        if (price === null || !Number.isFinite(price) || price <= 0) {
          inviaveis++;
          countItems++;
          negativos++;
          continue;
        }
        // Bug 2026-11-11: lucro LÍQUIDO (desconta custos do mês e imposto),
        // igual à Simulação no iFood. Antes: calcResultadoDelivery, sem fixos/imposto.
        const r = calcLucroDeliveryLiquido({ precoVenda: price, cmv: custoUn, plat, contexto: contextoFinanceiro, precoBalcao: precoVenda });
        if (Number.isFinite(r.lucro)) {
          totalLucro += r.lucro;
          if (r.lucro < 0) negativos++;
        }
        countItems++;
      }
    }
    return {
      lucroMedio: countItems > 0 ? totalLucro / countItems : 0,
      negativos,
      inviaveis,
      totalCombinacoes: countItems,
    };
  }, [allItems, plataformas, customPrices, precosSalvos, contextoFinanceiro]);

  // Build a color map for categories (stable by index)
  const catColorMap = useMemo(() => {
    const map = {};
    categorias.forEach((c, i) => { map[c.id] = getCategoryColor(i); });
    map['__sem_categoria__'] = colors.disabled;
    map['__combos__'] = colors.purple;
    return map;
  }, [categorias]);

  function renderPlatformRow(item, plat) {
    // Design embalagem-delivery-no-produto (2026-09-09): custo usado no cálculo
    // do delivery = custoDelivery (cmv + embalagem de delivery) quando existir.
    const custoUn = safeNum(item.custoDelivery ?? item.custoUnitario);
    const precoVenda = safeNum(item.precoVenda);
    // [B5] "mesmo lucro do balcão" (igual à Visão geral) — fallback por margem %.
    const sug = calcSugestaoLinha(item, plat);
    const sugDelivery = sug.resultado;
    const precoSugerido = sug.preco;
    const sugSubLabel = comissaoPendente(plat)
      ? 'preencha a comissão desta plataforma'
      : sug.modo === 'mesmo_lucro'
      ? `mesmo lucro do balcão (${formatCurrency(sug.lucroAlvo)})`
      : sug.modo === 'margem'
        ? `margem de ${(safeNum(contextoFinanceiro.lucroPerc) * 100).toFixed(0)}% (sem preço balcão)`
        : '';
    // Auditoria 2026-09-09 [B5]: removida a auto-validação "Erro de cálculo detectado"
    // (compararDeliveryVsBalcao) — o sugerido agora deriva do próprio lucro do balcão,
    // então ficar abaixo do balcão não é erro de cálculo (ex.: plataforma sem comissão).
    const precoDeliveryRaw = getEffectivePrice(item.id, plat.id, precoSugerido);
    const inviavelInicial = precoDeliveryRaw === null || !Number.isFinite(precoDeliveryRaw) || precoDeliveryRaw <= 0;
    const precoDelivery = inviavelInicial ? 0 : precoDeliveryRaw;
    // Bug 2026-11-11: lucro LÍQUIDO — preço − custo − custos do mês − imposto −
    // comissão/taxas − cupom − frete. Mesma conta da Simulação no iFood e inversa
    // exata do sugerido "mesmo lucro do balcão". Antes: calcResultadoDelivery,
    // que não descontava fixos nem imposto (R$ 30 no iFood: +5,85 em vez de −3,45).
    // Bug 12/2026: contas do mês em R$ do balcão (precoBalcao), não % do preço do delivery.
    const r = calcLucroDeliveryLiquido({ precoVenda: precoDelivery, cmv: custoUn, plat, contexto: contextoFinanceiro, precoBalcao: precoVenda });
    const taxaPct = safeNum(plat.taxa_plataforma);  // mantido para o badge "X%"
    const taxaPlatValor = r.valorComissao;
    const comissaoApp = 0; // legacy — já incluso em valorComissao
    const descontoPct = safeNum(plat.desconto_promocao);
    const descontoValor = r.cupomR;
    const fixosValor = r.valorFixos;
    const impostoValor = r.valorImposto;
    const perdasValor = r.valorPerdas || 0;
    const lucro = Number.isFinite(r.lucro) ? r.lucro : 0;
    const margem = (!inviavelInicial && precoDelivery > 0) ? r.margem * 100 : 0;
    const inviavel = inviavelInicial || r.inviavel;
    const isPositive = !inviavel && lucro >= 0;
    const customKey = `${item.id}-${plat.id}`;
    const ehCombo = isItemComboDelivery(item);
    const textoDigitado = customPrices[customKey];
    const temSalvo = !ehCombo && precosSalvos[customKey] != null;
    // Mesmo valor que getEffectivePrice usa na conta: digitado > salvo > sugerido
    // (antes o desktop ignorava o preço salvo no campo, mas o lucro usava ele).
    const valorCampo = textoDigitado !== undefined
      ? String(textoDigitado)
      : temSalvo
        ? safeNum(precosSalvos[customKey]).toFixed(2).replace('.', ',')
        : (precoSugerido !== null && Number.isFinite(precoSugerido))
          ? precoSugerido.toFixed(2).replace('.', ',')
          : '';
    const campoPrecoDelivery = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <InputField
          value={valorCampo}
          onChangeText={(val) => handleCustomPrice(item.id, plat.id, val)}
          keyboardType="decimal-pad"
          placeholder="0,00"
          style={[styles.deliveryInput, { flex: 1 }]}
          inputStyle={styles.deliveryInputField}
          accessibilityLabel={`Preço delivery em ${plat.plataforma} para ${item.nome}`}
        />
        {/* D-22: botão "Salvar" pra persistir como preço oficial — combos não
            (o preço do combo se ajusta na tela Combos). */}
        {!ehCombo && textoDigitado !== undefined && textoDigitado !== '' && (
          <TouchableOpacity
            style={{ paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.primary, borderRadius: 6 }}
            onPress={() => salvarPrecoDelivery(item.id, plat.id, textoDigitado)}
            accessibilityRole="button"
            accessibilityLabel="Salvar como preço oficial desta plataforma"
          >
            <Icon name="check" size={14} color="#fff" />
          </TouchableOpacity>
        )}
        {temSalvo && textoDigitado === undefined && (
          <View style={{ paddingHorizontal: 4 }} accessibilityLabel="Preço salvo">
            <Icon name="check-circle" size={14} color={colors.success} />
          </View>
        )}
      </View>
    );
    const avisoCombo = ehCombo ? (
      <Text style={[styles.priceLabel, { marginTop: 4 }]}>
        Aqui é só simulação. Ajuste o preço do combo em Combos.
      </Text>
    ) : null;

    return (
      <View key={plat.id} style={styles.platformRow}>
        <View style={styles.platHeader}>
          <Icon name="smartphone" size={12} color={colors.textSecondary} style={{ marginRight: 4 }} />
          <Text style={styles.platName}>{plat.plataforma}</Text>
          <Chip
            label={`${plat.taxa_plataforma}%`}
            tooltip={`Taxa da plataforma ${plat.plataforma}: ${plat.taxa_plataforma}%`}
            color={colors.accent}
            style={styles.platTaxaBadge}
            textStyle={styles.platTaxaText}
          />
        </View>

        {(inviavel || (!inviavel && lucro < 0)) && (
          <TouchableOpacity
            style={styles.inviavelBanner}
            onPress={() => setInviabilidadeInfo({
              itemNome: item.nome,
              plataformaNome: plat.plataforma,
              custoUnitario: custoUn,
              precoBalcao: precoVenda,
              taxaPct,
              comissaoApp,
              descontoPct,
              precoDelivery,
              lucro,
              inviavel,
              // Bug 2026-11-11: dicas com a conta completa (fixos + imposto), senão o
              // "preço mínimo" ficava abaixo de um preço que já dá prejuízo.
              precoMinimo: (() => {
                const m = calcPrecoMesmoLucroReais({ cmv: custoUn, lucroAlvoReais: 0, plat, contexto: contextoFinanceiro, precoBalcao: precoVenda });
                return m.inviavel ? null : m.preco;
              })(),
              taxaMaxima: calcTaxaMaximaPlataforma({
                precoVenda: precoDelivery > 0 ? precoDelivery : precoVenda,
                cmv: custoUn, plat, contexto: contextoFinanceiro, precoBalcao: precoVenda,
              }),
            })}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={inviavel
              ? `Preço inviável em ${plat.plataforma} — toque para ver detalhes e dicas`
              : `Venda com prejuízo em ${plat.plataforma} — toque para ver detalhes e dicas`}
          >
            <Icon name="alert-octagon" size={12} color={colors.error} style={{ marginRight: 4 }} />
            <Text style={styles.inviavelBannerText}>
              {inviavel
                ? 'Taxa cobre/excede o preço — toque para ver dicas'
                : `Prejuízo de ${formatCurrency(Math.abs(lucro))} — toque para ver dicas`}
            </Text>
            <Icon name="chevron-right" size={12} color={colors.error} style={{ marginLeft: 4 }} />
          </TouchableOpacity>
        )}

        {/* APP-27/27b: validação automática delivery vs balcão + viabilidade da fórmula */}
        {sugDelivery?.validacao && !sugDelivery.validacao.ok && (
          <View style={[styles.inviavelBanner, { backgroundColor: colors.error + '14' }]}>
            <Icon name="x-octagon" size={12} color={colors.error} style={{ marginRight: 4 }} />
            <Text style={styles.inviavelBannerText}>{sugDelivery.validacao.mensagem}</Text>
          </View>
        )}

        {isMobile ? (
          /* Sessão 28+ — mobile-web: layout empilhado para Sugerido / Input / Lucro+Margem */
          <View style={styles.priceStackMobile}>
            <TouchableOpacity
              style={styles.priceStackRow}
              activeOpacity={0.7}
              onPress={() => sugDelivery && setComoCalculado({ resultado: sugDelivery, titulo: `${item.nome} — ${plat.plataforma}` })}
              accessibilityRole="button"
              accessibilityLabel="Ver como o preço sugerido foi calculado"
            >
              <Text style={styles.priceStackLabel}>Sugerido:</Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.priceStackValue}>
                  {precoSugerido === null ? '—' : formatCurrency(precoSugerido)}
                </Text>
                {!!sugSubLabel && precoSugerido !== null && (
                  <Text style={styles.priceLabel}>{sugSubLabel}</Text>
                )}
              </View>
            </TouchableOpacity>
            <View style={styles.priceStackRow}>
              <Text style={styles.priceStackLabel}>Preço Delivery:</Text>
              <View style={{ flex: 1, marginLeft: 12, maxWidth: 160 }}>
                {campoPrecoDelivery}
              </View>
            </View>
            {avisoCombo}
            <View style={styles.priceStackRow}>
              <Text style={styles.priceStackLabel}>Lucro:</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.priceStackValue, { color: isPositive ? colors.success : colors.error }]}>
                  {inviavel ? '—' : formatCurrency(lucro)}
                </Text>
                <View style={[styles.margemChip, { backgroundColor: isPositive ? colors.success + '14' : colors.error + '14' }]}>
                  <Text style={[styles.margemChipText, { color: isPositive ? colors.success : colors.error }]}>
                    {inviavel ? '—' : formatPercentBR(margem, 1)}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.priceRow}>
            <TouchableOpacity
              style={styles.priceCol}
              activeOpacity={0.7}
              onPress={() => sugDelivery && setComoCalculado({ resultado: sugDelivery, titulo: `${item.nome} — ${plat.plataforma}` })}
              accessibilityRole="button"
              accessibilityLabel="Ver como o preço sugerido foi calculado"
            >
              <Text style={styles.priceLabel}>Sugerido</Text>
              <Text style={styles.priceValue}>
                {precoSugerido === null ? '—' : formatCurrency(precoSugerido)}
              </Text>
              {!!sugSubLabel && precoSugerido !== null && (
                <Text style={styles.priceLabel}>{sugSubLabel}</Text>
              )}
            </TouchableOpacity>
            <View style={[styles.priceCol, { flex: 1.2 }]}>
              <Text style={styles.priceLabel}>Preço no delivery</Text>
              {campoPrecoDelivery}
              {avisoCombo}
            </View>
            <View style={[styles.priceCol, { alignItems: 'flex-end' }]}>
              <Text style={styles.priceLabel}>Lucro</Text>
              <Text style={[styles.lucroValue, { color: isPositive ? colors.success : colors.error }]}>
                {inviavel ? '—' : formatCurrency(lucro)}
              </Text>
              <View style={[styles.margemChip, { backgroundColor: isPositive ? colors.success + '14' : colors.error + '14' }]}>
                <Text style={[styles.margemChipText, { color: isPositive ? colors.success : colors.error }]}>
                  {inviavel ? '—' : formatPercentBR(margem, 1)}
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={styles.breakdownRow}>
          <View style={styles.breakdownChip}>
            <Icon name="dollar-sign" size={8} color={colors.textSecondary} style={{ marginRight: 2 }} />
            <Text style={styles.breakdownChipText}>
              {item.embDeliveryCusto > 0 ? 'Custo no delivery' : 'Custo'} {formatCurrency(custoUn)}
            </Text>
          </View>
          <View style={styles.breakdownChip}>
            <Icon name="percent" size={8} color={colors.textSecondary} style={{ marginRight: 2 }} />
            <Text style={styles.breakdownChipText}>Taxa {formatCurrency(taxaPlatValor)}</Text>
          </View>
          {comissaoApp > 0 && (
            <View style={styles.breakdownChip}>
              <Text style={styles.breakdownChipText}>Com. {formatCurrency(comissaoApp)}</Text>
            </View>
          )}
          {perdasValor > 0 && (
            <View style={styles.breakdownChip}>
              <Text style={styles.breakdownChipText}>Perdas {formatCurrency(perdasValor)}</Text>
            </View>
          )}
          {fixosValor > 0 && (
            <View style={styles.breakdownChip}>
              <Text style={styles.breakdownChipText}>Custos do mês {formatCurrency(fixosValor)}</Text>
            </View>
          )}
          {impostoValor > 0 && (
            <View style={styles.breakdownChip}>
              <Text style={styles.breakdownChipText}>Imposto {formatCurrency(impostoValor)}</Text>
            </View>
          )}
          {descontoValor > 0 && (
            <View style={styles.breakdownChip}>
              <Icon name="tag" size={8} color={colors.textSecondary} style={{ marginRight: 2 }} />
              <Text style={styles.breakdownChipText}>Desc. {formatCurrency(descontoValor)}</Text>
            </View>
          )}
        </View>
      </View>
    );
  }

  const hasItems = produtos.length > 0 || combos.length > 0;

  return (
    // Campos de preço da lista: no app instalado o teclado não cobre o campo e o
    // 1º toque no botão de salvar com o teclado aberto já salva.
    <TelaComTeclado>
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps={TOQUES_COM_TECLADO}>

      {/* D-25: cabeçalho educativo explicando como funciona o preço delivery */}
      <View style={styles.eduCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
          <Icon name="info" size={14} color={colors.primary} style={{ marginRight: 6 }} />
          <Text style={styles.eduTitle}>Como o preço delivery é calculado</Text>
        </View>
        <Text style={styles.eduText}>
          O preço sugerido é o mesmo da Visão geral: parte do <Text style={{ fontWeight: '700' }}>lucro líquido em R$</Text> que o produto rende hoje no balcão (preço − ingredientes − custos do mês e por venda) e soma o que muda no delivery: comissão da plataforma + taxa de pagamento online + impostos + cupons + frete subsidiado. Resultado: <Text style={{ fontWeight: '700' }}>o mesmo lucro líquido em R$</Text> do balcão, mesmo vendendo no iFood. Produto sem preço de balcão usa a margem % do Financeiro.
        </Text>
        <Text style={[styles.eduText, { marginTop: 6 }]}>
          Você pode ajustar o preço manualmente na caixa de cada plataforma e clicar em <Text style={{ fontWeight: '700' }}>Salvar</Text> pra usar como preço oficial. Se deixar em branco, o sistema usa o sugerido.
        </Text>
      </View>

      {loadError && (
        <View
          style={styles.errorBanner}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          <Icon name="alert-triangle" size={14} color={colors.error} style={{ marginRight: 6 }} />
          <Text style={styles.errorBannerText}>{loadError}</Text>
          <TouchableOpacity
            onPress={loadData}
            style={styles.errorRetryBtn}
            accessibilityRole="button"
            accessibilityLabel="Tentar carregar novamente"
          >
            <Text style={styles.errorRetryText}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Summary card */}
      {summaryStats && (
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <View style={[styles.summaryIconCircle, { backgroundColor: (summaryStats.lucroMedio >= 0 ? colors.success : colors.error) + '14' }]}>
              <Icon name="trending-up" size={14} color={summaryStats.lucroMedio >= 0 ? colors.success : colors.error} />
            </View>
            <Text style={[styles.summaryValue, { color: summaryStats.lucroMedio >= 0 ? colors.success : colors.error }]}>
              {formatCurrency(summaryStats.lucroMedio)}
            </Text>
            <Text style={styles.summaryLabel}>Lucro médio</Text>
          </View>
          <View style={styles.summaryItem}>
            <View style={[styles.summaryIconCircle, { backgroundColor: (summaryStats.negativos > 0 ? colors.error : colors.success) + '14' }]}>
              <Icon name="alert-triangle" size={14} color={summaryStats.negativos > 0 ? colors.error : colors.success} />
            </View>
            <Text style={[styles.summaryValue, { color: summaryStats.negativos > 0 ? colors.error : colors.success }]}>
              {summaryStats.negativos}
            </Text>
            <Text style={styles.summaryLabel}>Com prejuízo</Text>
          </View>
          <View style={styles.summaryItem}>
            <View style={[styles.summaryIconCircle, { backgroundColor: colors.primary + '14' }]}>
              <Icon name="package" size={14} color={colors.primary} />
            </View>
            <Text style={styles.summaryValue}>{allItems.length}</Text>
            <Text style={styles.summaryLabel}>Itens</Text>
          </View>
        </View>
      )}

      <Card
        title="Precificação Delivery"
        headerRight={
          <InfoTooltip
            title="Preços de delivery"
            text="Para cada produto ou combo, veja o preço sugerido em cada plataforma ativa. Clique na categoria para expandir, depois no item para ver os detalhes por plataforma."
            examples={[
              'Sugerido = (lucro da venda direta + (custo + embalagem de entrega) × (1 + perdas) + contas do mês em R$ da venda direta + cupom, entrega e mensalidade por unidade) ÷ (1 − comissão − pagamento online − outras taxas − imposto)',
              'Lucro = preço − (custo + embalagem de entrega) × (1 + perdas) − contas do mês em R$ − imposto − taxas − cupom, entrega e mensalidade por unidade',
              'Verde = lucro positivo / Vermelho = prejuízo',
            ]}
          />
        }
      >
        {!hasItems ? (
          <EmptyState
            icon="dollar-sign"
            title="Sem itens para precificar"
            description="Cadastre produtos ou combos para ver a precificação delivery."
            comPreci="delivery_precos"
          />
        ) : plataformas.length === 0 ? (
          <EmptyState
            icon="smartphone"
            title="Nenhuma plataforma ativa"
            description="Ative pelo menos uma plataforma em Plataformas para ver os preços."
            comPreci="plataformas"
          />
        ) : (
          <>
            <SearchBar
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Buscar produto ou combo..."
            />

            {filteredItems.length === 0 ? (
              <Text style={styles.noResultsText}>
                Nenhum item encontrado para "{searchText}".
              </Text>
            ) : (
              groupedProducts.map((group, groupIndex) => {
                const catColor = catColorMap[group.id] || getCategoryColor(groupIndex);
                const isExpanded = expandedCats[group.id];
                const isCombo = group.id === '__combos__';

                return (
                  <View key={group.id} style={styles.categorySection}>
                    {/* Section header matching MateriasPrimasScreen style */}
                    <TouchableOpacity
                      style={styles.sectionHeader}
                      onPress={() => toggleCategory(group.id)}
                      activeOpacity={0.6}
                    >
                      <View style={[styles.sectionDot, { backgroundColor: catColor }]} />
                      {isCombo && (
                        <Icon name="gift" size={12} color={colors.textSecondary} style={{ marginRight: 4 }} />
                      )}
                      <Text style={styles.sectionTitle}>{group.nome}</Text>
                      <Text style={styles.sectionCount}>{group.items.length}</Text>
                      <Icon
                        name={isExpanded ? 'chevron-down' : 'chevron-right'}
                        size={14}
                        color={colors.disabled}
                        style={{ marginLeft: 6 }}
                      />
                    </TouchableOpacity>

                    {/* Grouped card rows */}
                    {isExpanded && group.items.map((item, itemIndex) => {
                      const isItemExpanded = expandedItems[item.id];
                      const itemPreco = safeNum(item.precoVenda);
                      const itemCusto = safeNum(item.custoUnitario);
                      // Sessão 28.9 — Auditoria P0-02: usa calcMargem (margem bruta do produto, sem delivery)
                      const margem = calcMargem(itemPreco, itemCusto) * 100;
                      const isFirst = itemIndex === 0;
                      const isLast = itemIndex === group.items.length - 1;
                      const avatarColor = item.tipo === 'combo' ? colors.purple : catColor;
                      const inicial = (item.nome || '?').charAt(0).toUpperCase();

                      return (
                        <View key={item.id}>
                          <TouchableOpacity
                            style={[
                              styles.itemRow,
                              isFirst && styles.itemRowFirst,
                              (isLast && !isItemExpanded) && styles.itemRowLast,
                              !isLast && !isItemExpanded && styles.itemRowBorder,
                              isItemExpanded && styles.itemRowBorder,
                            ]}
                            onPress={() => toggleItem(item.id)}
                            activeOpacity={0.6}
                          >
                            {/* Colored initial avatar */}
                            <View style={[styles.avatar, { backgroundColor: avatarColor + '18' }]}>
                              <Text style={[styles.avatarText, { color: avatarColor }]}>{inicial}</Text>
                            </View>

                            {/* Info */}
                            <View style={styles.itemRowInfo}>
                              <Text style={styles.itemName} numberOfLines={1}>{item.nome}</Text>
                              <View style={styles.itemSubRow}>
                                <Text style={styles.itemSubtext}>
                                  Balcão: {formatCurrency(item.precoVenda)}
                                </Text>
                                <Text style={styles.itemSubSep}>|</Text>
                                <Text style={styles.itemSubtext}>
                                  CMV: {formatCurrency(item.custoUnitario)}
                                </Text>
                                {/* Design embalagem-delivery-no-produto (2026-09-09) */}
                                {item.embDeliveryCusto > 0 && (
                                  <>
                                    <Text style={styles.itemSubSep}>|</Text>
                                    <Text style={styles.itemSubtext}>
                                      Custo no delivery: {formatCurrency(item.custoDelivery)}
                                    </Text>
                                  </>
                                )}
                              </View>
                            </View>

                            {/* Badges */}
                            <View style={styles.itemBadgeArea}>
                              {item.tipo === 'combo' && (
                                <View style={styles.comboBadge}>
                                  <Icon name="gift" size={8} color={colors.textLight} style={{ marginRight: 2 }} />
                                  <Text style={styles.comboBadgeText}>combo</Text>
                                </View>
                              )}
                              <Chip
                                label={`${margem.toFixed(0)}%`}
                                tooltip={`Margem de lucro: ${formatPercentBR(margem, 1)}`}
                                color={margem >= 30 ? colors.success : colors.warning}
                                style={styles.margemBadge}
                                textStyle={styles.margemBadgeText}
                                icon={(
                                  <Icon
                                    name={margem >= 30 ? 'trending-up' : 'trending-down'}
                                    size={9}
                                    color={margem >= 30 ? colors.success : colors.warning}
                                  />
                                )}
                              />
                            </View>

                            <Icon
                              name={isItemExpanded ? 'chevron-down' : 'chevron-right'}
                              size={14}
                              color={colors.disabled}
                              style={{ marginLeft: 4 }}
                            />
                          </TouchableOpacity>

                          {isItemExpanded && (
                            <View style={[
                              styles.itemDetails,
                              isLast && styles.itemDetailsLast,
                            ]}>
                              {plataformas.map((plat) => renderPlatformRow(item, plat))}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                );
              })
            )}
          </>
        )}
      </Card>

      {plataformas.length > 0 && hasItems && (
        <TouchableOpacity
          style={styles.legendToggle}
          onPress={() => setShowLegend(!showLegend)}
          activeOpacity={0.7}
        >
          <Icon
            name={showLegend ? 'chevron-down' : 'chevron-right'}
            size={13}
            color={colors.textSecondary}
            style={{ marginRight: 4 }}
          />
          <Text style={styles.legendToggleText}>Como funciona</Text>
        </TouchableOpacity>
      )}

      {showLegend && (
        <Card>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
            <Text style={styles.legendText}>Lucro positivo -- preço cobre todos os custos</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.error }]} />
            <Text style={styles.legendText}>Prejuízo -- revise o preço ou os custos</Text>
          </View>
          <Text style={styles.legendFormula}>
            Sugerido = (lucro da venda direta + (custo + embalagem de entrega) × (1 + perdas) + contas do mês em R$ da venda direta + cupom, entrega e mensalidade por unidade) ÷ (1 − comissão − pagamento online − outras taxas − imposto){'\n'}
            Lucro = preço − (custo + embalagem de entrega) × (1 + perdas) − contas do mês em R$ − imposto − taxas − cupom, entrega e mensalidade por unidade.{'\n'}
            Cupom e entrega são por pedido: divididos pelas unidades que vão num pedido.
          </Text>
        </Card>
      )}

      <InviabilidadeModal
        visible={!!inviabilidadeInfo}
        info={inviabilidadeInfo}
        onClose={() => setInviabilidadeInfo(null)}
      />

      {/* APP-19/24b/25: tela de transparência do cálculo delivery */}
      <ComoCalculadoModal
        visible={!!comoCalculado}
        onClose={() => setComoCalculado(null)}
        modo="delivery"
        titulo={comoCalculado?.titulo}
        resultado={comoCalculado?.resultado}
      />
    </ScrollView>
    </TelaComTeclado>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: 100 },

  // Summary
  summaryRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: fonts.large,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
    marginBottom: 2,
  },
  summaryLabel: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },

  // Empty state
  emptyState: { alignItems: 'center', paddingVertical: spacing.xl },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary + '10',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontSize: fonts.regular,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  emptyDesc: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: spacing.md,
  },
  noResultsText: {
    textAlign: 'center',
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    fontSize: fonts.small,
    paddingVertical: spacing.lg,
  },

  // Section header (matching MateriasPrimasScreen pattern)
  categorySection: { marginBottom: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  sectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  sectionTitle: {
    fontSize: 12,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.textSecondary,
    flex: 1,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionCount: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.disabled,
  },

  // Item rows (grouped card style matching MateriasPrimasScreen)
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingVertical: 10,
    paddingLeft: spacing.sm + 2,
    paddingRight: spacing.sm,
  },
  itemRowFirst: {
    borderTopLeftRadius: borderRadius.md,
    borderTopRightRadius: borderRadius.md,
  },
  itemRowLast: {
    borderBottomLeftRadius: borderRadius.md,
    borderBottomRightRadius: borderRadius.md,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
    marginBottom: 2,
  },
  itemRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },

  // Avatar
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  avatarText: {
    fontSize: 15,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },

  // Item info
  itemRowInfo: {
    flex: 1,
    marginRight: spacing.xs,
  },
  itemName: {
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  itemSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  itemSubtext: {
    fontSize: 11,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  itemSubSep: {
    fontSize: 11,
    color: colors.disabled,
    marginHorizontal: 4,
  },

  // Badges
  itemBadgeArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  comboBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.purple,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  comboBadgeText: {
    fontSize: 10,
    fontFamily: fontFamily.bold,
    color: colors.textLight,
    fontWeight: '700',
  },
  margemBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  margemBadgeText: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },

  // Expanded item details
  itemDetails: {
    backgroundColor: colors.inputBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  itemDetailsLast: {
    borderBottomLeftRadius: borderRadius.md,
    borderBottomRightRadius: borderRadius.md,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
    marginBottom: 2,
  },

  // Platform rows
  platformRow: {
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  platHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  platName: {
    fontSize: fonts.small,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginRight: spacing.xs,
  },
  platTaxaBadge: {
    backgroundColor: colors.accent + '14',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  platTaxaText: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.accent,
  },

  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.xs,
  },
  priceCol: { flex: 1, marginRight: spacing.sm },
  priceLabel: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
    marginBottom: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  priceValue: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  deliveryInput: { marginBottom: 0 },
  deliveryInputField: { paddingVertical: spacing.xs, fontSize: fonts.small },
  // D-25 — cabeçalho educativo no topo da tela
  eduCard: {
    backgroundColor: colors.primary + '0A',
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  eduTitle: { fontSize: 13, fontFamily: fontFamily.bold, color: colors.text },
  eduText: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
  lucroValue: {
    fontSize: fonts.small,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },
  margemChip: {
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginTop: 2,
    alignSelf: 'flex-end',
  },
  margemChipText: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },

  // Breakdown chips
  breakdownRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  breakdownChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  breakdownChipText: {
    fontSize: 11,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },

  // Legend
  legendToggle: {
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendToggleText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: spacing.sm,
  },
  legendText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  legendFormula: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginTop: spacing.sm,
    textAlign: 'center',
    backgroundColor: colors.inputBg,
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
  },

  // Error / inviability banners (P0 fix)
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderLeftWidth: 3,
    borderLeftColor: '#dc2626',
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
    marginBottom: spacing.sm,
  },
  errorBannerText: {
    flex: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: '#991b1b',
  },
  errorRetryBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    backgroundColor: '#dc2626',
    borderRadius: borderRadius.sm,
    marginLeft: spacing.xs,
  },
  errorRetryText: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.bold,
    color: '#ffffff',
    fontWeight: '700',
  },
  inviavelBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderLeftWidth: 3,
    borderLeftColor: colors.error,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 4,
    marginBottom: spacing.xs,
  },
  inviavelBannerText: {
    flex: 1,
    fontSize: fonts.tiny,
    fontFamily: fontFamily.semiBold,
    color: '#991b1b',
  },

  // ── Sessão 28+ — mobile-web stacked layout (substitui priceRow apertada em < 1024px) ──
  priceStackMobile: {
    marginVertical: spacing.xs,
  },
  priceStackRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    minHeight: 36,
  },
  priceStackLabel: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  priceStackValue: {
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
});
