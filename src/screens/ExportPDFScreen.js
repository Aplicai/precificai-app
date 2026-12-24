import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, Platform, TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, layout, compact } from '../utils/theme';
import { PDF_DEMOROU, mensagemErroPdf } from '../utils/pdfNativo';
import { getDatabase } from '../database/database';
import { converterParaBase, formatCurrency, formatPercent, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, getTipoVenda, calcCMVPercentual, calcMarkup, calcPrecoSugerido, calcCustoPorKgPreparo, formatRendimentoPreparo, normalizarUnidade, roundMoney, calcCustoListaPreparo, getTipoUnidade, formatMargem } from '../utils/calculations';
import { calcLucroVendaConfig, arredondarPrecoSugerido } from '../utils/breakeven';
import { composicaoSomando100 } from '../utils/relatorios';
import { aplicarCustosPreparos } from '../services/cascadeRecalc';
import { margemDoProduto } from '../utils/margemMeta';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { LARGURA_DESKTOP } from '../utils/layoutDesktop';
import PreciDica from '../components/preci/PreciDica';
import { falaFichas } from '../utils/preciGestao';
import Loader from '../components/Loader';
import { openPrintableHTML } from '../utils/openPrintableHTML';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import { corDaCategoria } from '../utils/corCategoria';
import { hitSlopPara } from '../utils/alvoToque';


function normalizeStr(str) {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function isMobileWeb() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

// Detecta Safari em iOS (incluindo iPadOS 13+ que se reporta como Mac).
// Necessário porque Safari iOS NÃO dispara `iframe.contentWindow.print()`
// nem permite `window.print()` em popups confiavelmente. A única estratégia
// que funciona em iOS Safari é abrir o conteúdo numa nova aba (inline) ou
// gerar um Blob e disparar download via <a download>, deixando o usuário
// usar o menu nativo "Compartilhar / Imprimir".
function isIOSSafari() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS 13+ se reporta como MacIntel + touch
    (ua.includes('Mac') && typeof document !== 'undefined' && 'ontouchend' in document);
  const isSafari = /^((?!chrome|android|crios|fxios|edgios).)*safari/i.test(ua);
  return isIOS && isSafari;
}

/**
 * Fallback universal para Safari iOS / quando expo-print ou window.print falham.
 * Gera um Blob HTML, dispara download via <a download> e também abre numa nova
 * aba (window.open) — no iOS Safari isso permite ao usuário renderizar o
 * conteúdo inline e usar o menu nativo "Compartilhar > Imprimir / Salvar PDF".
 *
 * Por que Blob + anchor? Porque expo-print não funciona em web e
 * `iframe.contentWindow.print()` é silenciosamente ignorado em Safari iOS.
 */
function downloadBlobFallback(htmlContent, filename) {
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  // 1) Download tradicional (funciona em Android, desktop e a maioria dos navs).
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `ficha-${Date.now()}.html`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  // 2) Em iOS Safari `download` é frequentemente ignorado — abrimos
  //    a mesma URL em nova aba para que o usuário consiga visualizar
  //    e use o menu de compartilhamento nativo (Imprimir / Salvar em PDF).
  // Sessão 28.53 — toast não-bloqueante substitui window.alert.
  if (isIOSSafari()) {
    try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (_) {}
    try {
      const { showToast } = require('../utils/toastBus');
      showToast('PDF gerado · use Compartilhar para Imprimir/Salvar', 'printer', 4000);
    } catch (_) {}
  } else {
    try {
      const { showToast } = require('../utils/toastBus');
      showToast('PDF gerado · verifique sua pasta Downloads', 'download', 3500);
    } catch (_) {}
  }

  // Revogar a URL após um tempo para liberar memória, mas dar prazo
  // suficiente para o navegador concluir o download/abertura.
  setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch (_) {}
  }, 10000);
}

export default function ExportPDFScreen({ navigation }) {
  const { isDesktop, isMobile } = useResponsiveLayout();
  // BottomTab clearance no web do celular (a barra de abas fica por cima).
  // Tour 9 (H19): no app a tela já termina acima da barra de abas (que cuida
  // da barrinha de gestos); com 86 a barra ficava no meio da tela.
  const bottomOffset = Platform.OS !== 'web' ? 0 : (isMobile ? 86 : 16);
  const [activeTab, setActiveTab] = useState('produtos');
  const [produtos, setProdutos] = useState([]);
  const [preparos, setPreparos] = useState([]);
  // Tour desktop final (092): a aba Receitas base mostrava "Nenhuma receita
  // base cadastrada" (e a Precí "Cadastre uma…") enquanto ainda carregava.
  const [preparosLidos, setPreparosLidos] = useState(false);
  const [selected, setSelected] = useState({});
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [busca, setBusca] = useState('');
  const [incluirAdicionais, setIncluirAdicionais] = useState(true);
  // Audit P0: estados de erro (catches eram silent — usuário não sabia que falhou)
  const [loadError, setLoadError] = useState(null);
  const [exportError, setExportError] = useState(null);
  // Planos (Fase 0) — exportar PDF é Pro+. Produzir/ver a ficha é livre (no form do produto).
  const { hasFeature } = usePlan();
  const [upgradeModal, setUpgradeModal] = useState(null);
  // Retorna true (e abre o popup) quando o plano NÃO inclui exportação em PDF.
  function gateExport() {
    if (hasFeature('export_pdf')) return false;
    setUpgradeModal({
      requiredPlan: 'pro',
      title: 'Exportar PDF é um recurso Pro',
      message: 'Montar e ver suas fichas técnicas é grátis. Para exportar em PDF, assine:',
      highlights: ['Exportação de fichas em PDF', 'Delivery, Lista de compras, Relatórios e mais'],
    });
    return true;
  }

  useFocusEffect(useCallback(() => {
    loadProdutos();
    if (activeTab === 'preparos') loadPreparos();
  }, [activeTab])); // Audit M6: closure stale com [] — aba Preparos não recarregava

  useEffect(() => {
    if (activeTab === 'preparos' && preparos.length === 0) {
      loadPreparos();
    }
  }, [activeTab]);

  const loadProdutos = async () => {
    try {
      setLoadError(null);
      const db = await getDatabase();
      const [rawProds, prodCats, comboRows, comboItensRows] = await Promise.all([
        db.getAllAsync('SELECT * FROM produtos ORDER BY nome'),
        db.getAllAsync('SELECT * FROM categorias_produtos'),
        db.getAllAsync('SELECT * FROM delivery_combos ORDER BY nome'),
        db.getAllAsync('SELECT * FROM delivery_combo_itens'),
      ]);
      const prodCatMap = {};
      (prodCats || []).forEach(c => { prodCatMap[c.id] = c.nome; });
      const rows = (rawProds || []).map(p => ({ ...p, categoria_nome: prodCatMap[p.categoria_id] || null, isCombo: false }))
        .sort((a, b) => (a.categoria_nome || 'zzz').localeCompare(b.categoria_nome || 'zzz') || (a.nome || '').localeCompare(b.nome || ''));

      // Add combos
      const itensByCombo = {};
      (comboItensRows || []).forEach(ci => { (itensByCombo[ci.combo_id] = itensByCombo[ci.combo_id] || []).push(ci); });

      const comboItems = (comboRows || []).filter(c => c.preco_venda > 0).map(c => ({
        ...c,
        id: 'combo_' + c.id,
        comboId: c.id,
        nome: c.nome + ' (Combo)',
        categoria_nome: 'Combos',
        isCombo: true,
        comboItens: itensByCombo[c.id] || [],
      }));

      setProdutos([...rows, ...comboItems]);
    } catch (e) {
      // Audit P0: era silent — agora loga + banner com retry.
      console.error('[ExportPDF.loadProdutos]', e);
      setLoadError('Não foi possível carregar seus produtos. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const loadPreparos = async () => {
    try {
      const db = await getDatabase();
      const [rawPreps, prepCats] = await Promise.all([
        db.getAllAsync('SELECT * FROM preparos ORDER BY nome'),
        db.getAllAsync('SELECT * FROM categorias_preparos'),
      ]);
      const prepCatMap = {};
      (prepCats || []).forEach(c => { prepCatMap[c.id] = c.nome; });
      // Custo refeito dos preços atuais — a ficha não pode sair com custo gravado velho.
      const prepsAtuais = await aplicarCustosPreparos(db, rawPreps || []);
      const rows = (prepsAtuais || []).map(p => ({ ...p, categoria_nome: prepCatMap[p.categoria_id] || null }))
        .sort((a, b) => (a.categoria_nome || 'zzz').localeCompare(b.categoria_nome || 'zzz') || (a.nome || '').localeCompare(b.nome || ''));
      setPreparos(rows);
    } catch (e) {
      // Audit P0: era silent.
      console.error('[ExportPDF.loadPreparos]', e);
      setLoadError('Não foi possível carregar suas receitas base. Tente novamente.');
    } finally {
      setPreparosLidos(true);
    }
  };

  const currentItems = activeTab === 'produtos' ? produtos : preparos;
  const carregandoAba = activeTab === 'preparos' && !preparosLidos;
  const allSelected = currentItems.length > 0 && currentItems.every(p => selected[p.id]);

  const toggleAll = () => {
    if (allSelected) {
      setSelected({});
    } else {
      const all = {};
      currentItems.forEach(p => { all[p.id] = true; });
      setSelected(all);
    }
  };

  const toggleOne = (id) => {
    setSelected(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedCount = Object.values(selected).filter(Boolean).length;

  const handleExportPreparos = async () => {
    if (gateExport()) return;
    if (selectedCount === 0) return;
    // Pré-abre a janela ANTES do await (dentro do handler de clique síncrono)
    // para evitar bloqueio de popup no mobile e desktop
    let preOpenedWindow = null;
    if (Platform.OS === 'web' && !isMobileWeb()) {
      try { preOpenedWindow = window.open('', '_blank'); } catch(e) {}
    }
    setExporting(true);
    setExportError(null);
    try {
      const db = await getDatabase();
      const [perfilRows, allMPs, rawPrepIngs] = await Promise.all([
        db.getAllAsync('SELECT * FROM perfil'),
        db.getAllAsync('SELECT * FROM materias_primas'),
        db.getAllAsync('SELECT * FROM preparo_ingredientes'),
      ]);
      const perfil = perfilRows?.[0] || {};

      const mpMap = {};
      allMPs.forEach(mp => { mpMap[mp.id] = mp; });

      const ingsByPrep = {};
      rawPrepIngs.forEach(pi => {
        const mp = mpMap[pi.materia_prima_id] || {};
        const entry = {
          ...pi,
          mp_nome: mp.nome || '',
          preco_por_kg: mp.preco_por_kg || 0,
          unidade_medida: mp.unidade_medida || 'Grama(s)',
        };
        (ingsByPrep[pi.preparo_id] = ingsByPrep[pi.preparo_id] || []).push(entry);
      });

      const selectedIds = Object.entries(selected)
        .filter(([, v]) => v)
        .map(([k]) => Number(k));

      // Refaz o custo na hora de exportar (preço de insumo pode ter mudado desde a carga da aba).
      const preparosAtuais = await aplicarCustosPreparos(db, preparos);
      const fichas = [];
      for (const id of selectedIds) {
        const preparo = preparosAtuais.find(p => p.id === id);
        if (!preparo) continue;
        const ings = ingsByPrep[id] || [];
        // Sincronizado: custo_total acabou de ser calculado dos preços atuais (inclui
        // sub-receitas e embalagens). Senão, deriva de custo_por_kg.
        const custoTotal = preparo._custoSincronizado
          ? (Number(preparo.custo_total) || 0)
          : (preparo.custo_por_kg > 0 && preparo.rendimento_total > 0)
          ? calcCustoPreparo(preparo.custo_por_kg, preparo.rendimento_total, preparo.unidade_medida || 'g')
          : ings.reduce((a, ing) => {
          return a + calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada, ing.unidade_medida || 'g', ing.unidade_medida || 'g');
        }, 0);
        const rendimento = preparo.rendimento_total || 0;
        const custoPorKg = preparo.custo_por_kg || calcCustoPorKgPreparo(custoTotal, rendimento, preparo.unidade_medida);
        fichas.push({ preparo, ings, custoTotal, rendimento, custoPorKg });
      }

      if (fichas.length === 0) {
        if (preOpenedWindow && !preOpenedWindow.closed) preOpenedWindow.close();
        if (Platform.OS === 'web') alert('Nenhuma receita base válida foi encontrada para exportar.');
        else { setExportError('Nenhuma receita base válida foi encontrada para exportar.'); setTimeout(() => setExportError(null), 4000); }
        return;
      }

      const html = buildPreparosHTML(fichas, perfil, incluirAdicionais);
      if (Platform.OS !== 'web') await exportarPDFNativo(html);
      else exportarPDF(html, preOpenedWindow);
    } catch (e) {
      // Audit P0: alert exibia stack trace para usuário final. Agora msg amigável + log.
      console.error('[ExportPDF.handleExportPreparos]', e);
      if (preOpenedWindow && !preOpenedWindow.closed) preOpenedWindow.close();
      // Tour v5: prazo esgotado (WebView do PDF caiu) tem mensagem própria.
      // Tour v6 (277): o aviso sumia em 7 s e, depois de ~45 s em "Gerando
      // PDF…", parecia que nada tinha acontecido. Agora fica (com a Precí e o
      // "Tentar de novo") até a próxima tentativa.
      setExportError(e && e.code === PDF_DEMOROU ? mensagemErroPdf(e) : 'Não foi possível exportar o PDF. Verifique sua conexão e tente novamente.');
    } finally {
      setExporting(false);
    }
  };

  const handleExport = async () => {
    if (gateExport()) return;
    if (activeTab === 'preparos') return handleExportPreparos();
    if (selectedCount === 0) return;
    // Pré-abre a janela ANTES do await para evitar bloqueio de popup
    let preOpenedWindow = null;
    if (Platform.OS === 'web' && !isMobileWeb()) {
      try { preOpenedWindow = window.open('', '_blank'); } catch(e) {}
    }
    setExporting(true);
    setExportError(null);
    try {
      const db = await getDatabase();
      // Load all data with simple queries (no JOINs - Supabase wrapper handles better)
      const [perfilRows, configRows, rawProdIngs, rawProdPreps, rawProdEmbs, allMPs, allPreparos, allEmbItems, fixas, variaveis, fat] = await Promise.all([
        db.getAllAsync('SELECT * FROM perfil'),
        db.getAllAsync('SELECT * FROM configuracao'),
        db.getAllAsync('SELECT * FROM produto_ingredientes'),
        db.getAllAsync('SELECT * FROM produto_preparos'),
        db.getAllAsync('SELECT * FROM produto_embalagens'),
        db.getAllAsync('SELECT * FROM materias_primas'),
        db.getAllAsync('SELECT * FROM preparos').then(rows => aplicarCustosPreparos(db, rows)),
        db.getAllAsync('SELECT * FROM embalagens'),
        db.getAllAsync('SELECT * FROM despesas_fixas'),
        db.getAllAsync('SELECT * FROM despesas_variaveis'),
        db.getAllAsync('SELECT * FROM faturamento_mensal'),
      ]);
      const perfil = perfilRows?.[0] || {};
      const config = configRows?.[0] || {};

      // Build lookup maps
      const mpMap = {};
      allMPs.forEach(mp => { mpMap[mp.id] = mp; });
      const prepMap = {};
      allPreparos.forEach(pr => { prepMap[pr.id] = pr; });
      const embMap = {};
      allEmbItems.forEach(e => { embMap[e.id] = e; });

      // Merge names into ingredient/preparo/embalagem records
      const allIngs = rawProdIngs.map(pi => ({
        ...pi,
        mp_nome: mpMap[pi.materia_prima_id]?.nome || '',
        preco_por_kg: mpMap[pi.materia_prima_id]?.preco_por_kg || 0,
        unidade_medida: mpMap[pi.materia_prima_id]?.unidade_medida || 'Grama(s)',
      }));
      const allPreps = rawProdPreps.map(pp => ({
        ...pp,
        pr_nome: prepMap[pp.preparo_id]?.nome || '',
        custo_por_kg: prepMap[pp.preparo_id]?.custo_por_kg || 0,
        unidade_medida: prepMap[pp.preparo_id]?.unidade_medida || 'Grama(s)',
      }));
      const allEmbs = rawProdEmbs.map(pe => ({
        ...pe,
        emb_nome: embMap[pe.embalagem_id]?.nome || '',
        preco_unitario: embMap[pe.embalagem_id]?.preco_unitario || 0,
      }));

      const ingsByProd = {};
      allIngs.forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
      const prepsByProd = {};
      allPreps.forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });
      const embsByProd = {};
      allEmbs.forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });

      // Financial data for composition
      const totalFixas = fixas.reduce((a, d) => a + (d.valor || 0), 0);
      const totalVar = variaveis.reduce((a, d) => a + (d.percentual || 0), 0);
      const mesesComFat = fat.filter(f => f.valor > 0);
      const fatMedio = mesesComFat.length > 0 ? mesesComFat.reduce((a, f) => a + f.valor, 0) / mesesComFat.length : 0;

      const selectedKeys = Object.entries(selected)
        .filter(([, v]) => v)
        .map(([k]) => k);

      const fichas = [];

      for (const key of selectedKeys) {
        const produto = produtos.find(p => String(p.id) === key);
        if (!produto) continue;
        const id = produto.isCombo ? null : produto.id;

        let ings, preps, embs, cmv, custoIng = 0, custoPrep = 0, custoEmb = 0;

        if (produto.isCombo) {
          // For combos, calculate CMV from component items based on tipo
          const comboItens = produto.comboItens || [];
          let comboCmv = 0;
          const comboIngs = [];
          const comboPreps = [];
          const comboEmbs = [];
          for (const ci of comboItens) {
            const ciQty = ci.quantidade || 1;
            if (ci.tipo === 'produto') {
              // Product item → resolve its ingredients/preparos/embalagens
              const prodIngs = ingsByProd[ci.item_id] || [];
              const prodPreps = prepsByProd[ci.item_id] || [];
              const prodEmbs = embsByProd[ci.item_id] || [];
              const prodObj = produtos.find(p => p.id === ci.item_id);
              const rend = prodObj?.rendimento_unidades || 1;

              const ciIng = prodIngs.reduce((a, ing) => a + calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada, ing.unidade_medida || 'g', ing.unidade_medida || 'g'), 0);
              const ciPrep = prodPreps.reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
              const ciEmb = prodEmbs.reduce((a, pe) => a + (pe.preco_unitario || 0) * (pe.quantidade_utilizada || 1), 0);
              const ciCmv = (ciIng + ciPrep + ciEmb) / rend;
              comboCmv += ciCmv * ciQty;

              prodIngs.forEach(ing => comboIngs.push({ ...ing, mp_nome: ing.mp_nome || `Ingrediente ${ing.materia_prima_id}` }));
              prodPreps.forEach(pp => comboPreps.push({ ...pp }));
              prodEmbs.forEach(pe => comboEmbs.push({ ...pe }));
            } else if (ci.tipo === 'materia_prima') {
              // Direct matéria-prima reference
              const mp = mpMap[ci.item_id];
              if (mp) {
                const custo = calcCustoIngrediente(mp.preco_por_kg || 0, ciQty, mp.unidade_medida || 'g', mp.unidade_medida || 'g');
                comboCmv += custo;
                comboIngs.push({
                  materia_prima_id: ci.item_id,
                  mp_nome: mp.nome || '',
                  quantidade_utilizada: ciQty,
                  preco_por_kg: mp.preco_por_kg || 0,
                  unidade_medida: mp.unidade_medida || 'Grama(s)',
                });
              }
            } else if (ci.tipo === 'preparo') {
              // Preparo reference
              const prep = prepMap[ci.item_id];
              if (prep) {
                const custo = calcCustoPreparo(prep.custo_por_kg || 0, ciQty, prep.unidade_medida || 'g');
                comboCmv += custo;
                comboPreps.push({
                  preparo_id: ci.item_id,
                  pr_nome: prep.nome || '',
                  quantidade_utilizada: ciQty,
                  custo_por_kg: prep.custo_por_kg || 0,
                  unidade_medida: prep.unidade_medida || 'Grama(s)',
                });
              }
            } else if (ci.tipo === 'embalagem') {
              // Embalagem reference
              const emb = embMap[ci.item_id];
              if (emb) {
                const custo = (emb.preco_unitario || 0) * ciQty;
                comboCmv += custo;
                comboEmbs.push({
                  embalagem_id: ci.item_id,
                  emb_nome: emb.nome || '',
                  quantidade_utilizada: ciQty,
                  quantidade: ciQty,
                  preco_unitario: emb.preco_unitario || 0,
                });
              }
            }
          }
          ings = comboIngs;
          preps = comboPreps;
          embs = comboEmbs;
          cmv = comboCmv;
          custoIng = comboIngs.reduce((a, ing) => a + calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada, ing.unidade_medida || 'g', ing.unidade_medida || 'g'), 0);
          custoPrep = comboPreps.reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
          custoEmb = comboEmbs.reduce((a, pe) => a + (pe.preco_unitario || 0) * (pe.quantidade || pe.quantidade_utilizada || 1), 0);
        } else {
          ings = ingsByProd[id] || [];
          preps = prepsByProd[id] || [];
          embs = embsByProd[id] || [];

          // Cost calculations
          custoIng = ings.reduce((a, ing) => {
            return a + calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada, ing.unidade_medida || 'g', ing.unidade_medida || 'g');
          }, 0);

          custoPrep = preps.reduce((a, prep) => {
            return a + calcCustoPreparo(prep.custo_por_kg || 0, prep.quantidade_utilizada, prep.unidade_medida || 'g');
          }, 0);

          custoEmb = embs.reduce((a, emb) => {
            return a + (emb.preco_unitario || 0) * (emb.quantidade_utilizada || emb.quantidade || 1);
          }, 0);

          const cmvTotal = custoIng + custoPrep + custoEmb;
          // Venda por kg/litro usa rendimento_total; por unidade usa rendimento_unidades
          const divisor = getDivisorRendimento(produto);
          cmv = cmvTotal / divisor;
        }

        const precoVenda = produto.preco_venda || 0;

        // Calculate despesas percentuais from actual data
        const despFixasPerc = fatMedio > 0 ? totalFixas / fatMedio : 0;
        const despVarPerc = totalVar; // totalVar already in decimal form (e.g. 0.18 = 18%)
        // Mesma regra da ficha e do cadastro rápido: margem própria do produto
        // quando > 0; 0/vazio (Kit, cadastro rápido) = margem do Financeiro.
        const lucroDesejado = margemDoProduto(produto.margem_lucro_produto, config.lucro_desejado);

        // Perdas (margem_seguranca): entram no preço sugerido e saem do lucro,
        // como na Home e na tela do produto (calcLucroVendaConfig).
        const perdasPerc = Math.max(0, Number(config.margem_seguranca) || 0);
        const venda = calcLucroVendaConfig(precoVenda, cmv, { despFixasPerc, despVarPerc, margemSeguranca: perdasPerc });
        const lucroVal = precoVenda > 0 ? venda.lucro : -cmv * (1 + perdasPerc);
        const margemVal = venda.margem;
        const perdasPercPreco = precoVenda > 0 ? (cmv * perdasPerc) / precoVenda : 0;
        const markup = calcMarkup(despFixasPerc, despVarPerc, lucroDesejado);
        const precoSugerido = arredondarPrecoSugerido(calcPrecoSugerido(cmv, markup, config.margem_seguranca || 0));
        const cmvPercBruto = calcCMVPercentual(cmv, precoVenda);
        // Tour 14: as partes da "Composição do Preço" somavam 100,1%. Quando
        // elas fecham o preço (soma ~100%), arredonda pelo maior resto.
        const brutos = [cmvPercBruto, despFixasPerc, despVarPerc, perdasPercPreco];
        const fecha = precoVenda > 0 && Math.abs(brutos.reduce((a, b) => a + b, 0) + margemVal - 1) < 0.005;
        const comp = fecha ? composicaoSomando100(brutos, margemVal).custos : brutos;
        const cmvPerc = comp[0];

        fichas.push({
          produto,
          ings: ings || [],
          preps: preps || [],
          embs: embs || [],
          custoIng,
          custoPrep,
          custoEmb,
          cmv,
          precoSugerido, lucroVal, margemVal,
          cmvPerc, despFixasPerc: comp[1], despVarPerc: comp[2], perdasPercPreco: comp[3],
        });
      }

      const html = buildHTML(fichas, perfil, config, incluirAdicionais);
      if (Platform.OS !== 'web') await exportarPDFNativo(html);
      else exportarPDF(html, preOpenedWindow);
    } catch (e) {
      // Audit P0: alert com e.message não é amigável.
      console.error('[ExportPDF.handleExport]', e);
      if (preOpenedWindow && !preOpenedWindow.closed) preOpenedWindow.close();
      // Tour v5: prazo esgotado (WebView do PDF caiu) tem mensagem própria.
      // Tour v6 (277): o aviso sumia em 7 s e, depois de ~45 s em "Gerando
      // PDF…", parecia que nada tinha acontecido. Agora fica (com a Precí e o
      // "Tentar de novo") até a próxima tentativa.
      setExportError(e && e.code === PDF_DEMOROU ? mensagemErroPdf(e) : 'Não foi possível exportar o PDF. Verifique sua conexão e tente novamente.');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Loader message="Carregando suas fichas técnicas..." />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.content, isDesktop && styles.contentDesktop, { paddingBottom: isMobile ? 200 : 100 }]}>
      {/* Audit P0: banners de erro */}
      {loadError ? (
        <TouchableOpacity
          style={styles.errorBanner}
          onPress={() => {
            setLoadError(null);
            setLoading(true);
            loadProdutos();
            if (activeTab === 'preparos') loadPreparos();
          }}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Tentar carregar dados novamente"
        >
          <Icon name="alert-circle" size={16} color="#dc2626" style={{ marginRight: 8 }} />
          <Text style={styles.errorBannerText}>{loadError}</Text>
        </TouchableOpacity>
      ) : null}

      {/* Header info */}
      {/* Rodada 5 (H33): só uma frase (o título já está na barra). */}
      {/* Tour v5 (266): a explicação é a Precí falando (uma por tela). */}
      {/* Tour v6 (277): erro ao gerar o PDF = a Precí avisa, com "Tentar de novo" (uma Precí por tela). */}
      {exportError ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite">
          <PreciDica
            texto={exportError}
            reacao="atencao"
            tamanho={isDesktop ? 64 : 56}
            botao={exporting || selectedCount === 0 ? undefined : { texto: 'Tentar de novo', onPress: handleExport }}
            style={{ marginBottom: spacing.sm }}
          />
        </View>
      ) : (() => {
        const f = falaFichas({ aba: activeTab, vazio: !loading && !carregandoAba && currentItems.length === 0 });
        return <PreciDica texto={f.texto} reacao={f.reacao} tamanho={isDesktop ? 64 : 56} style={{ marginBottom: spacing.sm }} />;
      })()}

      {/* Tabs */}
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: spacing.sm }}>
        {[{key: 'produtos', label: 'Produtos'}, {key: 'preparos', label: 'Receitas base'}].map(t => (
          <TouchableOpacity key={t.key} onPress={() => { setActiveTab(t.key); setSelected({}); setBusca(''); }}
            style={{ paddingVertical: 8, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: activeTab === t.key ? colors.primary : 'transparent' }}>
            <Text style={{ fontSize: 14, fontFamily: activeTab === t.key ? fontFamily.semiBold : fontFamily.regular, color: activeTab === t.key ? colors.primary : colors.textSecondary }}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Select all */}
      {/* Tour v6 (B7, conf-desktop 055 / 332): "Marcar todos 0 de 0" e a busca
          só aparecem quando a aba tem o que marcar (nem carregando, nem vazia). */}
      {!carregandoAba && currentItems.length > 0 && (<>
      <TouchableOpacity style={styles.selectAllRow} onPress={toggleAll} activeOpacity={0.6}>
        <View style={[styles.checkbox, allSelected && styles.checkboxActive]}>
          {allSelected && <Icon name="check" size={14} color="#fff" />}
        </View>
        <Text style={styles.selectAllLabel}>Marcar todos</Text>
        <Text style={styles.countLabel}>{selectedCount} de {currentItems.length}</Text>
      </TouchableOpacity>

      {/* Search */}
      <View style={styles.searchRow}>
        <Icon name="search" size={16} color={colors.textSecondary} style={{ marginRight: 8 }} />
        <TextInput
          style={styles.searchInput}
          placeholder={activeTab === 'produtos' ? "Buscar produto..." : "Buscar receita base..."}
          placeholderTextColor={colors.placeholder}
          value={busca}
          onChangeText={setBusca}
        />
        {busca.length > 0 && (
          <TouchableOpacity hitSlop={hitSlopPara(16)} onPress={() => setBusca('')}>
            <Icon name="x" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>
      </>)}

      {/* Item list */}
      {carregandoAba ? (
        <View style={styles.emptyCard} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.emptyText}>Carregando suas receitas base…</Text>
        </View>
      ) : currentItems.length === 0 ? (
        <View style={styles.emptyCard}>
          <Icon name="inbox" size={36} color={colors.disabled} />
          <Text style={styles.emptyText}>{activeTab === 'produtos' ? 'Nenhum produto cadastrado' : 'Nenhuma receita base cadastrada'}</Text>
        </View>
      ) : (
        <View>
          {(() => {
            const groups = {};
            const filteredItems = currentItems.filter(p => !busca.trim() || normalizeStr(p.nome).includes(normalizeStr(busca)));
            filteredItems.forEach(p => {
              const cat = p.categoria_nome || 'Sem categoria';
              if (!groups[cat]) groups[cat] = [];
              groups[cat].push(p);
            });

            return Object.entries(groups).map(([catName, items], ci) => (
              <View key={catName}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4, marginTop: ci > 0 ? 10 : 0 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: corDaCategoria(catName) }} />
                  <Text style={{ fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text }}>{catName}</Text>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>({items.length})</Text>
                </View>
                <View style={isDesktop ? styles.gridContainer : undefined}>
                  {items.map(p => {
                    const isSelected = !!selected[p.id];
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={isDesktop
                          ? [styles.gridCard, isSelected && styles.gridCardActive]
                          : [styles.productRow, isSelected && styles.productRowActive]
                        }
                        onPress={() => toggleOne(p.id)}
                        activeOpacity={0.6}
                      >
                        <View style={[isDesktop ? styles.checkboxSm : styles.checkbox, isSelected && styles.checkboxActive]}>
                          {isSelected && <Icon name="check" size={isDesktop ? 10 : 14} color="#fff" />}
                        </View>
                        {Platform.OS === 'web' ? (
                          // minWidth 0 + marginRight: nome longo vira "..." em vez de
                          // encostar no preço ("Brigadeiro Gourmet caixa 1R$ 2,50").
                          <div title={p.nome} style={{ flex: 1, minWidth: 0, overflow: 'hidden', marginRight: 8 }}>
                            <Text style={isDesktop ? styles.gridCardName : styles.productName} numberOfLines={1}>{p.nome}</Text>
                          </div>
                        ) : (
                          <Text style={isDesktop ? styles.gridCardName : styles.productName} numberOfLines={1}>{p.nome}</Text>
                        )}
                        {activeTab === 'produtos' && p.preco_venda ? (
                          <Text style={isDesktop ? styles.gridCardPrice : styles.productPrice}>{formatCurrency(p.preco_venda)}</Text>
                        ) : activeTab === 'preparos' && p.rendimento_total ? (
                          <Text style={isDesktop ? styles.gridCardPrice : styles.productPrice}>{formatRendimentoPreparo(p.rendimento_total, p.unidade_medida)}</Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ));
          })()}
        </View>
      )}

      {/* Options */}
      {selectedCount > 0 && (
        <TouchableOpacity
          style={styles.optionRow}
          onPress={() => setIncluirAdicionais(!incluirAdicionais)}
          activeOpacity={0.6}
        >
          <View style={[styles.checkbox, incluirAdicionais && styles.checkboxActive]}>
            {incluirAdicionais && <Icon name="check" size={14} color="#fff" />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.optionLabel}>Incluir informações adicionais</Text>
            <Text style={styles.optionDesc}>Modo de preparo, conservação, validade e observações</Text>
          </View>
        </TouchableOpacity>
      )}

      <View style={{ height: 40 }} />
      </ScrollView>

      {/* Sticky bottom CTA — Exportar PDF */}
      <View style={[styles.stickyFooter, { bottom: bottomOffset }]} pointerEvents="box-none">
        {/* Web: diálogo de impressão (exportarPDF). App instalado: o mesmo HTML
            vira PDF com expo-print e vai para o compartilhar (exportarPDFNativo). */}
          <TouchableOpacity
            style={[styles.exportBtn, isDesktop && styles.exportBtnDesktop, selectedCount === 0 && styles.exportBtnDisabled]}
            onPress={handleExport}
            activeOpacity={0.7}
            disabled={selectedCount === 0 || exporting}
            accessibilityRole="button"
            accessibilityState={{ disabled: selectedCount === 0 || exporting, busy: exporting }}
            accessibilityLabel={
              exporting
                ? 'Gerando PDF, aguarde'
                : selectedCount === 0
                  ? 'Selecione ao menos um item para exportar'
                  : `Exportar PDF com ${selectedCount} ${activeTab === 'produtos' ? (selectedCount === 1 ? 'produto' : 'produtos') : (selectedCount === 1 ? 'receita base' : 'receitas base')}`
            }
          >
            {exporting ? (
              <>
                <ActivityIndicator size="small" color="#fff" />
                {/* Audit P1: contexto durante o export longo (era só spinner) */}
                <Text style={[styles.exportBtnText, { marginLeft: 8 }]}>
                  Gerando PDF...
                </Text>
              </>
            ) : (
              <>
                <Icon name="printer" size={18} color="#fff" />
                <Text style={styles.exportBtnText}>
                  {/* Tour desktop v6 (056): desabilitado sem dizer por quê. */}
                  {selectedCount === 0
                    ? `Marque ${activeTab === 'produtos' ? 'um produto' : 'uma receita base'} para exportar`
                    : `Exportar PDF (${selectedCount} ${activeTab === 'produtos' ? (selectedCount === 1 ? 'produto' : 'produtos') : (selectedCount === 1 ? 'receita base' : 'receitas base')})`}
                </Text>
              </>
            )}
          </TouchableOpacity>
      </View>

      {/* Planos (Fase 0) — popup ao tentar exportar PDF sem plano Pro */}
      <UpgradeModal
        visible={!!upgradeModal}
        onClose={() => setUpgradeModal(null)}
        requiredPlan={upgradeModal?.requiredPlan}
        title={upgradeModal?.title}
        message={upgradeModal?.message}
        highlights={upgradeModal?.highlights || []}
      />
    </View>
  );
}

// ============================================================
// HTML generation
// ============================================================

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Mesmo arredondamento do app (roundMoney) pra linha e total baterem.
function fmtCur(v) {
  return formatCurrency(v);
}

// Quantidade/rendimento em PT-BR: 1.1 → "1,1" (até 3 casas, sem zeros à direita).
function fmtNum(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n * 1000) / 1000).replace('.', ',');
}

// O form sugere "-18°C"; o PDF acrescenta "°C". Remove o sufixo digitado
// antes de acrescentar, senão saía "-18°C°C".
function fmtTemp(t) {
  return String(t).trim().replace(/\s*[°º]?\s*C\s*$/i, '') + '°C';
}

// Tour 13 (H19): 1 casa, igual ao app (formatMargem): "14,9%", não "14,87%".
function fmtPct(v) {
  if (v === null || v === undefined || isNaN(v)) return formatMargem(0);
  return formatMargem(Number(v));
}

function buildHTML(fichas, perfil, config, incluirAdicionais = true) {
  const dataStr = new Date().toLocaleDateString('pt-BR');
  const nomeNegocio = perfil.nome_negocio || '';

  const fichaCards = fichas.map((f, idx) => {
    const { produto, ings, preps, embs, cmv, precoSugerido, lucroVal, margemVal, perdasPercPreco = 0, cmvPerc, despFixasPerc, despVarPerc } = f;

    // Walkthrough 2026-10: linhas somavam R$ 12,03 e o Total dizia R$ 12,04
    // (total arredondado da soma crua). Agora cada linha é arredondada pra
    // centavos e o total da seção é a soma do que está impresso.
    const custoLinhaIng = (i) => roundMoney(calcCustoIngrediente(i.preco_por_kg || 0, i.quantidade_utilizada, i.unidade_medida || 'g', i.unidade_medida || 'g'));
    const custoLinhaPrep = (p) => roundMoney(calcCustoPreparo(p.custo_por_kg || 0, p.quantidade_utilizada, p.unidade_medida || 'g'));
    const custoLinhaEmb = (e) => roundMoney((e.preco_unitario || 0) * (e.quantidade_utilizada || e.quantidade || 1));
    const custoIng = ings.reduce((a, i) => a + custoLinhaIng(i), 0);
    const custoPrep = preps.reduce((a, p) => a + custoLinhaPrep(p), 0);
    const custoEmb = embs.reduce((a, e) => a + custoLinhaEmb(e), 0);

    const ingRows = ings.map(i => `
      <tr>
        <td>${escapeHtml(i.mp_nome || '')}</td>
        <td style="text-align:center">${fmtNum(i.quantidade_utilizada || 0)}</td>
        <td style="text-align:center">${escapeHtml(normalizarUnidade(i.unidade_medida) || i.unidade_medida || 'g')}</td>
        <td style="text-align:right">${fmtCur(custoLinhaIng(i))}</td>
      </tr>
    `).join('');

    const prepRows = preps.map(p => `
      <tr>
        <td>${escapeHtml(p.pr_nome || '')}</td>
        <td style="text-align:center">${fmtNum(p.quantidade_utilizada || 0)}</td>
        <td style="text-align:center">${escapeHtml(normalizarUnidade(p.unidade_medida) || p.unidade_medida || 'g')}</td>
        <td style="text-align:right">${fmtCur(custoLinhaPrep(p))}</td>
      </tr>
    `).join('');

    const embRows = embs.map(e => `
      <tr>
        <td>${escapeHtml(e.emb_nome || '')}</td>
        <td style="text-align:center">${fmtNum(e.quantidade_utilizada || e.quantidade || 1)}</td>
        <td style="text-align:right">${fmtCur(custoLinhaEmb(e))}</td>
      </tr>
    `).join('');

    const precoVenda = produto.preco_venda || 0;

    // Dados de rendimento
    const tipoVenda = getTipoVenda(produto);
    const rendUn = produto.rendimento_unidades || 1;
    const rendTotal = produto.rendimento_total || 0;
    const pesoUnitario = produto.peso_unitario || 0;

    const labelTipoVenda = tipoVenda === 'kg' ? 'por Kg' : tipoVenda === 'litro' ? 'por Litro' : 'por Unidade';
    const labelRendimento = tipoVenda === 'kg'
      ? `${fmtNum(rendTotal)} kg`
      : tipoVenda === 'litro'
        ? `${fmtNum(rendTotal)} L`
        : `${fmtNum(rendUn)} un`;

    return `
      <div class="ficha" ${idx > 0 ? 'style="page-break-before:always;"' : ''}>
        <div class="ficha-header">
          <h2>${escapeHtml(produto.nome || 'Sem nome')}</h2>
          <div class="ficha-meta">
            ${(produto.categoria_nome || produto.categoria) ? `<span class="badge">${escapeHtml(produto.categoria_nome || produto.categoria)}</span>` : ''}
            <span class="preco">${fmtCur(precoVenda)}</span>
          </div>
        </div>

        <!-- Rendimento e Unidades -->
        <div class="rendimento-grid">
          <div class="rendimento-item">
            <span class="rendimento-label">Tipo de Venda</span>
            <span class="rendimento-value">${labelTipoVenda}</span>
          </div>
          <div class="rendimento-item">
            <span class="rendimento-label">Rendimento</span>
            <span class="rendimento-value">${labelRendimento}</span>
          </div>
          ${pesoUnitario > 0 ? `
          <div class="rendimento-item">
            <span class="rendimento-label">Peso Unitário</span>
            <span class="rendimento-value">${fmtNum(pesoUnitario)} g</span>
          </div>
          ` : ''}
          ${tipoVenda !== 'unidade' && rendUn > 0 ? `
          <div class="rendimento-item">
            <span class="rendimento-label">Unidades</span>
            <span class="rendimento-value">${fmtNum(rendUn)} un</span>
          </div>
          ` : ''}
        </div>

        <!-- Resumo de Custos -->
        <div class="section-title">Resumo de Custos</div>
        <div class="resumo-grid">
          <div class="resumo-item">
            <span class="resumo-label">Custo dos itens</span>
            <span class="resumo-value">${fmtCur(cmv)}</span>
          </div>
          <div class="resumo-item">
            <span class="resumo-label">Preço sugerido</span>
            <span class="resumo-value">${fmtCur(precoSugerido)}</span>
          </div>
          <div class="resumo-item">
            <span class="resumo-label">Lucro</span>
            <span class="resumo-value" style="color:${lucroVal >= 0 ? '#2E7D32' : '#c74040'}">${fmtCur(lucroVal)}</span>
          </div>
          <div class="resumo-item">
            <span class="resumo-label">Margem</span>
            <span class="resumo-value" style="color:${margemVal >= 0 ? '#2E7D32' : '#c74040'}">${fmtPct(margemVal)}</span>
          </div>
        </div>

        ${ings.length > 0 ? `
        <!-- Ingredientes -->
        <div class="section-title">Ingredientes</div>
        <table>
          <thead>
            <tr><th>Nome</th><th style="text-align:center">Qtd</th><th style="text-align:center">Unidade</th><th style="text-align:right">Custo</th></tr>
          </thead>
          <tbody>
            ${ingRows}
            <tr class="total-row"><td colspan="3"><strong>Total de ingredientes</strong></td><td style="text-align:right"><strong>${fmtCur(custoIng)}</strong></td></tr>
          </tbody>
        </table>
        ` : ''}

        ${preps.length > 0 ? `
        <!-- Receitas base -->
        <div class="section-title">Receitas base</div>
        <table>
          <thead>
            <tr><th>Nome</th><th style="text-align:center">Qtd</th><th style="text-align:center">Unidade</th><th style="text-align:right">Custo</th></tr>
          </thead>
          <tbody>
            ${prepRows}
            <tr class="total-row"><td colspan="3"><strong>Total de receitas base</strong></td><td style="text-align:right"><strong>${fmtCur(custoPrep)}</strong></td></tr>
          </tbody>
        </table>
        ` : ''}

        ${embs.length > 0 ? `
        <!-- Embalagens -->
        <div class="section-title">Embalagens</div>
        <table>
          <thead>
            <tr><th>Nome</th><th style="text-align:center">Qtd</th><th style="text-align:right">Custo</th></tr>
          </thead>
          <tbody>
            ${embRows}
            <tr class="total-row"><td colspan="2"><strong>Total de embalagens</strong></td><td style="text-align:right"><strong>${fmtCur(custoEmb)}</strong></td></tr>
          </tbody>
        </table>
        ` : ''}

        <!-- Composição do Preço -->
        <div class="section-title">Composição do Preço</div>
        <div class="composicao-grid">
          <div class="comp-item">
            <div class="comp-bar" style="width:${Math.min(cmvPerc * 100, 100)}%; background-color:#e3704d;"></div>
            <span class="comp-label">Custo dos itens</span>
            <span class="comp-value">${fmtPct(cmvPerc)}</span>
          </div>
          <div class="comp-item">
            <div class="comp-bar" style="width:${Math.min(despFixasPerc * 100, 100)}%; background-color:#265bb0;"></div>
            <span class="comp-label">Contas do mês e seu salário</span>
            <span class="comp-value">${fmtPct(despFixasPerc)}</span>
          </div>
          <div class="comp-item">
            <div class="comp-bar" style="width:${Math.min(despVarPerc * 100, 100)}%; background-color:#e3b842;"></div>
            <span class="comp-label">Imposto e taxas da venda</span>
            <span class="comp-value">${fmtPct(despVarPerc)}</span>
          </div>
          ${perdasPercPreco > 0 ? `<div class="comp-item">
            <div class="comp-bar" style="width:${Math.min(perdasPercPreco * 100, 100)}%; background-color:#9a7bb5;"></div>
            <span class="comp-label">Perdas</span>
            <span class="comp-value">${fmtPct(perdasPercPreco)}</span>
          </div>` : ''}
          <div class="comp-item">
            <div class="comp-bar" style="width:${Math.min(Math.max(margemVal, 0) * 100, 100)}%; background-color:#2E7D32;"></div>
            <span class="comp-label">Margem</span>
            <span class="comp-value">${fmtPct(margemVal)}</span>
          </div>
        </div>

        ${incluirAdicionais && (produto.modo_preparo || produto.observacoes || produto.validade_dias || produto.temp_congelado || produto.temp_refrigerado || produto.temp_ambiente) ? `
        <!-- Informações Adicionais -->
        <div style="page-break-before: auto; margin-top: 16px;">
          <div class="section-title">Informações Adicionais</div>
          <table class="data-table" style="width: 100%;">
            <tbody>
              ${produto.modo_preparo ? `<tr><td style="font-weight:600; width:150px; vertical-align:top; padding:8px;">Modo de Preparo</td><td style="padding:8px; white-space:pre-wrap;">${escapeHtml(produto.modo_preparo)}</td></tr>` : ''}
              ${produto.validade_dias ? `<tr><td style="font-weight:600; width:150px; padding:8px;">Validade</td><td style="padding:8px;">${escapeHtml(String(produto.validade_dias))} dias</td></tr>` : ''}
              ${produto.temp_congelado && produto.tempo_congelado ? `<tr><td style="font-weight:600; width:150px; padding:8px;">Congelado</td><td style="padding:8px;">${escapeHtml(fmtTemp(produto.temp_congelado))} por ${escapeHtml(String(produto.tempo_congelado))}</td></tr>` : ''}
              ${produto.temp_refrigerado && produto.tempo_refrigerado ? `<tr><td style="font-weight:600; width:150px; padding:8px;">Refrigerado</td><td style="padding:8px;">${escapeHtml(fmtTemp(produto.temp_refrigerado))} por ${escapeHtml(String(produto.tempo_refrigerado))}</td></tr>` : ''}
              ${produto.temp_ambiente && produto.tempo_ambiente ? `<tr><td style="font-weight:600; width:150px; padding:8px;">Ambiente</td><td style="padding:8px;">${escapeHtml(fmtTemp(produto.temp_ambiente))} por ${escapeHtml(String(produto.tempo_ambiente))}</td></tr>` : ''}
              ${produto.observacoes ? `<tr><td style="font-weight:600; width:150px; vertical-align:top; padding:8px;">Observações</td><td style="padding:8px; white-space:pre-wrap;">${escapeHtml(produto.observacoes)}</td></tr>` : ''}
            </tbody>
          </table>
        </div>
        ` : ''}
      </div>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Fichas técnicas - Precificaí</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap');
  * { margin:0; padding:0; box-sizing:border-box; }
  body {
    font-family: 'DM Sans', sans-serif;
    color: #1A2B2A;
    background: #F4F6F5;
    padding: 0;
  }
  /* D-31: cabeçalho ampliado — ocupa parte significativa da página com Precificaí + nome loja + data */
  .page-header {
    background: #004d47;
    color: #fff;
    padding: 40px 48px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 110px;
  }
  .page-header h1 {
    font-size: 42px;
    font-weight: 800;
    letter-spacing: -1px;
    line-height: 1;
  }
  .page-header .negocio-nome {
    font-size: 20px;
    margin-top: 8px;
    opacity: 0.95;
    font-weight: 500;
  }
  .page-header .meta {
    text-align: right;
    font-size: 16px;
    opacity: 0.9;
    font-weight: 500;
  }
  .page-content {
    max-width: 900px;
    margin: 0 auto;
    padding: 24px 16px;
  }
  .ficha {
    background: #fff;
    border-radius: 12px;
    padding: 24px;
    margin-bottom: 24px;
    border: 1px solid #D8E0DE;
    box-shadow: 0 2px 8px rgba(0,77,71,0.06);
  }
  .ficha-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 2px solid #004d47;
  }
  .ficha-header h2 {
    font-size: 20px;
    font-weight: 700;
    color: #004d47;
  }
  .ficha-meta {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .badge {
    background: #004d4712;
    color: #004d47;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
  }
  .preco {
    font-size: 18px;
    font-weight: 700;
    color: #004d47;
  }
  .section-title {
    font-size: 14px;
    font-weight: 700;
    color: #004d47;
    margin: 16px 0 8px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .rendimento-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 10px;
    margin-bottom: 12px;
    padding: 10px 14px;
    background: #EDF5F4;
    border-radius: 8px;
    border-left: 4px solid #2E7D6F;
  }
  .rendimento-item {
    text-align: center;
  }
  .rendimento-label {
    display: block;
    font-size: 10px;
    color: #6B7D7B;
    font-weight: 600;
    text-transform: uppercase;
    margin-bottom: 2px;
  }
  .rendimento-value {
    display: block;
    font-size: 14px;
    font-weight: 700;
    color: #1A2B2A;
  }
  .resumo-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
    margin-bottom: 8px;
  }
  .resumo-item {
    background: #F4F6F5;
    border-radius: 8px;
    padding: 12px;
    text-align: center;
  }
  .resumo-label {
    display: block;
    font-size: 11px;
    color: #6B7D7B;
    font-weight: 600;
    margin-bottom: 4px;
    text-transform: uppercase;
  }
  .resumo-value {
    display: block;
    font-size: 16px;
    font-weight: 700;
    color: #1A2B2A;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 8px;
    font-size: 13px;
  }
  thead th {
    background: #F4F6F5;
    padding: 8px 10px;
    text-align: left;
    font-weight: 600;
    color: #6B7D7B;
    font-size: 11px;
    text-transform: uppercase;
    border-bottom: 1px solid #D8E0DE;
  }
  tbody td {
    padding: 8px 10px;
    border-bottom: 1px solid #F4F6F5;
  }
  .total-row td {
    border-top: 2px solid #D8E0DE;
    background: #F4F6F5;
  }
  .composicao-grid {
    margin-bottom: 8px;
  }
  .comp-item {
    display: flex;
    align-items: center;
    margin-bottom: 6px;
    position: relative;
    height: 28px;
    background: #F4F6F5;
    border-radius: 6px;
    overflow: hidden;
  }
  .comp-bar {
    position: absolute;
    left: 0;
    top: 0;
    height: 100%;
    border-radius: 6px;
    opacity: 0.2;
  }
  .comp-label {
    position: relative;
    z-index: 1;
    margin-left: 10px;
    font-size: 12px;
    font-weight: 600;
    color: #1A2B2A;
    flex: 1;
  }
  .comp-value {
    position: relative;
    z-index: 1;
    margin-right: 10px;
    font-size: 12px;
    font-weight: 700;
    color: #1A2B2A;
  }
  .page-footer {
    text-align: center;
    padding: 16px;
    font-size: 12px;
    color: #6B7D7B;
    border-top: 1px solid #D8E0DE;
    margin-top: 24px;
  }
  @page {
    /* Sessão 28.47 — bug #15: bottom 20mm reserva espaço pro footer fixo.
       Antes 10mm: footer encostava/sobrepunha conteúdo da última ficha. */
    margin: 6mm 8mm 20mm 8mm;
    size: A4;
  }
  @media print {
    body { background: #fff; padding: 0; margin: 0; }
    .page-header { margin: 0 0 8mm 0; }
    /* Sessão 28.47: padding-bottom no content evita conteúdo sob o footer fixo. */
    .page-content { padding: 0 0 14mm 0; }
    /* Tour 7 (H31): page-break-inside:avoid na ficha inteira empurrava a
       ficha (maior que o resto da página 1) para a página 2, deixando a 1ª
       só com o cabeçalho. Agora só os blocos pequenos não se partem. */
    .ficha { box-shadow: none; }
    .ficha-header, .resumo-grid, .resumo-item, tr { page-break-inside: avoid; break-inside: avoid; }
    .section-title { page-break-after: avoid; break-after: avoid; }
    /* Tour 8 (H19): a ficha passava da página 1 por uma linha e a 2ª saía só
       com "Margem". Impressão mais justa (cabeçalho, títulos e barras) e a
       composição do preço não se parte: vai inteira junto. */
    .page-header { margin: 0 0 4mm 0; }
    .section-title { margin: 10px 0 6px; }
    .comp-item { margin-bottom: 4px; }
    .composicao-grid, .comp-item { page-break-inside: avoid; break-inside: avoid; }
    /* Tour 9 (H21): 1 produto ainda abria a 2ª página só com a "Composição
       do preço" (papel Carta no Android). Cabeçalho mais baixo, ficha mais
       justa e a composição em 2 colunas: a ficha de 1 produto cabe numa página. */
    .page-header { padding: 16px 24px; min-height: 0; }
    .page-header h1 { font-size: 28px; }
    .page-header .negocio-nome { font-size: 15px; margin-top: 4px; }
    .page-header .meta { font-size: 13px; }
    .page-header .meta div:first-child { font-size: 14px !important; }
    .ficha { padding: 14px 16px; margin-bottom: 12px; }
    .ficha-header { margin-bottom: 10px; padding-bottom: 8px; }
    .rendimento-grid { margin-bottom: 6px; padding: 6px 12px; }
    .resumo-grid { gap: 8px; }
    .resumo-item { padding: 8px; }
    tbody td { padding: 5px 10px; }
    thead th { padding: 6px 10px; }
    .composicao-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 8px; }
    .comp-item { height: 24px; }
    .page-footer { position: fixed; bottom: 0; left: 0; right: 0; text-align: center; font-size: 9px; color: #999; padding: 4px; background: #fff; border-top: 1px solid #eee; }
  }
</style>
</head>
<body>
  <div class="page-header">
    <div>
      <h1>Precificaí</h1>
      ${nomeNegocio ? `<div class="negocio-nome">${escapeHtml(nomeNegocio)}</div>` : ''}
    </div>
    <div class="meta">
      <div style="font-size:18px; font-weight:600;">Fichas técnicas</div>
      <div>${dataStr}</div>
    </div>
  </div>
  <div class="page-content">
    ${fichaCards}
  </div>
  <div class="page-footer">
    Gerado por Precificaí - precificaiapp.com
  </div>
</body>
</html>`;
}

function buildPreparosHTML(fichas, perfil, incluirAdicionais = true) {
  const dataStr = new Date().toLocaleDateString('pt-BR');
  const nomeNegocio = perfil.nome_negocio || '';

  const fichaCards = fichas.map((f, idx) => {
    const { preparo, ings, custoTotal, rendimento, custoPorKg } = f;

    // Linhas arredondadas pra centavos; Total = soma do que está impresso
    // (antes: linhas somavam R$ 12,03 e o Total dizia R$ 12,04). Se a diferença
    // pro custo total passa do arredondamento, o custo inclui sub-receitas/
    // embalagens fora da tabela: aí a linha vira "Total ingredientes".
    const custoLinhaIng = (i) => roundMoney(calcCustoIngrediente(i.preco_por_kg || 0, i.quantidade_utilizada, i.unidade_medida || 'g', i.unidade_medida || 'g'));
    const totalLinhas = ings.reduce((a, i) => a + custoLinhaIng(i), 0);
    const soArredondamento = Math.abs(totalLinhas - (Number(custoTotal) || 0)) <= 0.005 * Math.max(1, ings.length) + 1e-9;
    const custoTotalExib = soArredondamento ? totalLinhas : custoTotal;

    const ingRows = ings.map(i => `
      <tr>
        <td>${escapeHtml(i.mp_nome || '')}</td>
        <td style="text-align:center">${fmtNum(i.quantidade_utilizada || 0)}</td>
        <td style="text-align:center">${escapeHtml(normalizarUnidade(i.unidade_medida) || i.unidade_medida || 'g')}</td>
        <td style="text-align:right">${fmtCur(custoLinhaIng(i))}</td>
      </tr>
    `).join('');

    return `
      <div class="ficha" ${idx > 0 ? 'style="page-break-before:always;"' : ''}>
        <div class="ficha-header">
          <h2>${escapeHtml(preparo.nome || 'Sem nome')}</h2>
          <div class="ficha-meta">
            <span class="badge">Receita base</span>
            <span class="preco">Rende ${rendimento > 0 ? escapeHtml(formatRendimentoPreparo(rendimento, preparo.unidade_medida)) : '—'}</span>
          </div>
        </div>

        <!-- Resumo de Custos -->
        <div class="section-title">Resumo de Custos</div>
        <div class="resumo-grid" style="grid-template-columns: repeat(3, 1fr);">
          <div class="resumo-item">
            <span class="resumo-label">Custo total</span>
            <span class="resumo-value">${fmtCur(custoTotalExib)}</span>
          </div>
          <div class="resumo-item">
            <span class="resumo-label">Custo/${({ peso: 'kg', volume: 'L' })[getTipoUnidade(preparo.unidade_medida || 'g')] || 'un'}</span>
            <span class="resumo-value">${fmtCur(calcCustoListaPreparo(custoPorKg, preparo.unidade_medida || 'g'))}</span>
          </div>
          <div class="resumo-item">
            <span class="resumo-label">Rendimento</span>
            <span class="resumo-value">${rendimento > 0 ? escapeHtml(formatRendimentoPreparo(rendimento, preparo.unidade_medida)) : '—'}</span>
          </div>
        </div>

        ${ings.length > 0 ? `
        <!-- Ingredientes -->
        <div class="section-title">Ingredientes</div>
        <table>
          <thead>
            <tr><th>Nome</th><th style="text-align:center">Qtd</th><th style="text-align:center">Unidade</th><th style="text-align:right">Custo</th></tr>
          </thead>
          <tbody>
            ${ingRows}
            <tr class="total-row"><td colspan="3"><strong>${soArredondamento ? 'Total' : 'Total ingredientes'}</strong></td><td style="text-align:right"><strong>${fmtCur(totalLinhas)}</strong></td></tr>
          </tbody>
        </table>
        ` : ''}

        ${incluirAdicionais && (preparo.modo_preparo || preparo.observacoes || preparo.validade_dias || preparo.temp_congelado || preparo.temp_refrigerado || preparo.temp_ambiente) ? `
        <!-- Informações Adicionais -->
        <div style="page-break-before: auto; margin-top: 16px;">
          <div class="section-title">Informações Adicionais</div>
          <table class="data-table" style="width: 100%;">
            <tbody>
              ${preparo.modo_preparo ? `<tr><td style="font-weight:600; width:150px; vertical-align:top; padding:8px;">Modo de Preparo</td><td style="padding:8px; white-space:pre-wrap;">${escapeHtml(preparo.modo_preparo)}</td></tr>` : ''}
              ${preparo.validade_dias ? `<tr><td style="font-weight:600; width:150px; padding:8px;">Validade</td><td style="padding:8px;">${escapeHtml(String(preparo.validade_dias))} dias</td></tr>` : ''}
              ${preparo.temp_congelado && preparo.tempo_congelado ? `<tr><td style="font-weight:600; width:150px; padding:8px;">Congelado</td><td style="padding:8px;">${escapeHtml(fmtTemp(preparo.temp_congelado))} por ${escapeHtml(String(preparo.tempo_congelado))}</td></tr>` : ''}
              ${preparo.temp_refrigerado && preparo.tempo_refrigerado ? `<tr><td style="font-weight:600; width:150px; padding:8px;">Refrigerado</td><td style="padding:8px;">${escapeHtml(fmtTemp(preparo.temp_refrigerado))} por ${escapeHtml(String(preparo.tempo_refrigerado))}</td></tr>` : ''}
              ${preparo.temp_ambiente && preparo.tempo_ambiente ? `<tr><td style="font-weight:600; width:150px; padding:8px;">Ambiente</td><td style="padding:8px;">${escapeHtml(fmtTemp(preparo.temp_ambiente))} por ${escapeHtml(String(preparo.tempo_ambiente))}</td></tr>` : ''}
              ${preparo.observacoes ? `<tr><td style="font-weight:600; width:150px; vertical-align:top; padding:8px;">Observações</td><td style="padding:8px; white-space:pre-wrap;">${escapeHtml(preparo.observacoes)}</td></tr>` : ''}
            </tbody>
          </table>
        </div>
        ` : ''}
      </div>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Fichas técnicas de Receitas base - Precificaí</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap');
  * { margin:0; padding:0; box-sizing:border-box; }
  body {
    font-family: 'DM Sans', sans-serif;
    color: #1A2B2A;
    background: #F4F6F5;
    padding: 0;
  }
  /* D-31: cabeçalho ampliado */
  .page-header {
    background: #004d47;
    color: #fff;
    padding: 40px 48px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 110px;
  }
  .page-header h1 { font-size: 42px; font-weight: 800; letter-spacing: -1px; line-height: 1; }
  .page-header .negocio-nome { font-size: 20px; margin-top: 8px; opacity: 0.95; font-weight: 500; }
  .page-header .meta { text-align: right; font-size: 16px; opacity: 0.9; font-weight: 500; }
  .page-content { max-width: 900px; margin: 0 auto; padding: 24px 16px; }
  .ficha {
    background: #fff; border-radius: 12px; padding: 24px; margin-bottom: 24px;
    border: 1px solid #D8E0DE; box-shadow: 0 2px 8px rgba(0,77,71,0.06);
  }
  .ficha-header {
    display: flex; justify-content: space-between; align-items: flex-start;
    margin-bottom: 16px; padding-bottom: 12px; border-bottom: 2px solid #004d47;
  }
  .ficha-header h2 { font-size: 20px; font-weight: 700; color: #004d47; }
  .ficha-meta { display: flex; align-items: center; gap: 10px; }
  .badge { background: #004d4712; color: #004d47; padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 600; }
  .preco { font-size: 18px; font-weight: 700; color: #004d47; }
  .section-title { font-size: 14px; font-weight: 700; color: #004d47; margin: 16px 0 8px; text-transform: uppercase; letter-spacing: 0.5px; }
  .resumo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 8px; }
  .resumo-item { background: #F4F6F5; border-radius: 8px; padding: 12px; text-align: center; }
  .resumo-label { display: block; font-size: 11px; color: #6B7D7B; font-weight: 600; margin-bottom: 4px; text-transform: uppercase; }
  .resumo-value { display: block; font-size: 16px; font-weight: 700; color: #1A2B2A; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 13px; }
  thead th { background: #F4F6F5; padding: 8px 10px; text-align: left; font-weight: 600; color: #6B7D7B; font-size: 11px; text-transform: uppercase; border-bottom: 1px solid #D8E0DE; }
  tbody td { padding: 8px 10px; border-bottom: 1px solid #F4F6F5; }
  .total-row td { border-top: 2px solid #D8E0DE; background: #F4F6F5; }
  .page-footer { text-align: center; padding: 16px; font-size: 12px; color: #6B7D7B; border-top: 1px solid #D8E0DE; margin-top: 24px; }
  /* D-09: margens reduzidas + remoção de break-inside:avoid (evita 1ª página em branco) */
  /* Sessão 28.47 — bug #15: aumenta margem inferior da @page pra footer fixo
     não invadir o conteúdo. Antes (10mm) ficava muito perto e sobrepondo.
     20mm dá espaço pra footer (~12mm) + margem de respiro. */
  @page { margin: 6mm 8mm 20mm 8mm; size: A4; }
  @media print {
    body { background: #fff; padding: 0; margin: 0; }
    .page-header { margin: 0 0 8mm 0; }
    /* Sessão 28.47: padding-bottom no content reserva espaço pro footer fixo. */
    .page-content { padding: 0 0 14mm 0; }
    /* Tour 7 (H31): page-break-inside:avoid na ficha inteira empurrava a
       ficha (maior que o resto da página 1) para a página 2, deixando a 1ª
       só com o cabeçalho. Agora só os blocos pequenos não se partem. */
    .ficha { box-shadow: none; }
    .ficha-header, .resumo-grid, .resumo-item, tr { page-break-inside: avoid; break-inside: avoid; }
    .section-title { page-break-after: avoid; break-after: avoid; }
    .page-footer { position: fixed; bottom: 0; left: 0; right: 0; text-align: center; font-size: 9px; color: #999; padding: 4px; background: #fff; border-top: 1px solid #eee; }
  }
</style>
</head>
<body>
  <div class="page-header">
    <div>
      <h1>Precificaí</h1>
      ${nomeNegocio ? `<div class="negocio-nome">${escapeHtml(nomeNegocio)}</div>` : ''}
    </div>
    <div class="meta">
      <div style="font-size:18px; font-weight:600;">Fichas técnicas - Receitas base</div>
      <div>${dataStr}</div>
    </div>
  </div>
  <div class="page-content">
    ${fichaCards}
  </div>
  <div class="page-footer">
    Gerado por Precificaí - precificaiapp.com
  </div>
</body>
</html>`;
}

// App instalado: HTML → PDF (expo-print) → compartilhar. Erros sobem para o
// catch de quem chamou (mensagem amigável na tela).
async function exportarPDFNativo(htmlContent) {
  const { compartilharPDF } = require('../services/arquivoNativo');
  await compartilharPDF(htmlContent, 'ficha-tecnica');
}

function exportarPDF(htmlContent, preOpenedWindow) {
  // Native (iOS/Android) usa exportarPDFNativo (expo-print + compartilhar).
  // Aqui tratamos APENAS Platform.OS === 'web'.
  if (Platform.OS !== 'web') return;

  const filename = `ficha-tecnica-${Date.now()}`;

  // M-3 defense-in-depth XSS:
  // Antes:  `win.document.write(htmlContent)` em window.open('', '_blank') —
  //         o novo documento herdava window.location.origin do app, então
  //         qualquer escape falho em campos do usuário daria acesso ao
  //         localStorage (incluindo token Supabase).
  // Agora:  Blob URL (origem opaca/null) → isolamento total do site principal.
  //
  // Trade-off: perdemos `win.print()` automático. O usuário aciona Ctrl/Cmd+P
  // ou (iOS Safari) usa o menu nativo de Compartilhar > Imprimir.

  // Se havia uma janela pré-aberta (truque antigo p/ não cair em popup blocker),
  // fechamos — o openPrintableHTML abre uma nova aba isolada.
  if (preOpenedWindow && !preOpenedWindow.closed) {
    try { preOpenedWindow.close(); } catch (_) {}
  }

  try {
    const ok = openPrintableHTML(htmlContent, filename);
    if (!ok) {
      // Fallback de último recurso — mantém o downloadBlobFallback existente,
      // que já usa Blob URL (também seguro).
      downloadBlobFallback(htmlContent, filename);
      return;
    }
    // Mensagem orientativa — varia conforme ambiente.
    try {
      const { showToast } = require('../utils/toastBus');
      if (isIOSSafari()) {
        showToast('PDF gerado · use Compartilhar para Imprimir/Salvar', 'printer', 4000);
      } else {
        // QA fix: agora abre direto o diálogo de impressão (iframe oculto, sem popup).
        showToast('Abrindo a impressão · escolha “Salvar como PDF”', 'printer', 3500);
      }
    } catch (_) {}
  } catch (e) {
    // Qualquer falha não prevista — fallback universal (também Blob).
    downloadBlobFallback(htmlContent, filename);
  }
}

// ============================================================
// Styles
// ============================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // Audit P0: banners de erro (loadError + exportError)
  errorBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fef2f2', padding: 10,
    borderRadius: borderRadius.sm, marginBottom: spacing.sm,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
  },
  errorBannerText: { color: '#dc2626', fontSize: fonts.small, flex: 1, fontFamily: fontFamily.regular },
  content: {
    paddingHorizontal: layout.screenX,
    paddingTop: spacing.md,
    paddingBottom: 220,
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
  },
  // Revisão desktop (23/12/2026): coluna central de 760 (igual à Lista de
  // compras) com a grade em 2 colunas; antes os cartões ocupavam ~400 à
  // esquerda e sobrava a metade da direita.
  contentDesktop: { maxWidth: LARGURA_DESKTOP.formulario + layout.screenX * 2 },
  exportBtnDesktop: { alignSelf: 'center', width: '100%', maxWidth: LARGURA_DESKTOP.formulario },
  // Sessão 28.55: zIndex pra ficar acima dos cards do ScrollView sem cobrir
  // a BottomTab (offset via prop `bottom` configurado no componente).
  stickyFooter: {
    position: 'absolute', left: 0, right: 0,
    paddingHorizontal: layout.screenX, paddingVertical: spacing.sm + 4,
    backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.border,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 4,
    zIndex: 5,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    ...Platform.select({
      web: { boxShadow: '0 2px 8px rgba(0,77,71,0.06)' },
      default: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 1 },
    }),
  },
  infoTitle: {
    fontSize: fonts.regular,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  infoDesc: {
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 19,
    marginBottom: spacing.sm,
  },
  searchRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    paddingHorizontal: 12, height: 40,
    marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border,
  },
  searchInput: {
    flex: 1, fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.text,
    padding: 0,
  },
  selectAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    paddingHorizontal: 12,
    minHeight: 44,
    marginBottom: spacing.sm,
    ...Platform.select({
      web: { boxShadow: '0 2px 8px rgba(0,77,71,0.06)' },
      default: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 1 },
    }),
  },
  selectAllLabel: {
    flex: 1,
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginLeft: 12,
  },
  countLabel: {
    fontSize: 13,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.inputBg,
  },
  checkboxActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    minHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  productRowActive: {
    borderColor: colors.primary + '60',
    backgroundColor: colors.primary + '06',
  },
  productName: {
    // Sessão 28.55: flex:1 + minWidth:0 + flexShrink:1 evita que nomes longos
    // (ex. "Bolo branco com maracujá") empurrem o preço pra fora da row.
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    fontSize: 14,
    fontFamily: fontFamily.regular,
    color: colors.text,
    marginLeft: 12,
  },
  productPriceWrap: { flexShrink: 0, marginLeft: 8 },
  productCategory: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    marginLeft: spacing.md,
    marginTop: 2,
  },
  productPrice: {
    flexShrink: 0,
    marginLeft: spacing.sm,
    fontSize: fonts.small,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    color: colors.primary,
  },
  // Desktop grid styles
  // Tour desktop v6 (#089): numa coluna de formulário (760) as linhas ficavam
  // em meia largura com o resto vazio; agora uma por linha, com nome e caixa
  // de marcar maiores.
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-start' },
  gridCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2, paddingVertical: 10,
    width: '100%', minWidth: 0, flexGrow: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  gridCardActive: {
    borderColor: colors.primary + '60',
    backgroundColor: colors.primary + '06',
  },
  gridCardName: { fontSize: 14, fontFamily: fontFamily.medium, fontWeight: '500', color: colors.text, flex: 1, marginRight: 8, marginLeft: 10 },
  gridCardPrice: { fontSize: 13, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, flexShrink: 0 },
  checkboxSm: {
    width: 20, height: 20, borderRadius: 4,
    borderWidth: 2, borderColor: colors.textSecondary + '99',
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.inputBg,
  },

  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: compact.radius,
    minHeight: compact.buttonHeight,
    paddingHorizontal: spacing.lg,
    gap: 8,
  },
  exportBtnDisabled: {
    backgroundColor: colors.disabled,
  },
  optionRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    padding: spacing.md, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  optionLabel: { fontSize: fonts.regular, fontFamily: fontFamily.semiBold, color: colors.text },
  optionDesc: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  exportBtnText: {
    fontSize: compact.buttonFont,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: '#fff',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  emptyText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
});
