/**
 * EntityCreateModal — Sessão 28.9 (rev. 2)
 *
 * Modal popup unificado para CRIAR ou EDITAR Produto OU Preparo.
 * Substitui a navegação para tela cheia em ambos os fluxos.
 *
 * UX inspirado no modal de combos:
 *  - 2 colunas no desktop, scroll vertical no mobile
 *  - Coluna esquerda: nome, categoria, "como vende" (produto) / rendimento (preparo),
 *    preço, lista de itens já adicionados
 *  - Coluna direita: SearchBar + chips de filtro + categorias COLAPSÁVEIS
 *  - Adicionar item = um toque na linha (com badge tipo)
 *
 * Props:
 *   visible:    bool
 *   mode:       'produto' | 'preparo'
 *   editId:     number | null  (null = criar, número = editar)
 *   onClose:    () => void
 *   onSaved:    (id) => void   (após save bem-sucedido)
 *   navigation: do React Navigation (não usado nesta rev., mantido pra compat)
 *   defaultCategoriaId: number | null
 */

import React, { useCallback, useEffect, useLayoutEffect, useState, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Modal, TextInput, Platform, Switch, Alert, ActivityIndicator, Keyboard } from 'react-native';
import { refTituloWeb } from '../utils/tituloWeb';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import usePushPermissions from '../hooks/usePushPermissions';
// Sessão 28.29: styles extraídos pra arquivo dedicado (eram 611 linhas inline)
import { entityCreateModalStyles as styles, COR_AVISO_PRECO } from './styles/entityCreateModal.styles';
import { hitSlopPara } from '../utils/alvoToque';
import { alternarExibicaoUnidade, unidadesDoChip } from '../utils/unidadeItemReceita';
import Icon from './Icon';
import { paraOndeVaiPreco } from '../utils/paraOndeVaiPreco';
import UndoToast from './UndoToast';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import PreciDica from './preci/PreciDica';
import PreciSemConexao from './preci/PreciSemConexao';
import { falaFormProduto, falaFormReceitaBase } from './preci/formularios';
import Skeleton from './Skeleton';
import { useNavigation } from '@react-navigation/native';
import { getDatabase } from '../database/database';
import { aplicarCustosPreparos } from '../services/cascadeRecalc';
import { rowsOrThrow } from '../database/dbResult';
import InputField from './InputField';
import SearchBar from './SearchBar';
import EmptyState from './EmptyState';
import { colors, spacing, fonts, fontFamily, borderRadius, compact } from '../utils/theme';
import { corDaCategoria, COR_SEM_CATEGORIA } from '../utils/corCategoria';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  formatCurrency, formatPercent, formatPercentBR,
  calcMarkup, calcPrecoSugerido, buildPricingConfig,
  calcCustoIngrediente, calcCustoPreparo, calcCustoEmbalagem,
  calcCMVPercentual, calcMargem,
  safeNum, getTipoUnidade, parseDecimalBROrZero, parseQuantidadeBROrZero, parseMoneyBROrZero, aceitarDigitacaoDinheiro, aceitarDigitacaoInteiro, aceitarDigitacaoQuantidade,
  calcCustoPorKgPreparo, calcCustoListaPreparo,
} from '../utils/calculations';
import { calcLucroVendaConfig, arredondarPrecoSugerido } from '../utils/breakeven';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
// Área 4 (Preparos) — toast de confirmação ao salvar preparo via modal
import { showToast } from '../utils/toastBus';
import { resolverPrecoAoSalvar, avisoPrecoAoSalvar } from '../utils/precoAoSalvar';
import { avaliarPrecoDaFicha, textoPrecoForaDoNormal } from '../utils/precoFichaPlausivel';
import { DURACAO_DESFAZER_MS } from '../utils/desfazerExclusao';
import { margemDoProduto, classificarMargem } from '../utils/margemMeta';
// Sessão 28.71: cascata empilhada — insumo/embalagem abrem como modal
// empilhado (igual o nested preparo), reaproveitando os formulários completos
// via shim ScreenInModal em vez de navegar pra tela cheia.
import ScreenInModal from './ScreenInModal';
import SomenteLeituraFaixa from './SomenteLeituraFaixa';
import { exigirEscrita } from '../utils/somenteLeitura';
import { PROPS_ARRASTE_ROLA_PAGINA, estiloQtdSemQuebra } from './CampoNumero';
import { defaultQtyForUnidade, stepForUnidade, somarQtd, formatQtdBR } from '../utils/itemQuantityDefaults';
import { categoriaFilhoDefault, resolveCategoriaId } from '../utils/categoriaValida';
import MateriaPrimaFormScreen from '../screens/MateriaPrimaFormScreen';
import EmbalagemFormScreen from '../screens/EmbalagemFormScreen';
// Design embalagem-delivery-no-produto (2026-09-09)
import { custoDelivery, embalagensDeliveryDoProduto, normalizarEmbalagensDelivery } from '../utils/deliveryAdapter';
import TecladoNoModal, { TOQUES_COM_TECLADO } from './TecladoNoModal';
import TrocaUnidadeModal from './TrocaUnidadeModal';
import { fatorTrocaUnidade, converterUsosDoPreparo, contarReceitasDoPreparo, trocaPrecisaAviso, mensagemTrocaFamilia, unidadeCanonica } from '../utils/conversaoUnidadeUso';
import { composicaoMudou, itensDoSnapshot } from '../utils/composicaoMudou';
import { inserirVarios } from '../database/inserirVarios';
import useSegmentoDaConta from '../hooks/useSegmentoDaConta';
import { exemploDoCadastro } from '../utils/exemplosCadastro';
import usePulsoSucesso, { PressableAnimado } from '../hooks/usePulsoSucesso';
import { nadaMudouNoFormulario } from '../utils/salvarSemMudanca';

// Qtd da embalagem de delivery (tour 16, rodada 17: estilo fixo para o ajuste sem quebra de linha).
const ESTILO_QTD_DELIVERY = {
  width: 56, textAlign: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  borderRadius: borderRadius.sm, paddingVertical: 6, paddingHorizontal: 4, fontSize: 14, color: colors.text,
};

// Embalagens de delivery guardadas num rascunho. Rascunho da versão de UMA
// embalagem (embalagemDeliveryId/Nome/Qtd) ainda pode estar no AsyncStorage.
function embalagensDeliveryDoDraft(d) {
  if (Array.isArray(d?.embalagensDelivery)) return d.embalagensDelivery;
  if (d?.embalagemDeliveryId) {
    return [{ id: d.embalagemDeliveryId, nome: d.embalagemDeliveryNome || null, quantidade: d.embalagemDeliveryQtd || '1' }];
  }
  return [];
}

function parseInputValue(raw) {
  // Sessão 28.x: usa parseDecimalBROrZero (de calculations) que entende
  // separador de milhar PT-BR ("1.500,00" → 1500). O replace(',', '.') único
  // anterior quebrava esses valores ("1.500,00" virava 1.5). Mantém o contrato
  // "número válido ou 0" — NUNCA retorna NaN (parseDecimalBR puro retornaria).
  // Quantidades e rendimentos: "1.000" = mil (antes virava 1). Preço de venda
  // usa parseMoneyBROrZero direto (ver precoVendaNum).
  return parseQuantidadeBROrZero(raw);
}

// Sessão 28.13: BUG fix — antes embalagem retornava 'un' SEMPRE (ignorando a unidade real)
// e insumos ficavam minúsculos ('ml', 'l') quebrando matching com VALID_UNITS=['g','kg','mL','L','un'].
/**
 * Tour 11 (G01b): unidade menor para mostrar ("kg" → "g", "L" → "mL") quando
 * a quantidade é menor que 1. `jaMarcado`: o item já está sendo mostrado na
 * unidade menor (continua assim mesmo passando de 1000 g, para não pular de
 * unidade enquanto a pessoa digita).
 */
function subUnidadeExibicao(unidade, qtd, jaMarcado = false) {
  const sub = unidade === 'kg' ? 'g' : unidade === 'L' ? 'mL' : null;
  if (!sub) return null;
  if (jaMarcado) return sub;
  const q = Number(qtd) || 0;
  return q > 0 && q < 1 ? sub : null;
}

function shortUnidade(rawUnidade, tipo) {
  const raw = String(rawUnidade || '').trim();
  // Match exato pra preservar caixa correta (mL ≠ ml, L ≠ l)
  if (raw === 'g' || raw === 'kg' || raw === 'mL' || raw === 'L' || raw === 'un') return raw;
  const u = raw.toLowerCase();
  if (u === 'g') return 'g';
  if (u === 'kg' || u.includes('quilo')) return 'kg';
  if (u === 'ml' || u.includes('mili')) return 'mL';
  if (u === 'l' || u.includes('litro')) return 'L';
  if (u === 'un' || u.includes('unid')) return 'un';
  if (u.includes('grama')) return 'g';
  // Sessão 28.36: unidades específicas de embalagem (UNIDADES_EMBALAGEM tem
  // 'Unidades', 'Metros', 'Rolos'). Antes caía no fallback e mostrava o
  // valor cru ('Metros'), que ficava feio no row do item.
  if (u === 'metros' || u === 'metro' || u === 'm') return 'm';
  if (u === 'rolos' || u === 'rolo') return 'rolo';
  if (u === 'unidades' || u === 'unidade') return 'un';
  return raw || 'un';
}

// Fix walkthrough #1 — "item adicionado com quantidade 1 g" (custo R$ 0,01
// ilegível) + stepper andando de 1 em 1 g. g/ml usam passo/padrão maior (100
// pra quantidade inicial, 10 pro stepper); un/kg/L continuam em 1 (fazem
// sentido em unidades inteiras ou já são a unidade "grande").
// 14/10/2026: regras movidas pra src/utils/itemQuantityDefaults.js (fonte
// única com ProdutoFormScreen); kg/L agora começam em 0,1 (= 100 g/mL).

const TIPO_BADGE = {
  preparo:       { label: 'Receita base',    color: '#7c3aed' },
  materia_prima: { label: 'Ingrediente',     color: '#0891b2' },
  embalagem:     { label: 'Embalagem',  color: '#ea580c' },
};


const TIPO_VENDA_MAP_TO_DB = { unidade: 'por_unidade', kg: 'por_kg', litro: 'por_litro' };
const TIPO_VENDA_MAP_FROM_DB = (db) => {
  if (db === 'por_kg' || db === 'kg') return 'kg';
  if (db === 'por_litro' || db === 'L' || db === 'litro') return 'litro';
  return 'unidade';
};

export default function EntityCreateModal({
  visible,
  mode,
  editId = null,
  onClose,
  onSaved,
  defaultCategoriaId = null,
  // Sessão 28.52: quando o modal é aberto como nested (ex.: preparo dentro
  // de produto), o pai passa seu próprio estado aqui. Usado pra preservar o
  // produto pai quando user fizer cascata "+ Insumo" / "+ Embalagem" de
  // dentro do nested preparo. Antes: produto pai era perdido nessa cascata.
  parentEntity = null,
  // Bug A fix — callback opcional pra excluir a entidade direto do modal
  // (modo edição). Se passado, exibe botão "Excluir" no footer. A tela mãe
  // é quem decide como confirmar / cascade / usar undo toast.
  onRequestDelete,
  // Rodada 3 (17/12/2026): nome que já vem preenchido ao criar (receita base
  // que a Entrada reconheceu: "Massa de brigadeiro").
  nomeInicial = null,
  // Tour 6 (B05): receita base que a IA montou na Entrada: [{ materiaPrimaId,
  // quantidade }] (quantidade na unidade do ingrediente) e o rendimento em g.
  itensIniciais = null,
  rendimentoInicial = null,
  // Rodada 3: "Montar com IA" no novo produto (abre a Entrada com o nome digitado).
  onMontarComIA = null,
}) {
  const { isDesktop, isMobile } = useResponsiveLayout();
  // Rodapé acima da barra de gestos do Android (Modal é de ponta a ponta).
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const isProduto = mode === 'produto';
  // R1 — pedido de permissão de push em "earned moment" (após 1º produto salvo).
  const { convidarDepois } = usePushPermissions();
  const isEditing = !!editId;
  // Tour desktop v6 (019): "Novo produto" abria já rolado (herdava a rolagem
  // do modal anterior, quando reaberto durante a animação de saída). Sempre
  // abre no topo. (Não reage ao editId: o produto novo ganha id ao salvar e a
  // tela não deve pular para o topo nessa hora.)
  const corpoRef = useRef(null);
  useEffect(() => {
    setTrocaPreco(null);
    if (!visible) return undefined;
    const topo = () => { try { corpoRef.current?.scrollTo?.({ y: 0, animated: false }); } catch (_) { /* sem rolagem */ } };
    topo();
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(topo) : null;
    const t = setTimeout(topo, 60);
    return () => { if (raf != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf); clearTimeout(t); };
  }, [visible, mode]);
  // Tour desktop v6 (014): no computador, ao rolar o formulário a metade da
  // direita (Adicionar) ficava vazia. Ela acompanha a rolagem (sticky) com a
  // altura do corpo, rolando por dentro quando a lista é longa.
  const [alturaCorpo, setAlturaCorpo] = useState(0);

  // Form state
  const [nome, setNome] = useState('');
  const [categoriaId, setCategoriaId] = useState(defaultCategoriaId);
  const [precoVenda, setPrecoVenda] = useState('');
  // Web re-check v3 (01): preço fora do normal (10× acima/abaixo do certo)
  // pede confirmação aqui também, como na ficha (utils/precoFichaPlausivel).
  const [precoGravadoModal, setPrecoGravadoModal] = useState(null);
  const [precoConfirmadoModal, setPrecoConfirmadoModal] = useState(null);
  const precoModalRef = useRef(null);
  // Tour desktop v6 (015): "Usar sugerido" trocava o preço calado. Agora um
  // aviso curto "Preço trocado para R$ X" com Desfazer (volta o valor anterior).
  const [trocaPreco, setTrocaPreco] = useState(null);
  // Estável: o UndoToast reinicia o tempo quando onTimeout muda.
  const fimTrocaPreco = useCallback(() => setTrocaPreco(null), []);
  // margem_lucro_produto do produto em edição (só leitura aqui; o campo fica
  // na ficha completa). 0/vazio = margem do Financeiro (utils/margemMeta.js).
  const [margemProdutoSalva, setMargemProdutoSalva] = useState(null);
  // Produto-specific
  const [tipoVenda, setTipoVenda] = useState('unidade'); // 'unidade' | 'kg' | 'litro'
  const [rendimentoUnidades, setRendimentoUnidades] = useState('1');
  const [rendimentoTotalProd, setRendimentoTotalProd] = useState('');
  // Preparo-specific
  const [rendimentoTotalPrep, setRendimentoTotalPrep] = useState('');
  // Tour 11 (G02d): borda de erro no campo de rendimento da receita base.
  const [erroRendimentoPrep, setErroRendimentoPrep] = useState(false);
  // Tour desktop v6 (044): receita base sem nome mostrava só uma faixa no
  // rodapé; agora igual ao ingrediente (campo em vermelho + Precí 'atencao'
  // dizendo tudo o que falta de uma vez).
  const [erroNomePrep, setErroNomePrep] = useState(false);
  const rendePrepRef = useRef(null);
  const [unidadeMedidaPrep, setUnidadeMedidaPrep] = useState('g');
  // Tour v6 (Frente A, item 1): este modal é o ÚNICO editor de receita base
  // (a tela cheia PreparoForm agora só o abre). Por isso a ficha técnica
  // (modo de preparo, validade, como guardar) e a troca de unidade com
  // conversão dos usos vieram para cá.
  const FICHA_PREP_VAZIA = { modo_preparo: '', observacoes: '', validade_dias: '', temp_congelado: '', tempo_congelado: '', temp_refrigerado: '', tempo_refrigerado: '', temp_ambiente: '', tempo_ambiente: '' };
  const [fichaPrep, setFichaPrep] = useState(FICHA_PREP_VAZIA);
  const [fichaPrepAberta, setFichaPrepAberta] = useState(false);
  const unidadeSalvaPrepRef = useRef(null);
  const [avisoTrocaPrep, setAvisoTrocaPrep] = useState(null); // { unidade, mensagem }
  const segmentoConta = useSegmentoDaConta(!!visible);
  // Itens
  const [itens, setItens] = useState([]);
  // Design embalagem-delivery-no-produto (2026-09-09) — seção "Delivery" do produto.
  // deliveryOn=false grava sem embalagem de delivery. embalagemDeliveryOrigem
  // controla o chip "Padrão da categoria" vs "Personalizada" (some quando o
  // usuário troca manualmente — não sobrescreve mais a escolha dele).
  // 2026-10: o produto leva VÁRIAS embalagens no delivery (marmita + sacola +
  // talher) — lista de { id, nome, quantidade } em vez de uma só.
  const [deliveryOn, setDeliveryOn] = useState(true);
  const [embalagensDelivery, setEmbalagensDelivery] = useState([]);
  const [embalagemDeliveryOrigem, setEmbalagemDeliveryOrigem] = useState('padrao'); // 'padrao' | 'manual'
  const [contaTemDeliveryAtivo, setContaTemDeliveryAtivo] = useState(false);
  const [embDeliveryPickerVisible, setEmbDeliveryPickerVisible] = useState(false);
  const [embDeliveryPickerBusca, setEmbDeliveryPickerBusca] = useState('');
  // Fix walkthrough #1 — foco automático no input de quantidade do item recém
  // adicionado (com texto selecionado via selecionarTudoAoFocarProps). Mapa de refs
  // por chave `${tipo}-${id}` + a chave do último item adicionado (dispara o
  // foco num useEffect após o novo row montar).
  const itemQtyRefs = useRef({});
  const [lastAddedItemKey, setLastAddedItemKey] = useState(null);
  useEffect(() => {
    if (!lastAddedItemKey) return;
    const el = itemQtyRefs.current[lastAddedItemKey];
    if (el && typeof el.focus === 'function') {
      try { el.focus(); } catch (_) {}
    }
    setLastAddedItemKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastAddedItemKey, itens]);

  // Snapshot dos valores no momento em que o form foi montado/carregado.
  // Usado pra dirty check inteligente — só pergunta "descartar mudanças?" se
  // o valor ATUAL diferir do snapshot inicial (não só "algum campo preenchido").
  // Reverter um campo ao valor original NÃO conta como dirty.
  const initialSnapshotRef = useRef(null);
  // Flag pra ignorar o primeiro render após carregar (evita race onde
  // setState async ainda não refletiu no snapshot).
  const snapshotReadyRef = useRef(false);
  // Incrementa a cada abertura/fechamento/troca de editId. loadForEdit compara
  // com o valor capturado no início e descarta o resultado se o modal já foi
  // reaberto pra outra entidade (load de A não pode sobrescrever o form de B).
  const loadSeqRef = useRef(0);

  // Categoria picker
  const [categorias, setCategorias] = useState([]);
  const [showCatPicker, setShowCatPicker] = useState(false);
  const [novaCatNome, setNovaCatNome] = useState('');
  const [novaCatMode, setNovaCatMode] = useState(false);
  // Bug B fix — edição/exclusão de categoria custom DENTRO do picker.
  // editingCat: { id, nome } | null  → quando setado, mostra input pra renomear
  // confirmDeleteCat: { id, nome, count } | null  → confirmação com cascade
  const [editingCat, setEditingCat] = useState(null);
  const [editingCatNome, setEditingCatNome] = useState('');
  const [confirmDeleteCat, setConfirmDeleteCat] = useState(null);

  // Picker
  const [allMaterias, setAllMaterias] = useState([]);
  const [allPreparos, setAllPreparos] = useState([]);
  const [allEmbalagens, setAllEmbalagens] = useState([]);
  const [busca, setBusca] = useState('');
  const [filtroTipo, setFiltroTipo] = useState(null);
  const [catExpanded, setCatExpanded] = useState({
    preparo: false,
    materia_prima: false,
    embalagem: false,
  });
  const toggleCat = (k) => setCatExpanded(p => ({ ...p, [k]: !p[k] }));

  // Sessão 28.9 — quando usuário seleciona um filtro específico (Preparos/Insumos/Embalagens),
  // expande automaticamente a categoria correspondente. Filtro "Tudo" mantém tudo recolhido.
  useEffect(() => {
    if (!filtroTipo) return; // "Tudo" — não força nada
    setCatExpanded(p => ({ ...p, [filtroTipo]: true }));
  }, [filtroTipo]);

  // Sessão 28.38 BUG FIX: pré-seleciona embalagem padrão da categoria
  // (configurada via "Definir como padrão para [categoria]" em EmbalagemForm).
  // Antes: feature existia em getEmbalagemPadrao() mas EntityCreateModal nunca
  // chamava. Agora: ao trocar categoria em produto NOVO (não edição), busca
  // a embalagem padrão da categoria + canal balcão e adiciona aos itens
  // se ainda não estiver lá.
  useEffect(() => {
    if (!visible || !isProduto || isEditing || !categoriaId) return;
    let cancelled = false;
    (async () => {
      try {
        const { getEmbalagemPadrao } = await import('../services/embalagemPadrao');
        const db = await getDatabase();
        const embalagemId = await getEmbalagemPadrao(db, categoriaId, 'balcao');
        if (cancelled || !embalagemId) return;
        // Já tem essa embalagem nos itens? Não duplica.
        if (itens.some(i => i.tipo === 'embalagem' && i.id === embalagemId)) return;
        // Busca info da embalagem pra montar o item
        const embRow = await db.getFirstAsync(
          'SELECT id, nome, preco_unitario, unidade_medida FROM embalagens WHERE id = ?',
          [embalagemId]
        );
        if (cancelled || !embRow) return;
        const novoItem = {
          tipo: 'embalagem',
          id: embRow.id,
          nome: embRow.nome,
          quantidade: 1,
          custoUnit: safeNum(embRow.preco_unitario),
          unidade: embRow.unidade_medida || 'un',
          fromPadrao: true,
        };
        setItens(prev => [...prev, novoItem]);
      } catch (e) { /* silencioso — feature opcional */ }
    })();
    return () => { cancelled = true; };
  }, [visible, isProduto, isEditing, categoriaId]);

  // Design embalagem-delivery-no-produto (2026-09-09) — mesmo padrão do efeito
  // acima, mas pro canal delivery: ao trocar categoria em produto NOVO com
  // "Vende no delivery?" ligado, pré-preenche a embalagem padrão de delivery
  // da categoria — SÓ se o usuário ainda não escolheu manualmente (chip
  // "Personalizada"). Espelha getEmbalagemPadrao(db, categoriaId, 'delivery').
  useEffect(() => {
    if (!visible || !isProduto || isEditing || !categoriaId || !deliveryOn) return;
    if (embalagemDeliveryOrigem === 'manual') return;
    let cancelled = false;
    (async () => {
      try {
        const { getEmbalagemPadrao } = await import('../services/embalagemPadrao');
        const db = await getDatabase();
        const embalagemId = await getEmbalagemPadrao(db, categoriaId, 'delivery');
        if (cancelled) return;
        if (!embalagemId) { setEmbalagensDelivery([]); return; }
        const embRow = await db.getFirstAsync(
          'SELECT id, nome, preco_unitario FROM embalagens WHERE id = ?',
          [embalagemId]
        );
        if (cancelled || !embRow) return;
        setEmbalagensDelivery(prev => {
          const qtdAtual = prev[0]?.quantidade;
          return [{ id: embRow.id, nome: embRow.nome, quantidade: (qtdAtual && parseDecimalBROrZero(qtdAtual) > 0) ? qtdAtual : '1' }];
        });
      } catch (e) { /* silencioso — feature opcional */ }
    })();
    return () => { cancelled = true; };
  }, [visible, isProduto, isEditing, categoriaId, deliveryOn, embalagemDeliveryOrigem]);

  const [saving, setSaving] = useState(false);
  // Guard síncrono: `saving` (state) só desabilita o botão no próximo render —
  // toque duplo antes disso rodava duas regravações em paralelo (as duas liam
  // os mesmos ids antigos → composição dobrada na edição).
  const salvandoRef = useRef(false);
  // Rodada UX 1.0.1: pulso "✓ Salvo" antes de fechar (salvandoRef segue true).
  const pulso = usePulsoSucesso();
  // true enquanto a carga da edição não terminou bem (ver loadForEdit): itens
  // vazios por ERRO de leitura não podem virar "composição vazia" no salvar.
  const cargaEdicaoFalhouRef = useRef(false);
  const [erro, setErro] = useState(null);
  // Tour 7 (G05): com o teclado aberto o resultado da busca fica escondido e
  // o toque "no resultado" caía no Salvar do rodapé — a receita base era
  // gravada sem ingrediente. No celular o rodapé some enquanto o teclado está
  // aberto (o voltar do Android só fecha o teclado), e receita base sem
  // ingrediente pede um segundo toque em Salvar.
  const [tecladoAberto, setTecladoAberto] = useState(false);
  const confirmouSemItensRef = useRef(false);
  useEffect(() => {
    if (Platform.OS === 'web' || !visible) { setTecladoAberto(false); return undefined; }
    const a = Keyboard.addListener('keyboardDidShow', () => setTecladoAberto(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setTecladoAberto(false));
    return () => { a.remove(); b.remove(); };
  }, [visible]);
  useEffect(() => { confirmouSemItensRef.current = false; }, [visible, itens.length]);
  // Verificação final web: apagar o preço (ou digitar 0) de um produto que já
  // tinha preço gravava "sem preço" sem perguntar. Agora o 1º Salvar pergunta.
  const confirmouSemPrecoRef = useRef(false);
  useEffect(() => { confirmouSemPrecoRef.current = false; }, [visible, precoVenda]);
  // Tour 8 (G09): o aviso "está sem ingredientes" ficava na tela depois de
  // adicionar o ingrediente. Com itens, o aviso de lista vazia some.
  useEffect(() => {
    if (itens.length > 0) setErro((e) => (e && /sem ingredientes|pelo menos um item/i.test(e) ? null : e));
  }, [itens.length]);
  const [loading, setLoading] = useState(false);
  // Tour v8 re-check (GRAVE 3): o registro (produto/receita base) não veio
  // (sem internet). Antes ficava o formulário vazio com o erro no rodapé;
  // agora a Precí com "Tentar de novo" no lugar do form e o Salvar desligado.
  const [cargaRegistroFalhou, setCargaRegistroFalhou] = useState(false);
  // Tour 10 (B04b): "Criar como receita base" abre com os ingredientes da IA,
  // que chegam depois de uma leitura; até lá a folha mostrava rende 0 e
  // "Sem ingredientes" como se tivesse vindo vazia.
  const [preenchendo, setPreenchendo] = useState(false);

  // Sessão 28.38: cascata de popups — produto pode abrir modal de preparo
  // empilhado em cima sem fechar nem perder estado.
  const [nestedPreparoVisible, setNestedPreparoVisible] = useState(false);
  // Sessão 28.71: cascata empilhada pra insumo/embalagem — abrem os formulários
  // completos DENTRO de um Modal por cima deste, sem navegar nem perder o draft.
  // Funciona recursivamente: como o nested preparo também é um EntityCreateModal,
  // criar insumo/embalagem de dentro dele já fica empilhado automaticamente.
  const [nestedInsumoVisible, setNestedInsumoVisible] = useState(false);
  const [nestedEmbalagemVisible, setNestedEmbalagemVisible] = useState(false);
  // Pra onde vai a embalagem criada na cascata: itens do produto (botão do topo)
  // ou embalagens do delivery (botão da seção Delivery).
  const [nestedEmbalagemDestino, setNestedEmbalagemDestino] = useState('itens'); // 'itens' | 'delivery'
  const abrirCadastroEmbalagem = (destino) => { setNestedEmbalagemDestino(destino); setNestedEmbalagemVisible(true); };

  // Config de markup/precificação (carregado do banco — só relevante pra Produto).
  // null = ainda não carregou: o resumo mostra "carregando" em vez da estimativa
  // sem despesas fixas (antes o default {lucro 15%, fixos 0} aparecia como se
  // fosse o Financeiro real até a carga terminar, e ficava assim se ela falhasse).
  const [pricingConfig, setPricingConfig] = useState(null);
  const [pricingConfigErro, setPricingConfigErro] = useState(false);
  const pricingReqRef = useRef(0);

  // Constrói um snapshot estável dos valores do form pra comparar com o estado atual.
  // Bug C fix: igualdade só leva em conta os campos QUE O USUÁRIO PODE EDITAR.
  // Strings vazias '' equivalem a null/undefined; números são normalizados via String.
  function buildFormSnapshot() {
    const normStr = (v) => (v === null || v === undefined ? '' : String(v));
    return JSON.stringify({
      nome: normStr(nome).trim(),
      categoriaId: categoriaId == null ? null : categoriaId,
      precoVenda: normStr(precoVenda).trim(),
      tipoVenda: normStr(tipoVenda),
      rendimentoUnidades: normStr(rendimentoUnidades).trim(),
      rendimentoTotalProd: normStr(rendimentoTotalProd).trim(),
      rendimentoTotalPrep: normStr(rendimentoTotalPrep).trim(),
      unidadeMedidaPrep: normStr(unidadeMedidaPrep),
      itens: (itens || []).map(it => ({
        tipo: it.tipo,
        id: it.id,
        quantidade: normStr(it.quantidade).trim(),
      })),
      fichaPrep: isProduto ? null : Object.keys(FICHA_PREP_VAZIA).map((k) => normStr(fichaPrep[k]).trim()),
      deliveryOn: isProduto ? !!deliveryOn : null,
      embalagensDelivery: isProduto && deliveryOn
        ? (embalagensDelivery || []).map(e => ({ id: e.id, quantidade: normStr(e.quantidade).trim() }))
        : [],
    });
  }

  // Valores "em branco" do form. O modal fica montado entre aberturas, então
  // sem isso a abertura seguinte mostra itens/CMV/Sugerido da anterior até o
  // load assíncrono terminar.
  function resetFormFields() {
    setNome('');
    setCategoriaId(defaultCategoriaId);
    setPrecoVenda('');
    setPrecoGravadoModal(null);
    setPrecoConfirmadoModal(null);
    setMargemProdutoSalva(null);
    setTipoVenda('unidade');
    setRendimentoUnidades('1');
    setRendimentoTotalProd('');
    setRendimentoTotalPrep(''); setErroRendimentoPrep(false); setErroNomePrep(false);
    setUnidadeMedidaPrep('g');
    setFichaPrep(FICHA_PREP_VAZIA); setFichaPrepAberta(false); unidadeSalvaPrepRef.current = null; setAvisoTrocaPrep(null);
    setItens([]);
    // Default de "Vende no delivery?" é corrigido em loadPickerAndCategorias
    // assim que soubermos se a conta tem alguma plataforma ativa.
    setDeliveryOn(true);
    setEmbalagensDelivery([]);
    setEmbalagemDeliveryOrigem('padrao');
  }

  // Reset / load on open. useLayoutEffect (não useEffect): o reset precisa
  // valer ANTES do primeiro paint da abertura — com useEffect o modal pintava
  // a entidade anterior (título, itens, CMV) por centenas de ms no web.
  useLayoutEffect(() => {
    loadSeqRef.current += 1;
    if (!visible) {
      // Modal fechou — invalida snapshot pra próxima abertura recapturar do zero.
      snapshotReadyRef.current = false;
      initialSnapshotRef.current = null;
      // Um loadForEdit em voo vira stale (loadSeqRef) e não chega a setLoading(false).
      setLoading(false);
      setPreenchendo(false);
      return;
    }
    // Invalida snapshot antigo no início de cada nova abertura.
    snapshotReadyRef.current = false;
    initialSnapshotRef.current = null;
    setBusca('');
    setFiltroTipo(null);
    // Preparo só tem 1 categoria (insumos) → começa expandida.
    // Produto começa com tudo recolhido (filtro "Tudo"); expansão muda c/ filtro.
    // Sessão 28.14: TODAS as categorias começam colapsadas — usuário vê os contadores
    // (Insumos 35, Embalagens 12) e clica pra expandir a que precisa.
    setCatExpanded({
      preparo: false,
      materia_prima: false,
      embalagem: false,
    });
    setErro(null);
    setNovaCatMode(false);
    setNovaCatNome('');
    setEditingCat(null);
    setEditingCatNome('');
    setConfirmDeleteCat(null);
    // Config de preço primeiro e separada do picker: o Sugerido depende só dela.
    if (isProduto) loadPricingConfig();
    if (isEditing) {
      // Limpa o form da entidade anterior ANTES do load (2026-10-14: abrir B
      // depois de A mostrava os itens/CMV/Sugerido de A por ~150 ms).
      resetFormFields();
      loadForEdit();
    } else {
      // Sessão 28.25 BUG FIX (B3 do auditor): antes resetava SYNC (linhas 209-217)
      // e DEPOIS o async tentava restaurar draft → flash visual de form vazio
      // antes do draft aparecer, e race condition se a tab era trocada rápido.
      // Agora: reset síncrono UMA vez (preenche imediato pra evitar flash de
      // valores antigos do render anterior), e o async APENAS restaura se houver
      // draft válido — se não houver, mantém o reset que já foi aplicado.
      resetFormFields();
      if (nomeInicial) setNome(String(nomeInicial).slice(0, 80));
      setLoading(false);
      // Tour 6 (B05): abre com os ingredientes e o rendimento da IA.
      setPreenchendo(false);
      if (!isProduto && Array.isArray(itensIniciais) && itensIniciais.length) {
        const seq = loadSeqRef.current;
        setPreenchendo(true);
        (async () => {
          try {
            const db = await getDatabase();
            const rows = rowsOrThrow(await db.getAllAsync('SELECT * FROM materias_primas'));
            const porId = new Map(rows.map((r) => [Number(r.id), r]));
            const lista = itensIniciais
              .map((i) => { const r = porId.get(Number(i?.materiaPrimaId)); return r ? buildItem('materia_prima', r, Number(i.quantidade) || null) : null; })
              .filter(Boolean);
            if (lista.length) setItens(lista);
            if (Number(rendimentoInicial) > 0) {
              setRendimentoTotalPrep(String(rendimentoInicial).replace('.', ','));
              setUnidadeMedidaPrep('g');
            }
          } catch (_) { /* abre só com o nome */ }
          if (seq === loadSeqRef.current) setPreenchendo(false);
        })();
      }

      // Sessão 28.19: restaura draft do AsyncStorage (se voltou de editar item)
      // — antes os itens digitados eram perdidos quando user clicava em editar
      // um insumo/preparo durante a CRIAÇÃO de um novo produto.
      let cancelled = false;
      (async () => {
        try {
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          const raw = await AsyncStorage.getItem('entityDraftToRestore');
          if (cancelled) return; // user fechou o modal antes do read
          if (raw) {
            const info = JSON.parse(raw);
            await AsyncStorage.removeItem('entityDraftToRestore');
            if (cancelled) return;
            if (info?.mode === mode && info?.draft && info?.ts && (Date.now() - info.ts) < 5 * 60 * 1000) {
              const d = info.draft;
              setNome(d.nome || '');
              setCategoriaId(d.categoriaId || defaultCategoriaId);
              setPrecoVenda(d.precoVenda || '');
              setTipoVenda(d.tipoVenda || 'unidade');
              setRendimentoUnidades(d.rendimentoUnidades || '1');
              setRendimentoTotalProd(d.rendimentoTotalProd || '');
              setRendimentoTotalPrep(d.rendimentoTotalPrep || '');
              setUnidadeMedidaPrep(d.unidadeMedidaPrep || 'g');
              setItens(d.itens || []);
              if (isProduto) {
                setDeliveryOn(d.deliveryOn != null ? d.deliveryOn : contaTemDeliveryAtivo);
                setEmbalagensDelivery(embalagensDeliveryDoDraft(d));
                setEmbalagemDeliveryOrigem(d.embalagemDeliveryOrigem || 'padrao');
              }
            }
          }
          // Sessão 28.52: cascata 3 níveis — se houver flag de reabrir nested
          // preparo (vindo de fluxo produto > preparo > insumo/embalagem), abre
          // automaticamente o nested após restaurar o produto.
          if (isProduto) {
            try {
              const rawNested = await AsyncStorage.getItem('reopenNestedPreparoOnMount');
              if (rawNested) {
                const nestedInfo = JSON.parse(rawNested);
                await AsyncStorage.removeItem('reopenNestedPreparoOnMount');
                // Sessão 28.36 BUG FIX: antes só checava ts (< 5 min). Se user abria
                // OUTRO produto que não o original, o nested preparo abria com o draft
                // antigo no produto errado. Agora exige match de produtoId (ou ambos null
                // pra "novo produto") pra evitar cross-contamination.
                const sameProduto = (nestedInfo?.parentProdutoId || null) === (editId || null);
                if (sameProduto && nestedInfo?.draft && nestedInfo?.ts && (Date.now() - nestedInfo.ts) < 5 * 60 * 1000) {
                  // Persiste o draft do preparo nested pra o modal nested ler
                  await AsyncStorage.setItem('entityDraftToRestore', JSON.stringify({
                    mode: 'preparo',
                    editId: nestedInfo.editId || null,
                    draft: nestedInfo.draft,
                    ts: Date.now(),
                  }));
                  // Dá um tempo pro produto montar, depois abre nested
                  setTimeout(() => { if (!cancelled) setNestedPreparoVisible(true); }, 150);
                }
              }
            } catch {}
          }
        } catch {}
      })();
      loadPickerAndCategorias();
      return () => { cancelled = true; };
    }
    loadPickerAndCategorias();
  }, [visible, editId]);

  // Bug C fix — captura o snapshot inicial UMA VEZ por abertura, depois que
  // todos os setState do load assentaram. Roda em todo render enquanto visible
  // mas só captura na primeira oportunidade em que !loading. Isso garante que
  // edições subsequentes do user sejam comparadas contra os valores carregados
  // (não contra o estado vazio anterior à carga).
  useEffect(() => {
    if (!visible) return;
    if (loading) return;
    if (snapshotReadyRef.current) return;
    // Aguarda o próximo tick pra capturar APÓS qualquer setState pendente.
    const handle = setTimeout(() => {
      if (!snapshotReadyRef.current) {
        initialSnapshotRef.current = buildFormSnapshot();
        snapshotReadyRef.current = true;
      }
    }, 0);
    return () => clearTimeout(handle);
  }, [visible, loading, nome, categoriaId, precoVenda, tipoVenda, rendimentoUnidades, rendimentoTotalProd, rendimentoTotalPrep, unidadeMedidaPrep, itens, fichaPrep]);

  // Reconciliação de custo dos itens (insumos/preparos) contra allMaterias/allPreparos.
  // Corrige DOIS cenários:
  //  - BUG A: ao editar um insumo "por dentro" (lápis) e voltar, o modal restaura o
  //    rascunho (setItens(d.itens)) com o custoUnit CONGELADO (preço antigo). Aqui
  //    re-derivamos o custoUnit do preço FRESCO em allMaterias/allPreparos (recarregados
  //    por loadPickerAndCategorias) — então o preço novo passa a refletir no preparo.
  //  - Custo R$ 0,00 por race/stale do JOIN (loadForEdit): também é corrigido.
  // SEGURANÇA: só dá setItens quando o custoUnit/unidade REALMENTE muda (tolerância EPS).
  // Como custoUnit NÃO depende da quantidade, editar o "valor utilizado" não dispara
  // re-set nem atrapalha a digitação (não causa o Problema B).
  useEffect(() => {
    if (!visible) return;
    if (!itens.length) return;
    if (!allMaterias.length && !allPreparos.length) return;
    let mudou = false;
    const EPS = 1e-6;
    const reconciliados = itens.map(it => {
      if (it.tipo === 'materia_prima') {
        const mp = allMaterias.find(m => m.id === it.id);
        if (mp && safeNum(mp.preco_por_kg) > 0) {
          const custoUnit = calcCustoUnit('materia_prima', {
            preco_por_kg: mp.preco_por_kg,
            unidade_medida: mp.unidade_medida,
          });
          const unidade = shortUnidade(mp.unidade_medida, 'materia_prima');
          if (safeNum(custoUnit) > 0 &&
              (Math.abs(safeNum(custoUnit) - safeNum(it.custoUnit)) > EPS || it.unidade !== unidade)) {
            mudou = true;
            return { ...it, custoUnit, unidade };
          }
        }
      } else if (it.tipo === 'preparo') {
        const pr = allPreparos.find(p => p.id === it.id);
        // _custoSincronizado: custo refeito dos preços atuais — aí 0 é real
        // (receita com ingredientes sem preço), não "ainda não carregou".
        if (pr && (safeNum(pr.custo_por_kg) > 0 || safeNum(pr.custo_total) > 0 || pr._custoSincronizado)) {
          const custoUnit = calcCustoUnit('preparo', {
            custo_por_kg: pr.custo_por_kg,
            custo_total: pr.custo_total,
            unidade_medida: pr.unidade_medida,
          });
          const unidade = shortUnidade(pr.unidade_medida, 'preparo');
          if ((safeNum(custoUnit) > 0 || pr._custoSincronizado) &&
              (Math.abs(safeNum(custoUnit) - safeNum(it.custoUnit)) > EPS || it.unidade !== unidade)) {
            mudou = true;
            return { ...it, custoUnit, unidade };
          }
        }
      }
      return it;
    });
    if (mudou) setItens(reconciliados);
  }, [visible, itens, allMaterias, allPreparos]);

  async function loadPickerAndCategorias() {
    try {
      // Sessão 28.20: clear cache do supabaseDb wrapper antes de ler — garante que
      // edições recentes em insumos/preparos/embalagens (ex: usuário editou unidade
      // do leite) sejam vistas pelo modal ao reabrir, não o cache stale de 2s.
      try {
        // 1.0.2: sem limpar o cache inteiro (deixava o app lento); a gravação
        // pelo wrapper já apaga só as leituras das tabelas mudadas.
      } catch (_) {}
      const db = await getDatabase();
      // Tour 19 (rodada 20): as listas do seletor numa leva só (antes em fila,
      // disputando a rede com a carga da edição).
      const [materias, preparosGravados, embalagens, catsLidas] = await Promise.all([
        db.getAllAsync('SELECT * FROM materias_primas ORDER BY nome'),
        db.getAllAsync('SELECT * FROM preparos ORDER BY nome'),
        // D-20 (sessão 28.13): embalagens carregadas em ambos os modos (preparo precisa pra armazenamento)
        db.getAllAsync('SELECT * FROM embalagens ORDER BY nome'),
        db.getAllAsync(isProduto ? 'SELECT * FROM categorias_produtos ORDER BY nome' : 'SELECT * FROM categorias_preparos ORDER BY nome'),
      ]);
      setAllMaterias(materias || []);
      setAllEmbalagens(embalagens || []);
      setCategorias(catsLidas || []);
      // Custo das receitas base refeito dos preços atuais — o gravado pode estar
      // velho (ex.: "R$ 0,01" do Kit de Início antigo no picker do produto).
      const preparos = await aplicarCustosPreparos(db, preparosGravados || []);
      setAllPreparos(preparos || []);
      // Design embalagem-delivery-no-produto (2026-09-09) — default do toggle
      // "Vende no delivery?" pra produto NOVO: ligado se a conta já tem
      // alguma plataforma ativa em delivery_config.
      if (isProduto) {
        try {
          const dcRows = await db.getAllAsync('SELECT id FROM delivery_config WHERE ativo = 1');
          const temAtivo = (dcRows || []).length > 0;
          setContaTemDeliveryAtivo(temAtivo);
          if (!isEditing) setDeliveryOn(temAtivo);
        } catch (_) {}
      }
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[EntityCreateModal.loadPicker]', e);
    }
  }

  // Config de markup pra análise de preço (mesma lógica do ProdutoFormScreen).
  // Mantém a config anterior enquanto recarrega (modal fica montado entre
  // aberturas); leitura com erro vira estado de erro, nunca a estimativa de 15%.
  async function loadPricingConfig() {
    const req = ++pricingReqRef.current;
    setPricingConfigErro(false);
    try {
      try {
        // 1.0.2: sem limpar o cache inteiro (deixava o app lento); a gravação
        // pelo wrapper já apaga só as leituras das tabelas mudadas.
      } catch (_) {}
      const db = await getDatabase();
      const [cfgs, fixas, vars, fat] = (await Promise.all([
        db.getAllAsync('SELECT * FROM configuracao'),
        db.getAllAsync('SELECT * FROM despesas_fixas'),
        db.getAllAsync('SELECT * FROM despesas_variaveis'),
        db.getAllAsync('SELECT * FROM faturamento_mensal'),
      ])).map(rowsOrThrow);
      if (req !== pricingReqRef.current) return;
      setPricingConfig(buildPricingConfig({ cfgs, fixas, vars, fat }));
    } catch (e) {
      if (req !== pricingReqRef.current) return;
      if (typeof console !== 'undefined' && console.warn) console.warn('[EntityCreateModal.loadPricingConfig]', e);
      setPricingConfig(null);
      setPricingConfigErro(true);
    }
  }

  async function loadForEdit() {
    const seq = loadSeqRef.current;
    const isStale = () => seq !== loadSeqRef.current;
    setLoading(true);
    setCargaRegistroFalhou(false);
    cargaEdicaoFalhouRef.current = true; // liberado só quando a carga termina bem
    try {
      // Sessão 28.20: ANTES de carregar do DB, checa se tem draft em memória
      // de uma navegação anterior pra editar item (insumo/preparo/embalagem).
      // Sessão 28.21: ao restaurar, refresca custoUnit/unidade dos itens do DB
      // (porque o user pode ter editado preço ou unidade do insumo enquanto fora,
      // e o draft tem só snapshot stale).
      try {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        const raw = await AsyncStorage.getItem('entityDraftToRestore');
        if (raw) {
          const info = JSON.parse(raw);
          if (isStale()) return;
          if (info?.mode === mode && info?.draft && info?.editId === editId && (Date.now() - info.ts) < 5 * 60 * 1000) {
            await AsyncStorage.removeItem('entityDraftToRestore');
            const d = info.draft;
            // Refresh custos/unidades dos itens do draft com dados atualizados do DB
            let refreshedItens = d.itens || [];
            try {
              const db = await getDatabase();
              const itensIds = { mp: [], pr: [], em: [] };
              refreshedItens.forEach(it => {
                if (it.tipo === 'materia_prima') itensIds.mp.push(it.id);
                else if (it.tipo === 'preparo') itensIds.pr.push(it.id);
                else if (it.tipo === 'embalagem') itensIds.em.push(it.id);
              });
              const fresh = { mp: {}, pr: {}, em: {} };
              if (itensIds.mp.length) {
                const rows = await db.getAllAsync(`SELECT id, nome, preco_por_kg, unidade_medida FROM materias_primas WHERE id IN (${itensIds.mp.map(()=>'?').join(',')})`, itensIds.mp);
                (rows || []).forEach(r => { fresh.mp[r.id] = r; });
              }
              if (itensIds.pr.length) {
                const rows = await db.getAllAsync(`SELECT id, nome, custo_por_kg, custo_total, unidade_medida FROM preparos WHERE id IN (${itensIds.pr.map(()=>'?').join(',')})`, itensIds.pr);
                (rows || []).forEach(r => { fresh.pr[r.id] = r; });
              }
              if (itensIds.em.length) {
                const rows = await db.getAllAsync(`SELECT id, nome, preco_unitario, unidade_medida FROM embalagens WHERE id IN (${itensIds.em.map(()=>'?').join(',')})`, itensIds.em);
                (rows || []).forEach(r => { fresh.em[r.id] = r; });
              }
              refreshedItens = refreshedItens.map(it => {
                if (it.tipo === 'materia_prima' && fresh.mp[it.id]) {
                  const r = fresh.mp[it.id];
                  return { ...it, custoUnit: calcCustoUnit('materia_prima', { preco_por_kg: r.preco_por_kg, unidade_medida: r.unidade_medida }), unidade: shortUnidade(r.unidade_medida, 'materia_prima') };
                }
                if (it.tipo === 'preparo' && fresh.pr[it.id]) {
                  const r = fresh.pr[it.id];
                  return { ...it, custoUnit: calcCustoUnit('preparo', { custo_por_kg: r.custo_por_kg, custo_total: r.custo_total }), unidade: shortUnidade(r.unidade_medida, 'preparo') };
                }
                if (it.tipo === 'embalagem' && fresh.em[it.id]) {
                  const r = fresh.em[it.id];
                  return { ...it, custoUnit: calcCustoUnit('embalagem', { preco_unitario: r.preco_unitario }), unidade: shortUnidade(r.unidade_medida, 'embalagem') || 'un' };
                }
                return it;
              });
            } catch (e) {
              if (typeof console !== 'undefined') console.warn('[EntityCreateModal.draftRefresh]', e?.message || e);
            }
            if (isStale()) return;
            setNome(d.nome || '');
            setCategoriaId(d.categoriaId || null);
            setPrecoVenda(d.precoVenda || '');
            setTipoVenda(d.tipoVenda || 'unidade');
            setRendimentoUnidades(d.rendimentoUnidades || '1');
            setRendimentoTotalProd(d.rendimentoTotalProd || '');
            setRendimentoTotalPrep(d.rendimentoTotalPrep || '');
            setUnidadeMedidaPrep(d.unidadeMedidaPrep || 'g');
            setItens(refreshedItens);
            if (isProduto) {
              setDeliveryOn(d.deliveryOn != null ? d.deliveryOn : false);
              setEmbalagensDelivery(embalagensDeliveryDoDraft(d));
              setEmbalagemDeliveryOrigem(d.embalagemDeliveryOrigem || 'padrao');
            }
            cargaEdicaoFalhouRef.current = false; // rascunho é o estado do usuário, não leitura falha
            setLoading(false);
            return;
          }
        }
      } catch {}
      // Até a carga do banco terminar BEM, salvar a edição fica bloqueado: leitura
      // que falha vinha como `[]` e o salvar regravava a composição vazia.
      const db = await getDatabase();
      if (isProduto) {
        // Tour 19 (rodada 20): o produto e os itens numa leva só (antes 4 idas
        // ao servidor uma atrás da outra; "Carregando itens..." aos 3 s).
        const [rows, ingsRaw, prepsRaw, embsRaw] = await Promise.all([
          db.getAllAsync('SELECT * FROM produtos WHERE id = ?', [editId]),
          db.getAllAsync(
            `SELECT pi.*, mp.nome as mp_nome, mp.preco_por_kg, mp.unidade_medida as mp_unidade
             FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id
             WHERE pi.produto_id = ?`, [editId]),
          db.getAllAsync(
            `SELECT pp.*, pr.nome as pr_nome, pr.custo_por_kg, pr.custo_total, pr.unidade_medida as pr_unidade
             FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id
             WHERE pp.produto_id = ?`, [editId]),
          db.getAllAsync(
            `SELECT pe.*, e.nome as e_nome, e.preco_unitario, e.unidade_medida as e_unidade
             FROM produto_embalagens pe JOIN embalagens e ON e.id = pe.embalagem_id
             WHERE pe.produto_id = ?`, [editId]),
        ]);
        if (isStale()) return;
        const p = rows && rows[0];
        if (!p) {
          setErro('Produto não encontrado');
          setCargaRegistroFalhou(true);
          setLoading(false);
          return;
        }
        setNome(p.nome || '');
        setCategoriaId(p.categoria_id || null);
        // Fix walkthrough #4 — carregava "25" em vez de "25,00" (String() cru
        // do número). Formata com 2 decimais PT-BR igual ao restante do app.
        setPrecoVenda(p.preco_venda != null ? Number(p.preco_venda).toFixed(2).replace('.', ',') : '');
        setPrecoGravadoModal(p.preco_venda != null && Number(p.preco_venda) > 0 ? Number(p.preco_venda) : null);
        setPrecoConfirmadoModal(null);
        setMargemProdutoSalva(p.margem_lucro_produto != null ? Number(p.margem_lucro_produto) : null);
        setTipoVenda(TIPO_VENDA_MAP_FROM_DB(p.unidade_rendimento));
        setRendimentoUnidades(p.rendimento_unidades != null ? String(p.rendimento_unidades).replace('.', ',') : '1');
        setRendimentoTotalProd(p.rendimento_total != null ? String(p.rendimento_total).replace('.', ',') : '');
        // Design embalagem-delivery-no-produto (2026-09-09)
        // Lista nova (embalagens_delivery) ou, em produto salvo antes dela, o par legado.
        const embsDeliverySalvas = embalagensDeliveryDoProduto(p);
        setDeliveryOn(embsDeliverySalvas.length > 0);
        setEmbalagensDelivery(embsDeliverySalvas.map(e => ({ id: e.id, nome: null, quantidade: String(e.qtd).replace('.', ',') })));
        // Produto já salvo com embalagem de delivery = escolha do usuário (não sobrescreve com padrão da categoria).
        setEmbalagemDeliveryOrigem(embsDeliverySalvas.length > 0 ? 'manual' : 'padrao');
        // Carregar itens — uso pi.* + aliases nas joins (compat com supabaseDb wrapper)
        const ings = rowsOrThrow(ingsRaw);
        const preps = rowsOrThrow(prepsRaw);
        const embs = rowsOrThrow(embsRaw);
        const next = [];
        (ings || []).forEach(i => next.push({
          tipo: 'materia_prima',
          id: i.materia_prima_id,
          nome: i.mp_nome || i.nome,
          quantidade: i.quantidade_utilizada,
          custoUnit: calcCustoUnit('materia_prima', { preco_por_kg: i.preco_por_kg, unidade_medida: i.mp_unidade }),
          unidade: shortUnidade(i.mp_unidade, 'materia_prima'),
        }));
        (preps || []).forEach(p => next.push({
          tipo: 'preparo',
          id: p.preparo_id,
          nome: p.pr_nome || p.nome,
          quantidade: p.quantidade_utilizada,
          custoUnit: calcCustoUnit('preparo', { custo_por_kg: p.custo_por_kg, custo_total: p.custo_total }),
          unidade: shortUnidade(p.pr_unidade, 'preparo'),
        }));
        (embs || []).forEach(e => next.push({
          tipo: 'embalagem',
          id: e.embalagem_id,
          nome: e.e_nome || e.nome,
          quantidade: e.quantidade_utilizada,
          custoUnit: calcCustoUnit('embalagem', { preco_unitario: e.preco_unitario }),
          // Sessão 28.13: usa a unidade REAL da embalagem (não força 'un')
          unidade: shortUnidade(e.e_unidade, 'embalagem') || 'un',
        }));
        setItens(next);
        cargaEdicaoFalhouRef.current = false;
      } else {
        // Tour 19 (rodada 20): a receita base e a composição numa leva só
        // (antes 4 idas em fila; "Carregando ingredientes..." aos 3 s).
        const [rows, ingsRaw, embsRaw, subsRaw] = await Promise.all([
          db.getAllAsync('SELECT * FROM preparos WHERE id = ?', [editId]),
          db.getAllAsync(
            `SELECT pi.*, mp.nome as mp_nome, mp.preco_por_kg, mp.unidade_medida as mp_unidade
             FROM preparo_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id
             WHERE pi.preparo_id = ?`, [editId]),
          Promise.resolve(db.getAllAsync(
            `SELECT pe.*, em.nome as em_nome, em.preco_unitario, em.unidade_medida as em_unidade
             FROM preparo_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id
             WHERE pe.preparo_id = ?`, [editId])).catch((e) => e),
          Promise.resolve(db.getAllAsync(
            `SELECT ps.sub_preparo_id, ps.quantidade_utilizada,
                    pr.nome AS sub_nome, pr.custo_por_kg AS sub_custo, pr.unidade_medida AS sub_un
             FROM preparo_subpreparos ps JOIN preparos pr ON pr.id = ps.sub_preparo_id
             WHERE ps.preparo_id = ?`, [editId])).catch((e) => e),
        ]);
        if (isStale()) return;
        const p = rows && rows[0];
        if (!p) {
          setErro('Receita base não encontrada');
          setCargaRegistroFalhou(true);
          setLoading(false);
          return;
        }
        setNome(p.nome || '');
        setCategoriaId(p.categoria_id || null);
        setRendimentoTotalPrep(p.rendimento_total != null ? String(p.rendimento_total).replace('.', ',') : '');
        setUnidadeMedidaPrep(shortUnidade(p.unidade_medida, 'preparo'));
        unidadeSalvaPrepRef.current = p.unidade_medida || 'g';
        const fichaCarregada = {
          modo_preparo: p.modo_preparo || '', observacoes: p.observacoes || '',
          validade_dias: Number(p.validade_dias) > 0 ? String(p.validade_dias) : '',
          temp_congelado: p.temp_congelado || '', tempo_congelado: p.tempo_congelado || '',
          temp_refrigerado: p.temp_refrigerado || '', tempo_refrigerado: p.tempo_refrigerado || '',
          temp_ambiente: p.temp_ambiente || '', tempo_ambiente: p.tempo_ambiente || '',
        };
        setFichaPrep(fichaCarregada);
        setFichaPrepAberta(Object.values(fichaCarregada).some((v) => String(v || '').trim()));
        const ings = rowsOrThrow(ingsRaw);
        // Embalagens/sub-preparos: falha de leitura não derruba a tela, mas
        // mantém o salvar bloqueado (o salvar regrava essas tabelas também).
        let composicaoIncompleta = false;
        // D-20 (sessão 28.13): também carrega embalagens
        let embsPrep = [];
        try {
          if (embsRaw instanceof Error) throw embsRaw;
          embsPrep = rowsOrThrow(embsRaw);
        } catch (e) {
          composicaoIncompleta = true;
          if (typeof console !== 'undefined') console.warn('[EntityCreateModal preparo_embalagens load]', e?.message || e);
        }
        // Tour 11 (G01b): ordem em que foram adicionados (o id da linha). Sem
        // ORDER BY o banco devolvia a linha recém-atualizada (troca g→kg) no fim.
        const ingsOrdem = [...(ings || [])].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
        const nextPrep = ingsOrdem.map(i => {
          const unidade = shortUnidade(i.mp_unidade, 'materia_prima');
          const q = Number(i.quantidade_utilizada) || 0;
          return {
            tipo: 'materia_prima',
            id: i.materia_prima_id,
            nome: i.mp_nome || i.nome,
            quantidade: i.quantidade_utilizada,
            custoUnit: calcCustoUnit('materia_prima', { preco_por_kg: i.preco_por_kg, unidade_medida: i.mp_unidade }),
            unidade,
            // Tour 11 (G01b): ingrediente em kg/L usado em menos de 1 → mostra
            // em g/mL ("395 g", não "0,395 kg"). Grava sempre na unidade dele.
            ...(subUnidadeExibicao(unidade, q) ? { sub: true } : {}),
          };
        });
        embsPrep.forEach(e => nextPrep.push({
          tipo: 'embalagem',
          id: e.embalagem_id,
          nome: e.em_nome || e.nome,
          quantidade: e.quantidade_utilizada || 1,
          custoUnit: calcCustoUnit('embalagem', { preco_unitario: e.preco_unitario }),
          unidade: shortUnidade(e.em_unidade, 'embalagem') || 'un',
        }));
        // Sessão 28.37: carrega sub-preparos (preparo dentro de preparo).
        // Silencioso se a tabela não existir (DB legado).
        try {
          if (subsRaw instanceof Error) throw subsRaw;
          const subs = rowsOrThrow(subsRaw);
          subs.forEach(s => nextPrep.push({
            tipo: 'preparo',
            id: s.sub_preparo_id,
            // Preparo legado com nome vazio/null aparecia como item INVISÍVEL (só o
            // custo), impossível de identificar. Fallback torna visível e clicável.
            nome: (s.sub_nome && String(s.sub_nome).trim()) || '(receita base sem nome)',
            quantidade: s.quantidade_utilizada,
            custoUnit: calcCustoUnit('preparo', { custo_por_kg: s.sub_custo }),
            unidade: shortUnidade(s.sub_un, 'preparo'),
          }));
        } catch (e) {
          composicaoIncompleta = true;
          if (typeof console !== 'undefined') console.warn('[EntityCreateModal preparo_subpreparos load]', e?.message || e);
        }
        if (isStale()) return;
        setItens(nextPrep);
        cargaEdicaoFalhouRef.current = composicaoIncompleta;
        if (composicaoIncompleta) setErro('Erro ao carregar parte da receita. Feche e abra de novo antes de salvar.');
      }
    } catch (e) {
      if (isStale()) return;
      setErro('Erro ao carregar');
      setCargaRegistroFalhou(true);
      if (typeof console !== 'undefined' && console.error) console.error('[EntityCreateModal.loadForEdit]', e);
    }
    if (isStale()) return;
    setLoading(false);
  }

  // Sessão 28.9 — Auditoria P0-01: usa funções centrais de calculations.js
  // pra garantir consistência com o resto do app (ProdutoFormScreen, DeliveryHub etc).
  // Custo unitário = custo de 1 unidade base do item (g/mL/un).
  function calcCustoUnit(tipo, item) {
    if (tipo === 'materia_prima') {
      // calcCustoIngrediente(precoBase, qtd=1, unidadeIngrediente, unidadeUso)
      // Retorna custo de 1 unidade na mesma unidade do insumo.
      return calcCustoIngrediente(
        safeNum(item.preco_por_kg),
        1,
        item.unidade_medida || 'g',
        item.unidade_medida || 'g'
      );
    }
    if (tipo === 'preparo') {
      // calcCustoPreparo(custoKg, qtd=1, unidadeUso)
      return calcCustoPreparo(
        safeNum(item.custo_por_kg),
        1,
        item.unidade_medida || 'g'
      );
    }
    if (tipo === 'embalagem') {
      return calcCustoEmbalagem(safeNum(item.preco_unitario), 1);
    }
    return 0;
  }

  function buildItem(tipo, item, quantidade = null) {
    const unidade = shortUnidade(item.unidade_medida || item.unidade_padrao, tipo);
    return {
      tipo,
      id: item.id,
      nome: item.nome,
      // Fix walkthrough #1: sem quantidade explícita, usa o default por
      // unidade (100 g/ml, 1 un/kg/L) em vez de sempre 1.
      quantidade: quantidade != null ? quantidade : defaultQtyForUnidade(unidade),
      custoUnit: calcCustoUnit(tipo, item),
      unidade,
      original: item,
    };
  }

  function adicionarItem(tipo, item) {
    const key = `${tipo}-${item.id}`;
    setItens(prev => {
      const idx = prev.findIndex(i => i.tipo === tipo && i.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        const passo = stepForUnidade(next[idx].unidade);
        next[idx] = { ...next[idx], quantidade: somarQtd(next[idx].quantidade, passo) };
        return next;
      }
      return [...prev, buildItem(tipo, item)];
    });
    setLastAddedItemKey(key);
  }

  function alterarQuantidade(idx, val) {
    // Sessão 28.9 — APP-07: aceitar decimais ('0,25', '1.5', '12').
    // Mantém o valor cru como STRING enquanto o usuário digita pra não
    // bloquear vírgulas e pontos durante a digitação. parseInputValue
    // só é chamado pra cálculos (custo total).
    setItens(prev => {
      const next = [...prev];
      // Rodada 2 Android: "0,1,5" e letras entravam. Uma vírgula só; o que
      // quebra o formato mantém o anterior.
      const q = next[idx]?.quantidade;
      const cleaned = aceitarDigitacaoQuantidade(typeof q === 'number' ? formatQtdBR(q) : String(q ?? ''), val);
      next[idx] = { ...next[idx], quantidade: cleaned };
      return next;
    });
  }

  // Tour 11 (G01b): item mostrado em g/mL guarda a quantidade em kg/L.
  function alterarQuantidadeSub(idx, val) {
    setItens(prev => {
      const next = [...prev];
      // Rodada 2 Android: "1,2,3" entrava na receita base. Uma vírgula só.
      const it = next[idx] || {};
      const anterior = it.qtdExib != null ? String(it.qtdExib) : formatQtdBR(Math.round(safeNum(it.quantidade) * 1000 * 1000) / 1000);
      const cleaned = aceitarDigitacaoQuantidade(anterior, val);
      const n = parseQuantidadeBROrZero(cleaned) || 0;
      next[idx] = { ...next[idx], qtdExib: cleaned, quantidade: Math.round((n / 1000) * 1e6) / 1e6 };
      return next;
    });
  }

  // Tour v7 desktop (016): chip da unidade alterna g ↔ kg / mL ↔ L.
  function alternarUnidadeItem(idx) {
    setItens(prev => {
      const next = [...prev];
      next[idx] = alternarExibicaoUnidade(next[idx]);
      return next;
    });
  }

  function removerItem(idx) {
    setItens(prev => prev.filter((_, i) => i !== idx));
  }

  // Sessão 28.71: após criar um insumo no modal empilhado, busca a linha
  // recém-criada no DB e adiciona aos itens com a MESMA forma usada quando o
  // insumo é adicionado pela lista do picker (buildItem → calcCustoUnit +
  // shortUnidade). Mantém recarregamento do picker pra ele aparecer lá também.
  async function addCreatedInsumoToItens(novoIdOrRow) {
    if (!novoIdOrRow) return;
    try {
      // Sessão 28.36: aceita tanto id (legado) quanto objeto { id, nome, preco_por_kg,
      // unidade_medida } passado direto pelo MateriaPrimaForm. Esse modo "row direto"
      // evita re-SELECT no Supabase logo após o INSERT, que ocasionalmente retorna data=null
      // por causa de eventual consistency da read-replica → insumo aparecia com custo zero.
      let mp = null;
      if (typeof novoIdOrRow === 'object' && novoIdOrRow.preco_por_kg !== undefined) {
        mp = novoIdOrRow;
      } else {
        const db = await getDatabase();
        mp = await db.getFirstAsync(
          'SELECT id, nome, preco_por_kg, unidade_medida FROM materias_primas WHERE id = ?',
          [novoIdOrRow]
        );
      }
      if (!mp) return;
      const unidadeNovoItem = shortUnidade(mp.unidade_medida, 'materia_prima');
      const novoItem = {
        tipo: 'materia_prima',
        id: mp.id,
        nome: mp.nome,
        quantidade: defaultQtyForUnidade(unidadeNovoItem),
        custoUnit: calcCustoUnit('materia_prima', { preco_por_kg: mp.preco_por_kg, unidade_medida: mp.unidade_medida }),
        unidade: unidadeNovoItem,
      };
      setItens(prev => {
        if (prev.some(i => i.tipo === 'materia_prima' && i.id === mp.id)) return prev;
        return [...prev, novoItem];
      });
      setLastAddedItemKey(`materia_prima-${mp.id}`);
      // Atualiza a lista do picker pra incluir o novo insumo.
      try { setAllMaterias(prev => (prev.some(m => m.id === mp.id) ? prev : [...prev, mp])); } catch (_) {}
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[EntityCreateModal.addCreatedInsumoToItens]', e);
    }
  }

  // Sessão 28.71: idem pra embalagem — mesma forma do item adicionado via
  // picker (tipo 'embalagem', custoUnit via calcCustoUnit, unidade real || 'un').
  // Sessão 28.36: aceita id (legado) ou row { id, nome, preco_unitario, unidade_medida }
  // passado direto. Evita re-SELECT no Supabase pós-INSERT (read-after-write race).
  async function resolverEmbalagemCriada(novoIdOrRow) {
    if (typeof novoIdOrRow === 'object' && novoIdOrRow.preco_unitario !== undefined) return novoIdOrRow;
    const db = await getDatabase();
    return db.getFirstAsync(
      'SELECT id, nome, preco_unitario, unidade_medida FROM embalagens WHERE id = ?',
      [novoIdOrRow]
    );
  }

  // Embalagem criada pelo botão da seção Delivery: entra na lista do delivery
  // (não nos itens do produto) e passa a ser escolha do usuário.
  async function addCreatedEmbalagemToDelivery(novoIdOrRow) {
    if (!novoIdOrRow) return;
    try {
      const em = await resolverEmbalagemCriada(novoIdOrRow);
      if (!em) return;
      setAllEmbalagens(prev => (prev.some(e => e.id === em.id) ? prev : [...prev, em]));
      setEmbalagensDelivery(prev => (prev.some(e => e.id === em.id) ? prev : [...prev, { id: em.id, nome: em.nome, quantidade: '1' }]));
      setEmbalagemDeliveryOrigem('manual');
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[EntityCreateModal.addCreatedEmbalagemToDelivery]', e);
    }
  }

  async function addCreatedEmbalagemToItens(novoIdOrRow) {
    if (!novoIdOrRow) return;
    try {
      const em = await resolverEmbalagemCriada(novoIdOrRow);
      if (!em) return;
      const unidadeNovoItem = shortUnidade(em.unidade_medida, 'embalagem') || 'un';
      const novoItem = {
        tipo: 'embalagem',
        id: em.id,
        nome: em.nome,
        quantidade: defaultQtyForUnidade(unidadeNovoItem),
        custoUnit: calcCustoUnit('embalagem', { preco_unitario: em.preco_unitario }),
        unidade: unidadeNovoItem,
      };
      setItens(prev => {
        if (prev.some(i => i.tipo === 'embalagem' && i.id === em.id)) return prev;
        return [...prev, novoItem];
      });
      setLastAddedItemKey(`embalagem-${em.id}`);
      try { setAllEmbalagens(prev => (prev.some(e => e.id === em.id) ? prev : [...prev, em])); } catch (_) {}
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[EntityCreateModal.addCreatedEmbalagemToItens]', e);
    }
  }

  // Área 4 (Preparos) — render dos itens + resumo extraído pra função;
  // no desktop é chamado dentro da coluna esquerda; no mobile, é
  // renderizado depois da coluna "Adicionar" pra ordem ficar:
  // form → adicionar → lista de itens → resumo.
  // Ficha técnica da receita base (recolhida): antes só existia na tela
  // cheia PreparoForm, que agora apenas abre este modal.
  const CONSERV_INPUT = {
    flex: 1, minWidth: 0, height: 36, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center',
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.sm, paddingHorizontal: 8,
    fontSize: 13, fontFamily: fontFamily.regular, color: colors.text, backgroundColor: colors.background,
  };
  function renderFichaPrep() {
    return (
      <View style={{ marginTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.xs }}>
        <TouchableOpacity
          onPress={() => setFichaPrepAberta((v) => !v)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
          accessibilityRole="button"
          accessibilityState={{ expanded: fichaPrepAberta }}
          accessibilityLabel="Ficha técnica: modo de preparo, validade e como guardar"
        >
          <Icon name="file-text" size={14} color={colors.primary} duotone={false} />
          <Text style={{ flex: 1, minWidth: 0, color: colors.text, fontFamily: fontFamily.semiBold, fontSize: 14 }} numberOfLines={1}>
            Ficha técnica <Text style={{ color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 12 }}>(preparo, validade, como guardar)</Text>
          </Text>
          <Icon name={fichaPrepAberta ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
        </TouchableOpacity>
        {fichaPrepAberta ? (
          <View>
            <InputField label="Modo de preparo" value={fichaPrep.modo_preparo} onChangeText={setFicha('modo_preparo')}
              placeholder="Descreva o passo a passo" multiline numberOfLines={4} style={{ minHeight: 80, textAlignVertical: 'top' }} />
            <InputField label="Observações" value={fichaPrep.observacoes} onChangeText={setFicha('observacoes')}
              placeholder="Dicas, variações, alérgenos" multiline numberOfLines={3} style={{ minHeight: 60, textAlignVertical: 'top' }} />
            <View style={{ width: isMobile ? '100%' : 160 }}>
              <InputField label="Validade (dias)" value={fichaPrep.validade_dias} onChangeText={(v) => setFicha('validade_dias')(aceitarDigitacaoInteiro(v))} keyboardType="numeric" placeholder="Ex: 7" />
            </View>
            <Text style={{ fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text, marginTop: spacing.xs, marginBottom: 4 }}>Como guardar</Text>
            {[
              { key: 'congelado', icon: 'box', label: 'Congelado', tempKey: 'temp_congelado', tempoKey: 'tempo_congelado' },
              { key: 'refrigerado', icon: 'thermometer', label: 'Na geladeira', tempKey: 'temp_refrigerado', tempoKey: 'tempo_refrigerado' },
              { key: 'ambiente', icon: 'sun', label: 'Fora da geladeira', tempKey: 'temp_ambiente', tempoKey: 'tempo_ambiente' },
            ].map((c) => (
              <View key={c.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <Icon name={c.icon} size={13} color={colors.textSecondary} />
                <Text style={{ fontSize: 12, fontFamily: fontFamily.medium, color: colors.text, width: 104 }} numberOfLines={2}>{c.label}</Text>
                <TextInput style={CONSERV_INPUT} value={fichaPrep[c.tempKey]} onChangeText={setFicha(c.tempKey)}
                  placeholder="Temperatura" placeholderTextColor={colors.placeholder} accessibilityLabel={`${c.label}: temperatura`} />
                <TextInput style={CONSERV_INPUT} value={fichaPrep[c.tempoKey]} onChangeText={setFicha(c.tempoKey)}
                  placeholder="Quanto tempo" placeholderTextColor={colors.placeholder} accessibilityLabel={`${c.label}: quanto tempo dura`} />
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  function renderItensEResumoBlock() {
    // Walkthrough 2026-10: na edição, a composição leva alguns segundos pra
    // chegar e o modal mostrava "Ingredientes (0)" + "Sem ingredientes".
    if (loading && isEditing) {
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 16 }} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.itensHint, { marginLeft: 8 }]}>{isProduto ? 'Carregando itens...' : 'Carregando ingredientes...'}</Text>
        </View>
      );
    }
    return (
      <View>
        <View style={styles.itensHeader}>
          <Text style={styles.subtitle}>{isProduto ? `Itens (${itens.length})` : `Ingredientes (${itens.length})`}</Text>
          {itens.length > 0 && (
            <Text style={styles.itensHint}>Ajuste as quantidades abaixo</Text>
          )}
        </View>
        {itens.length === 0 && (
          <EmptyState
            compact
            icon="apple"
            title={isProduto ? 'Nenhum item ainda' : 'Sem ingredientes'}
            description="Use a busca para adicionar."
          />
        )}
        {itens.map((it, index) => {
          const badge = TIPO_BADGE[it.tipo] || { label: it.tipo || 'Item', color: colors.textSecondary };
          const qtd = parseQuantidadeBROrZero(it.quantidade) || 0;
          const total = safeNum(it.custoUnit) * qtd;
          // Sessão 28.35: label do preço-base do item (R$ X/kg, R$ X/L, R$ X/un).
          // Sem isso o user via "1 g — R$ 0,02" e achava que tinha bug ("muito menor
          // do que paguei"), porque não enxergava que o R$ 20/kg pago equivale a
          // R$ 0,02 por grama. Mostrar a taxa-base elimina a confusão.
          const rateLabel = (() => {
            try {
              if (it.tipo === 'materia_prima') {
                const mp = allMaterias.find(m => m.id === it.id);
                const preco = safeNum(mp?.preco_por_kg);
                if (preco <= 0) return null;
                const tipo = getTipoUnidade(mp?.unidade_medida || it.unidade || 'g');
                const un = tipo === 'unidade' ? 'un' : (tipo === 'volume' ? 'L' : 'kg');
                return `${formatCurrency(preco)}/${un}`;
              }
              if (it.tipo === 'preparo') {
                const pr = allPreparos.find(p => p.id === it.id);
                const tipo = getTipoUnidade(pr?.unidade_medida || it.unidade || 'g');
                // Bug fix — preparo recém-criado ainda não está em allPreparos
                // (recarrega async). Sem fallback, o "valor por kg" não aparecia
                // embaixo do nome na hora. Usa o custo congelado no próprio item
                // (it.custoUnit = custo por 1 unidade base g/mL/un) quando não
                // encontrar a linha fresca no catálogo.
                let custo = safeNum(pr?.custo_por_kg);
                if (custo <= 0) {
                  // it.custoUnit é por unidade base; ×1000 reconstrói o /kg (ou /L).
                  // Pra 'un', custoUnit já é por unidade.
                  const unit = safeNum(it.custoUnit);
                  if (unit > 0) custo = tipo === 'unidade' ? unit : unit * 1000;
                }
                if (custo <= 0) return null;
                // Preparo medido em UNIDADE: custo_por_kg guarda (custoTotal/rendimento)×1000
                // (ver PreparoFormScreen). Logo o custo por unidade real = custo_por_kg/1000.
                // Sem este ramo, o rótulo mostrava o valor inflado ×1000 com "/kg" (bug:
                // cliente cadastrou croissant em "un" e via o valor do kg no produto).
                if (tipo === 'unidade') {
                  // Quando veio do fallback (it.custoUnit já é por-unidade), custo
                  // está em escala de un — não dividir. Quando veio de pr.custo_por_kg
                  // (escala ×1000), dividir. Detecta pela presença de pr.
                  const custoUn = safeNum(pr?.custo_por_kg) > 0 ? custo / 1000 : custo;
                  return `${formatCurrency(custoUn)}/un`;
                }
                const un = tipo === 'volume' ? 'L' : 'kg';
                return `${formatCurrency(custo)}/${un}`;
              }
              if (it.tipo === 'embalagem') {
                const em = allEmbalagens.find(e => e.id === it.id);
                const preco = safeNum(em?.preco_unitario);
                if (preco <= 0) return null;
                return `${formatCurrency(preco)}/un`;
              }
            } catch (_) {}
            return null;
          })();
          return (
            <View key={`${it.tipo}-${it.id}-${index}`} style={styles.itemRow}>
              {/* Rodada 5 (G04): uma linha só, ~52 px: nome + "R$/kg · total" à
                  esquerda, quantidade e unidade à direita, lixeira no fim. O selo
                  de tipo só aparece para receita base/embalagem (ingrediente é o
                  caso comum e repetia em toda linha). */}
              <View style={styles.itemRowHeader}>
                <TouchableOpacity
                  style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0 }}
                  onPress={() => {
                    if (!navigation) return;
                    try {
                      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
                      const reopenInfo = {
                        mode, editId, ts: Date.now(),
                        draft: {
                          nome, categoriaId, precoVenda,
                          tipoVenda, rendimentoUnidades, rendimentoTotalProd,
                          rendimentoTotalPrep, unidadeMedidaPrep, itens,
                          deliveryOn, embalagensDelivery, embalagemDeliveryOrigem,
                        },
                      };
                      AsyncStorage.setItem('reopenEntityModalAfterEdit', JSON.stringify(reopenInfo));
                    } catch {}
                    try { onClose && onClose(); } catch {}
                    setTimeout(() => {
                      try {
                        // A rota interna do PreparosStack chama-se 'Preparos'
                        // (não 'PreparosMain' — esse nome só existe no WebHeader).
                        // Antes navegávamos pra 'PreparosMain', que não existe no
                        // navigator: o param openPreparoEdit era descartado e a tela
                        // caía na LISTA de preparos sem abrir o modal de edição.
                        if (it.tipo === 'preparo') navigation.navigate('Preparos', { screen: 'Preparos', params: { openPreparoEdit: it.id } });
                        else if (it.tipo === 'materia_prima') navigation.navigate('Insumos', { screen: 'MateriaPrimaForm', params: { id: it.id, returnToEntityModal: true } });
                        else if (it.tipo === 'embalagem') navigation.navigate('Embalagens', { screen: 'EmbalagemForm', params: { id: it.id, returnToEntityModal: true } });
                      } catch (e) {
                        try {
                          if (it.tipo === 'preparo') navigation.navigate('Preparos', { screen: 'Preparos', params: { openPreparoEdit: it.id } });
                          else if (it.tipo === 'materia_prima') navigation.navigate('MateriaPrimaForm', { id: it.id, returnToEntityModal: true });
                          else if (it.tipo === 'embalagem') navigation.navigate('EmbalagemForm', { id: it.id, returnToEntityModal: true });
                        } catch {}
                      }
                    }, 120);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${it.nome}`}
                  accessibilityHint="Abre o cadastro deste item"
                  ref={refTituloWeb(`Editar ${it.nome}`)}
                  activeOpacity={0.6}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={[styles.itemNome, isDesktop && styles.itemNomeDesktop, { flexShrink: 1 }]} numberOfLines={1}>{it.nome}</Text>
                    <Icon name="edit-2" size={11} color={colors.primary} duotone={false} />
                  </View>
                  <Text style={styles.itemSubLinha} numberOfLines={1}>
                    {it.tipo !== 'materia_prima' ? <Text style={{ color: badge.color }}>{badge.label} · </Text> : null}
                    {rateLabel ? `${rateLabel} · ` : ''}
                    <Text style={styles.itemCustoTotal}>{formatCurrency(total)}</Text>
                  </Text>
                </TouchableOpacity>
                {(() => {
                  // Fix walkthrough #1 — stepper anda 10 em 10 pra g/ml (senão
                  // 1 g nunca sai do lugar visualmente) e 1 em 1 pra un/kg/L.
                  const unSub = it.sub ? subUnidadeExibicao(it.unidade, qtd, true) : null;
                  const passo = stepForUnidade(unSub || it.unidade);
                  if (unSub) {
                    const qExib = Math.round(qtd * 1000 * 1000) / 1000;
                    return (
                      <View style={styles.stepper}>
                        <TouchableOpacity
                          style={styles.stepperBtn}
                          onPress={() => alterarQuantidadeSub(index, formatQtdBR(somarQtd(qExib, -passo)))}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Icon name="minus" size={14} color={colors.text} />
                        </TouchableOpacity>
                        <TextInput
                          ref={(el) => { itemQtyRefs.current[`${it.tipo}-${it.id}`] = el; }}
                          value={it.qtdExib != null ? String(it.qtdExib) : formatQtdBR(qExib)}
                          onChangeText={(v) => alterarQuantidadeSub(index, v)}
                          keyboardType="decimal-pad"
                          style={[styles.stepperInput, isDesktop && styles.stepperInputDesktop, estiloQtdSemQuebra(it.qtdExib != null ? String(it.qtdExib) : formatQtdBR(qExib), styles.stepperInput)]}
                          placeholder="0"
                          accessibilityLabel={`Quantidade de ${it.nome} em ${unSub}`}
                          {...selecionarTudoAoFocarProps(Platform.OS)}
                          {...PROPS_ARRASTE_ROLA_PAGINA}
                        />
                        <TouchableOpacity
                          style={styles.stepperBtn}
                          onPress={() => alterarQuantidadeSub(index, formatQtdBR(somarQtd(qExib, passo)))}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Icon name="plus" size={14} color={colors.text} />
                        </TouchableOpacity>
                      </View>
                    );
                  }
                  return (
                    <View style={styles.stepper}>
                      <TouchableOpacity
                        style={styles.stepperBtn}
                        onPress={() => alterarQuantidade(index, formatQtdBR(somarQtd(qtd, -passo)))}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <Icon name="minus" size={14} color={colors.text} />
                      </TouchableOpacity>
                      <TextInput
                        ref={(el) => { itemQtyRefs.current[`${it.tipo}-${it.id}`] = el; }}
                        value={typeof it.quantidade === 'number' ? formatQtdBR(it.quantidade) : String(it.quantidade)}
                        onChangeText={(v) => alterarQuantidade(index, v)}
                        keyboardType="decimal-pad"
                        style={[styles.stepperInput, isDesktop && styles.stepperInputDesktop, estiloQtdSemQuebra(typeof it.quantidade === 'number' ? formatQtdBR(it.quantidade) : String(it.quantidade), styles.stepperInput)]}
                        placeholder="0"
                        {...selecionarTudoAoFocarProps(Platform.OS)}
                        {...PROPS_ARRASTE_ROLA_PAGINA}
                      />
                      <TouchableOpacity
                        style={styles.stepperBtn}
                        onPress={() => alterarQuantidade(index, formatQtdBR(somarQtd(qtd, passo)))}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <Icon name="plus" size={14} color={colors.text} />
                      </TouchableOpacity>
                    </View>
                  );
                })()}
                {(() => {
                  const textoUnidade = (() => {
                    if (it.sub && subUnidadeExibicao(it.unidade, qtd, true)) return subUnidadeExibicao(it.unidade, qtd, true);
                    if (it.tipo === 'materia_prima') {
                      const mp = allMaterias.find(m => m.id === it.id);
                      return shortUnidade(mp?.unidade_medida || it.unidade, 'materia_prima');
                    }
                    if (it.tipo === 'embalagem') {
                      const em = allEmbalagens.find(e => e.id === it.id);
                      return shortUnidade(em?.unidade_medida || it.unidade, 'embalagem') || 'un';
                    }
                    if (it.tipo === 'preparo') {
                      const pr = allPreparos.find(p => p.id === it.id);
                      return shortUnidade(pr?.unidade_medida || it.unidade, 'preparo');
                    }
                    return it.unidade;
                  })();
                  // Tour v7 desktop (016): ingrediente em kg/L — o chip alterna
                  // g ↔ kg (mL ↔ L). Só a exibição muda; grava na unidade dele.
                  const chip = it.tipo === 'materia_prima' ? unidadesDoChip(it) : null;
                  if (!chip) {
                    return (
                      <View style={styles.unidadeBadge}>
                        <Text style={styles.unidadeBadgeText}>{textoUnidade}</Text>
                      </View>
                    );
                  }
                  return (
                    <TouchableOpacity
                      onPress={() => alternarUnidadeItem(index)}
                      style={[styles.unidadeBadge, styles.unidadeBadgeTroca]}
                      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Quantidade em ${chip.agora}. Tocar para usar ${chip.proxima}`}
                    >
                      <Text style={styles.unidadeBadgeText}>{chip.agora}</Text>
                      <Icon name="repeat" size={10} color={colors.primary} duotone={false} />
                    </TouchableOpacity>
                  );
                })()}
                <TouchableOpacity
                  onPress={() => removerItem(index)}
                  style={styles.itemDeleteBtn}
                  hitSlop={hitSlopPara(23)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remover ${it.nome}`}
                >
                  <Icon name="trash-2" size={15} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

            </View>
          );
        })}

        {(itens.length > 0 || isProduto) && (
          <View style={styles.resumo}>
            <View style={styles.resumoHeader}>
              <Icon name="dollar-sign" size={14} color={colors.primary} />
              <Text style={styles.resumoTitle}>{isProduto ? 'Para onde vai o preço' : 'Quanto custa a receita'}</Text>
            </View>
            {isProduto ? (
              <>
                {/* Rodada 5 (E09): resumo como lista simples, lido num olhar:
                    Ingredientes / Contas do mês / Taxas / Perdas / Lucro = Preço.
                    Sem "sobra líquida", "lucro bruto" nem "margem". */}
                {pricingPronto && precoEfetivo > 0 ? (() => {
                  // Tour desktop v6 (014): com prejuízo, o prejuízo não é mais
                  // uma fatia do preço. As partes somam o custo e, à parte,
                  // quanto o preço não cobre (src/utils/paraOndeVaiPreco.js).
                  const conta = paraOndeVaiPreco({
                    ingredientes: cmvUnitario, contas: despFixasValor, taxas: despVarValor,
                    perdas: perdasValor, lucro: lucroLiquido, preco: precoEfetivo, temEmbalagem: custoEmbalagens > 0,
                  });
                  const rotuloPreco = `Preço${usandoSugerido ? ' sugerido' : ''}`;
                  return (
                    <View style={styles.analiseBox}>
                      {conta.partes.map((l) => (
                        <View key={l.k} style={styles.analiseLinha}>
                          <Text style={styles.analiseLabel}>{l.rotulo}</Text>
                          <Text style={styles.analiseValor}>{formatCurrency(l.valor)}</Text>
                        </View>
                      ))}
                      {conta.prejuizo ? (
                        <>
                          <View style={[styles.analiseLinha, styles.analiseLinhaTotal]}>
                            <Text style={[styles.analiseLabel, styles.analiseLabelTotal]}>= Custo de cada venda</Text>
                            <Text style={[styles.analiseValor, { color: colors.text, fontWeight: '700' }]}>{formatCurrency(conta.custoTotal)}</Text>
                          </View>
                          <View style={styles.analiseLinha}>
                            <Text style={styles.analiseLabel}>{rotuloPreco}</Text>
                            <Text style={styles.analiseValor}>{formatCurrency(conta.preco)}</Text>
                          </View>
                          <Text
                            style={[styles.analiseLabel, { color: colors.error, fontWeight: '700', marginTop: 4 }]}
                            accessibilityLabel={`O preço de ${formatCurrency(conta.preco)} não cobre o custo: faltam ${formatCurrency(conta.falta)} em cada venda`}
                          >
                            {`O preço de ${formatCurrency(conta.preco)} não cobre: faltam ${formatCurrency(conta.falta)} em cada venda`}
                          </Text>
                        </>
                      ) : (
                        <>
                          <View style={styles.analiseLinha}>
                            <Text style={styles.analiseLabel}>Lucro</Text>
                            <Text style={[styles.analiseValor, { color: colors.success, fontWeight: '700' }]}>
                              {formatCurrency(conta.lucro)}
                            </Text>
                          </View>
                          <View style={[styles.analiseLinha, styles.analiseLinhaTotal]}>
                            <Text style={[styles.analiseLabel, styles.analiseLabelTotal]}>= {rotuloPreco}</Text>
                            <Text style={[styles.analiseValor, { color: colors.text, fontWeight: '700' }]}>{formatCurrency(conta.preco)}</Text>
                          </View>
                        </>
                      )}
                    </View>
                  );
                })() : (
                  <View style={styles.analiseBox}>
                    <View style={styles.analiseLinha}>
                      <Text style={styles.analiseLabel}>Custo {tipoVenda === 'unidade' ? 'de cada unidade' : `do ${tipoVenda === 'kg' ? 'kg' : 'litro'}`}</Text>
                      <Text style={styles.analiseValor}>{formatCurrency(cmvUnitario)}</Text>
                    </View>
                    <View style={styles.analiseLinha}>
                      <Text style={styles.analiseLabel}>Preço sugerido{sugeridoSemFixos ? ' *' : ''}</Text>
                      <Text style={styles.analiseValor}>{!pricingPronto ? (pricingConfigErro ? '—' : '…') : precoSugerido > 0 ? formatCurrency(precoSugerido) : '—'}</Text>
                    </View>
                  </View>
                )}
                {pricingPronto && usandoSugerido && (
                  <Text style={[styles.analiseHintText, { flex: 0, marginTop: 4 }]}>
                    Sem preço de venda, a conta usa o preço sugerido; coloque o seu preço para ver o lucro de verdade.
                  </Text>
                )}
                {!pricingPronto && (
                  pricingConfigErro ? (
                    <TouchableOpacity
                      style={styles.analiseHint}
                      activeOpacity={0.7}
                      onPress={loadPricingConfig}
                      accessibilityRole="button"
                      accessibilityLabel="Tentar carregar o Financeiro de novo"
                    >
                      <Icon name="alert-circle" size={11} color={colors.error} />
                      <Text style={styles.analiseHintText}>
                        <Text>Não foi possível carregar seu Financeiro. </Text>
                        <Text style={{ color: colors.primary }}>Tentar de novo</Text>
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.analiseHintText}>Calculando com seu Financeiro…</Text>
                  )
                )}
                {precoVendaNum > 0 && precoSugerido > 0 && Math.abs(diffSugerido) > 0.005 && (
                  // Tour desktop v6 (023): era "▼ Abaixo do sugerido (R$ −1,00)" em
                  // azul, com sinal de menos. Agora texto simples: abaixo em cor de
                  // atenção, acima em cinza neutro, sempre com o valor positivo.
                  <Text style={[styles.resumoComparacao, {
                    color: diffSugerido > 0 ? colors.textSecondary : (colors.warningDark || colors.warning),
                  }]}>
                    {diffSugerido > 0
                      ? `${formatCurrency(diffSugerido)} acima do sugerido`
                      : `${formatCurrency(Math.abs(diffSugerido))} abaixo do sugerido`}
                  </Text>
                )}
                {/* Item B — aviso NÃO-bloqueante. Quando o "Sugerido" é a
                    estimativa sem despesas fixas (Financeiro ainda não
                    preenchido), deixamos claro que falta incluir os custos
                    fixos, sem travar o fluxo. Tocar leva ao Financeiro pra
                    refinar — mas é opcional, o preço já está calculado. */}
                {somaPercInviavel && (
                  <TouchableOpacity
                    style={styles.analiseHint}
                    activeOpacity={0.7}
                    onPress={() => {
                      try { onClose && onClose(); } catch {}
                      try { navigation.navigate('Mais', { screen: 'FinanceiroMain', initial: false }); } catch {}
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="A soma de gastos, taxas e lucro passou de 100% do preço. Revise o Financeiro."
                  >
                    <Icon name="alert-triangle" size={11} color={colors.error} />
                    <Text style={styles.analiseHintText}>
                      <Text>A soma de gastos, taxas e lucro passou de 100% do preço. </Text>
                      <Text style={{ color: colors.primary }}>Revise o Financeiro.</Text>
                    </Text>
                  </TouchableOpacity>
                )}
                {sugeridoSemFixos && (
                  <TouchableOpacity
                    style={styles.analiseHint}
                    activeOpacity={0.7}
                    onPress={() => {
                      try { onClose && onClose(); } catch {}
                      try { navigation.navigate('Mais', { screen: 'FinanceiroMain', initial: false }); } catch {}
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Preencher Financeiro para incluir despesas fixas no preço sugerido"
                  >
                    <Icon name="info" size={11} color={colors.textSecondary} />
                    <Text style={styles.analiseHintText}>
                      <Text>* Estimativa sem suas despesas fixas (aluguel, salários, etc.). </Text>
                      <Text style={{ color: colors.primary }}>Preencha o Financeiro</Text>
                      <Text> para o preço completo.</Text>
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <View style={styles.resumoGrid}>
                <View style={styles.resumoCell}>
                  <Text style={styles.resumoLabel}>Custo total</Text>
                  <Text style={styles.resumoValue}>{formatCurrency(custoTotal)}</Text>
                </View>
                {(() => {
                  // Bug fix — custo por grama arredondava pra R$ 0,00 (custo/g < 1
                  // centavo). Exibimos por kg (g), por L (mL/L) ou por unidade (un),
                  // que é legível. Cálculo do save (custoTotal) não muda — só a EXIBIÇÃO.
                  const rend = parseInputValue(rendimentoTotalPrep);
                  const tipoPrep = getTipoUnidade(unidadeMedidaPrep || 'g');
                  // Unidade legível de exibição + fator de conversão da base.
                  let labelUn, fator;
                  if (tipoPrep === 'unidade') { labelUn = 'un'; fator = 1; }
                  else if (tipoPrep === 'volume') { labelUn = 'L'; fator = unidadeMedidaPrep === 'L' ? 1 : 1000; }
                  else { labelUn = 'kg'; fator = unidadeMedidaPrep === 'kg' ? 1 : 1000; }
                  const custoPorUn = rend > 0 ? (custoTotal / rend) * fator : 0;
                  return (
                    <View style={styles.resumoCell}>
                      <Text style={styles.resumoLabel}>Custo / {labelUn}</Text>
                      <Text style={styles.resumoValue}>
                        {rend > 0 ? formatCurrency(custoPorUn) : '—'}
                      </Text>
                    </View>
                  );
                })()}
              </View>
            )}
          </View>
        )}
        {isProduto && (() => {
          // Nome/preço vêm de allEmbalagens (fonte viva); `e.nome` é só o que
          // estava no rascunho. Embalagem que não está mais na lista foi apagada.
          const linhasDelivery = embalagensDelivery.map(e => {
            const emb = allEmbalagens.find(x => x.id === e.id) || null;
            const preco = emb ? safeNum(emb.preco_unitario) : 0;
            const apagada = !emb && allEmbalagens.length > 0;
            return {
              id: e.id,
              quantidade: e.quantidade,
              nome: emb?.nome || e.nome || (apagada ? 'Embalagem apagada' : 'Embalagem'),
              apagada,
              preco,
              custo: preco * (parseInputValue(e.quantidade) || 0),
            };
          });
          const custoEmbsDelivery = linhasDelivery.reduce((a, l) => a + l.custo, 0);
          const custoDeliveryTotal = custoDelivery({
            cmv: cmvUnitario,
            embalagemDeliveryPreco: custoEmbsDelivery,
            embalagemDeliveryQtd: 1,
          });
          const mudarQtdDelivery = (id, v) => setEmbalagensDelivery(prev => prev.map(e => (e.id === id ? { ...e, quantidade: aceitarDigitacaoQuantidade(e.quantidade, v) } : e)));
          const removerDelivery = (id) => {
            setEmbalagensDelivery(prev => prev.filter(e => e.id !== id));
            setEmbalagemDeliveryOrigem('manual');
          };
          return (
            <View style={styles.resumo}>
              <View style={styles.resumoHeader}>
                <Icon name="truck" size={14} color={colors.primary} />
                <Text style={styles.resumoTitle}>Delivery</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}>
                <Text style={{ fontSize: 14, color: colors.text, fontFamily: fontFamily.medium }}>Vende no delivery?</Text>
                <Switch
                  value={deliveryOn}
                  onValueChange={setDeliveryOn}
                  trackColor={{ false: colors.border, true: colors.success + '50' }}
                  thumbColor={deliveryOn ? colors.success : colors.disabled}
                  accessibilityRole="switch"
                  accessibilityLabel="Vende no delivery?"
                />
              </View>
              {deliveryOn && (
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
                    <View
                      key={l.id}
                      style={{
                        flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
                        backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
                        borderRadius: borderRadius.sm, paddingVertical: 6, paddingHorizontal: spacing.sm, marginBottom: 6,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 14, color: l.apagada ? colors.error : colors.text }} numberOfLines={1}>{l.nome}</Text>
                        <Text style={{ fontSize: fonts.tiny, color: colors.textSecondary }} numberOfLines={1}>
                          {l.apagada ? 'Não existe mais — remova da lista' : `${formatCurrency(l.preco)} cada • ${formatCurrency(l.custo)} no pedido`}
                        </Text>
                      </View>
                      <TextInput
                        value={String(l.quantidade ?? '')}
                        onChangeText={(v) => mudarQtdDelivery(l.id, v)}
                        keyboardType="decimal-pad"
                        {...selecionarTudoAoFocarProps(Platform.OS)}
                        {...PROPS_ARRASTE_ROLA_PAGINA}
                        accessibilityLabel={`Quantidade de ${l.nome}`}
                        style={[ESTILO_QTD_DELIVERY, estiloQtdSemQuebra(String(l.quantidade ?? ''), ESTILO_QTD_DELIVERY)]}
                        placeholder="1"
                        placeholderTextColor={colors.placeholder}
                      />
                      <TouchableOpacity
                        onPress={() => removerDelivery(l.id)}
                        hitSlop={hitSlopPara(24)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remover ${l.nome} do delivery`}
                        style={{ padding: 4 }}
                      >
                        <Icon name="x" size={16} color={colors.error} />
                      </TouchableOpacity>
                    </View>
                  ))}
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                      borderWidth: 1, borderColor: colors.primary + '60', borderStyle: 'dashed',
                      borderRadius: borderRadius.sm, padding: spacing.sm + 2, marginBottom: spacing.sm,
                    }}
                    onPress={() => { setEmbDeliveryPickerBusca(''); setEmbDeliveryPickerVisible(true); }}
                    accessibilityRole="button"
                    accessibilityLabel="Adicionar embalagens do delivery"
                  >
                    <Icon name="plus" size={14} color={colors.primary} />
                    <Text style={{ fontSize: 14, color: colors.primary, fontFamily: fontFamily.semiBold }}>
                      {linhasDelivery.length > 0 ? 'Adicionar mais embalagens' : 'Adicionar embalagens'}
                    </Text>
                  </TouchableOpacity>
                  {custoEmbsDelivery > 0 && (
                    <Text style={{ fontSize: fonts.small, color: colors.text, marginBottom: spacing.xs }}>
                      Custo no delivery: {formatCurrency(cmvUnitario)} + {formatCurrency(custoEmbsDelivery)} de {linhasDelivery.length > 1 ? 'embalagens' : 'embalagem'} = <Text style={{ fontFamily: fontFamily.semiBold }}>{formatCurrency(custoDeliveryTotal)}</Text>
                    </Text>
                  )}
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
                    <Text style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 16, flex: 1, minWidth: 180 }}>
                      Escolha todas que vão no pedido (marmita, sacola, talher). Não tem a embalagem cadastrada? Cadastre aqui sem sair da ficha.
                    </Text>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: colors.primary + '40', backgroundColor: colors.primary + '10' }}
                      onPress={() => abrirCadastroEmbalagem('delivery')}
                      accessibilityRole="button"
                      accessibilityLabel="Cadastrar nova embalagem para o delivery"
                    >
                      <Icon name="plus" size={11} color={colors.primary} duotone={false} />
                      <Icon name="package" size={11} color={colors.primary} duotone={false} />
                      <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.primary }}>Cadastrar embalagem</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          );
        })()}
      </View>
    );
  }

  // Custos
  const custoTotal = itens.reduce((acc, it) => acc + safeNum(it.custoUnit) * parseQuantidadeBROrZero(it.quantidade), 0);
  const custoInsumos = itens.filter(i => i.tipo === 'materia_prima').reduce((a, i) => a + safeNum(i.custoUnit) * safeNum(i.quantidade), 0);
  const custoPreparos = itens.filter(i => i.tipo === 'preparo').reduce((a, i) => a + safeNum(i.custoUnit) * safeNum(i.quantidade), 0);
  const custoEmbalagens = itens.filter(i => i.tipo === 'embalagem').reduce((a, i) => a + safeNum(i.custoUnit) * safeNum(i.quantidade), 0);
  const precoVendaNum = parseMoneyBROrZero(precoVenda);
  // Para produto unidade: custo por unidade = custoTotal / rendimento_unidades; pra kg/litro: por kg/L
  const divisor = isProduto
    ? (tipoVenda === 'unidade'
        ? Math.max(1, parseInputValue(rendimentoUnidades))
        : Math.max(0.001, parseInputValue(rendimentoTotalProd)))
    : 1;
  const cmvUnitario = isProduto ? custoTotal / divisor : custoTotal;
  // Item B (redesenho de ativação) — preço sugerido SEM gate de Financeiro.
  //
  // Antes: precoSugerido dependia de pricingConfig.markup > 0. Sem o Financeiro
  // preenchido (sem faturamento → despFixasPerc = 0, ou sem lucro_desejado →
  // markup = 0), o "Sugerido" caía em 0 e o usuário leigo via só um CTA
  // "Defina sua margem →" ANTES de qualquer valor — um muro de jargão.
  //
  // Filosofia do app ("não inventa preços"): NÃO fabricamos um número arbitrário.
  // Calculamos um sugerido VÁLIDO tratando os custos fixos como 0 (CMV + margem
  // alvo + despesas variáveis). É uma estimativa honesta sem despesas fixas, e
  // avisamos isso de forma NÃO-bloqueante (ver analiseHint abaixo).
  //
  // - Caminho com Financeiro: pricingConfig.markup já embute fixos reais →
  //   usamos exatamente ele (não altera o motor correto).
  // - Caminho sem Financeiro: fallback markup com fixos=0, mantendo o lucro
  //   alvo (default 15% — mesmo default já usado em pricingConfig.lucroDesejado
  //   e no ProdutoFormScreen) e as variáveis reais, se houver.
  // Enquanto a config não chega (ou falhou), nada que dependa dela é exibido.
  const pricingPronto = !isProduto || pricingConfig != null;
  const pc = pricingConfig || { despFixasPerc: 0, despVarPerc: 0, lucroDesejado: 0, markup: 0, margemSeguranca: 0 };
  const temFinanceiro = isProduto && pc.despFixasPerc > 0;
  // Mesma regra da ficha completa e do PDF: margem própria do produto só se
  // > 0; senão a do Financeiro (15% quando ela não foi preenchida).
  const lucroAlvoEfetivo = margemDoProduto(margemProdutoSalva, pc.lucroDesejado);
  const temMargemPropria = lucroAlvoEfetivo !== margemDoProduto(null, pc.lucroDesejado);
  const markupConta = temMargemPropria
    ? calcMarkup(pc.despFixasPerc, pc.despVarPerc, lucroAlvoEfetivo)
    : pc.markup;
  // Sem Financeiro, despFixasPerc já é 0, então markupConta É a estimativa
  // sem fixos. Com Financeiro, markupConta = 0 significa que gastos do mês +
  // taxas + lucro somam 100% ou mais do preço: NÃO caímos mais num markup sem
  // os fixos (isso escondia custo em silêncio e mostrava um sugerido baixo
  // demais). Nesse caso não há sugerido e mostramos o aviso abaixo.
  const somaPercInviavel = isProduto && pricingPronto && !(markupConta > 0);
  const markupParaSugerido = isProduto && !somaPercInviavel ? markupConta : 0;
  const precoSugerido = isProduto && pricingPronto && markupParaSugerido > 0
    ? arredondarPrecoSugerido(calcPrecoSugerido(cmvUnitario, markupParaSugerido, pc.margemSeguranca || 0))
    : 0;
  // true quando o "Sugerido" exibido é a estimativa sem despesas fixas.
  const sugeridoSemFixos = isProduto && precoSugerido > 0 && !temFinanceiro;
  // Análise sobre o preço de venda informado (ou sugerido se vazio)
  // Sessão 28.9 — Auditoria P0-02: usar funções centrais (mesma fonte que telas)
  const precoEfetivo = precoVendaNum > 0 ? precoVendaNum : precoSugerido;
  const despFixasValor = precoEfetivo * pc.despFixasPerc;
  const despVarValor = precoEfetivo * pc.despVarPerc;
  // Perdas (margem_seguranca) entram no sugerido e saem do lucro (a conta da Home).
  const perdasValor = cmvUnitario * (pc.margemSeguranca || 0);
  const vendaCalc = calcLucroVendaConfig(precoEfetivo, cmvUnitario, pc);
  const lucroLiquido = precoEfetivo > 0 ? vendaCalc.lucro : -(cmvUnitario + perdasValor);
  const lucroLiquidoPerc = vendaCalc.margem;
  const lucroLiquidoPercMeta = vendaCalc.margemParaMeta;
  const cmvPerc = calcCMVPercentual(cmvUnitario, precoEfetivo);
  // Bruto e líquido sobre o MESMO preço: sem preço digitado, os dois saem do
  // sugerido (antes "Lucro bruto R$ -36,98" no preço 0 ao lado de uma "Sobra
  // líquida" positiva calculada no sugerido).
  const usandoSugerido = isProduto && !(precoVendaNum > 0) && precoSugerido > 0;
  const lucroUnit = isProduto && precoEfetivo > 0 ? precoEfetivo - cmvUnitario : 0;
  // margem bruta (sem despesas) — usada no header do Resumo. Em %.
  const margem = isProduto && precoEfetivo > 0 ? calcMargem(precoEfetivo, cmvUnitario) * 100 : 0;
  const diffSugerido = precoVendaNum - precoSugerido;
  const avaliacaoPrecoModal = isProduto && precoVendaNum > 0
    ? avaliarPrecoDaFicha({ preco: precoVendaNum, sugerido: precoSugerido, gravado: precoGravadoModal, confirmado: precoConfirmadoModal })
    : null;
  const precoModalPendente = !!(avaliacaoPrecoModal && avaliacaoPrecoModal.precisaConfirmar);

  // Salvar
  async function salvar() {
    // Só leitura (fim do teste / pagamento vencido): abre a assinatura.
    if (!exigirEscrita()) return;
    if (salvandoRef.current) return;
    salvandoRef.current = true;
    try {
      await salvarImpl();
    } finally {
      salvandoRef.current = false;
    }
  }

  async function salvarImpl() {
    if (isEditing && cargaEdicaoFalhouRef.current) {
      setErro('Não conseguimos carregar esta ficha — nada foi salvo nem apagado. Feche e abra de novo.');
      return;
    }
    if (!isProduto) {
      const faltaNome = !nome.trim();
      const faltaRend = !((parseInputValue(rendimentoTotalPrep) || 0) > 0);
      if (faltaNome || faltaRend) {
        setErroNomePrep(faltaNome);
        setErroRendimentoPrep(faltaRend);
        setErro(null);
        if (!faltaNome && faltaRend) setTimeout(() => { try { rendePrepRef.current?.focus?.(); } catch (_) {} }, 0);
        return;
      }
    }
    if (!nome.trim()) {
      setErro('Nome é obrigatório');
      return;
    }
    // Produto: campos obrigatórios pra não criar ficha sem custo/preço.
    if (isProduto) {
      if (itens.length === 0) {
        setErro('Adicione pelo menos um item (ingrediente ou receita base) à ficha.');
        return;
      }
      const rendOk = tipoVenda === 'unidade'
        ? (parseInputValue(rendimentoUnidades) || 0) > 0
        : (parseInputValue(rendimentoTotalProd) || 0) > 0;
      if (!rendOk) {
        setErro(tipoVenda === 'unidade'
          ? 'Informe quantas unidades a receita rende.'
          : 'Informe o rendimento total da receita.');
        return;
      }
      // Preço vazio não bloqueia mais: salva o sugerido, ou sem preço (ver precoAoSalvar).
    }
    // Tour 11 (G02d): receita base sem rendimento salvava com 0 (o custo por
    // kg virava a receita inteira). Rendimento > 0 é obrigatório.
    // Tour 13 (G02d): a faixa de erro do rodapé fazia a folha subir ~100 px e o
    // foco ia para o nome. Agora o aviso fica ao lado do campo (mesma linha,
    // nada se mexe) e o foco vai para o rendimento.
    if (!isProduto && !((parseInputValue(rendimentoTotalPrep) || 0) > 0)) {
      setErroRendimentoPrep(true);
      setErro(null);
      setTimeout(() => { try { rendePrepRef.current?.focus?.(); } catch (_) {} }, 0);
      return;
    }
    if (!isProduto && !isEditing && itens.length === 0 && !confirmouSemItensRef.current) {
      confirmouSemItensRef.current = true;
      setErro('A receita base está sem ingredientes. Use a busca para adicionar, ou toque em Salvar de novo para salvar assim.');
      return;
    }
    // Web re-check v3 (01): não grava um preço fora do normal sem confirmar.
    if (precoModalPendente) {
      setErro('Confira o preço de venda: toque em Corrigir ou em "É isso mesmo".');
      return;
    }
    const precoResolvido = isProduto ? resolverPrecoAoSalvar(precoVendaNum, precoSugerido, { texto: precoVenda, editando: !!editId }) : null;
    if (precoResolvido && precoResolvido.origem === 'zerado' && Number(precoGravadoModal) > 0 && !confirmouSemPrecoRef.current) {
      confirmouSemPrecoRef.current = true;
      setErro(`Ficar sem preço de venda? O preço salvo era ${formatCurrency(Number(precoGravadoModal))}. Toque em Salvar de novo para ficar sem preço, ou digite o preço.`);
      return;
    }
    const precoParaSalvar = precoResolvido ? precoResolvido.preco : precoVendaNum;
    // Tour v8 (d-light-44, Android 52): edição sem mudança nenhuma não regrava
    // a ficha nem recalcula os combos — "✓ Salvo" na hora e fecha.
    let semMudanca = false;
    try {
      semMudanca = nadaMudouNoFormulario({
        editando: isEditing,
        snapshotPronto: !!snapshotReadyRef.current,
        snapshotInicial: initialSnapshotRef.current,
        snapshotAtual: buildFormSnapshot(),
        precoResolvido: precoResolvido ? precoResolvido.preco : null,
        precoNoForm: precoResolvido ? precoVendaNum : null,
      });
    } catch (_) { semMudanca = false; }
    if (semMudanca) {
      setErro(null);
      await pulso.pulsar().then(() => { if (onClose) onClose(); });
      return;
    }
    setSaving(true);
    setErro(null);
    try {
      const db = await getDatabase();
      let savedId = editId;

      if (isProduto) {
        const unidadeRendimentoDb = TIPO_VENDA_MAP_TO_DB[tipoVenda];
        const rendTotal = tipoVenda === 'unidade' ? 1 : parseInputValue(rendimentoTotalProd) || 0;
        const rendUn = tipoVenda === 'unidade' ? (parseInputValue(rendimentoUnidades) || 1) : 1;
        // "Vende no delivery?" desligado, ou ligado sem embalagem escolhida, grava
        // tudo NULL. A lista vai em embalagens_delivery; o par legado recebe o
        // PRIMEIRO item (abas com a versão anterior do app continuam lendo certo).
        // Embalagem que não existe mais é descartada — o par legado tem FK e o
        // save falharia. Só filtra com a lista de embalagens carregada (não vazia).
        const idsEmbalagens = new Set(allEmbalagens.map(e => e.id));
        const embsDeliveryToSave = deliveryOn
          ? normalizarEmbalagensDelivery(
              embalagensDelivery
                .filter(e => idsEmbalagens.size === 0 || idsEmbalagens.has(e.id))
                .map(e => ({ id: e.id, qtd: parseInputValue(e.quantidade) > 0 ? parseInputValue(e.quantidade) : 1 }))
            )
          : null;
        const embDeliveryIdToSave = embsDeliveryToSave ? embsDeliveryToSave[0].id : null;
        const embDeliveryQtdToSave = embsDeliveryToSave ? embsDeliveryToSave[0].qtd : null;

        // Sessão 28.x — P1 perda de dados: sem transação no web, o padrão antigo
        // (DELETE pai → INSERT novos) destruía a receita se um INSERT falhasse.
        // Novo padrão: insere primeiro, captura ids antigos, apaga depois; se um
        // insert da junction PRINCIPAL falhar, faz rollback manual das linhas novas
        // e mantém as antigas intactas. Sem WHERE IN (DELETE id=? em loop).
        let oldIngIds = [], oldPrepIds = [], oldEmbIds = [];
        if (isEditing) {
          await db.runAsync(
            `UPDATE produtos SET nome=?, categoria_id=?, rendimento_total=?, unidade_rendimento=?, rendimento_unidades=?,
             preco_venda=?, embalagem_delivery_id=?, embalagem_delivery_quantidade=?, embalagens_delivery=? WHERE id=?`,
            [nome.trim(), categoriaId, rendTotal, unidadeRendimentoDb, rendUn, precoParaSalvar, embDeliveryIdToSave, embDeliveryQtdToSave, embsDeliveryToSave, editId]
          );
          savedId = editId;
          // Captura ids das linhas ANTIGAS (NÃO deleta ainda). getAllAsync devolve
          // [] em erro — tratar isso como "sem linhas antigas" inseria a composição
          // nova sem apagar a antiga (dobrava). rowsOrThrow aborta antes dos INSERTs.
          oldIngIds = rowsOrThrow(await db.getAllAsync('SELECT id FROM produto_ingredientes WHERE produto_id = ?', [editId]));
          oldPrepIds = rowsOrThrow(await db.getAllAsync('SELECT id FROM produto_preparos WHERE produto_id = ?', [editId]));
          oldEmbIds = rowsOrThrow(await db.getAllAsync('SELECT id FROM produto_embalagens WHERE produto_id = ?', [editId]));
        } else {
          const result = await db.runAsync(
            `INSERT INTO produtos (nome, categoria_id, rendimento_total, unidade_rendimento, rendimento_unidades,
             tempo_preparo, preco_venda, margem_lucro_produto, validade_dias, temp_congelado, tempo_congelado,
             temp_refrigerado, tempo_refrigerado, temp_ambiente, tempo_ambiente,
             modo_preparo, observacoes, embalagem_delivery_id, embalagem_delivery_quantidade, embalagens_delivery) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [
              nome.trim(), categoriaId, rendTotal, unidadeRendimentoDb, rendUn,
              0, precoParaSalvar, 0, 0, 0, 0,
              0, 0, 0, 0,
              '', '',
              embDeliveryIdToSave, embDeliveryQtdToSave, embsDeliveryToSave,
            ]
          );
          savedId = result.lastInsertRowId;
        }

        // Insere as linhas NOVAS guardando seus ids por junction (pra rollback).
        const insertedRows = [];
        try {
          for (const it of itens) {
            if (it.tipo === 'materia_prima') {
              const r = await db.runAsync('INSERT INTO produto_ingredientes (produto_id, materia_prima_id, quantidade_utilizada) VALUES (?,?,?)',
                [savedId, it.id, parseQuantidadeBROrZero(it.quantidade)]);
              insertedRows.push({ tabela: 'produto_ingredientes', id: r.lastInsertRowId });
            } else if (it.tipo === 'preparo') {
              const r = await db.runAsync('INSERT INTO produto_preparos (produto_id, preparo_id, quantidade_utilizada) VALUES (?,?,?)',
                [savedId, it.id, parseQuantidadeBROrZero(it.quantidade)]);
              insertedRows.push({ tabela: 'produto_preparos', id: r.lastInsertRowId });
            } else if (it.tipo === 'embalagem') {
              const r = await db.runAsync('INSERT INTO produto_embalagens (produto_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)',
                [savedId, it.id, parseQuantidadeBROrZero(it.quantidade)]);
              insertedRows.push({ tabela: 'produto_embalagens', id: r.lastInsertRowId });
            }
          }
        } catch (insErr) {
          if (isEditing) {
            // ROLLBACK: apaga as linhas NOVAS recém-inseridas, uma a uma. As ANTIGAS
            // continuam intactas (nunca foram deletadas). Não fecha o modal.
            for (const r of insertedRows) {
              try { await db.runAsync(`DELETE FROM ${r.tabela} WHERE id = ?`, [r.id]); } catch (_) {}
            }
            setSaving(false);
            setErro('Não foi possível salvar. Sua receita anterior foi mantida — tente de novo.');
            return;
          }
          // Criação: não há receita antiga a proteger; deixa o catch externo tratar.
          throw insErr;
        }

        // Todos os inserts da junction principal deram certo → só agora apaga as antigas
        // (uma a uma, sem WHERE IN). Só no modo edição.
        if (isEditing) {
          for (const r of oldIngIds) await db.runAsync('DELETE FROM produto_ingredientes WHERE id = ?', [r.id]);
          for (const r of oldPrepIds) await db.runAsync('DELETE FROM produto_preparos WHERE id = ?', [r.id]);
          for (const r of oldEmbIds) await db.runAsync('DELETE FROM produto_embalagens WHERE id = ?', [r.id]);
        }
      } else {
        const rend = parseInputValue(rendimentoTotalPrep) || 1;
        const custoPorKg = calcCustoPorKgPreparo(custoTotal, rend, unidadeMedidaPrep || 'g');
        // Sessão 28.x — P1 perda de dados (mesmo padrão do produto): captura ids
        // antigos, insere os novos, e só apaga os antigos no fim. Junction PRINCIPAL
        // = preparo_ingredientes (rollback aborta). embalagens e subpreparos são
        // opcionais/silenciosas (schema legado): falha nelas NÃO aborta nem dá rollback.
        let oldIngIds = [], oldEmbIds = [], oldSubIds = [];
        let unidadeMudouPrep = false;
        // Ficha técnica (antes só na tela cheia PreparoForm).
        const fp = fichaPrep || {};
        const validadePrep = (() => { const n = parseDecimalBROrZero(fp.validade_dias); return n > 0 ? Math.round(n) : 0; })();
        const fichaVals = [fp.modo_preparo || '', fp.observacoes || '', validadePrep,
          fp.temp_congelado || '', fp.tempo_congelado || '', fp.temp_refrigerado || '', fp.tempo_refrigerado || '', fp.temp_ambiente || '', fp.tempo_ambiente || ''];
        // Tour v6 (item 2): mesma composição de quando abriu → não regrava as
        // linhas (cada linha era uma ida à rede no web).
        const itensAntes = isEditing ? itensDoSnapshot(initialSnapshotRef.current) : null;
        const regravarComposicao = !isEditing || composicaoMudou(itensAntes, (itens || []).map((it) => ({ tipo: it.tipo, id: it.id, quantidade: it.quantidade })));
        if (isEditing) {
          // Troca g↔kg / mL↔L converte as quantidades desta receita base nos
          // produtos, outras receitas e delivery (mesma regra do PreparoForm).
          let unidadeAntes = unidadeSalvaPrepRef.current;
          try {
            const atual = await db.getFirstAsync('SELECT unidade_medida FROM preparos WHERE id = ?', [editId]);
            if (atual?.unidade_medida) unidadeAntes = atual.unidade_medida;
          } catch (_) { /* fica a unidade da carga */ }
          unidadeMudouPrep = unidadeCanonica(unidadeAntes) !== unidadeCanonica(unidadeMedidaPrep);
          const fatorUso = fatorTrocaUnidade(unidadeAntes, unidadeMedidaPrep);
          let conversao = null;
          if (fatorUso && fatorUso !== 1) conversao = await converterUsosDoPreparo(db, editId, fatorUso);
          try {
            await db.runAsync(
              `UPDATE preparos SET nome=?, categoria_id=?, rendimento_total=?, unidade_medida=?, custo_total=?, custo_por_kg=?,
               modo_preparo=?, observacoes=?, validade_dias=?, temp_congelado=?, tempo_congelado=?, temp_refrigerado=?, tempo_refrigerado=?, temp_ambiente=?, tempo_ambiente=? WHERE id=?`,
              [nome.trim(), categoriaId, rend, unidadeMedidaPrep, custoTotal, custoPorKg, ...fichaVals, editId]
            );
          } catch (e) {
            if (conversao) await conversao.reverter();
            throw e;
          }
          unidadeSalvaPrepRef.current = unidadeMedidaPrep;
          savedId = editId;
          // Captura ids das linhas ANTIGAS (NÃO deleta ainda). Erro de leitura
          // aborta antes dos INSERTs (ver produto acima). As três leituras são
          // independentes: vão juntas.
          if (regravarComposicao) {
            const [ri, re, rs] = await Promise.all([
              db.getAllAsync('SELECT id FROM preparo_ingredientes WHERE preparo_id = ?', [editId]),
              db.getAllAsync('SELECT id FROM preparo_embalagens WHERE preparo_id = ?', [editId]),
              db.getAllAsync('SELECT id FROM preparo_subpreparos WHERE preparo_id = ?', [editId]),
            ]);
            oldIngIds = rowsOrThrow(ri);
            oldEmbIds = rowsOrThrow(re);
            oldSubIds = rowsOrThrow(rs);
          }
        } else {
          // Bug tutorial 05 (defesa): só grava categoria que existe em
          // categorias_preparos — senão a FK recusa o INSERT inteiro.
          const categoriaPreparoId = await resolveCategoriaId(categoriaId, categorias,
            (id) => db.getFirstAsync('SELECT id FROM categorias_preparos WHERE id = ?', [id]));
          const result = await db.runAsync(
            `INSERT INTO preparos (nome, categoria_id, rendimento_total, unidade_medida, custo_total, custo_por_kg,
             modo_preparo, observacoes, validade_dias, temp_congelado, tempo_congelado, temp_refrigerado, tempo_refrigerado, temp_ambiente, tempo_ambiente) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [nome.trim(), categoriaPreparoId, rend, unidadeMedidaPrep, custoTotal, custoPorKg, ...fichaVals]
          );
          savedId = result.lastInsertRowId;
        }
        if (regravarComposicao) {
          // Insere as linhas NOVAS. Só a junction PRINCIPAL (preparo_ingredientes)
          // entra em insertedRows e pode abortar/rollback. embalagens e subpreparos
          // mantêm o try/catch silencioso (opcionais; schema legado pode não ter).
          // Tour v6 (item 2): cada tabela vai num lote só (inserirVarios usa o
          // insertManyAsync do wrapper no web), em vez de uma ida por linha.
          const insertedRows = [];
          const linhasIng = [], linhasEmb = [], linhasSub = [];
          for (const it of itens) {
            // Sessão 28.37: bloqueio anti-ciclo direto (CHECK do banco também bloqueia,
            // mas damos feedback antes de mandar). Edição que tenta adicionar A→A.
            if (it.tipo === 'preparo' && isEditing && it.id === editId) {
              try { showToast('Uma receita base não pode usar ela mesma como ingrediente', 'alert-circle', 3500); } catch (_) {}
              continue;
            }
            const q = parseQuantidadeBROrZero(it.quantidade);
            if (it.tipo === 'materia_prima') linhasIng.push([savedId, it.id, q, safeNum(it.custoUnit) * q]);
            else if (it.tipo === 'embalagem') linhasEmb.push([savedId, it.id, q]);
            else if (it.tipo === 'preparo') linhasSub.push([savedId, it.id, q, safeNum(it.custoUnit) * q]);
          }
          try {
            const rs = await inserirVarios(db, 'INSERT INTO preparo_ingredientes (preparo_id, materia_prima_id, quantidade_utilizada, custo) VALUES (?,?,?,?)', linhasIng);
            (rs || []).forEach((r) => { if (r?.lastInsertRowId != null) insertedRows.push({ tabela: 'preparo_ingredientes', id: r.lastInsertRowId }); });
          } catch (insErr) {
            if (isEditing) {
              // ROLLBACK: apaga as linhas NOVAS (só a junction principal foi rastreada).
              // As ANTIGAS continuam intactas. Não fecha o modal.
              await Promise.all(insertedRows.map((r) => db.runAsync(`DELETE FROM ${r.tabela} WHERE id = ?`, [r.id]).catch(() => {})));
              setSaving(false);
              setErro('Não foi possível salvar. Sua receita anterior foi mantida — tente de novo.');
              return;
            }
            // Criação: sem receita antiga a proteger; deixa o catch externo tratar.
            throw insErr;
          }
          // D-20 / Sessão 28.37: embalagens e sub-receitas (silencioso se o schema não tiver).
          await Promise.all([
            inserirVarios(db, 'INSERT INTO preparo_embalagens (preparo_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)', linhasEmb)
              .catch((e) => { if (typeof console !== 'undefined') console.warn('[EntityCreateModal preparo_embalagens]', e?.message || e); }),
            inserirVarios(db, 'INSERT INTO preparo_subpreparos (preparo_id, sub_preparo_id, quantidade_utilizada, custo) VALUES (?,?,?,?)', linhasSub)
              .catch((e) => { if (typeof console !== 'undefined') console.warn('[EntityCreateModal preparo_subpreparos]', e?.message || e); }),
          ]);

          // Todos os inserts da junction principal deram certo → só agora apaga as
          // antigas (sem WHERE IN; uma por id, todas juntas). Só no modo edição.
          // embalagens/subpreparos são silenciosas (schema legado pode não ter a tabela).
          if (isEditing) {
            await Promise.all([
              ...oldIngIds.map((r) => db.runAsync('DELETE FROM preparo_ingredientes WHERE id = ?', [r.id])),
              ...oldEmbIds.map((r) => db.runAsync('DELETE FROM preparo_embalagens WHERE id = ?', [r.id]).catch(() => {})),
              ...oldSubIds.map((r) => db.runAsync('DELETE FROM preparo_subpreparos WHERE id = ?', [r.id]).catch(() => {})),
            ]);
          }
        }
        // Unidade trocada: recalcula esta receita, as que a usam e os combos.
        if (unidadeMudouPrep) {
          try {
            const { cascadeFromPreparo } = await import('../services/cascadeRecalc');
            await cascadeFromPreparo(db, editId);
          } catch (e) { if (typeof console !== 'undefined') console.warn('[EntityCreateModal.cascadeUnidade]', e?.message || e); }
        }
        // Outras telas (Produtos, Home, Combos) releem o custo.
        try {
          // 1.0.2: sem limpar o cache inteiro (deixava o app lento); a gravação
          // pelo wrapper já apaga só as leituras das tabelas mudadas.
          const { notifyDataChanged } = await import('../utils/dataSync');
          notifyDataChanged('preparos');
          notifyDataChanged('produtos');
        } catch (_) {}
      }

      // Revisão UX (7): o "Salvar" só volta a aceitar toque depois do pulso
      // (antes piscava ligado durante as esperas abaixo).
      // Sessão 28.36: se o preparo recém-criado veio de "+ Preparo" dentro de
      // um produto pai, anexa o preparo ao draft do produto. Só roda quando
      // estamos no MODO PREPARO e tem um produto pai esperando.
      if (savedId && !isProduto && mode === 'preparo') {
        try {
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
          if (raw) {
            const info = JSON.parse(raw);
            if (info?.draft && info?.mode === 'produto' && info?.pendingAddType === 'preparo') {
              const existingItens = info.draft.itens || [];
              // 28.38 BUG FIX: custoUnit pra preparo = custo_por_kg * 1g = custo por 1 unidade.
              // Usa calcCustoPreparo pra fazer a conversão correta.
              // Mesmo rendimento usado ao gravar o preparo acima. O `rend` de lá é
              // local daquele bloco; referenciá-lo aqui lançava ReferenceError e o
              // preparo recém-criado não entrava no rascunho do produto.
              const rend = parseInputValue(rendimentoTotalPrep) || 1;
              const custoPorKg = calcCustoPorKgPreparo(custoTotal, rend, unidadeMedidaPrep || 'g');
              const custoUnit = calcCustoPreparo(custoPorKg, 1, unidadeMedidaPrep || 'g');
              const novoItem = {
                tipo: 'preparo',
                id: savedId,
                nome: nome.trim(),
                quantidade: 0,
                custoUnit,
                unidade: unidadeMedidaPrep || 'g',
              };
              const updated = {
                ...info,
                draft: { ...info.draft, itens: [...existingItens, novoItem] },
                pendingAddType: undefined,
              };
              await AsyncStorage.setItem('reopenEntityModalAfterEdit', JSON.stringify(updated));
            }
          }
        } catch (e) { console.warn('[EntityCreateModal.preparo.autoAddToProductDraft]', e); }
      }
      // Área 4 — toast de confirmação após salvar preparo (cobre tanto criação
      // quanto edição via EntityCreateModal mode='preparo'). Produto fica
      // a cargo da Área que cuida dele.
      if (!isProduto) {
        // Tour v8 (Android 53): acima do "+" flutuante da lista.
        try { showToast('Receita base salva', 'check-circle', undefined, { alto: true }); } catch (_) {}
      }
      if (isProduto && savedId && precoResolvido) {
        const aviso = avisoPrecoAoSalvar(precoResolvido, formatCurrency);
        if (aviso) { try { showToast(aviso, 'info', 5000); } catch (_) {} }
      }
      if (isProduto && savedId) {
        // R1 — earned moment após o 1º produto salvo. Tour v5 (184): antes o
        // pedido do sistema abria no meio do salvar, sem explicação. Agora o
        // app explica primeiro, depois que a tela fecha (convidarDepois:
        // uma vez na vida por reasonKey; no-op sem suporte).
        try { convidarDepois('primeiro_produto'); } catch (_) {}
      }
      await pulso.pulsar();
      setSaving(false);
      onSaved && onSaved(savedId);
      onClose && onClose();
    } catch (e) {
      setSaving(false);
      const msg = e?.isDbReadError
        ? 'Não foi possível salvar. Sua receita anterior foi mantida — verifique a conexão e tente de novo.'
        : ((e && e.message) ? e.message : 'Erro ao salvar');
      setErro(msg);
      if (typeof console !== 'undefined' && console.error) console.error('[EntityCreateModal.salvar]', e);
    }
  }

  async function criarCategoria() {
    if (!novaCatNome.trim()) return;
    try {
      const db = await getDatabase();
      const tabela = isProduto ? 'categorias_produtos' : 'categorias_preparos';
      const result = await db.runAsync(`INSERT INTO ${tabela} (nome, icone) VALUES (?, ?)`, [novaCatNome.trim(), 'tag']);
      const newId = result.lastInsertRowId;
      const cats = await db.getAllAsync(`SELECT * FROM ${tabela} ORDER BY nome`);
      setCategorias(cats || []);
      setCategoriaId(newId);
      setNovaCatMode(false);
      setNovaCatNome('');
      setShowCatPicker(false);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[EntityCreateModal.criarCategoria]', e);
    }
  }

  // Bug B fix — renomeia categoria no DB e recarrega lista.
  async function renomearCategoria(catId, novoNome) {
    const nomeFinal = String(novoNome || '').trim();
    if (!nomeFinal) return;
    try {
      const db = await getDatabase();
      const tabela = isProduto ? 'categorias_produtos' : 'categorias_preparos';
      await db.runAsync(`UPDATE ${tabela} SET nome = ? WHERE id = ?`, [nomeFinal, catId]);
      const cats = await db.getAllAsync(`SELECT * FROM ${tabela} ORDER BY nome`);
      setCategorias(cats || []);
      setEditingCat(null);
      setEditingCatNome('');
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[EntityCreateModal.renomearCategoria]', e);
    }
  }

  // Bug B fix — solicita exclusão de categoria. Conta quantos itens estão
  // dentro pra mostrar prompt de cascade ("Mover X para Sem categoria?").
  async function solicitarExclusaoCategoria(catId, catNome) {
    try {
      const db = await getDatabase();
      const tabelaItens = isProduto ? 'produtos' : 'preparos';
      const rows = await db.getAllAsync(
        `SELECT COUNT(*) as count FROM ${tabelaItens} WHERE categoria_id = ?`,
        [catId]
      );
      const count = (rows && rows[0] && rows[0].count) || 0;
      setConfirmDeleteCat({ id: catId, nome: catNome, count });
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[EntityCreateModal.solicitarExclusaoCategoria]', e);
      setConfirmDeleteCat({ id: catId, nome: catNome, count: 0 });
    }
  }

  // Bug B fix — exclui categoria e move itens órfãos pra "Sem categoria".
  async function confirmarExclusaoCategoria() {
    if (!confirmDeleteCat) return;
    const catId = confirmDeleteCat.id;
    try {
      const db = await getDatabase();
      const tabela = isProduto ? 'categorias_produtos' : 'categorias_preparos';
      const tabelaItens = isProduto ? 'produtos' : 'preparos';
      // Move itens da categoria removida pra "Sem categoria" (NULL).
      await db.runAsync(`UPDATE ${tabelaItens} SET categoria_id = NULL WHERE categoria_id = ?`, [catId]);
      await db.runAsync(`DELETE FROM ${tabela} WHERE id = ?`, [catId]);
      const cats = await db.getAllAsync(`SELECT * FROM ${tabela} ORDER BY nome`);
      setCategorias(cats || []);
      // Se a categoria recém-excluída estava selecionada no form, limpa a seleção.
      if (categoriaId === catId) setCategoriaId(null);
      setConfirmDeleteCat(null);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[EntityCreateModal.confirmarExclusaoCategoria]', e);
      setConfirmDeleteCat(null);
    }
  }

  // Picker filter
  // Sessão 28.19: normaliza busca pra ignorar acentos e cedilha (açaí ↔ acai, ç ↔ c, etc)
  const _normalize = (s) => String(s || '').replace(/[çÇ]/g, (c) => (c === 'Ç' ? 'C' : 'c')).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const termo = _normalize(busca);
  const tipoOn = (t) => !filtroTipo || filtroTipo === t;
  const filteredMaterias = tipoOn('materia_prima') ? allMaterias.filter(m => !termo || _normalize(m.nome).includes(termo) || _normalize(m.marca || '').includes(termo)) : [];
  // Sessão 28.37 BUG FIX: antes só mostrava preparos em mode='produto' (guard
  // `isProduto`). Resultado: ao criar/editar um preparo via cascada/popup, os
  // próprios preparos do usuário não apareciam no picker — então a feature
  // "preparo dentro de preparo" ficava invisível. Agora mostra em ambos os modos.
  // Em mode='preparo' EDITANDO, exclui o próprio preparo (evita ciclo direto A→A;
  // o backend tem CHECK constraint + showToast guard como backstop pra ciclos
  // indiretos, mas o filtro na UI já remove o caso óbvio).
  const filteredPreparos = tipoOn('preparo')
    ? allPreparos.filter(p => {
        if (!isProduto && isEditing && p.id === editId) return false;
        if (termo && !_normalize(p.nome).includes(termo)) return false;
        return true;
      })
    : [];
  // D-20 (sessão 28.13): embalagens disponíveis em produto E preparo (preparos que precisam armazenar — pote, saco, etc)
  const filteredEmbalagens = (tipoOn('embalagem')) ? allEmbalagens.filter(e => !termo || _normalize(e.nome).includes(termo)) : [];

  // Tour v6 (020): preço com a unidade ("R$ 4,99/kg", "R$ 0,63/un") e nome
  // longo com dica (title) no navegador.
  function sufixoPrecoBase(tipo, item) {
    if (tipo === 'embalagem') return '/un';
    const t = getTipoUnidade(item?.unidade_medida || 'g');
    return t === 'peso' ? '/kg' : t === 'volume' ? '/L' : '/un';
  }
  function renderRow(item, key, tipo, custoFn) {
    const custo = custoFn ? custoFn(item) : 0;
    return (
      <TouchableOpacity
        key={key}
        style={styles.addItemRow}
        onPress={() => adicionarItem(tipo, item)}
        activeOpacity={0.65}
        accessibilityRole="button"
        accessibilityLabel={`Adicionar ${item.nome}`}
      >
        {/* Rodada 5 (G04): sem selo de tipo; a lista já está agrupada por tipo. */}
        <Text style={styles.addItemName} numberOfLines={1} ref={refTituloWeb(item.nome)}>{item.nome}</Text>
        {custo > 0 && (
          <Text style={styles.addItemCusto}>{formatCurrency(custo)}{sufixoPrecoBase(tipo, item)}</Text>
        )}
        <View style={styles.addItemPlusBtn}>
          <Icon name="plus" size={12} color={colors.primary} duotone={false} />
        </View>
      </TouchableOpacity>
    );
  }

  // Tour v6 (231): "+ Ingrediente" abria direto o cadastro, e quem já tinha o
  // ingrediente cadastrava de novo. Agora abre o seletor daquele tipo (lista
  // aberta, com "Cadastrar novo" no topo); sem nada cadastrado, vai direto ao
  // cadastro.
  const CADASTRAR_NOVO = {
    materia_prima: { label: 'Cadastrar novo ingrediente', abrir: () => setNestedInsumoVisible(true) },
    preparo: { label: 'Cadastrar nova receita base', abrir: () => setNestedPreparoVisible(true) },
    embalagem: { label: 'Cadastrar nova embalagem', abrir: () => abrirCadastroEmbalagem('itens') },
  };
  function escolherOuCadastrar(tipo) {
    const lista = tipo === 'materia_prima' ? allMaterias : tipo === 'preparo' ? allPreparos : allEmbalagens;
    if (!lista || lista.length === 0) { CADASTRAR_NOVO[tipo].abrir(); return; }
    setBusca('');
    // Só o produto tem os chips de tipo (no preparo não teria como voltar a "Tudo").
    if (isProduto) setFiltroTipo(tipo);
    setCatExpanded(p => ({ ...p, [tipo]: true }));
  }

  function renderCatBlock(key, label, items, mapFn) {
    if (!items || items.length === 0) return null;
    const expanded = !!termo || catExpanded[key];
    const novo = CADASTRAR_NOVO[key];
    return (
      <View style={styles.catBlock}>
        <TouchableOpacity
          style={styles.catHeader}
          onPress={() => toggleCat(key)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
        >
          <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={14} color={colors.textSecondary} />
          <Text style={styles.catHeaderLabel}>{label}</Text>
          <View style={styles.catHeaderCount}>
            <Text style={styles.catHeaderCountText}>{items.length}</Text>
          </View>
        </TouchableOpacity>
        {expanded && novo && (
          <TouchableOpacity
            style={styles.addItemRow}
            onPress={novo.abrir}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={novo.label}
          >
            <Icon name="plus" size={12} color={colors.primary} duotone={false} />
            <Text style={[styles.addItemName, { color: colors.primary, fontFamily: fontFamily.semiBold }]} numberOfLines={1}>{novo.label}</Text>
          </TouchableOpacity>
        )}
        {expanded && items.map(mapFn)}
      </View>
    );
  }

  const catObj = categorias.find(c => c.id === categoriaId);
  const catLabel = catObj ? catObj.nome : 'Selecione uma categoria';

  const tituloModal = isEditing
    ? (nome ? nome : (isProduto ? 'Editar produto' : 'Editar receita base'))
    : (isProduto ? 'Novo produto' : 'Nova receita base');
  const iconModal = isProduto ? 'tag' : 'pot';

  // Sessão 28.50 + Bug C fix — proteção contra perda de dados (dirty check
  // inteligente). ANTES: qualquer campo preenchido disparava o alerta, mesmo
  // em modo edição (onde os campos JÁ estão preenchidos sem o user ter
  // tocado em nada). Também não detectava "reverter ao valor original".
  // AGORA: compara snapshot inicial (capturado após mount/load) com o estado
  // atual via deep-equal (JSON.stringify de objeto normalizado). Reverter um
  // campo ao valor inicial NÃO conta mais como dirty.
  const hasUnsavedDraft = (() => {
    // E10: num cadastro NOVO, categoria/rendimento/tipo de venda chegam sozinhos
    // depois do snapshot (carga assíncrona) e o "Mudanças não salvas" aparecia
    // sem a pessoa ter mexido. Só conta o que ela escreveu: nome (diferente do
    // sugerido), preço ou itens.
    if (!isEditing) {
      const nomeDigitado = String(nome || '').trim();
      const nomeSugerido = String(nomeInicial || '').trim().slice(0, 80);
      return (!!nomeDigitado && nomeDigitado !== nomeSugerido)
        || !!String(precoVenda || '').trim()
        || (itens || []).length > 0;
    }
    if (!snapshotReadyRef.current) return false; // ainda carregando
    if (initialSnapshotRef.current == null) return false;
    try {
      return buildFormSnapshot() !== initialSnapshotRef.current;
    } catch {
      return false;
    }
  })();
  // Walkthrough 2026-10: modo de preparo, validade, conservação e observações
  // da ficha técnica só existem no form completo (ProdutoForm / PreparoForm),
  // que ficava escondido. Atalho no modal de edição: fecha e abre o form.
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  // Ação depois de descartar (ex.: abrir a ficha completa); null = só fechar.
  const descarteDepoisRef = useRef(null);
  // Troca de unidade do rendimento numa receita base JÁ salva: mesma família
  // (g↔kg) converte os usos ao salvar; famílias diferentes (g↔ml↔un) avisam
  // quantas receitas usam essa receita base antes de trocar.
  const escolherUnidadePrep = async (u) => {
    const salva = unidadeSalvaPrepRef.current;
    if (isEditing && editId && salva && unidadeCanonica(u) !== unidadeCanonica(unidadeMedidaPrep) && trocaPrecisaAviso(salva, u)) {
      let n = null;
      try { n = await contarReceitasDoPreparo(await getDatabase(), editId); } catch (_) { n = null; }
      if (n !== 0) {
        setAvisoTrocaPrep({ unidade: u, mensagem: mensagemTrocaFamilia(n, salva, u, 'Essa receita base') });
        return;
      }
    }
    setUnidadeMedidaPrep(u);
  };
  const setFicha = (k) => (v) => setFichaPrep((f) => ({ ...f, [k]: v }));
  const abrirFichaCompleta = () => {
    const ir = () => {
      try { onClose && onClose(); } catch {}
      setTimeout(() => {
        try {
          navigation.navigate(isProduto ? 'ProdutoForm' : 'PreparoForm', { id: editId });
        } catch (e) {
          if (typeof console !== 'undefined') console.warn('[EntityCreateModal.abrirFichaCompleta]', e);
        }
      }, 0);
    };
    if (!hasUnsavedDraft) { ir(); return; }
    // Tour v5 (153/178): mesma janela de descartar, com a Precí (sem Alert).
    descarteDepoisRef.current = ir;
    setConfirmarDescarte(true);
  };

  // Tour 12 (G02f): "Cancelar" numa receita base nova já preenchida
  // descartava na hora. Agora o Cancelar, o X, o voltar e o toque fora
  // perguntam no modal do app (mesmo padrão do "Descartar este combo?").
  const handleBackdropPress = () => {
    if (saving) return;
    if (!hasUnsavedDraft) { onClose && onClose(); return; }
    descarteDepoisRef.current = null;
    setConfirmarDescarte(true);
  };
  const descartarEFechar = () => {
    setConfirmarDescarte(false);
    const depois = descarteDepoisRef.current;
    descarteDepoisRef.current = null;
    if (depois) depois(); else if (onClose) onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isDesktop ? 'fade' : 'slide'}
      onRequestClose={handleBackdropPress}
    >
      <TecladoNoModal>
      <TouchableOpacity
        style={[styles.overlay, !isDesktop && styles.overlayMobile]}
        activeOpacity={1}
        onPress={handleBackdropPress}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.content, isDesktop ? styles.contentDesktop : styles.contentMobile]}
          onPress={() => {}}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Icon name={iconModal} size={18} color={colors.primary} duotone={false} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>{tituloModal}</Text>
              {/* Tour v7 desktop (014): carregando (sem nome ainda) o título já diz
                  "Editar …"; o subtítulo só aparece quando o título é o nome. */}
              {isEditing && !!nome && <Text style={styles.subtitleHeader}>{isProduto ? 'Editar produto' : 'Editar receita base'}</Text>}
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleBackdropPress}
              hitSlop={hitSlopPara(32)}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
            >
              <Icon name="x" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Body */}
          {/* Sessão 28.35: scrollbar visível (showsVerticalScrollIndicator removido)
              — usuário no PC com touchpad não tinha affordance pra rolar a página
              dentro do modal. RN-Web esconde a barra com `={false}`, e em alguns
              touchpads Windows o gesto de dois dedos só funciona quando o browser
              registra que existe scrollbar visível. */}
          <ScrollView keyboardShouldPersistTaps={TOQUES_COM_TECLADO}
            ref={corpoRef}
            onLayout={isDesktop && Platform.OS === 'web' ? (e) => setAlturaCorpo(e?.nativeEvent?.layout?.height || 0) : undefined}
            style={styles.body}
            contentContainerStyle={[
              { paddingBottom: spacing.md },
              isDesktop && styles.bodyTwoCol,
            ]}
          >
            {preenchendo ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 48 }} accessibilityLiveRegion="polite">
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.itensHint, { marginLeft: 8 }]}>Colocando os ingredientes da receita...</Text>
              </View>
            ) : (cargaRegistroFalhou && isEditing && !loading) ? (
              <View style={{ paddingVertical: spacing.md }}>
                <PreciSemConexao
                  onRetry={loadForEdit}
                  texto={isProduto
                    ? 'Não consegui abrir este produto agora. Quando a internet voltar, toque em Tentar de novo. Nada foi apagado.'
                    : 'Não consegui abrir esta receita base agora. Quando a internet voltar, toque em Tentar de novo. Nada foi apagado.'}
                />
              </View>
            ) : (loading && isEditing) ? (
              // Tour 20 (rodada 21): editando, o formulário vazio ("Ex: Massa de
              // pizza", "Nenhum item disponível") aparecia ~1,5 s antes dos dados.
              <View style={{ paddingVertical: spacing.md, gap: 14 }} accessibilityLabel={isProduto ? 'Carregando o produto' : 'Carregando a receita base'} accessibilityLiveRegion="polite">
                <Skeleton width={140} height={12} />
                <Skeleton height={40} />
                <Skeleton width={180} height={12} />
                <Skeleton height={40} />
                <Skeleton width={120} height={12} />
                <Skeleton height={52} />
                <Skeleton height={52} />
                <Skeleton height={52} />
              </View>
            ) : (<>
            {/* Coluna esquerda — Form */}
            <View style={isDesktop ? styles.colLeft : null}>
              <SomenteLeituraFaixa />
              {/* Tour v5 (176, 126/127): a Precí no topo do formulário. No
                  produto novo ela oferece a IA (o botão é o do balão); nos
                  outros casos explica a tela. Uma Precí por tela. */}
              {isProduto && !isEditing && typeof onMontarComIA === 'function' ? (
                <PreciDica
                  naJanela
                  texto="Escreva o nome e a nossa IA monta a receita e o preço, ou preencha abaixo do seu jeito."
                  reacao="calcula"
                  botao={{ texto: 'Montar com a nossa IA', onPress: () => onMontarComIA(nome.trim()) }}
                  style={{ marginBottom: spacing.sm }}
                />
              ) : (() => {
                const f = isProduto
                  // Tour desktop v6 (053): produto no prejuízo avisa ('fraco'), não dá dica genérica.
                  ? falaFormProduto({ editando: isEditing, prejuizo: precoVendaNum > 0 && lucroLiquido < 0 })
                  : falaFormReceitaBase({ editando: isEditing, erros: { nome: erroNomePrep, rendimento_total: erroRendimentoPrep } });
                return <PreciDica naJanela texto={f.texto} reacao={f.reacao} titulo={f.titulo} tom={f.tom} style={{ marginBottom: spacing.sm }} />;
              })()}
              <InputField
                label={isProduto ? 'Nome do produto' : 'Nome da receita base'}
                value={nome}
                onChangeText={(v) => { setNome(v); if (erroNomePrep) setErroNomePrep(false); }}
                error={!isProduto && erroNomePrep}
                placeholder={exemploDoCadastro(isProduto ? 'produto' : 'receitaBase', segmentoConta)}
              />

              {/* Categoria — Sessão 28.37: mostra dot colorido pra padronizar com MateriaPrimaForm */}
              <Text style={styles.fieldLabel}>Categoria</Text>
              <TouchableOpacity
                style={styles.catSelect}
                onPress={() => setShowCatPicker(true)}
                accessibilityRole="button"
                accessibilityLabel="Selecionar categoria"
              >
                {(() => {
                  if (!catObj) return null;
                  const idx = categorias.findIndex(c => c.id === catObj.id);
                  const dotColor = idx >= 0 ? corDaCategoria(categorias[idx].nome) : COR_SEM_CATEGORIA;
                  return <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dotColor, marginRight: 8 }} />;
                })()}
                <Text style={[styles.catSelectText, !catObj && { color: colors.textSecondary }, { flex: 1 }]}>
                  {catLabel}
                </Text>
                <Icon name="chevron-down" size={16} color={colors.textSecondary} />
              </TouchableOpacity>

              {isProduto ? (
                <>
                  {/* Como você vende? */}
                  <Text style={styles.fieldLabel}>Como você vende?</Text>
                  <View style={styles.vendaChipsRow}>
                    {[
                      { label: 'Por unidade', value: 'unidade', icon: 'box' },
                      { label: 'Por kg',      value: 'kg',      icon: 'package' },
                      { label: 'Por litro',   value: 'litro',   icon: 'droplet' },
                    ].map(opt => {
                      const active = tipoVenda === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          style={[styles.vendaChip, active && styles.vendaChipActive]}
                          onPress={() => setTipoVenda(opt.value)}
                          activeOpacity={0.7}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                        >
                          <Icon name={opt.icon} size={13} color={active ? '#fff' : colors.textSecondary} style={{ marginRight: 4 }} />
                          <Text style={[styles.vendaChipText, active && styles.vendaChipTextActive]}>{opt.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {tipoVenda === 'unidade' ? (
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <View style={{ flex: 1 }}>
                        <InputField
                          label="Unidades por receita"
                          value={rendimentoUnidades}
                          onChangeText={(v) => setRendimentoUnidades((ant) => aceitarDigitacaoQuantidade(ant, v))}
                          keyboardType="decimal-pad"
                          placeholder="Ex: 10"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <InputField
                          label="Preço de venda /un (R$)"
                          value={precoVenda}
                          onChangeText={(v) => setPrecoVenda((ant) => aceitarDigitacaoDinheiro(ant, v))}
                          inputRef={precoModalRef}
                          error={precoModalPendente}
                          keyboardType="decimal-pad"
                          placeholder={precoSugerido > 0 ? precoSugerido.toFixed(2).replace('.', ',') : '0,00'}
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <View style={{ flex: 1 }}>
                        <InputField
                          label={`Rendimento total (${tipoVenda === 'kg' ? 'kg' : 'L'})`}
                          value={rendimentoTotalProd}
                          onChangeText={(v) => setRendimentoTotalProd((ant) => aceitarDigitacaoQuantidade(ant, v))}
                          keyboardType="decimal-pad"
                          placeholder={tipoVenda === 'kg' ? 'Ex: 1,2' : 'Ex: 5'}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <InputField
                          label={`Preço por ${tipoVenda === 'kg' ? 'kg' : 'litro'} (R$)`}
                          value={precoVenda}
                          onChangeText={(v) => setPrecoVenda((ant) => aceitarDigitacaoDinheiro(ant, v))}
                          inputRef={precoModalRef}
                          error={precoModalPendente}
                          keyboardType="decimal-pad"
                          placeholder={precoSugerido > 0 ? precoSugerido.toFixed(2).replace('.', ',') : '0,00'}
                        />
                      </View>
                    </View>
                  )}
                  {precoModalPendente && (
                    <View style={styles.precoConferir} accessibilityLiveRegion="polite">
                      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                        <Icon name="alert-triangle" size={18} color={COR_AVISO_PRECO} />
                        <Text style={styles.precoConferirT}>{textoPrecoForaDoNormal({ preco: precoVendaNum, referencia: avaliacaoPrecoModal.referencia, referenciaEhSugerido: avaliacaoPrecoModal.referenciaEhSugerido })} Ainda não salvamos este preço.</Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                        <TouchableOpacity onPress={() => { try { precoModalRef.current?.focus?.(); } catch (_) {} }} style={styles.precoConferirBtn} accessibilityRole="button" accessibilityLabel="Corrigir o preço">
                          <Text style={styles.precoConferirBtnT}>Corrigir</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => { setPrecoConfirmadoModal(precoVendaNum); setErro(null); }} style={[styles.precoConferirBtn, styles.precoConferirBtnSec]} accessibilityRole="button" accessibilityLabel={`Sim, o preço é ${formatCurrency(precoVendaNum)}`}>
                          <Text style={[styles.precoConferirBtnT, { color: COR_AVISO_PRECO }]}>É isso mesmo</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                  {/* Um toque copia o sugerido pro campo; vazio, ele é salvo sozinho. */}
                  {/* Tour desktop v6 (026): com o preço ACIMA do sugerido o botão
                      mandava baixar o preço sem explicar; aí some (a linha "acima
                      do sugerido" já conta). Só aparece para subir até o sugerido. */}
                  {precoSugerido > 0 && precoSugerido - precoVendaNum > 0.005 && (
                    <TouchableOpacity
                      onPress={() => {
                        setTrocaPreco({ anterior: precoVenda, novo: precoSugerido, n: Date.now() });
                        setPrecoVenda(precoSugerido.toFixed(2).replace('.', ','));
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end', paddingVertical: 4 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Usar o preço sugerido de ${formatCurrency(precoSugerido)}`}
                    >
                      <Icon name="zap" size={13} color={colors.primary} />
                      <Text style={{ fontSize: fonts.small, color: colors.primary, fontFamily: fontFamily.semiBold }}>
                        Usar sugerido: {formatCurrency(precoSugerido)}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {!(precoVendaNum > 0) && (
                    <Text style={{ fontSize: fonts.tiny, color: colors.textSecondary, marginTop: 2 }}>
                      {editId && Number(precoGravadoModal) > 0
                        ? 'Sem preço, o produto vai para a lista "Sem preço".'
                        : precoSugerido > 0
                        ? 'Deixou em branco? Salvamos com o preço sugerido.'
                        : 'Pode salvar sem preço e completar depois.'}
                    </Text>
                  )}
                </>
              ) : (
                <View style={{ marginTop: spacing.sm }}>
                  {/* Rodada 6 (G08): "Rende [500] g ml un" numa linha só, campo
                      estreito e chips da altura do campo (era rótulo + campo + rótulo). */}
                  <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 4 }]}>Quanto a receita rende</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 84 }}>
                      <InputField
                        value={rendimentoTotalPrep}
                        onChangeText={(v) => { setRendimentoTotalPrep((ant) => aceitarDigitacaoQuantidade(ant, v)); if (erroRendimentoPrep) setErroRendimentoPrep(false); }}
                        keyboardType="decimal-pad"
                        // Tour v6 (item 8): começa vazio; "0" parecia um valor já preenchido.
                        placeholder=""
                        error={erroRendimentoPrep}
                        style={{ marginBottom: 0 }}
                        inputStyle={{ textAlign: 'center' }}
                        inputRef={rendePrepRef}
                      />
                    </View>
                    {[{ k: 'g', l: 'g', label: 'Unidade gramas' }, { k: 'ml', l: 'ml', label: 'Unidade mililitros' }, { k: 'un', l: 'un', label: 'Unidade unidades' }].map(u => (
                      <TouchableOpacity
                        key={u.k}
                        style={[styles.unidadeChip, { flex: 0, minWidth: 44, paddingHorizontal: 8 }, unidadeCanonica(unidadeMedidaPrep) === unidadeCanonica(u.k) && styles.unidadeChipActive]}
                        onPress={() => escolherUnidadePrep(u.k)}
                        accessibilityRole="button"
                        accessibilityLabel={u.label}
                        accessibilityState={{ selected: unidadeCanonica(unidadeMedidaPrep) === unidadeCanonica(u.k) }}
                      >
                        <Text style={[styles.unidadeChipText, unidadeCanonica(unidadeMedidaPrep) === unidadeCanonica(u.k) && styles.unidadeChipTextActive]}>{u.l}</Text>
                      </TouchableOpacity>
                    ))}
                    {erroRendimentoPrep ? (
                      <Text
                        style={{ flex: 1, minWidth: 0, color: colors.error, fontSize: 12, lineHeight: 15, fontFamily: fontFamily.medium }}
                        numberOfLines={2}
                        accessibilityLiveRegion="polite"
                      >
                        Informe quanto rende (maior que zero).
                      </Text>
                    ) : null}
                  </View>
                </View>
              )}

              {/* Itens já adicionados — vêm ANTES do resumo pra deixar claro que
                  é preciso preencher quantidade de cada item antes de avaliar custos.
                  Área 4 (mobile): no mobile esse bloco é renderizado APÓS o picker
                  "Adicionar" (coluna direita), pra ordem ficar: form → adicionar → lista.
                  Aqui só renderiza no desktop. O bloco mobile fica no final. */}
              {!isMobile && renderItensEResumoBlock()}
              {!isMobile && !isProduto && renderFichaPrep()}
            </View>

            {/* Coluna direita — Picker */}
            <View style={isDesktop ? [styles.colRight, Platform.OS === 'web' && alturaCorpo > 0 && {
              position: 'sticky', top: 0, maxHeight: Math.max(240, alturaCorpo - spacing.sm), overflowY: 'auto',
            }] : null}>
              <Text style={styles.subtitle}>Adicionar</Text>
              {/* Sessão 28.32: botões pra CADASTRAR novo item (insumo, preparo, embalagem)
                  diretamente daqui. Antes user só podia escolher itens já cadastrados;
                  pra criar um novo precisava sair do modal, perder o draft e voltar.
                  Agora salva draft no AsyncStorage e navega — `reopenEntityModalAfterEdit`
                  já existe e o modal restaura automaticamente quando volta (Sessão 28.19). */}
              {(() => {
                // Sessão 28.x: a antiga helper `saveDraftAndNavigate` (que salvava
                // draft no AsyncStorage e navegava pra tela cheia) era CÓDIGO MORTO —
                // os botões abaixo agora abrem os formulários EMPILHADOS via
                // setNestedInsumoVisible / setNestedPreparoVisible / setNestedEmbalagemVisible
                // (Sessão 28.71). Removida pra não confundir.
                return (
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: colors.primary + '40', backgroundColor: colors.primary + '10' }}
                      // Sessão 28.71: abre o formulário completo de insumo EMPILHADO
                      // (modal por cima deste) em vez de navegar. Mantém todos os
                      // campos (estoque, fornecedor, fator de perda) porque reaproveita
                      // a MateriaPrimaFormScreen via ScreenInModal. O draft do
                      // produto/preparo permanece intacto (modal pai segue montado).
                      onPress={() => escolherOuCadastrar('materia_prima')}
                      accessibilityLabel="Adicionar ingrediente"
                    >
                      <Icon name="plus" size={11} color={colors.primary} duotone={false} />
                      <Icon name="shopping-bag" size={11} color={colors.primary} duotone={false} />
                      <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.primary }}>Ingrediente</Text>
                    </TouchableOpacity>
                    {/* Sessão 28.37: "+ Preparo" também em mode='preparo' (cascade
                        pra criar outro preparo que vai virar sub-ingrediente do atual).
                        Em produto: cria um preparo pra usar no produto.
                        Em preparo: cria um preparo pra usar dentro do preparo atual. */}
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: colors.primary + '40', backgroundColor: colors.primary + '10' }}
                      onPress={() => escolherOuCadastrar('preparo')}
                      accessibilityLabel="Adicionar receita base"
                    >
                      <Icon name="plus" size={11} color={colors.primary} duotone={false} />
                      <Icon name="pot" size={11} color={colors.primary} duotone={false} />
                      <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.primary }}>Receita base</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: colors.primary + '40', backgroundColor: colors.primary + '10' }}
                      // Sessão 28.71: abre o formulário completo de embalagem
                      // EMPILHADO (modal por cima) em vez de navegar — mesmo motivo
                      // do "+ Insumo". Reaproveita EmbalagemFormScreen via ScreenInModal.
                      onPress={() => escolherOuCadastrar('embalagem')}
                      accessibilityLabel="Adicionar embalagem"
                    >
                      <Icon name="plus" size={11} color={colors.primary} duotone={false} />
                      <Icon name="package" size={11} color={colors.primary} duotone={false} />
                      <Text style={{ fontSize: 11, fontFamily: fontFamily.semiBold, color: colors.primary }}>Embalagem</Text>
                    </TouchableOpacity>
                  </View>
                );
              })()}
              <SearchBar
                value={busca}
                onChangeText={setBusca}
                placeholder="Buscar..."
                inset="modal"
              />

              {/* Tour 7 (E10): uma linha só, com rolagem lateral (quebrava em 2 linhas). */}
              {isProduto && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.tipoFilterScroll}
                  contentContainerStyle={styles.tipoFilterRowScroll}
                  keyboardShouldPersistTaps="handled"
                >
                  {[
                    { key: 'todos', label: 'Tudo', icon: 'grid' },
                    { key: 'preparo', label: 'Receitas base', icon: 'pot' },
                    { key: 'materia_prima', label: 'Ingredientes', icon: 'shopping-bag' },
                    { key: 'embalagem', label: 'Embalagens', icon: 'package' },
                  ].map(opt => {
                    const isActive = (filtroTipo || 'todos') === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        style={[styles.tipoFilterChip, isActive && styles.tipoFilterChipActive]}
                        onPress={() => setFiltroTipo(opt.key === 'todos' ? null : opt.key)}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                      >
                        <Icon name={opt.icon} size={12} color={isActive ? '#fff' : colors.textSecondary} duotone={false} style={{ marginRight: 4 }} />
                        <Text style={[styles.tipoFilterChipText, isActive && styles.tipoFilterChipTextActive]}>{opt.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {(() => {
                const total = filteredMaterias.length + filteredPreparos.length + filteredEmbalagens.length;
                if (total === 0) {
                  return (
                    <Text style={styles.emptyResults}>
                      {termo ? `Nenhum resultado para “${busca}”` : 'Nenhum item disponível'}
                    </Text>
                  );
                }
                return (
                  <>
                    {renderCatBlock('preparo', 'Receitas base', filteredPreparos, (p) => renderRow(p, `prep-${p.id}`, 'preparo', (x) => calcCustoListaPreparo(x.custo_por_kg, x.unidade_medida)))}
                    {renderCatBlock('materia_prima', 'Ingredientes', filteredMaterias, (m) => renderRow(m, `mp-${m.id}`, 'materia_prima', (x) => safeNum(x.preco_por_kg)))}
                    {renderCatBlock('embalagem', 'Embalagens', filteredEmbalagens, (e) => renderRow(e, `emb-${e.id}`, 'embalagem', (x) => safeNum(x.preco_unitario)))}
                  </>
                );
              })()}
            </View>

            {/* Área 4 (mobile): lista de itens + resumo vai aqui no fim pra
                seguir ordem: form → adicionar → lista. */}
            {isMobile && renderItensEResumoBlock()}
            {isMobile && !isProduto && renderFichaPrep()}
            </>)}
          </ScrollView>

          {isProduto && isEditing && editId && navigation && (
            <TouchableOpacity
              onPress={abrirFichaCompleta}
              disabled={saving}
              accessibilityRole="link"
              accessibilityLabel="Editar informações da ficha técnica"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: spacing.md, minHeight: 40, borderTopWidth: 1, borderTopColor: colors.border }}
            >
              <Icon name="file-text" size={14} color={colors.primary} duotone={false} />
              {/* Rodada 6 (G08): uma linha só; a faixa mais baixa corta menos a lista. */}
              <Text style={{ flex: 1, minWidth: 0, color: colors.primary, fontFamily: fontFamily.semiBold, fontWeight: '600', fontSize: 13 }} numberOfLines={1}>
                Ficha técnica <Text style={{ color: colors.textSecondary, fontFamily: fontFamily.regular, fontWeight: '400', fontSize: 12 }}>(preparo, validade, como guardar)</Text>
              </Text>
              <Icon name="chevron-right" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          )}

          {/* Footer */}
          {erro && !(cargaRegistroFalhou && isEditing) && (
            <View style={styles.errorBanner}>
              <Icon name="alert-circle" size={14} color={colors.error} />
              <Text style={styles.errorText}>{erro}</Text>
            </View>
          )}
          {!tecladoAberto && (
          <View style={[styles.footer, Platform.OS !== 'web' && { paddingBottom: spacing.md + insets.bottom }]}>
            {/* Bug A fix — botão "Excluir" só visível em modo edição quando a
                tela mãe passa onRequestDelete. Fica à esquerda, separado dos
                botões Cancelar/Salvar pra não ser clicado por engano. */}
            {isEditing && typeof onRequestDelete === 'function' && (
              <TouchableOpacity
                style={{
                  paddingHorizontal: spacing.sm + 2,
                  minHeight: compact.buttonSecondaryHeight,
                  borderRadius: borderRadius.sm,
                  borderWidth: 1,
                  borderColor: (colors.error || '#dc2626') + '55',
                  backgroundColor: (colors.error || '#dc2626') + '0d',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginRight: 'auto',
                }}
                onPress={() => {
                  try {
                    onRequestDelete({ id: editId, nome: nome || '' });
                  } catch (e) {
                    if (typeof console !== 'undefined') console.warn('[EntityCreateModal.onRequestDelete]', e);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={isProduto ? 'Excluir produto' : 'Excluir receita base'}
                disabled={saving}
              >
                <Icon name="trash-2" size={14} color={colors.error || '#dc2626'} />
                <Text style={{ color: colors.error || '#dc2626', fontFamily: fontFamily.semiBold, fontWeight: '600', fontSize: fonts.small }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                  Excluir
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.btnSecondary}
              onPress={handleBackdropPress}
              accessibilityRole="button"
              accessibilityLabel="Cancelar"
              disabled={saving}
            >
              <Text style={styles.btnSecondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Cancelar</Text>
            </TouchableOpacity>
            <PressableAnimado
              style={[styles.btnPrimary, pulso.estilo]}
              onPress={salvar}
              onPressIn={pulso.aoPressionar}
              onPressOut={pulso.aoSoltar}
              accessibilityRole="button"
              accessibilityLabel={pulso.mostrando ? 'Salvo' : 'Salvar'}
              disabled={saving || loading || pulso.mostrando || (cargaRegistroFalhou && isEditing)}
            >
              <Icon name="check" size={14} color="#fff" />
              <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                {pulso.mostrando ? 'Salvo' : saving ? 'Salvando...' : 'Salvar'}
              </Text>
            </PressableAnimado>
          </View>
          )}
          <UndoToast
            key={trocaPreco?.n || 0}
            visible={!!trocaPreco && visible}
            icon="zap"
            message={trocaPreco ? `Preço trocado para ${formatCurrency(trocaPreco.novo)}` : ''}
            onUndo={() => { if (trocaPreco) setPrecoVenda(trocaPreco.anterior); setTrocaPreco(null); }}
            onTimeout={fimTrocaPreco}
            durationMs={DURACAO_DESFAZER_MS}
            style={styles.trocaPrecoToast}
          />
        </TouchableOpacity>
      </TouchableOpacity>

      {/* Modal de seleção/criação de categoria */}
      <Modal visible={showCatPicker} transparent animationType="fade" onRequestClose={() => { setShowCatPicker(false); setNovaCatMode(false); setEditingCat(null); }}>
        <TecladoNoModal>
        <TouchableOpacity
          style={styles.catModalOverlay}
          activeOpacity={1}
          onPress={() => { setShowCatPicker(false); setNovaCatMode(false); setEditingCat(null); }}
        >
          <TouchableOpacity activeOpacity={1} style={styles.catModalContent} onPress={() => {}}>
            {!novaCatMode ? (
              <>
                <Text style={styles.catModalTitle}>Categoria</Text>
                <ScrollView keyboardShouldPersistTaps={TOQUES_COM_TECLADO} style={{ maxHeight: 300 }}>
                  <TouchableOpacity
                    style={[styles.catRow, !categoriaId && styles.catRowActive]}
                    onPress={() => { setCategoriaId(null); setShowCatPicker(false); }}
                  >
                    {/* Sessão 28.37: padroniza com layout colorido do MateriaPrimaForm */}
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COR_SEM_CATEGORIA, marginRight: 4 }} />
                    <Text style={[styles.catRowText, !categoriaId && { color: colors.primary, fontFamily: fontFamily.bold }]}>Sem categoria</Text>
                    {!categoriaId && <Icon name="check" size={14} color={colors.primary} style={{ marginLeft: 'auto' }} />}
                  </TouchableOpacity>
                  {categorias.map((c, idx) => {
                    const dotColor = corDaCategoria(c.nome);
                    const isActive = categoriaId === c.id;
                    const isEditingThis = editingCat && editingCat.id === c.id;
                    // Bug B fix — modo edição inline: substitui a row pelo input.
                    if (isEditingThis) {
                      return (
                        <View key={c.id} style={[styles.catRow, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dotColor, marginRight: 4 }} />
                          <TextInput
                            style={[styles.catNovaInput, { flex: 1, marginTop: 0, paddingVertical: 6 }]}
                            value={editingCatNome}
                            onChangeText={setEditingCatNome}
                            autoFocus
                            onSubmitEditing={() => renomearCategoria(c.id, editingCatNome)}
                          />
                          <TouchableOpacity
                            onPress={() => renomearCategoria(c.id, editingCatNome)}
                            hitSlop={hitSlopPara(16)}
                            accessibilityLabel="Salvar nome"
                          >
                            <Icon name="check" size={16} color={colors.primary} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => { setEditingCat(null); setEditingCatNome(''); }}
                            hitSlop={hitSlopPara(16)}
                            accessibilityLabel="Cancelar"
                          >
                            <Icon name="x" size={16} color={colors.textSecondary} />
                          </TouchableOpacity>
                        </View>
                      );
                    }
                    return (
                      <View key={c.id} style={[styles.catRow, isActive && styles.catRowActive, { flexDirection: 'row', alignItems: 'center' }]}>
                        <TouchableOpacity
                          style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                          onPress={() => { setCategoriaId(c.id); setShowCatPicker(false); }}
                          accessibilityRole="button"
                          accessibilityLabel={`Selecionar ${c.nome}`}
                        >
                          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dotColor, marginRight: 4 }} />
                          <Text style={[styles.catRowText, { flex: 1 }, isActive && { color: colors.primary, fontFamily: fontFamily.bold }]}>{c.nome}</Text>
                          {isActive && <Icon name="check" size={14} color={colors.primary} />}
                        </TouchableOpacity>
                        {/* Bug B fix — botões lápis e X só pra categorias criadas pelo
                            usuário (todas vivem na tabela categorias_*, sem flag de
                            built-in no schema atual, então tratamos todas como
                            editáveis). */}
                        <TouchableOpacity
                          onPress={() => { setEditingCat({ id: c.id, nome: c.nome }); setEditingCatNome(c.nome); }}
                          hitSlop={hitSlopPara(21)}
                          style={{ padding: 4, marginLeft: 4 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Renomear ${c.nome}`}
                        >
                          <Icon name="edit-2" size={13} color={colors.textSecondary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => solicitarExclusaoCategoria(c.id, c.nome)}
                          hitSlop={hitSlopPara(21)}
                          style={{ padding: 4 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Excluir ${c.nome}`}
                        >
                          <Icon name="trash-2" size={13} color={colors.error || '#dc2626'} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </ScrollView>
                <TouchableOpacity style={styles.catNovaBtn} onPress={() => setNovaCatMode(true)}>
                  <Icon name="plus" size={14} color={colors.primary} />
                  <Text style={styles.catNovaBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Nova categoria</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.catModalTitle}>Nova categoria</Text>
                <TextInput
                  style={styles.catNovaInput}
                  value={novaCatNome}
                  onChangeText={setNovaCatNome}
                  placeholder="Nome da categoria"
                  autoFocus
                />
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                  <TouchableOpacity style={[styles.btnSecondary, { flex: 1 }]} onPress={() => { setNovaCatMode(false); setNovaCatNome(''); }}>
                    <Text style={styles.btnSecondaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.btnPrimary, { flex: 1 }]} onPress={criarCategoria}>
                    <Text style={styles.btnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Criar</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
        </TecladoNoModal>
      </Modal>

      {/* Tour v5 (178): descartar no padrão único, com a Precí triste. */}
      <ConfirmDeleteModal
        visible={confirmarDescarte}
        reacao="descartar"
        titulo={isEditing ? 'Descartar as mudanças?' : (isProduto ? 'Descartar este produto?' : 'Descartar esta receita base?')}
        mensagem="O que você preencheu vai ser perdido."
        aviso={null}
        confirmLabel="Descartar"
        onConfirm={descartarEFechar}
        onCancel={() => { descarteDepoisRef.current = null; setConfirmarDescarte(false); }}
      />

      {/* Tour v5 (153): remover categoria no padrão único, com a Precí. */}
      <ConfirmDeleteModal
        visible={!!confirmDeleteCat}
        titulo="Excluir categoria"
        nome={confirmDeleteCat?.nome || 'esta categoria'}
        aviso={confirmDeleteCat && confirmDeleteCat.count > 0
          ? `${confirmDeleteCat.count} ${confirmDeleteCat.count === 1 ? (isProduto ? 'produto continua salvo' : 'receita base continua salva') : (isProduto ? 'produtos continuam salvos' : 'receitas base continuam salvas')}, só fica${confirmDeleteCat.count === 1 ? '' : 'm'} sem categoria.`
          : null}
        confirmLabel="Excluir"
        onConfirm={confirmarExclusaoCategoria}
        onCancel={() => setConfirmDeleteCat(null)}
      />

      {/* Picker de "Embalagens do delivery": busca simples sobre allEmbalagens
          (já carregado pra a lista de itens), reaproveitando o modal de categoria
          como base visual. Marca VÁRIAS de uma vez — tocar liga/desliga e o modal
          fica aberto até "Concluir". Qualquer toque marca origem 'manual' (some o
          chip "Padrão da categoria"). */}
      <Modal visible={embDeliveryPickerVisible} transparent animationType="fade" onRequestClose={() => setEmbDeliveryPickerVisible(false)}>
        <TecladoNoModal>
        <TouchableOpacity
          style={styles.catModalOverlay}
          activeOpacity={1}
          onPress={() => setEmbDeliveryPickerVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.catModalContent} onPress={() => {}}>
            <Text style={styles.catModalTitle}>Embalagens do delivery</Text>
            <Text style={{ fontSize: fonts.small, color: colors.textSecondary, marginTop: 2 }}>
              Marque todas que vão junto no pedido.
            </Text>
            <TextInput
              value={embDeliveryPickerBusca}
              onChangeText={setEmbDeliveryPickerBusca}
              placeholder="Buscar embalagem..."
              placeholderTextColor={colors.placeholder}
              style={{
                backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
                borderRadius: borderRadius.sm, padding: spacing.sm + 2, fontSize: 14,
                color: colors.text, marginTop: spacing.sm, marginBottom: spacing.sm,
              }}
            />
            <ScrollView keyboardShouldPersistTaps={TOQUES_COM_TECLADO} style={{ maxHeight: 320 }}>
              {allEmbalagens
                .filter(e => !embDeliveryPickerBusca.trim() || e.nome.toLowerCase().includes(embDeliveryPickerBusca.trim().toLowerCase()))
                .map(e => {
                  const selected = embalagensDelivery.some(x => x.id === e.id);
                  return (
                    <TouchableOpacity
                      key={e.id}
                      style={[styles.catRow, selected && styles.catRowActive, { flexDirection: 'row', alignItems: 'center' }]}
                      onPress={() => {
                        setEmbalagensDelivery(prev => (
                          prev.some(x => x.id === e.id)
                            ? prev.filter(x => x.id !== e.id)
                            : [...prev, { id: e.id, nome: e.nome, quantidade: '1' }]
                        ));
                        setEmbalagemDeliveryOrigem('manual');
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={e.nome}
                    >
                      <Icon
                        name={selected ? 'check-square' : 'square'}
                        size={18}
                        color={selected ? colors.primary : colors.textSecondary}
                        style={{ marginRight: spacing.sm }}
                      />
                      <Text style={[styles.catRowText, { flex: 1 }]} numberOfLines={1}>
                        {e.nome}
                      </Text>
                      <Text style={{ fontSize: fonts.small, color: colors.textSecondary }}>
                        {formatCurrency(safeNum(e.preco_unitario))}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              {allEmbalagens.length === 0 && (
                <Text style={{ color: colors.textSecondary, fontSize: fonts.small, textAlign: 'center', padding: spacing.md }}>
                  Nenhuma embalagem cadastrada ainda.
                </Text>
              )}
            </ScrollView>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginTop: spacing.sm }}>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: spacing.sm }}
                // Um Modal por vez: fecha o picker antes de empilhar o formulário.
                onPress={() => { setEmbDeliveryPickerVisible(false); abrirCadastroEmbalagem('delivery'); }}
                accessibilityRole="button"
                accessibilityLabel="Cadastrar nova embalagem para o delivery"
              >
                <Icon name="plus" size={14} color={colors.primary} />
                <Text style={{ fontSize: fonts.small, color: colors.primary, fontFamily: fontFamily.semiBold }}>Cadastrar embalagem</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ backgroundColor: colors.primary, borderRadius: borderRadius.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}
                onPress={() => setEmbDeliveryPickerVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Concluir seleção de embalagens"
              >
                <Text style={{ fontSize: fonts.small, color: '#fff', fontFamily: fontFamily.bold }}>
                  {embalagensDelivery.length > 0 ? `Concluir (${embalagensDelivery.length})` : 'Concluir'}
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
        </TecladoNoModal>
      </Modal>

      {/* Sessão 28.38: cascata — modal de preparo empilhado em cima do pai
          (que pode ser produto OU preparo). Quando o user salva, o preparo
          recém-criado é adicionado aos itens do pai E o modal nested fecha.
          Sessão 28.37: removido o guard `isProduto` — agora também monta em
          mode='preparo' (cascada "+ Preparo" pra usar preparo dentro de preparo). */}
      <EntityCreateModal
          visible={nestedPreparoVisible}
          mode="preparo"
          editId={null}
          // Receita base usa categorias_preparos: só herda de outra receita base.
          defaultCategoriaId={categoriaFilhoDefault('preparo', { mode: isProduto ? 'produto' : 'preparo', categoriaId })}
          onClose={() => setNestedPreparoVisible(false)}
          // Sessão 28.52/28.37: passa estado do pai (produto OU preparo) pro nested.
          // Se user fizer cascata "+ Insumo"/"+ Embalagem"/"+ Preparo" lá, o pai é preservado.
          parentEntity={{
            mode: isProduto ? 'produto' : 'preparo',
            editId,
            draft: {
              nome, categoriaId, precoVenda,
              tipoVenda, rendimentoUnidades, rendimentoTotalProd,
              rendimentoTotalPrep, unidadeMedidaPrep, itens,
              deliveryOn, embalagensDelivery, embalagemDeliveryOrigem,
            },
          }}
          onSaved={async (novoPreparoId) => {
            setNestedPreparoVisible(false);
            if (!novoPreparoId) return;
            // Busca o preparo recém-criado pra montar o item corretamente
            try {
              const db = await getDatabase();
              const prep = await db.getFirstAsync(
                'SELECT id, nome, custo_total, custo_por_kg, rendimento_total, unidade_medida FROM preparos WHERE id = ?',
                [novoPreparoId]
              );
              if (!prep) return;
              const custoUnit = calcCustoPreparo(safeNum(prep.custo_por_kg), 1, prep.unidade_medida || 'g');
              setItens(prev => {
                if (prev.some(i => i.tipo === 'preparo' && i.id === prep.id)) return prev;
                const unidadePrep = shortUnidade(prep.unidade_medida, 'preparo');
                return [...prev, {
                  tipo: 'preparo',
                  id: prep.id,
                  nome: prep.nome,
                  // Mesma quantidade inicial do picker (antes entrava 0).
                  quantidade: defaultQtyForUnidade(unidadePrep),
                  custoUnit,
                  unidade: unidadePrep,
                }];
              });
            } catch (e) { console.warn('[EntityCreateModal.nestedPreparo.onSaved]', e); }
          }}
        />

      <TrocaUnidadeModal
        mensagem={avisoTrocaPrep?.mensagem}
        onCancelar={() => setAvisoTrocaPrep(null)}
        onConfirmar={() => { const v = avisoTrocaPrep?.unidade; setAvisoTrocaPrep(null); if (v) setUnidadeMedidaPrep(v); }}
      />

      {/* Sessão 28.71: cascata empilhada pra insumo e embalagem. Os formulários
          COMPLETOS (MateriaPrimaFormScreen / EmbalagemFormScreen) são renderizados
          dentro de um Modal por cima deste, via ScreenInModal. Ao salvar, o item
          recém-criado é adicionado aos `itens` com a MESMA forma do picker. Como o
          nested preparo também é um EntityCreateModal, a cascata de 3 níveis
          (produto → preparo → insumo/embalagem) empilha recursivamente sozinha. */}
      <ScreenInModal
        visible={nestedInsumoVisible}
        screen={MateriaPrimaFormScreen}
        params={{
          __name: 'MateriaPrimaForm',
          asModal: true,
          // Bug tutorial 05: NUNCA passar a categoria do produto/receita pai —
          // é de outra tabela (FK de categorias_insumos recusava o INSERT).
          defaultCategoriaId: categoriaFilhoDefault('materia_prima', { mode: isProduto ? 'produto' : 'preparo', categoriaId }),
          onSavedModal: (id) => { setNestedInsumoVisible(false); addCreatedInsumoToItens(id); },
          onCloseModal: () => setNestedInsumoVisible(false),
        }}
        onClose={() => setNestedInsumoVisible(false)}
      />
      <ScreenInModal
        visible={nestedEmbalagemVisible}
        screen={EmbalagemFormScreen}
        params={{
          __name: 'EmbalagemForm',
          asModal: true,
          // Idem: categorias_embalagens ≠ categoria do pai.
          defaultCategoriaId: categoriaFilhoDefault('embalagem', { mode: isProduto ? 'produto' : 'preparo', categoriaId }),
          onSavedModal: (id) => {
            setNestedEmbalagemVisible(false);
            if (nestedEmbalagemDestino === 'delivery') addCreatedEmbalagemToDelivery(id);
            else addCreatedEmbalagemToItens(id);
          },
          onCloseModal: () => setNestedEmbalagemVisible(false),
        }}
        onClose={() => setNestedEmbalagemVisible(false)}
      />
      </TecladoNoModal>
    </Modal>
  );
}

