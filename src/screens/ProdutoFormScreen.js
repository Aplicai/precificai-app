import React, { useState, useEffect, useCallback, useRef } from 'react';
import { marcaReal } from '../utils/insumoDisplay';
import { partesQueSomamOTotal } from '../utils/partesSomamPreco';
import { ScrollView, View, Text, StyleSheet, TouchableOpacity, Pressable, Alert, Modal, TextInput, Platform, Switch, useWindowDimensions, ActivityIndicator, Keyboard } from 'react-native';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import { rowsOrThrow } from '../database/dbResult';
import { serializarSalvamento, aguardarSalvamento, ocupadoSalvamento, piorErroCarga, podeGravarRegistro, podeGravarComposicao, chaveDeGravacao, deveAutoSalvar, estadoCargaFicha } from '../utils/gravacaoSegura';
import { isDbErrorResult } from '../database/supabaseDb';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import { comCampo, decidirGravacaoNaSaida } from '../utils/ultimoDigitado';
import { chaveComposicaoProduto, mudancasPendentesProduto, regravarComposicaoProduto } from '../utils/composicaoProduto';
import Skeleton from '../components/Skeleton';
import InputField from '../components/InputField';
import Card from '../components/Card';
import PickerSelect from '../components/PickerSelect';
// Sessão 28.8 — exibe nome+marca p/ distinguir insumos com mesmo nome
import { formatInsumoLabel, formatIngLabel, buildSearchString } from '../utils/formatInsumo';
import InfoTooltip from '../components/InfoTooltip';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import PreciDica from '../components/preci/PreciDica';
import { falaFormProduto } from '../components/preci/formularios';
import PreciReacao from '../components/preci/PreciReacao';
import { reacaoDe } from '../components/preci/reacoes';
import SaveStatus from '../components/SaveStatus';
import CostBreakdownChart from '../components/CostBreakdownChart';
import SuggestPriceModal from '../components/SuggestPriceModal';
import { suggestPrice, gatherFinancialContext, getCategoriaMedia, getHistoricoVendas } from '../services/aiPricing';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius, layout, compact } from '../utils/theme';
import { hitSlopPara } from '../utils/alvoToque';
import { corDaCategoria } from '../utils/corCategoria';
import { resolverPrecoAoSalvar, avisoPrecoAoSalvar } from '../utils/precoAoSalvar';
import { showToast } from '../utils/toastBus';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useListDensity from '../hooks/useListDensity';
import { t } from '../i18n/pt-BR';
// Sprint 2 S5 — checagem central de dependências antes de delete (audit P0-05).
import { contarDependencias, formatarMensagemDeps } from '../services/dependenciesService';
import { UNIDADES_MEDIDA, formatCurrency, formatPercent, calcMarkup, calcDespesasFixasPercentual, converterParaBase, getTipoUnidade, calcCustoIngrediente, calcCustoPreparo, getLabelPrecoBase, normalizeSearch, getTipoVenda, calcCMVPercentual, parseDecimalBR, parseMoneyBR, parseQuantidadeBR, buildPricingConfig, safeNum, formatCustoListaPreparo, calcCustoTotalPreparo, formatNumberBR, formatPercentBR, calcPrecoSugerido, formatMargem, aceitarDigitacaoDinheiro, aceitarDigitacaoPercentual, aceitarDigitacaoInteiro } from '../utils/calculations';
import { calcLucroVendaConfig, arredondarPrecoSugerido } from '../utils/breakeven';
import { aplicarCustosPreparos, sincronizarCustosPreparos } from '../services/cascadeRecalc';
// APP-19/24b: engine unificada + modal de transparência do cálculo
import { calcularPrecoBalcao, precoBalcaoNoCentavo } from '../utils/precificacao';
import { margemDoProduto, classificarMargem, margemProdutoParaGravar, margemAcimaDoLimite } from '../utils/margemMeta';

import ComoCalculadoModal from '../components/ComoCalculadoModal';
// Design embalagem-delivery-no-produto (2026-09-09)
import { custoDelivery, embalagensDeliveryDoProduto, normalizarEmbalagensDelivery } from '../utils/deliveryAdapter';
import ScreenInModal from '../components/ScreenInModal';
import { defaultQtyForUnidade, somarQtd } from '../utils/itemQuantityDefaults';
import EmbalagemFormScreen from './EmbalagemFormScreen';
import usePlan from '../hooks/usePlan';
import { mensagemErroSalvar } from '../utils/planGate';
import { exigirEscrita, estaSomenteLeitura } from '../utils/somenteLeitura';
import SomenteLeituraFaixa from '../components/SomenteLeituraFaixa';
import TecladoNoModal, { TOQUES_COM_TECLADO, TelaComTeclado } from '../components/TecladoNoModal';
import CampoNumero, { PROPS_ARRASTE_ROLA_PAGINA } from '../components/CampoNumero';
import { ESCALA_MAX_QTD, propsNomeIngrediente } from '../utils/qtdSemQuebra';
import { deveEmpilharItens, NOME_EMPILHADO } from '../utils/linhaItemReceita';
import { refTituloWeb } from '../utils/tituloWeb';
import UndoToast from '../components/UndoToast';
import usePulsoSucesso, { PressableAnimado } from '../hooks/usePulsoSucesso';
import { nadaMudouNaFicha } from '../utils/salvarSemMudanca';
import { avaliarPrecoDaFicha, textoPrecoForaDoNormal, avisoPrecoVisivel, rotuloConfirmarPreco } from '../utils/precoFichaPlausivel';
import { registrarGuardaDeSaida } from '../utils/guardaDeSaida';

const REMOVE_HIT_SLOP = hitSlopPara(32); // removeTouch 32×32 → 48×48

/**
 * Tour 17 (rodada 18): leituras da abertura de um produto, todas de uma vez.
 * Cada promessa rejeita sozinha (sem rejeição sem dono); quem usa trata o erro
 * de cada uma como antes.
 */
export function cargaProdutoEmParalelo(db, editId, prodHistId) {
  const ir = (fn) => { const pr = Promise.resolve().then(fn); pr.catch(() => {}); return pr; };
  return {
    produto: ir(() => db.getFirstAsync('SELECT * FROM produtos WHERE id = ?', [editId])),
    ingredientes: ir(() => db.getAllAsync(
      `SELECT pi.*, mp.nome as mp_nome, mp.marca as mp_marca, mp.preco_por_kg, mp.unidade_medida as mp_unidade FROM produto_ingredientes pi
       JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.produto_id = ?`, [editId])),
    preparos: ir(() => db.getAllAsync(
      `SELECT pp.*, pr.nome as pr_nome, pr.custo_por_kg, pr.unidade_medida as pr_unidade FROM produto_preparos pp
       JOIN preparos pr ON pr.id = pp.preparo_id WHERE pp.produto_id = ?`, [editId])),
    embalagens: ir(() => db.getAllAsync(
      `SELECT pe.*, em.nome as em_nome, em.preco_unitario, em.unidade_medida as em_unidade FROM produto_embalagens pe
       JOIN embalagens em ON em.id = pe.embalagem_id WHERE pe.produto_id = ?`, [editId])),
    historico: ir(() => db.getAllAsync('SELECT * FROM historico_precos WHERE materia_prima_id = ? ORDER BY data DESC LIMIT 10', [prodHistId])),
  };
}
// Tour 17 (rodada 18): células da tabela da receita numa linha só, com a
// escala da fonte do sistema limitada como nos campos de quantidade (rodada 17)
// e a fonte diminuindo se ainda não couber.
export const CELULA_UMA_LINHA = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7, maxFontSizeMultiplier: ESCALA_MAX_QTD };
// Tour 18 (rodada 19): com a fonte máxima o título da coluna quebrava no meio
// da palavra ("Ingredient/e") e o custo encolhia demais ("R$ 444,42" a 70%).
// Título: uma linha, escala limitada. Custo: encolhe no máximo até 85% (a
// coluna ficou mais larga para caber).
export const CABECALHO_UMA_LINHA = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8, maxFontSizeMultiplier: ESCALA_MAX_QTD };
export const CUSTO_UMA_LINHA = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.85, maxFontSizeMultiplier: ESCALA_MAX_QTD };

const UNIDADES_TEMPO = [
  { label: 'Minutos', value: 'Minutos' },
  { label: 'Horas', value: 'Horas' },
  { label: 'Dias', value: 'Dias' },
];


const CONSERVACAO_OPCOES = [
  { key: 'congelado', label: 'Congelado', icon: 'box', tempDefault: '-18°C' },
  { key: 'refrigerado', label: 'Refrigerado', icon: 'thermometer', tempDefault: '0 a 5°C' },
  { key: 'ambiente', label: 'Ambiente', icon: 'sun', tempDefault: '20 a 25°C' },
];

// Valor de conservação que a pessoa realmente preencheu ("0", 0 e vazio não contam).
function conservPreenchido(v) {
  if (v == null) return false;
  const t = String(v).trim();
  return t !== '' && !/^0+([.,]0+)?$/.test(t);
}

// Mesmas cores da janela do produto (EntityCreateModal): meta = margem do
// produto quando ela existe, senão a da conta.
function corFaixaMargem(faixa) {
  if (faixa === 'acima') return colors.success;
  if (faixa === 'medio') return colors.accent;
  return colors.error;
}

export default function ProdutoFormScreen({ route, navigation }) {
  const isFocused = useIsFocused();
  const { isDesktop } = useResponsiveLayout();
  const { isCompact, buttonHeight } = useListDensity();
  // Só leitura (fim do teste / pagamento vencido): o form abre para consulta,
  // mas o autosave fica desligado (o banco recusaria a gravação).
  const { acesso } = usePlan();
  const somenteLeitura = acesso?.modo === 'leitura';
  const editId = route.params?.id;
  const defaultCategoriaId = route.params?.categoriaId || null;
  const [form, setForm] = useState({
    nome: '', categoria_id: defaultCategoriaId, rendimento_total: '', unidade_rendimento: 'g',
    rendimento_unidades: '1', tempo_preparo: '', unidade_tempo: 'Minutos',
    preco_venda: '', margem_lucro_produto: '',
    validade_dias: '', modo_preparo: '', observacoes: '',
    conserv_congelado: false, temp_congelado: '', tempo_congelado: '',
    conserv_refrigerado: false, temp_refrigerado: '', tempo_refrigerado: '',
    conserv_ambiente: false, temp_ambiente: '', tempo_ambiente: '',
  });

  const [ingredientes, setIngredientes] = useState([]);
  const [produtoPreparos, setProdutoPreparos] = useState([]);
  const [produtoEmbalagens, setProdutoEmbalagens] = useState([]);
  // ✕ da receita: o item sai na hora e um aviso com "Desfazer" fica 5 s
  // (auditoria pré-Play: alvo pequeno + sem volta → remoção sem querer).
  const [itemRemovido, setItemRemovido] = useState(null);
  const itemRemovidoRef = useRef(null);
  itemRemovidoRef.current = itemRemovido;
  const [materiasPrimas, setMateriasPrimas] = useState([]);
  const [preparosList, setPreparosList] = useState([]);
  const [embalagensList, setEmbalagensList] = useState([]);
  const [config, setConfig] = useState({ despFixasPerc: 0, despVarPerc: 0, lucroDesejado: 0.15, markup: 1 });
  // Auditoria 12/2026: o markup começava em 1 e a leitura do Financeiro não
  // checava erro — o sugerido saía só com o custo e era GRAVADO ao salvar com
  // preço vazio. Sem Financeiro carregado ('ok') não há sugerido.
  const [configStatus, setConfigStatus] = useState('carregando'); // 'carregando' | 'ok' | 'erro'
  // Design embalagem-delivery-no-produto (2026-09-09) — seção "Delivery" do produto.
  // deliveryOn=false grava sem embalagem de delivery. embalagemDeliveryOrigem
  // controla o chip "Padrão da categoria" vs "Personalizada".
  // 2026-10: VÁRIAS embalagens no delivery (marmita + sacola + talher) — lista
  // de { id, quantidade } em vez de uma só.
  const [deliveryOn, setDeliveryOn] = useState(true);
  const [embalagensDelivery, setEmbalagensDelivery] = useState([]);
  // Cadastro de embalagem em cascata (formulário empilhado por cima da ficha).
  const [cadastroEmbDeliveryVisible, setCadastroEmbDeliveryVisible] = useState(false);
  // A busca fecha sozinha 200ms depois de perder o foco. Tocar numa embalagem do
  // delivery tira o foco do campo, e a lista precisa continuar aberta pra marcar
  // várias — o toque levanta esta flag e o fechamento daquele blur é pulado.
  const manterBuscaDeliveryRef = useRef(false);
  const [embalagemDeliveryOrigem, setEmbalagemDeliveryOrigem] = useState('padrao'); // 'padrao' | 'manual'
  const [contaTemDeliveryAtivo, setContaTemDeliveryAtivo] = useState(false);
  const [buscaEmbDelivery, setBuscaEmbDelivery] = useState('');
  // APP-36 — quando categoria muda em produto NOVO sem embalagens, pré-seleciona embalagem padrão da categoria.
  // Não acontece em produto sendo editado (não sobrescreve escolha do usuário).
  useEffect(() => {
    if (editId) return; // edição: não sobrescreve
    if (!form.categoria_id) return;
    if (produtoEmbalagens.length > 0) return; // já tem alguma embalagem escolhida
    let cancel = false;
    (async () => {
      try {
        const db = await getDatabase();
        const { getEmbalagemPadrao } = await import('../services/embalagemPadrao');
        const embId = await getEmbalagemPadrao(db, form.categoria_id, 'balcao');
        if (cancel) return;
        if (!embId) {
          // D-07: log pra ajudar a diagnosticar quando não encontra (migration não rodada?)
          if (typeof console !== 'undefined' && console.log) {
            console.log('[ProdutoForm.embalagemPadrao] Nenhuma embalagem padrão pra categoria', form.categoria_id);
          }
          return;
        }
        const em = embalagensList.find(e => e.id === embId);
        if (!em) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[ProdutoForm.embalagemPadrao] Embalagem', embId, 'não encontrada na lista carregada');
          }
          return;
        }
        setProdutoEmbalagens([{
          embalagem_id: em.id, em_nome: em.nome, preco_unitario: em.preco_unitario,
          quantidade_utilizada: 1,
          _sugeridaPorCategoria: true,
        }]);
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[ProdutoForm.embalagemPadrao] erro:', e?.message);
        }
      }
    })();
    return () => { cancel = true; };
  }, [form.categoria_id, editId, embalagensList]);

  // Design embalagem-delivery-no-produto (2026-09-09) — mesmo padrão acima,
  // mas pro canal delivery. Só pré-preenche se o usuário ainda não escolheu
  // manualmente (embalagemDeliveryOrigem !== 'manual') — não sobrescreve.
  useEffect(() => {
    if (editId) return; // edição: não sobrescreve
    if (!form.categoria_id) return;
    if (!deliveryOn) return;
    if (embalagemDeliveryOrigem === 'manual') return;
    let cancel = false;
    (async () => {
      try {
        const db = await getDatabase();
        const { getEmbalagemPadrao } = await import('../services/embalagemPadrao');
        const embId = await getEmbalagemPadrao(db, form.categoria_id, 'delivery');
        if (cancel) return;
        if (!embId) { setEmbalagensDelivery([]); return; }
        const em = embalagensList.find(e => e.id === embId);
        if (!em) return;
        setEmbalagensDelivery(prev => {
          const qtdAtual = prev[0]?.quantidade;
          return [{ id: em.id, quantidade: (qtdAtual && parseNum(qtdAtual) > 0) ? qtdAtual : '1' }];
        });
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) console.warn('[ProdutoForm.embalagemPadraoDelivery] erro:', e?.message);
      }
    })();
    return () => { cancel = true; };
  }, [form.categoria_id, editId, embalagensList, deliveryOn, embalagemDeliveryOrigem]);

  // APP-19/24b: modal de transparência do cálculo
  const [comoCalculadoVisible, setComoCalculadoVisible] = useState(false);
  // D-17/D-18: modal pra editar preço do insumo direto no form do produto
  const [editPrecoModal, setEditPrecoModal] = useState(null); // { tipo: 'insumo', ing, idx }
  const [editPrecoValor, setEditPrecoValor] = useState('');

  // D-17/D-18: ao abrir modal, popula com o preço atual
  useEffect(() => {
    if (editPrecoModal?.tipo === 'insumo' && editPrecoModal?.ing) {
      setEditPrecoValor(String(editPrecoModal.ing.preco_por_kg || ''));
    } else if (editPrecoModal?.tipo === 'preparo' && editPrecoModal?.pp) {
      setEditPrecoValor(String(editPrecoModal.pp.custo_por_kg || ''));
    }
  }, [editPrecoModal]);

  // D-17: salva novo preço do insumo no DB e atualiza state local
  async function salvarNovoPrecoInsumo() {
    if (!editPrecoModal) return;
    const { ing, idx } = editPrecoModal;
    // Dinheiro: parseMoneyBR ("1.200" = R$ 1.200, não R$ 1,20).
    const novoPreco = parseMoneyBR(editPrecoValor);
    // Anti-zeragem (25/06): preço de insumo 0/negativo nunca é válido — bloqueia
    // (antes permitia 0, zerando o insumo e os produtos que o usam).
    if (!Number.isFinite(novoPreco) || novoPreco <= 0) {
      Alert.alert('Valor inválido', 'Informe um preço válido (maior que zero).');
      return;
    }
    try {
      const db = await getDatabase();
      // Atualiza preco_por_kg + valor_pago do insumo (consistência com lista de insumos)
      const mp = await db.getFirstAsync('SELECT * FROM materias_primas WHERE id = ?', [ing.materia_prima_id]);
      if (!mp) throw new Error('Ingrediente não encontrado');
      const qtLiquida = Number(mp.quantidade_liquida) || Number(mp.quantidade_bruta) || 1;
      const unidadeMp = mp.unidade_medida || 'g';
      // novoPreco é o preço por kg/L/un. valor_pago tem que acompanhar (inverso de
      // calcPrecoBase): antes só preco_por_kg era gravado e, ao abrir o
      // ingrediente, o formulário recalculava o preço a partir do valor_pago
      // antigo e desfazia a mudança em todos os produtos.
      const valorPago = getTipoUnidade(unidadeMp) === 'unidade'
        ? novoPreco * qtLiquida
        : novoPreco * (converterParaBase(qtLiquida, unidadeMp) / 1000);
      await db.runAsync('UPDATE materias_primas SET valor_pago = ?, preco_por_kg = ? WHERE id = ?', [valorPago, novoPreco, ing.materia_prima_id]);
      // Atualiza state local pra refletir imediato no form
      setIngredientes(prev => prev.map((it, i) => i === idx ? { ...it, preco_por_kg: novoPreco } : it));
      // Sessão 28.17 BUG FIX: também atualiza materiasPrimas (cache em memória) pra
      // que o helper custoIng() veja o valor novo. Antes só Ingredientes era atualizado
      // mas custoIng lia de materiasPrimas, então o cost displayed ficava stale até reload.
      setMateriasPrimas(prev => prev.map(m => m.id === ing.materia_prima_id ? { ...m, preco_por_kg: novoPreco } : m));
      // D-19 cascade: recalcula preparos+combos
      try {
        // Audit A7-perf: cascadeFromInsumo já recalcula os combos — a chamada dupla
        // custava ~7 HTTP por item de combo sem efeito.
        const { cascadeFromInsumo } = await import('../services/cascadeRecalc');
        await cascadeFromInsumo(db);
      } catch (e) { console.warn('[ProdutoForm.cascade]', e); }
      // Sessão 28.44 — bug #17: invalida cache + notifica list screens
      try {
        // 1.0.2: sem limpar o cache inteiro (deixava o app lento); a gravação
        // pelo wrapper já apaga só as leituras das tabelas mudadas.
      } catch (_) {}
      try {
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('materias_primas');
        notifyDataChanged('preparos');
        notifyDataChanged('produtos');
        notifyDataChanged('delivery_combos');
      } catch (_) {}
      setEditPrecoModal(null);
      setEditPrecoValor('');
    } catch (e) {
      console.error('[ProdutoForm.salvarNovoPrecoInsumo]', e);
      Alert.alert('Erro', 'Não foi possível salvar o novo preço.');
    }
  }

  // D-18: salva novo custo unitário do preparo (custo_por_kg) e propaga
  async function salvarNovoPrecoPreparo() {
    if (!editPrecoModal || editPrecoModal.tipo !== 'preparo') return;
    const { pp, idx } = editPrecoModal;
    const novoCusto = parseMoneyBR(editPrecoValor);
    if (!Number.isFinite(novoCusto) || novoCusto < 0) {
      Alert.alert('Valor inválido', 'Informe um custo válido.');
      return;
    }
    const prAtual = preparosList.find(p => p.id === pp.preparo_id);
    if (prAtual?._custoSincronizado) {
      // Custo calculado dos ingredientes: um valor digitado aqui seria refeito na
      // próxima carga (e o cascade antigo já o sobrescrevia na hora).
      Alert.alert(
        'Custo calculado pelos ingredientes',
        'O custo desta receita base vem dos ingredientes dela. Para mudar, atualize o preço dos ingredientes ou edite a receita completa.'
      );
      return;
    }
    try {
      const db = await getDatabase();
      const novoTotal = calcCustoTotalPreparo(novoCusto, prAtual?.rendimento_total, prAtual?.unidade_medida);
      await db.runAsync('UPDATE preparos SET custo_por_kg = ?, custo_total = ? WHERE id = ?', [novoCusto, novoTotal, pp.preparo_id]);
      // Atualiza preparosList local pra refletir imediato no form
      setPreparosList(prev => prev.map(p => p.id === pp.preparo_id ? { ...p, custo_por_kg: novoCusto, custo_total: novoTotal } : p));
      setProdutoPreparos(prev => prev.map((it, i) => i === idx ? { ...it, custo_por_kg: novoCusto } : it));
      // D-19: receitas que usam esta como sub-receita. Não usa cascadeFromPreparo:
      // ele recalcula ESTA receita pelas linhas — sem linhas, zerava o custo digitado.
      try {
        const { sincronizarCustosPreparos } = await import('../services/cascadeRecalc');
        await sincronizarCustosPreparos(db);
      } catch (_) {}
      setEditPrecoModal(null);
      setEditPrecoValor('');
    } catch (e) {
      console.error('[ProdutoForm.salvarNovoPrecoPreparo]', e);
      Alert.alert('Erro', 'Não foi possível salvar o novo custo.');
    }
  }

  // D-18: navegar pra tela completa do preparo (preserva edição inline simples + atalho pra full edit)
  function abrirPreparoCompleto() {
    if (!editPrecoModal || editPrecoModal.tipo !== 'preparo') return;
    const preparoId = editPrecoModal.pp.preparo_id;
    setEditPrecoModal(null);
    // Tour v6 (item 1): o editor único de receita base abre por cima do
    // produto (PreparoForm existe na mesma pilha); fechar volta para cá.
    try { navigation.navigate('PreparoForm', { id: preparoId }); } catch {}
  }

  // Autocomplete dropdown visibility
  const [activeSearch, setActiveSearch] = useState(null); // null | 'preparo' | 'ingrediente' | 'embalagem'

  // Visual feedback states
  const [ingAdicionado, setIngAdicionado] = useState(false);
  const [prepAdicionado, setPrepAdicionado] = useState(false);
  const [embAdicionado, setEmbAdicionado] = useState(false);

  // Category picker state
  const [categorias, setCategorias] = useState([]);
  const [catPickerVisible, setCatPickerVisible] = useState(false);
  const [novaCatMode, setNovaCatMode] = useState(false);
  const [novaCatNome, setNovaCatNome] = useState('');
  const [novaCatIcone, setNovaCatIcone] = useState('tag');

  // Search filters
  const [buscaIng, setBuscaIng] = useState('');
  const [buscaPreparo, setBuscaPreparo] = useState('');
  const [buscaEmb, setBuscaEmb] = useState('');

  // Collapsible section
  const [showInfoAdicionais, setShowInfoAdicionais] = useState(false);
  // Celular: os números do custo ficam recolhidos em "Ver detalhes do custo".
  const [showDetalhesCusto, setShowDetalhesCusto] = useState(false);

  // Delete modal
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [historicoPrecos, setHistoricoPrecos] = useState([]);

  // IA — sugestão de preço (M1-23)
  const [aiVisible, setAiVisible] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [aiResult, setAiResult] = useState(null);

  // Auto-save & validation state
  const [errors, setErrors] = useState({});
  // Tour v5: aviso da Precí no topo (no lugar de Alert); null = fala da tela.
  const [avisoPreci, setAvisoPreci] = useState(null);
  const [showIncompleteModal, setShowIncompleteModal] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null); // null | 'saving' | 'saved'
  const [loaded, setLoaded] = useState(false);
  // 1ª leitura das listas (ingredientes, receitas base, embalagens) e do
  // Financeiro terminou: antes disso o custo/lucro sai de valores padrão.
  const [auxPronto, setAuxPronto] = useState(false);
  const saveTimerRef = useRef(null);
  const scrollRef = useRef(null);
  // Tour 20 (rodada 21): nome do insumo com 3 linhas na fonte grande (ver qtdSemQuebra).
  const { fontScale: escalaFonte, width: larguraTela } = useWindowDimensions();
  const propsNome = propsNomeIngrediente(escalaFonte);
  // Celular estreito ou fonte grande: itens da receita empilhados (nome inteiro
  // em cima; Qtd, Un, Custo e ✕ embaixo, à direita). Ver utils/linhaItemReceita.
  const empilharItens = deveEmpilharItens({ larguraTela, fontScale: escalaFonte, isDesktop });
  const propsNomeItem = empilharItens ? { ...propsNome, ...NOME_EMPILHADO } : propsNome;
  // Erick 26/12 (A4-011): no celular o nome ficava numa linha e a Qtd em outra,
  // parecendo itens diferentes — e o custo sumia (a célula de largura fixa
  // encolhia o texto a zero no Android). Agora é uma linha só: nome com o custo
  // embaixo dele, Qtd/Un/✕ à direita.
  const formRef = useRef(form);
  formRef.current = form;
  // Tour 20 (rodada 21): o texto digitado entra no ref na hora (antes só no
  // render seguinte) — sair logo depois do último toque gravava o valor
  // anterior ("3,27" → 3,20). Ver utils/ultimoDigitado.
  function mudarCampo(campo, v) {
    formRef.current = comCampo(formRef.current, campo, v);
    setForm(p => comCampo(p, campo, v));
  }
  // Tour v8 re-check (GRAVE 2): preço fora do normal (>10× ou <1/10 do preço
  // certo, ou do salvo sem preço certo) não é gravado pelo autosave até a
  // pessoa confirmar. Ver utils/precoFichaPlausivel.
  const precoGravadoRef = useRef(null);
  // Margem própria salva (fração ou null): acima de 100% grava esta.
  const margemGravadaRef = useRef(null);
  const precoSugeridoRef = useRef(0);
  const precoConfirmadoRef = useRef(null);
  const [precoConfirmado, setPrecoConfirmado] = useState(null);
  const [focoPreco, setFocoPreco] = useState(false);
  // Re-check v4 (android 13, 16): o voltar fecha o teclado com o preço ainda
  // focado; teclado fechado conta como "terminou" para o aviso amarelo.
  const [tecladoFechouPreco, setTecladoFechouPreco] = useState(false);
  useEffect(() => {
    if (!focoPreco || Platform.OS === 'web') return undefined;
    const a = Keyboard.addListener('keyboardDidHide', () => setTecladoFechouPreco(true));
    const b = Keyboard.addListener('keyboardDidShow', () => setTecladoFechouPreco(false));
    return () => { try { a.remove(); b.remove(); } catch (_) {} };
  }, [focoPreco]);
  const precoInputRef = useRef(null);
  // { tipo: 'sair', acao } | { tipo: 'salvar' } — pergunta antes de sair/salvar.
  const [precoPendenteSaida, setPrecoPendenteSaida] = useState(null);
  const liberarPrecoSaidaRef = useRef(false);
  const duplicandoRef = useRef(false);
  const [salvarDepois, setSalvarDepois] = useState(false);
  function avaliarPrecoAtual() {
    const pv = parseMoneyBR(formRef.current.preco_venda);
    return avaliarPrecoDaFicha({
      preco: Number.isFinite(pv) ? pv : 0,
      sugerido: precoSugeridoRef.current,
      gravado: precoGravadoRef.current,
      confirmado: precoConfirmadoRef.current,
    });
  }
  function confirmarPrecoForaDoNormal() {
    // Campo vazio confirma "sem preço" (0); ver avaliarPrecoDaFicha.
    const lido = parseMoneyBR(formRef.current.preco_venda);
    const pv = Number.isFinite(lido) ? lido : 0;
    precoConfirmadoRef.current = pv;
    setPrecoConfirmado(pv);
  }
  // Rodada 19: o autosave também grava a composição (lê o estado mais recente).
  const composicaoRef = useRef({ ingredientes: [], preparos: [], embalagens: [] });
  composicaoRef.current = { ingredientes, preparos: produtoPreparos, embalagens: produtoEmbalagens };
  const allowExit = useRef(false);
  const pendingNavAction = useRef(null);
  // Falha ao CARREGAR (null | 'composicao' | 'registro', ver utils/gravacaoSegura).
  // Antes a falha virava composição vazia na tela e o "Salvar e Voltar" apagava
  // a composição de verdade. Ref espelhada para autosave/salvar em closures.
  const [erroCarga, setErroCarga] = useState(null);
  const erroCargaRef = useRef(null);
  function definirErroCarga(nivel) {
    erroCargaRef.current = nivel;
    setErroCarga(nivel);
  }
  // Tour v7 Android (079): categorias que não carregaram (o seletor mostrava
  // "Selecione..." num produto de Bolos) e o Financeiro em erro também travam
  // o salvar — ver estadoCargaFicha. Refs para as closures do autosave.
  const [categoriasErro, setCategoriasErro] = useState(false);
  const categoriasErroRef = useRef(false);
  const configStatusRef = useRef(configStatus);
  configStatusRef.current = configStatus;
  function cargaAtual() {
    return estadoCargaFicha({
      editando: !!editId, erroCarga: erroCargaRef.current,
      financeiroErro: configStatusRef.current === 'erro', categoriasErro: categoriasErroRef.current,
    });
  }
  const carga = estadoCargaFicha({ editando: !!editId, erroCarga, financeiroErro: configStatus === 'erro', categoriasErro });
  // "Tentar de novo" recarrega TUDO o que falhou (antes só o produto: o
  // Financeiro e as categorias continuavam em erro até sair e entrar).
  const [recarregando, setRecarregando] = useState(false);
  async function recarregarTudo() {
    setRecarregando(true);
    try {
      await Promise.all([
        editId && erroCargaRef.current ? loadProduto() : null,
        loadAuxData(),
        loadCategorias(),
      ]);
    } finally {
      setRecarregando(false);
    }
  }
  // Fix walkthrough #1 — foco automático (com texto selecionado via
  // selecionarTudoAoFocarProps) no input de quantidade do item recém-adicionado.
  // Mapa de refs por chave `tipo-id` + chave do último item adicionado.
  const qtyInputRefs = useRef({});
  const [lastAddedQtyKey, setLastAddedQtyKey] = useState(null);

  // Validação dos campos obrigatórios
  // Salvar exige só o nome: preço vazio vira o sugerido (ou "sem preço"), ver
  // utils/precoAoSalvar. O autosave da edição continua exigindo preço digitado,
  // senão apagar o campo pra redigitar gravaria 0 no meio da digitação.
  function validateForm(f) {
    const errs = {};
    if (!f.nome.trim()) errs.nome = true;
    return errs;
  }

  function isFormComplete(f) {
    if (Object.keys(validateForm(f)).length > 0) return false;
    return !!f.preco_venda && parseMoneyBR(f.preco_venda) > 0;
  }

  useEffect(() => {
    loadAuxData();
    if (editId) {
      loadProduto();
    } else {
      setLoaded(true);
    }
  }, [editId]);

  // F2-J2-01: recarrega categorias ao retornar para a tela
  // (categoria criada inline em outro form precisa aparecer aqui sem reabrir)
  useFocusEffect(useCallback(() => { loadCategorias(); }, []));

  // Dynamic title
  // Tour 13 (F11): abrindo um produto, o título também fica em esqueleto (antes
  // dizia "Ficha técnica" e só depois trocava para o nome).
  const tituloCarregando = !!editId && !loaded;
  useEffect(() => {
    navigation.setOptions({
      title: editId ? (form.nome || (tituloCarregando ? '' : (erroCarga === 'registro' ? 'Produto' : 'Ficha técnica'))) : 'Nova ficha técnica',
      headerTitle: tituloCarregando ? () => <Skeleton width={150} height={18} /> : undefined,
    });
  }, [editId, form.nome, tituloCarregando, erroCarga]);

  useFocusEffect(
    useCallback(() => {
      loadAuxData();
      return () => setConfirmDelete(null);
    }, [])
  );

  // Reload aux data when a modal form (transparentModal) is closed and we return
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      // Saiu por navigate (a ficha seguiu montada) e voltou: pergunta de novo.
      liberarPrecoSaidaRef.current = false;
      loadAuxData();
    });
    return unsubscribe;
  }, [navigation]);

  // O listener abaixo é registrado uma vez: chama o autosave do render ATUAL
  // (o do 1º render leria delivery/embalagens antigos).
  const autoSaveRef = useRef(null);
  autoSaveRef.current = autoSave;
  const pendentesSaidaRef = useRef(null);
  pendentesSaidaRef.current = () => pendentesDoAutosave();
  const avaliarPrecoAtualRef = useRef(null);
  avaliarPrecoAtualRef.current = avaliarPrecoAtual;

  // Web re-check v3 (04): a seta do WebHeader navega sem beforeRemove; a
  // mesma pergunta do preço fora do normal vale para ela (utils/guardaDeSaida).
  useEffect(() => registrarGuardaDeSaida(route.key, (prosseguir) => {
    if (allowExit.current || !editId || liberarPrecoSaidaRef.current) return false;
    let pede = false;
    try { pede = avaliarPrecoAtualRef.current().precisaConfirmar; } catch (_) { pede = false; }
    if (!pede) return false;
    setPrecoPendenteSaida({ tipo: 'sair', prosseguir });
    return true;
  }), [route.key, editId]);

  // Intercepta saída para validar campos
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (allowExit.current) return;
      // Tour v8 re-check (GRAVE 2): preço fora do normal sem confirmar → pergunta.
      if (editId && !liberarPrecoSaidaRef.current) {
        let pede = false;
        try { pede = avaliarPrecoAtualRef.current().precisaConfirmar; } catch (_) { pede = false; }
        if (pede) {
          e.preventDefault();
          setPrecoPendenteSaida({ tipo: 'sair', acao: e.data.action });
          return;
        }
      }
      // In edit mode, auto-save handles persistence — always allow exit.
      // Rodada 19: sair antes do debounce (600 ms) perdia a última mudança;
      // grava agora (fila do produto, lê os refs) em vez de cancelar.
      if (editId) {
        // Tour 20 (rodada 21): decide pelo que está no ref (o último toque já
        // está lá), não pela existência do timer — o efeito que reagenda o
        // debounce pode ainda não ter rodado para o último toque.
        const timerAgendado = !!saveTimerRef.current;
        if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
        let pendentes = null;
        try { pendentes = baseAutosaveRef.current == null ? { registro: false, composicao: false } : pendentesSaidaRef.current(); } catch (_) { pendentes = null; }
        const { gravar, avisar } = decidirGravacaoNaSaida({
          pendentes, timerAgendado, emVoo: ocupadoSalvamento(`produto:${editId}`),
        });
        if (gravar && autoSaveRef.current) autoSaveRef.current();
        // Tour 19 (rodada 20): a gravação de saída (ou a que já estava em voo)
        // termina com a Home/lista já na tela, que releram o valor antigo.
        // Quando a fila do produto esvazia, avisa para relerem.
        if (avisar) {
          aguardarSalvamento(`produto:${editId}`)
            .then(() => import('../utils/dataSync'))
            .then(({ notifyDataChanged }) => notifyDataChanged('produtos'))
            .catch(() => {});
        }
        return;
      }

      const f = formRef.current;
      // Se o form está totalmente vazio (novo sem preencher nada), deixa sair
      if (!f.nome.trim() && !f.preco_venda) return;

      if (!isFormComplete(f)) {
        e.preventDefault();
        setErrors(validateForm(f));
        pendingNavAction.current = e.data.action;
        setShowIncompleteModal(true);
      }
    });
    return unsubscribe;
  }, [navigation, editId]);

  // Auto-save: debounce 600ms após mudança no form (só no modo edição).
  // No só leitura não agenda nada (o efeito dispara ao abrir, mesmo sem mudança).
  // Tour 12 (L02/D09b/E01): a 1ª passada depois de carregar só guarda a base
  // (o que veio do banco); grava apenas quando os valores mudam de verdade.
  const baseAutosaveRef = useRef(null);
  // Rodada 19 (tour 18): a composição (Qtd dos insumos, receitas base e
  // embalagens) entra no autosave como na receita base — antes só a linha do
  // produto era gravada e mudar a Qtd e voltar perdia a mudança em silêncio.
  const baseComposicaoRef = useRef(null);
  useEffect(() => { if (!loaded) { baseAutosaveRef.current = null; baseComposicaoRef.current = null; } }, [loaded, editId]);
  useEffect(() => {
    if (!editId || !loaded || somenteLeitura) return;

    if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }

    if (baseAutosaveRef.current == null) {
      try { baseAutosaveRef.current = chaveDeGravacao(paramsDoAutosave()); } catch (_) { baseAutosaveRef.current = null; }
      baseComposicaoRef.current = chaveComposicaoProduto(composicaoRef.current);
      if (baseAutosaveRef.current != null) return;
    }
    try {
      const pend = pendentesDoAutosave();
      if (!pend.registro && !pend.composicao) return;
    } catch (_) { /* sem como comparar: segue e grava */ }

    setSaveStatus(null);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      autoSave();
    }, 600);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [form, loaded, deliveryOn, embalagensDelivery, ingredientes, produtoPreparos, produtoEmbalagens, somenteLeitura, precoConfirmado]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Auto-abrir SuggestPriceModal — useEffect MOVIDO para depois da declaração de
  // `custoUnitario` (linha ~366). Antes ficava aqui no topo e quebrava com TDZ
  // ("Cannot access 'custoUnitario' before initialization") porque o array de
  // deps avaliava `custoUnitario` durante o render, antes da const ser inicializada.
  const sugerirAutoRef = useRef(false);

  // F2-J2-02 / CR-2: parseNum retorna null para NaN para que consumidores possam
  // distinguir "vazio/inválido" de "zero explícito". Cada call site deve usar
  // Number.isFinite() ou um fallback explícito (`?? 0`, `|| 1`).
  const parseNum = (v) => {
    const n = parseDecimalBR(v);
    return Number.isFinite(n) ? n : null;
  };
  // Preço de venda (R$): "1.200" é mil e duzentos (parseNum leria 1,2).
  const parseMoney = (v) => {
    const n = parseMoneyBR(v);
    return Number.isFinite(n) ? n : null;
  };

  function sufixoUnidadeRendimento() {
    const un = UNIDADES_MEDIDA.find(u => u.value === form.unidade_rendimento);
    return un ? un.value : '';
  }

  async function loadCategorias() {
    let rows = null;
    try {
      const db = await getDatabase();
      rows = await db.getAllAsync('SELECT * FROM categorias_produtos ORDER BY nome');
    } catch (e) {
      console.warn('[ProdutoForm.loadCategorias]', e);
    }
    // [] por ERRO não é "sem categorias": mantém a lista anterior e trava o salvar.
    const erro = !Array.isArray(rows) || isDbErrorResult(rows);
    categoriasErroRef.current = erro;
    setCategoriasErro(erro);
    if (!erro) setCategorias(rows);
  }

  // Tour 17 (rodada 18): ao abrir, o useEffect, o useFocusEffect e o
  // listener de 'focus' pediam a mesma carga 2-3 vezes ao mesmo tempo (cada
  // uma ~9 leituras) e elas disputavam a rede com a do produto. Pedido com
  // uma carga em andamento usa a mesma.
  const auxEmAndamentoRef = useRef(null);
  function loadAuxData() {
    if (auxEmAndamentoRef.current) return auxEmAndamentoRef.current;
    const pr = (async () => {
      try {
        await loadAuxDataImpl();
      } finally {
        setAuxPronto(true);
      }
    })().finally(() => { auxEmAndamentoRef.current = null; });
    auxEmAndamentoRef.current = pr;
    return pr;
  }

  async function loadAuxDataImpl() {
    let db;
    try {
      db = await getDatabase();
    } catch (e) {
      console.warn('[ProdutoForm.loadAuxData]', e);
      setConfigStatus(prev => (prev === 'ok' ? 'ok' : 'erro'));
      return;
    }
    const financeiro = carregarConfigFinanceira(db);
    // Junto com as listas (antes esperava por elas).
    const dcP = Promise.resolve().then(() => db.getAllAsync('SELECT id FROM delivery_config WHERE ativo = 1'));
    dcP.catch(() => {});
    // Rodada 19 (tour 18, 1ª abertura 2,08 s): a sincronização do custo das
    // receitas base (6 leituras) começava só depois das listas; agora junto.
    const custosP = Promise.resolve().then(() => sincronizarCustosPreparos(db));
    custosP.catch(() => {});
    try {
      const [mpList, prepList, embList] = await Promise.all([
        db.getAllAsync('SELECT * FROM materias_primas ORDER BY nome'),
        db.getAllAsync('SELECT * FROM preparos ORDER BY nome'),
        db.getAllAsync('SELECT * FROM embalagens ORDER BY nome'),
      ]);
      setMateriasPrimas(mpList);
      // Custo das receitas base refeito dos preços atuais (o gravado pode estar velho).
      setPreparosList(await aplicarCustosPreparos(db, prepList, custosP));
      setEmbalagensList(embList);
    } catch (e) {
      console.warn('[ProdutoForm.loadAuxData.listas]', e);
    }

    // Design embalagem-delivery-no-produto (2026-09-09) — default do toggle
    // "Vende no delivery?" pra produto NOVO: ligado se a conta já tem alguma
    // plataforma ativa em delivery_config.
    try {
      const dcRows = await dcP;
      const temAtivo = (dcRows || []).length > 0;
      setContaTemDeliveryAtivo(temAtivo);
      if (!editId) setDeliveryOn(temAtivo);
    } catch (_) {}

    await financeiro;
  }

  // Financeiro (margem, custos do mês, faturamento) → markup. Leitura que falha
  // NÃO vira "sem custos" (rowsOrThrow): fica sem sugerido até carregar.
  // Um erro depois de já ter carregado mantém a config anterior.
  async function carregarConfigFinanceira(db) {
    try {
      const [cfgs, fixas, vars, fat] = (await Promise.all([
        db.getAllAsync('SELECT * FROM configuracao'),
        db.getAllAsync('SELECT * FROM despesas_fixas'),
        db.getAllAsync('SELECT * FROM despesas_variaveis'),
        db.getAllAsync('SELECT * FROM faturamento_mensal'),
      ])).map(rowsOrThrow);
      const pc = buildPricingConfig({ cfgs, fixas, vars, fat });
      setConfig({
        despFixasPerc: pc.despFixasPerc, despVarPerc: pc.despVarPerc,
        lucroDesejado: pc.lucroDesejado, markup: pc.markup, margemSeguranca: pc.margemSeguranca,
      });
      setConfigStatus('ok');
    } catch (e) {
      console.warn('[ProdutoForm.carregarConfigFinanceira]', e);
      setConfigStatus(prev => (prev === 'ok' ? 'ok' : 'erro'));
    }
  }

  // O erro de carga só é trocado no FIM da carga: num "Tentar novamente", limpar
  // antes liberaria um autosave pendente com o estado vazio de antes.
  async function loadProduto() {
    const carga = { erro: null };
    try {
      await loadProdutoImpl(carga);
    } finally {
      definirErroCarga(carga.erro);
    }
  }

  async function loadProdutoImpl(carga) {
    // BUGFIX (Sessão 24): toda a função embrulhada em try/catch.
    // Antes, se QUALQUER query falhasse (ex.: JOIN com materia_prima_id órfão,
    // tabela inexistente em build antigo, dado corrompido) o setLoaded(true) nunca
    // era chamado e a tela ficava em branco para sempre.
    try {
      const db = await getDatabase();
      // Tour 17 (rodada 18): o produto, as 3 composições e o histórico eram
      // 5 idas ao servidor uma atrás da outra (~3 s de esqueleto). Agora saem
      // juntas; cada uma continua com o próprio tratamento de erro abaixo.
      const prodHistId = editId + 1000000;
      const juntas = cargaProdutoEmParalelo(db, editId, prodHistId);
      const p = await juntas.produto;
      if (!p) {
        // getFirstAsync devolve null tanto em erro quanto em "não existe": em
        // ambos o form fica vazio e salvar sobrescreveria o produto → bloqueia.
        carga.erro = piorErroCarga(carga.erro, 'registro');
        setLoaded(true);
        return;
      }
      precoGravadoRef.current = p.preco_venda != null && p.preco_venda !== '' && Number.isFinite(Number(p.preco_venda)) ? Number(p.preco_venda) : null;
      margemGravadaRef.current = Number(p.margem_lucro_produto) > 0 ? Number(p.margem_lucro_produto) : null;
      precoConfirmadoRef.current = null;
      setPrecoConfirmado(null);
      setForm({
        nome: p.nome, categoria_id: p.categoria_id || null,
        rendimento_total: String(p.rendimento_total || '').replace('.', ','),
        unidade_rendimento: p.unidade_rendimento || 'g', rendimento_unidades: String(p.rendimento_unidades || '1').replace('.', ','),
        tempo_preparo: String(p.tempo_preparo || ''), unidade_tempo: p.unidade_tempo || 'Minutos',
        // Fix walkthrough #4 — carregava "25" em vez de "25,00" (String() cru
        // do número). Formata com 2 decimais PT-BR igual ao restante do app.
        preco_venda: p.preco_venda != null && p.preco_venda !== '' ? Number(p.preco_venda).toFixed(2).replace('.', ',') : '',
        // 0 gravado pelo Kit/cadastro rápido = "usar a margem do Financeiro"
        // (margemMeta.js): campo vazio, não "0,0" (que dava sugerido sem lucro).
        margem_lucro_produto: p.margem_lucro_produto > 0 ? formatNumberBR(p.margem_lucro_produto * 100, 1) : '',
        validade_dias: String(p.validade_dias || ''), modo_preparo: p.modo_preparo || '',
        observacoes: p.observacoes || '',
        // Rodada 4 (B17): produto do onboarding/IA vinha com 0 gravado e os três
        // modos apareciam marcados com "0". Zero conta como vazio.
        conserv_congelado: !!(conservPreenchido(p.temp_congelado) || conservPreenchido(p.tempo_congelado)),
        temp_congelado: conservPreenchido(p.temp_congelado) ? String(p.temp_congelado) : '', tempo_congelado: conservPreenchido(p.tempo_congelado) ? String(p.tempo_congelado) : '',
        conserv_refrigerado: !!(conservPreenchido(p.temp_refrigerado) || conservPreenchido(p.tempo_refrigerado)),
        temp_refrigerado: conservPreenchido(p.temp_refrigerado) ? String(p.temp_refrigerado) : '', tempo_refrigerado: conservPreenchido(p.tempo_refrigerado) ? String(p.tempo_refrigerado) : '',
        conserv_ambiente: !!(conservPreenchido(p.temp_ambiente) || conservPreenchido(p.tempo_ambiente)),
        temp_ambiente: conservPreenchido(p.temp_ambiente) ? String(p.temp_ambiente) : '', tempo_ambiente: conservPreenchido(p.tempo_ambiente) ? String(p.tempo_ambiente) : '',
      });
      // Design embalagem-delivery-no-produto (2026-09-09)
      // Lista nova (embalagens_delivery) ou, em produto salvo antes dela, o par legado.
      const embsDeliverySalvas = embalagensDeliveryDoProduto(p);
      setDeliveryOn(embsDeliverySalvas.length > 0);
      setEmbalagensDelivery(embsDeliverySalvas.map(e => ({ id: e.id, quantidade: String(e.qtd).replace('.', ',') })));
      setEmbalagemDeliveryOrigem(embsDeliverySalvas.length > 0 ? 'manual' : 'padrao');

      // Cada bloco de relacionamento isolado para que falha em um não derrube o resto.
      // rowsOrThrow: falha de leitura NÃO é "sem itens" — marca erroCarga, que
      // bloqueia regravar a composição (senão o salvar apagaria a verdadeira).
      try {
        const ings = rowsOrThrow(await juntas.ingredientes);
        setIngredientes((ings || []).map(i => ({ materia_prima_id: i.materia_prima_id, mp_nome: i.mp_nome || i.nome, mp_marca: marcaReal(i.mp_marca), preco_por_kg: i.preco_por_kg, quantidade_utilizada: i.quantidade_utilizada, unidade: i.mp_unidade || i.unidade_medida || 'g' })));
      } catch (e) {
        if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.loadIngredientes]', e);
        setIngredientes([]);
        carga.erro = piorErroCarga(carga.erro, 'composicao');
      }

      try {
        const preps = rowsOrThrow(await juntas.preparos);
        setProdutoPreparos((preps || []).map(p => ({ preparo_id: p.preparo_id, pr_nome: p.pr_nome || p.nome, custo_por_kg: p.custo_por_kg, quantidade_utilizada: p.quantidade_utilizada, unidade: p.pr_unidade || p.unidade_medida || 'g' })));
      } catch (e) {
        if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.loadPreparos]', e);
        setProdutoPreparos([]);
        carga.erro = piorErroCarga(carga.erro, 'composicao');
      }

      try {
        const embs = rowsOrThrow(await juntas.embalagens);
        setProdutoEmbalagens((embs || []).map(e => ({ embalagem_id: e.embalagem_id, em_nome: e.em_nome || e.nome, preco_unitario: e.preco_unitario, quantidade_utilizada: e.quantidade_utilizada, unidade: e.em_unidade || 'un' })));
      } catch (e) {
        if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.loadEmbalagens]', e);
        setProdutoEmbalagens([]);
        carga.erro = piorErroCarga(carga.erro, 'composicao');
      }

      // Load price history for product (use offset ID to avoid collision with insumos)
      try {
        const hist = await juntas.historico;
        setHistoricoPrecos((hist || []).reverse());
      } catch (e) {
        // Histórico é nice-to-have; não quebrar o load do form se faltar a tabela
        if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.loadHistorico]', e);
      }

      // Marca como carregado depois de setar o form e a composição (mesmo lote
      // de render). O autosave não grava ao abrir: a 1ª passada só guarda a
      // base (baseAutosaveRef/baseComposicaoRef). Rodada 19: sem os 100 ms extras.
      setLoaded(true);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.loadProduto]', e);
      // Garantia absoluta: mesmo em erro, libera a tela para o usuário ver o estado vazio em vez de tela branca
      // — mas bloqueia gravar (o estado vazio não é o produto de verdade).
      carga.erro = piorErroCarga(carga.erro, 'registro');
      setLoaded(true);
    }
  }

  // ========== COST CALCULATIONS ==========
  const custoInsumos = ingredientes.reduce((acc, ing) => {
    const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
    const precoBase = mp?.preco_por_kg || ing.preco_por_kg || 0;
    const unidade = ing.unidade || mp?.unidade_medida || 'g';
    return acc + calcCustoIngrediente(precoBase, ing.quantidade_utilizada, unidade, unidade);
  }, 0);

  const custoPreparos = produtoPreparos.reduce((acc, pp) => {
    const pr = preparosList.find(p => p.id === pp.preparo_id);
    // Receita da lista manda (custo atual, 0 inclusive); pp.custo_por_kg veio do JOIN da carga.
    const cpk = pr ? safeNum(pr.custo_por_kg) : safeNum(pp.custo_por_kg);
    const unidade = pp.unidade || pr?.unidade_medida || 'g';
    return acc + calcCustoPreparo(cpk, pp.quantidade_utilizada, unidade);
  }, 0);

  const custoEmbalagens = produtoEmbalagens.reduce((acc, pe) => {
    const em = embalagensList.find(e => e.id === pe.embalagem_id);
    const pu = em?.preco_unitario || pe.preco_unitario || 0;
    return acc + pu * pe.quantidade_utilizada;
  }, 0);

  const custoTotalReceita = custoInsumos + custoPreparos + custoEmbalagens;
  const rendUn = parseNum(form.rendimento_unidades) || 1;

  // Determinar tipo de venda usando função centralizada (calculations.js)
  const tipoVenda = getTipoVenda(form);

  // Por kg/litro: divide pelo rendimento total (em kg ou litros)
  // Por unidade: divide pelo número de unidades
  const custoUnitario = tipoVenda !== 'unidade'
    ? custoTotalReceita / (parseNum(form.rendimento_total) || 1)
    : custoTotalReceita / rendUn;
  // Tour v5: entrou custo, o aviso "coloque os ingredientes" da Precí sai.
  useEffect(() => { if (custoUnitario > 0) setAvisoPreci(null); }, [custoUnitario > 0]);

  // Auto-abrir SuggestPriceModal quando vindo do Simulador / MargemBaixa / etc
  // com flag `sugerirNovoPreco: true` na navegação.
  // POSICIONADO AQUI propositalmente: depende de `custoUnitario`. Se ficar antes da
  // declaração de `custoUnitario`, o array de deps quebra com TDZ no first render.
  useEffect(() => {
    if (sugerirAutoRef.current) return;
    if (!route.params?.sugerirNovoPreco) return;
    if (custoUnitario <= 0) return;
    sugerirAutoRef.current = true;
    abrirSugestaoIA();
    // limpa flag pra não reabrir em re-render
    if (navigation?.setParams) navigation.setParams({ sugerirNovoPreco: undefined });
  }, [route.params?.sugerirNovoPreco, custoUnitario]);

  // Margem própria só quando > 0; vazio ou 0 = margem do Financeiro (mesma
  // regra do cadastro rápido e da ficha em PDF — ver utils/margemMeta.js).
  const margemProdutoDigitada = form.margem_lucro_produto.trim() !== ''
    ? parseNum(form.margem_lucro_produto) / 100
    : null;
  const margemProduto = margemProdutoDigitada > 0
    ? margemDoProduto(margemProdutoDigitada, config.lucroDesejado)
    : null;
  const lucroEfetivo = margemProduto !== null ? margemProduto : config.lucroDesejado;
  const markupEfetivo = margemProduto !== null
    ? calcMarkup(config.despFixasPerc, config.despVarPerc, margemProduto)
    : config.markup;

  // Teto no centavo (arredondarPrecoSugerido): o mesmo preço da Entrada, e no
  // sugerido a régua da meta nunca acusa "abaixo da meta".
  const precoSugerido = configStatus === 'ok' && markupEfetivo > 0 ? arredondarPrecoSugerido(calcPrecoSugerido(custoUnitario, markupEfetivo, config.margemSeguranca || 0)) : 0;
  precoSugeridoRef.current = precoSugerido;
  // Avaliação do preço no render (aviso inline e "Salvo" do rodapé).
  const avaliacaoPreco = (() => { try { return avaliarPrecoAtual(); } catch (_) { return null; } })();
  const precoPendente = !!(avaliacaoPreco && avaliacaoPreco.precisaConfirmar);
  const precoVenda = parseMoney(form.preco_venda) || precoSugerido;
  // Sem preço digitado, lucro e margem saem do sugerido: o rótulo diz isso.
  const noSugerido = !(parseMoney(form.preco_venda) > 0) && precoSugerido > 0 ? ' no sugerido' : '';

  const despFixasValor = precoVenda * config.despFixasPerc;
  const despVarValor = precoVenda * config.despVarPerc;
  // Perdas (margem_seguranca): o preço sugerido cobre custo × (1 + perdas), então
  // a sobra também tira. Mesma conta da Home e da lista (calcLucroVendaConfig).
  const perdasValor = custoUnitario * (config.margemSeguranca || 0);
  const vendaCalc = calcLucroVendaConfig(precoVenda, custoUnitario, config);
  const lucroLiquido = precoVenda > 0 ? vendaCalc.lucro : -(custoUnitario + perdasValor);
  const lucroPerc = vendaCalc.margem;
  // Cor da faixa: o preço em centavos pode ficar meio centavo abaixo do exato.
  const lucroPercMeta = vendaCalc.margemParaMeta;
  const cmvPerc = calcCMVPercentual(custoUnitario, precoVenda);

  function showFeedback(setter) {
    setter(true);
    setTimeout(() => setter(false), 1500);
  }

  // === Sugestão de preço (M1-23 — local, sem IA) ==========================
  async function abrirSugestaoIA() {
    if (custoUnitario <= 0) {
      // Tour v5: a Precí avisa no topo (antes: Alert).
      setAvisoPreci({ texto: 'Para eu sugerir um preço, coloque antes os ingredientes, receitas base ou embalagens.', reacao: 'atencao' });
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setAvisoPreci(null);
    setAiVisible(true);
    setAiResult(null);
    setAiError(null);
    setAiLoading(true);
    try {
      const db = await getDatabase();
      const ctx = await gatherFinancialContext(db);
      const cat = categorias.find(c => c.id === form.categoria_id);
      const precoMedioCat = await getCategoriaMedia(db, form.categoria_id, editId);
      const historico = editId ? await getHistoricoVendas(db, editId) : [];
      const precoAtualNum = parseMoney(form.preco_venda);
      const margem_alvo = margemProduto != null ? margemProduto : ctx.margem_alvo;

      const result = await suggestPrice({
        produto_nome: form.nome || 'Produto sem nome',
        categoria: cat?.nome || undefined,
        cmv: Number(custoUnitario.toFixed(4)),
        margem_alvo,
        margem_meta: ctx.margem_meta,
        despesas_fixas_pct: ctx.despesas_fixas_pct,
        despesas_variaveis_pct: ctx.despesas_variaveis_pct,
        margem_seguranca: ctx.margem_seguranca,
        preco_atual: precoAtualNum > 0 ? precoAtualNum : undefined,
        preco_medio_categoria: precoMedioCat || undefined,
        historico,
      });
      // 🔧 Sessão 28.73 (#17 opção C) — aviso de "preço rápido". Quando o
      // Financeiro ainda não reflete custos fixos (despesas_fixas_pct = 0), o
      // preço sugerido cobre CMV + margem mas NÃO os custos fixos do negócio →
      // sugere baixo. NÃO mexemos no motor de preço; só deixamos o aviso claro.
      if (!(Number(ctx?.despesas_fixas_pct) > 0)) {
        const aviso = 'Este preço ainda não inclui seus custos fixos (aluguel, salários, etc.). Preencha o Financeiro para uma sugestão que cubra o custo real do seu negócio.';
        result.alertas = Array.isArray(result.alertas) ? [aviso, ...result.alertas] : [aviso];
      }
      setAiResult(result);
    } catch (e) {
      setAiError(e?.message || 'Erro ao calcular sugestão');
    } finally {
      setAiLoading(false);
    }
  }

  function aplicarPrecoIA(preco) {
    const v = Number(preco) || 0;
    if (v <= 0) return;
    // Mantém formato com vírgula (padrão pt-BR do form)
    const str = v.toFixed(2).replace('.', ',');
    mudarCampo('preco_venda', str);
    setErrors(p => ({ ...p, preco_venda: undefined }));
    setAiVisible(false);
  }
  // ========================================================================

  // Fix walkthrough #1 — mesmo bug do EntityCreateModal: item adicionado
  // sempre com quantidade 1 (mesmo pra g/ml, onde 1 g/mL é quase sempre
  // errado — o custo unitário exibido virava algo ilegível como R$ 0,01).
  // Default agora é 100 pra g/ml, 1 pra un/kg/L.
  // 14/10/2026: defaultQtyForUnidade vem de src/utils/itemQuantityDefaults.js
  // (mesma regra do EntityCreateModal; kg/L começam em 0,1 = 100 g/mL).

  // Foca (com texto selecionado, via selecionarTudoAoFocarProps na TextInput) o campo
  // de quantidade do item que acabou de ser adicionado.
  useEffect(() => {
    if (!lastAddedQtyKey) return;
    const el = qtyInputRefs.current[lastAddedQtyKey];
    if (el && typeof el.focus === 'function') {
      try { el.focus(); } catch (_) {}
    }
    setLastAddedQtyKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastAddedQtyKey, ingredientes, produtoPreparos, produtoEmbalagens]);

  async function addIngrediente(itemId, qty) {
    const id = itemId;
    if (!id) return;
    // D-06: SEMPRE busca do DB pra pegar a unidade ATUAL (o array `materiasPrimas` em
    // memória pode estar stale se o usuário mudou o insumo recentemente). Bug reportado:
    // "mudei unidade do insumo e no produto vem unidade antiga (tudo em 'un')".
    let mp;
    try {
      const db = await getDatabase();
      mp = await db.getFirstAsync('SELECT id, nome, marca, preco_por_kg, unidade_medida FROM materias_primas WHERE id = ?', [id]);
    } catch (_) {
      mp = materiasPrimas.find(m => m.id === id);
    }
    if (!mp) {
      mp = materiasPrimas.find(m => m.id === id);
    }
    if (!mp) return;
    // Validação defensiva da unidade (não cair em 'un' por acidente)
    const VALID_UNITS = ['g','kg','mL','L','un'];
    const unidadeRaw = typeof mp.unidade_medida === 'string'
      ? mp.unidade_medida.trim().replace(/^"+|"+$/g, '')
      : mp.unidade_medida;
    const unidade = VALID_UNITS.includes(unidadeRaw) ? unidadeRaw : 'g';
    // Fix walkthrough #1 — sem qty explícita, usa o default por unidade
    // (100 g/ml, 1 un/kg/L) em vez de sempre 1.
    const qtd = qty != null ? parseNum(qty) : defaultQtyForUnidade(unidade);

    const existingIdx = ingredientes.findIndex(i => i.materia_prima_id === id);
    if (existingIdx >= 0) {
      setIngredientes(prev => prev.map((item, i) => i === existingIdx ? { ...item, quantidade_utilizada: somarQtd(item.quantidade_utilizada, qtd), unidade } : item));
    } else {
      setIngredientes(prev => [...prev, { materia_prima_id: id, mp_nome: mp.nome, mp_marca: marcaReal(mp.marca), preco_por_kg: mp.preco_por_kg, quantidade_utilizada: qtd, unidade }]);
    }
    setLastAddedQtyKey(`ingrediente-${id}`);
    showFeedback(setIngAdicionado);
  }

  function addPreparo(itemId, qty) {
    const id = itemId;
    if (!id) return;
    const pr = preparosList.find(p => p.id === id);
    if (!pr) return;
    // Fix walkthrough #1 — mesmo default por unidade do insumo/embalagem.
    const qtd = qty != null ? parseNum(qty) : defaultQtyForUnidade(pr.unidade_medida || 'g');
    // If already exists, increment quantity
    const existingIdx = produtoPreparos.findIndex(p => p.preparo_id === id);
    if (existingIdx >= 0) {
      setProdutoPreparos(prev => prev.map((item, i) => i === existingIdx ? { ...item, quantidade_utilizada: somarQtd(item.quantidade_utilizada, qtd) } : item));
    } else {
      setProdutoPreparos(prev => [...prev, { preparo_id: id, pr_nome: pr.nome, custo_por_kg: pr.custo_por_kg, quantidade_utilizada: qtd, unidade: pr.unidade_medida || 'g' }]);
    }
    setLastAddedQtyKey(`preparo-${id}`);
    showFeedback(setPrepAdicionado);
  }

  async function addEmbalagem(itemId, qty) {
    const id = itemId;
    if (!id) return;
    // Sessão 28.13: SEMPRE busca do DB pra pegar unidade ATUAL (mesma fix do D-06 pra insumos)
    let em;
    try {
      const db = await getDatabase();
      em = await db.getFirstAsync('SELECT id, nome, preco_unitario, unidade_medida FROM embalagens WHERE id = ?', [id]);
    } catch (_) {
      em = embalagensList.find(e => e.id === id);
    }
    if (!em) em = embalagensList.find(e => e.id === id);
    if (!em) return;
    const VALID_UNITS = ['g','kg','mL','L','un'];
    const unidadeRaw = typeof em.unidade_medida === 'string' ? em.unidade_medida.trim().replace(/^"+|"+$/g, '') : em.unidade_medida;
    const unidade = VALID_UNITS.includes(unidadeRaw) ? unidadeRaw : 'un';
    // Fix walkthrough #1 — mesmo default por unidade.
    const qtd = qty != null ? parseNum(qty) : defaultQtyForUnidade(unidade);
    const existingIdx = produtoEmbalagens.findIndex(e => e.embalagem_id === id);
    if (existingIdx >= 0) {
      setProdutoEmbalagens(prev => prev.map((item, i) => i === existingIdx ? { ...item, quantidade_utilizada: somarQtd(item.quantidade_utilizada, qtd), unidade } : item));
    } else {
      setProdutoEmbalagens(prev => [...prev, { embalagem_id: id, em_nome: em.nome, preco_unitario: em.preco_unitario, quantidade_utilizada: qtd, unidade }]);
    }
    setLastAddedQtyKey(`embalagem-${id}`);
    showFeedback(setEmbAdicionado);
  }

  const SETTER_POR_TIPO = { ingrediente: setIngredientes, preparo: setProdutoPreparos, embalagem: setProdutoEmbalagens };
  const ID_POR_TIPO = { ingrediente: 'materia_prima_id', preparo: 'preparo_id', embalagem: 'embalagem_id' };

  function removerItemReceita(tipo, idx, nome) {
    const lista = tipo === 'ingrediente' ? ingredientes : tipo === 'preparo' ? produtoPreparos : produtoEmbalagens;
    const item = lista[idx];
    if (!item) return;
    SETTER_POR_TIPO[tipo](prev => prev.filter((_, i) => i !== idx));
    setItemRemovido({ tipo, item, index: idx, mensagem: `${nome || 'Item'} saiu da receita` });
  }

  const desfazerRemocao = useCallback(() => {
    const atual = itemRemovidoRef.current;
    setItemRemovido(null);
    if (!atual) return;
    const idKey = ID_POR_TIPO[atual.tipo];
    SETTER_POR_TIPO[atual.tipo](prev => {
      // Já foi adicionado de novo pela busca: não duplica.
      if (prev.some(x => x[idKey] === atual.item[idKey])) return prev;
      const novo = [...prev];
      novo.splice(Math.min(atual.index, novo.length), 0, atual.item);
      return novo;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const encerrarDesfazer = useCallback(() => setItemRemovido(null), []);

  function updateQuantidade(type, index, val) {
    // F2-J2-02: guarda Number.isFinite — campo vazio/letras vira 0, não NaN.
    // O CampoNumero já entrega o número (texto com vírgula fica nele).
    const parsed = typeof val === 'number' ? val : parseQuantidadeBR(val);
    const numVal = Number.isFinite(parsed) ? parsed : 0;
    if (type === 'ingrediente') {
      setIngredientes(prev => prev.map((item, i) => i === index ? { ...item, quantidade_utilizada: numVal } : item));
    } else if (type === 'preparo') {
      setProdutoPreparos(prev => prev.map((item, i) => i === index ? { ...item, quantidade_utilizada: numVal } : item));
    } else {
      setProdutoEmbalagens(prev => prev.map((item, i) => i === index ? { ...item, quantidade_utilizada: numVal } : item));
    }
  }

  // Helper: custo de um ingrediente
  // Sessão 28.17 BUG FIX: prefere ing.preco_por_kg (state local atualizado) sobre
  // materiasPrimas.preco_por_kg (cache que pode estar stale após edição inline).
  // Antes, ao editar preço pelo modal, o custo do produto não atualizava porque
  // o lookup no array materiasPrimas retornava o valor antigo cacheado.
  function custoIng(ing) {
    const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
    const precoBase = ing.preco_por_kg ?? mp?.preco_por_kg ?? 0;
    const unidade = ing.unidade || mp?.unidade_medida || 'g';
    return calcCustoIngrediente(precoBase, ing.quantidade_utilizada, unidade, unidade);
  }

  function custoPreparo(pp) {
    const pr = preparosList.find(p => p.id === pp.preparo_id);
    // Receita da lista manda (custo atual, 0 inclusive); pp.custo_por_kg veio do JOIN da carga.
    const cpk = pr ? safeNum(pr.custo_por_kg) : safeNum(pp.custo_por_kg);
    const unidade = pp.unidade || pr?.unidade_medida || 'g';
    return calcCustoPreparo(cpk, pp.quantidade_utilizada, unidade);
  }

  // Auto-save para modo edição (salva apenas campos principais do produto)
  // Lista de embalagens do delivery pronta pra gravar em embalagens_delivery +
  // o par legado (primeiro item), que abas com a versão anterior do app ainda
  // leem. Embalagem que não existe mais é descartada — o par legado tem FK e o
  // save falharia. Só filtra com a lista de embalagens carregada (não vazia).
  function embalagensDeliveryParaSalvar() {
    const ids = new Set(embalagensList.map(e => e.id));
    const lista = deliveryOn
      ? normalizarEmbalagensDelivery(
          embalagensDelivery
            .filter(e => ids.size === 0 || ids.has(e.id))
            .map(e => ({ id: e.id, qtd: parseNum(e.quantidade) > 0 ? parseNum(e.quantidade) : 1 }))
        )
      : null;
    return { lista, primeiroId: lista ? lista[0].id : null, primeiraQtd: lista ? lista[0].qtd : null };
  }

  // Autosave e "Salvar e Voltar" passam pela MESMA fila do produto
  // (utils/gravacaoSegura): antes o UPDATE do autosave corria em paralelo com a
  // regravação da composição do salvarImpl. Com o salvar já pedido, o autosave
  // é dispensável (o salvar grava os mesmos campos) e não entra na fila — senão
  // tomaria o lugar do salvar agendado.
  async function autoSave() {
    if (savingRef.current) return;
    if (estaSomenteLeitura()) return; // só leitura: nada é gravado
    // Produto não carregou: o form vazio sobrescreveria o produto. (Só a
    // composição falhou → segue: o autosave grava apenas a linha de produtos.)
    if (!podeGravarRegistro(erroCargaRef.current)) return;
    // Financeiro/categorias em erro: não grava até carregar (Tentar de novo).
    if (configStatusRef.current === 'erro' || categoriasErroRef.current) return;
    if (!formRef.current.nome.trim()) return; // não salva sem nome
    return serializarSalvamento(`produto:${editId}`, autoSaveImpl);
  }

  // Valores do UPDATE do autosave (mesma lista usada para saber se algo mudou).
  function paramsDoAutosave() {
    const f = formRef.current;
    // F2-J2-02: Number.isFinite guards para evitar NaN persistido no DB
    // Rodada 2 Android: acima de 100% grava a margem que já estava salva.
    const margemSalvar = margemProdutoParaGravar(f.margem_lucro_produto, margemGravadaRef.current);
    // Preço fora do normal sem confirmar: grava o preço salvo (GRAVE 2).
    const pv = avaliarPrecoAtual().precoParaGravar;
    const { lista: embsDeliveryToSave, primeiroId: embDeliveryIdToSave, primeiraQtd: embDeliveryQtdToSave } = embalagensDeliveryParaSalvar();
    return [
      // F2-J2-02: parseNum agora pode retornar null — usar `?? 0` p/ campos numéricos do DB
      f.nome, f.categoria_id, parseNum(f.rendimento_total) ?? 0, f.unidade_rendimento,
      parseNum(f.rendimento_unidades) || 1, parseNum(f.tempo_preparo) ?? 0, pv, margemSalvar,
      parseNum(f.validade_dias) ?? 0,
      f.conserv_congelado ? f.temp_congelado : '', f.conserv_congelado ? f.tempo_congelado : '',
      f.conserv_refrigerado ? f.temp_refrigerado : '', f.conserv_refrigerado ? f.tempo_refrigerado : '',
      f.conserv_ambiente ? f.temp_ambiente : '', f.conserv_ambiente ? f.tempo_ambiente : '',
      f.modo_preparo, f.observacoes,
      embDeliveryIdToSave, embDeliveryQtdToSave, embsDeliveryToSave, editId,
    ];
  }

  // O que falta gravar: a linha do produto e/ou a composição.
  function pendentesDoAutosave() {
    return mudancasPendentesProduto({
      baseRegistro: baseAutosaveRef.current,
      registro: chaveDeGravacao(paramsDoAutosave()),
      baseComposicao: baseComposicaoRef.current,
      composicao: chaveComposicaoProduto(composicaoRef.current),
      podeComposicao: podeGravarComposicao(erroCargaRef.current),
    });
  }

  async function autoSaveImpl() {
    if (savingRef.current) return;
    if (!podeGravarRegistro(erroCargaRef.current)) return;
    const f = formRef.current;
    if (!f.nome.trim()) return; // não salva sem nome

    const params = paramsDoAutosave();
    const chave = chaveDeGravacao(params);
    const composicao = composicaoRef.current;
    const chaveComp = chaveComposicaoProduto(composicao);
    const pend = mudancasPendentesProduto({
      baseRegistro: baseAutosaveRef.current, registro: chave,
      baseComposicao: baseComposicaoRef.current, composicao: chaveComp,
      podeComposicao: podeGravarComposicao(erroCargaRef.current),
    });
    if (!pend.registro && !pend.composicao) return;

    setSaveStatus('saving');
    try {
      const db = await getDatabase();
      if (pend.composicao) {
        // Insere as novas, apaga as antigas; falha → a anterior fica (e lança).
        await regravarComposicaoProduto(db, editId, composicao);
        if (chaveComp != null) baseComposicaoRef.current = chaveComp;
        // Combos que usam o produto e as listas leem o custo novo.
        try {
          const { recalcularTodosCombos } = await import('../services/cascadeRecalc');
          await recalcularTodosCombos(db);
        } catch (e) { if (typeof console !== 'undefined') console.warn('[ProdutoForm.autoSave.cascade]', e); }
        try {
          // 1.0.2: sem limpar o cache inteiro (deixava o app lento); a gravação
          // pelo wrapper já apaga só as leituras das tabelas mudadas.
          const { notifyDataChanged } = await import('../utils/dataSync');
          notifyDataChanged('produtos');
          notifyDataChanged('delivery_combos');
        } catch (_) {}
      }
      if (!pend.registro) { setSaveStatus('saved'); return; }
      await db.runAsync(
        `UPDATE produtos SET nome=?, categoria_id=?, rendimento_total=?, unidade_rendimento=?, rendimento_unidades=?,
         tempo_preparo=?, preco_venda=?, margem_lucro_produto=?, validade_dias=?,
         temp_congelado=?, tempo_congelado=?, temp_refrigerado=?, tempo_refrigerado=?,
         temp_ambiente=?, tempo_ambiente=?, modo_preparo=?, observacoes=?,
         embalagem_delivery_id=?, embalagem_delivery_quantidade=?, embalagens_delivery=? WHERE id=?`,
        params
      );
      if (chave != null) baseAutosaveRef.current = chave;
      precoGravadoRef.current = params[6];
      margemGravadaRef.current = params[7];
      // Tour 20 (rodada 21): o preço/nome gravados também avisam a Home e as
      // listas (antes só a composição avisava; saída rápida com preço novo
      // deixava a Home no valor antigo).
      try {
        // 1.0.2: sem limpar o cache inteiro (deixava o app lento); a gravação
        // pelo wrapper já apaga só as leituras das tabelas mudadas.
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('produtos');
      } catch (_) {}
      setSaveStatus('saved');
    } catch (e) {
      // P1: feedback explícito (SaveStatus já tem ícone x-circle "Erro ao salvar")
      setSaveStatus('error');
      if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.autoSave]', e);
    }
  }

  // Salvar manual (novo) ou atualizar (edição)
  // Audit A4: guard de reentrância — duplo clique em "Salvar Produto" gravava
  // o produto (e seus itens) duas vezes.
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  // Rodada UX 1.0.1: pulso "✓ Salvo" no botão depois da gravação confirmada,
  // antes de voltar (savingRef segue true até sair: sem gravação dupla).
  const pulso = usePulsoSucesso();

  async function salvar() {
    if (savingRef.current) return;
    // Só leitura: abre a assinatura em vez de tentar gravar.
    if (!exigirEscrita()) return;
    // Tour v8 re-check (GRAVE 2): preço fora do normal pergunta antes de gravar.
    if (avaliarPrecoAtual().precisaConfirmar) {
      setPrecoPendenteSaida({ tipo: 'salvar' });
      return;
    }
    savingRef.current = true;
    setSaving(true);
    // Autosave agendado (debounce) é coberto por este salvar.
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    try {
      // Bug das gravações (receita base e caixa dobradas, CMV 0,54 → 1,01):
      // "Salvar e Voltar" logo depois do autosave rodava os dois em paralelo.
      // Na edição, espera a gravação em andamento do mesmo produto terminar.
      if (editId) await serializarSalvamento(`produto:${editId}`, salvarImpl);
      else await salvarImpl();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function salvarImpl() {
    // Composição (ou o produto) não carregou: a lista na tela está vazia por
    // ERRO, não por escolha — regravar apagaria a composição verdadeira.
    // Tour v7 (079): Financeiro ou categorias em erro também travam (lucro sem
    // salário/contas, categoria sumida do seletor).
    if (!cargaAtual().podeSalvar) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return Alert.alert(
        'Não dá pra salvar ainda',
        'Parte da ficha deste produto não carregou. Toque em "Tentar de novo" no topo da tela. Nada foi apagado.'
      );
    }
    const errs = validateForm(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      // Tour v5: o aviso é a Precí no topo (rola até ela).
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setErrors({});

    // Tour v8: nada mudou desde a última gravação (autosave ou abertura) → não
    // regrava nem recalcula os combos; "✓ Salvo" na hora e volta.
    if (editId && baseAutosaveRef.current != null && baseComposicaoRef.current != null) {
      let semMudanca = false;
      try {
        const pvForm = parseMoneyBR(form.preco_venda);
        const pvNoForm = Number.isFinite(pvForm) ? pvForm : 0;
        semMudanca = nadaMudouNaFicha({
          editando: true,
          pendentes: pendentesDoAutosave(),
          precoResolvido: resolverPrecoAoSalvar(pvNoForm, precoSugerido, { texto: form.preco_venda, editando: true }).preco,
          precoNoForm: pvNoForm,
        });
      } catch (_) { semMudanca = false; }
      if (semMudanca) {
        allowExit.current = true;
        await pulso.pulsar();
        const returnTo = route.params?.returnTo;
        if (returnTo) navigation.navigate(returnTo);
        else navigation.goBack();
        return;
      }
    }
    allowExit.current = true;

    try {
      const db = await getDatabase();
      // F2-J2-02: Number.isFinite guards + fallback `?? 0` para campos numéricos
      const margemSalvar = margemProdutoParaGravar(form.margem_lucro_produto, margemGravadaRef.current);
      const pvRaw = parseMoneyBR(form.preco_venda);
      const precoResolvido = resolverPrecoAoSalvar(Number.isFinite(pvRaw) ? pvRaw : 0, precoSugerido, { texto: form.preco_venda, editando: !!editId });
      const pv = precoResolvido.preco;
      const avisoPreco = avisoPrecoAoSalvar(precoResolvido, formatCurrency);
      if (avisoPreco) { try { showToast(avisoPreco, 'info', 5000); } catch (_) {} }
      const { lista: embsDeliveryToSave, primeiroId: embDeliveryIdToSave, primeiraQtd: embDeliveryQtdToSave } = embalagensDeliveryParaSalvar();
      const params = [
        form.nome, form.categoria_id, parseNum(form.rendimento_total) ?? 0, form.unidade_rendimento,
        rendUn, parseNum(form.tempo_preparo) ?? 0, pv, margemSalvar,
        parseNum(form.validade_dias) ?? 0,
        form.conserv_congelado ? form.temp_congelado : '', form.conserv_congelado ? form.tempo_congelado : '',
        form.conserv_refrigerado ? form.temp_refrigerado : '', form.conserv_refrigerado ? form.tempo_refrigerado : '',
        form.conserv_ambiente ? form.temp_ambiente : '', form.conserv_ambiente ? form.tempo_ambiente : '',
        form.modo_preparo, form.observacoes,
        embDeliveryIdToSave, embDeliveryQtdToSave, embsDeliveryToSave,
      ];

      let produtoId = editId;
      if (editId) {
        await db.runAsync(
          `UPDATE produtos SET nome=?, categoria_id=?, rendimento_total=?, unidade_rendimento=?, rendimento_unidades=?,
           tempo_preparo=?, preco_venda=?, margem_lucro_produto=?, validade_dias=?, temp_congelado=?, tempo_congelado=?,
           temp_refrigerado=?, tempo_refrigerado=?, temp_ambiente=?, tempo_ambiente=?,
           modo_preparo=?, observacoes=?, embalagem_delivery_id=?, embalagem_delivery_quantidade=?, embalagens_delivery=? WHERE id=?`, [...params, editId]);

        // P1 — perda de dados no WEB: NÃO há transação (supabaseDb.execAsync é no-op,
        // então BEGIN/COMMIT/ROLLBACK não fazem nada). O padrão antigo era
        // DELETE-then-INSERT: se qualquer INSERT falhasse depois dos DELETEs, a receita
        // inteira sumia. Novo padrão "insere primeiro, apaga depois, com rollback manual":
        //  1) captura ids das linhas ANTIGAS de cada junction
        //  2) insere todas as linhas NOVAS (guardando os lastInsertRowId)
        //  3) só se TODOS os inserts derem certo, apaga as ANTIGAS uma a uma
        //  4) se QUALQUER insert falhar, apaga só as NOVAS (rollback) e mantém as ANTIGAS.
        // rowsOrThrow: leitura que falha vinha como `[]` ("nenhuma linha antiga")
        // → inseria a composição nova SEM apagar a antiga = composição dobrada.
        // Agora a falha cai no catch externo ANTES de qualquer INSERT.
        // (utils/composicaoProduto: o mesmo caminho do autosave.)
        try {
          await regravarComposicaoProduto(db, editId, { ingredientes, preparos: produtoPreparos, embalagens: produtoEmbalagens });
        } catch (insertErr) {
          allowExit.current = false;
          if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.salvar.rollback]', insertErr);
          Alert.alert('Não foi possível salvar', 'Sua receita anterior foi mantida. Tente de novo.');
          return; // NÃO navega
        }
      } else {
        const result = await db.runAsync(
          `INSERT INTO produtos (nome, categoria_id, rendimento_total, unidade_rendimento, rendimento_unidades,
           tempo_preparo, preco_venda, margem_lucro_produto, validade_dias, temp_congelado, tempo_congelado,
           temp_refrigerado, tempo_refrigerado, temp_ambiente, tempo_ambiente,
           modo_preparo, observacoes, embalagem_delivery_id, embalagem_delivery_quantidade, embalagens_delivery) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, params);
        produtoId = result.lastInsertRowId;

        // CRIAÇÃO: não há delete — mantém o caminho original paralelo (Promise.all).
        // D-15: paraleliza inserts (N round-trips serializados ao Supabase causavam latência).
        await Promise.all([
          ...ingredientes.map(ing =>
            db.runAsync('INSERT INTO produto_ingredientes (produto_id, materia_prima_id, quantidade_utilizada) VALUES (?,?,?)',
              [produtoId, ing.materia_prima_id, ing.quantidade_utilizada])
          ),
          ...produtoPreparos.map(pp =>
            db.runAsync('INSERT INTO produto_preparos (produto_id, preparo_id, quantidade_utilizada) VALUES (?,?,?)',
              [produtoId, pp.preparo_id, pp.quantidade_utilizada])
          ),
          ...produtoEmbalagens.map(pe =>
            db.runAsync('INSERT INTO produto_embalagens (produto_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)',
              [produtoId, pe.embalagem_id, pe.quantidade_utilizada])
          ),
        ]);
      }

      // D-19: cascade — atualiza combos que usam esse produto
      try {
        const { recalcularTodosCombos } = await import('../services/cascadeRecalc');
        await recalcularTodosCombos(db);
      } catch (e) { console.warn('[ProdutoForm.salvar.cascade]', e); }

      // Sessão 28.44 — bug #17: invalida cache + notifica list screens
      // pra que ProdutosList e DeliveryCombos vejam mudanças sem precisar
      // reabrir o produto manualmente.
      try {
        // 1.0.2: sem limpar o cache inteiro (deixava o app lento); a gravação
        // pelo wrapper já apaga só as leituras das tabelas mudadas.
      } catch (_) {}
      try {
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('produtos');
        notifyDataChanged('delivery_combos');
      } catch (_) {}

      await pulso.pulsar();
      const returnTo = route.params?.returnTo;
      if (returnTo) {
        navigation.navigate(returnTo);
      } else {
        navigation.goBack();
      }
    } catch (e) {
      allowExit.current = false;
      console.error('[ProdutoForm.salvar]', e);
      Alert.alert('Erro ao salvar', 'Ocorreu um erro ao salvar o produto. Tente novamente.');
    }
  }

  async function solicitarExclusao() {
    if (!editId) return;
    // Sprint 2 S5 — antes de excluir, mostra ao usuário as dependências (vendas, delivery, etc.).
    let mensagemExtra = null;
    try {
      const db = await getDatabase();
      const deps = await contarDependencias(db, 'produto', editId);
      if (deps.total > 0) {
        mensagemExtra = formatarMensagemDeps(deps, { acao: 'excluir', entidade: 'produto' });
      }
    } catch (e) {
      console.error('[ProdutoForm.solicitarExclusao.deps]', e);
    }
    setConfirmDelete({
      titulo: 'Excluir produto',
      nome: form.nome,
      mensagemExtra,
      onConfirm: async () => {
        const db = await getDatabase();
        await db.runAsync('DELETE FROM produto_ingredientes WHERE produto_id = ?', [editId]);
        await db.runAsync('DELETE FROM produto_preparos WHERE produto_id = ?', [editId]);
        await db.runAsync('DELETE FROM produto_embalagens WHERE produto_id = ?', [editId]);
        await db.runAsync('DELETE FROM produtos WHERE id = ?', [editId]);
        setConfirmDelete(null);
        allowExit.current = true;
        navigation.goBack();
      },
    });
  }

  // Ações do modal de campos incompletos
  async function handleDeleteAndExit() {
    setShowIncompleteModal(false);
    allowExit.current = true;
    if (editId) {
      const db = await getDatabase();
      await db.runAsync('DELETE FROM produto_ingredientes WHERE produto_id = ?', [editId]);
      await db.runAsync('DELETE FROM produto_preparos WHERE produto_id = ?', [editId]);
      await db.runAsync('DELETE FROM produto_embalagens WHERE produto_id = ?', [editId]);
      await db.runAsync('DELETE FROM produtos WHERE id = ?', [editId]);
    }
    if (pendingNavAction.current) {
      navigation.dispatch(pendingNavAction.current);
    } else {
      navigation.goBack();
    }
  }

  function corrigirPreco() {
    try { precoInputRef.current && precoInputRef.current.focus(); } catch (_) { /* segue */ }
  }
  function resolverPrecoPendente(escolha) {
    const pendente = precoPendenteSaida;
    setPrecoPendenteSaida(null);
    if (!pendente) return;
    if (escolha === 'corrigir') { setTimeout(corrigirPreco, 50); return; }
    if (escolha === 'manter' && precoGravadoRef.current > 0) {
      mudarCampo('preco_venda', Number(precoGravadoRef.current).toFixed(2).replace('.', ','));
    } else if (escolha === 'confirmar') {
      confirmarPrecoForaDoNormal();
    }
    if (pendente.tipo === 'sair') {
      liberarPrecoSaidaRef.current = true;
      // O próximo render já tem o preço escolhido no form/refs.
      setTimeout(() => {
        try {
          if (typeof pendente.prosseguir === 'function') pendente.prosseguir();
          else navigation.dispatch(pendente.acao);
        } catch (_) { liberarPrecoSaidaRef.current = false; }
      }, 0);
    } else {
      setSalvarDepois(true);
    }
  }
  useEffect(() => {
    if (!salvarDepois) return;
    setSalvarDepois(false);
    salvar();
  }, [salvarDepois]);

  function handleContinueEditing() {
    setShowIncompleteModal(false);
    pendingNavAction.current = null;
  }

  const temCustos = custoTotalReceita > 0;

  // Tour 10 (L02/L03): produto aberto para edição mostra esqueleto até ter a
  // ficha, as listas e o Financeiro — nunca o formulário vazio (preço 0,00,
  // rende 1) nem um lucro calculado sem as contas do mês (0,45 → 0,39).
  if (editId && !(loaded && auxPronto)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Skeleton.Form blocos={3} />
      </View>
    );
  }

  // Tour v7 Android (077): o produto não veio (sem internet). Antes aparecia o
  // formulário vazio, como produto novo; agora só a Precí com "Tentar de novo".
  if (!carga.mostrarForm) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, padding: spacing.md }}>
        <PreciSemConexao
          onRetry={recarregarTudo}
          tentando={recarregando}
          texto="Não consegui abrir a ficha deste produto agora. Quando a internet voltar, toque em Tentar de novo. Nada foi apagado."
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Android edge-to-edge: behavior só no iOS deixava o teclado cobrir os campos. */}
      <TelaComTeclado>
      <ScrollView ref={scrollRef} style={styles.container} contentContainerStyle={[styles.content, isDesktop && { maxWidth: 960, alignSelf: 'center', width: '100%' }]} keyboardShouldPersistTaps="handled">
        <SomenteLeituraFaixa />
        {/* Tour v5: UMA Precí no topo da ficha do produto (explica, ou avisa o que falta).
            Tour v7 (079): com parte da ficha sem carregar, a Precí é a de "Tentar de novo". */}
        {!carga.podeSalvar ? (
          <PreciSemConexao
            temDados
            onRetry={recarregarTudo}
            tentando={recarregando}
            texto="Parte desta ficha não carregou, então o salvar fica parado até eu conseguir. Toque em Tentar de novo. Nada foi apagado."
          />
        ) : (() => {
          // Tour desktop v6 (053): produto no prejuízo avisa ('fraco'), não dá dica genérica.
          const f = avisoPreci || falaFormProduto({ editando: !!editId, faltas: [errors.nome && 'o nome'], prejuizo: (parseMoney(form.preco_venda) || 0) > 0 && lucroLiquido < 0 });
          return <PreciDica texto={f.texto} reacao={f.reacao} titulo={f.titulo} tom={f.tom} style={{ marginBottom: spacing.sm }} />;
        })()}
        <View style={isDesktop ? styles.desktopRow : undefined}>
        <View style={isDesktop ? styles.desktopLeftCol : undefined}>
        {/* Bloco 1 (simplificação 12/2026): nome, preço e UMA frase de resultado.
            Os números do custo ficam em "Ver detalhes do custo" (celular) ou na
            coluna da direita (computador). */}
        <Card>
          <InputField label="Nome do produto *" value={form.nome} onChangeText={(v) => { mudarCampo('nome', v); setErrors(p => ({ ...p, nome: undefined })); }} placeholder="Ex: Bolo de cenoura" error={errors.nome} errorText="Informe o nome do produto" />

          <InputField
            label={tipoVenda === 'kg' ? 'Preço do kg (R$)' : tipoVenda === 'litro' ? 'Preço do litro (R$)' : 'Preço de cada unidade (R$)'}
            value={form.preco_venda}
            onChangeText={(texto) => { const v = aceitarDigitacaoDinheiro(formRef.current?.preco_venda, texto); mudarCampo('preco_venda', v); setErrors(p => ({ ...p, preco_venda: undefined })); }}
            keyboardType="decimal-pad"
            placeholder={precoSugerido > 0 ? formatNumberBR(precoSugerido, 2) : '0,00'}
            error={errors.preco_venda}
            errorText="Informe o preço de venda"
            inputStyle={{ maxWidth: 160 }}
            inputRef={precoInputRef}
            onFocus={() => { setFocoPreco(true); setTecladoFechouPreco(false); }}
            onBlur={() => { setFocoPreco(false); setTecladoFechouPreco(false); }}
          />
          {/* Tour v8 re-check (GRAVE 2): preço fora do normal não grava até confirmar. */}
          {avisoPrecoVisivel({ pendente: precoPendente, foco: focoPreco, tecladoFechou: tecladoFechouPreco }) && (
            <View style={styles.precoConferir} accessibilityLiveRegion="polite">
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                <Icon name="alert-triangle" size={18} color={COR_AVISO_PRECO} />
                <Text style={styles.precoConferirT}>{textoPrecoForaDoNormal({ preco: parseMoneyBR(form.preco_venda), referencia: avaliacaoPreco.referencia, referenciaEhSugerido: avaliacaoPreco.referenciaEhSugerido })} {avaliacaoPreco.semPreco ? 'Ainda não apagamos o preço.' : 'Ainda não salvamos este preço.'}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <Pressable onPress={corrigirPreco} style={styles.precoConferirBtn} accessibilityRole="button" accessibilityLabel="Corrigir o preço">
                  <Text style={styles.precoConferirBtnT}>Corrigir</Text>
                </Pressable>
                <Pressable onPress={confirmarPrecoForaDoNormal} style={[styles.precoConferirBtn, styles.precoConferirBtnSec]} accessibilityRole="button" accessibilityLabel={rotuloConfirmarPreco(parseMoneyBR(form.preco_venda))}>
                  <Text style={[styles.precoConferirBtnT, { color: COR_AVISO_PRECO }]}>É isso mesmo</Text>
                </Pressable>
              </View>
            </View>
          )}
          {configStatus === 'erro' && (
            <Text style={styles.precoHint} accessibilityRole="alert">
              Não conseguimos carregar seu Financeiro, então ainda não há preço sugerido. Digite o preço ou{' '}
              <Text style={{ color: colors.primary, textDecorationLine: 'underline' }} onPress={recarregarTudo} accessibilityRole="button">tente de novo</Text>.
            </Text>
          )}

          {/* Resultado em uma frase (Nubank/Square): quanto sobra em cada venda. */}
          {(() => {
            const emCada = tipoVenda === 'kg' ? 'em cada kg vendido' : tipoVenda === 'litro' ? 'em cada litro vendido' : 'em cada venda';
            const precoDigitado = parseMoney(form.preco_venda) > 0;
            if (!temCustos) {
              return <Text style={styles.resultadoDica}>Adicione os ingredientes para ver quanto sobra {emCada}.</Text>;
            }
            // Tour v7 (079): sem o Financeiro o lucro sai sem salário e contas
            // (R$ 14,27 no lugar de R$ 4,40) — não mostra número errado.
            if (configStatus === 'erro') return null;
            if (!precoDigitado && !(precoSugerido > 0)) {
              return <Text style={styles.resultadoDica}>Digite o preço de venda para ver quanto sobra {emCada}.</Text>;
            }
            const sobra = lucroLiquido >= 0;
            const valor = formatCurrency(Math.abs(lucroLiquido));
            // Rodada 5 (E02): rótulo à esquerda e valor à direita, numa faixa clara
            // (antes a frase verde ficava solta no cartão).
            const rotulo = `${precoDigitado ? '' : 'No preço sugerido, '}${sobra ? 'lucro' : 'prejuízo'} ${emCada}`;
            return (
              <View style={styles.resultadoBloco} accessibilityLiveRegion="polite">
                <View style={[styles.resultadoLinha, !sobra && { backgroundColor: colors.error + '0F' }]}>
                  <Text style={styles.resultadoRotulo}>{rotulo.charAt(0).toUpperCase() + rotulo.slice(1)}</Text>
                  <Text style={[styles.resultadoValor, { color: sobra ? colors.primary : colors.error }]}>{sobra ? valor : `−${valor}`}</Text>
                </View>
                {(!precoDigitado || !sobra) && precoSugerido > 0 && (
                  <Text style={styles.resultadoDica}>
                    Preço sugerido: {formatCurrency(precoSugerido)}.{' '}
                    <Text
                      style={styles.resultadoLink}
                      onPress={() => { mudarCampo('preco_venda', formatNumberBR(precoSugerido, 2)); setErrors(p => ({ ...p, preco_venda: undefined })); }}
                      accessibilityRole="button"
                    >
                      Usar este preço
                    </Text>
                  </Text>
                )}
              </View>
            );
          })()}

          {/* Detalhes do custo (celular): recolhido por padrão. */}
          {!isDesktop && temCustos && (
            <TouchableOpacity
              style={styles.detalhesToggle}
              onPress={() => setShowDetalhesCusto(v => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showDetalhesCusto }}
            >
              <Text style={styles.detalhesToggleText}>{showDetalhesCusto ? 'Esconder detalhes do custo' : 'Ver detalhes do custo'}</Text>
              <Icon name={showDetalhesCusto ? 'chevron-up' : 'chevron-down'} size={14} color={colors.primary} />
            </TouchableOpacity>
          )}
          {!isDesktop && temCustos && showDetalhesCusto && (
            <View style={styles.detalhesBloco}>
              {/* Rodada 5 (E09): de um olhar, para onde vai o preço. Ingredientes,
                  perdas, contas, taxas e lucro somam o preço (barras finas). */}
              {/* Tour v6 final (210): "Contas do mês" R$ 0,71 no "Como esse preço foi
                  calculado?" (sobre o sugerido R$ 1,50) x R$ 0,24 aqui (sobre o
                  preço da pessoa, R$ 0,50) sem dizer por quê: o título diz sobre qual preço. */}
              <Text style={styles.paraOndeTitulo}>Para onde vão os {formatCurrency(precoVenda)}{noSugerido ? ' do preço sugerido' : ' do seu preço'}</Text>
              {(() => {
                const partes = [
                  { rotulo: 'Ingredientes e embalagem', valor: custoUnitario, cor: colors.coral },
                  ...(perdasValor > 0 ? [{ rotulo: 'Perdas', valor: perdasValor, cor: colors.warning }] : []),
                  { rotulo: 'Contas do mês e seu salário', valor: despFixasValor, cor: colors.accent },
                  { rotulo: 'Imposto e taxas da venda', valor: despVarValor, cor: colors.purple },
                  { rotulo: lucroLiquido >= 0 ? 'Lucro' : 'Prejuízo', valor: lucroLiquido, cor: lucroLiquido >= 0 ? colors.primary : colors.error, forte: true, fixo: true },
                ];
                // Tour 7 (E03): as partes exibidas somam exatamente o preço
                // (o centavo do arredondamento vai para a maior parte, nunca o lucro).
                const ajustados = partesQueSomamOTotal(partes, precoVenda);
                return partes.map((l, i) => ({ ...l, valor: ajustados[i] }));
              })().map((l) => (
                <View key={l.rotulo} style={styles.paraOndeLinha}>
                  <View style={styles.custoRow}>
                    <Text style={[styles.custoLabel, l.forte && { color: colors.text, fontWeight: '600' }]}>{l.rotulo}</Text>
                    <Text style={[styles.custoValue, l.forte && { color: l.cor }]}>{formatCurrency(l.valor)}</Text>
                  </View>
                  <View style={styles.paraOndeTrilho}>
                    <View style={{ width: `${precoVenda > 0 ? Math.min(100, Math.max(0, (Math.abs(l.valor) / precoVenda) * 100)) : 0}%`, height: '100%', backgroundColor: l.cor, borderRadius: 2 }} />
                  </View>
                </View>
              ))}
              <View style={[styles.custoRow, styles.custoTotal]}>
                <Text style={[styles.custoLabel, { color: colors.text, fontWeight: '600' }]}>Preço</Text>
                <Text style={styles.custoValue}>{formatCurrency(precoVenda)}</Text>
              </View>
              <TouchableOpacity
                style={styles.custoRow}
                onPress={() => setComoCalculadoVisible(true)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Ver como o preço sugerido foi calculado"
              >
                <Text style={[styles.custoLabel, { color: colors.primary }]}>Preço sugerido (ver a conta)</Text>
                <Text style={[styles.custoValue, { color: colors.primary }]}>{formatCurrency(precoSugerido)}</Text>
              </TouchableOpacity>
              <View style={styles.custoRow}>
                <Text style={styles.custoLabel}>{tipoVenda === 'unidade' && rendUn > 1 ? `Custo da receita inteira (rende ${rendUn})` : 'Custo da receita inteira'}</Text>
                <Text style={styles.custoValue}>{formatCurrency(custoTotalReceita)}</Text>
              </View>

              <View style={styles.separator} />
              <InputField
                label="% de lucro só deste produto"
                value={form.margem_lucro_produto}
                onChangeText={(v) => mudarCampo('margem_lucro_produto', aceitarDigitacaoPercentual(formRef.current?.margem_lucro_produto, v))}
                keyboardType="numeric"
                placeholder={`${formatNumberBR(config.lucroDesejado * 100, 1)} (padrão)`}
                rightLabel={
                  <InfoTooltip
                    title="% de lucro só deste produto"
                    text="Deixe em branco para usar o lucro padrão da aba Financeiro. O preço sugerido muda na hora."
                    examples={[
                      'Produto caro: reduza para 8-10%',
                      'Produto premium: aumente para 20-25%',
                    ]}
                  />
                }
                error={margemAcimaDoLimite(form.margem_lucro_produto)}
              />
              {margemAcimaDoLimite(form.margem_lucro_produto) && (
                <Text style={styles.precoHint} accessibilityRole="alert" accessibilityLiveRegion="polite">
                  O lucro vai até 100%. Acima disso não salvamos, fica o que já estava.
                </Text>
              )}
              {/* Sugestão de preço (M1-23, local, sem IA). Desativado sem custo. */}
              <TouchableOpacity
                style={[styles.aiSuggestBtn, custoUnitario <= 0 && { opacity: 0.5 }]}
                onPress={abrirSugestaoIA}
                disabled={custoUnitario <= 0}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityState={{ disabled: custoUnitario <= 0 }}
                accessibilityLabel={custoUnitario <= 0 ? 'Sugerir preço (adicione custos primeiro)' : 'Sugerir preço com base no custo e no mercado'}
              >
                <Icon name="zap" size={16} color={custoUnitario <= 0 ? colors.textSecondary : colors.primary} />
                <Text style={[styles.aiSuggestText, custoUnitario <= 0 && { color: colors.textSecondary }]}>
                  {custoUnitario <= 0 ? 'Sugerir preço (adicione custos)' : 'Sugerir preço'}
                </Text>
              </TouchableOpacity>
              {/* Sessão 26: Simulador como ação contextual da Ficha técnica.
                  Tour v5b: abre na pilha atual (Produtos, Início ou Mais têm o
                  Simulador), para o voltar voltar à ficha. */}
              <TouchableOpacity
                style={styles.simuladorBtn}
                onPress={() => navigation.navigate('Simulador')}
                activeOpacity={0.7}
              >
                <Icon name="zap" size={14} color={colors.primary} style={{ marginRight: 6 }} />
                <Text style={styles.simuladorBtnText}>Simular impacto de preços</Text>
                <Icon name="arrow-right" size={14} color={colors.primary} style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            </View>
          )}
        </Card>

        {/* Bloco 2: como vende, rendimento e categoria */}
        <Card title="Como você vende">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md }}>
            {[
              { label: 'Por unidade', value: 'unidade', icon: 'box' },
              { label: 'Por kg', value: 'kg', icon: 'package' },
              { label: 'Por litro', value: 'litro', icon: 'droplet' },
            ].map(opt => (
              <TouchableOpacity key={opt.value} style={[styles.vendaChip, tipoVenda === opt.value && styles.vendaChipActive]}
                accessibilityRole="radio"
                accessibilityState={{ checked: tipoVenda === opt.value }}
                onPress={() => {
                  const map = { unidade: 'por_unidade', kg: 'por_kg', litro: 'por_litro' };
                  setForm(p => ({ ...p, unidade_rendimento: map[opt.value] }));
                }}>
                <Icon name={opt.icon} size={14} color={tipoVenda === opt.value ? '#fff' : colors.textSecondary} style={{ marginRight: 4 }} />
                <Text style={[styles.vendaChipText, tipoVenda === opt.value && styles.vendaChipTextActive]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {tipoVenda === 'unidade' ? (
            <InputField
              label="A receita rende (unidades)"
              value={form.rendimento_unidades}
              onChangeText={(v) => mudarCampo('rendimento_unidades', v)}
              keyboardType="decimal-pad"
              placeholder="Ex: 10"
              inputStyle={{ maxWidth: 120 }}
            />
          ) : (
            <InputField
              label={`Quanto a receita rende (${tipoVenda === 'kg' ? 'kg' : 'L'})`}
              value={form.rendimento_total}
              onChangeText={(v) => mudarCampo('rendimento_total', v)}
              keyboardType="decimal-pad"
              placeholder={tipoVenda === 'kg' ? 'Ex: 1,2' : 'Ex: 5'}
              inputStyle={{ maxWidth: 120 }}
            />
          )}

          <View style={styles.pickerContainer}>
            <Text style={styles.pickerLabel}>Categoria</Text>
            <TouchableOpacity style={styles.pickerSelector} onPress={() => { setCatPickerVisible(true); setNovaCatMode(false); }}>
              <Text style={[styles.pickerText, !form.categoria_id && styles.pickerPlaceholder]}>
                {form.categoria_id
                  ? (() => { const c = categorias.find(x => x.id === form.categoria_id); return c ? c.nome : 'Selecione...'; })()
                  : 'Selecione uma categoria'}
              </Text>
              <Icon name="chevron-down" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </Card>

        {/* Bloco 3: Ingredientes (vem primeiro: é o que todo produto tem) */}
        <Card
          title={`Ingredientes${ingredientes.length > 0 ? ` (${ingredientes.length})` : ''}`}
          style={{ marginTop: spacing.md }}
          headerRight={
            <InfoTooltip
              title="O que são Ingredientes?"
              text="Ingredientes são os itens comprados diretamente (ex: farinha, açúcar, ovos) usados na receita."
            />
          }
        >
          {/* Table of added items FIRST */}
          {ingredientes.length > 0 && (
            <View style={styles.tableBlock}>
              {empilharItens ? (
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableHeaderText, { flex: 1 }]} {...CABECALHO_UMA_LINHA}>Ingrediente · Custo</Text>
                  <Text style={[styles.tableHeaderText, { textAlign: 'right', marginRight: 32 }]} {...CABECALHO_UMA_LINHA}>Qtd · Un</Text>
                </View>
              ) : (
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeaderText, styles.colNome]} {...CABECALHO_UMA_LINHA}>Ingrediente</Text>
                <Text style={[styles.tableHeaderText, styles.colQtd, { textAlign: 'center' }]} {...CELULA_UMA_LINHA}>Qtd</Text>
                <Text style={[styles.tableHeaderText, styles.colUn, { textAlign: 'center' }]} {...CELULA_UMA_LINHA}>Un</Text>
                <Text style={[styles.tableHeaderText, styles.colCusto, { textAlign: 'right' }]} {...CELULA_UMA_LINHA}>Custo</Text>
                <Text style={[styles.tableHeaderText, { width: 32, textAlign: 'center' }]}></Text>
              </View>
              )}
              {ingredientes.map((ing, idx) => (
                <View key={idx} style={[styles.tableRow, empilharItens && styles.tableRowCompacta, idx % 2 === 0 && styles.tableRowEven]}>
                  {/* D-16: nome em cima, marca em destaque embaixo (quando houver), pra distinguir produtos parecidos */}
                  <View style={styles.colNome}>
                    <Text style={styles.tableCell} {...propsNomeItem}>{ing.mp_nome}</Text>
                    {ing.mp_marca ? (
                      <Text style={{ fontSize: 11, color: colors.textSecondary, fontStyle: 'italic' }} numberOfLines={1}>
                        {ing.mp_marca}
                      </Text>
                    ) : null}
                    {empilharItens ? (
                      <TouchableOpacity
                        style={styles.custoSobNome}
                        onPress={() => setEditPrecoModal({ tipo: 'insumo', ing, idx })}
                        activeOpacity={0.6}
                        hitSlop={{ top: 8, bottom: 8, left: 4, right: 12 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Editar preço de ${ing.mp_nome}`}
                      >
                        <Text style={styles.tableCellCusto} numberOfLines={1}>{formatCurrency(custoIng(ing))}</Text>
                        <Icon name="edit-2" size={11} color={colors.primary} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <>
                  <CampoNumero
                    ref={(el) => { qtyInputRefs.current[`ingrediente-${ing.materia_prima_id}`] = el; }}
                    style={[styles.inlineQtyInput, styles.colQtd]}
                    valor={ing.quantidade_utilizada}
                    tipo="quantidade"
                    {...PROPS_ARRASTE_ROLA_PAGINA}
                    soltarAoFecharTeclado
                    onChange={(n) => updateQuantidade('ingrediente', idx, n)}
                    accessibilityLabel="Quantidade"
                  />
                  <Text style={[styles.tableCell, styles.colUn, { textAlign: 'center' }]} {...CELULA_UMA_LINHA}>{ing.unidade}</Text>
                  {/* D-17: tap no custo abre prompt rápido pra atualizar preço do insumo */}
                  {/* Rodada 5 (E05): lápis centralizado com o preço, com respiro até o ✕. */}
                  {!empilharItens ? (
                  <TouchableOpacity
                    style={[styles.custoCelula, styles.colCusto]}
                    onPress={() => setEditPrecoModal({ tipo: 'insumo', ing, idx })}
                    activeOpacity={0.6}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar preço de ${ing.mp_nome}`}
                    ref={refTituloWeb(`Editar preço de ${ing.mp_nome}`)}
                  >
                    <Text style={[styles.tableCellCusto, styles.custoTexto]} {...CUSTO_UMA_LINHA}>{formatCurrency(custoIng(ing))}</Text>
                    <Icon name="edit-2" size={11} color={colors.primary} />
                  </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity onPress={() => removerItemReceita('ingrediente', idx, ing.mp_nome)} style={styles.removeTouch} hitSlop={REMOVE_HIT_SLOP} accessibilityRole="button" accessibilityLabel={`Tirar ${ing.mp_nome || 'ingrediente'} da receita`}>
                    <Icon name="x" size={16} color={colors.textSecondary} duotone={false} />
                  </TouchableOpacity>
                  </>
                </View>
              ))}
              <View style={styles.tableFooter}>
                <Text style={styles.tableFooterLabel}>Total dos ingredientes</Text>
                <Text style={styles.tableFooterValue}>{formatCurrency(custoInsumos)}</Text>
              </View>
            </View>
          )}

          {/* Autocomplete search to add */}
          <View style={styles.searchAddInput}>
            <Icon name="search" size={16} color={colors.disabled} style={{ marginRight: spacing.xs }} />
            <TextInput
              style={[styles.searchInput, { flex: 1 }]}
              placeholder="Adicionar ingrediente..."
              placeholderTextColor={colors.placeholder}
              value={buscaIng}
              onChangeText={(v) => { setBuscaIng(v); setActiveSearch('ingrediente'); }}
              onFocus={() => setActiveSearch('ingrediente')}
              onBlur={() => setTimeout(() => { if (activeSearch === 'ingrediente') setActiveSearch(null); }, 200)}
            />
          </View>

          {/* Dropdown - only visible when active */}
          {activeSearch === 'ingrediente' && (
            <View style={styles.dropdownContainer}>
              <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {materiasPrimas
                  .filter(m => !buscaIng || normalizeSearch(buildSearchString(m)).includes(normalizeSearch(buscaIng)))
                  .map(m => (
                    <TouchableOpacity
                      key={m.id}
                      style={styles.dropdownItem}
                      onPress={() => { addIngrediente(m.id); setBuscaIng(''); setActiveSearch(null); }}
                    >
                      <Text style={styles.dropdownItemName}>{formatInsumoLabel(m)}</Text>
                      <Text style={styles.dropdownItemDetail}>
                        {formatCurrency(m.preco_por_kg)}/{getLabelPrecoBase(m.unidade_medida).replace('Preço por ', '')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                {materiasPrimas.filter(m => !buscaIng || normalizeSearch(buildSearchString(m)).includes(normalizeSearch(buscaIng))).length === 0 && (
                  <Text style={styles.listEmpty}>Nenhum ingrediente encontrado</Text>
                )}
              </ScrollView>
              <Pressable style={styles.createNewBtn} onPress={() => { setActiveSearch(null); navigation.navigate('MateriaPrimaForm'); }}>
                <Icon name="plus-circle" size={14} color={colors.primary} />
                <Text style={styles.createNewBtnText}>Criar novo ingrediente</Text>
              </Pressable>
            </View>
          )}
          {ingAdicionado && <Text style={styles.feedbackText}>Ingrediente adicionado!</Text>}
        </Card>

        {/* Bloco 4: Receitas base (autocomplete + inline table) */}
        <Card
          title={`Receitas base${produtoPreparos.length > 0 ? ` (${produtoPreparos.length})` : ''}`}
          style={{ marginTop: spacing.md }}
          headerRight={
            <InfoTooltip
              title="O que é uma Receita base?"
              text="Receitas base são receitas intermediárias (ex: caldas, massas, recheios) que você faz antes de montar o produto final."
              examples={[
                'Calda de chocolate: usada em bolos e sobremesas',
                'Massa base de bolo: usada em vários sabores',
                'Cadastre na aba "Receitas base" e selecione aqui',
              ]}
            />
          }
        >
          {/* Table of added items FIRST */}
          {produtoPreparos.length > 0 && (
            <View style={styles.tableBlock}>
              {empilharItens ? (
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableHeaderText, { flex: 1 }]} {...CABECALHO_UMA_LINHA}>Receita base · Custo</Text>
                  <Text style={[styles.tableHeaderText, { textAlign: 'right', marginRight: 32 }]} {...CABECALHO_UMA_LINHA}>Qtd · Un</Text>
                </View>
              ) : (
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeaderText, styles.colNome]} {...CABECALHO_UMA_LINHA}>Receita base</Text>
                <Text style={[styles.tableHeaderText, styles.colQtd, { textAlign: 'center' }]} {...CELULA_UMA_LINHA}>Qtd</Text>
                <Text style={[styles.tableHeaderText, styles.colUn, { textAlign: 'center' }]} {...CELULA_UMA_LINHA}>Un</Text>
                <Text style={[styles.tableHeaderText, styles.colCusto, { textAlign: 'right' }]} {...CELULA_UMA_LINHA}>Custo</Text>
                <Text style={[styles.tableHeaderText, { width: 32, textAlign: 'center' }]}></Text>
              </View>
              )}
              {produtoPreparos.map((pp, idx) => {
                const pr = preparosList.find(p => p.id === pp.preparo_id);
                const unidade = pp.unidade || pr?.unidade_medida || 'g';
                return (
                  <View key={idx} style={[styles.tableRow, empilharItens && styles.tableRowCompacta, idx % 2 === 0 && styles.tableRowEven]}>
                    <View style={styles.colNome}>
                      <Text style={styles.tableCell} {...propsNomeItem}>{pp.pr_nome || pr?.nome}</Text>
                      {empilharItens ? (
                        <TouchableOpacity
                          style={styles.custoSobNome}
                          onPress={() => setEditPrecoModal({ tipo: 'preparo', pp, idx })}
                          activeOpacity={0.6}
                          hitSlop={{ top: 8, bottom: 8, left: 4, right: 12 }}
                          accessibilityRole="button"
                          accessibilityLabel="Editar custo da receita base"
                        >
                          <Text style={styles.tableCellCusto} numberOfLines={1}>{formatCurrency(custoPreparo(pp))}</Text>
                          <Icon name="edit-2" size={11} color={colors.primary} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                    <>
                    <CampoNumero
                      ref={(el) => { qtyInputRefs.current[`preparo-${pp.preparo_id}`] = el; }}
                      style={[styles.inlineQtyInput, styles.colQtd]}
                      valor={pp.quantidade_utilizada}
                      tipo="quantidade"
                      {...PROPS_ARRASTE_ROLA_PAGINA}
                      soltarAoFecharTeclado
                      onChange={(n) => updateQuantidade('preparo', idx, n)}
                      accessibilityLabel="Quantidade"
                    />
                    <Text style={[styles.tableCell, styles.colUn, { textAlign: 'center' }]} {...CELULA_UMA_LINHA}>{unidade}</Text>
                    {/* D-18: tap no custo abre modal pra editar custo do preparo (cascade) */}
                    {!empilharItens ? (
                    <TouchableOpacity
                      style={[styles.custoCelula, styles.colCusto]}
                      onPress={() => setEditPrecoModal({ tipo: 'preparo', pp, idx })}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel="Editar custo da receita base"
                      ref={refTituloWeb('Editar custo da receita base')}
                    >
                      <Text style={[styles.tableCellCusto, styles.custoTexto]} {...CUSTO_UMA_LINHA}>{formatCurrency(custoPreparo(pp))}</Text>
                      <Icon name="edit-2" size={11} color={colors.primary} />
                    </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity onPress={() => removerItemReceita('preparo', idx, pp.pr_nome || pr?.nome)} style={styles.removeTouch} hitSlop={REMOVE_HIT_SLOP} accessibilityRole="button" accessibilityLabel={`Tirar ${pp.pr_nome || pr?.nome || 'receita base'} da receita`}>
                      <Icon name="x" size={16} color={colors.textSecondary} duotone={false} />
                    </TouchableOpacity>
                    </>
                  </View>
                );
              })}
              <View style={styles.tableFooter}>
                <Text style={styles.tableFooterLabel}>Total das receitas base</Text>
                <Text style={styles.tableFooterValue}>{formatCurrency(custoPreparos)}</Text>
              </View>
            </View>
          )}

          {/* Autocomplete search to add */}
          <View style={styles.searchAddInput}>
            <Icon name="search" size={16} color={colors.disabled} style={{ marginRight: spacing.xs }} />
            <TextInput
              style={[styles.searchInput, { flex: 1 }]}
              placeholder="Adicionar receita base..."
              placeholderTextColor={colors.placeholder}
              value={buscaPreparo}
              onChangeText={(v) => { setBuscaPreparo(v); setActiveSearch('preparo'); }}
              onFocus={() => setActiveSearch('preparo')}
              onBlur={() => setTimeout(() => { if (activeSearch === 'preparo') setActiveSearch(null); }, 200)}
            />
          </View>

          {/* Dropdown - only visible when active */}
          {activeSearch === 'preparo' && (
            <View style={styles.dropdownContainer}>
              <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {preparosList
                  .filter(p => !buscaPreparo || normalizeSearch(p.nome).includes(normalizeSearch(buscaPreparo)))
                  .map(p => (
                    <TouchableOpacity
                      key={p.id}
                      style={styles.dropdownItem}
                      onPress={() => { addPreparo(p.id); setBuscaPreparo(''); setActiveSearch(null); }}
                    >
                      <Text style={styles.dropdownItemName}>{p.nome}</Text>
                      <Text style={styles.dropdownItemDetail}>
                        {formatCustoListaPreparo(p.custo_por_kg, p.unidade_medida)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                {preparosList.filter(p => !buscaPreparo || normalizeSearch(p.nome).includes(normalizeSearch(buscaPreparo))).length === 0 && (
                  <Text style={styles.listEmpty}>Nenhuma receita base encontrada</Text>
                )}
              </ScrollView>
              <Pressable style={styles.createNewBtn} onPress={() => { setActiveSearch(null); navigation.navigate('PreparoForm'); }}>
                <Icon name="plus-circle" size={14} color={colors.primary} />
                <Text style={styles.createNewBtnText}>Criar nova receita base</Text>
              </Pressable>
            </View>
          )}
          {prepAdicionado && <Text style={styles.feedbackText}>Receita base adicionada!</Text>}
        </Card>

        {/* Bloco 5: Embalagens (autocomplete + inline table) */}
        <Card title={`Embalagens${produtoEmbalagens.length > 0 ? ` (${produtoEmbalagens.length})` : ''}`} style={{ marginTop: spacing.md }}>
          {/* Table of added items FIRST */}
          {produtoEmbalagens.length > 0 && (
            <View style={styles.tableBlock}>
              {empilharItens ? (
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableHeaderText, { flex: 1 }]} {...CABECALHO_UMA_LINHA}>Embalagem · Custo</Text>
                  <Text style={[styles.tableHeaderText, { textAlign: 'right', marginRight: 32 }]} {...CABECALHO_UMA_LINHA}>Qtd</Text>
                </View>
              ) : (
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeaderText, { flex: 2.5 }]} {...CABECALHO_UMA_LINHA}>Embalagem</Text>
                <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'center' }]}>Qtd</Text>
                <Text style={[styles.tableHeaderText, { flex: 1.2, textAlign: 'right' }]}>Custo</Text>
                <Text style={[styles.tableHeaderText, { width: 32, textAlign: 'center' }]}></Text>
              </View>
              )}
              {produtoEmbalagens.map((pe, idx) => {
                const em = embalagensList.find(e => e.id === pe.embalagem_id);
                const pu = em?.preco_unitario || pe.preco_unitario || 0;
                const custo = pu * pe.quantidade_utilizada;
                return (
                  <View key={idx} style={[styles.tableRow, empilharItens && styles.tableRowCompacta, idx % 2 === 0 && styles.tableRowEven]}>
                    {empilharItens ? (
                      <View style={styles.colNome}>
                        <Text style={styles.tableCell} {...propsNomeItem}>{pe.em_nome || em?.nome}</Text>
                        <Text style={[styles.tableCellCusto, styles.custoSobNomeTexto]} numberOfLines={1}>{formatCurrency(custo)}</Text>
                      </View>
                    ) : (
                      <Text style={[styles.tableCell, { flex: 2.5 }]} {...propsNomeItem}>{pe.em_nome || em?.nome}</Text>
                    )}
                    <>
                    <CampoNumero
                      ref={(el) => { qtyInputRefs.current[`embalagem-${pe.embalagem_id}`] = el; }}
                      style={[styles.inlineQtyInput, empilharItens ? styles.colQtd : { flex: 1 }]}
                      valor={pe.quantidade_utilizada}
                      tipo="quantidade"
                      {...PROPS_ARRASTE_ROLA_PAGINA}
                      soltarAoFecharTeclado
                      onChange={(n) => updateQuantidade('embalagem', idx, n)}
                      accessibilityLabel="Quantidade"
                    />
                    {!empilharItens ? (
                      <Text style={[styles.tableCellCusto, { flex: 1.2 }, { textAlign: 'right' }]} {...CUSTO_UMA_LINHA}>{formatCurrency(custo)}</Text>
                    ) : null}
                    <TouchableOpacity onPress={() => removerItemReceita('embalagem', idx, pe.em_nome || em?.nome)} style={styles.removeTouch} hitSlop={REMOVE_HIT_SLOP} accessibilityRole="button" accessibilityLabel={`Tirar ${pe.em_nome || em?.nome || 'embalagem'} da receita`}>
                      <Icon name="x" size={16} color={colors.textSecondary} duotone={false} />
                    </TouchableOpacity>
                    </>
                  </View>
                );
              })}
              <View style={styles.tableFooter}>
                <Text style={styles.tableFooterLabel}>Total das embalagens</Text>
                <Text style={styles.tableFooterValue}>{formatCurrency(custoEmbalagens)}</Text>
              </View>
            </View>
          )}
          {/* Tour desktop v6 (008): produto sem embalagem e o app não avisava.
              A página já tem a Precí no topo (uma por tela): aqui é só um
              lembrete em texto, sem bloquear quem vende sem embalagem. */}
          {produtoEmbalagens.length === 0 && (ingredientes.length > 0 || produtoPreparos.length > 0) && !somenteLeitura ? (
            <View style={styles.semEmbalagemNota} accessibilityRole="text">
              <Icon name="info" size={13} color={colors.textSecondary} />
              <Text style={styles.semEmbalagemTexto}>
                Sem embalagem? Se você vende embalado (pote, caixinha, saquinho), inclua a embalagem para ela entrar no custo.
              </Text>
            </View>
          ) : null}

          {/* Autocomplete search to add */}
          <View style={styles.searchAddInput}>
            <Icon name="search" size={16} color={colors.disabled} style={{ marginRight: spacing.xs }} />
            <TextInput
              style={[styles.searchInput, { flex: 1 }]}
              placeholder="Adicionar embalagem..."
              placeholderTextColor={colors.placeholder}
              value={buscaEmb}
              onChangeText={(v) => { setBuscaEmb(v); setActiveSearch('embalagem'); }}
              onFocus={() => setActiveSearch('embalagem')}
              onBlur={() => setTimeout(() => { if (activeSearch === 'embalagem') setActiveSearch(null); }, 200)}
            />
          </View>

          {/* Dropdown - only visible when active */}
          {activeSearch === 'embalagem' && (
            <View style={styles.dropdownContainer}>
              <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {embalagensList
                  .filter(e => !buscaEmb || normalizeSearch(e.nome).includes(normalizeSearch(buscaEmb)))
                  .map(e => (
                    <TouchableOpacity
                      key={e.id}
                      style={styles.dropdownItem}
                      onPress={() => { addEmbalagem(e.id); setBuscaEmb(''); setActiveSearch(null); }}
                    >
                      <Text style={styles.dropdownItemName}>{e.nome}</Text>
                      <Text style={styles.dropdownItemDetail}>
                        {formatCurrency(e.preco_unitario)}/un
                      </Text>
                    </TouchableOpacity>
                  ))}
                {embalagensList.filter(e => !buscaEmb || normalizeSearch(e.nome).includes(normalizeSearch(buscaEmb))).length === 0 && (
                  <Text style={styles.listEmpty}>Nenhuma embalagem encontrada</Text>
                )}
              </ScrollView>
              <Pressable style={styles.createNewBtn} onPress={() => { setActiveSearch(null); navigation.navigate('EmbalagemForm'); }}>
                <Icon name="plus-circle" size={14} color={colors.primary} />
                <Text style={styles.createNewBtnText}>Criar nova embalagem</Text>
              </Pressable>
            </View>
          )}
          {embAdicionado && <Text style={styles.feedbackText}>Embalagem adicionada!</Text>}
        </Card>

        {/* Bloco 6: "Mais opções" (recolhido): delivery, validade, conservação,
            modo de preparo e observações. Nada saiu, só ficou guardado. */}
        <TouchableOpacity
          style={styles.collapsibleBtn}
          onPress={() => setShowInfoAdicionais(!showInfoAdicionais)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showInfoAdicionais }}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.collapsibleText}>Mais opções</Text>
            <Text style={styles.collapsibleOpcional}>{deliveryOn ? 'Delivery ligado, validade, modo de preparo' : 'Delivery, validade, modo de preparo'}</Text>
          </View>
          <Icon name={showInfoAdicionais ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
        </TouchableOpacity>
        {/* Design embalagem-delivery-no-produto (2026-09-09) — seção "Delivery".
            Reaproveita o mesmo padrão de busca/dropdown da seção Embalagens acima.
            A busca adiciona à lista e continua aberta, pra escolher várias seguidas. */}
        {showInfoAdicionais && (
        <Card title="Delivery" style={{ marginTop: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}>
            <Text style={{ fontSize: fonts.small, color: colors.text, fontFamily: fontFamily.medium }}>Vende no delivery?</Text>
            <Switch
              value={deliveryOn}
              onValueChange={setDeliveryOn}
              trackColor={{ false: colors.border, true: colors.success + '50' }}
              thumbColor={deliveryOn ? colors.success : colors.disabled}
              accessibilityRole="switch"
              accessibilityLabel="Vende no delivery?"
            />
          </View>
          {deliveryOn && (() => {
            const linhasDelivery = embalagensDelivery.map(e => {
              const emb = embalagensList.find(x => x.id === e.id) || null;
              const preco = emb ? safeNum(emb.preco_unitario) : 0;
              const apagada = !emb && embalagensList.length > 0;
              return {
                id: e.id,
                quantidade: e.quantidade,
                nome: emb?.nome || (apagada ? 'Embalagem apagada' : 'Embalagem'),
                apagada,
                preco,
                custo: preco * (parseNum(e.quantidade) || 0),
              };
            });
            const custoEmbsDelivery = linhasDelivery.reduce((a, l) => a + l.custo, 0);
            const custoDeliveryTotal = custoDelivery({
              cmv: custoUnitario,
              embalagemDeliveryPreco: custoEmbsDelivery,
              embalagemDeliveryQtd: 1,
            });
            const jaEscolhida = (id) => embalagensDelivery.some(x => x.id === id);
            const opcoesDelivery = embalagensList.filter(e => !buscaEmbDelivery || normalizeSearch(e.nome).includes(normalizeSearch(buscaEmbDelivery)));
            return (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xs, marginBottom: 4 }}>
                  <Text style={{ fontSize: fonts.small, color: colors.textSecondary }}>
                    Embalagens do delivery
                  </Text>
                  {linhasDelivery.length > 0 && (
                    <View style={{
                      paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16,
                      backgroundColor: embalagemDeliveryOrigem === 'manual' ? colors.accent + '18' : colors.primary + '14',
                    }}>
                      <Text style={{
                        fontSize: fonts.tiny, fontFamily: fontFamily.semiBold,
                        color: embalagemDeliveryOrigem === 'manual' ? colors.accent : colors.primary,
                      }}>
                        {embalagemDeliveryOrigem === 'manual' ? 'Personalizada' : 'Padrão da categoria'}
                      </Text>
                    </View>
                  )}
                </View>
                {linhasDelivery.map(l => (
                  <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 6 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: fonts.regular, color: l.apagada ? colors.error : colors.text }} numberOfLines={1}>{l.nome}</Text>
                      <Text style={{ fontSize: fonts.tiny, color: colors.textSecondary }} numberOfLines={1}>
                        {l.apagada ? 'Não existe mais, remova da lista' : `${formatCurrency(l.preco)} cada • ${formatCurrency(l.custo)} no pedido`}
                      </Text>
                    </View>
                    <TextInput
                      value={String(l.quantidade ?? '')}
                      onChangeText={(v) => setEmbalagensDelivery(prev => prev.map(e => (e.id === l.id ? { ...e, quantidade: v } : e)))}
                      keyboardType="decimal-pad"
                      {...selecionarTudoAoFocarProps(Platform.OS)}
                      accessibilityLabel={`Quantidade de ${l.nome}`}
                      style={[styles.inlineQtyInput, { minWidth: 60 }]}
                    />
                    <TouchableOpacity
                      onPress={() => { setEmbalagensDelivery(prev => prev.filter(e => e.id !== l.id)); setEmbalagemDeliveryOrigem('manual'); }}
                      hitSlop={hitSlopPara(16)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remover ${l.nome} do delivery`}
                    >
                      <Icon name="x" size={16} color={colors.textSecondary} duotone={false} />
                    </TouchableOpacity>
                  </View>
                ))}
                <View style={styles.searchAddInput}>
                  <Icon name="search" size={16} color={colors.disabled} style={{ marginRight: spacing.xs }} />
                  <TextInput
                    style={[styles.searchInput, { flex: 1 }]}
                    placeholder={linhasDelivery.length > 0 ? 'Adicionar mais embalagens...' : 'Adicionar embalagens...'}
                    placeholderTextColor={colors.placeholder}
                    value={buscaEmbDelivery}
                    onChangeText={(v) => { setBuscaEmbDelivery(v); setActiveSearch('embalagem_delivery'); }}
                    onFocus={() => { manterBuscaDeliveryRef.current = false; setActiveSearch('embalagem_delivery'); }}
                    onBlur={() => setTimeout(() => {
                      if (manterBuscaDeliveryRef.current) { manterBuscaDeliveryRef.current = false; return; }
                      if (activeSearch === 'embalagem_delivery') setActiveSearch(null);
                    }, 200)}
                  />
                </View>
                {activeSearch === 'embalagem_delivery' && (
                  <View style={styles.dropdownContainer}>
                    <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                      {opcoesDelivery.map(e => {
                        const marcada = jaEscolhida(e.id);
                        return (
                          <TouchableOpacity
                            key={e.id}
                            style={[styles.dropdownItem, { flexDirection: 'row', alignItems: 'center' }]}
                            // Tocar liga/desliga; a lista fica aberta pra marcar várias seguidas.
                            onPressIn={() => { manterBuscaDeliveryRef.current = true; }}
                            onPress={() => {
                              setEmbalagensDelivery(prev => (
                                prev.some(x => x.id === e.id)
                                  ? prev.filter(x => x.id !== e.id)
                                  : [...prev, { id: e.id, quantidade: '1' }]
                              ));
                              setEmbalagemDeliveryOrigem('manual');
                              setBuscaEmbDelivery('');
                            }}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: marcada }}
                          >
                            <Icon
                              name={marcada ? 'check-square' : 'square'}
                              size={16}
                              color={marcada ? colors.primary : colors.textSecondary}
                              style={{ marginRight: spacing.sm }}
                            />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.dropdownItemName}>{e.nome}</Text>
                              <Text style={styles.dropdownItemDetail}>{formatCurrency(e.preco_unitario)}/un</Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                      {opcoesDelivery.length === 0 && (
                        <Text style={styles.listEmpty}>Nenhuma embalagem encontrada</Text>
                      )}
                    </ScrollView>
                    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary + '06', borderTopWidth: 1, borderTopColor: colors.border }}>
                      <Pressable style={[styles.createNewBtn, { flex: 1, borderTopWidth: 0, backgroundColor: 'transparent' }]} onPress={() => { setActiveSearch(null); setCadastroEmbDeliveryVisible(true); }}>
                        <Icon name="plus-circle" size={14} color={colors.primary} />
                        <Text style={styles.createNewBtnText}>Cadastrar embalagem</Text>
                      </Pressable>
                      <Pressable
                        style={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}
                        onPress={() => { setBuscaEmbDelivery(''); setActiveSearch(null); }}
                        accessibilityRole="button"
                        accessibilityLabel="Concluir seleção de embalagens"
                      >
                        <Text style={{ fontSize: fonts.small, color: colors.primary, fontFamily: fontFamily.bold }}>
                          {embalagensDelivery.length > 0 ? `Concluir (${embalagensDelivery.length})` : 'Concluir'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
                {custoEmbsDelivery > 0 && (
                  <Text style={{ fontSize: fonts.small, color: colors.text, marginTop: spacing.sm }}>
                    Custo no delivery: {formatCurrency(custoUnitario)} + {formatCurrency(custoEmbsDelivery)} de {linhasDelivery.length > 1 ? 'embalagens' : 'embalagem'} = <Text style={{ fontFamily: fontFamily.semiBold }}>{formatCurrency(custoDeliveryTotal)}</Text>
                  </Text>
                )}
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm }}>
                  <Text style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 16, flex: 1, minWidth: 180 }}>
                    Marque tudo que vai no pedido (marmita, sacola, talher).
                  </Text>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: colors.primary + '40', backgroundColor: colors.primary + '10' }}
                    onPress={() => setCadastroEmbDeliveryVisible(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Cadastrar nova embalagem para o delivery"
                  >
                    <Icon name="plus" size={11} color={colors.primary} />
                    <Icon name="package" size={11} color={colors.primary} />
                    <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.primary }}>Cadastrar embalagem</Text>
                  </TouchableOpacity>
                </View>
              </>
            );
          })()}
        </Card>

        )}
        {showInfoAdicionais && (
          <Card title="Validade e preparo" style={{ marginTop: spacing.sm }}>
            {/* Rodada 5 (E07): um nível de título só (o do cartão); rótulos
                simples e o campo de dias na mesma linha do rótulo. */}
            <View style={styles.validadeLinha}>
              <Text style={styles.validadeRotulo} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Validade em dias</Text>
              <InputField value={form.validade_dias} onChangeText={(v) => mudarCampo('validade_dias', aceitarDigitacaoInteiro(v))} keyboardType="numeric" placeholder="Ex: 5" style={{ width: 96, marginBottom: 0 }} />
            </View>

            <Text style={[styles.subSectionTitle, { marginTop: spacing.sm }]}>Como conservar</Text>
            {/* Rodada 6 (E07): as 3 opções numa linha só, como chips (antes eram
                3 caixas altas de 48 px). Marcou uma, os campos aparecem embaixo. */}
            <View style={styles.conservChips}>
              {CONSERVACAO_OPCOES.map(opt => {
                const ativo = !!form[`conserv_${opt.key}`];
                return (
                  <Pressable
                    key={opt.key}
                    style={[styles.conservChip, ativo && styles.conservToggleAtivo]}
                    onPress={() => setForm(p => ({ ...p, [`conserv_${opt.key}`]: !p[`conserv_${opt.key}`] }))}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: ativo }}
                    accessibilityLabel={opt.label}
                  >
                    <Icon name={ativo ? 'check' : opt.icon} size={14} color={ativo ? colors.primary : colors.textSecondary} duotone={false} />
                    <Text style={[styles.conservLabel, ativo && styles.conservLabelAtivo]} numberOfLines={1}>{opt.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {CONSERVACAO_OPCOES.filter(opt => form[`conserv_${opt.key}`]).map(opt => (
              <View key={opt.key} style={styles.conservBlock}>
                <Text style={styles.conservFieldsTitulo}>{opt.label}</Text>
                <View style={styles.conservFields}>
                  <View style={{ flex: 1 }}>
                    <InputField
                      style={{ marginBottom: 0 }}
                      label="Temperatura"
                      value={form[`temp_${opt.key}`]}
                      onChangeText={(v) => mudarCampo(`temp_${opt.key}`, v)}
                      placeholder={opt.tempDefault}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <InputField
                      style={{ marginBottom: 0 }}
                      label="Dura quantos dias"
                      value={form[`tempo_${opt.key}`]}
                      onChangeText={(v) => mudarCampo(`tempo_${opt.key}`, v)}
                      placeholder="Ex: 5 dias"
                    />
                  </View>
                </View>
              </View>
            ))}

            <View style={styles.separator} />

            <InputField label="Modo de preparo" value={form.modo_preparo} onChangeText={(v) => mudarCampo('modo_preparo', v)} multiline numberOfLines={4} placeholder="Descreva os passos..." />
            <InputField label="Observações" value={form.observacoes} onChangeText={(v) => mudarCampo('observacoes', v)} multiline numberOfLines={3} />
          </Card>
        )}

        {/* Delete button for existing products */}
        {editId && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.md, marginTop: spacing.sm }}>
            {isFormComplete(form) && <TouchableOpacity style={[styles.deleteProductBtn, { borderColor: colors.primary + '30' }]} onPress={async () => {
              // Só leitura: abre a assinatura em vez de duplicar.
              if (!exigirEscrita()) return;
              // Web re-check v3 (18): toque duplo criava duas cópias.
              if (duplicandoRef.current) return;
              duplicandoRef.current = true;
              try {
              const f = formRef.current;
              try { await autoSave(); } catch (e) { if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.preDuplicate.autoSave]', e); }
              const db = await getDatabase();
              try {
                // Lê a composição ANTES de criar a cópia: o wrapper devolve [] em
                // erro de leitura e a cópia saía vazia. rowsOrThrow aborta sem criar nada.
                const ings = rowsOrThrow(await db.getAllAsync('SELECT * FROM produto_ingredientes WHERE produto_id = ?', [editId]));
                const preps = rowsOrThrow(await db.getAllAsync('SELECT * FROM produto_preparos WHERE produto_id = ?', [editId]));
                const embs = rowsOrThrow(await db.getAllAsync('SELECT * FROM produto_embalagens WHERE produto_id = ?', [editId]));
                // F2-J2-02: guards Number.isFinite + `?? 0` para preservar 0 quando vazio/inválido
                const margemDupRaw = parseDecimalBR(f.margem_lucro_produto);
                const margemVal = f.margem_lucro_produto && f.margem_lucro_produto.trim() !== '' && Number.isFinite(margemDupRaw) ? margemDupRaw / 100 : null;
                const pvDupRaw = parseMoneyBR(f.preco_venda);
                const pvDup = Number.isFinite(pvDupRaw) ? pvDupRaw : 0;
                const result = await db.runAsync(
                  `INSERT INTO produtos (nome, categoria_id, rendimento_total, unidade_rendimento, rendimento_unidades, tempo_preparo, preco_venda, margem_lucro_produto, validade_dias, temp_congelado, tempo_congelado, temp_refrigerado, tempo_refrigerado, temp_ambiente, tempo_ambiente, modo_preparo, observacoes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
                  [f.nome.trim() + ' (cópia)', f.categoria_id, parseNum(f.rendimento_total) ?? 0, f.unidade_rendimento || 'g', parseNum(f.rendimento_unidades) || 1, parseNum(f.tempo_preparo) ?? 0, pvDup, margemVal, parseNum(f.validade_dias) ?? 0,
                   f.conserv_congelado ? f.temp_congelado : '', f.conserv_congelado ? f.tempo_congelado : '',
                   f.conserv_refrigerado ? f.temp_refrigerado : '', f.conserv_refrigerado ? f.tempo_refrigerado : '',
                   f.conserv_ambiente ? f.temp_ambiente : '', f.conserv_ambiente ? f.tempo_ambiente : '',
                   f.modo_preparo || '', f.observacoes || '']);
                const newId = result?.lastInsertRowId;
                if (newId) {
                  for (const i of ings) await db.runAsync('INSERT INTO produto_ingredientes (produto_id, materia_prima_id, quantidade_utilizada) VALUES (?,?,?)', [newId, i.materia_prima_id, i.quantidade_utilizada]);
                  for (const p of preps) await db.runAsync('INSERT INTO produto_preparos (produto_id, preparo_id, quantidade_utilizada) VALUES (?,?,?)', [newId, p.preparo_id, p.quantidade_utilizada]);
                  for (const e of embs) await db.runAsync('INSERT INTO produto_embalagens (produto_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)', [newId, e.embalagem_id, e.quantidade_utilizada]);
                  allowExit.current = true;
                  navigation.replace('ProdutoForm', { id: newId });
                }
              } catch (e) {
                if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.duplicar]', e);
                Alert.alert('Não foi possível duplicar', e?.isDbReadError
                  ? 'Não conseguimos ler os itens deste produto, então nada foi duplicado. Verifique a conexão e tente de novo.'
                  : mensagemErroSalvar(e, 'Tente novamente em instantes.'));
              }
              } finally { duplicandoRef.current = false; }
            }}>
              <Icon name="copy" size={13} color={colors.primary} duotone={false} style={{ marginRight: 5 }} />
              <Text style={[styles.deleteProductText, { color: colors.primary }]}>Duplicar</Text>
            </TouchableOpacity>}
            <TouchableOpacity style={styles.deleteProductBtn} onPress={solicitarExclusao}>
              <Icon name="trash-2" size={13} color={colors.error} duotone={false} style={{ marginRight: 5 }} />
              <Text style={styles.deleteProductText}>Excluir</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Spacer for footer */}
        {!editId && <View style={{ height: 20 }} />}
        </View>{/* end desktopLeftCol */}

        {/* Desktop sidebar: Resumo de Custos sticky */}
        {isDesktop && (
          <View style={styles.desktopRightCol}>
            <View style={styles.costsSummaryCard}>
              <View style={styles.costsHeader}>
                <Icon name="dollar-sign" size={16} color={colors.primary} />
                <Text style={styles.costsTitle}>Resumo do custo</Text>
                <InfoTooltip
                  title="Precificação"
                  text="O preço sugerido paga o custo dos ingredientes, as perdas, as contas do mês, as taxas de cada venda e ainda deixa o lucro que você escolheu no Financeiro."
                  examples={['Mude o lucro só deste produto quando quiser', 'O preço sugerido se ajusta sozinho']}
                />
              </View>
              <View style={[styles.costsGrid, { flexWrap: 'wrap' }]}>
                <View style={[styles.costsItem, { minWidth: '45%' }]}>
                  <Text style={styles.costsItemLabel}>Custo dos itens{tipoVenda === 'kg' ? '/kg' : tipoVenda === 'litro' ? '/L' : '/un'}</Text>
                  <Text style={styles.costsItemValue}>{formatCurrency(custoUnitario)}</Text>
                </View>
                <View style={[styles.costsItem, { minWidth: '45%' }]}>
                  <Text style={styles.costsItemLabel}>Sugerido</Text>
                  <Text style={[styles.costsItemValue, { color: colors.primary }]}>{formatCurrency(precoSugerido)}</Text>
                </View>
                <View style={[styles.costsItem, { minWidth: '45%' }]}>
                  <Text style={styles.costsItemLabel}>Lucro em cada venda{noSugerido}</Text>
                  <Text style={[styles.costsItemValue, { color: lucroLiquido >= 0 ? colors.success : colors.error }]}>
                    {formatCurrency(lucroLiquido)}
                  </Text>
                </View>
                <View style={[styles.costsItem, { minWidth: '45%' }]}>
                  <Text style={styles.costsItemLabel}>Lucro sobre o preço{noSugerido}</Text>
                  <Text style={[styles.costsItemValue, { color: corFaixaMargem(classificarMargem(lucroPercMeta, lucroEfetivo)) }]}>
                    {formatMargem(lucroPerc)}
                  </Text>
                </View>
              </View>
              {/* Tour desktop final (012/027): a barra somava a RECEITA INTEIRA
                  (R$ 9,66) logo acima da composição POR UNIDADE (R$ 0,48). Agora
                  as duas são por unidade vendida, e a barra diz o que mostra
                  (% do custo; embaixo, % do preço). */}
              <View style={styles.costsChartWrap}>
                {(() => {
                  const divisorBarra = tipoVenda !== 'unidade' ? (parseNum(form.rendimento_total) || 1) : (rendUn || 1);
                  const porUnidade = tipoVenda === 'kg' ? 'por kg' : tipoVenda === 'litro' ? 'por litro' : 'por unidade';
                  return (
                    <CostBreakdownChart
                      titulo={`Custo dos itens ${porUnidade} (% do custo)`}
                      segments={[
                        { label: 'Ingredientes', value: custoInsumos / divisorBarra, color: colors.primary },
                        { label: 'Receitas base', value: custoPreparos / divisorBarra, color: colors.accent },
                        { label: 'Embalagens', value: custoEmbalagens / divisorBarra, color: colors.coral },
                      ]}
                    />
                  );
                })()}
              </View>

              {/* Detailed breakdown in sidebar */}
              {temCustos && (() => {
                const pv = parseMoney(form.preco_venda) || 0;
                const divisor = tipoVenda !== 'unidade' ? (parseNum(form.rendimento_total) || 1) : (rendUn || 1);
                const labelUnit = tipoVenda === 'kg' ? 'por kg' : tipoVenda === 'litro' ? 'por litro' : 'por unidade vendida';
                const percInsumos = pv > 0 ? (custoInsumos / divisor) / pv : 0;
                const percPreparos = pv > 0 ? (custoPreparos / divisor) / pv : 0;
                const percEmbalagens = pv > 0 ? (custoEmbalagens / divisor) / pv : 0;
                return (
                  <>
                    <View style={[styles.separator, { marginTop: spacing.md }]} />
                    <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 6, fontFamily: fontFamily.medium }}>Composição {labelUnit}{pv > 0 ? ' (% do preço)' : ''}</Text>
                    <View style={styles.custoRow}>
                      <Text style={styles.custoLabel}>Ingredientes</Text>
                      <Text style={styles.custoValue}>{formatCurrency(custoInsumos / divisor)} {pv > 0 ? `(${formatPercent(percInsumos)})` : ''}</Text>
                    </View>
                    <View style={styles.custoRow}>
                      <Text style={styles.custoLabel}>Receitas base</Text>
                      <Text style={styles.custoValue}>{formatCurrency(custoPreparos / divisor)} {pv > 0 ? `(${formatPercent(percPreparos)})` : ''}</Text>
                    </View>
                    <View style={styles.custoRow}>
                      <Text style={styles.custoLabel}>Embalagens</Text>
                      <Text style={styles.custoValue}>{formatCurrency(custoEmbalagens / divisor)} {pv > 0 ? `(${formatPercent(percEmbalagens)})` : ''}</Text>
                    </View>
                    <View style={[styles.custoRow, styles.custoTotal]}>
                      {/* Tour v6 (007): rótulo curto e valor numa linha só (antes quebrava em 2 no desktop). */}
                      <Text style={[styles.custoLabel, styles.custoTotalText]} numberOfLines={1}>Custo dos itens{tipoVenda === 'kg' ? '/kg' : tipoVenda === 'litro' ? '/L' : '/un'}</Text>
                      <Text style={[styles.custoValue, styles.custoTotalText, { flexShrink: 0 }]} numberOfLines={1}>{formatCurrency(custoUnitario)} {pv > 0 ? `(${formatPercent(cmvPerc)})` : ''}</Text>
                    </View>
                    <View style={styles.separator} />
                    <View style={styles.custoRow}><Text style={styles.custoLabel}>Custos do mês</Text><Text style={styles.custoValue}>{formatCurrency(despFixasValor)} ({formatPercent(config.despFixasPerc)})</Text></View>
                    <View style={styles.custoRow}><Text style={styles.custoLabel}>Imposto e taxas da venda</Text><Text style={styles.custoValue}>{formatCurrency(despVarValor)} ({formatPercent(config.despVarPerc)})</Text></View>
                    {perdasValor > 0 ? <View style={styles.custoRow}><Text style={styles.custoLabel}>Perdas</Text><Text style={styles.custoValue}>{formatCurrency(perdasValor)} ({formatPercent(config.margemSeguranca)} do custo)</Text></View> : null}
                    <View style={[styles.custoRow, styles.custoTotal]}>
                      <Text style={[styles.custoLabel, styles.custoTotalText]}>Lucro em cada venda{noSugerido}</Text>
                      <Text style={[styles.custoValue, { color: lucroLiquido >= 0 ? colors.success : colors.error, fontWeight: '700' }]}>
                        {formatCurrency(lucroLiquido)} ({formatMargem(lucroPerc)})
                      </Text>
                    </View>
                  </>
                );
              })()}
              {!temCustos && (
                <View style={[styles.custoEmpty, { paddingVertical: spacing.md }]}>
                  <Icon name="bar-chart-2" size={24} color={colors.disabled} style={{ marginBottom: spacing.xs }} />
                  <Text style={styles.custoEmptyText}>Adicione ingredientes, receitas base ou embalagens para ver os custos</Text>
                </View>
              )}
            </View>

            {/* Items summary in sidebar */}
            {(ingredientes.length > 0 || produtoPreparos.length > 0 || produtoEmbalagens.length > 0) && (
              <View style={[styles.costsSummaryCard, { marginTop: spacing.sm }]}>
                {ingredientes.length > 0 && (
                  <>
                    <Text style={[styles.costsTitle, { fontSize: 13, marginBottom: 6 }]}>Ingredientes ({ingredientes.length})</Text>
                    {ingredientes.map((ing, i) => {
                      const custoIng = calcCustoIngrediente(ing.preco_por_kg || 0, ing.quantidade_utilizada || 0, ing.unidade || 'g', ing.unidade || 'g');
                      return (
                        <View key={ing.id || i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                          <Text style={{ fontSize: 12, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>{formatIngLabel(ing) || ing.mp_nome || ing.nome}</Text>
                          <Text style={{ fontSize: 12, color: colors.text, fontFamily: fontFamily.semiBold }}>{formatCurrency(custoIng)}</Text>
                        </View>
                      );
                    })}
                  </>
                )}
                {produtoPreparos.length > 0 && (
                  <>
                    <Text style={[styles.costsTitle, { fontSize: 13, marginTop: 10, marginBottom: 6 }]}>Receitas base ({produtoPreparos.length})</Text>
                    {produtoPreparos.map((pr, i) => {
                      const custoPr = custoPreparo(pr);
                      return (
                        <View key={pr.preparo_id || i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                          <Text style={{ fontSize: 12, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>{pr.pr_nome}</Text>
                          <Text style={{ fontSize: 12, color: colors.text, fontFamily: fontFamily.semiBold }}>{formatCurrency(custoPr)}</Text>
                        </View>
                      );
                    })}
                  </>
                )}
                {produtoEmbalagens.length > 0 && (
                  <>
                    <Text style={[styles.costsTitle, { fontSize: 13, marginTop: 10, marginBottom: 6 }]}>Embalagens ({produtoEmbalagens.length})</Text>
                    {produtoEmbalagens.map((em, i) => {
                      const custoEmb = (em.preco_unitario || 0) * (em.quantidade_utilizada || 1);
                      return (
                        <View key={em.embalagem_id || i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                          <Text style={{ fontSize: 12, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>{em.em_nome}</Text>
                          <Text style={{ fontSize: 12, color: colors.text, fontFamily: fontFamily.semiBold }}>{formatCurrency(custoEmb)}</Text>
                        </View>
                      );
                    })}
                  </>
                )}
              </View>
            )}

            {/* Histórico de Preço de Venda */}
            {editId && historicoPrecos.length > 1 && (
              <View style={[styles.costsSummaryCard, { marginTop: spacing.sm }]}>
                <Text style={[styles.costsTitle, { fontSize: 13, marginBottom: 8 }]}>Histórico de preço</Text>
                {(() => {
                  const sorted = [...historicoPrecos].reverse();
                  const prices = sorted.map(x => x.valor_pago);
                  const min = Math.min(...prices);
                  const max = Math.max(...prices);
                  const range = max - min || 1;
                  const ultimo = prices[prices.length - 1];
                  const penultimo = prices.length >= 2 ? prices[prices.length - 2] : ultimo;
                  const variacao = penultimo > 0 ? ((ultimo - penultimo) / penultimo * 100) : 0;
                  return (
                    <>
                      <View style={styles.historicoBars}>
                        {sorted.map((h, i) => {
                          const p = h.valor_pago;
                          const height = Math.max(12, ((p - min) / range) * 56 + 12);
                          const isLast = i === sorted.length - 1;
                          const data = h.data ? new Date(h.data).toLocaleDateString('pt-BR', {day:'2-digit',month:'2-digit'}) : '';
                          return (
                            <View key={h.id || i} style={styles.historicoBarWrapper}>
                              <Text style={styles.historicoBarPrice}>{formatCurrency(p)}</Text>
                              <View style={[styles.historicoBar, { height, backgroundColor: isLast ? colors.primary : colors.primary+'30' }]} />
                              {data ? <Text style={styles.historicoBarDate}>{data}</Text> : null}
                              <TouchableOpacity
                                style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: colors.error + '12', alignItems: 'center', justifyContent: 'center', marginTop: 4 }}
                                onPress={() => setConfirmDelete({
                                  titulo: 'Excluir registro de preço',
                                  nome: `${data || 'Registro'}: ${formatCurrency(p)}`,
                                  onConfirm: async () => {
                                    try {
                                      const db = await getDatabase();
                                      await db.runAsync('DELETE FROM historico_precos WHERE id = ?', [h.id]);
                                      setHistoricoPrecos(prev => prev.filter(x => x.id !== h.id));
                                    } catch (e) {
                                      if (typeof console !== 'undefined' && console.error) console.error('[ProdutoForm.deleteHistorico]', e);
                                    }
                                    setConfirmDelete(null);
                                  },
                                })}
                                hitSlop={hitSlopPara(16)}
                                ref={refTituloWeb('Excluir este registro de preço')}
                              >
                                <Icon name="x" size={9} color={colors.error + '80'} />
                              </TouchableOpacity>
                            </View>
                          );
                        })}
                      </View>
                      <Text style={{ fontSize: 11, color: variacao > 0 ? colors.error : variacao < 0 ? colors.success : colors.textSecondary, fontFamily: fontFamily.semiBold, marginTop: 8 }}>
                        {variacao > 0 ? '▲ Subiu' : variacao < 0 ? '▼ Caiu' : '= Estável'} {formatPercentBR(Math.abs(variacao), 1)}
                      </Text>
                    </>
                  );
                })()}
              </View>
            )}
          </View>
        )}
        </View>{/* end desktopRow */}
      </ScrollView>

      {/* Footer: save+back (edição) ou botão salvar (novo) */}
      {editId ? (
        <View style={styles.editFooter}>
          {saveStatus && !precoPendente && (
            <View style={styles.autoSaveBar}>
              <SaveStatus status={saveStatus} variant="badge" />
            </View>
          )}
          <PressableAnimado style={[styles.saveBackBtn, pulso.estilo]} disabled={saving || pulso.mostrando} onPressIn={pulso.aoPressionar} onPressOut={pulso.aoSoltar} accessibilityRole="button" accessibilityState={{ disabled: saving, busy: saving && !!form.nome.trim() }} onPress={async () => {
            // FK-fix (Sentry): NÃO grava mais em historico_precos. Aqui o INSERT usava
            // materia_prima_id = editId + 1000000 (id de PRODUTO deslocado), mas a
            // coluna tem FK NOT NULL → materias_primas(id). No Supabase isso SEMPRE
            // violava a FK (no SQLite nativo passava silencioso) → erro recorrente no
            // Sentry. historico_precos é exclusiva de matéria-prima.
            // Full save (product + ingredientes + preparos + embalagens)
            salvar();
          }}>
            {/* Tour v8 (m-light-83, Android 37): "Salvando…" no 1º quadro do toque. */}
            {saving && !pulso.mostrando && form.nome.trim() ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="check" size={16} color="#fff" />}
            <Text style={styles.saveBackBtnText} numberOfLines={1}>{pulso.mostrando ? 'Salvo' : (saving && form.nome.trim()) ? 'Salvando…' : 'Salvar e voltar'}</Text>
          </PressableAnimado>
        </View>
      ) : (
        <View style={styles.stickyFooter}>
          <PressableAnimado
            style={[
              styles.btnSave,
              { minHeight: buttonHeight, paddingVertical: isCompact ? spacing.sm : spacing.md },
              isDesktop && { maxWidth: 360, alignSelf: 'center', width: '100%' },
              pulso.estilo,
            ]}
            onPress={salvar}
            onPressIn={pulso.aoPressionar}
            onPressOut={pulso.aoSoltar}
            disabled={saving || pulso.mostrando}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
          >
            <Text style={styles.btnSaveText}>{pulso.mostrando ? '✓ Salvo' : saving ? 'Salvando…' : 'Salvar produto'}</Text>
          </PressableAnimado>
        </View>
      )}

      {/* Modal de seleção / criação de categoria */}
      <Modal visible={catPickerVisible} transparent animationType="fade" onRequestClose={() => { setCatPickerVisible(false); setNovaCatMode(false); }}>
        <TecladoNoModal>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => { setCatPickerVisible(false); setNovaCatMode(false); }}>
          <TouchableOpacity activeOpacity={1} style={styles.modalContent} onPress={() => {}}>
            {!novaCatMode ? (
              <>
                <Text style={styles.modalTitle}>Categoria do produto</Text>
                <ScrollView keyboardShouldPersistTaps={TOQUES_COM_TECLADO} style={{ maxHeight: 300 }}>
                  {categorias.map((c, idx) => {
                    const dotColor = corDaCategoria(c.nome);
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.catOption, form.categoria_id === c.id && styles.catOptionAtivo]}
                        onPress={() => { setForm(p => ({ ...p, categoria_id: c.id })); setCatPickerVisible(false); }}
                      >
                        <View style={[styles.catOptionDot, { backgroundColor: dotColor }]} />
                        <Text style={[styles.catOptionText, form.categoria_id === c.id && styles.catOptionTextAtivo]}>{c.nome}</Text>
                        {form.categoria_id === c.id && <Icon name="check" size={16} color={colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <TouchableOpacity style={styles.novaCatBtn} onPress={() => setNovaCatMode(true)}>
                  <Icon name="plus" size={16} color={colors.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.novaCatBtnText}>Criar nova categoria</Text>
                </TouchableOpacity>
                {form.categoria_id && (
                  <TouchableOpacity style={styles.limparBtn} onPress={() => { setForm(p => ({ ...p, categoria_id: null })); setCatPickerVisible(false); }}>
                    <Text style={styles.limparBtnText}>Remover categoria</Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>Nova categoria</Text>
                <Text style={styles.modalLabel}>Nome</Text>
                <TextInput style={styles.modalInput} value={novaCatNome} onChangeText={setNovaCatNome}
                  placeholder="Ex: Sobremesas, Lanches..." placeholderTextColor={colors.placeholder} autoFocus />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setNovaCatMode(false)}>
                    <Text style={styles.modalCancelText}>Voltar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSaveBtn} onPress={async () => {
                    if (!novaCatNome.trim()) return Alert.alert(t.alertAttention, t.validation.requiredCategoryName);
                    const db = await getDatabase();
                    const result = await db.runAsync('INSERT INTO categorias_produtos (nome, icone) VALUES (?, ?)', [novaCatNome.trim(), 'tag']);
                    const newId = result.lastInsertRowId;
                    setForm(p => ({ ...p, categoria_id: newId }));
                    setNovaCatNome(''); setNovaCatIcone('tag');
                    setNovaCatMode(false); setCatPickerVisible(false);
                    loadCategorias();
                  }}>
                    <Text style={styles.modalSaveText}>Criar e selecionar</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
        </TecladoNoModal>
      </Modal>

      <ConfirmDeleteModal
        visible={!!confirmDelete}
        isFocused={isFocused}
        titulo={confirmDelete?.titulo}
        nome={confirmDelete?.nome}
        aviso={confirmDelete?.mensagemExtra}
        onConfirm={confirmDelete?.onConfirm}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* Modal de campos incompletos */}
      <Modal visible={showIncompleteModal} transparent animationType="fade" onRequestClose={handleContinueEditing}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            {/* Tour v5: a Precí no lugar do ícone (regra 1: ela é a porta-voz). */}
            {/* Tour v6 (238): descartar um produto novo deixa a Precí triste (mesma do ConfirmDeleteModal). */}
            <PreciReacao naJanela reacao={editId ? 'ops' : reacaoDe('descartar')} tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>{editId ? 'Campos obrigatórios' : 'Descartar?'}</Text>
            {/* Tour v6 (196): item novo ainda não foi salvo; "excluir" soava como apagar algo salvo. */}
            <Text style={styles.incompleteDesc}>
              {editId
                ? 'Preencha todos os campos obrigatórios antes de sair. Deseja excluir este produto ou continuar editando?'
                : 'Faltam dados para salvar o produto. Quer continuar preenchendo ou descartar o que digitou?'}
            </Text>
            <TouchableOpacity style={styles.incompleteBtnEdit} onPress={handleContinueEditing} activeOpacity={0.7}>
              <Icon name="edit-2" size={15} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Continuar editando</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.incompleteBtnDelete} onPress={handleDeleteAndExit} activeOpacity={0.7}>
              <Icon name={editId ? 'trash-2' : 'x'} size={15} color={colors.error} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnDeleteText}>{editId ? 'Excluir produto' : 'Descartar'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Tour v8 re-check (GRAVE 2): sair/salvar com preço fora do normal sem confirmar. */}
      <Modal visible={!!precoPendenteSaida} transparent animationType="fade" onRequestClose={() => setPrecoPendenteSaida(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setPrecoPendenteSaida(null)} accessibilityRole="button" accessibilityLabel="Continuar editando">
          <Pressable style={styles.incompleteModal} onPress={() => {}} accessible={false}>
            <PreciReacao naJanela reacao="ops" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>Confira o preço</Text>
            <Text style={styles.incompleteDesc}>
              {avaliacaoPreco && avaliacaoPreco.referencia ? textoPrecoForaDoNormal({ preco: parseMoneyBR(form.preco_venda), referencia: avaliacaoPreco.referencia, referenciaEhSugerido: avaliacaoPreco.referenciaEhSugerido }) : ''}
            </Text>
            {precoGravadoRef.current > 0 ? (
              <Pressable style={styles.incompleteBtnEdit} onPress={() => resolverPrecoPendente('manter')} accessibilityRole="button">
                <Text style={styles.incompleteBtnEditText}>Manter {formatCurrency(precoGravadoRef.current)}</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.incompleteBtnEdit} onPress={() => resolverPrecoPendente('corrigir')} accessibilityRole="button">
                <Text style={styles.incompleteBtnEditText}>Corrigir</Text>
              </Pressable>
            )}
            <Pressable style={styles.precoModalBtnSec} onPress={() => resolverPrecoPendente('confirmar')} accessibilityRole="button">
              <Text style={styles.precoModalBtnSecT}>{rotuloConfirmarPreco(parseMoneyBR(form.preco_venda))}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* IA Suggest Price Modal (M1-23) */}
      <SuggestPriceModal
        visible={aiVisible}
        loading={aiLoading}
        error={aiError}
        result={aiResult}
        onClose={() => setAiVisible(false)}
        onRetry={abrirSugestaoIA}
        onApply={aplicarPrecoIA}
      />

      {/* APP-19/24b: Modal de transparência do cálculo de preço sugerido */}
      <ComoCalculadoModal
        visible={comoCalculadoVisible}
        onClose={() => setComoCalculadoVisible(false)}
        modo="balcao"
        titulo={form.nome || 'Produto'}
        resultado={precoBalcaoNoCentavo(calcularPrecoBalcao({
          cmv: custoUnitario,
          lucroPerc: lucroEfetivo,
          fixoPerc: config.despFixasPerc,
          variavelPerc: config.despVarPerc,
          margemSegurancaPerc: config.margemSeguranca || 0,
        }))}
      />

      {/* D-17/D-18: modal pra editar preço do insumo OU custo do preparo direto no form do produto (cascade automático) */}
      <Modal visible={!!editPrecoModal} transparent animationType="fade" onRequestClose={() => setEditPrecoModal(null)}>
        <TecladoNoModal>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }} onPress={() => setEditPrecoModal(null)}>
          <Pressable style={{ backgroundColor: '#fff', borderRadius: 12, padding: 20, width: '100%', maxWidth: 420 }} onPress={() => {}}>
            {editPrecoModal?.tipo === 'preparo' ? (
              <>
                <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 4 }}>
                  Atualizar custo da receita base
                </Text>
                <Text style={{ fontSize: 13, color: colors.textSecondary, marginBottom: 16 }}>
                  {editPrecoModal?.pp?.pr_nome}
                </Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 6 }}>
                  Novo custo por {({ peso: 'kg', volume: 'L' })[getTipoUnidade(editPrecoModal?.pp?.unidade || 'g')] || '1.000 un'}
                </Text>
                <TextInput
                  style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 12 }}
                  value={editPrecoValor}
                  onChangeText={(t) => setEditPrecoValor((ant) => aceitarDigitacaoDinheiro(ant, t))}
                  keyboardType="decimal-pad"
                  placeholder={String(editPrecoModal?.pp?.custo_por_kg || 0)}
                  autoFocus
                />
                <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 12, fontStyle: 'italic' }}>
                  Esse custo normalmente vem dos ingredientes. Mudar aqui vale para todos os produtos e combos que usam esta receita base.
                </Text>
                <TouchableOpacity onPress={abrirPreparoCompleto} style={{ paddingVertical: 8, marginBottom: 12 }}>
                  <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13, textAlign: 'center' }}>
                    Editar receita completa da receita base →
                  </Text>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity style={{ flex: 1, padding: 12, alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: colors.border }} onPress={() => setEditPrecoModal(null)}>
                    <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={{ flex: 1, padding: 12, alignItems: 'center', borderRadius: 8, backgroundColor: colors.primary }} onPress={salvarNovoPrecoPreparo}>
                    <Text style={{ color: '#fff', fontWeight: '700' }}>Salvar</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 4 }}>
                  Atualizar preço do ingrediente
                </Text>
                <Text style={{ fontSize: 13, color: colors.textSecondary, marginBottom: 16 }}>
                  {editPrecoModal?.ing?.mp_nome} {editPrecoModal?.ing?.mp_marca ? `(${editPrecoModal.ing.mp_marca})` : ''}
                </Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 6 }}>
                  {/* O valor gravado é por kg/L/un (preco_por_kg), não por g/mL. */}
                  Novo {getLabelPrecoBase(editPrecoModal?.ing?.unidade || 'g').toLowerCase()} (R$)
                </Text>
                <TextInput
                  style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 16 }}
                  value={editPrecoValor}
                  onChangeText={(t) => setEditPrecoValor((ant) => aceitarDigitacaoDinheiro(ant, t))}
                  keyboardType="decimal-pad"
                  placeholder={String(editPrecoModal?.ing?.preco_por_kg || 0)}
                  autoFocus
                />
                <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 12, fontStyle: 'italic' }}>
                  O preço novo vale para todos os produtos, receitas base e combos que usam este ingrediente.
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity style={{ flex: 1, padding: 12, alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: colors.border }} onPress={() => setEditPrecoModal(null)}>
                    <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={{ flex: 1, padding: 12, alignItems: 'center', borderRadius: 8, backgroundColor: colors.primary }} onPress={salvarNovoPrecoInsumo}>
                    <Text style={{ color: '#fff', fontWeight: '700' }}>Salvar</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
        </TecladoNoModal>
      </Modal>
      {/* Cadastro de embalagem em cascata pra seção Delivery: o formulário
          completo abre empilhado por cima da ficha (sem navegar nem perder o que
          foi digitado) e a embalagem criada já entra na lista do delivery. */}
      <ScreenInModal
        visible={cadastroEmbDeliveryVisible}
        screen={EmbalagemFormScreen}
        params={{
          __name: 'EmbalagemForm',
          asModal: true,
          // Bug tutorial 05: a categoria do produto é de categorias_produtos;
          // passá-la pro formulário de embalagem fazia a FK recusar o INSERT.
          defaultCategoriaId: null,
          onSavedModal: (em) => {
            setCadastroEmbDeliveryVisible(false);
            if (!em || typeof em !== 'object' || !em.id) return;
            setEmbalagensList(prev => (prev.some(e => e.id === em.id) ? prev : [...prev, em]));
            setEmbalagensDelivery(prev => (prev.some(e => e.id === em.id) ? prev : [...prev, { id: em.id, quantidade: '1' }]));
            setEmbalagemDeliveryOrigem('manual');
          },
          onCloseModal: () => setCadastroEmbDeliveryVisible(false),
        }}
        onClose={() => setCadastroEmbDeliveryVisible(false)}
      />
      <UndoToast
        visible={!!itemRemovido}
        message={itemRemovido?.mensagem}
        onUndo={desfazerRemocao}
        onTimeout={encerrarDesfazer}
      />
      </TelaComTeclado>
    </View>
  );
}

// Texto âmbar do aviso de preço (o mesmo da Entrada: #6b5208 sobre amarelo claro).
const COR_AVISO_PRECO = '#6b5208';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenX, paddingTop: spacing.md, paddingBottom: 100 },
  // Rodada 4: chip de escolha 38 de altura, ícone ao lado do texto.
  vendaChip: {
    flexDirection: 'row', alignItems: 'center',
    minHeight: compact.choiceHeight, paddingHorizontal: 12, borderRadius: 19,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
  },
  vendaChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  vendaChipText: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  vendaChipTextActive: { color: '#fff' },
  desktopRow: { flexDirection: 'row', gap: 24 },
  desktopLeftCol: { flex: 3 },
  desktopRightCol: { flex: 2, position: 'sticky', top: 80, alignSelf: 'flex-start' },
  tempoRow: { flexDirection: 'row', alignItems: 'flex-start' },

  // Table
  tableBlock: { marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.xs },
  // Rodada 5 (E05): cabeçalho claro (sem faixa verde-escura nem caixa alta)
  // e 8 de respiro lateral nas linhas.
  tableHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 4, paddingHorizontal: 8,
    borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 1,
  },
  tableHeaderText: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.textSecondary },
  tableRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44,
    paddingVertical: 4, paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  tableRowEven: { backgroundColor: colors.inputBg },
  // Celular estreito / fonte grande: nome inteiro em cima, valores embaixo à direita.
  tableRowCompacta: { paddingVertical: 8 },
  custoSobNome: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, marginTop: 2, minHeight: 22 },
  custoSobNomeTexto: { marginTop: 2 },
  tableCell: { fontSize: 13, color: colors.text, fontFamily: fontFamily.regular },
  tableCellCusto: { fontSize: 13, fontWeight: '600', color: colors.primary },
  // Tour 8 (E05): Qtd/Un/Custo com largura fixa e o nome com o resto — com
  // flex 2/1/0,8/1,2 o nome ficava estreito e quebrava ("Leite / condensado").
  colNome: { flex: 1, minWidth: 0, paddingRight: 4 },
  // Tour 16 (rodada 17): 46 → 56 (a largura do próprio campo): "0,395" cabe numa linha com fonte grande.
  // Tour desktop v6 (008): `flex: 0` vira `flex: 0 1 0%` no navegador e a
  // largura era ignorada: Qtd/Un/Custo ficavam com 0 px (sem unidade, sem custo,
  // sem cabeçalho). Largura fixa de verdade: sem crescer, sem encolher, base auto.
  colQtd: { width: 56, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  // Tour 17 (rodada 18): com fonte grande "Un" quebrava ("U/n"), "kg" vazava
  // até o custo ("kgR$ 6,49") e "R$ 444,42" ia para 2 linhas. Células de uma
  // linha (CELULA_UMA_LINHA: a fonte diminui para caber), Un mais larga e
  // respiro antes do custo.
  semEmbalagemNota: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: spacing.sm },
  semEmbalagemTexto: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.textSecondary, fontFamily: fontFamily.regular },
  colUn: { width: 28, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  colCusto: { width: 92, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', marginLeft: 2 },
  custoTexto: { flexShrink: 1, textAlign: 'right' },
  custoCelula: { flex: 1.2, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  // Rodada 19: gap entre rótulo e valor ("Total dos ingredientesR$ 453,75"
  // grudava com a fonte máxima); o rótulo quebra, o valor não.
  tableFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8,
    paddingVertical: 8, paddingHorizontal: 8,
    backgroundColor: colors.primary + '0F', borderRadius: borderRadius.sm, marginTop: spacing.xs,
  },
  tableFooterLabel: { flexShrink: 1, fontSize: 13, fontWeight: '600', color: colors.text },
  tableFooterValue: { flexShrink: 0, fontSize: 15, fontWeight: '700', color: colors.primary },

  removeBtn: { color: colors.disabled, fontSize: 16, fontWeight: '700' },
  // ✕ da receita: 32×32 + hitSlop = alvo de 44×48 (antes 32×28).
  removeTouch: { width: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.xs },
  addBtn: { backgroundColor: colors.primary, width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  addBtnText: { color: colors.textLight, fontSize: 18, fontWeight: '300' },

  // Feedback text
  feedbackText: { color: colors.success, fontSize: fonts.tiny, fontWeight: '600', marginTop: spacing.xs, fontStyle: 'italic' },

  // Custos
  custoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 4 },
  custoLabel: { flexShrink: 1, fontSize: 13, color: colors.textSecondary },
  custoValue: { fontSize: 13, color: colors.text, fontWeight: '600' },
  paraOndeTitulo: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginTop: 8, marginBottom: 2 },
  paraOndeLinha: { marginBottom: 2 },
  paraOndeTrilho: { height: 3, borderRadius: 2, backgroundColor: colors.inputBg, overflow: 'hidden' },
  custoTotal: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.xs, paddingTop: spacing.sm },
  custoTotalText: { fontSize: fonts.regular, fontWeight: '700', color: colors.primary },
  separator: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  // Rodada 5 (E07): rótulo simples (não um segundo título) dentro do cartão.
  subSectionTitle: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary, marginBottom: 6, marginTop: spacing.xs },
  validadeLinha: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  validadeRotulo: { flex: 1, fontSize: 14, lineHeight: 19, fontFamily: fontFamily.medium, color: colors.text },

  // Result grid (executive summary)
  resultGrid: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  resultItem: {
    flex: 1, alignItems: 'center',
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm,
    paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.sm,
  },
  resultLabel: { fontSize: fonts.tiny, color: colors.textSecondary, marginBottom: 2 },
  resultValue: { fontSize: fonts.medium, fontWeight: '700', color: colors.text },

  // Custos empty state
  custoEmpty: { alignItems: 'center', paddingVertical: spacing.lg },
  custoEmptyText: { fontSize: fonts.small, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },

  // Preço Sugerido highlight
  precoSugeridoBox: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.primary + '15', borderWidth: 1.5, borderColor: colors.primary,
    borderRadius: borderRadius.sm, padding: spacing.sm + 2, marginBottom: spacing.sm,
  },
  precoSugeridoLabel: { fontSize: fonts.small, color: colors.primary, fontWeight: '700' },
  precoSugeridoValor: { fontSize: fonts.medium, color: colors.primary, fontWeight: '800' },
  aiSuggestBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: colors.primary + '12',
    borderWidth: 1, borderColor: colors.primary + '40',
    borderRadius: borderRadius.md,
    paddingVertical: 10, paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  aiSuggestText: {
    fontSize: fonts.small, color: colors.primary,
    fontFamily: fontFamily.bold, fontWeight: '700',
  },
  aiSuggestEmoji: { fontSize: fonts.small },

  // Resultado em uma frase (topo do formulário)
  resultadoBloco: { marginTop: spacing.xs },
  resultadoLinha: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    backgroundColor: colors.primary + '0F', borderRadius: 10, paddingHorizontal: 12, minHeight: 44,
  },
  resultadoRotulo: { flexShrink: 1, fontSize: 13, color: colors.text, fontFamily: fontFamily.regular },
  resultadoValor: { fontSize: 18, fontFamily: fontFamily.bold, fontWeight: '700' },
  resultadoDica: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  resultadoLink: { color: colors.primary, fontFamily: fontFamily.semiBold, fontWeight: '600', textDecorationLine: 'underline' },
  detalhesToggle: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    alignSelf: 'flex-start', minHeight: 36, marginTop: 2,
  },
  detalhesToggleText: { fontSize: 13, color: colors.primary, fontFamily: fontFamily.medium },
  detalhesBloco: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.xs },

  // Preço hint
  precoConferir: { backgroundColor: '#FFF6D6', borderRadius: borderRadius.sm, borderWidth: 1, borderColor: '#E9C46A', padding: spacing.sm, marginTop: -spacing.xs, marginBottom: spacing.sm },
  precoConferirT: { flex: 1, fontSize: fonts.small, lineHeight: 19, color: COR_AVISO_PRECO, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  precoConferirBtn: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: borderRadius.sm, backgroundColor: COR_AVISO_PRECO, alignItems: 'center', justifyContent: 'center' },
  precoConferirBtnSec: { backgroundColor: '#fff', borderWidth: 1, borderColor: COR_AVISO_PRECO },
  precoConferirBtnT: { color: '#fff', fontFamily: fontFamily.bold, fontWeight: '700', fontSize: fonts.small },
  precoModalBtnSec: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.sm, paddingVertical: spacing.sm + 2, width: '100%' },
  precoModalBtnSecT: { color: colors.text, fontFamily: fontFamily.semiBold, fontWeight: '600', fontSize: fonts.regular },
  precoHint: { fontSize: fonts.tiny, color: colors.textSecondary, fontStyle: 'italic', marginTop: -spacing.xs, marginBottom: spacing.xs },

  // Collapsible sections
  collapsibleBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: borderRadius.sm,
    padding: spacing.sm + 4, marginTop: spacing.md,
    borderWidth: 1, borderColor: colors.border,
    elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 1,
  },
  collapsibleIcon: { fontSize: 12, color: colors.primary, marginRight: spacing.sm, width: 16 },
  collapsibleText: { fontSize: compact.sectionTitle, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text, flex: 1 },
  collapsibleOpcional: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, fontWeight: '400', color: colors.textSecondary },

  // Conservação
  conservBlock: { marginTop: spacing.sm },
  // Passada final web 1.0.1 (print 024): no navegador o adjustsFontSizeToFit
  // não encolhe e os chips cortavam ("Congela..."). Cada chip tem a largura do
  // texto e o que não cabe desce para a linha de baixo.
  conservChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  conservChip: {
    flexGrow: 1, flexShrink: 0, flexBasis: 'auto', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    height: 34, paddingHorizontal: 6, backgroundColor: colors.inputBg, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  conservFieldsTitulo: { fontSize: 12, fontFamily: fontFamily.semiBold, color: colors.textSecondary, marginBottom: 4 },
  conservToggle: {
    flexDirection: 'row', alignItems: 'center',
    minHeight: 40, paddingVertical: 6, paddingHorizontal: spacing.sm,
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  conservToggleAtivo: { backgroundColor: colors.primary + '15', borderColor: colors.primary },
  conservLabel: { flexShrink: 1, fontSize: 13, fontFamily: fontFamily.medium, color: colors.text, fontWeight: '500' },
  conservLabelAtivo: { color: colors.primary },
  conservCheck: { fontSize: 18, color: colors.primary, fontWeight: '700', width: 24, textAlign: 'center' },
  conservCheckbox: {
    width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.inputBg, alignItems: 'center', justifyContent: 'center',
  },
  conservCheckboxAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  conservFields: { flexDirection: 'row', gap: spacing.sm },

  // Category picker
  pickerContainer: { marginBottom: spacing.md },
  pickerLabel: { fontSize: fonts.small, color: colors.textSecondary, marginBottom: spacing.xs, fontWeight: '600' },
  pickerSelector: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, paddingHorizontal: 12, minHeight: compact.inputHeight,
  },
  pickerText: { fontSize: compact.inputFont, color: colors.text },
  pickerPlaceholder: { color: colors.disabled },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: spacing.sm },
  modalContent: { backgroundColor: '#fff', borderRadius: borderRadius.md, padding: spacing.lg, width: '100%', maxWidth: 600, maxHeight: '90%' },
  modalTitle: { fontSize: fonts.large, fontWeight: '700', color: colors.text, marginBottom: spacing.md, textAlign: 'center' },
  modalLabel: { fontSize: fonts.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs, marginTop: spacing.sm },
  modalInput: {
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, padding: spacing.sm + 2, fontSize: fonts.regular, color: colors.text,
  },
  catOption: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.border, borderRadius: borderRadius.sm,
  },
  catOptionAtivo: { backgroundColor: colors.primary + '15' },
  catOptionDot: { width: 8, height: 8, borderRadius: 4, marginRight: spacing.sm },
  catOptionText: { fontSize: fonts.regular, color: colors.text, flex: 1 },
  catOptionTextAtivo: { color: colors.primary, fontWeight: '700' },
  novaCatBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: spacing.sm + 4, marginTop: spacing.md,
    borderWidth: 1, borderColor: colors.primary, borderStyle: 'dashed',
    borderRadius: borderRadius.sm, backgroundColor: colors.primary + '08',
  },
  novaCatBtnText: { fontSize: fonts.regular, fontWeight: '600', color: colors.primary },
  limparBtn: { alignItems: 'center', paddingVertical: spacing.sm, marginTop: spacing.xs },
  limparBtnText: { fontSize: fonts.small, color: colors.error, fontWeight: '600' },
  modalActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.lg, gap: spacing.sm },
  modalCancelBtn: { flex: 1, padding: spacing.sm + 2, borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  modalCancelText: { color: colors.textSecondary, fontWeight: '600', fontSize: fonts.regular },
  modalSaveBtn: { flex: 1, padding: spacing.sm + 2, borderRadius: borderRadius.sm, backgroundColor: colors.primary, alignItems: 'center' },
  modalSaveText: { color: colors.textLight, fontWeight: '700', fontSize: fonts.regular },

  // Inline quantity input (editable in table row)
  inlineQtyInput: {
    width: 56,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
    backgroundColor: colors.primary + '08',
    borderWidth: 1,
    borderColor: colors.primary + '30',
    borderRadius: 6,
    // Android: altura baixa + padding vertical padrão cortava o número.
    minHeight: 36,
    paddingVertical: 0,
    paddingHorizontal: 4,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },

  // Autocomplete search input row
  searchAddInput: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    marginTop: spacing.sm,
  },

  // Autocomplete dropdown
  dropdownContainer: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    backgroundColor: '#fff',
    maxHeight: 230,
    marginTop: 2,
    ...Platform.select({
      web: { boxShadow: '0 4px 12px rgba(0,0,0,0.1)' },
      default: { elevation: 4 },
    }),
  },
  dropdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  dropdownItemName: {
    fontSize: 13,
    color: colors.text,
    fontWeight: '500',
    flex: 1,
  },
  dropdownItemDetail: {
    fontSize: 11,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
  },
  createNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.primary + '06',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  createNewBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
    marginLeft: 6,
  },

  // Auto-save status bar
  autoSaveBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  autoSaveText: {
    fontSize: fonts.tiny, fontFamily: fontFamily.medium, fontWeight: '500',
    color: colors.textSecondary,
  },

  // Sticky footer (botão salvar - só para novo)
  stickyFooter: {
    backgroundColor: '#fff',
    borderTopWidth: 1, borderTopColor: colors.border,
    paddingHorizontal: layout.screenX, paddingVertical: spacing.sm + 2,
    paddingBottom: spacing.md,
  },
  btnSave: {
    backgroundColor: colors.primary, padding: spacing.md,
    borderRadius: borderRadius.sm, alignItems: 'center',
  },
  btnSaveText: { color: colors.textLight, fontWeight: '700', fontSize: fonts.regular },

  // Delete product
  // Tour v6 (229): mesma pílula do Duplicar/Excluir do ingrediente (ícone ao lado do texto).
  deleteProductBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderWidth: 1, borderColor: colors.error + '40',
    minHeight: compact.buttonSecondaryHeight, paddingHorizontal: 12, borderRadius: compact.radius,
    marginTop: spacing.xs, marginBottom: spacing.md,
  },
  deleteProductText: { color: colors.error, fontFamily: fontFamily.semiBold, fontWeight: '600', fontSize: compact.buttonSecondaryFont },

  // Costs summary card (prominent)
  costsSummaryCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.md, marginTop: spacing.md,
    borderWidth: 1.5, borderColor: colors.primary + '25',
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 2,
  },
  costsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm },
  costsTitle: { fontSize: fonts.body, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text, flex: 1 },
  costsGrid: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm },
  costsItem: { flex: 1, alignItems: 'center', backgroundColor: colors.inputBg, borderRadius: borderRadius.sm, paddingVertical: 6 },
  costsItemLabel: { fontSize: 11, fontFamily: fontFamily.medium, color: colors.textSecondary, marginBottom: 2 },
  costsItemValue: { fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  costsBreakdown: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' },
  costsChartWrap: { marginTop: spacing.sm, paddingHorizontal: 2 },
  costsBreakdownItem: { fontSize: 12, fontFamily: fontFamily.regular, color: colors.textSecondary },
  costsBreakdownSep: { marginHorizontal: 4, color: colors.disabled, fontSize: 12 },
  // Sessão 26 — CTA para abrir Simulador com contexto
  simuladorBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginTop: spacing.sm, paddingVertical: 8,
    // Tour 8 (E04): era coral (parecia aviso de erro); botão neutro do app.
    backgroundColor: colors.surface, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  simuladorBtnText: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.primary,
  },

  // Edit footer with save+back
  editFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border,
    gap: spacing.sm,
  },
  saveBackBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.primary, minHeight: compact.buttonHeight, paddingHorizontal: 20,
    borderRadius: compact.radius, justifyContent: 'center',
  },
  saveBackBtnText: { fontSize: compact.buttonFont, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff' },

  searchInput: {
    flex: 1, fontSize: fonts.regular, color: colors.text,
    paddingVertical: spacing.sm, paddingHorizontal: 0,
  },

  listEmpty: {
    fontSize: fonts.small, color: colors.disabled, textAlign: 'center',
    paddingVertical: spacing.md, fontStyle: 'italic',
  },

  // Modal campos incompletos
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

  // Histórico de preço
  historicoBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, minHeight: 100, paddingBottom: 4, backgroundColor: colors.background, borderRadius: borderRadius.sm, padding: spacing.sm },
  historicoBarWrapper: { alignItems: 'center', flex: 1, maxWidth: 64 },
  historicoBar: { width: '70%', maxWidth: 28, borderRadius: 4, minHeight: 8 },
  historicoBarPrice: { fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 4, textAlign: 'center' },
  historicoBarDate: { fontSize: 11, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 3 },
});
