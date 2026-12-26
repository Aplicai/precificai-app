import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScrollView, View, TouchableOpacity, Text, Alert, Modal, TextInput, KeyboardAvoidingView, Platform, Pressable } from 'react-native';
// Sessão 28.36: showToast pra feedback de erro/validação que sobrevive a modal nested.
// Alert.alert no RN-Web com 1 botão é no-op silencioso → usuário em cascata achava que
// o save tinha funcionado mas validação tinha falhado silenciosamente.
import { showToast } from '../utils/toastBus';
// Sessão 28.29: styles extraídos pra arquivo dedicado (eram 366 linhas inline)
import { materiaPrimaFormStyles as styles } from './styles/materiaPrimaForm.styles';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import InputField from '../components/InputField';
import Card from '../components/Card';
import PickerSelect from '../components/PickerSelect';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import PreciReacao from '../components/preci/PreciReacao';
import { reacaoDe } from '../components/preci/reacoes';
import SaveStatus from '../components/SaveStatus';
import { colors, spacing, fonts, fontFamily, borderRadius, compact } from '../utils/theme';
import { hitSlopPara } from '../utils/alvoToque';
import { corDaCategoria } from '../utils/corCategoria';
import InfoTooltip from '../components/InfoTooltip';
import PreciDica from '../components/preci/PreciDica';
import { falaFormIngrediente } from '../components/preci/formularios';
import ModalFormWrapper from '../components/ModalFormWrapper';
import SomenteLeituraFaixa from '../components/SomenteLeituraFaixa';
import usePlan from '../hooks/usePlan';
import { exigirEscrita, estaSomenteLeitura } from '../utils/somenteLeitura';
import { useIsFocused, useFocusEffect, CommonActions } from '@react-navigation/native';
import { pilhaSemARota } from '../utils/navegacaoPersistida';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useListDensity from '../hooks/useListDensity';
import { t } from '../i18n/pt-BR';
import { UNIDADES_MEDIDA, calcPrecoBase, calcFatorCorrecao, formatCurrency, converterParaBase, calcCustoIngrediente, calcCustoPreparo, getDivisorRendimento, buildPricingConfig, parseDecimalBR, parseMoneyBR, parseQuantidadeBR, calcCustoPorKgPreparo, formatNumberBR, formatPercentBR, aceitarDigitacaoDinheiro, aceitarDigitacaoQuantidade } from '../utils/calculations';
import { resolverMargemMeta, isMargemBaixa } from '../utils/margemMeta';
import { calcLucroVendaConfig } from '../utils/breakeven';
import { produtosComMargemPior, tituloAvisoMargem } from '../utils/avisoMargemIngrediente';
import { resolveCategoriaId } from '../utils/categoriaValida';
// Sprint 2 S5 — checagem de dependências antes de DELETE (evita órfãos em preparo_ingredientes / produto_ingredientes).
import { contarDependencias, formatarMensagemDeps } from '../services/dependenciesService';
// Sessão 28.8 — sugestão automática via dicionário pré-cadastrado (zero IA, zero custo)
import { normalize as normalizeStr, getAllInsumos } from '../data/dicionario';
// Walkthrough 2026-09: helpers puros (format PT-BR, líquida=bruta se vazio,
// aproveitamento %, filtro de histórico no aviso de exclusão, matcher de sugestão).
import { rowsOrThrow } from '../database/dbResult';
import { converterCompraNaTroca } from '../utils/trocaUnidadeCompra';
import { formatDecimalBR, formatMoneyBR, aproveitamentoPercent, semHistoricoPrecos, escolherSugestao, avisoValorSemVirgula, linhasNovasDoHistorico, perguntaPrecoAltoInsumo } from '../utils/insumoFormHelpers';

// Quantidade comprada: "1.000" g é mil gramas (parseDecimalBR leria 1 → preço
// 1000× maior). Lê com parseQuantidadeBR e passa o número já lido ao helper
// (que trata "líquida vazia = bruta").
function lerQtdCompra(v) {
  if (v === null || v === undefined || String(v).trim() === '') return v;
  return parseQuantidadeBR(v);
}
// Tour 7 (F04–F10): sobra vazia = tudo que comprou; sobra nunca passa do
// comprado (um 1000 velho com "Comprei 500 g" dava R$ 18,99/kg). A sobra só
// fica preenchida com "Tem perda?" marcado (carga e toggle limpam o campo).
function liquidaEfetiva(quantidadeBruta, quantidadeLiquida) {
  return quantidadeAproveitada(lerQtdCompra(quantidadeBruta), lerQtdCompra(quantidadeLiquida));
}

// Campos que entram no preço (preco_por_kg). Mudou só nome/marca/categoria →
// o autosave não regrava o preço.
const CAMPOS_PRECO = ['quantidade_bruta', 'quantidade_liquida', 'unidade_medida', 'valor_pago'];
function camposIguais(a, b, campos) {
  if (!a || !b) return false;
  return campos.every(k => String(a[k] ?? '') === String(b[k] ?? ''));
}
const CAMPOS_FORM = ['nome', 'marca', 'categoria_id', ...CAMPOS_PRECO];
// Frase de compra 2026-10: "Comprei [5] [kg] por R$ [25,00]" + toggle "Tem perda?"
// + resultado "Isso dá R$ 5,00 por kg". Helpers puros testados em
// __tests__/compraSentence.test.mjs. As colunas salvas NÃO mudaram.
import { UNIDADE_PADRAO_NOVO, deveAbrirPerda, fraseCustoResultado, sufixoPrecoBase, MSG_QUANTIDADE_OBRIGATORIA, MSG_VALOR_OBRIGATORIO, quantidadeAproveitada, sobraMaiorQueCompra } from '../utils/compraSentence';
import { rotuloDoPreco } from '../utils/rotuloPrecoCompra';
import TecladoNoModal, { TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import TrocaUnidadeModal from '../components/TrocaUnidadeModal';
import { pedirAvisoMargem } from '../components/AvisoMargemHost';
import { isDbErrorResult } from '../database/supabaseDb';
import { estadoCargaFicha, podeGravarRegistro } from '../utils/gravacaoSegura';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import Skeleton from '../components/Skeleton';
import usePulsoSucesso, { PressableAnimado } from '../hooks/usePulsoSucesso';
import { SALVAR_INVALIDO, desfechoDoSalvar } from '../utils/pulsoSucesso';
import { fatorTrocaUnidade, converterQuantidadeUso, converterUsosDoInsumo, contarReceitasDoInsumo, trocaPrecisaAviso, mensagemTrocaFamilia } from '../utils/conversaoUnidadeUso';


// Botão de salvar grudado no fim da área visível da janela (só computador/web).
const RODAPE_FIXO_WEB = { position: 'sticky', bottom: 0, zIndex: 2, paddingTop: 8, paddingBottom: 8, backgroundColor: colors.background };

export default function MateriaPrimaFormScreen({ route, navigation }) {
  const editId = route.params?.id;
  const returnTo = route.params?.returnTo;
  // Sessão 28.40: returnToParams pra propagar params (ex.: aba do RelatoriosHub)
  const returnToParams = route.params?.returnToParams;
  // Sessão 28.71: quando a tela é renderizada DENTRO de um Modal empilhado
  // (cascata do EntityCreateModal via ScreenInModal), `asModal` é true e o
  // retorno do resultado é feito por callbacks em vez de navegar. Todo o resto
  // (campos, validação, estoque, fornecedor, fator de perda) é idêntico.
  const asModal = route.params?.asModal;
  const onSavedModal = route.params?.onSavedModal;
  const onCloseModal = route.params?.onCloseModal;
  const defaultCategoriaId = route.params?.defaultCategoriaId;
  const { isDesktop } = useResponsiveLayout();
  const { isCompact, buttonHeight } = useListDensity();
  // Frase de compra 2026-10: as palavras entre os campos ("Comprei", "por R$").
  // Rodada 6 (F02): 14, igual ao resto do formulário (estava 16).
  const sentenceWordStyle = { fontSize: compact.body, color: colors.text, fontFamily: fontFamily.medium, fontWeight: '500' };

  // Mapa estático: returnTo → tab pai (Sessão 24).
  // MateriaPrimaForm é registrado em 3 stacks distintos (Insumos, Produtos, Preparos)
  // mas as telas de retorno podem estar em outros stacks (ex.: MatrizBCG está em Mais).
  // navigation.navigate() local falha silenciosamente se a rota não existe no stack atual,
  // então atravessamos via parent (Tab navigator).
  const RETURN_TO_TABS = {
    'MatrizBCG': 'Mais',
    'DeliveryHub': 'Mais',
    'Fornecedores': 'Mais',
    'AtualizarPrecos': 'Mais',
    // Sessão 28.40: Relatórios unificado (Geral + Insumos via tabs internas)
    'Relatorios': 'Mais',
    'RelatorioInsumos': 'Mais', // legado — fallback
  };

  // 2ª rodada web 26/12 (print 013): volta para outra aba com returnTo deixava
  // o form na pilha de origem (a aba Ingredientes abria sempre "Editar
  // ingrediente"). Tira só esta rota da pilha; allowExit evita a guarda
  // perguntar de novo por uma saída que já foi decidida.
  function tirarFormDaPilha() {
    try {
      const estado = navigation.getState ? navigation.getState() : null;
      const nova = pilhaSemARota(estado, route.key);
      if (!nova || !estado?.key) return;
      allowExit.current = true;
      navigation.dispatch({ ...CommonActions.reset(nova), target: estado.key });
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.tirarFormDaPilha]', e);
    }
  }

  function goBackSafe() {
    // Sessão 28.71: modo modal empilhado — fecha o modal em vez de navegar.
    if (asModal) { onCloseModal && onCloseModal(); return; }
    if (returnTo) {
      const parentTab = RETURN_TO_TABS[returnTo];
      if (parentTab) {
        // Atravessa tabs via Tab Navigator pai
        try {
          const parent = navigation.getParent();
          if (parent) {
            // Saída já decidida (salvou/descartou, ou editando sem preço pendente)?
            // Guarda de saída: com algo pendente o form fica, como antes.
            const podeTirar = allowExit.current || (!!editId && !precoPendenteAgora());
            // Sessão 28.40: propaga returnToParams (ex.: aba do RelatoriosHub)
            parent.navigate(parentTab, { screen: returnTo, params: returnToParams });
            if (podeTirar) tirarFormDaPilha();
            return;
          }
        } catch (e) {
          if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.goBackSafe.parent]', e);
        }
      }
      // Fallback: navegar direto (pode resolver se rota está no stack atual)
      try {
        navigation.navigate(returnTo, returnToParams);
      } catch (e) {
        if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.goBackSafe.navigate]', e);
        navigation.goBack();
      }
    } else {
      // Sem returnTo explícito: volta pra tela anterior do stack (geralmente
      // MateriasPrimas quando aberto pela tab Insumos, ou outra tela quando
      // aberto via cross-tab nav que NÃO passou returnTo — nesse caso
      // goBack() é mais correto que hard-coded p/ MateriasPrimas).
      navigation.goBack();
    }
  }
  const isFocused = useIsFocused();
  // Só leitura (fim do teste / pagamento vencido): consulta sim, autosave não.
  const { acesso } = usePlan();
  const somenteLeitura = acesso?.modo === 'leitura';
  const [form, setForm] = useState({
    nome: '', marca: '', categoria_id: null,
    quantidade_bruta: '', quantidade_liquida: '',
    // Frase de compra 2026-10: novo ingrediente começa em kg (era g). Edição
    // mantém a unidade salva (loadItem).
    unidade_medida: UNIDADE_PADRAO_NOVO,
    valor_pago: '',
  });
  // Frase de compra 2026-10: "Tem perda? (casca, osso, aparas)". Off por
  // padrão; quando off, quantidade_liquida fica vazia → liquidaEfetiva = bruta.
  // Ao editar item cuja líquida difere da bruta, abre sozinho (loadItem).
  const [temPerda, setTemPerda] = useState(false);
  const [categorias, setCategorias] = useState([]);
  const [catPickerVisible, setCatPickerVisible] = useState(false);
  const [novaCatMode, setNovaCatMode] = useState(false);
  const [novaCatNome, setNovaCatNome] = useState('');
  // Tour v5 (prints 151/152): saiu do "Nova categoria" sem salvar → campo limpo
  // (o texto velho se juntava ao novo na vez seguinte).
  useEffect(() => { if (!novaCatMode) setNovaCatNome(''); }, [novaCatMode]);
  const [novaCatIcone, setNovaCatIcone] = useState('tag');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [errors, setErrors] = useState({});
  // APP-14: flag indica que o valor pago veio pré-preenchido pelo Kit (estimativa de mercado)
  const [ehValorEstimado, setEhValorEstimado] = useState(false);
  // Sessão 28.8 — sugestão do dicionário pré-cadastrado (zero IA)
  const [sugestao, setSugestao] = useState(null);
  // Dispensa POR canonical: armazena normalize() do nome canonical
  // que o user aplicou OU dispensou. Suggestion volta se user limpar
  // o campo OU digitar nome que casa com canonical DIFERENTE.
  const [sugestaoDispensadaPara, setSugestaoDispensadaPara] = useState(null);
  const [showIncompleteModal, setShowIncompleteModal] = useState(false);
  // Audit UX: formulário COMPLETO mas não salvo também precisa confirmar a saída
  // (antes só o incompleto avisava — clicar fora descartava o trabalho em silêncio).
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  // F07/F08 (tour 9): edição com PREÇO mudado e não salvo → ao sair (voltar do
  // Android, seta, gesto, toque fora) pergunta "Salvar as mudanças?" em vez de
  // gravar sozinho. Nome/marca/categoria seguem no autosave.
  const [showSairPreco, setShowSairPreco] = useState(false);
  const [historicoPrecos, setHistoricoPrecos] = useState([]);
  // Simplificação 12/2026: categoria, marca e histórico ficam em "Mais opções"
  // (recolhido). Visíveis só nome e a frase de compra.
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const pendingNavAction = useRef(null);

  // Auto-save state
  const [saveStatus, setSaveStatus] = useState(null); // null | 'saving' | 'saved'
  const [loaded, setLoaded] = useState(false);
  // Tour v8 re-check (GRAVE 3): o ingrediente não carregou (sem internet).
  // Antes abria o formulário VAZIO com "Salvar e voltar" ativo; agora a Precí
  // com "Tentar de novo" e nada é gravado (mesma regra da ficha do produto).
  const [erroCarga, setErroCarga] = useState(null);
  const erroCargaRef = useRef(null);
  function definirErroCarga(nivel) { erroCargaRef.current = nivel; setErroCarga(nivel); }
  const [recarregando, setRecarregando] = useState(false);
  async function recarregarItem() {
    setRecarregando(true);
    try { await loadItem(); } finally { setRecarregando(false); }
  }
  const saveTimerRef = useRef(null);
  const formRef = useRef(form);
  formRef.current = form;
  // Auditoria pré-Play: o autosave disparava só por ABRIR o formulário e
  // regravava preco_por_kg recalculado de valor_pago, desfazendo preços
  // gravados por outros caminhos. Guarda o form como foi carregado (e depois
  // como foi salvo) e só salva quando o form for diferente dele.
  const formSalvoRef = useRef(null);
  // Tour 12 (F09): preço quando a tela abriu ({ valor_pago, preco_por_kg }),
  // para o histórico ter o "antes" de uma mudança (ver linhasNovasDoHistorico).
  const precoAntesRef = useRef(null);
  const formMudou = (f) => !camposIguais(f, formSalvoRef.current, CAMPOS_FORM);
  const allowExit = useRef(false);
  // Tour 7: preço mudou e ainda não foi gravado (grava ao salvar/sair).
  const precoPendenteRef = useRef(false);
  // Tour 7 (F05b): aviso "Margem em risco" no modal do app (não Alert nativo).
  const [avisoMargem, setAvisoMargem] = useState(null); // { itens: string[], continuar: fn }
  // Troca de unidade entre famílias (g → un, kg → L) com o ingrediente já em
  // receitas: não dá para converter as quantidades; confirma antes.
  const [avisoTrocaUnidade, setAvisoTrocaUnidade] = useState(null); // { unidade, mensagem }
  // P2: throttle do check de margin erosion (caro: N+1 queries) — não rodar em todo auto-save

  // Validação dos campos obrigatórios
  function validateForm(f) {
    const errs = {};
    if (!f.nome.trim()) errs.nome = true;
    if (!f.quantidade_bruta || !(parseQuantidadeBR(f.quantidade_bruta) > 0)) errs.quantidade_bruta = true;
    // Walkthrough 2026-09: Qtd. Líquida é OPCIONAL — se vazia, líquida = bruta
    // (liquidaEfetiva) tanto na prévia de custo quanto ao salvar. Não bloqueia
    // mais o save/preview igual a antes.
    if (!f.valor_pago || parseMoneyBR(f.valor_pago) <= 0) errs.valor_pago = true;
    return errs;
  }

  function isFormComplete(f) {
    return Object.keys(validateForm(f)).length === 0;
  }

  useEffect(() => {
    navigation.setOptions({ title: editId ? 'Editar ingrediente' : 'Novo ingrediente' });
    if (editId) {
      loadItem();
    } else {
      setLoaded(true);
    }
  }, [editId]);

  // F2-J2-01: recarrega categorias ao voltar p/ a tela
  // (categoria criada em outro form precisa aparecer no picker sem reabrir)
  useFocusEffect(useCallback(() => { loadCategorias(); }, []));

  // Sessão 28.71: no modo modal empilhado, pré-seleciona a categoria default
  // herdada do produto/preparo pai (mesma ideia do defaultCategoriaId do
  // EntityCreateModal). Só ao CRIAR (sem editId) e uma única vez.
  useEffect(() => {
    if (editId) return;
    if (defaultCategoriaId == null) return;
    setForm(p => (p.categoria_id == null ? { ...p, categoria_id: defaultCategoriaId } : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultCategoriaId, editId]);

  // Intercepta saída para validar campos
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (allowExit.current) return; // permite sair
      if (editId) {
        // Nome/marca/categoria: autosave. Preço mudado e não salvo: pergunta.
        if (!precoPendenteAgora()) return;
        e.preventDefault();
        pendingNavAction.current = e.data.action;
        setShowSairPreco(true);
        return;
      }

      const f = formRef.current;
      // Se o form está totalmente vazio (novo sem preencher nada), deixa sair
      if (!f.nome.trim() && !f.quantidade_bruta && !f.quantidade_liquida && !f.valor_pago) return;

      if (!isFormComplete(f)) {
        e.preventDefault();
        setErrors(validateForm(f));
        pendingNavAction.current = e.data.action;
        setShowIncompleteModal(true);
        return;
      }
      // Completo, porém ainda NÃO salvo (modo criar): confirma antes de perder.
      e.preventDefault();
      pendingNavAction.current = e.data.action;
      setShowUnsavedModal(true);
    });
    return unsubscribe;
  }, [navigation, editId]);

  // Auto-save: debounce 600ms após mudança no form (só no modo edição).
  // No só leitura não agenda nada (o efeito dispara ao abrir, mesmo sem mudança).
  useEffect(() => {
    if (!editId || !loaded || somenteLeitura) return;

    // Limpa timer anterior
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    // Nada mudou desde a carga / último save: não agenda (nem o flush do desmontar).
    if (!formMudou(form)) { precoPendenteRef.current = false; return; }

    setSaveStatus(null);
    // Tour 7 (F04): mudança de PREÇO (comprei / unidade / valor / sobra) não
    // grava enquanto digita — "2" virava preço gravado antes do "25" e
    // espalhava valor intermediário pelas receitas. Grava em "Salvar e voltar"
    // ou ao sair da tela (flush abaixo), sempre com o valor final.
    if (!camposIguais(form, formSalvoRef.current, CAMPOS_PRECO)) {
      precoPendenteRef.current = true;
      // nome/marca/categoria mudados junto seguem no autosave (só eles).
      if (camposIguais(form, formSalvoRef.current, ['nome', 'marca', 'categoria_id'])) return;
    }
    saveTimerRef.current = setTimeout(() => {
      autoSave({ soNome: true });
    }, 600);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [form, loaded, somenteLeitura]);

  // Sessão 28.30 BUG FIX: cleanup ao DESMONTAR a tela.
  // Antes: clearTimeout no unmount → autoSave pendente NUNCA disparava se user
  // navegava de volta dentro dos 600ms do debounce. Resultado: preço não persistia
  // e Relatório de Insumos mostrava valor velho.
  // Agora: ao sair da tela, FLUSH o save pendente sincronicamente (best-effort).
  const loadedRef = useRef(false);
  useEffect(() => { loadedRef.current = loaded; }, [loaded]);
  useEffect(() => {
    return () => {
      if (saveTimerRef.current || precoPendenteRef.current) {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        // Audit: `loaded` aqui era o valor capturado no mount (false) → flush nunca rodava.
        if (editId && loadedRef.current && !estaSomenteLeitura()) {
          // dispara autoSave imediatamente (best-effort — se promise não completar
          // o app já está unmounting, mas o UPDATE chega no DB).
          // F07/F08: só nome/marca/categoria. Preço só grava com "Salvar".
          try { autoSave({ soNome: true }); } catch {}
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sessão 28.30: também flush ao perder foco (navega pra outra tab/tela)
  // — garante persistência mesmo em web onde unmount nem sempre acontece.
  useEffect(() => {
    if (isFocused) return;
    if (!saveTimerRef.current && !precoPendenteRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    if (editId && loaded && !estaSomenteLeitura()) {
      // F07/F08: perder o foco não grava preço (fica pendente no formulário).
      try { autoSave({ soNome: true }); } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  // Dedicated historico load — ensures history is fetched even if loadItem races
  useEffect(() => {
    if (!editId) return;
    (async () => {
      const db = await getDatabase();
      try {
        const hist = await db.getAllAsync('SELECT * FROM historico_precos WHERE materia_prima_id = ? ORDER BY data DESC LIMIT 10', [editId]);
        const reversed = (hist || []).reverse();
        const filtered = reversed.filter((h, i) => i === 0 || h.valor_pago !== reversed[i - 1].valor_pago);
        setHistoricoPrecos(filtered);
      } catch(e) {
        // F2-J2-03: catch antes era silencioso — log para diagnóstico
        if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.loadHistorico]', e);
      }
    })();
  }, [editId]);

  async function loadCategorias() {
    const db = await getDatabase();
    setCategorias(await db.getAllAsync('SELECT * FROM categorias_insumos ORDER BY nome'));
  }

  async function loadItem() {
    let item = null;
    try {
      const db = await getDatabase();
      item = await db.getFirstAsync('SELECT * FROM materias_primas WHERE id = ?', [editId]);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.loadItem]', e);
      item = null;
    }
    // getFirstAsync devolve null em erro e em "não existe": nos dois o form
    // ficaria vazio e salvar sobrescreveria o ingrediente → bloqueia.
    if (!item || isDbErrorResult(item)) {
      definirErroCarga('registro');
      setLoaded(true);
      return;
    }
    definirErroCarga(null);
    const db = await getDatabase();
    if (item) {
      // APP-14: detecta se o valor foi pré-preenchido pelo Kit (marcador no campo marca).
      // Esconde o marcador da UI e ativa o badge "valor estimado".
      const marcaValor = item.marca || '';
      const eEstimado = marcaValor === '__VALOR_ESTIMADO_KIT__';
      setEhValorEstimado(eEstimado);
      // APP-04: normalização defensiva da unidade_medida.
      // Bug reportado: usuária salvou "kg", reabriu e veio "un".
      // 1) Trim e remoção de aspas (caso Supabase devolva como JSON-string '"kg"')
      // 2) Validação contra a lista oficial; fallback pra 'kg' (mais comum em
      //    confeitaria) em vez de 'g' que era o default antigo
      // 3) Log explícito quando há fallback, pra rastrear o bug em produção
      let unidadeRaw = item.unidade_medida;
      if (typeof unidadeRaw === 'string') {
        unidadeRaw = unidadeRaw.trim().replace(/^"+|"+$/g, '');
      }
      const VALID_UNITS = ['g','kg','mL','L','un'];
      let unidadeFinal;
      if (VALID_UNITS.includes(unidadeRaw)) {
        unidadeFinal = unidadeRaw;
      } else {
        unidadeFinal = 'kg';
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[MateriaPrimaForm.loadItem] APP-04 fallback: unidade_medida inválida no DB =', JSON.stringify(item.unidade_medida), '→ usando "kg". Item id:', editId, 'nome:', item.nome);
        }
      }
      const formCarregado = {
        nome: item.nome,
        marca: eEstimado ? '' : marcaValor,
        categoria_id: item.categoria_id || null,
        // Walkthrough 2026-09: formata em PT-BR ao carregar — antes usava
        // String(number) cru e "5.9" aparecia no lugar de "5,90".
        quantidade_bruta: formatDecimalBR(item.quantidade_bruta),
        // Tour 7 (F10): sem perda de verdade (sobra vazia, igual ou MAIOR que o
        // comprado) a sobra fica vazia — senão um valor velho escondido entrava
        // no preço e não acompanhava o "Comprei".
        quantidade_liquida: deveAbrirPerda(item.quantidade_bruta, item.quantidade_liquida)
          ? formatDecimalBR(item.quantidade_liquida) : '',
        unidade_medida: unidadeFinal,
        valor_pago: formatMoneyBR(item.valor_pago),
      };
      formSalvoRef.current = formCarregado;
      precoAntesRef.current = { valor_pago: Number(item.valor_pago) || 0, preco_por_kg: Number(item.preco_por_kg) || 0 };
      setForm(formCarregado);
      carregarAntes();
      // Frase de compra 2026-10: líquida ≠ bruta → abre o toggle "Tem perda?"
      setTemPerda(deveAbrirPerda(item.quantidade_bruta, item.quantidade_liquida));
      // Carregar histórico de preços
      try {
        const hist = await db.getAllAsync(
          'SELECT * FROM historico_precos WHERE materia_prima_id = ? ORDER BY data DESC LIMIT 10',
          [editId]
        );
        // Filtrar apenas mudanças de preço (remover duplicatas consecutivas)
        const reversed = hist.reverse(); // cronológico (oldest first for chart)
        const filtered = reversed.filter((h, i) => i === 0 || h.valor_pago !== reversed[i - 1].valor_pago);
        setHistoricoPrecos(filtered);
      } catch (e) { /* tabela pode não existir */ }
      // Marca como carregado após setar o form para evitar auto-save imediato
      setTimeout(() => setLoaded(true), 100);
    } else {
      setLoaded(true);
    }
  }

  // F2-J2-03 / CR-1: parseNum retorna null para NaN para que consumidores possam
  // distinguir "vazio/inválido" de "zero explícito". Use Number.isFinite() ou
  // fallback `?? 0` em cada call site.
  function parseNum(val) {
    const n = parseQuantidadeBR(val);
    return Number.isFinite(n) ? n : null;
  }
  // Valor pago (R$): "1.200" é mil e duzentos (parseNum leria 1,2).
  function parseMoney(val) {
    const n = parseMoneyBR(val);
    return Number.isFinite(n) ? n : null;
  }

  const qtBruta = parseNum(form.quantidade_bruta);
  // Walkthrough 2026-09: Qtd. Líquida vazia → considera igual à bruta, tanto
  // na prévia de custo (abaixo) quanto ao persistir (salvarNovoImpl/autoSave).
  const qtLiquida = liquidaEfetiva(form.quantidade_bruta, form.quantidade_liquida);
  const valorPago = parseMoney(form.valor_pago);
  const fatorCorrecao = calcFatorCorrecao(qtBruta, qtLiquida);
  const precoBase = calcPrecoBase(valorPago, qtLiquida, form.unidade_medida);

  const temDadosCalculo = qtBruta > 0 && qtLiquida > 0 && valorPago > 0;
  // Tour 7: sobra maior que o comprado é erro (o preço usa o comprado).
  const sobraInvalida = temPerda && form.unidade_medida !== 'un' && sobraMaiorQueCompra(form.quantidade_bruta, form.quantidade_liquida);
  // Algum campo da compra impede gravar (o "Salvar" da janela de saída vira "Corrigir").
  const compraComErro = sobraInvalida || !(qtBruta > 0) || !(valorPago > 0);
  // Tour 7 (F02): "Valor pago por 2 kg" acompanha o "Comprei".
  const rotuloValorPago = rotuloDoPreco({ aba: 'insumos', quantidade_bruta: qtBruta, unidade_medida: form.unidade_medida });
  const formTitle = editId ? 'Editar ingrediente' : 'Novo ingrediente';
  const perdaPercent = qtBruta > 0 ? ((1 - qtLiquida / qtBruta) * 100) : 0;
  // Aproveitamento (líquida/bruta × 100) — substitui o chip "FC" (pouco claro)
  const aproveitamento = aproveitamentoPercent(qtBruta, qtLiquida);

  function aplicarUnidade(v) {
    setForm(p => {
      // Tour 13 (F09b): g↔kg / mL↔L converte o "Comprei" (1000 g → 1 kg),
      // senão o preço por unidade despencava (1000 kg a R$ 0,02 o kg).
      const conv = converterCompraNaTroca(
        { quantidade_bruta: p.quantidade_bruta, quantidade_liquida: p.quantidade_liquida },
        p.unidade_medida, v,
      );
      const base = { ...p, quantidade_bruta: conv.quantidade_bruta, quantidade_liquida: conv.quantidade_liquida };
      // 'un' não tem perda: líquida = bruta, toggle fecha.
      return v === 'un'
        ? { ...base, unidade_medida: v, quantidade_liquida: base.quantidade_bruta }
        : { ...base, unidade_medida: v };
    });
    if (v === 'un') setTemPerda(false);
  }

  // g↔kg e mL↔L: troca direto (o salvar converte as receitas). Entre famílias
  // com o ingrediente em receitas: modal "Trocar mesmo assim?".
  async function escolherUnidade(v) {
    const salva = formSalvoRef.current?.unidade_medida;
    if (editId && salva && v !== form.unidade_medida && trocaPrecisaAviso(salva, v)) {
      let n = null;
      try { n = await contarReceitasDoInsumo(await getDatabase(), editId); } catch (_) { n = null; }
      if (n !== 0) {
        setAvisoTrocaUnidade({ unidade: v, mensagem: mensagemTrocaFamilia(n, salva, v) });
        return;
      }
    }
    aplicarUnidade(v);
  }

  function sufixoUnidade() {
    const un = UNIDADES_MEDIDA.find(u => u.value === form.unidade_medida);
    return un ? un.value : '';
  }

  // Auto-save para modo edição
  // Retorna a lista de avisos de margem (strings) quando gravou preço; senão [].
  // Um save por vez: dois saves de preço em paralelo (botão + flush ao sair)
  // leriam a mesma unidade antiga e converteriam as receitas duas vezes.
  const filaSaveRef = useRef(Promise.resolve());
  // Tour 11 (velocidade): custo de ANTES (ingrediente e receitas base) lido
  // ao abrir e de novo quando a pessoa mexe no preço (pausa de 0,4 s). Assim
  // o "Salvar e voltar" grava direto (1 ida ao servidor em vez de 2 em
  // sequência) — e essa leitura também deixa a conexão aquecida.
  const antesRef = useRef(null); // { prevMp, prepAntes: Map, versao }
  const versaoSaveRef = useRef(0); // sobe a cada gravação de preço
  async function carregarAntes() {
    if (!editId) return;
    try {
      await filaSaveRef.current;
      const versao = versaoSaveRef.current;
      const db = await getDatabase();
      const [mp, preps] = await Promise.all([
        db.getFirstAsync('SELECT preco_por_kg, unidade_medida FROM materias_primas WHERE id=?', [editId]),
        db.getAllAsync('SELECT id, custo_por_kg FROM preparos'),
      ]);
      // Erro de leitura (null / lista marcada): sem cache, o salvar lê na hora.
      if (!mp || !Array.isArray(preps) || isDbErrorResult(preps)) return;
      if (versao !== versaoSaveRef.current) return; // gravou no meio: valor velho
      const prepAntes = new Map();
      preps.forEach(r => prepAntes.set(r.id, Number(r.custo_por_kg) || 0));
      antesRef.current = { prevMp: mp, prepAntes, versao };
    } catch (_) { /* o salvar lê na hora */ }
  }
  useEffect(() => {
    if (!editId || !loaded) return undefined;
    const t = setTimeout(() => { carregarAntes(); }, 400);
    return () => clearTimeout(t);
  }, [form.valor_pago, form.quantidade_bruta, form.quantidade_liquida, form.unidade_medida]); // eslint-disable-line react-hooks/exhaustive-deps
  function autoSave(opts) {
    const anterior = filaSaveRef.current;
    const atual = anterior.catch(() => {}).then(() => autoSaveImpl(opts));
    filaSaveRef.current = atual.catch(() => {});
    return atual;
  }
  async function autoSaveImpl({ soNome = false, lancarErro = false, segundoPlano = false } = {}) {
    if (estaSomenteLeitura()) return []; // só leitura: nada é gravado
    if (!podeGravarRegistro(erroCargaRef.current)) return []; // não carregou: nada é gravado
    const f = formRef.current;
    if (!f.nome.trim()) return SALVAR_INVALIDO; // não salva sem nome
    if (!formMudou(f)) { precoPendenteRef.current = false; return []; } // igual ao carregado/último salvo
    // Só nome/marca/categoria mudaram (ou o debounce, que nunca grava preço):
    // grava só eles (o preço gravado fica).
    const precoMudou = !camposIguais(f, formSalvoRef.current, CAMPOS_PRECO);
    if (!precoMudou || soNome) {
      // Preço pendente continua pendente: o snapshot só absorve os campos de nome.
      const snapshot = { ...(formSalvoRef.current || f), nome: f.nome, marca: f.marca, categoria_id: f.categoria_id };
      setSaveStatus('saving');
      try {
        const db = await getDatabase();
        await db.runAsync(
          'UPDATE materias_primas SET nome=?, marca=?, categoria_id=? WHERE id=?',
          [f.nome, f.marca, f.categoria_id, editId]
        );
        formSalvoRef.current = snapshot;
        try {
          const { clearQueryCache } = await import('../database/supabaseDb');
          clearQueryCache();
        } catch (e) { /* defensivo */ }
        try {
          const { notifyDataChanged } = await import('../utils/dataSync');
          notifyDataChanged('materias_primas');
        } catch (e) { /* defensivo */ }
        setSaveStatus(precoPendenteRef.current ? null : 'saved');
      } catch (e) {
        console.error('[MateriaPrimaForm.autoSave.nome]', e);
        setSaveStatus('error');
      }
      return [];
    }

    // Sessão 28.9 — APP-04: garantia defensiva pra unidade nunca regredir.
    // Se unidade_medida vier vazia/inválida, NÃO faz auto-save (evita corromper
    // o valor salvo). Loga pra debug.
    // BUG FIX (Vinho Branco): primeiro tenta normalizar case (dicionário tem "ml"
    // mas app canônico é "mL") antes de bloquear o auto-save.
    const UNIT_CANONICAL_AUTOSAVE = { 'ml': 'mL', 'ML': 'mL', 'l': 'L', 'kg': 'kg', 'KG': 'kg', 'Kg': 'kg', 'G': 'g', 'UN': 'un', 'Un': 'un' };
    let unidadeValida = ['g','kg','mL','L','un'].includes(f.unidade_medida);
    if (!unidadeValida && UNIT_CANONICAL_AUTOSAVE[f.unidade_medida]) {
      f.unidade_medida = UNIT_CANONICAL_AUTOSAVE[f.unidade_medida];
      setForm(p => ({ ...p, unidade_medida: f.unidade_medida }));
      unidadeValida = true;
    }
    if (!unidadeValida) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[MateriaPrimaForm.autoSave] BLOQUEADO: unidade inválida =', f.unidade_medida, '(form completo)', f);
      }
      return [];
    }

    // F2-J2-03 / CR-1: usa helper parseNum (Number.isFinite-aware) com `?? 0` p/ DB
    const qb = parseNum(f.quantidade_bruta) ?? 0;
    // Walkthrough 2026-09: Qtd. Líquida vazia → persiste igual à bruta.
    const ql = liquidaEfetiva(f.quantidade_bruta, f.quantidade_liquida) ?? 0;
    const vp = parseMoney(f.valor_pago) ?? 0;
    const fc = calcFatorCorrecao(qb, ql);
    const pb = calcPrecoBase(vp, ql, f.unidade_medida);

    // PROTEÇÃO ANTI-ZERAGEM (25/06): NUNCA grava preço 0 por cima de um insumo
    // existente. O preço (preco_por_kg=pb) depende de valor_pago E quantidade_liquida;
    // se QUALQUER um vier vazio/0 (form ainda carregando, campo limpo pra retypar, ou
    // edição parcial vinda da cascata), o autoSave gravaria valor_pago=0 / preco_por_kg=0
    // e ZERARIA o insumo real — e o cascade espalharia o 0 pros preparos/produtos.
    // Nesse caso, aborta o autoSave e preserva o valor até o usuário completar os campos.
    if (vp <= 0 || pb <= 0) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[MateriaPrimaForm.autoSave] BLOQUEADO anti-zeragem: vp=', vp, 'pb=', pb, 'ql=', ql, '— preço preservado. Item id:', editId);
      }
      setSaveStatus(null);
      return SALVAR_INVALIDO;
    }

    setSaveStatus('saving');
    let avisos = [];
    try {
      const db = await getDatabase();

      // PERF (25/06): só roda o cascade se o CUSTO mudou (preço_por_kg/unidade).
      // Renomear o insumo (ou trocar marca/categoria) NÃO altera custo — antes o
      // autoSave refazia o cascade INTEIRO (percorre preparos + recalcularTodosCombos)
      // a cada save, travando ao digitar o nome dentro da cascata.
      let custoMudou = true;
      // Tour 7 (F05b): custos de ANTES (ingrediente e receitas base) para o
      // aviso de margem comparar antes × depois — só avisa se piorou.
      let prevMp = null;
      const prepAntes = new Map();
      const cacheAntes = antesRef.current && antesRef.current.versao === versaoSaveRef.current ? antesRef.current : null;
      antesRef.current = null;
      if (cacheAntes) {
        prevMp = cacheAntes.prevMp;
        cacheAntes.prepAntes.forEach((v, k) => prepAntes.set(k, v));
      } else {
      try {
        // C18 (tour 9): as duas leituras juntas (eram uma depois da outra).
        const [mpAntes, prepRows] = await Promise.all([
          db.getFirstAsync('SELECT preco_por_kg, unidade_medida FROM materias_primas WHERE id=?', [editId]),
          db.getAllAsync('SELECT id, custo_por_kg FROM preparos'),
        ]);
        prevMp = mpAntes;
        if (Array.isArray(prepRows)) prepRows.forEach(r => prepAntes.set(r.id, Number(r.custo_por_kg) || 0));
      } catch (_) { /* sem "antes": o aviso não dispara */ }
      }
      try {
        if (prevMp) {
          const precoIgual = Math.abs((Number(prevMp.preco_por_kg) || 0) - pb) < 0.0001;
          const unidadeIgual = (prevMp.unidade_medida || '') === (f.unidade_medida || '');
          custoMudou = !(precoIgual && unidadeIgual);
        }
      } catch (_) { /* na dúvida, recalcula */ }

      // Tour 7: as quantidades das receitas ficam NA UNIDADE do ingrediente.
      // Troca g↔kg / mL↔L converte todas elas (395 g → 0,395 kg) junto com o
      // salvar; sem isso 395 g virava 395 kg e o custo explodia. Troca entre
      // famílias (g → un) não converte: o form avisou ao escolher a unidade.
      const unidadeAntes = prevMp?.unidade_medida || formSalvoRef.current?.unidade_medida;
      const fatorUso = fatorTrocaUnidade(unidadeAntes, f.unidade_medida);
      let conversao = null;
      if (fatorUso && fatorUso !== 1) {
        // Leitura com erro lança aqui (DbReadError) e nada é gravado.
        conversao = await converterUsosDoInsumo(db, editId, fatorUso);
        custoMudou = true;
      }

      const snapshotSalvo = { ...f };
      try {
        await db.runAsync(
          'UPDATE materias_primas SET nome=?, marca=?, categoria_id=?, quantidade_bruta=?, quantidade_liquida=?, fator_correcao=?, unidade_medida=?, valor_pago=?, preco_por_kg=? WHERE id=?',
          [f.nome, f.marca, f.categoria_id, qb, ql, fc, f.unidade_medida, vp, pb, editId]
        );
      } catch (e) {
        // Ingrediente não salvou: as receitas voltam à unidade antiga.
        if (conversao) await conversao.reverter();
        throw e;
      }
      formSalvoRef.current = snapshotSalvo;
      precoPendenteRef.current = false;
      versaoSaveRef.current += 1;

      // Tour 8 (F14): a lista de ingredientes mostrava o preço velho por ~3 s
      // (só era avisada DEPOIS da cascata de receitas e combos). Avisa já.
      try {
        const { clearQueryCache } = await import('../database/supabaseDb');
        clearQueryCache();
        const { notifyDataChanged } = await import('../utils/dataSync');
        // Tour 12 (F06): a linha gravada vai junto; a lista troca o item na hora.
        notifyDataChanged('materias_primas', {
          id: editId, nome: f.nome, marca: f.marca, categoria_id: f.categoria_id,
          quantidade_bruta: qb, quantidade_liquida: ql, fator_correcao: fc,
          unidade_medida: f.unidade_medida, valor_pago: vp, preco_por_kg: pb,
        });
      } catch (e) { /* defensivo */ }

      // Tour 10 (F07): "Salvar e voltar" fechava só depois da cascata (receitas
      // base, histórico, conta da margem): ~4 s de "Salvando…". Gravado o
      // ingrediente, o resto roda em segundo plano e a tela fecha; a margem
      // em risco chega num aviso. O autosave comum (sem sair) segue igual.
      const posGravacao = async () => {
      let avisos = [];
      // Sessão 28.9 — APP-08/09/10: cascade automático (SÓ quando o custo muda).
      // Quando preço/unidade do insumo muda, recalcula custo_total e custo_por_kg
      // de TODOS os preparos que usam esse insumo. Sem isso, os preparos ficavam
      // com custo stale e os produtos derivados também.
      if (custoMudou) {
      // C18 (tour 9): "Salvando…" levava ~5 s. Antes: por receita base, relia
      // TODOS os ingredientes (JOIN = 2 idas ao servidor) e regravava o custo
      // de cada linha, uma por vez; depois recalcularTodosCombos, que não grava
      // nada (combos são recalculados na tela). Agora só as linhas DESTE
      // ingrediente, gravadas em paralelo, e as receitas base por nível.
      try {
        const { propagarPrecoDoInsumo } = await import('../services/cascadeRecalc');
        await propagarPrecoDoInsumo(db, editId, { precoPorKg: pb, unidade: f.unidade_medida });
      } catch (cascadeErr) {
        console.warn('[MateriaPrimaForm.cascadeUpdate]', cascadeErr);
      }
      } // fim if (custoMudou) — pula o cascade quando só nome/marca/categoria mudam

      // Sessão 28.9 — APP-09/10: limpa cache do wrapper pra outras telas
      // (Produtos, Preparos, Home) lerem custos atualizados imediatamente.
      try {
        const { clearQueryCache } = await import('../database/supabaseDb');
        clearQueryCache();
      } catch (e) { /* defensivo */ }

      // Sessão 28.43: notifica list screens pra recarregarem
      try {
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('materias_primas');
        notifyDataChanged('preparos');
        notifyDataChanged('produtos');
        notifyDataChanged('delivery_combos');
      } catch (e) { /* defensivo */ }

      // Sessão 28.26: histórico DE PREÇO no auto-save COM dedup defensivo.
      // Antes: só "Salvar e voltar" registrava histórico → user editava preço,
      // saía da tela direto e o relatório de insumos NÃO mostrava a mudança.
      // Agora: gravamos histórico no auto-save MAS só se:
      //   1. valor_pago > 0 (evita rastrear edições incompletas)
      //   2. valor é DIFERENTE do último histórico (evita poluir a timeline com
      //      uma entrada por keystroke)
      //   3. última entrada tem >= 3min de idade OU preço difere significativamente
      //      (evita N entradas em sequência conforme user digita)
      // Saindo pelo "Salvar e voltar": o histórico é gravado por
      // concluirSalvarEVoltar (duas gravações em paralelo duplicariam a linha).
      if (vp > 0 && !segundoPlano) {
        try {
          const lastHist = rowsOrThrow(await db.getAllAsync(
            'SELECT valor_pago, preco_por_kg, data FROM historico_precos WHERE materia_prima_id = ? ORDER BY data DESC LIMIT 1',
            [editId]
          ));
          // Tour 12 (F09): no autosave (a pessoa ainda pode estar digitando)
          // só garante o preço de ANTES no histórico — é ele que o relatório
          // "Preços que mudaram" compara com o preço atual do ingrediente.
          // Valores intermediários ("22" antes de "22,99") não entram mais.
          const linhas = linhasNovasDoHistorico({ ultimo: lastHist[0] || null, antes: precoAntesRef.current, agora: { valor_pago: vp, preco_por_kg: pb } });
          if (linhas.length > 1) {
            await db.runAsync(
              'INSERT INTO historico_precos (materia_prima_id, valor_pago, preco_por_kg) VALUES (?,?,?)',
              [editId, linhas[0].valor_pago, linhas[0].preco_por_kg]
            );
          }
        } catch (_) { /* tabela pode não existir em ambientes legados */ }
      }
      // Tour 7 (F05b): "Margem em risco" só quando a margem PIOROU com esta
      // troca (antes × depois, mesma conta da Home/lista) e ficou abaixo da
      // meta. Antes avisava todo produto abaixo da meta — até com o
      // ingrediente mais barato — e usava o Alert cinza do Android.
      if (custoMudou && prevMp) {
        try {
          const lista = (r) => (Array.isArray(r) ? r : []);
          // Produtos que usam o ingrediente direto ou por uma receita base que mudou.
          const prepDepoisRows = lista(await db.getAllAsync('SELECT id, custo_por_kg FROM preparos').catch(() => []));
          const prepDepois = new Map(prepDepoisRows.map(r => [r.id, Number(r.custo_por_kg) || 0]));
          const prepsMudaram = prepDepoisRows
            .filter(r => prepAntes.has(r.id) && Math.abs(prepAntes.get(r.id) - (Number(r.custo_por_kg) || 0)) > 1e-6)
            .map(r => r.id);
          const COLS = 'p.nome, p.preco_venda, p.rendimento_unidades, p.rendimento_total, p.unidade_rendimento';
          // C18: leituras em paralelo (eram uma por receita base, em sequência).
          const affectedRaw = (await Promise.all([
            db.getAllAsync(
              `SELECT pi.produto_id, ${COLS} FROM produto_ingredientes pi JOIN produtos p ON p.id = pi.produto_id WHERE pi.materia_prima_id = ?`,
              [editId]).catch(() => []),
            ...prepsMudaram.slice(0, 30).map((prepId) => db.getAllAsync(
              `SELECT pp.produto_id, ${COLS} FROM produto_preparos pp JOIN produtos p ON p.id = pp.produto_id WHERE pp.preparo_id = ?`,
              [prepId]).catch(() => [])),
          ])).flatMap(lista);
          // Audit A5: filtro em coluna da tabela joinada feito em JS + dedupe por produto.
          const seen = new Set();
          const affected = affectedRaw.filter(r => r.preco_venda > 0 && !seen.has(r.produto_id) && seen.add(r.produto_id))
            .map(r => ({ id: r.produto_id, nome: r.nome, preco_venda: r.preco_venda, rendimento_unidades: r.rendimento_unidades, rendimento_total: r.rendimento_total, unidade_rendimento: r.unidade_rendimento }));
          if (affected.length > 0) {
            const [cfgMeta, fixasM, varsM, fatM] = await Promise.all([
              db.getAllAsync('SELECT * FROM configuracao'),
              db.getAllAsync('SELECT * FROM despesas_fixas'),
              db.getAllAsync('SELECT * FROM despesas_variaveis'),
              db.getAllAsync('SELECT * FROM faturamento_mensal'),
            ].map(q => q.catch(() => null)));
            const pcMeta = buildPricingConfig({ cfgs: lista(cfgMeta), fixas: lista(fixasM), vars: lista(varsM), fat: lista(fatM) });
            const margemMeta = resolverMargemMeta(cfgMeta?.[0]?.lucro_desejado);
            // C18: receitas de todos os produtos afetados lidas em paralelo.
            const receitas = await Promise.all(affected.map((prod) => Promise.all([
              db.getAllAsync('SELECT pi.quantidade_utilizada, pi.materia_prima_id, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.produto_id = ?', [prod.id]).catch(() => []),
              db.getAllAsync('SELECT pp.quantidade_utilizada, pp.preparo_id, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id WHERE pp.produto_id = ?', [prod.id]).catch(() => []),
              db.getAllAsync('SELECT pe.quantidade_utilizada, e.preco_unitario FROM produto_embalagens pe JOIN embalagens e ON e.id = pe.embalagem_id WHERE pe.produto_id = ?', [prod.id]).catch(() => []),
            ])));
            const comparados = [];
            for (let k = 0; k < affected.length; k++) {
              const prod = affected[k];
              const ings = lista(receitas[k][0]);
              const custoIng = (usarAntes) => ings.reduce((a, ing) => {
                const antigo = usarAntes && ing.materia_prima_id === editId;
                const preco = antigo ? (Number(prevMp.preco_por_kg) || 0) : (ing.preco_por_kg || 0);
                const un = (antigo ? prevMp.unidade_medida : ing.unidade_medida) || 'g';
                // Quantidade já convertida (g→kg): o "antes" usa a da unidade antiga.
                const qtd = antigo && conversao ? converterQuantidadeUso(ing.quantidade_utilizada, 1 / fatorUso) : ing.quantidade_utilizada;
                return a + calcCustoIngrediente(preco, qtd, un, un);
              }, 0);
              const preps = lista(receitas[k][1]);
              const custoPr = (usarAntes) => preps.reduce((a, pp) => {
                const ck = usarAntes && prepAntes.has(pp.preparo_id) ? prepAntes.get(pp.preparo_id)
                  : (prepDepois.get(pp.preparo_id) ?? (pp.custo_por_kg || 0));
                return a + calcCustoPreparo(ck, pp.quantidade_utilizada, pp.unidade_medida || 'g');
              }, 0);
              const embs = lista(receitas[k][2]);
              const custoEmb = embs.reduce((a, pe) => a + (pe.quantidade_utilizada || 0) * (pe.preco_unitario || 0), 0);
              const divisor = getDivisorRendimento(prod);
              if (!(divisor > 0)) continue;
              const antes = calcLucroVendaConfig(prod.preco_venda, (custoIng(true) + custoPr(true) + custoEmb) / divisor, pcMeta);
              const depois = calcLucroVendaConfig(prod.preco_venda, (custoIng(false) + custoPr(false) + custoEmb) / divisor, pcMeta);
              comparados.push({
                nome: prod.nome,
                margemAntes: antes.margem, margemDepois: depois.margem,
                paraMetaAntes: antes.margemParaMeta, paraMetaDepois: depois.margemParaMeta,
              });
            }
            avisos = produtosComMargemPior(comparados, margemMeta);
          }
        } catch (e) {
          if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.marginCheck]', e);
        }
      }
      return avisos;
      };
      if (segundoPlano) {
        // A fila de saves espera o segundo plano (o próximo save não lê a
        // unidade antiga no meio da conversão).
        const resto = posGravacao().then((av) => {
          if (av && av.length) {
            // Tour 11 (F06b): janela do app (cor de alerta) por cima da tela
            // em que a pessoa voltou, com o texto inteiro e "Ver produtos".
            // Antes: toast verde cortado com reticências.
            pedirAvisoMargem(av);
          }
        }).catch((err) => console.warn('[MateriaPrimaForm.posGravacao]', err));
        filaSaveRef.current = filaSaveRef.current.then(() => resto);
        setSaveStatus('saved');
        return [];
      }
      avisos = await posGravacao();
      setSaveStatus('saved');
    } catch (e) {
      // P1: feedback explícito de erro (SaveStatus já suporta 'error')
      setSaveStatus('error');
      if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.autoSave]', e);
      // "Salvar e voltar" fica na tela e avisa (antes saía como se tivesse salvo).
      if (lancarErro) throw e;
    }
    return avisos;
  }

  // "Salvar e voltar" (edição): histórico do preço + volta para a tela de origem.
  async function concluirSalvarEVoltar() {
    // F2-J2-03 / CR-1: parseNum c/ Number.isFinite + `?? 0` (preserva fallback ql=qb)
    const vp = parseMoney(formRef.current.valor_pago) ?? 0;
    // Tour 10 (F07): o histórico do preço grava em segundo plano (a tela não
    // espera mais 2 idas ao servidor para fechar).
    const f = { ...formRef.current };
    if (vp > 0) (async () => {
      try {
        const db = await getDatabase();
        // Tour 7: mesma conta do autoSave (sobra limitada ao comprado, unidade certa).
        const ql = liquidaEfetiva(f.quantidade_bruta, f.quantidade_liquida) ?? 0;
        const pb = calcPrecoBase(vp, ql, f.unidade_medida);
        // Leitura com erro não é "sem histórico" (gravaria linha repetida).
        const lastHist = rowsOrThrow(await db.getAllAsync('SELECT valor_pago, preco_por_kg FROM historico_precos WHERE materia_prima_id = ? ORDER BY data DESC LIMIT 1', [editId]));
        // H13b: mesmo valor pago com outra quantidade também é mudança de preço.
        // Tour 12 (F09): o preço de antes entra primeiro se ainda não está lá.
        const agora = { valor_pago: vp, preco_por_kg: pb };
        const linhas = linhasNovasDoHistorico({ ultimo: lastHist[0] || null, antes: precoAntesRef.current, agora });
        for (const l of linhas) {
          await db.runAsync('INSERT INTO historico_precos (materia_prima_id, valor_pago, preco_por_kg) VALUES (?,?,?)', [editId, l.valor_pago, l.preco_por_kg]);
        }
        if (linhas.length) precoAntesRef.current = agora;
      } catch (e) {
        // F2-J2-03: catch antes era silencioso — log + status de erro
        if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.saveBackBtn]', e);
      }
    })();
    allowExit.current = true;
    // Rodada UX 1.0.1: "✓ Salvo" pulsa antes de voltar.
    await pulso.pulsar();
    // Cascata de edição — se viemos de "editar" um insumo dentro do
    // EntityCreateModal (produto/preparo), o modal salvou a flag
    // reopenEntityModalAfterEdit e marcou returnToEntityModal. Igual ao
    // caminho de CRIAR (salvarNovo), navegamos de volta pra tab do
    // produto/preparo pra a tela-pai reabrir o modal via focus effect.
    // Sem isso o goBackSafe() caía na lista de Insumos e o user tinha
    // que trocar de tab manualmente.
    if (route.params?.returnToEntityModal) {
      try {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
        if (raw) {
          const info = JSON.parse(raw);
          if (info?.mode === 'produto') { navigation.navigate('Produtos', { screen: 'ProdutosList' }); return; }
          if (info?.mode === 'preparo') { navigation.navigate('Preparos', { screen: 'Preparos' }); return; }
        }
      } catch (_) {}
    }
    goBackSafe();
  }

  // Salvar manual para modo criação
  // Audit A4: guard de reentrância — sem isto, duplo clique em "Salvar Insumo"
  // (ou Enter + clique) cria o insumo duas vezes.
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const pulso = usePulsoSucesso();
  // "Salvar e voltar" (edição) também não roda duas vezes com toque duplo.
  const voltandoRef = useRef(false);
  const [voltando, setVoltando] = useState(false);
  async function salvarEVoltarUmaVez() {
    if (voltandoRef.current) return;
    voltandoRef.current = true;
    setVoltando(true);
    try { await salvarEVoltar(); } finally { voltandoRef.current = false; setVoltando(false); }
  }

  async function salvarNovo({ precoConferido = false } = {}) {
    if (savingRef.current) return;
    if (!precoConferido && conferirPrecoAlto(() => salvarNovo({ precoConferido: true }))) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await salvarNovoImpl();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function salvarNovoImpl() {
    const errs = validateForm(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      // Tour v6 (021): o mesmo erro aparecia 3 vezes (Precí, texto embaixo do
      // campo e um toast). O aviso é a Precí no topo do formulário + o campo em
      // vermelho com a mensagem; sem toast repetindo.
      return;
    }
    // APP-04: valida unidade no save manual também
    const VALID_UNITS_SAVE = ['g','kg','mL','L','un'];
    // BUG FIX (Vinho Branco): se a unidade veio com case diferente do canonical
    // (ex.: dicionário tem "ml" mas app espera "mL"), normaliza antes de bloquear.
    // Antes: Alert "Unidade inválida" travava save de TODOS os 72 itens com "ml".
    const UNIT_CANONICAL = { 'ml': 'mL', 'ML': 'mL', 'l': 'L', 'kg': 'kg', 'KG': 'kg', 'Kg': 'kg', 'G': 'g', 'UN': 'un', 'Un': 'un' };
    if (!VALID_UNITS_SAVE.includes(form.unidade_medida)) {
      const canonical = UNIT_CANONICAL[form.unidade_medida];
      if (canonical) {
        // Auto-corrige silenciosamente — user nem precisa saber
        form.unidade_medida = canonical;
        setForm(p => ({ ...p, unidade_medida: canonical }));
      } else {
        try { showToast('Unidade inválida — selecione g, kg, mL, L ou un', 'alert-circle', 3500); } catch (_) {}
        try { Alert.alert('Unidade inválida', 'Selecione uma unidade de medida válida antes de salvar.'); } catch (_) {}
        return;
      }
    }
    setErrors({});
    // Sessão 28.18 BUG FIX: handle de erro com Alert claro pra o user.
    // Antes: erros do DB silenciavam, dando a impressão "não salva".
    try {
      allowExit.current = true;
      const db = await getDatabase();
      // Bug tutorial 05: aberto por dentro do produto, o form recebia a
      // categoria DO PRODUTO (categorias_produtos) e a FK
      // materias_primas_categoria_id_fkey recusava o INSERT. Só grava id que
      // existe em categorias_insumos; senão salva sem categoria.
      const categoriaIdValida = await resolveCategoriaId(form.categoria_id, categorias,
        (id) => db.getFirstAsync('SELECT id FROM categorias_insumos WHERE id = ?', [id]));
      const params = [
        form.nome, form.marca, categoriaIdValida,
        qtBruta, qtLiquida,
        fatorCorrecao, form.unidade_medida,
        valorPago, precoBase,
      ];
      const result = await db.runAsync(
        'INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
        params
      );
      // Registrar histórico de preço inicial
      if (valorPago > 0 && result?.lastInsertRowId) {
        try {
          await db.runAsync(
            'INSERT INTO historico_precos (materia_prima_id, valor_pago, preco_por_kg) VALUES (?,?,?)',
            [result.lastInsertRowId, valorPago, precoBase]
          );
        } catch (e) { /* ignora se tabela não existe ainda */ }
      }
      // Limpa cache do wrapper pra outras telas verem o insumo recém-criado
      try {
        const { clearQueryCache } = await import('../database/supabaseDb');
        clearQueryCache();
      } catch (_) {}
      // Sessão 28.43: notifica list screens pra recarregarem após criar novo
      try {
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('materias_primas');
      } catch (_) {}
      // Walkthrough 2026-09: feedback visual após salvar (antes o modal só
      // fechava em silêncio — mesmo padrão de PreparoFormScreen/EmbalagemFormScreen).
      try { showToast('Ingrediente salvo', 'check-circle'); } catch (_) {}
      // Sessão 28.71: modo modal empilhado (cascata) — devolve o id criado pro
      // EntityCreateModal pai via callback e encerra. NÃO toca no fluxo de
      // reopenEntityModalAfterEdit nem navega (esse caminho continua intacto
      // pro modo tela cheia normal).
      if (asModal) {
        // Sessão 28.36: passa o row completo (id + dados) pra evitar race com eventual
        // consistency do Supabase no addCreatedInsumoToItens. Antes só passávamos o id e
        // o parent re-SELECTava — podia receber data=null se a read-replica não tinha
        // propagado ainda, e o insumo aparecia com custo zero. Compat: addCreatedInsumoToItens
        // aceita tanto id (legado) quanto objeto com {id, nome, preco_por_kg, unidade_medida}.
        try {
          onSavedModal && onSavedModal({
            id: result?.lastInsertRowId,
            nome: form.nome,
            preco_por_kg: precoBase,
            unidade_medida: form.unidade_medida,
          });
        } catch (e) {
          if (typeof console !== 'undefined') console.warn('[MateriaPrimaForm.onSavedModal]', e);
        }
        return;
      }
      // Sessão 28.36/28.38: se o user veio de "+ Insumo" dentro do EntityCreateModal,
      // adiciona o insumo recém-criado à lista de itens do draft.
      // 28.38 BUG FIX: custoUnit precisa ser CUSTO PARA 1 UNIDADE da unidade_medida,
      // não preco_por_kg direto. Antes: preço R$4 por 1000g virava custoUnit=4 →
      // ao multiplicar por quantidade=10g dava R$40 (errado). Agora calculamos
      // custoUnit = calcCustoIngrediente(preco_por_kg, 1, unidade, unidade) que
      // dá o cost-per-1-unit correto.
      if (result?.lastInsertRowId) {
        try {
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
          if (raw) {
            const info = JSON.parse(raw);
            const custoUnit = calcCustoIngrediente(
              precoBase || 0,
              1,
              form.unidade_medida || 'g',
              form.unidade_medida || 'g'
            );
            const novoItem = {
              tipo: 'materia_prima',
              id: result.lastInsertRowId,
              nome: form.nome,
              quantidade: 0,
              custoUnit,
              unidade: form.unidade_medida,
            };
            // Sessão 28.54 — fix regressão cascata 3 níveis: se o pendingAddType
            // está no NESTED (produto → preparo → insumo), inserimos no draft do
            // preparo nested, não no produto pai. Antes só checava info.pendingAddType
            // (nível externo) → insumo "sumia" no fluxo de 3 níveis.
            if (info?.reopenNestedPreparo?.pendingAddType === 'materia_prima') {
              const nestedDraft = info.reopenNestedPreparo.draft || {};
              const existing = nestedDraft.itens || [];
              const updated = {
                ...info,
                reopenNestedPreparo: {
                  ...info.reopenNestedPreparo,
                  draft: { ...nestedDraft, itens: [...existing, novoItem] },
                  pendingAddType: undefined,
                },
              };
              await AsyncStorage.setItem('reopenEntityModalAfterEdit', JSON.stringify(updated));
            } else if (info?.draft && info?.pendingAddType === 'materia_prima') {
              const existingItens = info.draft.itens || [];
              const updated = {
                ...info,
                draft: { ...info.draft, itens: [...existingItens, novoItem] },
                pendingAddType: undefined,
              };
              await AsyncStorage.setItem('reopenEntityModalAfterEdit', JSON.stringify(updated));
            }
          }
        } catch (e) { console.warn('[MateriaPrimaForm.autoAddToDraft]', e); }
      }
      // Rodada UX 1.0.1: "✓ Salvo" pulsa antes de sair (savingRef segue true).
      await pulso.pulsar();
      // Sessão 28.54 — se viemos via cascata do EntityCreateModal, navegar
      // direto pra tab do reopenInfo.mode (produto/preparo) em vez de cair
      // na lista de Insumos. Antes o user precisava trocar a tab manualmente.
      try {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
        if (raw) {
          const info = JSON.parse(raw);
          if (info?.mode === 'produto') {
            navigation.navigate('Produtos', { screen: 'ProdutosList' });
            return;
          }
          if (info?.mode === 'preparo') {
            navigation.navigate('Preparos', { screen: 'Preparos' });
            return;
          }
        }
      } catch (_) {}
      navigation.goBack();
    } catch (e) {
      allowExit.current = false;
      console.error('[MateriaPrimaForm.salvarNovo]', e);
      const msg = (e && e.message) ? e.message : 'Erro desconhecido';
      // Sessão 28.36: toast também (sobrevive a modal nested)
      try { showToast(`Erro ao salvar: ${msg}`, 'alert-circle', 4500); } catch (_) {}
      Alert.alert(
        'Erro ao salvar',
        `Não foi possível salvar o ingrediente:\n\n${msg}\n\nVerifique sua conexão e tente novamente.`,
        [{ text: 'OK' }]
      );
    }
  }

  // F07/F08: preço editado e ainda não gravado (só no modo edição).
  function precoPendenteAgora() {
    if (!editId || !loadedRef.current || estaSomenteLeitura()) return false;
    if (!formSalvoRef.current) return false;
    return !camposIguais(formRef.current, formSalvoRef.current, CAMPOS_PRECO);
  }

  // Fechar pela seta/X/toque fora: com preço pendente, pergunta antes.
  function fecharFormulario() {
    if (!allowExit.current && precoPendenteAgora()) {
      pendingNavAction.current = null;
      setShowSairPreco(true);
      return;
    }
    goBackSafe();
  }

  async function salvarSairPreco() {
    setShowSairPreco(false);
    pendingNavAction.current = null;
    await salvarEVoltar();
  }

  function descartarSairPreco() {
    setShowSairPreco(false);
    precoPendenteRef.current = false;
    allowExit.current = true;
    const action = pendingNavAction.current;
    pendingNavAction.current = null;
    if (action) navigation.dispatch(action); else goBackSafe();
  }

  function continuarEditandoPreco() {
    setShowSairPreco(false);
    pendingNavAction.current = null;
  }

  // Tour 20 (rodada 21): preço muito alto pergunta antes de gravar (como na
  // Entrada). "Corrigir" volta ao campo do valor; "Está certo" grava.
  const valorPagoInputRef = useRef(null);
  const [avisoPrecoAlto, setAvisoPrecoAlto] = useState(null);
  function conferirPrecoAlto(seguir) {
    const f = formRef.current;
    const pb = calcPrecoBase(parseMoney(f.valor_pago), liquidaEfetiva(f.quantidade_bruta, f.quantidade_liquida), f.unidade_medida);
    const pergunta = perguntaPrecoAltoInsumo({
      precoBase: pb, unidade: f.unidade_medida,
      precoAntes: editId ? (precoAntesRef.current?.preco_por_kg ?? null) : null,
    });
    if (!pergunta) return false;
    // Tour v5 (159): a pergunta vem da Precí desconfiada, no modal do app.
    setAvisoPrecoAlto({ pergunta, seguir });
    return true;
  }
  function corrigirPrecoAlto() {
    setAvisoPrecoAlto(null);
    setTimeout(() => { try { valorPagoInputRef.current?.focus(); } catch (_) {} }, 250);
  }

  // "Salvar e voltar" (edição) — também usado pelo "Salvar" do modal de saída.
  async function salvarEVoltar({ precoConferido = false } = {}) {
    // Só leitura: o autosave não grava, então "Salvar" abre a assinatura.
    if (!exigirEscrita()) return;
    if (!precoConferido && precoPendenteAgora() && conferirPrecoAlto(() => salvarEVoltar({ precoConferido: true }))) return;
    // Audit (e2e A8): "Salvar e voltar" clicado dentro dos 600ms do debounce
    // DESCARTAVA a edição — o botão nunca salvava por conta própria e o flush
    // do unmount usava `loaded` capturado como false. Agora salva explicitamente.
    if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
    // Tour 7: sobra maior que o comprado não grava (o campo mostra o erro).
    if (sobraInvalida) { try { showToast('A sobra não pode passar do que você comprou.', 'alert-circle', 3500); } catch (_) {} return; }
    let resultado;
    try { resultado = await autoSave({ lancarErro: true, segundoPlano: true }); } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.saveBackBtn.autoSave]', e);
      setSaveStatus('error');
      try { showToast('Não foi possível salvar. Tente novamente.', 'alert-circle', 4000); } catch (_) {}
      return;
    }
    // Revisão UX (5): sem nome/preço/quantidade não grava — fica na tela e
    // marca o campo (a Precí do topo diz o que falta), sem "Salvo".
    if (desfechoDoSalvar(resultado) === 'invalido') {
      setErrors(validateForm(formRef.current));
      return;
    }
    const avisos = Array.isArray(resultado) ? resultado : [];
    // Tour 7 (F05b): margem piorou → modal do app; "Entendi" segue a saída.
    if (avisos.length > 0) {
      setAvisoMargem({ itens: avisos, continuar: concluirSalvarEVoltar });
      return;
    }
    await concluirSalvarEVoltar();
  }

  // Ações do modal de campos incompletos
  async function handleDeleteAndExit() {
    setShowIncompleteModal(false);
    allowExit.current = true;
    if (editId) {
      const db = await getDatabase();
      await db.runAsync('DELETE FROM materias_primas WHERE id = ?', [editId]);
    }
    if (pendingNavAction.current) {
      navigation.dispatch(pendingNavAction.current);
    } else {
      navigation.goBack();
    }
  }

  function handleContinueEditing() {
    setShowIncompleteModal(false);
    setShowUnsavedModal(false);
    pendingNavAction.current = null;
  }

  // Audit UX — modal "tem dados não salvos" (form completo, modo criar).
  function handleDiscardAndExit() {
    setShowUnsavedModal(false);
    allowExit.current = true;
    const action = pendingNavAction.current;
    pendingNavAction.current = null;
    if (action) navigation.dispatch(action); else navigation.goBack();
  }

  async function handleSaveAndExit() {
    setShowUnsavedModal(false);
    // salvarNovo já navega de volta (e seta allowExit) quando dá certo.
    await salvarNovo();
  }

  async function solicitarExclusao() {
    if (!editId) return;
    // Sprint 2 S5 — checa dependências antes de mostrar confirmação.
    let mensagemDeps = null;
    try {
      const db = await getDatabase();
      const depsRaw = await contarDependencias(db, 'materia_prima', editId);
      // Walkthrough 2026-09: "histórico de preços" não é uso real do ingrediente
      // (todo item recém-criado já tem 1 registro) — não deve aparecer no aviso
      // de exclusão. Fix no lado da tela: dependenciesService.js mantém os
      // labels originais (testado em __tests__/dependenciesService.test.mjs).
      const deps = semHistoricoPrecos(depsRaw);
      if (deps.total > 0) {
        mensagemDeps = formatarMensagemDeps(deps, { acao: 'excluir', entidade: 'ingrediente' });
      }
    } catch (e) {
      console.warn('[MateriaPrimaFormScreen.solicitarExclusao] erro ao checar dependências:', e?.message);
    }
    setConfirmDelete({
      titulo: 'Excluir ingrediente',
      nome: form.nome || 'este ingrediente',
      mensagemExtra: mensagemDeps,
      onConfirm: async () => {
        const db = await getDatabase();
        await db.runAsync('DELETE FROM materias_primas WHERE id = ?', [editId]);
        setConfirmDelete(null);
        allowExit.current = true;
        navigation.goBack();
      },
    });
  }

  // Abrindo um ingrediente: esqueleto até carregar (antes o form vazio aparecia).
  const carga = estadoCargaFicha({ editando: !!editId, erroCarga });
  if (editId && !loaded) {
    return (
      <ModalFormWrapper title={formTitle} onClose={fecharFormulario}>
        <Skeleton.Form blocos={3} />
      </ModalFormWrapper>
    );
  }
  if (!carga.mostrarForm) {
    return (
      <ModalFormWrapper title={formTitle} onClose={fecharFormulario}>
        <View style={{ padding: spacing.md }}>
          <PreciSemConexao
            onRetry={recarregarItem}
            tentando={recarregando}
            texto="Não consegui abrir este ingrediente agora. Quando a internet voltar, toque em Tentar de novo. Nada foi apagado."
          />
        </View>
      </ModalFormWrapper>
    );
  }

  return (
    <ModalFormWrapper title={formTitle} onClose={fecharFormulario}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View>
        <SomenteLeituraFaixa />
        {/* Tour v5 (154, 159): a Precí explica a tela e, faltando campo, vira o
            aviso de validação (reação 'atencao'). Uma Precí por tela. */}
        {(() => {
          const f = falaFormIngrediente({
            editando: !!editId,
            faltas: [errors.nome && 'o nome', errors.quantidade_bruta && 'quanto você comprou', errors.valor_pago && 'quanto você pagou'],
          });
          return <PreciDica texto={f.texto} reacao={f.reacao} style={{ marginBottom: spacing.sm }} />;
        })()}
        {/* Rodada 4 (regra 5): os campos ficam num cartão com borda, não
            soltos no meio da tela. */}
        <View style={styles.formCard}>

        {/* Nome do insumo */}
        <InputField
          label="Nome do ingrediente"
          value={form.nome}
          onChangeText={(v) => {
            setForm(p => ({ ...p, nome: v }));
            setErrors(p => ({ ...p, nome: undefined }));
            // Sessão 28.8 — sugestão via dicionário (zero IA, zero custo)
            // Comportamento (pós-fix campo recorrente):
            //  - Campo vazio → reseta dispensa (user pode começar de novo)
            //  - <4 chars → não sugere (mas mantém estado)
            //  - Match casa com canonical JÁ aplicado/dispensado → silêncio
            //  - Match com canonical DIFERENTE → sugestão aparece
            //    (mesmo que outros campos estejam preenchidos — user pode
            //     querer SOBREPOR dados ao trocar pra insumo diferente)
            const trimmed = (v || '').trim();
            if (!trimmed) {
              setSugestao(null);
              setSugestaoDispensadaPara(null);
              return;
            }
            if (trimmed.length < 4) { setSugestao(null); return; }
            try {
              // Walkthrough 2026-09: escolherSugestao prioriza exato > prefixo
              // e nunca sugere um item diferente quando o nome digitado já
              // nomeia por completo outro ingrediente (bug: "Farinha de trigo"
              // sugeria "Farinha de Trigo Integral").
              const m = escolherSugestao(v, getAllInsumos());
              if (!m) { setSugestao(null); return; }
              const canonicalNorm = normalizeStr(m.nome_canonico);
              if (sugestaoDispensadaPara && sugestaoDispensadaPara === canonicalNorm) {
                // Mesmo canonical da última dispensa/aplicação → não re-sugere
                setSugestao(null);
                return;
              }
              setSugestao(m);
            } catch (_) { /* defensive */ }
          }}
          placeholder="Ex: Farinha de trigo"
          error={errors.nome}
          errorText="Escreva o nome do ingrediente"
          style={styles.fieldCompact}
        />

        {/* Sessão 28.8 — Banner de sugestão do dicionário */}
        {sugestao && (
          <View style={styles.sugestaoBanner} accessibilityLiveRegion="polite">
            <View style={styles.sugestaoHeader}>
              <Icon name="zap" size={14} color={colors.primary} />
              <Text style={styles.sugestaoTitulo}>Sugestão automática</Text>
            </View>
            <Text style={styles.sugestaoTexto}>
              <Text style={{ fontFamily: fontFamily.semiBold, color: colors.text }}>{sugestao.nome_canonico}</Text>
              {' · '}
              {sugestao.categoria}
              {' · '}
              {sugestao.unidade_padrao}
              {sugestao.qtd_tipica_compra ? `, ${sugestao.qtd_tipica_compra}${sugestao.unidade_padrao} típico` : ''}
            </Text>
            <View style={styles.sugestaoBtns}>
              <TouchableOpacity
                style={[styles.sugestaoBtn, styles.sugestaoBtnPrimario]}
                onPress={async () => {
                  // Resolve categoria_id: busca categoria local pelo nome
                  // do dicionário; se não achar, cria automaticamente.
                  let categoria_id = form.categoria_id;
                  try {
                    if (sugestao.categoria) {
                      const normCat = normalizeStr(sugestao.categoria);
                      const existente = categorias.find(c => normalizeStr(c.nome) === normCat);
                      if (existente) {
                        categoria_id = existente.id;
                      } else {
                        // Cria nova categoria automaticamente (zero friction)
                        const db = await getDatabase();
                        const result = await db.runAsync(
                          'INSERT INTO categorias_insumos (nome, icone) VALUES (?, ?)',
                          [sugestao.categoria, sugestao.icone || 'tag']
                        );
                        categoria_id = result.lastInsertRowId;
                        await loadCategorias();
                      }
                    }
                  } catch (e) {
                    console.warn('[Sugestao.usar] falha ao resolver categoria:', e);
                  }
                  // Sessão 28.17: aplica FC de referência (TACO) ao adotar a sugestão
                  // Antes: bruta == líquida (FC=1) → user precisava ajustar manualmente
                  // BUG FIX (Vinho Branco): `p.quantidade_bruta` referenciava `p` fora do
                  // escopo do `setForm(p => ...)` — usa form.quantidade_bruta como fallback.
                  let qtdBruta = sugestao.qtd_tipica_compra ? String(sugestao.qtd_tipica_compra) : form.quantidade_bruta;
                  let qtdLiquida = qtdBruta;
                  try {
                    const { estimarQuantidadeLiquida, getFatorCorrecaoReferencia } = await import('../data/fatoresCorrecao');
                    const fc = getFatorCorrecaoReferencia(sugestao.nome_canonico);
                    if (fc && fc !== 1 && sugestao.qtd_tipica_compra > 0) {
                      const liquidaCalc = estimarQuantidadeLiquida(sugestao.qtd_tipica_compra, sugestao.nome_canonico);
                      if (liquidaCalc > 0) qtdLiquida = String(Math.round(liquidaCalc));
                    }
                  } catch {}
                  // BUG FIX (Vinho Branco e 71 outros itens com "ml"):
                  // Dicionário usa "ml"/"l"/"kg" (lowercase) mas o app valida só os
                  // valores canônicos ['g','kg','mL','L','un']. Sem normalização,
                  // salvarNovo dispara Alert "Unidade inválida" e bloqueia o save.
                  // Normaliza pra forma canônica antes de aplicar no form.
                  const UNIT_CANONICAL_MAP = {
                    'ml': 'mL', 'ML': 'mL', 'mL': 'mL',
                    'l': 'L', 'L': 'L',
                    'g': 'g', 'G': 'g',
                    'kg': 'kg', 'KG': 'kg', 'Kg': 'kg',
                    'un': 'un', 'UN': 'un', 'Un': 'un',
                  };
                  const unidadeBruta = sugestao.unidade_padrao || form.unidade_medida;
                  const unidadeNormalizada = UNIT_CANONICAL_MAP[unidadeBruta] || unidadeBruta;
                  // Sessão 28.34: também sugere PREÇO DE MERCADO se houver match
                  // na base curada de marketPrices.js. User pode editar antes de salvar.
                  let valorPagoMercado = null;
                  try {
                    const { getMarketPrice } = await import('../data/marketPrices');
                    valorPagoMercado = getMarketPrice(sugestao.nome_canonico, parseFloat(qtdBruta) || 0, unidadeNormalizada);
                  } catch {}
                  // Tour v6 (108): valor com 2 casas ("5,50", não "5,5").
                  const valorMercadoTexto = valorPagoMercado != null && Number.isFinite(Number(valorPagoMercado))
                    ? Number(valorPagoMercado).toFixed(2).replace('.', ',')
                    : null;
                  const atual = formRef.current || form;
                  const valorFinal = (valorMercadoTexto != null && (!atual.valor_pago || parseMoneyBR(atual.valor_pago) === 0))
                    ? valorMercadoTexto
                    : atual.valor_pago;
                  setForm(p => ({
                    ...p,
                    nome: sugestao.nome_canonico,
                    unidade_medida: unidadeNormalizada || p.unidade_medida,
                    quantidade_bruta: qtdBruta,
                    quantidade_liquida: qtdLiquida,
                    categoria_id: categoria_id || p.categoria_id,
                    // só preenche se user ainda não digitou um valor manual
                    valor_pago: (valorMercadoTexto != null && (!p.valor_pago || parseMoneyBR(p.valor_pago) === 0))
                      ? valorMercadoTexto
                      : p.valor_pago,
                  }));
                  // Tour v6 (108): os campos preenchidos pela sugestão continuavam
                  // vermelhos ("Diga quanto você comprou/pagou") e a Precí dizia
                  // que faltava. Tira o erro de cada campo que agora tem valor.
                  const temNumero = (v) => !!String(v ?? '').trim() && parseMoneyBR(v) > 0;
                  setErrors(p => ({
                    ...p,
                    nome: sugestao.nome_canonico ? undefined : p.nome,
                    quantidade_bruta: temNumero(qtdBruta) ? undefined : p.quantidade_bruta,
                    quantidade_liquida: temNumero(qtdLiquida) ? undefined : p.quantidade_liquida,
                    valor_pago: temNumero(valorFinal) ? undefined : p.valor_pago,
                  }));
                  // Frase de compra 2026-10: FC de referência aplicou líquida ≠ bruta
                  // → abre o toggle "Tem perda?" pra o campo não ficar escondido.
                  setTemPerda(deveAbrirPerda(qtdBruta, qtdLiquida));
                  // Marca como "estimado" pra UI mostrar badge amarelo
                  if (valorPagoMercado != null) {
                    try { setEhValorEstimado(true); } catch {}
                  }
                  setSugestaoDispensadaPara(normalizeStr(sugestao.nome_canonico));
                  setSugestao(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Usar sugestão"
              >
                <Icon name="check" size={12} color="#fff" />
                <Text style={styles.sugestaoBtnPrimarioText}>Usar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sugestaoBtn}
                onPress={() => {
                  setSugestaoDispensadaPara(normalizeStr(sugestao.nome_canonico));
                  setSugestao(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Dispensar sugestão"
              >
                <Text style={styles.sugestaoBtnText}>Dispensar</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Frase de compra 2026-10: "Comprei [5] [kg] por R$ [25,00]".
            Substitui Unidade / Qtd. Bruta / Valor pago. Mesmo estado e mesmas
            colunas salvas (quantidade_bruta, unidade_medida, valor_pago) — só a
            apresentação mudou. flexWrap: no mobile quebra em duas linhas
            ("Comprei [5] [kg]" / "por R$ [25,00]"), no desktop fica numa só. */}
        {/* Rodada 4: duas linhas fixas, "Comprei [1000] [g]" e "por R$ [18,99]",
            para o R$ nunca ficar numa linha e o campo na outra. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: errors.quantidade_bruta ? 2 : spacing.sm }}>
          <Text style={sentenceWordStyle}>Comprei</Text>
          <InputField
            value={form.quantidade_bruta}
            onChangeText={(bruto) => {
              // 2ª rodada web 26/12: dígitos, ponto de milhar e uma vírgula só.
              const v = aceitarDigitacaoQuantidade(formRef.current?.quantidade_bruta, bruto);
              // Pra 'un' não existe bruta/líquida (Sessão 28.21) — líquida segue a bruta.
              setForm(p => (p.unidade_medida === 'un'
                ? { ...p, quantidade_bruta: v, quantidade_liquida: v }
                : { ...p, quantidade_bruta: v }));
              // Tour 11 (F04b): editando, apagar o "Comprei" já marca o campo
              // (borda e "Diga quanto você comprou"); antes ficava só o
              // placeholder cinza e o salvar recusava sem mostrar onde.
              const vazio = !!editId && !String(v || '').trim();
              setErrors(p => ({ ...p, quantidade_bruta: vazio ? true : undefined }));
            }}
            keyboardType="decimal-pad"
            inputMode="decimal"
            placeholder="5"
            error={errors.quantidade_bruta}
            style={{ marginBottom: 0, width: 88 }}
            inputStyle={{ textAlign: 'center' }}
            testID="compra-quantidade"
          />
          <PickerSelect
            value={form.unidade_medida}
            displayValue={form.unidade_medida}
            onValueChange={escolherUnidade}
            options={UNIDADES_MEDIDA.map(u => ({ label: u.label, value: u.value }))}
            style={{ marginBottom: 0, width: 92 }}
          />
        </View>
        {/* Tour v7 desktop (031): o erro da quantidade fica embaixo do "Comprei"
            (antes os dois erros iam juntos embaixo do preço). */}
        {errors.quantidade_bruta ? (
          <Text style={{ fontSize: fonts.tiny || 11, color: colors.error, fontFamily: fontFamily.medium, fontWeight: '500', marginBottom: spacing.sm }} accessibilityLiveRegion="polite">
            {MSG_QUANTIDADE_OBRIGATORIA}
          </Text>
        ) : null}
        {/* Tour 7 (F02): rótulo "Valor pago por 2 kg" (utils/rotuloPrecoCompra). */}
        <Text style={{ fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.medium, fontWeight: '500', marginBottom: 2 }} numberOfLines={1}>
          {rotuloValorPago}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs }}>
          <Text style={sentenceWordStyle}>R$</Text>
          <InputField
            inputRef={valorPagoInputRef}
            value={form.valor_pago}
            onChangeText={(v) => { setForm(p => ({ ...p, valor_pago: aceitarDigitacaoDinheiro(p.valor_pago, v) })); setErrors(p => ({ ...p, valor_pago: undefined })); setEhValorEstimado(false); }}
            keyboardType="decimal-pad"
            inputMode="decimal"
            placeholder="25,00"
            error={errors.valor_pago}
            style={{ marginBottom: 0, width: 110 }}
            testID="compra-valor"
          />
          <InfoTooltip
            reacao="nota"
            title="Como preencher"
            text="Escreva quanto veio no pacote e quanto você pagou nele, como está na nota; o preço do kg ou da unidade o app calcula."
            examples={['Comprei 1 kg de cebola por R$ 5,00', 'Comprei 500 g de camarão por R$ 35,00', 'Comprei 12 un de ovos por R$ 18,00']}
          />
        </View>
        {errors.valor_pago ? (
          <Text style={{ fontSize: fonts.tiny || 11, color: colors.error, fontFamily: fontFamily.medium, fontWeight: '500', marginBottom: spacing.sm }} accessibilityLiveRegion="polite">
            {MSG_VALOR_OBRIGATORIO}
          </Text>
        ) : avisoValorSemVirgula(form.valor_pago) ? (
          // Tour 8 (F12): "2500" sem vírgula é R$ 2.500,00; diz o que entendeu.
          <Text style={{ fontSize: fonts.tiny || 11, color: colors.textSecondary, fontFamily: fontFamily.medium, fontWeight: '500', marginBottom: spacing.sm }} accessibilityLiveRegion="polite">
            {avisoValorSemVirgula(form.valor_pago)}
          </Text>
        ) : (
          <View style={{ height: spacing.xs }} />
        )}

        {/* APP-14: badge "valor estimado" quando o item veio pré-preenchido pelo Kit de Início */}
        {ehValorEstimado && (
          <View style={styles.estimadoBadge}>
            <Icon name="info" size={14} color={colors.warning} style={{ marginRight: 6 }} />
            <Text style={styles.estimadoBadgeText}>
              Preço estimado. Troque pelo que você pagou.
            </Text>
          </View>
        )}

        {/* Frase de compra 2026-10: "Qtd. Líquida" escondida atrás do toggle
            "Tem perda?". Off → quantidade_liquida vazia → liquidaEfetiva = bruta
            (mesma regra do walkthrough 2026-09). Sessão 28.21: 'un' não tem perda. */}
        {form.unidade_medida !== 'un' && (
          <>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: spacing.xs + 2, marginBottom: spacing.xs, minHeight: 40 }}
              onPress={() => {
                const next = !temPerda;
                setTemPerda(next);
                if (!next) {
                  setForm(p => ({ ...p, quantidade_liquida: '' }));
                  setErrors(p => ({ ...p, quantidade_liquida: undefined }));
                }
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: temPerda }}
              accessibilityLabel="Tem perda? (casca, aparas, o que vai fora)"
              activeOpacity={0.7}
            >
              <Icon name={temPerda ? 'check-square' : 'square'} size={18} color={temPerda ? colors.primary : colors.textSecondary} duotone={false} />
              <Text style={{ fontSize: 13, color: colors.text, fontFamily: fontFamily.regular }}>
                Tem perda? (casca, aparas, o que vai fora)
              </Text>
            </TouchableOpacity>
            {temPerda && (
              <>
                <InputField
                  label="Quanto sobra depois de limpar"
                  value={form.quantidade_liquida}
                  onChangeText={(v) => { setForm(p => ({ ...p, quantidade_liquida: aceitarDigitacaoQuantidade(p.quantidade_liquida, v) })); setErrors(p => ({ ...p, quantidade_liquida: undefined })); }}
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  placeholder={form.quantidade_bruta ? `Menos que ${form.quantidade_bruta}` : 'Ex.: 0,8'}
                  suffix={sufixoUnidade()}
                  error={errors.quantidade_liquida || sobraInvalida}
                  style={{ marginBottom: spacing.xs }}
                  rightLabel={
                    <InfoTooltip
                      title="Quanto sobra depois de limpar"
                      text="É o peso ou volume que você aproveita depois de tirar casca, osso, semente, talo ou o que vai pro lixo, e o app divide o que você pagou por essa quantidade."
                      examples={[
                        '1 kg de maracujá rende 350 g de polpa',
                        '500 g de camarão limpo = 350 g',
                        '1 kg de cebola descascada = 800 g',
                      ]}
                    />
                  }
                />
                {sobraInvalida ? (
                  <Text style={[maisStyles.dica, { color: colors.error }]} accessibilityLiveRegion="polite">
                    A sobra não pode passar do que você comprou ({form.quantidade_bruta} {sufixoUnidade()}).
                  </Text>
                ) : (
                  <Text numberOfLines={1} style={maisStyles.dica}>
                    Na mesma unidade da compra ({sufixoUnidade()}).
                  </Text>
                )}
              </>
            )}
          </>
        )}

        {/* Resultado calculado — Frase de compra 2026-10: lido como resultado
            pra leigo ("Isso dá R$ 5,00 por kg"). Mesmo cálculo de antes
            (calcPrecoBase sobre a líquida efetiva). */}
        {temDadosCalculo ? (
          <>
            {/* Rodada 5 (F02): resumo centralizado, "Sai a R$ 18,99 o kg". */}
            {/* Rodada 6 (F02): uma linha só, caixa mais baixa. */}
            <View style={[styles.resultChip, styles.resultChipHighlight, { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, marginTop: spacing.xs }]}>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: fontFamily.regular, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                {'Sai a '}
                <Text style={{ fontSize: 16, color: colors.primary, fontFamily: fontFamily.bold, fontWeight: '700' }}>
                  {fraseCustoResultado(precoBase, form.unidade_medida)}
                </Text>
              </Text>
              {/* Simplificação 12/2026: antes eram mais 2 caixinhas (Aproveitamento /
                  Perda) + 2 textos longos. Agora uma linha só, mesmos números. */}
              {perdaPercent > 0 && (
                <Text numberOfLines={1} style={{ fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 2, textAlign: 'center' }}>
                  Já descontando a perda de {perdaPercent.toFixed(0)}% (aproveita {aproveitamento}%)
                </Text>
              )}
            </View>
          </>
        ) : (
          <View style={styles.resultEmpty}>
            <Icon name="bar-chart-2" size={14} color={colors.disabled} />
            <Text style={styles.resultEmptyText}>
              Preencha a compra acima para ver o preço do kg, do litro ou da unidade.
            </Text>
          </View>
        )}

        {/* Mais opções (recolhido): categoria, marca e histórico de preço */}
        <TouchableOpacity
          style={maisStyles.header}
          onPress={() => setMaisOpcoes(v => !v)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: maisOpcoes }}
          accessibilityLabel="Mais opções"
        >
          <Text style={maisStyles.titulo}>
            Mais opções <Text style={maisStyles.tituloDica}>(categoria, marca)</Text>
          </Text>
          <Icon name={maisOpcoes ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        {maisOpcoes && (
        <View style={maisStyles.corpo}>
        {/* Categoria (Frase de compra 2026-10: "Marca" desceu pra baixo da frase) */}
        <View style={styles.pickerContainer}>
          <Text style={styles.pickerLabel}>Categoria</Text>
          <TouchableOpacity style={styles.pickerSelector} onPress={() => { setCatPickerVisible(true); setNovaCatMode(false); }}>
            {form.categoria_id && (() => {
                const idx = categorias.findIndex(x => x.id === form.categoria_id);
                return idx >= 0 ? <View style={[styles.catDot, { backgroundColor: corDaCategoria(categorias[idx].nome) }]} /> : null;
              })()}
            <Text style={[styles.pickerText, !form.categoria_id && styles.pickerPlaceholder, form.categoria_id && { flex: 1 }]} numberOfLines={1}>
              {form.categoria_id
                ? (() => { const c = categorias.find(x => x.id === form.categoria_id); return c ? c.nome : 'Selecione'; })()
                : 'Selecione'}
            </Text>
            <Icon name="chevron-down" size={14} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Marca — opcional */}
        <InputField
          label="Marca (opcional)"
          value={form.marca}
          onChangeText={(v) => setForm(p => ({ ...p, marca: v }))}
          placeholder="Pode deixar em branco"
          style={styles.fieldCompact}
        />

        {/* Histórico de preços */}
        {editId && historicoPrecos.length > 1 && (
          <View style={styles.historicoSection}>
            <View style={styles.historicoHeader}>
              <Icon name="trending-up" size={14} color={colors.textSecondary} />
              <Text style={styles.historicoTitle}>Histórico de preço</Text>
            </View>
            <View style={styles.historicoChart}>
              {(() => {
                // Ordena por data crescente: mais antigo (esquerda) → mais recente
                // (direita). Antes fazia `.reverse()` sobre dado já cronológico, o que
                // invertia tudo: `ultimo`/`penultimo` trocados (variação com sinal
                // errado — "Caiu" quando subiu), barra destacada e esquerda/direita.
                const sorted = [...historicoPrecos].sort((a, b) => new Date(a.data || 0) - new Date(b.data || 0));
                const precos = sorted.map(h => h.valor_pago);
                const max = Math.max(...precos);
                const min = Math.min(...precos);
                const range = max - min || 1;
                const ultimo = precos[precos.length - 1];
                const penultimo = precos.length >= 2 ? precos[precos.length - 2] : ultimo;
                const variacao = penultimo > 0 ? ((ultimo - penultimo) / penultimo * 100) : 0;
                return (
                  <>
                    <View style={styles.historicoBarContainer}>
                      {sorted.map((h, i) => {
                        const p = h.valor_pago;
                        const heightPct = ((p - min) / range);
                        const height = Math.max(12, heightPct * 56 + 12);
                        const isLast = i === sorted.length - 1;
                        const data = h.data ? new Date(h.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
                        return (
                          <View key={h.id || i} style={styles.historicoBarWrapper}>
                            <Text style={styles.historicoBarPrice}>{formatCurrency(p)}</Text>
                            <View style={[styles.historicoBar, {
                              height,
                              backgroundColor: isLast ? colors.primary : colors.primary + '30',
                            }]} />
                            {data ? <Text style={styles.historicoBarDate}>{data}</Text> : null}
                            <TouchableOpacity
                              style={styles.historicoDeleteBtn}
                              onPress={() => setConfirmDelete({
                                titulo: 'Excluir registro de preço',
                                nome: `${data || 'Registro'} — ${formatCurrency(p)}`,
                                onConfirm: async () => {
                                  try {
                                    const db = await getDatabase();
                                    await db.runAsync('DELETE FROM historico_precos WHERE id = ?', [h.id]);
                                    setHistoricoPrecos(prev => prev.filter(x => x.id !== h.id));
                                  } catch (e) {
                                    // F2-J2-03: catch antes era silencioso — log para diagnóstico
                                    if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.deleteHistorico]', e);
                                  }
                                  setConfirmDelete(null);
                                },
                              })}
                              hitSlop={hitSlopPara(16)}
                              accessibilityRole="button"
                              accessibilityLabel="Excluir este registro de preço"
                              {...(Platform.OS === 'web' ? { title: 'Excluir este registro de preço' } : {})}
                            >
                              <Icon name="x" size={9} color={colors.error + '80'} />
                            </TouchableOpacity>
                          </View>
                        );
                      })}
                    </View>
                    <View style={styles.historicoInfo}>
                      <Text style={[styles.historicoInfoText, {
                        color: variacao > 0 ? colors.error : variacao < 0 ? colors.success : colors.textSecondary
                      }]}>
                        {variacao > 0 ? '▲ Subiu' : variacao < 0 ? '▼ Caiu' : '= Estável'} {formatPercentBR(Math.abs(variacao), 1)}
                      </Text>
                    </View>
                  </>
                );
              })()}
            </View>
          </View>
        )}

        </View>
        )}

        </View>

        {/* Salvar (edição) */}
        {editId && (
          <View style={isDesktop && Platform.OS === 'web' ? RODAPE_FIXO_WEB : null}>
          <PressableAnimado
            style={[styles.btnSaveEdit, pulso.estilo]}
            onPress={salvarEVoltarUmaVez}
            onPressIn={pulso.aoPressionar}
            onPressOut={pulso.aoSoltar}
            disabled={voltando || pulso.mostrando}
            accessibilityRole="button"
            // Tour v8 (Android 43): "ocupado" só gravando de verdade (com o nome
            // vazio o toque só marca o campo, nada é gravado).
            accessibilityState={{ disabled: voltando, busy: voltando && isFormComplete(form) }}
          >
            <Icon name="check" size={14} color="#fff" duotone={false} style={{ marginRight: 5 }} />
            <Text style={styles.btnSaveEditText}>{pulso.mostrando ? 'Salvo' : (voltando && isFormComplete(form)) ? 'Salvando…' : 'Salvar e voltar'}</Text>
          </PressableAnimado>
          </View>
        )}

        {/* Duplicar + Excluir */}
        {editId && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.md, marginTop: spacing.sm }}>
            {isFormComplete(form) && <TouchableOpacity style={[styles.btnDelete, { borderColor: colors.primary + '30' }]} onPress={async () => {
              if (!exigirEscrita()) return; // só leitura: abre a assinatura
              const f = formRef.current;
              // Salva o item atual antes de duplicar
              // F2-J2-03: catch antes era silencioso — log do erro de auto-save
              try { await autoSave(); } catch(e) {
                if (typeof console !== 'undefined' && console.error) console.error('[MateriaPrimaForm.duplicar.autoSave]', e);
              }
              const db = await getDatabase();
              // F2-J2-03 / CR-1: parseNum (Number.isFinite) com fallbacks `?? 0` / `|| 1`
              const result = await db.runAsync('INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
                [f.nome.trim() + ' (cópia)', f.marca, f.categoria_id, parseNum(f.quantidade_bruta) ?? 0, liquidaEfetiva(f.quantidade_bruta, f.quantidade_liquida) ?? 0, parseNum(f.fator_correcao) ?? 1, f.unidade_medida, parseMoney(f.valor_pago) ?? 0, parseNum(f.preco_por_kg) ?? 0]);
              if (result?.lastInsertRowId) { allowExit.current = true; navigation.replace('MateriaPrimaForm', { id: result.lastInsertRowId }); }
            }}>
              <Icon name="copy" size={13} color={colors.primary} duotone={false} style={{ marginRight: 5 }} />
              <Text style={[styles.btnDeleteText, { color: colors.primary }]}>Duplicar</Text>
            </TouchableOpacity>}
            <TouchableOpacity style={styles.btnDelete} onPress={solicitarExclusao}>
              <Icon name="trash-2" size={13} color={colors.error} duotone={false} style={{ marginRight: 5 }} />
              <Text style={styles.btnDeleteText}>Excluir</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Auto-save status (edição) */}
        {editId && saveStatus && (
          <View style={styles.autoSaveInline}>
            <SaveStatus status={saveStatus} variant="badge" />
          </View>
        )}

        {/* Botão salvar (novo) */}
        {/* Tour desktop v6 (036): com "Mais opções" aberto o botão ficava
            cortado no rodapé da janela. No computador ele gruda no fim da área
            visível (sticky) e fica sempre à mão. */}
        {!editId && (
          <View style={isDesktop && Platform.OS === 'web' ? RODAPE_FIXO_WEB : null}>
          <PressableAnimado
            style={[
              styles.btnSave,
              isDesktop && { maxWidth: 360, alignSelf: 'center', width: '100%' },
              pulso.estilo,
            ]}
            onPress={() => salvarNovo()}
            onPressIn={pulso.aoPressionar}
            onPressOut={pulso.aoSoltar}
            disabled={saving || pulso.mostrando}
            accessibilityRole="button"
            accessibilityLabel="Salvar ingrediente"
            accessibilityState={{ disabled: saving, busy: saving }}
          >
            <Text style={styles.btnSaveText}>{pulso.mostrando ? '✓ Salvo' : saving ? 'Salvando…' : 'Salvar ingrediente'}</Text>
          </PressableAnimado>
          </View>
        )}

        {/* Tour v7 desktop (030): no computador (janela, rodapé grudado) o
            respiro de 40 px virava um vão vazio embaixo do Salvar. */}
        {!(isDesktop && Platform.OS === 'web') && <View style={{ height: 40 }} />}
      </View>

      {/* Modal de seleção / criação de subcategoria */}
      <Modal visible={catPickerVisible} transparent animationType="fade" onRequestClose={() => { setCatPickerVisible(false); setNovaCatMode(false); }}>
        <TecladoNoModal>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => { setCatPickerVisible(false); setNovaCatMode(false); }}>
          <TouchableOpacity activeOpacity={1} style={styles.modalContent} onPress={() => {}}>

            {!novaCatMode ? (
              <>
                <Text style={styles.modalTitle}>Categoria</Text>

                <ScrollView keyboardShouldPersistTaps={TOQUES_COM_TECLADO} style={{ maxHeight: 300 }}>
                  {categorias.map((c, idx) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.catOption, form.categoria_id === c.id && styles.catOptionAtivo]}
                      onPress={() => {
                        setForm(p => ({ ...p, categoria_id: c.id }));
                        setCatPickerVisible(false);
                      }}
                    >
                      <View style={[styles.catDot, { backgroundColor: corDaCategoria(c.nome) }]} />
                      <Text style={[styles.catOptionText, { flex: 1 }, form.categoria_id === c.id && styles.catOptionTextAtivo]}>{c.nome}</Text>
                      {form.categoria_id === c.id && <Icon name="check" size={16} color={colors.primary} />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <TouchableOpacity style={styles.novaCatBtn} onPress={() => setNovaCatMode(true)}>
                  <Icon name="plus" size={16} color={colors.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.novaCatBtnText}>Criar nova categoria</Text>
                </TouchableOpacity>

                {form.categoria_id && (
                  <TouchableOpacity
                    style={styles.limparBtn}
                    onPress={() => { setForm(p => ({ ...p, categoria_id: null })); setCatPickerVisible(false); }}
                  >
                    <Text style={styles.limparBtnText}>Remover categoria</Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>Nova categoria</Text>

                <Text style={styles.modalLabel}>Nome</Text>
                <TextInput
                  style={styles.modalInput}
                  value={novaCatNome}
                  onChangeText={setNovaCatNome}
                  placeholder="Ex: Laticínios, Temperos..."
                  placeholderTextColor={colors.placeholder}
                  autoFocus
                />

                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setNovaCatMode(false)}>
                    <Text style={styles.modalCancelText}>Voltar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSaveBtn} onPress={async () => {
                    if (!novaCatNome.trim()) return Alert.alert(t.alertAttention, t.validation.requiredCategoryName);
                    const db = await getDatabase();
                    const result = await db.runAsync('INSERT INTO categorias_insumos (nome, icone) VALUES (?, ?)', [novaCatNome.trim(), novaCatIcone]);
                    const newId = result.lastInsertRowId;
                    setForm(p => ({ ...p, categoria_id: newId }));
                    setNovaCatNome('');
                    setNovaCatIcone('tag');
                    setNovaCatMode(false);
                    setCatPickerVisible(false);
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

      {/* Tour v5 (159): preço muito alto, a Precí desconfiada pergunta antes de gravar. */}
      <Modal visible={!!avisoPrecoAlto} transparent animationType="fade" onRequestClose={corrigirPrecoAlto}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            <PreciReacao naJanela reacao="desconfia" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>{avisoPrecoAlto?.pergunta}</Text>
            <Text style={styles.incompleteDesc}>Confira o valor pago e a quantidade da compra.</Text>
            <TouchableOpacity style={styles.incompleteBtnEdit} onPress={corrigirPrecoAlto} activeOpacity={0.7} accessibilityRole="button">
              <Icon name="edit-2" size={15} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Corrigir</Text>
            </TouchableOpacity>
            <Pressable
              style={sairPrecoStyles.btn}
              onPress={() => { const seguir = avisoPrecoAlto?.seguir; setAvisoPrecoAlto(null); if (seguir) seguir(); }}
              accessibilityRole="button"
            >
              <Text style={sairPrecoStyles.texto}>Está certo</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Tour 7 (F05b): "Margem em risco" no modal do app (antes: Alert cinza do Android). */}
      <Modal visible={!!avisoMargem} transparent animationType="fade" onRequestClose={() => { const c = avisoMargem?.continuar; setAvisoMargem(null); if (c) c(); }}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            {/* Tour v5: a Precí no lugar do ícone (regra 1: ela é a porta-voz). */}
            <PreciReacao naJanela reacao="preocupa" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>Lucro apertado</Text>
            <Text style={styles.incompleteDesc}>{tituloAvisoMargem(avisoMargem?.itens?.length || 0)}</Text>
            {(avisoMargem?.itens || []).slice(0, 6).map(l => (
              <Text key={l} style={[styles.incompleteDesc, { marginBottom: 2, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text }]}>{l}</Text>
            ))}
            <Text style={[styles.incompleteDesc, { marginTop: spacing.xs }]}>Vale rever o preço de venda.</Text>
            <TouchableOpacity
              style={styles.incompleteBtnEdit}
              onPress={() => { const c = avisoMargem?.continuar; setAvisoMargem(null); if (c) c(); }}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={styles.incompleteBtnEditText}>Entendi</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Troca de unidade entre famílias (padrão do "Sair da conta"). */}
      <TrocaUnidadeModal
        mensagem={avisoTrocaUnidade?.mensagem}
        onCancelar={() => setAvisoTrocaUnidade(null)}
        onConfirmar={() => { const v = avisoTrocaUnidade?.unidade; setAvisoTrocaUnidade(null); if (v) aplicarUnidade(v); }}
      />

      {/* F07/F08: preço mudado e não salvo ao sair (3 opções → Modal + Pressable). */}
      <Modal visible={showSairPreco} transparent animationType="fade" onRequestClose={continuarEditandoPreco}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            {/* Tour v5: a Precí no lugar do ícone (regra 1: ela é a porta-voz). */}
            <PreciReacao naJanela reacao="atencao" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>Salvar as mudanças?</Text>
            {/* Tour 10 (F19c): texto genérico (mexer só na perda dizia "você
                mudou o preço"); com campo em erro, o botão leva ao campo. */}
            <Text style={styles.incompleteDesc}>
              {compraComErro
                ? 'Você mudou dados da compra, mas um campo está com erro. Corrija para salvar, ou descarte as mudanças.'
                : 'Você mudou dados da compra deste ingrediente e ainda não salvou.'}
            </Text>
            {compraComErro ? (
              <Pressable style={styles.incompleteBtnEdit} onPress={continuarEditandoPreco} accessibilityRole="button" accessibilityLabel="Corrigir o campo com erro">
                <Icon name="edit-2" size={15} color="#fff" style={{ marginRight: 6 }} />
                <Text style={styles.incompleteBtnEditText}>Corrigir</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.incompleteBtnEdit} onPress={salvarSairPreco} accessibilityRole="button" accessibilityLabel="Salvar">
                <Icon name="check" size={15} color="#fff" style={{ marginRight: 6 }} />
                <Text style={styles.incompleteBtnEditText}>Salvar</Text>
              </Pressable>
            )}
            <Pressable style={styles.incompleteBtnDelete} onPress={descartarSairPreco} accessibilityRole="button" accessibilityLabel="Descartar">
              <Icon name="x" size={15} color={colors.error} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnDeleteText}>Descartar</Text>
            </Pressable>
            {!compraComErro && (
              <Pressable style={sairPrecoStyles.btn} onPress={continuarEditandoPreco} accessibilityRole="button" accessibilityLabel="Continuar editando">
                <Text style={sairPrecoStyles.texto}>Continuar editando</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal de campos incompletos */}
      <Modal visible={showUnsavedModal} transparent animationType="fade" onRequestClose={handleContinueEditing}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            {/* Tour v5: a Precí no lugar do ícone (regra 1: ela é a porta-voz). */}
            <PreciReacao naJanela reacao="atencao" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>Salvar antes de sair?</Text>
            <Text style={styles.incompleteDesc}>
              Você preencheu este ingrediente mas ainda não salvou. Se sair agora, os dados serão perdidos.
            </Text>
            <TouchableOpacity style={styles.incompleteBtnEdit} onPress={handleSaveAndExit} activeOpacity={0.7}>
              <Icon name="check" size={15} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Salvar e sair</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.incompleteBtnEdit} onPress={handleContinueEditing} activeOpacity={0.7}>
              <Icon name="edit-2" size={15} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Continuar editando</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.incompleteBtnDelete} onPress={handleDiscardAndExit} activeOpacity={0.7}>
              <Icon name="x" size={15} color={colors.error} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnDeleteText}>Descartar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showIncompleteModal} transparent animationType="fade" onRequestClose={handleContinueEditing}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            {/* Tour v5: a Precí no lugar do ícone (regra 1: ela é a porta-voz). */}
            <PreciReacao naJanela reacao={editId ? 'ops' : reacaoDe('descartar')} tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>{editId ? 'Campos obrigatórios' : 'Descartar?'}</Text>
            {/* Tour v6 (196): item novo ainda não foi salvo; "excluir" soava como apagar algo salvo. */}
            <Text style={styles.incompleteDesc}>
              {editId
                ? 'Preencha todos os campos obrigatórios antes de sair. Deseja excluir este ingrediente ou continuar editando?'
                : 'Faltam dados para salvar o ingrediente. Quer continuar preenchendo ou descartar o que digitou?'}
            </Text>
            <TouchableOpacity style={styles.incompleteBtnEdit} onPress={handleContinueEditing} activeOpacity={0.7}>
              <Icon name="edit-2" size={15} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Continuar editando</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.incompleteBtnDelete} onPress={handleDeleteAndExit} activeOpacity={0.7}>
              <Icon name={editId ? 'trash-2' : 'x'} size={15} color={colors.error} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnDeleteText}>{editId ? 'Excluir ingrediente' : 'Descartar'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </KeyboardAvoidingView>
    </ModalFormWrapper>
  );
}

// Simplificação 12/2026 — mesmo padrão nos 3 formulários (ingrediente,
// embalagem, receita base): dica de 1 linha e "Mais opções" recolhido.
// (Os estilos principais desta tela ficam em styles/materiaPrimaForm.styles.js.)
const sairPrecoStyles = {
  btn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs, alignSelf: 'stretch' },
  texto: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary },
};

const maisStyles = {
  dica: {
    fontSize: 12, lineHeight: 16, color: colors.textSecondary, fontFamily: fontFamily.regular,
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    minHeight: 44, marginTop: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  titulo: { flex: 1, fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  tituloDica: { fontSize: 12, fontFamily: fontFamily.regular, fontWeight: '400', color: colors.textSecondary },
  corpo: { paddingTop: spacing.xs },
};
