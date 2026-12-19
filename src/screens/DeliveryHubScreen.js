import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Switch,
  ActivityIndicator, TextInput, Modal, Keyboard, Platform,
} from 'react-native';
// Sessão 28.29: styles extraídos pra arquivo dedicado (eram 238 linhas inline)
import { deliveryHubStyles as styles } from './styles/deliveryHub.styles';
import { useFocusEffect } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import Icon from '../components/Icon';
import { useSoltarAoFecharTeclado } from '../components/CampoNumero';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import Loader from '../components/Loader';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { formatCurrency, getDivisorRendimento, calcCustoIngrediente, calcCustoPreparo, safeNum, parseMoneyBR, formatNumberBR } from '../utils/calculations';
// Conta única do "mesmo lucro do balcão" (mesma da Visão geral e de Preços do Delivery).
import { calcPrecoMesmoLucroDoBalcao } from '../utils/deliveryPricing';
import { lerTaxaDigitada, textoDaTaxa } from '../utils/deliveryTaxasPlataforma';
// Sessão 28.12 (D-22b): adapter pra extrair imposto% das despesas variáveis
import { buildContextoFinanceiro, custoDelivery, embalagemDeliveryDoProduto } from '../utils/deliveryAdapter';
// Sessão 28.26: service unificado de upsert do "preço delivery cobrado pelo user"
import { upsertPrecoDelivery } from '../services/precoDeliveryService';
// D-24: simulador em lote renderiza inline dentro do hub
import SimuladorLoteScreen from './SimuladorLoteScreen';
import usePlan from '../hooks/usePlan';
import UpgradeModal from '../components/UpgradeModal';
import ProPreviewBanner from '../components/ProPreviewBanner';
import { mensagemErroSalvar } from '../utils/planGate';
import {
  taxasPadraoDaPlataforma, avisoDaPlataforma, comissaoPendente, plataformaPadraoPorNome, TAXAS_REFERENCIA_NOTA, semQuebrarData,
} from '../utils/deliveryPlataformasPadrao';
import { custosPorUnidadeDaPlataforma } from '../utils/deliveryAdapter';
import TecladoNoModal, { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';

// Whitelist de campos numéricos editáveis em delivery_config (defesa contra SQL injection no UPDATE dinâmico)
const PLAT_NUMERIC_FIELDS = Object.freeze([
  'taxa_plataforma', 'taxa_entrega', 'comissao_app', 'desconto_promocao',
  'itens_por_pedido', 'mensalidade', 'unidades_mes',
]);

/**
 * Campo de taxa da plataforma. Guarda o texto digitado (a vírgula não some) e
 * grava ao sair do campo a partir desse texto — no Android o onBlur não traz
 * `e.nativeEvent.text`, então ler do evento nunca salvava.
 */
function CampoTaxaPlataforma({ valor, campo, onSalvar, placeholder = '0', erro = false }) {
  const [texto, setTexto] = useState(() => textoDaTaxa(valor, campo));
  const editandoRef = useRef(false);
  const textoRef = useRef(texto);
  const timerRef = useRef(null);
  const onSalvarRef = useRef(onSalvar);
  onSalvarRef.current = onSalvar;
  // Valor salvo mudou por fora (recarga, outra tela) → atualiza se não está digitando.
  useEffect(() => {
    if (!editandoRef.current) {
      const t = textoDaTaxa(valor, campo);
      textoRef.current = t;
      setTexto(t);
    }
  }, [valor, campo]);
  // Android: fechar o teclado com o "voltar" NÃO tira o foco (sem onBlur/
  // onEndEditing) e sair da tela perdia o valor digitado. Grava também 800 ms
  // depois da última tecla e, se ainda houver pendência, ao desmontar.
  async function gravar() {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (!editandoRef.current) return; // grava uma vez só por edição
    editandoRef.current = false;
    const ok = await onSalvarRef.current(textoRef.current);
    if (!ok) {
      const t = textoDaTaxa(valor, campo);
      textoRef.current = t;
      setTexto(t);
    }
  }
  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (editandoRef.current) {
      editandoRef.current = false;
      onSalvarRef.current(textoRef.current);
    }
  }, []);
  // Tour 17 (rodada 18): borda verde no campo em foco (os de "Mais ajustes" não mostravam nada).
  const [foco, setFoco] = useState(false);
  // Tour 19 (rodada 20): fechar o teclado (gesto/voltar) tira o foco de vez
  // (antes só a borda saía e o cursor ficava no campo); o onBlur grava.
  const inputRef = useRef(null);
  useSoltarAoFecharTeclado(inputRef, foco);
  return (
    <TextInput
      ref={inputRef}
      style={[styles.platInput, foco && { borderColor: colors.primary }, erro && !foco && { borderColor: colors.yellow }]}
      value={texto}
      onFocus={() => { editandoRef.current = true; setFoco(true); }}
      onChangeText={(t) => {
        editandoRef.current = true;
        textoRef.current = t;
        setTexto(t);
        if (timerRef.current) clearTimeout(timerRef.current);
        // Só grava sozinho quando o texto já é um valor válido (campo vazio ou
        // "12," no meio da digitação não dispara erro nem volta o valor antigo).
        timerRef.current = setTimeout(() => {
          if (String(textoRef.current).trim() !== '' && lerTaxaDigitada(campo, textoRef.current).ok) { editandoRef.current = true; gravar(); }
        }, 800);
      }}
      onEndEditing={gravar}
      onBlur={() => { setFoco(false); gravar(); }}
      keyboardType="decimal-pad"
      placeholder={placeholder}
      placeholderTextColor={colors.placeholder}
    />
  );
}

// A aba "Visão geral" é o SimuladorLoteScreen (conta completa: custos do mês,
// imposto, comissão, taxa online, outras taxas, cupom, frete). O simulador
// antigo e a visão geral antiga deste arquivo (conta sem custos do mês nem
// imposto, cupom contado duas vezes e margem fixa de 30%) estavam desligados e
// foram removidos na auditoria 12/2026.
// Rodada 5: "Mais ajustes" abre sozinho quando a plataforma já tem algum
// desses valores salvos (cupom, entrega, unidades no pedido > 1, mensalidade).
function temAjustesSalvos(plat) {
  return safeNum(plat.desconto_promocao) > 0 || safeNum(plat.taxa_entrega) > 0
    || safeNum(plat.itens_por_pedido) > 1 || safeNum(plat.mensalidade) > 0
    || safeNum(plat.unidades_mes) > 0;
}

const TABS = [
  { key: 'plataformas', label: 'Plataformas', icon: 'smartphone' },
  { key: 'lote', label: 'Visão geral', icon: 'grid' },
];

// Atalhos (nomes de deliveryPlataformasPadrao, taxas de dez/2026). Uber Eats
// saiu: parou de entregar comida de restaurante no Brasil em 2022.
const KNOWN_PLATFORMS = [
  { nome: 'iFood Entrega', match: 'ifood', cor: '#EA1D2C', icon: 'smartphone' },
  { nome: 'iFood Básico — você entrega', match: 'ifood', cor: '#EA1D2C', icon: 'smartphone' },
  { nome: '99Food — entrega da 99', match: '99', cor: '#FFCC00', icon: 'package' },
  { nome: 'Rappi', match: 'rappi', cor: '#FF6B00', icon: 'zap' },
  { nome: 'Keeta', match: 'keeta', cor: '#FFC400', icon: 'package' },
  { nome: 'Site próprio / WhatsApp', match: 'whatsapp', cor: colors.primary, icon: 'shopping-bag' },
];

export default function DeliveryHubScreen({ navigation }) {
  // Janela "Quanto cobro": abaixo de 768 de largura cada produto vira um card
  // (nome em cima, valores embaixo) — as colunas fixas não cabem em 360 dp.
  const { width } = useResponsiveLayout();
  const precosEmCards = width < 768;
  const [activeTab, setActiveTab] = useState('plataformas');
  const [loading, setLoading] = useState(true);
  const carregouRef = useRef(false);
  const recarregarRef = useRef(false);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const isLoadingRef = useRef(false);

  // Plataformas state
  const [plataformas, setPlataformas] = useState([]);
  const [editingPlat, setEditingPlat] = useState(null);
  // Rodada 5: bloco "Mais ajustes" por plataforma ({ [id]: aberto }); sem escolha, abre se já tem valor.
  const [maisAjustes, setMaisAjustes] = useState({});
  const [newPlatNome, setNewPlatNome] = useState('');
  // Tour 19 (rodada 20): o cursor sai do campo quando o teclado fecha.
  const novaPlatRef = useRef(null);
  useSoltarAoFecharTeclado(novaPlatRef);
  const [deleteModal, setDeleteModal] = useState(null);

  // Custos dos produtos (para a coluna "Mesmo lucro" da janela "Quanto cobro")
  const [produtos, setProdutos] = useState([]);
  // Sessão 28.12 (D-22b): contexto financeiro — usa MESMA fórmula do balcão (lucro + custos fixos + variáveis + impostos)
  const [contextoFin, setContextoFin] = useState({ lucroPerc: 0.15, fixoPerc: 0, variavelPerc: 0, impostoPerc: 0 });
  // Sessão 28.20: popup de cadastro de preços por plataforma (substitui tela dedicada)
  const [precosPopupPlat, setPrecosPopupPlat] = useState(null); // { id, nome }
  const [precosProdutos, setPrecosProdutos] = useState([]); // produtos pra mostrar no popup
  const [precosMap, setPrecosMap] = useState({}); // { produtoId: precoStr }
  const [precosLoading, setPrecosLoading] = useState(false);
  const precosSaveTimers = useRef({});
  // Planos: quem está no Grátis VÊ o Delivery com os próprios dados (abas,
  // plataformas, visão geral). Só gravar — plataforma, taxa, preço — é Pro.
  const { hasFeature } = usePlan();
  const [upgradeModal, setUpgradeModal] = useState(null);
  // Retorna true (e abre o popup) quando o plano NÃO inclui o Delivery.
  function gateDelivery() {
    if (hasFeature('delivery')) return false;
    setUpgradeModal({
      requiredPlan: 'pro',
      title: 'Delivery é um recurso Pro',
      message: 'Ver a simulação é grátis. Para salvar plataformas, taxas e preços, assine:',
      highlights: ['Módulo Delivery completo (iFood, Rappi, próprio)', 'Lista de compras, Relatórios, PDF e mais'],
    });
    return true;
  }

  useFocusEffect(useCallback(() => { loadData(); }, []));

  // Sessão 28.20: carrega produtos + preços salvos quando popup abre
  useEffect(() => {
    if (!precosPopupPlat) return;
    let cancelled = false;
    (async () => {
      setPrecosLoading(true);
      try {
        const db = await getDatabase();
        const [prods, ppds] = await Promise.all([
          db.getAllAsync('SELECT id, nome, preco_venda FROM produtos ORDER BY nome'),
          db.getAllAsync('SELECT produto_id, preco_venda FROM produto_preco_delivery WHERE plataforma_id = ?', [precosPopupPlat.id]).catch(() => []),
        ]);
        if (cancelled) return;
        setPrecosProdutos(prods || []);
        const map = {};
        (ppds || []).forEach(r => {
          const v = Number(r.preco_venda);
          if (Number.isFinite(v) && v > 0) map[r.produto_id] = String(v.toFixed(2)).replace('.', ',');
        });
        setPrecosMap(map);
      } catch (e) {
        console.warn('[DeliveryHub.precosPopup.load]', e?.message || e);
      } finally {
        if (!cancelled) setPrecosLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [precosPopupPlat?.id]);

  async function salvarPrecoDelivery(produtoId, valorStr) {
    if (!precosPopupPlat) return false;
    // Sessão 28.26: delegado pro service unificado em precoDeliveryService.
    const db = await getDatabase();
    const r = await upsertPrecoDelivery(db, {
      produtoId,
      plataformaId: precosPopupPlat.id,
      precoVenda: valorStr,
    });
    if (r.planRejected) {
      setSaveError(r.error);
      setTimeout(() => setSaveError(null), 6000);
    }
    return r.ok;
  }

  function handlePrecoChange(produtoId, valor) {
    setPrecosMap(prev => ({ ...prev, [produtoId]: valor }));
    if (precosSaveTimers.current[produtoId]) clearTimeout(precosSaveTimers.current[produtoId]);
    precosSaveTimers.current[produtoId] = setTimeout(() => salvarPrecoDelivery(produtoId, valor), 800);
  }

  // Sessão 28.25: garante que toda última digitação seja persistida quando o
  // popup fecha — independente do botão usado (X, "Fechar", "Salvar todos",
  // ou clique fora). Antes (B6 do auditor): se o user fechasse via X dentro
  // da janela de debounce, o setTimeout disparava com `precosPopupPlat = null`
  // e abortava silenciosamente em `salvarPrecoDelivery`. Resultado: última
  // edição perdida.
  async function flushPrecosPopup() {
    const ids = Object.keys(precosSaveTimers.current);
    if (ids.length === 0) return;
    const promises = [];
    ids.forEach(id => {
      if (precosSaveTimers.current[id]) {
        clearTimeout(precosSaveTimers.current[id]);
        delete precosSaveTimers.current[id];
        // Pega o valor atual do map (captura no momento do flush, não do timer)
        if (precosMap[id] != null) promises.push(salvarPrecoDelivery(id, precosMap[id]));
      }
    });
    await Promise.all(promises);
  }

  async function fecharPrecosPopup() {
    await flushPrecosPopup();
    setPrecosPopupPlat(null);
  }

  async function loadData() {
    // Pedido no meio de outra carga: roda de novo no fim (senão a plataforma
    // recém-adicionada ficava sem margem até a próxima abertura).
    if (isLoadingRef.current) { recarregarRef.current = true; return; }
    isLoadingRef.current = true;
    // Tour 10 (H30): recarga depois de adicionar/editar plataforma recalcula
    // por baixo, sem trocar a tela por "Calculando margens…" (perdia a rolagem).
    if (!carregouRef.current) setLoading(true);
    setLoadError(null);
    try {
    const db = await getDatabase();
    const [plats, prods, allIngs, allPreps, allEmbs, embsAll, cfgRows, fixasRows, varsRows, fatRows] = await Promise.all([
      db.getAllAsync('SELECT * FROM delivery_config ORDER BY id'),
      db.getAllAsync('SELECT * FROM produtos WHERE preco_venda > 0 ORDER BY nome'),
      db.getAllAsync('SELECT pi.produto_id, pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id'),
      db.getAllAsync('SELECT pp.produto_id, pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id'),
      db.getAllAsync('SELECT pe.produto_id, pe.quantidade_utilizada, em.preco_unitario FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id'),
      db.getAllAsync('SELECT id, nome, preco_unitario FROM embalagens'),
      // Sessão 28.12 (D-22b): contexto financeiro — mesma fonte usada no balcão
      db.getAllAsync('SELECT * FROM configuracao'),
      db.getAllAsync('SELECT valor FROM despesas_fixas'),
      db.getAllAsync('SELECT descricao, percentual FROM despesas_variaveis'),
      db.getAllAsync('SELECT valor FROM faturamento_mensal WHERE valor > 0'),
    ]);

    setPlataformas(plats);

    // Sessão 28.26: usa builder unificado em deliveryAdapter (substitui ~10 linhas)
    try {
      setContextoFin(buildContextoFinanceiro({
        cfgRows, fixasRows, varsRows, fatRows,
        options: { usarLucroDelivery: true },
      }));
    } catch (e) {
      console.warn('[DeliveryHubScreen.contextoFin]', e?.message || e);
    }

    // Build product cost data
    const ingsByProd = {};
    allIngs.forEach(i => { (ingsByProd[i.produto_id] = ingsByProd[i.produto_id] || []).push(i); });
    const prepsByProd = {};
    allPreps.forEach(p => { (prepsByProd[p.produto_id] = prepsByProd[p.produto_id] || []).push(p); });
    const embsByProd = {};
    allEmbs.forEach(e => { (embsByProd[e.produto_id] = embsByProd[e.produto_id] || []).push(e); });

    // Produto sem receita (do cardápio, ainda sem ingrediente) fica fora: custo 0 inventaria o preço do delivery.
    const prodData = prods.filter(p => (ingsByProd[p.id] || []).length || (prepsByProd[p.id] || []).length || (embsByProd[p.id] || []).length).map(p => {
      const ings = ingsByProd[p.id] || [];
      const preps = prepsByProd[p.id] || [];
      const embs = embsByProd[p.id] || [];
      const custoIng = ings.reduce((a, ing) => a + calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada, ing.unidade_medida, ing.unidade_medida || 'g'), 0);
      const custoPr = preps.reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg || 0, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
      const custoEmb = embs.reduce((a, pe) => a + (pe.quantidade_utilizada || 0) * (pe.preco_unitario || 0), 0);
      const custoUnit = (custoIng + custoPr + custoEmb) / getDivisorRendimento(p);
      // Custo no delivery = ingredientes + embalagem de delivery do produto
      // (produtos.embalagem_delivery_id × quantidade). Sem embalagem → igual ao custoUnit.
      const embDelivery = embalagemDeliveryDoProduto(p, embsAll || []);
      const custoDeliveryUnit = custoDelivery({ cmv: custoUnit, embalagemDeliveryPreco: embDelivery.preco, embalagemDeliveryQtd: embDelivery.qtd });
      return { ...p, custoUnit, custoDelivery: custoDeliveryUnit, embDeliveryCusto: embDelivery.custo };
    });
    setProdutos(prodData);
    carregouRef.current = true;
    } catch (e) {
      console.error('[DeliveryHubScreen.loadData]', e);
      setLoadError('Não foi possível carregar dados do delivery. Toque para tentar novamente.');
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
      if (recarregarRef.current) { recarregarRef.current = false; loadData(); }
    }
  }

  // ── Plataformas functions ──
  async function togglePlataforma(plat) {
    if (gateDelivery()) return;
    try {
      const db = await getDatabase();
      const newAtivo = plat.ativo ? 0 : 1;
      await db.runAsync('UPDATE delivery_config SET ativo = ? WHERE id = ?', [newAtivo, plat.id]);
      setPlataformas(prev => prev.map(p => p.id === plat.id ? { ...p, ativo: newAtivo } : p));
      // Sessão 28.50: quando ATIVAR uma plataforma, abrir expandida automaticamente
      // pra user já ver os campos de taxa/comissão sem precisar clicar de novo.
      if (newAtivo) setEditingPlat(plat.id);
    } catch (e) {
      console.error('[DeliveryHubScreen.togglePlataforma]', e);
      setSaveError(mensagemErroSalvar(e, 'Não foi possível ativar/desativar essa plataforma.'));
      setTimeout(() => setSaveError(null), 4000);
    }
  }

  // Recebe o TEXTO guardado pelo campo (CampoTaxaPlataforma) — não o evento:
  // no Android o onBlur não traz `nativeEvent.text`. Devolve true se gravou
  // (ou se não mudou nada); false → o campo volta a mostrar o valor salvo.
  async function savePlatField(platId, field, texto) {
    // Validação de field name (defesa contra SQL injection no UPDATE dinâmico)
    if (!PLAT_NUMERIC_FIELDS.includes(field)) {
      console.error('[DeliveryHubScreen.savePlatField] campo não permitido:', field);
      return false;
    }
    const lido = lerTaxaDigitada(field, texto);
    if (!lido.ok) {
      setSaveError(lido.erro);
      setTimeout(() => setSaveError(null), 4000);
      return false;
    }
    const atual = plataformas.find(p => p.id === platId);
    if (atual) {
      const salvoVazio = atual[field] === null || atual[field] === undefined || atual[field] === '';
      if (lido.valor === null ? salvoVazio : (!salvoVazio && Math.abs(safeNum(atual[field]) - lido.valor) < 1e-9)) return true;
    }
    if (gateDelivery()) return false;
    try {
      const db = await getDatabase();
      await db.runAsync(`UPDATE delivery_config SET ${field} = ? WHERE id = ?`, [lido.valor, platId]);
      setPlataformas(prev => prev.map(p => p.id === platId ? { ...p, [field]: lido.valor } : p));
      return true;
    } catch (e) {
      console.error('[DeliveryHubScreen.savePlatField]', field, e);
      setSaveError(mensagemErroSalvar(e, 'Não foi possível salvar essa alteração. Tente novamente.'));
      setTimeout(() => setSaveError(null), 4000);
      return false;
    }
  }

  // Rodada 5 (H35): o atalho (iFood, Rappi...) já adiciona com um toque.
  async function addPlataforma(nomeAtalho) {
    const nome = (typeof nomeAtalho === 'string' ? nomeAtalho : newPlatNome).trim();
    if (!nome) return;
    if (gateDelivery()) return;
    // Plataforma conhecida (iFood, Rappi...) já entra com a comissão e a taxa de
    // pagamento online padrão — antes gravava 0% e 0 mesmo pelo atalho "iFood".
    // Desconhecida (ou Keeta): comissão em branco — a pessoa digita a do contrato.
    // Site Próprio / WhatsApp: pagamento = taxa da maquininha do Financeiro.
    const t = taxasPadraoDaPlataforma(nome, { maquininhaPerc: contextoFin?.maquininhaPerc });
    try {
      const db = await getDatabase();
      const res = await db.runAsync(
        'INSERT INTO delivery_config (plataforma, taxa_plataforma, taxa_entrega, comissao_app, desconto_promocao, ativo) VALUES (?,?,?,?,?,?)',
        [nome, t.taxa_plataforma, t.taxa_entrega, t.comissao_app, t.desconto_promocao, 1]
      );
      setNewPlatNome('');
      // Tour 10 (H30): a plataforma nova aparece na hora (e abre para digitar
      // a comissão, se faltar); as margens recalculam em segundo plano.
      const novoId = res?.lastInsertRowId;
      if (novoId != null) {
        setPlataformas((prev) => (prev.some((p) => p.id === novoId) ? prev : [...prev, {
          id: novoId, plataforma: nome, taxa_plataforma: t.taxa_plataforma, taxa_entrega: t.taxa_entrega,
          comissao_app: t.comissao_app, desconto_promocao: t.desconto_promocao, ativo: 1,
        }]));
        if (!plataformaPadraoPorNome(nome) || comissaoPendente(t)) setEditingPlat(novoId);
        loadData();
      } else {
        await loadData();
        if (!plataformaPadraoPorNome(nome) || comissaoPendente(t)) {
          const rows = await db.getAllAsync('SELECT id FROM delivery_config WHERE plataforma = ?', [nome]);
          if (rows?.[0]?.id != null) setEditingPlat(rows[0].id);
        }
      }
    } catch (e) {
      console.error('[DeliveryHubScreen.addPlataforma]', e);
      setSaveError(mensagemErroSalvar(e, 'Não foi possível adicionar a plataforma.'));
      setTimeout(() => setSaveError(null), 4000);
    }
  }

  async function deletePlataforma(id) {
    try {
      const db = await getDatabase();
      await db.runAsync('DELETE FROM delivery_config WHERE id = ?', [id]);
      setDeleteModal(null);
      loadData();
    } catch (e) {
      console.error('[DeliveryHubScreen.deletePlataforma]', e);
      setSaveError('Não foi possível remover a plataforma.');
      setTimeout(() => setSaveError(null), 4000);
    }
  }

  function getPlatColor(nome) {
    const found = KNOWN_PLATFORMS.find(p => nome.toLowerCase().includes(p.match));
    return found?.cor || colors.primary;
  }

  // ── Render ──
  if (loading) {
    return (
      <View style={styles.container}>
        <Loader message="Calculando margens de delivery..." />
      </View>
    );
  }

  const ativas = plataformas.filter(p => p.ativo);

  return (
    <View style={styles.container}>
      {/* Sessão 25: pageShell centraliza TODO conteúdo no web (alinhado com
          Home/Simulador/Financeiro). Sem isso o conteúdo ficava colado à
          esquerda e destoava do resto do app. */}
      <View style={styles.pageShell}>
      {/* Rodada 5 (H34): sem o cabeçalho "Delivery" repetido (a barra já mostra). */}
      {/* Sessão 25: heroInfoCard removido — redundante com o subtítulo do
          pageHeader e o infoCard contextual de cada tab abaixo. */}
      <ProPreviewBanner feature="delivery" tela="Delivery" acao="salvar plataformas, taxas e preços" />

      {/* Tabs */}
      <View style={styles.tabsRow}>
        {TABS.map(tab => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, isActive && styles.tabActive]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.7}
            >
              <Icon name={tab.icon} size={14} color={isActive ? colors.primary : colors.textSecondary} />
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Antes saveError/loadError eram guardados e nunca mostrados — a pessoa
          não sabia que a taxa não tinha sido salva. */}
      {(saveError || loadError) && (
        <TouchableOpacity
          disabled={!loadError || !!saveError}
          onPress={loadData}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: spacing.md, marginTop: spacing.sm, padding: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.error + '14' }}
        >
          <Icon name="alert-triangle" size={14} color={colors.error} />
          <Text style={{ flex: 1, fontSize: fonts.small, color: colors.error, fontFamily: fontFamily.medium }}>{saveError || loadError}</Text>
        </TouchableOpacity>
      )}

      {/* Sessão 25: pageShell já cuida da centralização — ScrollView agora
          só preocupa com padding/paddingBottom interno. */}
      {/* Campos de taxa no app instalado: o teclado não cobre o campo e o 1º
          toque num botão com o teclado aberto já aciona o botão. */}
      <TelaComTeclado>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps={TOQUES_COM_TECLADO}>

        {activeTab === 'plataformas' && (
          <>
            {/* Info */}
            <View style={styles.infoCard}>
              <Icon name="info" size={16} color={colors.primary} />
              <Text style={styles.infoText}>
                Coloque o iFood ou outro app de delivery e as taxas que ele cobra; com isso a gente calcula quanto cobrar lá. {semQuebrarData(TAXAS_REFERENCIA_NOTA)}
              </Text>
            </View>

            {/* Active count */}
            <Text style={styles.countText}>{ativas.length} plataforma{ativas.length !== 1 ? 's' : ''} ativa{ativas.length !== 1 ? 's' : ''}</Text>

            {/* Plataformas list */}
            {plataformas.map(plat => {
              const isExpanded = editingPlat === plat.id;
              const cor = getPlatColor(plat.plataforma);
              return (
                <View key={plat.id} style={styles.platCard}>
                  <TouchableOpacity
                    style={styles.platHeader}
                    onPress={() => setEditingPlat(isExpanded ? null : plat.id)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.platDot, { backgroundColor: cor }]} />
                    <Text style={styles.platName}>{plat.plataforma}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Switch
                        value={!!plat.ativo}
                        onValueChange={() => togglePlataforma(plat)}
                        trackColor={{ false: colors.border, true: colors.success + '50' }}
                        thumbColor={plat.ativo ? colors.success : colors.disabled}
                        accessibilityRole="switch"
                        accessibilityLabel={`${plat.ativo ? 'Desativar' : 'Ativar'} plataforma ${plat.plataforma}`}
                        accessibilityState={{ checked: !!plat.ativo }}
                      />
                      <Text style={[styles.platStatus, { color: plat.ativo ? colors.success : colors.disabled }]}>
                        {plat.ativo ? 'Ativa' : 'Inativa'}
                      </Text>
                      <Icon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
                    </View>
                  </TouchableOpacity>

                  {isExpanded && (
                    <View style={styles.platBody}>
                      {/* Auditoria 12/2026: aviso da plataforma e comissão obrigatória. */}
                      {avisoDaPlataforma(plat.plataforma) && (
                        <Text style={styles.platAviso}>{avisoDaPlataforma(plat.plataforma)}</Text>
                      )}
                      {comissaoPendente(plat) && (
                        // Tour 6 (H39): pendência, não erro: aviso em amarelo-escuro, sem vermelho.
                        <Text style={[styles.platAviso, { color: colors.warningDark }]}>
                          Digite a comissão do seu contrato. Sem ela o app não calcula o preço aqui.
                        </Text>
                      )}
                      {/* Rodada 5: só comissão e pagamento online à vista, lado a lado; o resto
                          fica em "Mais ajustes" (fechado, abre sozinho se já tem valor salvo). */}
                      <View style={styles.platTaxasRow}>
                        <View style={styles.platTaxaCol}>
                          <Text style={[styles.platTaxaLabel, comissaoPendente(plat) && { color: colors.warningDark }]}>Comissão do app (%)</Text>
                          <CampoTaxaPlataforma valor={plat.taxa_plataforma} campo="taxa_plataforma" placeholder={comissaoPendente(plat) ? 'Digite' : '0'} erro={comissaoPendente(plat)} onSalvar={(t) => savePlatField(plat.id, 'taxa_plataforma', t)} />
                        </View>
                        <View style={styles.platTaxaCol}>
                          {/* Audit: mesmos campos/colunas da tela Plataformas (antes este editor
                              gravava "Comissão" em comissao_app e "Cupom" em embalagem_extra —
                              semântica oposta à do motor de preço). No WhatsApp/site é a taxa
                              da maquininha, Pix ou link. */}
                          <Text style={styles.platTaxaLabel}>Pagamento online (%)</Text>
                          <CampoTaxaPlataforma valor={plat.comissao_app} campo="comissao_app" onSalvar={(t) => savePlatField(plat.id, 'comissao_app', t)} />
                        </View>
                      </View>
                      {(() => {
                        const aberto = maisAjustes[plat.id] ?? temAjustesSalvos(plat);
                        return (
                          <>
                            <TouchableOpacity
                              style={styles.maisAjustesBtn}
                              onPress={() => setMaisAjustes((m) => ({ ...m, [plat.id]: !aberto }))}
                              activeOpacity={0.7}
                              accessibilityRole="button"
                              accessibilityLabel={`Mais ajustes de ${plat.plataforma}: cupom, entrega e mensalidade`}
                              accessibilityState={{ expanded: aberto }}
                            >
                              <Text style={styles.maisAjustesText}>Mais ajustes (cupom, entrega, mensalidade)</Text>
                              <Icon name={aberto ? 'chevron-up' : 'chevron-down'} size={14} color={colors.primary} duotone={false} />
                            </TouchableOpacity>
                            {aberto && (
                      <View style={styles.platFieldsRow}>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Entrega que você banca, por pedido (R$)</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.taxa_entrega} campo="taxa_entrega" onSalvar={(t) => savePlatField(plat.id, 'taxa_entrega', t)} /></View>
                        </View>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Cupom que você banca, por pedido (R$)</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.desconto_promocao} campo="desconto_promocao" onSalvar={(t) => savePlatField(plat.id, 'desconto_promocao', t)} /></View>
                        </View>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Unidades num pedido, em média</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.itens_por_pedido} campo="itens_por_pedido" placeholder="1" onSalvar={(t) => savePlatField(plat.id, 'itens_por_pedido', t)} /></View>
                        </View>
                        <Text style={styles.platAjuda}>Cupom e entrega são divididos por esse número. Marmita: 1. Docinhos: algo como 10.</Text>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Mensalidade (R$ por mês)</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.mensalidade} campo="mensalidade" onSalvar={(t) => savePlatField(plat.id, 'mensalidade', t)} /></View>
                        </View>
                        <View style={styles.platField}>
                          <Text style={styles.platFieldLabel}>Unidades vendidas por mês nela</Text>
                          <View style={styles.platFieldInput}>
                          <CampoTaxaPlataforma valor={plat.unidades_mes} campo="unidades_mes" placeholder="—" onSalvar={(t) => savePlatField(plat.id, 'unidades_mes', t)} /></View>
                        </View>
                        {(() => {
                          const porUn = custosPorUnidadeDaPlataforma(plat);
                          if (porUn.mensalidadeSemUnidades) {
                            return <Text style={[styles.platAjuda, { color: colors.error }]}>Ponha as unidades por mês: sem elas a mensalidade fica fora da conta.</Text>;
                          }
                          if (porUn.mensalidadeR > 0) {
                            return <Text style={styles.platAjuda}>Cada unidade carrega {formatCurrency(porUn.mensalidadeR)} de mensalidade.</Text>;
                          }
                          return null;
                        })()}
                      </View>
                            )}
                          </>
                        );
                      })()}
                      {/* Sessão 28.21: botão minimalista alinhado à estética do app — sem emoji, ícone discreto */}
                      <TouchableOpacity
                        style={{
                          backgroundColor: colors.surface,
                          borderWidth: 1, borderColor: colors.primary,
                          paddingVertical: 8, paddingHorizontal: 12,
                          borderRadius: 10, marginTop: spacing.sm, marginBottom: spacing.xs,
                          flexDirection: 'row', alignItems: 'center', gap: 10,
                        }}
                        onPress={() => { if (gateDelivery()) return; setPrecosPopupPlat({ id: plat.id, nome: plat.plataforma }); }}
                        activeOpacity={0.7}
                      >
                        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary + '14', alignItems: 'center', justifyContent: 'center' }}>
                          <Icon name="dollar-sign" size={14} color={colors.primary} duotone={false} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontFamily: fontFamily.semiBold, fontSize: fonts.small }}>
                            Meus preços nesta plataforma
                          </Text>
                          <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 2 }}>
                            Cadastre quanto você cobra de cada produto
                          </Text>
                        </View>
                        <Icon name="chevron-right" size={16} color={colors.textSecondary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => setDeleteModal(plat)}
                      >
                        <Icon name="trash-2" size={14} color={colors.error} />
                        <Text style={styles.deleteBtnText}>Remover plataforma</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}

            {/* Add platform */}
            <View style={styles.addPlatCard}>
              <Text style={styles.addPlatTitle}>Adicionar plataforma</Text>
              <View style={styles.addPlatRow}>
                <TextInput
                  ref={novaPlatRef}
                  style={[styles.platInput, { flex: 1 }]}
                  value={newPlatNome}
                  onChangeText={setNewPlatNome}
                  placeholder="Ex: iFood, Rappi..."
                  placeholderTextColor={colors.placeholder}
                />
                <TouchableOpacity style={styles.addBtn} onPress={addPlataforma}>
                  <Icon name="plus" size={18} color="#fff" />
                </TouchableOpacity>
              </View>
              {/* Quick add suggestions */}
              {/* Tour 10 (L06): as sugestões sumiam com 3+ plataformas (parecia
                  bug ao reabrir). Mostra sempre as que ainda faltam. */}
              {KNOWN_PLATFORMS.some(kp => !plataformas.some(p => p.plataforma.toLowerCase() === kp.nome.toLowerCase())) && (
                <View style={styles.suggestRow}>
                  {KNOWN_PLATFORMS.filter(kp => !plataformas.some(p => p.plataforma.toLowerCase() === kp.nome.toLowerCase())).map(kp => (
                    <TouchableOpacity
                      key={kp.nome}
                      style={styles.suggestChip}
                      onPress={() => addPlataforma(kp.nome)}
                    >
                      <View style={[styles.suggestDot, { backgroundColor: kp.cor }]} />
                      <Text style={styles.suggestText}>{kp.nome}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </>
        )}

        {/* D-24: simulador em lote inline (sem trocar de tela) */}
        {activeTab === 'lote' && (
          <SimuladorLoteScreen embutido />
        )}
      </ScrollView>
      </TelaComTeclado>
      </View>{/* /pageShell */}

      {/* Delete modal */}
      <ConfirmDeleteModal
        visible={!!deleteModal}
        onClose={() => setDeleteModal(null)}
        onConfirm={() => deleteModal && deletePlataforma(deleteModal.id)}
        itemName={deleteModal?.plataforma || ''}
      />

      {/* Sessão 28.20 + 28.21: Popup de cadastro de preços — UX melhorada com botão salvar explícito */}
      <Modal visible={!!precosPopupPlat} transparent animationType="fade" onRequestClose={fecharPrecosPopup}>
        <TecladoNoModal>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 16, width: '100%', maxWidth: 640, maxHeight: '88%', overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}>
            {/* Header com gradiente sutil */}
            <View style={{ padding: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.primary + '08' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontFamily: fontFamily.bold, color: colors.text }}>
                    {precosPopupPlat?.nome}
                  </Text>
                  <Text style={{ fontSize: fonts.tiny, color: colors.textSecondary, marginTop: 2 }}>
                    Quanto você cobra de cada produto lá
                  </Text>
                </View>
                <TouchableOpacity onPress={fecharPrecosPopup} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={{ padding: 6 }}>
                  <Icon name="x" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
              {/* Sessão 28.47: indicador de auto-save removido por ruído visual. */}
            </View>
            {/* Conteúdo */}
            {precosLoading ? (
              <View style={{ padding: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator color={colors.primary} />
                <Text style={{ color: colors.textSecondary, marginTop: 8 }}>Carregando produtos...</Text>
              </View>
            ) : precosProdutos.length === 0 ? (
              <View style={{ padding: spacing.lg, alignItems: 'center' }}>
                <Icon name="package" size={36} color={colors.disabled} />
                <Text style={{ color: colors.text, fontFamily: fontFamily.bold, marginTop: 8 }}>Sem produtos cadastrados</Text>
                <Text style={{ color: colors.textSecondary, marginTop: 4, textAlign: 'center', maxWidth: 280 }}>
                  Cadastre produtos primeiro pra definir preços de venda em cada plataforma.
                </Text>
              </View>
            ) : (
              <ScrollView keyboardShouldPersistTaps={TOQUES_COM_TECLADO} style={{ maxHeight: 460 }} contentContainerStyle={{ padding: spacing.md }}>
                {/* Cabeçalho de colunas só na tabela larga; no celular cada produto é um card. */}
                {!precosEmCards && (
                  <View style={{ flexDirection: 'row', paddingHorizontal: 4, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 6 }}>
                    <Text style={{ flex: 2, fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.bold, letterSpacing: 0.5 }}>PRODUTO</Text>
                    <Text style={{ width: 80, fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.bold, letterSpacing: 0.5, textAlign: 'right' }}>DIRETO</Text>
                    {/* "Mesmo lucro" (só leitura): preço nesta plataforma que rende o MESMO
                        lucro líquido R$ do balcão — mesma conta da Visão geral e de
                        Preços do Delivery (calcPrecoMesmoLucroDoBalcao). */}
                    <Text style={{ width: 90, fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.bold, letterSpacing: 0.5, textAlign: 'right' }}>LUCRAR O MESMO</Text>
                    <Text style={{ width: 110, fontSize: 11, color: colors.primary, fontFamily: fontFamily.bold, letterSpacing: 0.5, textAlign: 'right' }}>QUANTO COBRO</Text>
                  </View>
                )}
                {precosProdutos.map((p, idx) => {
                  const balcao = typeof p.preco_venda === 'number' ? p.preco_venda : Number(p.preco_venda) || 0;
                  const valorAtual = precosMap[p.id] || '';
                  const num = parseMoneyBR(valorAtual);
                  const tem = Number.isFinite(num) && num > 0;
                  const prodComCusto = produtos.find(pr => pr.id === p.id);
                  const platRow = plataformas.find(pl => pl.id === precosPopupPlat?.id);
                  const custoNoDelivery = prodComCusto
                    ? (Number.isFinite(prodComCusto.custoDelivery) ? prodComCusto.custoDelivery : prodComCusto.custoUnit)
                    : null;
                  const mesmoLucroRes = (prodComCusto && platRow)
                    ? calcPrecoMesmoLucroDoBalcao({
                        precoBalcao: balcao,
                        cmvBalcao: prodComCusto.custoUnit,
                        cmvDelivery: custoNoDelivery,
                        plat: platRow,
                        contexto: contextoFin,
                      })
                    : null;
                  const mesmoLucro = mesmoLucroRes ? mesmoLucroRes.preco : null;
                  const lucroAlvo = mesmoLucroRes ? mesmoLucroRes.lucroAlvo : 0;
                  const nomePlat = precosPopupPlat?.nome || 'app';
                  const campoPreco = (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'flex-end' }}>
                      <Text style={{ fontSize: fonts.small, color: colors.text }}>R$</Text>
                      <TextInput
                        style={{
                          width: precosEmCards ? 84 : 70, borderWidth: 1.5,
                          borderColor: tem ? colors.success : colors.border,
                          borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5,
                          fontSize: 14, color: colors.text,
                          backgroundColor: '#fff', textAlign: 'right',
                          fontFamily: tem ? fontFamily.bold : fontFamily.regular,
                        }}
                        placeholder="0,00"
                        placeholderTextColor={colors.placeholder}
                        keyboardType="decimal-pad"
                        value={valorAtual}
                        onChangeText={(v) => handlePrecoChange(p.id, v)}
                        accessibilityLabel={`Quanto você cobra de ${p.nome} em ${precosPopupPlat?.nome || 'nesta plataforma'}`}
                      />
                    </View>
                  );
                  if (precosEmCards) {
                    // H29: uma linha de leitura por produto, em frase natural:
                    // "No balcão R$ 3,27 · No iFood cobre R$ 4,59 para ganhar o mesmo R$ 0,49".
                    return (
                      <View key={p.id} style={{ paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, marginBottom: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={{ fontSize: 14, color: colors.text, fontFamily: fontFamily.semiBold }} numberOfLines={1}>{p.nome}</Text>
                            <Text style={{ fontSize: 12, lineHeight: 17, color: colors.textSecondary, marginTop: 2 }} numberOfLines={3}>
                              {`No balcão ${formatCurrency(balcao)}`}
                              {mesmoLucro != null
                                ? <Text>{` · No ${nomePlat} cobre `}<Text style={{ color: colors.primary, fontFamily: fontFamily.semiBold }}>{formatCurrency(mesmoLucro)}</Text>{` para ganhar o mesmo ${formatCurrency(lucroAlvo)}`}</Text>
                                : null}
                            </Text>
                          </View>
                          {campoPreco}
                        </View>
                      </View>
                    );
                  }
                  return (
                    <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 6, backgroundColor: idx % 2 === 0 ? 'transparent' : colors.background }}>
                      <View style={{ flex: 2 }}>
                        <Text style={{ fontSize: fonts.small, color: colors.text }} numberOfLines={2}>{p.nome}</Text>
                        {custoNoDelivery != null && (
                          <Text style={{ fontSize: 11, color: colors.textSecondary }} numberOfLines={1}>
                            Ingredientes e embalagem: {formatCurrency(custoNoDelivery)}
                          </Text>
                        )}
                      </View>
                      <Text style={{ width: 80, fontSize: fonts.small, color: colors.textSecondary, textAlign: 'right' }}>
                        R$ {formatNumberBR(balcao, 2)}
                      </Text>
                      <Text style={{ width: 90, fontSize: fonts.small, color: colors.textSecondary, textAlign: 'right' }}>
                        {mesmoLucro != null ? formatCurrency(mesmoLucro) : '—'}
                      </Text>
                      <View style={{ width: 110 }}>{campoPreco}</View>
                    </View>
                  );
                })}
              </ScrollView>
            )}
            {/* Footer com SALVAR + FECHAR */}
            <View style={{ flexDirection: 'row', padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, gap: 8, backgroundColor: colors.background }}>
              <TouchableOpacity
                style={{ flex: 1, backgroundColor: '#fff', minHeight: 40, justifyContent: 'center', borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border }}
                onPress={fecharPrecosPopup}
                activeOpacity={0.7}
              >
                <Text style={{ color: colors.textSecondary, fontFamily: fontFamily.medium, fontSize: 14 }} numberOfLines={1}>Fechar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ flex: 2, backgroundColor: colors.primary, minHeight: 44, borderRadius: 12, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}
                onPress={fecharPrecosPopup}
                activeOpacity={0.85}
              >
                <Icon name="check" size={16} color="#fff" />
                <Text style={{ color: '#fff', fontFamily: fontFamily.semiBold, fontSize: 15 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Salvar e fechar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </TecladoNoModal>
      </Modal>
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
