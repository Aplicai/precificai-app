import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { formatCurrency, converterParaBase, safeNum, getTipoUnidade } from '../utils/calculations';
import EmptyState from '../components/EmptyState';
import PreciFaixa from '../components/preci/PreciFaixa';
import PreciDica from '../components/preci/PreciDica';
import { dicaDaTela, faixaVisivel } from '../components/preci/faixa';
import InfoToast from '../components/InfoToast';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import usePersistedState from '../hooks/usePersistedState';
import useListDensity from '../hooks/useListDensity';
import { openPrintableHTML } from '../utils/openPrintableHTML';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import ProPreviewBanner from '../components/ProPreviewBanner';
import { selecionarTudoAoFocarProps, quantidadeDigitada } from '../utils/selecionarAoFocar';
import { formatQtdLista, contagemDaLista, linhaDeCompraIngrediente, linhaDeCompraEmbalagem } from '../utils/listaComprasFormat';
import { recuoBarraFixa } from '../utils/recuoFlutuante';
import { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { LARGURA_DESKTOP } from '../utils/layoutDesktop';
import { corDaCategoria } from '../utils/corCategoria';
import { hitSlopPara } from '../utils/alvoToque';


// Tour 11 (H20b): valor em reais arredondado ao centavo (sem 1,005 → 1,00).
function centavos(v) {
  const n = safeNum(v);
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizeStr(str) {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Wrapper (web) do nome nos cards: o <div title> mostra o nome inteiro no hover.
// display:flex é o que faz a reticência aparecer — o Text do react-native-web é
// `display: inline`, e `text-overflow: ellipsis` não vale em elemento inline:
// dentro de um <div> comum o nome era só cortado ("Chocolate meio am810 g").
// Como item flex o Text vira bloco; flex:1 + minWidth:0 deixam ele encolher
// antes de empurrar a quantidade.
const WEB_NOME_TRUNCADO = { display: 'flex', flex: 1, minWidth: 0, overflow: 'hidden' };

// Área de toque dos botões +/− (vertical: sem invadir o campo do lado).
const QTY_HIT_SLOP = { top: 8, bottom: 8, left: 3, right: 3 };

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export default function ListaComprasScreen({ navigation }) {
  const { isDesktop, isMobile } = useResponsiveLayout();
  const { isCompact, rowMinHeight, titleFontSize, listItemSubtitleFontSize, cardPadding } = useListDensity();
  // Sessão 28.55: BottomTab no mobile ocupa ~86px (com safe-area no iPhone).
  // Garante folga pro sticky footer não sobrepor a tab. Desktop sem tab → 16px.
  // App instalado: a tela já termina acima da tab bar — a barra fica colada
  // nela (tour v7: com folga de 16 a lista aparecia por baixo, entre as duas).
  const bottomOffset = recuoBarraFixa({ plataforma: Platform.OS, isMobile, folga: 16 });
  const [produtos, setProdutos] = useState([]);
  const [quantidades, setQuantidades] = useState({});
  const [lista, setLista] = useState(null);
  const [loading, setLoading] = useState(true);
  const [gerando, setGerando] = useState(false);
  // Audit P1: persistir busca entre navegações (padrão da casa).
  const [busca, setBusca] = usePersistedState('listaCompras.busca', '');
  // Audit P0: estados de erro (loadProdutos + gerarLista eram silent).
  const [loadError, setLoadError] = useState(null);
  const [gerarError, setGerarError] = useState(null);
  // Sessão 28.53 — toast de feedback para gerar lista / exportar PDF
  const [toast, setToast] = useState(null);
  // Auditoria Play 12/2026: o resultado de "Gerar lista" aparecia no fim da tela,
  // fora da vista. Depois de gerar, a rolagem desce até ele quando ele tiver layout.
  const scrollRef = useRef(null);
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb(scrollRef);
  const resultadoYRef = useRef(null);
  const rolarParaResultadoRef = useRef(false);
  const rolarAte = useCallback((y) => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo?.({ y: Math.max(0, y - spacing.sm), animated: true });
    });
  }, []);
  const onLayoutResultado = useCallback((e) => {
    const y = e?.nativeEvent?.layout?.y;
    if (!Number.isFinite(y)) return;
    resultadoYRef.current = y;
    if (!rolarParaResultadoRef.current) return;
    rolarParaResultadoRef.current = false;
    rolarAte(y);
  }, [rolarAte]);
  // Planos: escolher produtos e quantidades é livre; "Gerar lista" e o PDF são Pro.
  const { hasFeature } = usePlan();
  const [upgradeModal, setUpgradeModal] = useState(null);
  // Retorna true (e abre o popup) quando o plano NÃO inclui a lista de compras.
  function gateLista() {
    if (hasFeature('lista_compras')) return false;
    setUpgradeModal({
      requiredPlan: 'pro',
      title: 'Lista de compras é um recurso Pro',
      message: 'Montar a seleção é grátis. Para gerar a lista e exportar em PDF, assine:',
      highlights: ['Lista de compras automática', 'Delivery, Relatórios, PDF e mais'],
    });
    return true;
  }

  useFocusEffect(useCallback(() => {
    loadProdutos();
    return () => { setLista(null); };
  }, []));

  async function loadProdutos() {
    setLoading(true);
    setLoadError(null);
    try {
      const db = await getDatabase();
      const [rawProds, cats, comboRows, comboItensRows] = await Promise.all([
        db.getAllAsync('SELECT * FROM produtos ORDER BY nome'),
        db.getAllAsync('SELECT * FROM categorias_produtos'),
        db.getAllAsync('SELECT * FROM delivery_combos ORDER BY nome'),
        db.getAllAsync('SELECT * FROM delivery_combo_itens'),
      ]);
      const catMap = {};
      (cats || []).forEach(c => { catMap[c.id] = c.nome; });

      // Build combo items lookup
      const itensByCombo = {};
      (comboItensRows || []).forEach(ci => { (itensByCombo[ci.combo_id] = itensByCombo[ci.combo_id] || []).push(ci); });

      const prods = rawProds.map(p => ({ ...p, categoria_nome: catMap[p.categoria_id] || null, isCombo: false }))
        .sort((a, b) => (a.categoria_nome || 'zzz').localeCompare(b.categoria_nome || 'zzz') || (a.nome || '').localeCompare(b.nome || ''));

      // Add combos as items with categoria_nome "Combos Delivery"
      const comboItems = (comboRows || []).filter(c => safeNum(c.preco_venda) > 0).map(c => ({
        ...c,
        id: 'combo_' + c.id,
        comboId: c.id,
        nome: c.nome,
        categoria_nome: 'Combos',
        isCombo: true,
        comboItens: itensByCombo[c.id] || [],
      }));

      const allItems = [...prods, ...comboItems];
      setProdutos(allItems);
      const qtds = {};
      allItems.forEach(p => { qtds[p.id] = '0'; });
      setQuantidades(qtds);
    } catch (err) {
      // Audit P0: era silent — agora loga e mostra banner.
      console.error('[ListaCompras.loadProdutos]', err);
      setLoadError('Não foi possível carregar a lista de produtos. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  function setQtd(prodId, val) {
    setQuantidades(prev => ({ ...prev, [prodId]: val }));
  }

  async function gerarLista() {
    if (gateLista()) return;
    setGerando(true);
    setGerarError(null);
    try {
      const db = await getDatabase();

      // Load simple queries without JOINs (Supabase wrapper handles simple SELECTs better)
      const [allProdIngs, allProdPreps, allPreparos, allPrepIngs, allMPs, allCats, allProdEmbs] = await Promise.all([
        db.getAllAsync('SELECT * FROM produto_ingredientes'),
        db.getAllAsync('SELECT * FROM produto_preparos'),
        db.getAllAsync('SELECT * FROM preparos'),
        db.getAllAsync('SELECT * FROM preparo_ingredientes'),
        db.getAllAsync('SELECT * FROM materias_primas'),
        db.getAllAsync('SELECT * FROM categorias_insumos'),
        db.getAllAsync('SELECT * FROM produto_embalagens'),
      ]);

      // Build preparo lookup for rendimento
      const preparoMap = {};
      allPreparos.forEach(p => { preparoMap[p.id] = p; });

      // Build category lookup
      const catMap = {};
      allCats.forEach(c => { catMap[c.id] = c.nome; });

      // Build lookup maps
      const mpMap = {};
      allMPs.forEach(mp => { mpMap[mp.id] = { ...mp, categoria: catMap[mp.categoria_id] || 'Sem categoria' }; });

      const prodIngsByProd = {};
      allProdIngs.forEach(i => { (prodIngsByProd[i.produto_id] = prodIngsByProd[i.produto_id] || []).push(i); });

      const prodPrepsByProd = {};
      allProdPreps.forEach(p => { (prodPrepsByProd[p.produto_id] = prodPrepsByProd[p.produto_id] || []).push(p); });

      const prodEmbsByProd = {};
      (Array.isArray(allProdEmbs) ? allProdEmbs : []).forEach(e => { (prodEmbsByProd[e.produto_id] = prodEmbsByProd[e.produto_id] || []).push(e); });

      const prepIngsByPrep = {};
      allPrepIngs.forEach(i => { (prepIngsByPrep[i.preparo_id] = prepIngsByPrep[i.preparo_id] || []).push(i); });

      const consolidado = {}; // keyed by mp_id

      function addToConsolidado(mpId, qtGramas) {
        const mp = mpMap[mpId];
        if (!mp) return;
        if (!consolidado[mpId]) {
          consolidado[mpId] = {
            mp_id: mpId,
            nome: mp.nome,
            categoria: mp.categoria || 'Sem categoria',
            unidade_medida: mp.unidade_medida || 'Grama(s)',
            // Audit P1: safeNum protege contra NaN em estimativas.
            valor_pago: safeNum(mp.valor_pago),
            quantidade_bruta: safeNum(mp.quantidade_bruta) || 1,
            quantidade_liquida: safeNum(mp.quantidade_liquida) || 1,
            totalGramas: 0,
          };
        }
        consolidado[mpId].totalGramas += safeNum(qtGramas);
      }

      // Tour 8 (H39): embalagens (forminha, caixa, fita) também vão para a
      // lista de compras, num grupo próprio. Quantidade na unidade da
      // embalagem (un/metro/rolo); custo = quantidade × preço de cada uma.
      const embalagensLista = {}; // keyed by embalagem_id
      function addEmbalagem(embId, qtd) {
        const emb = embMap[embId];
        if (!emb || !(safeNum(qtd) > 0)) return;
        if (!embalagensLista[embId]) {
          embalagensLista[embId] = {
            mp_id: `emb-${embId}`,
            nome: emb.nome,
            categoria: 'Embalagens',
            unidade_embalagem: emb.unidade_medida || 'Unidades',
            preco_unitario: safeNum(emb.preco_unitario),
            total: 0,
          };
        }
        embalagensLista[embId].total += safeNum(qtd);
      }

      // Helper to add a product's ingredients to consolidado
      function addProdutoIngredientes(prodId, multiplicador) {
        const prodRow = allProdsRaw.find(p => p.id === prodId);
        if (!prodRow) return;
        const rendUnidades = prodRow.rendimento_unidades || 1;

        // Ingredientes diretos do produto
        const ings = prodIngsByProd[prodId] || [];
        for (const ing of ings) {
          const mp = mpMap[ing.materia_prima_id];
          if (!mp) continue;
          const qtPorUnidade = ing.quantidade_utilizada / rendUnidades;
          const qtTotal = qtPorUnidade * multiplicador;
          const qtGramas = converterParaBase(qtTotal, mp.unidade_medida || 'g');
          addToConsolidado(ing.materia_prima_id, qtGramas);
        }

        // Embalagens do produto (quantidade da receita inteira → por unidade)
        for (const pe of (prodEmbsByProd[prodId] || [])) {
          addEmbalagem(pe.embalagem_id, (safeNum(pe.quantidade_utilizada) / rendUnidades) * multiplicador);
        }

        // Preparos do produto → ingredientes do preparo
        const preps = prodPrepsByProd[prodId] || [];
        for (const prep of preps) {
          const prepIngs = prepIngsByPrep[prep.preparo_id] || [];
          const preparoInfo = preparoMap[prep.preparo_id];
          const rendPrep = preparoInfo?.rendimento_total || 1;
          const qtPrepPorUnidade = prep.quantidade_utilizada / rendUnidades;
          const qtPrepTotal = qtPrepPorUnidade * multiplicador;
          const proporcao = qtPrepTotal / rendPrep;

          for (const pi of prepIngs) {
            const mp = mpMap[pi.materia_prima_id];
            if (!mp) continue;
            const qtIngPrep = pi.quantidade_utilizada * proporcao;
            const qtGramas = converterParaBase(qtIngPrep, mp.unidade_medida || 'g');
            addToConsolidado(pi.materia_prima_id, qtGramas);
          }
        }
      }

      // Load raw products for combo ingredient lookup
      const allProdsRaw = await db.getAllAsync('SELECT id, rendimento_unidades FROM produtos');

      // Load all embalagens for combo embalagem items (embalagens are not matérias-primas)
      const allEmbalagens = await db.getAllAsync('SELECT * FROM embalagens');
      const embMap = {};
      allEmbalagens.forEach(e => { embMap[e.id] = e; });

      for (const prod of produtos) {
        const unidades = parseInt(quantidades[prod.id]) || 0;
        if (unidades <= 0) continue;

        if (prod.isCombo) {
          // Combo: break down into component items based on tipo
          const comboItens = prod.comboItens || [];
          for (const item of comboItens) {
            const qty = (item.quantidade || 1) * unidades;
            if (item.tipo === 'produto') {
              // produto → resolve its ingredients recursively
              addProdutoIngredientes(item.item_id, qty);
            } else if (item.tipo === 'materia_prima') {
              // Direct matéria-prima reference
              const mp = mpMap[item.item_id];
              if (mp) {
                const qtGramas = converterParaBase(qty, mp.unidade_medida || 'g');
                addToConsolidado(item.item_id, qtGramas);
              }
            } else if (item.tipo === 'preparo') {
              // Preparo → resolve its ingredients
              const prepIngs = prepIngsByPrep[item.item_id] || [];
              const preparoInfo = preparoMap[item.item_id];
              const rendPrep = preparoInfo?.rendimento_total || 1;
              const proporcao = qty / rendPrep;
              for (const pi of prepIngs) {
                const mp = mpMap[pi.materia_prima_id];
                if (!mp) continue;
                const qtIngPrep = pi.quantidade_utilizada * proporcao;
                const qtGramas = converterParaBase(qtIngPrep, mp.unidade_medida || 'g');
                addToConsolidado(pi.materia_prima_id, qtGramas);
              }
            } else if (item.tipo === 'embalagem') {
              addEmbalagem(item.item_id, qty);
            }
          }
        } else {
          addProdutoIngredientes(prod.id, unidades);
        }
      }

      // Converter para unidades de compra e calcular custo
      // Tour v7 desktop (067): o que se compra por unidade (ovo, embalagem) vai
      // inteiro e custa o que se leva — antes "1 un · R$ 0,37" (custo de 0,58
      // ovo). Conta em utils/listaComprasFormat (linhaDeCompra*).
      const items = Object.values(consolidado).map(item => {
        // Classificador central: 'un'/'unidade', 'L'/'mL'/litro, 'g'/'kg'. Antes usava
        // .includes('unidade')/'ml', que ERRAVA os canônicos 'un' e 'L'/'mL' → insumo
        // por unidade aparecia como "10 g" em vez de "10 un".
        const tipo = getTipoUnidade(item.unidade_medida || 'g');
        const linha = linhaDeCompraIngrediente({
          tipo,
          totalBase: item.totalGramas, // total de unidades p/ itens por unidade
          quantidadeLiquidaBase: safeNum(converterParaBase(item.quantidade_liquida, item.unidade_medida || 'g')),
          valorPago: item.valor_pago,
        });
        return { ...item, ...linha };
      });
      Object.values(embalagensLista).forEach((e) => {
        items.push({ ...e, ...linhaDeCompraEmbalagem({ unidadeEmbalagem: e.unidade_embalagem, total: e.total, precoUnitario: e.preco_unitario }) });
      });

      // Group by category
      const grouped = {};
      items.forEach(item => {
        if (!grouped[item.categoria]) grouped[item.categoria] = [];
        grouped[item.categoria].push(item);
      });
      Object.keys(grouped).forEach(cat => grouped[cat].sort((a, b) => (a.nome || '').localeCompare(b.nome || '')));

      // Passada final web 1.0.1 (print 047): somar as linhas já arredondadas
      // dava R$ 0,69 para 1 brigadeiro que a ficha diz custar R$ 0,68. Soma os
      // valores sem arredondar e arredonda só o total (o mesmo da ficha).
      const custoTotal = centavos(items.reduce((a, i) => a + safeNum(i.custoEstimado), 0));
      const categorias = Object.keys(grouped).sort((a, b) => {
        // Embalagens por último; "Sem categoria" logo antes delas.
        if (a === 'Embalagens') return 1;
        if (b === 'Embalagens') return -1;
        if (a === 'Sem categoria') return 1;
        if (b === 'Sem categoria') return -1;
        return a.localeCompare(b);
      });

      // 1ª geração: rola no onLayout do cartão. Gerar de novo (cartão já na tela):
      // rola já para a posição conhecida; se o tamanho mudar, o onLayout corrige.
      rolarParaResultadoRef.current = true;
      if (resultadoYRef.current != null) setTimeout(() => rolarAte(resultadoYRef.current), 50);
      setLista({ grouped, categorias, custoTotal, totalItems: items.length, titulo: contagemDaLista(items), arredondouUnidades: items.some((i) => i.arredondou) });
      // Sessão 28.53 — feedback após gerar lista
      setToast({ message: `Lista gerada · ${items.length} ${items.length === 1 ? 'item' : 'itens'}`, icon: 'shopping-cart' });
    } catch (e) {
      // Audit P0: catch silencioso fazia "Gerar lista" não responder.
      console.error('[ListaCompras.gerarLista]', e);
      setGerarError('Não foi possível gerar a lista. Verifique seus dados e tente novamente.');
    } finally {
      setGerando(false);
    }
  }

  // Sessão 28.55: detecta Safari em iOS (incluindo iPadOS 13+ que se reporta como Mac).
  // No iOS Safari `window.open('', '_blank')` é frequentemente bloqueado fora do
  // gesto síncrono do clique, e `win.print()` em popup também é ignorado.
  // Único caminho confiável: gerar Blob + <a download> + abrir em nova aba pro
  // usuário usar o menu Compartilhar nativo.
  function isIOSSafari() {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) ||
      (ua.includes('Mac') && typeof document !== 'undefined' && 'ontouchend' in document);
    const isSafari = /^((?!chrome|android|crios|fxios|edgios).)*safari/i.test(ua);
    return isIOS && isSafari;
  }

  async function exportarPDF() {
    if (gateLista()) return;
    if (!lista) return;

    // Sessão 28.50: puxa nome da empresa do `perfil` pra cabeçalho do PDF
    let nomeEmpresa = '';
    try {
      const db = await getDatabase();
      const rows = await db.getAllAsync('SELECT nome_negocio FROM perfil');
      if (rows && rows[0] && rows[0].nome_negocio) nomeEmpresa = String(rows[0].nome_negocio).trim();
    } catch (_) {}

    const prodsSelecionados = produtos.filter(p => parseInt(quantidades[p.id]) > 0)
      .map(p => `<li>${escapeHtml(p.nome)}${p.isCombo ? ' (Combo)' : ''} — ${quantidades[p.id]} un</li>`).join('');

    let html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <title>Lista de compras - Precificaí</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: 'Segoe UI', sans-serif; padding: 40px; color: #333; max-width: 800px; margin: 0 auto; }
      .header { text-align: center; margin-bottom: 30px; border-bottom: 3px solid #004d47; padding-bottom: 20px; }
      .header h1 { color: #004d47; font-size: 24px; }
      .header p { color: #666; font-size: 12px; margin-top: 4px; }
      .produtos { font-size: 12px; color: #666; margin-bottom: 20px; padding: 10px; background: #f5f5f5; border-radius: 8px; }
      .categoria { margin-bottom: 20px; }
      .categoria h3 { color: #004d47; font-size: 14px; padding: 8px 0; border-bottom: 1px solid #ddd; margin-bottom: 8px; }
      .item { display: flex; justify-content: space-between; padding: 6px 0 6px 16px; border-bottom: 1px solid #f0f0f0; }
      .item-nome { font-size: 14px; }
      .item-qty { font-size: 13px; color: #666; }
      .item-custo { font-size: 14px; font-weight: 600; color: #004d47; min-width: 80px; text-align: right; }
      .total { display: flex; justify-content: space-between; margin-top: 20px; padding-top: 16px; border-top: 3px solid #004d47; font-size: 18px; font-weight: 700; }
      .total-valor { color: #004d47; }
      .footer { text-align: center; margin-top: 40px; font-size: 11px; color: #999; }
      .checkbox { display: inline-block; width: 14px; height: 14px; border: 1.5px solid #999; border-radius: 3px; margin-right: 8px; vertical-align: middle; }
      @page { margin: 10mm; size: A4; }
      @media print { body { padding: 0; } .footer { position: fixed; bottom: 0; left: 0; right: 0; } }
    </style></head><body>
    <div class="header">
      ${nomeEmpresa ? `<div style="font-size:13px;color:#004d47;font-weight:700;letter-spacing:0.5px;margin-bottom:6px">${escapeHtml(nomeEmpresa)}</div>` : ''}
      <h1>Lista de compras</h1>
      <p>Gerada por Precificaí em ${new Date().toLocaleDateString('pt-BR')}</p>
    </div>
    <div class="produtos"><strong>Produção planejada:</strong><ul style="margin:8px 0 0 20px;padding:0">${prodsSelecionados}</ul></div>`;

    for (const cat of lista.categorias) {
      html += `<div class="categoria"><h3>${escapeHtml(cat)}</h3>`;
      for (const item of lista.grouped[cat]) {
        const qty = formatQtdLista(item.displayQty);
        html += `<div class="item">
          <div><span class="checkbox"></span><span class="item-nome">${escapeHtml(item.nome)}</span>
          <span class="item-qty"> (${qty} ${escapeHtml(item.displayUnit)})</span></div>
          <div class="item-custo">${formatCurrency(item.custoEstimado)}</div>
        </div>`;
      }
      html += `</div>`;
    }

    html += `<div class="total">
      <span>Custo total estimado</span>
      <span class="total-valor">${formatCurrency(lista.custoTotal)}</span>
    </div>
    <div class="footer">Gerado por Precificaí - precificaiapp.com</div>
    </body></html>`;

    // App instalado: o mesmo HTML vira PDF (expo-print) e vai para o compartilhar.
    if (Platform.OS !== 'web') {
      try {
        const { compartilharPDF } = require('../services/arquivoNativo');
        await compartilharPDF(html, 'lista-de-compras');
      } catch (e) {
        console.error('[ListaCompras.exportarPDF]', e);
        setToast({ message: 'Não foi possível gerar o PDF.', icon: 'alert-circle' });
      }
      return;
    }

    // M-3: defense-in-depth XSS — gerar via Blob URL (origem opaca) em vez de
    // window.open('', '_blank') + document.write (que herdaria origin do app
    // e exporia localStorage/token Supabase caso algum escape falhasse).
    const ok = openPrintableHTML(html, `lista-compras-${Date.now()}`);
    if (ok) {
      setToast({
        message: isIOSSafari()
          ? 'PDF gerado · use Compartilhar para Imprimir/Salvar'
          : 'Abrindo a impressão · escolha “Salvar como PDF”',
        icon: 'printer',
      });
    } else {
      setToast({ message: 'Não foi possível gerar o PDF.', icon: 'alert-circle' });
    }
  }

  const temProdutosSelecionados = Object.values(quantidades).some(v => parseInt(v) > 0);
  // Passada final web 1.0.1 (print 048): voltou tudo para 0 → a lista gerada
  // sai da tela (e o "Exportar PDF" com ela); não sobra lista velha.
  useEffect(() => {
    if (!temProdutosSelecionados) setLista(null);
  }, [temProdutosSelecionados]);

  const faixaPreciVisivel = faixaVisivel({
    carregando: loading, erro: !!loadError || !!gerarError, buscando: !!String(busca || '').trim(), vazio: produtos.length === 0,
  });

  return (
    <View style={styles.container}>
      <TelaComTeclado>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, isDesktop && styles.contentDesktop, { paddingBottom: isMobile ? 200 : 160 }]}
        keyboardShouldPersistTaps={TOQUES_COM_TECLADO}
        {...rolagem.props()}
      >
        <ProPreviewBanner
          feature="lista_compras"
          tela="Lista de compras"
          acao="gerar a lista e exportar em PDF"
          style={{ marginHorizontal: 0, marginTop: 0, marginBottom: spacing.sm }}
        />
        {/* Audit P0: banner de erro de carregamento (era silent) */}
        {loadError ? (
          <TouchableOpacity
            style={styles.errorBanner}
            onPress={loadProdutos}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Tentar carregar produtos novamente"
          >
            <Icon name="alert-circle" size={16} color="#dc2626" style={{ marginRight: 8 }} />
            <Text style={styles.errorBannerText}>{loadError}</Text>
          </TouchableOpacity>
        ) : null}
        {gerarError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Icon name="alert-circle" size={16} color="#dc2626" style={{ marginRight: 8 }} />
            <Text style={styles.errorBannerText}>{gerarError}</Text>
          </View>
        ) : null}
        {/* Info */}
        {/* Rodada 5 (H35): o título já está na barra; aqui só a explicação.
            Com produtos na tela, a explicação vira a faixa com dica da Precí
            (src/components/preci/faixa.js); carregando, com erro, buscando ou
            sem produto (o vazio já tem a Precí), fica o cartão de antes. */}
        {/* Tour v6 (265): com a lista gerada, a Precí desce para o resultado
            (uma só na tela); a faixa do topo sai. */}
        {lista ? null : faixaPreciVisivel ? (
          <PreciFaixa tela="lista_compras" visivel dica={dicaDaTela('lista_compras')} style={{ marginHorizontal: 0, marginTop: 0, marginBottom: spacing.sm }} />
        ) : (
        <View style={styles.infoCard}>
          <Icon name="shopping-cart" size={16} color={colors.primary} />
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={styles.infoDesc}>
              Diga quanto vai produzir e gere a lista de ingredientes e embalagens (receitas base incluídas).
            </Text>
          </View>
        </View>
        )}

        {/* Product quantity inputs */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Produção planejada</Text>
          {/* Tour v6 (B6): "2" o quê? A conta é por unidade do produto
              (a receita é dividida pelo rendimento). */}
          {!loading && produtos.length > 0 && (
            <Text style={styles.cardSubtitulo}>Quantas unidades de cada produto você vai fazer</Text>
          )}
          {!loading && produtos.length > 0 && (
            <View style={styles.searchRow}>
              <Icon name="search" size={14} color={colors.textSecondary} style={{ marginRight: 6 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Buscar produto..."
                placeholderTextColor={colors.placeholder}
                value={busca}
                onChangeText={setBusca}
              />
              {busca.length > 0 && (
                <TouchableOpacity hitSlop={hitSlopPara(14)} onPress={() => setBusca('')}>
                  <Icon name="x" size={14} color={colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>
          )}
          {loading ? (
            <View style={{ padding: 20, alignItems: 'center' }}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : produtos.length === 0 ? (
            <EmptyState
              icon="shopping-cart"
              title="Nenhum produto cadastrado"
              description="A lista de compras parte dos produtos que você vai produzir. Cadastre seus produtos com a receita para gerar a lista de ingredientes."
              ctaLabel="Cadastrar produto"
              onPress={() => navigation.navigate('Produtos', { screen: 'ProdutosList', params: { openNovoProduto: true } })}
              comPreci="lista_compras"
            />
          ) : (
            <View>
              {(() => {
                const groups = {};
                const filteredProds = produtos.filter(p => !busca.trim() || normalizeStr(p.nome).includes(normalizeStr(busca)));
                filteredProds.forEach(p => {
                  const cat = p.categoria_nome || 'Sem categoria';
                  if (!groups[cat]) groups[cat] = [];
                  groups[cat].push(p);
                });

                return Object.entries(groups).map(([catName, items], ci) => (
                  <View key={catName}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: isCompact ? 4 : 6, marginTop: ci > 0 ? (isCompact ? 8 : 12) : 0 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: corDaCategoria(catName) }} />
                      <Text style={{ fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text }}>{catName}</Text>
                      <Text style={{ fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary }}>({items.length})</Text>
                    </View>
                    <View style={isDesktop ? styles.gridContainer : undefined}>
                      {items.map(p => (
                        <View key={p.id} style={isDesktop ? styles.gridCardProduto : [styles.produtoRow, { minHeight: 44, paddingVertical: 4 }]}>
                          {Platform.OS === 'web' ? (
                            // minWidth:0 é crítico — sem isso o flex:1 não permite
                            // que o filho com texto truncado encolha (28.55).
                            <div title={p.nome} style={WEB_NOME_TRUNCADO}>
                              <Text style={isDesktop ? styles.gridCardName : styles.produtoNome} numberOfLines={1}>{p.nome}</Text>
                            </div>
                          ) : (
                            <Text style={isDesktop ? styles.gridCardName : styles.produtoNome} numberOfLines={1}>{p.nome}</Text>
                          )}
                          <View style={styles.qtyGroup}>
                            {(() => {
                              // Tour v6 (B6, 087/088): o "−" tinha cara de desabilitado
                              // mesmo com 2. Agora só fica apagado no 0 (nada a tirar).
                              const podeTirar = (parseInt(quantidades[p.id]) || 0) > 0;
                              return (
                                <TouchableOpacity
                                  style={[isDesktop ? styles.qtyBtnSm : styles.qtyBtn, podeTirar ? styles.qtyBtnAtivo : styles.qtyBtnApagado]}
                                  hitSlop={QTY_HIT_SLOP}
                                  disabled={!podeTirar}
                                  onPress={() => {
                                    const cur = parseInt(quantidades[p.id]) || 0;
                                    if (cur > 0) setQtd(p.id, String(cur - 1));
                                  }}
                                  accessibilityRole="button"
                                  accessibilityState={{ disabled: !podeTirar }}
                                  accessibilityLabel={`Diminuir unidades de ${p.nome}`}
                                >
                                  <Icon name="minus" size={isDesktop ? 12 : 14} color={podeTirar ? colors.primary : colors.textSecondary} />
                                </TouchableOpacity>
                              );
                            })()}
                            <TextInput
                              style={isDesktop ? styles.qtyInputSm : styles.qtyInput}
                              value={quantidades[p.id] || '0'}
                              onChangeText={v => setQtd(p.id, quantidadeDigitada(v))}
                              keyboardType="numeric"
                              {...selecionarTudoAoFocarProps(Platform.OS)}
                              accessibilityLabel={`Unidades de ${p.nome}`}
                            />
                            <TouchableOpacity
                              // Tour v7 desktop (065): o + sempre funciona — mesmo estilo
                              // "ativo" do − (antes ficava cinza e parecia desligado).
                              style={[isDesktop ? styles.qtyBtnSm : styles.qtyBtn, styles.qtyBtnAtivo]}
                              hitSlop={QTY_HIT_SLOP}
                              onPress={() => {
                                const cur = parseInt(quantidades[p.id]) || 0;
                                setQtd(p.id, String(cur + 1));
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={`Aumentar unidades de ${p.nome}`}
                            >
                              <Icon name="plus" size={isDesktop ? 12 : 14} color={colors.primary} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                ));
              })()}
            </View>
          )}
        </View>

        {/* Results */}
        {lista && (
          <View style={styles.resultCard} onLayout={onLayoutResultado}>
            <View style={styles.resultHeader}>
              <Icon name="check-circle" size={18} color={colors.success} />
              <Text style={styles.resultTitle}>
                {lista.titulo}
              </Text>
            </View>
            <PreciDica
              reacao="lista"
              texto={lista.custoTotal > 0
                ? `Leve essa lista ao mercado, que a compra sai por cerca de ${formatCurrency(lista.custoTotal)}`
                : 'Leve essa lista ao mercado e confira as quantidades antes de sair'}
              style={{ marginBottom: spacing.sm }}
            />

            {lista.categorias.map(cat => (
              <View key={cat} style={styles.categorySection}>
                <View style={styles.categoryHeader}>
                  <View style={[styles.categoryDot, { backgroundColor: colors.primary }]} />
                  <Text style={styles.categoryTitle}>{cat}</Text>
                </View>
                {isDesktop ? (
                  <View style={styles.gridContainer}>
                    {lista.grouped[cat].map(item => (
                      <View key={item.mp_id} style={styles.gridCardItem}>
                        {Platform.OS === 'web' ? (
                          <div title={item.nome} style={WEB_NOME_TRUNCADO}>
                            <Text style={styles.gridCardName} numberOfLines={1}>{item.nome}</Text>
                          </div>
                        ) : (
                          <Text style={styles.gridCardName} numberOfLines={1}>{item.nome}</Text>
                        )}
                        <Text style={styles.gridCardPrice}>
                          {formatQtdLista(item.displayQty)} {item.displayUnit} • {formatCurrency(item.custoEstimado)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  lista.grouped[cat].map(item => (
                    // Rodada 6 (H35): uma linha só de ~44: nome | quantidade | custo.
                    <View key={item.mp_id} style={styles.itemRow}>
                      <Text style={styles.itemNome} numberOfLines={1}>{item.nome}</Text>
                      <Text style={styles.itemQty} numberOfLines={1}>
                        {formatQtdLista(item.displayQty)} {item.displayUnit}
                      </Text>
                      <Text style={styles.itemCusto} numberOfLines={1}>{formatCurrency(item.custoEstimado)}</Text>
                    </View>
                  ))
                )}
              </View>
            ))}

            {/* Total */}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Custo total estimado</Text>
              <Text style={styles.totalValue}>{formatCurrency(lista.custoTotal)}</Text>
            </View>
            {/* Tour v7 desktop (067): explica por que "1 un" quando a receita usa menos. */}
            {lista.arredondouUnidades ? (
              <Text style={styles.notaArredonda}>
                O que se compra por unidade (ovo, embalagem) vai arredondado para cima, e o custo é o do que você leva.
              </Text>
            ) : null}

            {/* Tour v6 (265): o "Exportar PDF" ficava embaixo do botão fixo
                "Gerar lista"; agora ele mora no rodapé fixo, ao lado. */}
          </View>
        )}
      </ScrollView>
      </TelaComTeclado>
      {/* Acima do botão fixo "Gerar lista". */}
      <BotoesRolagem rolagem={rolagem} baixo={bottomOffset + 80} />

      {/* Sticky bottom CTA — Gerar lista */}
      {/* Tour v6 (B6, conf-mobile 032): sem produtos não há o que gerar; o
          vazio já tem o "Cadastrar produto". */}
      {(loading || produtos.length > 0 || !!lista) && (
      <View style={[styles.stickyFooter, { bottom: bottomOffset }]} pointerEvents="box-none">
        <View style={[styles.rodapeLinha, isDesktop && styles.gerarBtnDesktop]}>
        {lista ? (
          <TouchableOpacity
            style={[styles.exportBtn, styles.exportBtnRodape]}
            onPress={exportarPDF}
            accessibilityRole="button"
            accessibilityLabel="Exportar lista de compras em PDF"
          >
            <Icon name="printer" size={16} color={colors.primary} />
            <Text style={styles.exportBtnText} numberOfLines={1}>Exportar PDF</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.gerarBtn, styles.gerarBtnRodape, (!temProdutosSelecionados || gerando) && styles.gerarBtnDisabled]}
          onPress={gerarLista}
          disabled={!temProdutosSelecionados || gerando}
          accessibilityRole="button"
          accessibilityState={{ disabled: !temProdutosSelecionados || gerando, busy: gerando }}
          accessibilityLabel={gerando ? 'Gerando lista de compras' : 'Gerar lista de compras'}
        >
          {gerando ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Icon name="list" size={16} color="#fff" />
              <Text style={styles.gerarBtnText}>Gerar lista</Text>
            </>
          )}
        </TouchableOpacity>
        </View>
      </View>
      )}
      {/* Sessão 28.53 — feedback toast (gerar lista / exportar PDF) */}
      <InfoToast
        visible={!!toast}
        message={toast?.message}
        icon={toast?.icon}
        onDismiss={() => setToast(null)}
        // Tour desktop v6 (089): acima do botão fixo "Gerar lista", não em cima dele.
        baixo={bottomOffset + 80}
      />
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, maxWidth: 1200, width: '100%', paddingBottom: 220, alignSelf: 'center' },
  // Revisão desktop (23/12/2026): coluna central de 760 (padrão das telas de
  // ferramenta/formulário) com a grade em 2 colunas — antes os cartões ficavam
  // numa faixa de ~400 à esquerda e a metade da direita vazia.
  contentDesktop: { maxWidth: LARGURA_DESKTOP.formulario + spacing.md * 2 },
  // Sessão 28.55: zIndex garante que o sticky CTA fique acima de cards mas abaixo
  // da BottomTab (que tem zIndex maior no AppNavigator).
  stickyFooter: {
    position: 'absolute', left: 0, right: 0,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.border,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 4,
    zIndex: 5,
  },

  // Audit P0: banner de erro (loadError + gerarError)
  errorBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fef2f2', padding: 10,
    borderRadius: borderRadius.sm, marginBottom: spacing.sm,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
  },
  errorBannerText: { color: '#dc2626', fontSize: fonts.small, flex: 1, fontFamily: fontFamily.regular },

  infoCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.primary + '08', borderRadius: borderRadius.md,
    paddingVertical: 8, paddingHorizontal: 12, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.primary + '20',
  },
  infoTitle: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.primary, marginBottom: 2 },
  infoDesc: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, lineHeight: 18 },

  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: 12, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  cardTitle: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text, marginBottom: spacing.sm },
  searchRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.background, borderRadius: borderRadius.sm,
    paddingHorizontal: 10, paddingVertical: 8, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  searchInput: { flex: 1, fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.text, padding: 0 },
  emptyText: { fontSize: fonts.small, color: colors.textSecondary, textAlign: 'center', paddingVertical: spacing.lg },

  produtoRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 12, paddingHorizontal: 4,
    borderBottomWidth: 1, borderBottomColor: colors.border + '40',
    backgroundColor: colors.surface,
  },
  // Sessão 28.55: nome longo (ex. "Bolo branco com maracujá") sobrepunha os
  // controles de quantidade. flex:1 + minWidth:0 + flexShrink:1 garante que o
  // texto reduza/quebre antes de empurrar o grupo de qty.
  produtoNome: { flex: 1, minWidth: 0, flexShrink: 1, fontSize: 14, fontFamily: fontFamily.regular, color: colors.text, marginRight: 12 },
  // qtyGroup tem flexShrink:0 + minWidth pra nunca colapsar.
  // Auditoria Play 12/2026: +/− de 32 era pequeno para o dedo — 40 visível + hitSlop vertical (48).
  // Rodada 5 (H35): botões de 32 (o hitSlop leva o toque a 48) e campo de 32.
  qtyGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0, minWidth: 120 },
  qtyBtnAtivo: { borderColor: colors.primary + '66', backgroundColor: colors.surface },
  qtyBtnApagado: { opacity: 0.5 },
  notaArredonda: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: spacing.xs },
  cardSubtitulo: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: -4, marginBottom: spacing.sm },
  qtyBtn: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  // Android: padding vertical padrão (~10 dp) cortava o número em campo baixo.
  qtyInput: {
    width: 44, height: 30, borderWidth: 1, borderColor: colors.border,
    paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center',
    borderRadius: borderRadius.sm, textAlign: 'center',
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, backgroundColor: '#fff',
  },

  gerarBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: borderRadius.md,
    paddingVertical: 8, minHeight: 40,
  },
  gerarBtnDesktop: { alignSelf: 'center', width: '100%', maxWidth: LARGURA_DESKTOP.formulario },
  rodapeLinha: { flexDirection: 'row', gap: spacing.sm },
  gerarBtnRodape: { flex: 1 },
  exportBtnRodape: { flex: 1, marginTop: 0, minHeight: 40 },
  gerarBtnDisabled: { opacity: 0.5 },
  gerarBtnText: { fontSize: 14, fontFamily: fontFamily.bold, color: '#fff' },

  resultCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: 12, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  resultHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginBottom: spacing.sm, paddingBottom: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  resultTitle: { fontSize: 15, fontFamily: fontFamily.bold, color: colors.text },

  categorySection: { marginBottom: spacing.sm },
  categoryHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginBottom: 2, paddingBottom: 2,
  },
  categoryTitle: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary },

  itemRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    minHeight: 44, paddingVertical: 4, paddingLeft: 14,
    borderBottomWidth: 1, borderBottomColor: colors.border + '40',
  },
  itemNome: { flex: 1, minWidth: 0, fontSize: 14, fontFamily: fontFamily.regular, color: colors.text },
  itemQty: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, flexShrink: 0 },
  itemCusto: { width: 76, textAlign: 'right', fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.primary, flexShrink: 0 },

  totalRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: spacing.sm, paddingTop: spacing.sm,
    borderTopWidth: 1, borderTopColor: colors.primary + '30',
  },
  totalLabel: { fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.text },
  totalValue: { fontSize: 18, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.primary },

  // Desktop grid styles
  // Tour desktop v6 (#086/#087/#089): a produção planejada vira uma coluna só
  // na largura do cartão (antes, meia largura com o resto vazio), com nome e
  // botões maiores. A lista gerada continua em 2 colunas.
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-start' },
  gridCardProduto: {
    backgroundColor: colors.surface, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2, paddingVertical: 8,
    width: '100%', minWidth: 0, flexGrow: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  gridCardItem: {
    backgroundColor: colors.surface, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.sm, paddingVertical: 8,
    width: '49%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  gridCardName: { fontSize: 14, fontFamily: fontFamily.medium, fontWeight: '500', color: colors.text, flex: 1, marginRight: 8 },
  gridCardPrice: { fontSize: 13, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, flexShrink: 0 },
  qtyBtnSm: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  qtyInputSm: {
    width: 48, height: 32, borderWidth: 1, borderColor: colors.border,
    paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center',
    borderRadius: borderRadius.sm, textAlign: 'center',
    fontSize: 14, fontFamily: fontFamily.semiBold, backgroundColor: '#fff',
  },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },

  exportBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginTop: spacing.sm, minHeight: 36, paddingVertical: 6,
    borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.md,
    backgroundColor: colors.primary + '08',
  },
  exportBtnText: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary },
});
