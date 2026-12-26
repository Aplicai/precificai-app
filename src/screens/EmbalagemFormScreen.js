import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScrollView, View, StyleSheet, TouchableOpacity, Text, Alert, Modal, TextInput, Platform, ActivityIndicator } from 'react-native';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import { getCategoriasPadraoDaEmbalagem } from '../services/embalagemPadrao';
import InputField from '../components/InputField';
import PickerSelect from '../components/PickerSelect';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import PreciDica from '../components/preci/PreciDica';
import PreciSemConexao from '../components/preci/PreciSemConexao';
import { estadoCargaFicha, podeGravarRegistro } from '../utils/gravacaoSegura';
import { falaFormEmbalagem } from '../components/preci/formularios';
import PreciReacao from '../components/preci/PreciReacao';
import { reacaoDe } from '../components/preci/reacoes';
import SaveStatus from '../components/SaveStatus';
import ModalFormWrapper from '../components/ModalFormWrapper';
import SomenteLeituraFaixa from '../components/SomenteLeituraFaixa';
import usePlan from '../hooks/usePlan';
import { exigirEscrita, estaSomenteLeitura } from '../utils/somenteLeitura';
import { colors, spacing, fonts, fontFamily, borderRadius, layout, compact } from '../utils/theme';
import { hitSlopPara } from '../utils/alvoToque';
import { useIsFocused, useFocusEffect } from '@react-navigation/native';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useListDensity from '../hooks/useListDensity';
import { calcPrecoUnitarioEmbalagem, formatCurrency, formatCurrencyUnit, formatPercentBR, parseDecimalBR, parseMoneyBR, aceitarDigitacaoDinheiro, aceitarDigitacaoQuantidade } from '../utils/calculations';
import { resolveCategoriaId } from '../utils/categoriaValida';
// Walkthrough 2026-09: mesmo bug do MateriaPrimaForm ("5.9" em vez de "5,90"
// ao editar) — helper compartilhado (ver docstring de insumoFormHelpers.js).
import { formatDecimalBR, formatMoneyBR } from '../utils/insumoFormHelpers';
import { t } from '../i18n/pt-BR';
import { showToast } from '../utils/toastBus';
// Sprint 2 S5 — checagem central de dependências antes de delete (audit P0-05).
import { contarDependencias, formatarMensagemDeps } from '../services/dependenciesService';
import TecladoNoModal, { TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import usePulsoSucesso, { PressableAnimado } from '../hooks/usePulsoSucesso';
import { SALVAR_INVALIDO, desfechoDoSalvar } from '../utils/pulsoSucesso';

const UNIDADES_EMBALAGEM = [
  { label: 'Unidades', value: 'Unidades' },
  { label: 'Metros', value: 'Metros' },
  { label: 'Rolos', value: 'Rolos' },
];

// "por unidade" / "por metro" / "por rolo" na frase do resultado.
function sufixoUnidadeEmbalagem(unidade) {
  if (unidade === 'Metros') return 'o metro';
  if (unidade === 'Rolos') return 'o rolo';
  return 'cada uma';
}

export default function EmbalagemFormScreen({ route, navigation }) {
  const editId = route.params?.id;
  // Sessão 28.71: modo modal empilhado (cascata do EntityCreateModal via
  // ScreenInModal). Quando true, o retorno do resultado é por callback em vez
  // de navegar. Todos os campos/validações/padrão permanecem idênticos.
  const asModal = route.params?.asModal;
  const onSavedModal = route.params?.onSavedModal;
  const onCloseModal = route.params?.onCloseModal;
  const defaultCategoriaId = route.params?.defaultCategoriaId;
  const isFocused = useIsFocused();
  const { isDesktop, isMobile } = useResponsiveLayout();
  // Só leitura (fim do teste / pagamento vencido): consulta sim, autosave não.
  const { acesso } = usePlan();
  const somenteLeitura = acesso?.modo === 'leitura';
  const { isCompact, buttonHeight } = useListDensity();
  // Sessão Forms-Mobile — agrupamentos 2-col viram coluna no mobile p/ não
  // espremer os inputs e respeitar o padrão de 1-campo-por-linha.
  // Rodada 5: quantidade e unidade na mesma linha também no celular.
  const rowStyle = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.sm };
  const [form, setForm] = useState({
    nome: '', marca: '', categoria_id: null,
    quantidade: '', unidade_medida: 'Unidades', preco_embalagem: '',
  });
  const [categorias, setCategorias] = useState([]);
  // APP-36 — categorias DE PRODUTO (não da embalagem) para marcar como padrão
  const [categoriasProduto, setCategoriasProduto] = useState([]);
  const [categoriasPadraoSel, setCategoriasPadraoSel] = useState([]); // array de categoria_id — canal 'balcao'
  // Design embalagem-delivery-no-produto (2026-09-09): mesma embalagem pode ser
  // padrão de categorias diferentes por canal (balcão vs delivery).
  const [categoriasPadraoSelDelivery, setCategoriasPadraoSelDelivery] = useState([]); // canal 'delivery'
  const [catPickerVisible, setCatPickerVisible] = useState(false);
  const [novaCatMode, setNovaCatMode] = useState(false);
  const [novaCatNome, setNovaCatNome] = useState('');
  // Tour v5 (prints 151/152): saiu do "Nova categoria" sem salvar → campo limpo
  // (o texto velho se juntava ao novo na vez seguinte).
  useEffect(() => { if (!novaCatMode) setNovaCatNome(''); }, [novaCatMode]);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [errors, setErrors] = useState({});
  const [historicoPrecos, setHistoricoPrecos] = useState([]);
  const [showIncompleteModal, setShowIncompleteModal] = useState(false);
  // Rodada 2 Android: sair da edição com preço ou quantidade vazio/0 avisa que
  // nada disso foi salvo (a embalagem fica como estava).
  const [showSairInvalido, setShowSairInvalido] = useState(false);
  // Simplificação 12/2026: marca, categoria, padrão e histórico ficam em
  // "Mais opções" (recolhido). Visíveis só nome, preço, quantidade e unidade.
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const pendingNavAction = useRef(null);

  // Auto-save state
  const [saveStatus, setSaveStatus] = useState(null); // null | 'saving' | 'saved'
  const [saving, setSaving] = useState(false); // guarda contra toque duplo no "Salvar Embalagem"
  // Rodada UX 1.0.1: ref (síncrona) contra toque duplo + pulso "✓ Salvo" antes de sair.
  const savingRef = useRef(false);
  const pulso = usePulsoSucesso();
  const [loaded, setLoaded] = useState(false);
  // G08: editando, o formulário abria vazio (~2 s) até o banco responder.
  const [carregando, setCarregando] = useState(!!editId);
  // Tour v8 re-check (GRAVE 3): a embalagem não carregou (sem internet). Antes
  // abria o formulário VAZIO com "Salvar e voltar" ativo; agora a Precí com
  // "Tentar de novo" e nada é gravado (mesma regra da ficha do produto).
  const [erroCarga, setErroCarga] = useState(null);
  const erroCargaRef = useRef(null);
  function definirErroCarga(nivel) { erroCargaRef.current = nivel; setErroCarga(nivel); }
  const [recarregando, setRecarregando] = useState(false);
  async function recarregarItem() {
    setRecarregando(true);
    try { await carregarItem(); } finally { setRecarregando(false); }
  }
  const saveTimerRef = useRef(null);
  const formRef = useRef(form);
  formRef.current = form;
  const allowExit = useRef(false);
  // G10 (tour 9): "Salvando…" aparecia só por abrir a embalagem (o autosave
  // disparava com o form recém-carregado). Guarda o form como foi carregado /
  // salvo e só agenda o autosave quando ele mudar.
  const formSalvoRef = useRef(null);
  const chaveForm = (f) => JSON.stringify([f.nome, f.marca, f.categoria_id, f.quantidade, f.unidade_medida, f.preco_embalagem]);

  // Validação dos campos obrigatórios
  function validateForm(f) {
    const errs = {};
    if (!f.nome.trim()) errs.nome = true;
    if (!f.quantidade || parseDecimalBR(f.quantidade) <= 0) errs.quantidade = true;
    if (!f.preco_embalagem || parseMoneyBR(f.preco_embalagem) <= 0) errs.preco_embalagem = true;
    return errs;
  }

  // Preço ou quantidade vazio/0: não grava (zeraria o custo nos produtos).
  function valorInvalidoParaSalvar(f) {
    const q = parseDecimalBR(f.quantidade || '');
    const p = parseMoneyBR(f.preco_embalagem || '');
    return !(q > 0) || !(p > 0);
  }

  const podeSalvarNovo = !!String(form.nome || '').trim() && parseMoneyBR(form.preco_embalagem || '') > 0;

  function isFormComplete(f) {
    return Object.keys(validateForm(f)).length === 0;
  }

  useEffect(() => {
    navigation.setOptions({ title: editId ? 'Editar embalagem' : 'Nova embalagem' });
    if (editId) {
      loadItem();
    } else {
      setLoaded(true);
    }
  }, [editId]);

  // F2-J2-01: recarrega categorias ao retornar para a tela
  // (categoria criada inline em outro form precisa aparecer aqui sem reabrir)
  useFocusEffect(useCallback(() => { loadCategorias(); }, []));

  // Sessão 28.71: no modo modal empilhado, herda categoria default do pai (se
  // houver). Só ao criar e uma vez.
  useEffect(() => {
    if (editId) return;
    if (defaultCategoriaId == null) return;
    setForm(p => (p.categoria_id == null ? { ...p, categoria_id: defaultCategoriaId } : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultCategoriaId, editId]);

  // Sessão Mobile-29 — bug fix tab Embalagens reabrindo form anterior.
  // Quando o usuário troca de tab estando dentro do form, ao voltar para
  // a tab Embalagens o RN Stack restaurava o form (top da stack). Agora,
  // ao blur (perder foco) sem ser por saída explícita do form, fazemos
  // pop pra que a próxima vinda à tab caia direto na lista.
  // Idempotente: só roda em modo edição (criação tem beforeRemove guard).
  const blurPopTimer = useRef(null);
  useEffect(() => {
    if (!editId) return;
    const unsub = navigation.addListener('blur', () => {
      // Cancela timer anterior se ainda pendente.
      if (blurPopTimer.current) clearTimeout(blurPopTimer.current);
      // Defer pra deixar o auto-save terminar e evitar race com o navigator.
      blurPopTimer.current = setTimeout(() => {
        try {
          allowExit.current = true;
          if (navigation.canGoBack && navigation.canGoBack()) {
            navigation.goBack();
          }
        } catch (_) {}
      }, 250);
    });
    const unsubFocus = navigation.addListener('focus', () => {
      // Se a tela voltou a focar antes do timer disparar, cancelamos o pop.
      if (blurPopTimer.current) {
        clearTimeout(blurPopTimer.current);
        blurPopTimer.current = null;
      }
    });
    return () => {
      unsub();
      unsubFocus();
      if (blurPopTimer.current) clearTimeout(blurPopTimer.current);
    };
  }, [navigation, editId]);

  // Intercepta saída para validar campos
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (allowExit.current) return;
      if (editId) {
        // Edição: o autosave grava o resto. Preço ou quantidade vazio/0 não
        // é gravado; avisa antes de sair em vez de sair calado.
        const fe = formRef.current;
        if (formSalvoRef.current != null && chaveForm(fe) === formSalvoRef.current) return;
        if (!valorInvalidoParaSalvar(fe)) return;
        e.preventDefault();
        pendingNavAction.current = e.data.action;
        setShowSairInvalido(true);
        return;
      }

      const f = formRef.current;
      if (!f.nome.trim() && !f.quantidade && !f.preco_embalagem) return;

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
  useEffect(() => {
    if (!editId || !loaded || somenteLeitura) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    // G10: nada mudou desde a carga / último save → não salva nem mostra "Salvando…".
    if (formSalvoRef.current != null && chaveForm(form) === formSalvoRef.current) return;

    setSaveStatus(null);
    saveTimerRef.current = setTimeout(() => {
      autoSave();
    }, 600);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [form, loaded, somenteLeitura]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  async function loadCategorias() {
    const db = await getDatabase();
    setCategorias(await db.getAllAsync('SELECT * FROM categorias_embalagens ORDER BY nome'));
    // APP-36 — categorias de produto (pra marcar embalagem como padrão delas)
    try {
      setCategoriasProduto(await db.getAllAsync('SELECT id, nome FROM categorias_produtos ORDER BY nome'));
    } catch (_) { /* tabela pode ter outro nome em build antigo */ }
  }

  async function loadItem() {
    try {
      await carregarItem();
    } finally {
      setCarregando(false);
    }
  }

  async function carregarItem() {
    const db = await getDatabase();
    // Rodada 19 (tour 18: 1ª abertura >3 s em "Abrindo a embalagem…"): a
    // embalagem e as categorias-padrão (balcão e delivery) eram 3 idas ao
    // servidor em fila, com um import dinâmico no meio. Agora saem juntas.
    const padroesP = Promise.all([
      getCategoriasPadraoDaEmbalagem(db, editId, 'balcao'),
      getCategoriasPadraoDaEmbalagem(db, editId, 'delivery'),
    ]);
    padroesP.catch(() => {});
    let item = null;
    try {
      item = await db.getFirstAsync('SELECT * FROM embalagens WHERE id = ?', [editId]);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[EmbalagemForm.loadItem]', e);
      item = null;
    }
    // getFirstAsync devolve null em erro e em "não existe": nos dois o form
    // ficaria vazio e salvar sobrescreveria a embalagem → bloqueia.
    if (!item) { definirErroCarga('registro'); setLoaded(true); return; }
    definirErroCarga(null);
    if (item) {
      const carregado = {
        nome: item.nome, marca: item.marca || '',
        categoria_id: item.categoria_id || null,
        // Walkthrough 2026-09: formata em PT-BR ao carregar (antes "5.9" em vez de "5,90").
        quantidade: formatDecimalBR(item.quantidade),
        unidade_medida: item.unidade_medida || 'Unidades',
        preco_embalagem: formatMoneyBR(item.preco_embalagem),
      };
      formSalvoRef.current = chaveForm(carregado);
      setForm(carregado);
      // APP-36 — carrega categorias para as quais esta embalagem é padrão,
      // por canal (balcão e delivery são independentes).
      try {
        const [padroesBalcao, padroesDelivery] = await padroesP;
        setCategoriasPadraoSel(padroesBalcao);
        setCategoriasPadraoSelDelivery(padroesDelivery);
      } catch (_) { /* defensivo */ }
      // Audit A16: `historico_precos` é exclusiva de INSUMO (FK materia_prima_id).
      // Ler com o id da embalagem mostrava (e deixava apagar) o histórico de um
      // insumo qualquer por colisão de id. Não há histórico de embalagem no schema.
      setHistoricoPrecos([]);
      // Carregado no mesmo lote do form: o autosave compara com formSalvoRef
      // (G10) e não grava ao abrir. Rodada 19: sem os 100 ms extras.
      setLoaded(true);
    } else {
      setLoaded(true);
    }
  }

  const parseNum = (v) => {
    const n = parseDecimalBR(v);
    return Number.isFinite(n) ? n : 0;
  };
  // Preço da embalagem (R$): "1.200" é mil e duzentos (parseNum leria 1,2).
  const parseMoney = (v) => {
    const n = parseMoneyBR(v);
    return Number.isFinite(n) ? n : 0;
  };
  const qtd = parseNum(form.quantidade);
  const preco = parseMoney(form.preco_embalagem);
  const precoUn = calcPrecoUnitarioEmbalagem(preco, qtd);
  const temDadosCalculo = qtd > 0 && preco > 0;

  const formTitle = editId ? 'Editar embalagem' : 'Nova embalagem';
  // Sessão 28.71: modo modal empilhado fecha o modal em vez de navegar.
  const goBack = () => {
    if (asModal) { onCloseModal && onCloseModal(); return; }
    navigation.goBack();
  };

  // Auto-save para modo edição
  async function autoSave() {
    if (estaSomenteLeitura()) return; // só leitura: nada é gravado
    if (!podeGravarRegistro(erroCargaRef.current)) return; // não carregou: nada é gravado
    const f = formRef.current;
    if (!f.nome.trim()) return SALVAR_INVALIDO; // não salva sem nome

    const q = parseNum(f.quantidade);
    const p = parseMoney(f.preco_embalagem);
    const pu = calcPrecoUnitarioEmbalagem(p, q);

    // 🔧 Sessão 28.73 — não persiste quantidade inválida. Sem este guard,
    // limpar o campo qtd no meio da edição gravava quantidade=0 e
    // preco_unitario=0 (calcPrecoUnitarioEmbalagem retorna 0 p/ qtd<=0),
    // zerando o custo da embalagem e propagando custo errado pro cascade.
    // Espelha a regra obrigatória do validateForm (qtd > 0).
    if (q <= 0) { setSaveStatus(null); return SALVAR_INVALIDO; }
    // Rodada 2 Android (GRAVE): limpar o preço gravava R$ 0,00 e zerava o
    // custo da embalagem nos produtos. Mesma regra da quantidade.
    if (p <= 0) { setSaveStatus(null); return SALVAR_INVALIDO; }

    setSaveStatus('saving');
    try {
      const db = await getDatabase();
      await db.runAsync(
        'UPDATE embalagens SET nome=?, marca=?, categoria_id=?, quantidade=?, unidade_medida=?, preco_embalagem=?, preco_unitario=?, updated_at=? WHERE id=?',
        [f.nome, f.marca, f.categoria_id, q, f.unidade_medida, p, pu, new Date().toISOString(), editId]
      );
      // APP-36 — persiste categorias padrão por canal (balcão e delivery independentes)
      try {
        const { setCategoriasPadraoDaEmbalagem } = await import('../services/embalagemPadrao');
        await setCategoriasPadraoDaEmbalagem(db, editId, categoriasPadraoSel, 'balcao');
        await setCategoriasPadraoDaEmbalagem(db, editId, categoriasPadraoSelDelivery, 'delivery');
      } catch (_) {}
      // Sessão 28.43: notifica list screens
      try {
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('embalagens');
        notifyDataChanged('produtos'); // produtos referenciam embalagens
      } catch (_) {}
      formSalvoRef.current = chaveForm(f);
      setSaveStatus('saved');
      return true;
    } catch (e) {
      console.error('[EmbalagemForm.autoSave]', e);
      setSaveStatus('error');
      return false;
    }
  }

  // Salvar manual para modo criação
  async function salvarNovo() {
    const errs = validateForm(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      // Tour v5 (215): o aviso é a Precí no topo do formulário (sem Alert).
      // Tour v6 (021): sem toast repetindo o que a Precí e o campo já dizem.
      return;
    }
    // Sessão 28.36: valida unidade_medida (mesmo padrão do MateriaPrimaForm).
    // EmbalagemForm aceita Unidades/Metros/Rolos do dropdown — mas se algum
    // ponto inicializar com valor não-canônico (import legado, copy), o item
    // ficava com unidade inválida que o shortUnidade renderizava feio depois.
    const VALID_EMBALAGEM_UNITS = ['Unidades', 'Metros', 'Rolos'];
    if (form.unidade_medida && !VALID_EMBALAGEM_UNITS.includes(form.unidade_medida)) {
      try { showToast('Unidade inválida — selecione Unidades, Metros ou Rolos', 'alert-circle', 3500); } catch (_) {}
      try { Alert.alert('Unidade inválida', 'Selecione uma unidade válida (Unidades, Metros ou Rolos).'); } catch (_) {}
      return;
    }
    setErrors({});
    if (saving || savingRef.current) return; // toque duplo: evita INSERT duplicado
    savingRef.current = true;
    setSaving(true);
    allowExit.current = true;
    try {
    const db = await getDatabase();
    // Bug tutorial 05: aberto por dentro do produto, o form recebia a categoria
    // DO PRODUTO (categorias_produtos) e a FK recusava o INSERT. Só grava id
    // que existe em categorias_embalagens; senão salva sem categoria.
    const categoriaIdValida = await resolveCategoriaId(form.categoria_id, categorias,
      (id) => db.getFirstAsync('SELECT id FROM categorias_embalagens WHERE id = ?', [id]));
    const params = [form.nome, form.marca, categoriaIdValida, qtd, form.unidade_medida, preco, precoUn];
    const result = await db.runAsync(
      'INSERT INTO embalagens (nome, marca, categoria_id, quantidade, unidade_medida, preco_embalagem, preco_unitario) VALUES (?,?,?,?,?,?,?)',
      params
    );
    // Tour v6 (240): a lista recebe a embalagem nova JÁ (antes só ~3 s depois,
    // após as categorias padrão e a releitura). A releitura vem atrás.
    if (result?.lastInsertRowId) {
      try {
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('embalagens', {
          id: result.lastInsertRowId, nome: form.nome, marca: form.marca, categoria_id: categoriaIdValida,
          quantidade: qtd, unidade_medida: form.unidade_medida, preco_embalagem: preco, preco_unitario: precoUn,
        });
      } catch (_) {}
    }
    // APP-36 — persiste categorias padrão da nova embalagem (balcão e delivery)
    if ((categoriasPadraoSel.length > 0 || categoriasPadraoSelDelivery.length > 0) && result?.lastInsertRowId) {
      try {
        const { setCategoriasPadraoDaEmbalagem } = await import('../services/embalagemPadrao');
        if (categoriasPadraoSel.length > 0) {
          await setCategoriasPadraoDaEmbalagem(db, result.lastInsertRowId, categoriasPadraoSel, 'balcao');
        }
        if (categoriasPadraoSelDelivery.length > 0) {
          await setCategoriasPadraoDaEmbalagem(db, result.lastInsertRowId, categoriasPadraoSelDelivery, 'delivery');
        }
      } catch (_) {}
    }
    // Sessão 28.71: modo modal empilhado (cascata) — notifica list screens,
    // devolve o id criado pro EntityCreateModal pai via callback e encerra,
    // sem mexer no fluxo de reopenEntityModalAfterEdit nem navegar (caminho
    // tela cheia normal permanece intacto).
    if (asModal) {
      try {
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('embalagens');
      } catch (_) {}
      try { showToast('Embalagem salva', 'check-circle'); } catch (_) {}
      // Sessão 28.36: passa o row completo pra evitar race com eventual consistency do
      // Supabase no addCreatedEmbalagemToItens (antes só passávamos o id e o parent
      // re-SELECTava — podia receber null se a read-replica não tinha propagado).
      try {
        onSavedModal && onSavedModal({
          id: result?.lastInsertRowId,
          nome: form.nome,
          preco_unitario: precoUn,
          unidade_medida: form.unidade_medida,
        });
      } catch (e) {
        if (typeof console !== 'undefined') console.warn('[EmbalagemForm.onSavedModal]', e);
      }
      return;
    }
    // Sessão 28.36: auto-add da embalagem recém-criada ao draft do EntityCreateModal pai.
    if (result?.lastInsertRowId) {
      try {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        const raw = await AsyncStorage.getItem('reopenEntityModalAfterEdit');
        if (raw) {
          const info = JSON.parse(raw);
          const novoItem = {
            tipo: 'embalagem',
            id: result.lastInsertRowId,
            nome: form.nome,
            quantidade: 1,
            custoUnit: precoUn || 0,
            unidade: form.unidade_medida,
          };
          // Sessão 28.54 — fix regressão cascata 3 níveis (produto → preparo → embalagem).
          // Se pendingAddType veio no nested, inserimos no draft do preparo (não no produto).
          if (info?.reopenNestedPreparo?.pendingAddType === 'embalagem') {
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
          } else if (info?.draft && info?.pendingAddType === 'embalagem') {
            const existingItens = info.draft.itens || [];
            const updated = {
              ...info,
              draft: { ...info.draft, itens: [...existingItens, novoItem] },
              pendingAddType: undefined,
            };
            await AsyncStorage.setItem('reopenEntityModalAfterEdit', JSON.stringify(updated));
          }
        }
      } catch (e) { console.warn('[EmbalagemForm.autoAddToDraft]', e); }
    }
    // Sessão 28.43: notifica list screens (após criar nova embalagem)
    try {
      const { notifyDataChanged } = await import('../utils/dataSync');
      notifyDataChanged('embalagens');
    } catch (_) {}
    // Sessão Mobile-29 — confirmação visual após salvar nova embalagem.
    // Tour v6 (240): mais alto, para não cobrir o + da lista.
    try { showToast('Embalagem salva', 'check-circle', undefined, { alto: true }); } catch (_) {}
    await pulso.pulsar();
    // Sessão 28.54 — auto-retorno para a tab do reopenInfo (Produtos/Preparos)
    // ao invés de cair na lista de Embalagens. Necessário pra cascata 3 níveis.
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
      if (typeof console !== 'undefined' && console.error) console.error('[EmbalagemForm.salvarNovo]', e);
      try { showToast('Não foi possível salvar a embalagem. Tente de novo.', 'alert-circle', 4500); } catch (_) {}
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  // Ações do modal de campos incompletos
  async function handleDeleteAndExit() {
    setShowIncompleteModal(false);
    allowExit.current = true;
    if (editId) {
      const db = await getDatabase();
      await db.runAsync('DELETE FROM embalagens WHERE id = ?', [editId]);
    }
    if (pendingNavAction.current) {
      navigation.dispatch(pendingNavAction.current);
    } else {
      navigation.goBack();
    }
  }

  function sairSemSalvarInvalido() {
    setShowSairInvalido(false);
    allowExit.current = true;
    if (pendingNavAction.current) navigation.dispatch(pendingNavAction.current);
    else navigation.goBack();
  }

  function handleContinueEditing() {
    setShowIncompleteModal(false);
    pendingNavAction.current = null;
  }

  async function solicitarExclusao() {
    if (!editId) return;
    // Sprint 2 S5 — antes de deletar, descobre se a embalagem está em uso por
    // algum produto. Se sim, mostra o aviso no modal (sem bloquear, mas avisa).
    let mensagemExtra = null;
    try {
      const db = await getDatabase();
      const deps = await contarDependencias(db, 'embalagem', editId);
      if (deps.total > 0) {
        mensagemExtra = formatarMensagemDeps(deps, { acao: 'excluir', entidade: 'embalagem', artigo: 'esta' });
      }
    } catch (e) {
      console.error('[EmbalagemForm.solicitarExclusao.deps]', e);
    }
    setConfirmDelete({
      titulo: 'Excluir embalagem',
      nome: form.nome || 'esta embalagem',
      mensagemExtra,
      onConfirm: async () => {
        const db = await getDatabase();
        await db.runAsync('DELETE FROM embalagens WHERE id = ?', [editId]);
        setConfirmDelete(null);
        allowExit.current = true;
        navigation.goBack();
      },
    });
  }

  const semCarga = !estadoCargaFicha({ editando: !!editId, erroCarga }).mostrarForm;
  return (
    <ModalFormWrapper title={formTitle} onClose={goBack}>
      {carregando ? (
        <View style={styles.carregando} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.carregandoTexto}>Abrindo a embalagem…</Text>
        </View>
      ) : semCarga ? (
        <View style={{ padding: spacing.md }}>
          <PreciSemConexao
            onRetry={recarregarItem}
            tentando={recarregando}
            texto="Não consegui abrir esta embalagem agora. Quando a internet voltar, toque em Tentar de novo. Nada foi apagado."
          />
        </View>
      ) : (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SomenteLeituraFaixa />
        {/* Tour v5 (215, 216): UMA Precí no topo. Explica a tela; com o Salvar
            desabilitado (começou a preencher e falta algo) ou erro ao salvar,
            diz o que falta. A antiga dica solta do preço virou a fala dela. */}
        {(() => {
          const comecou = !!String(form.nome || '').trim() || !!String(form.preco_embalagem || '').trim();
          const faltando = Object.keys(errors).some((k) => errors[k])
            ? errors
            : (!editId && comecou && !podeSalvarNovo ? validateForm(form) : {});
          const f = falaFormEmbalagem({
            editando: !!editId,
            faltas: [faltando.nome && 'o nome', faltando.preco_embalagem && 'o preço do pacote', faltando.quantidade && 'quantas vêm no pacote'],
          });
          return <PreciDica texto={f.texto} reacao={f.reacao} style={{ marginBottom: spacing.sm }} />;
        })()}
        {/* Rodada 4 (regra 5): campos num cartão com borda. */}
        <View style={styles.formCard}>

        {/* Nome da embalagem */}
        <InputField
          label="Nome da embalagem"
          value={form.nome}
          onChangeText={(v) => { setForm(p => ({ ...p, nome: v })); setErrors(p => ({ ...p, nome: undefined })); }}
          placeholder="Ex: Marmita 500ml"
          error={errors.nome}
          style={styles.fieldCompact}
        />

        {/* Simplificação 12/2026: ordem do que a pessoa tem na mão (quanto
            pagou, quanto veio, unidade). Marca e categoria foram para
            "Mais opções". */}
        {/* Sprint 1 Q11 — o valor é o do PACOTE inteiro, não unitário. */}
        <InputField
          label="Preço do pacote (R$)"
          value={form.preco_embalagem}
          onChangeText={(v) => { setForm(p => ({ ...p, preco_embalagem: aceitarDigitacaoDinheiro(p.preco_embalagem, v) })); setErrors(p => ({ ...p, preco_embalagem: undefined })); }}
          keyboardType="decimal-pad"
          placeholder="Ex: 25,00"
          error={errors.preco_embalagem}
          style={[styles.fieldCompact, { maxWidth: 160 }]}
        />
        {editId && loaded && !(parseMoneyBR(form.preco_embalagem || '') > 0) && (
          <Text style={styles.avisoPrecoVazio} accessibilityLiveRegion="polite">
            Digite o preço do pacote. Até lá, fica o preço que já estava salvo.
          </Text>
        )}

        {/* Quantidade + Unidade */}
        <View style={rowStyle}>
          {/* Tour 7 (G15): coluna flexível; com 150 px o rótulo quebrava em 2 linhas e desalinhava com "Unidade". */}
          <View style={{ flex: 1, minWidth: 150 }}>
            <InputField
              label="Quantas no pacote"
              value={form.quantidade}
              onChangeText={(v) => { setForm(p => ({ ...p, quantidade: aceitarDigitacaoQuantidade(p.quantidade, v) })); setErrors(p => ({ ...p, quantidade: undefined })); }}
              keyboardType="decimal-pad"
              placeholder="Ex: 100"
              error={errors.quantidade}
              style={styles.fieldCompact}
            />
          </View>
          <View style={{ width: 140 }}>
            <PickerSelect
              label="Unidade"
              value={form.unidade_medida}
              onValueChange={(v) => setForm(p => ({ ...p, unidade_medida: v }))}
              options={UNIDADES_EMBALAGEM.map(u => ({ label: u.label, value: u.value }))}
              displayValue={form.unidade_medida}
            />
          </View>
        </View>

        {/* Resultado: uma frase só (antes: 3 caixinhas repetindo o que foi digitado) */}
        {temDadosCalculo ? (
          // Rodada 5 (G09): mesmo resumo do ingrediente, centralizado ("Sai a R$ 0,05 cada uma").
          <View style={[styles.resultChip, styles.resultChipHighlight, styles.resultadoUnico]}>
            {/* Rodada 6 (F02/G09): uma linha só, igual ao ingrediente. */}
            <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: fontFamily.regular, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {'Sai a '}
              <Text style={{ fontSize: 16, color: colors.primary, fontFamily: fontFamily.bold, fontWeight: '700' }}>
                {formatCurrencyUnit(precoUn)} {sufixoUnidadeEmbalagem(form.unidade_medida)}
              </Text>
            </Text>
          </View>
        ) : (
          <View style={styles.resultEmpty}>
            <Icon name="bar-chart-2" size={14} color={colors.disabled} />
            <Text style={styles.resultEmptyText}>
              Preencha o preço e a quantidade para ver o custo de cada uma.
            </Text>
          </View>
        )}

        {/* Mais opções (recolhido) */}
        <TouchableOpacity
          style={styles.maisOpcoesHeader}
          onPress={() => setMaisOpcoes(v => !v)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: maisOpcoes }}
          accessibilityLabel="Mais opções"
        >
          <Text style={styles.maisOpcoesTitulo}>
            Mais opções <Text style={styles.maisOpcoesDica}>(marca, categoria)</Text>
          </Text>
          <Icon name={maisOpcoes ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        {maisOpcoes && (
        <View style={styles.maisOpcoesCorpo}>
        {/* Marca + Categoria */}
        <View style={rowStyle}>
          <View style={{ flex: 1 }}>
            <InputField
              label="Marca (opcional)"
              value={form.marca}
              onChangeText={(v) => setForm(p => ({ ...p, marca: v }))}
              placeholder="Ex: Galvanotek"
              style={styles.fieldCompact}
            />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.pickerContainer}>
              <Text style={styles.pickerLabel}>Categoria</Text>
              <TouchableOpacity style={styles.pickerSelector} onPress={() => { setCatPickerVisible(true); setNovaCatMode(false); }}>
                <Text style={[styles.pickerText, !form.categoria_id && styles.pickerPlaceholder]} numberOfLines={1}>
                  {form.categoria_id
                    ? (() => { const c = categorias.find(x => x.id === form.categoria_id); return c ? c.nome : 'Selecione'; })()
                    : 'Selecione'}
                </Text>
                <Icon name="chevron-down" size={14} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* APP-36 — Definir como embalagem padrão para categorias de produto.
            Design embalagem-delivery-no-produto (2026-09-09): duas linhas de chip,
            uma por canal — a mesma embalagem pode ser padrão de categorias
            diferentes no balcão e no delivery (são leituras/gravações independentes). */}
        {categoriasProduto.length > 0 && (
          <View style={{ marginTop: spacing.sm }}>
            <Text style={{ fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text, marginBottom: 2 }}>
              Usar como padrão para:
            </Text>
            <Text numberOfLines={1} style={styles.dica}>
              Já vem marcada nos produtos novos destas categorias.
            </Text>

            <Text style={{ fontSize: fonts.tiny, fontFamily: fontFamily.semiBold, color: colors.textSecondary, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.3 }}>
              No balcão
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.sm }}>
              {categoriasProduto.map(cat => {
                const selected = categoriasPadraoSel.includes(cat.id);
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={{
                      paddingHorizontal: 10, paddingVertical: 6,
                      borderRadius: 16, borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primary + '14' : 'transparent',
                      flexDirection: 'row', alignItems: 'center', gap: 4,
                    }}
                    onPress={() => {
                      setCategoriasPadraoSel(prev => selected ? prev.filter(x => x !== cat.id) : [...prev, cat.id]);
                    }}
                    activeOpacity={0.7}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`${selected ? 'Remover' : 'Marcar'} embalagem padrão no balcão para ${cat.nome}`}
                  >
                    {selected && <Icon name="check" size={11} color={colors.primary} />}
                    <Text style={{
                      fontSize: fonts.tiny,
                      color: selected ? colors.primary : colors.textSecondary,
                      fontFamily: selected ? fontFamily.semiBold : fontFamily.regular,
                    }}>{cat.nome}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={{ fontSize: fonts.tiny, fontFamily: fontFamily.semiBold, color: colors.textSecondary, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.3 }}>
              No delivery
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {categoriasProduto.map(cat => {
                const selected = categoriasPadraoSelDelivery.includes(cat.id);
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={{
                      paddingHorizontal: 10, paddingVertical: 6,
                      borderRadius: 16, borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primary + '14' : 'transparent',
                      flexDirection: 'row', alignItems: 'center', gap: 4,
                    }}
                    onPress={() => {
                      setCategoriasPadraoSelDelivery(prev => selected ? prev.filter(x => x !== cat.id) : [...prev, cat.id]);
                    }}
                    activeOpacity={0.7}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`${selected ? 'Remover' : 'Marcar'} embalagem padrão no delivery para ${cat.nome}`}
                  >
                    {selected && <Icon name="check" size={11} color={colors.primary} />}
                    <Text style={{
                      fontSize: fonts.tiny,
                      color: selected ? colors.primary : colors.textSecondary,
                      fontFamily: selected ? fontFamily.semiBold : fontFamily.regular,
                    }}>{cat.nome}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Histórico de Preço */}
        {editId && historicoPrecos.length > 1 && (
          <View style={styles.historicoCard}>
            <Text style={styles.historicoTitle}>Histórico de preço</Text>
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
                            style={styles.historicoDeleteBtn}
                            onPress={() => setConfirmDelete({
                              titulo: 'Excluir registro de preço',
                              nome: `${data || 'Registro'} — ${formatCurrency(p)}`,
                              onConfirm: async () => {
                                try {
                                  const db = await getDatabase();
                                  await db.runAsync('DELETE FROM historico_precos WHERE id = ?', [h.id]);
                                  setHistoricoPrecos(prev => prev.filter(x => x.id !== h.id));
                                } catch (e) { console.error('[EmbalagemForm.deleteHistorico]', e); }
                                setConfirmDelete(null);
                              },
                            })}
                            hitSlop={hitSlopPara(16)}
                            {...(Platform.OS === 'web' ? { title: 'Excluir este registro de preço' } : {})}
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
        </View>

        {/* Duplicar + Excluir */}
        {editId && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.md, marginTop: spacing.sm }}>
            {isFormComplete(form) && <TouchableOpacity style={[styles.btnDelete, { borderColor: colors.primary + '30' }]} onPress={async () => {
              if (!exigirEscrita()) return; // só leitura: abre a assinatura
              const f = formRef.current;
              try { await autoSave(); } catch(e) { console.error('[EmbalagemForm.duplicate.autoSave]', e); }
              try {
                const db = await getDatabase();
                const result = await db.runAsync('INSERT INTO embalagens (nome, marca, categoria_id, quantidade, unidade_medida, preco_embalagem, preco_unitario, updated_at) VALUES (?,?,?,?,?,?,?,?)',
                  [f.nome.trim() + ' (cópia)', f.marca, f.categoria_id, parseNum(f.quantidade), f.unidade_medida, parseMoney(f.preco_embalagem), parseNum(f.preco_unitario), new Date().toISOString()]);
                if (result?.lastInsertRowId) { allowExit.current = true; navigation.replace('EmbalagemForm', { id: result.lastInsertRowId }); }
              } catch (e) {
                console.error('[EmbalagemForm.duplicate]', e);
                try { showToast('Não foi possível duplicar a embalagem', 'alert-circle', 3500); } catch (_) {}
                try { Alert.alert('Erro', 'Não foi possível duplicar a embalagem. Tente novamente.'); } catch (_) {}
              }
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

      </ScrollView>
      )}

      {/* Footer: save+back (edição) ou botão salvar (novo). Carregando: nada para salvar ainda. */}
      {carregando || semCarga ? null : editId ? (
        <View style={styles.editFooter}>
          {saveStatus && (
            <View style={styles.autoSaveBar}>
              <SaveStatus status={saveStatus} variant="badge" />
            </View>
          )}
          <PressableAnimado
            style={[styles.saveBackBtn, pulso.estilo]}
            onPressIn={pulso.aoPressionar}
            onPressOut={pulso.aoSoltar}
            disabled={saving || pulso.mostrando}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving && isFormComplete(form) }}
            onPress={async () => {
            // Só leitura: o autosave não grava (e o toast "salva" mentiria).
            if (!exigirEscrita()) return;
            if (savingRef.current) return; // toque duplo
            savingRef.current = true;
            setSaving(true);
            allowExit.current = true;
            // FK-fix (Sentry): NÃO grava mais em historico_precos. Aqui o INSERT usava
            // materia_prima_id = id de EMBALAGEM, mas a coluna tem FK NOT NULL →
            // materias_primas(id). No Supabase isso SEMPRE violava a FK (no SQLite
            // nativo passava silencioso) → erro recorrente no Sentry. historico_precos
            // é exclusiva de matéria-prima.
            // Rodada UX 1.0.1: espera a gravação; só confirma (toast + pulso) se deu certo.
            const ok = await autoSave();
            // Revisão UX (5): sem nome/quantidade não grava — fica na tela e
            // marca o campo (a Precí do topo diz o que falta), sem "Salvo".
            if (desfechoDoSalvar(ok) === 'invalido') {
              allowExit.current = false;
              savingRef.current = false;
              setSaving(false);
              setErrors(validateForm(formRef.current));
              return;
            }
            if (ok === false) {
              allowExit.current = false;
              savingRef.current = false;
              setSaving(false);
              try { showToast('Não foi possível salvar a embalagem. Tente de novo.', 'alert-circle', 4500); } catch (_) {}
              return;
            }
            // Sessão Mobile-29 — confirmação visual após salvar edição.
            try { showToast('Embalagem salva', 'check-circle'); } catch (_) {}
            await pulso.pulsar();
            savingRef.current = false;
            setSaving(false);
            {
              // Cascata de edição — se viemos de "editar" uma embalagem dentro
              // do EntityCreateModal (produto/preparo), o modal salvou a flag
              // reopenEntityModalAfterEdit e marcou returnToEntityModal. Igual
              // ao caminho de CRIAR (salvarNovo), navegamos de volta pra tab do
              // produto/preparo pra a tela-pai reabrir o modal via focus effect.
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
              const returnTo = route.params?.returnTo;
              if (returnTo) {
                navigation.navigate(returnTo);
              } else {
                navigation.goBack();
              }
            }
          }}>
            <Icon name="check" size={14} color="#fff" duotone={false} />
            <Text style={styles.saveBackBtnText}>{pulso.mostrando ? 'Salvo' : 'Salvar e voltar'}</Text>
          </PressableAnimado>
        </View>
      ) : (
        <View style={styles.stickyFooter}>
          {/* Tour desktop v6 (048): desligado (cinza) não dizia o que faltava.
              Igual ao ingrediente: sempre ligado, e ao tocar sem nome/preço o
              campo fica vermelho e a Precí ('atencao') diz o que falta. */}
          <PressableAnimado
            style={[styles.btnSave, pulso.estilo, saving && !pulso.mostrando && { opacity: 0.6 }]}
            onPress={salvarNovo}
            onPressIn={pulso.aoPressionar}
            onPressOut={pulso.aoSoltar}
            disabled={saving || pulso.mostrando}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
          >
            <Text style={styles.btnSaveText}>{pulso.mostrando ? '✓ Salvo' : saving ? 'Salvando…' : 'Salvar embalagem'}</Text>
          </PressableAnimado>
        </View>
      )}

      {/* Modal de seleção / criação de subcategoria */}
      <Modal visible={catPickerVisible} transparent animationType="fade" onRequestClose={() => { setCatPickerVisible(false); setNovaCatMode(false); }}>
        <TecladoNoModal>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => { setCatPickerVisible(false); setNovaCatMode(false); }}>
          <TouchableOpacity activeOpacity={1} style={styles.modalContent} onPress={() => {}}>

            {!novaCatMode ? (
              <>
                <Text style={styles.modalTitle}>Categoria</Text>

                <ScrollView keyboardShouldPersistTaps={TOQUES_COM_TECLADO} style={{ maxHeight: 300 }}>
                  {categorias.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.catOption, form.categoria_id === c.id && styles.catOptionAtivo]}
                      onPress={() => {
                        setForm(p => ({ ...p, categoria_id: c.id }));
                        setCatPickerVisible(false);
                      }}
                    >
                      <Text style={[styles.catOptionText, form.categoria_id === c.id && styles.catOptionTextAtivo]}>{c.nome}</Text>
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
                  placeholder="Ex: Descartáveis, Caixas..."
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
                    const result = await db.runAsync('INSERT INTO categorias_embalagens (nome, icone) VALUES (?, ?)', [novaCatNome.trim(), 'tag']);
                    const newId = result.lastInsertRowId;
                    setForm(p => ({ ...p, categoria_id: newId }));
                    setNovaCatNome('');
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

      {/* Rodada 2 Android: sair da edição com preço/quantidade vazio ou 0. */}
      <Modal visible={showSairInvalido} transparent animationType="fade" onRequestClose={() => setShowSairInvalido(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            <PreciReacao naJanela reacao="ops" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>Faltou o preço ou a quantidade</Text>
            <Text style={styles.incompleteDesc}>
              Sem eles não dá para salvar. Se sair agora, a embalagem fica como estava.
            </Text>
            <TouchableOpacity style={styles.incompleteBtnEdit} onPress={() => { setShowSairInvalido(false); pendingNavAction.current = null; }} activeOpacity={0.7} accessibilityRole="button">
              <Icon name="edit-2" size={15} color="#fff" duotone={false} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Continuar editando</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.incompleteBtnDelete} onPress={sairSemSalvarInvalido} activeOpacity={0.7} accessibilityRole="button">
              <Icon name="x" size={15} color={colors.error} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnDeleteText}>Sair sem salvar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal de campos incompletos */}
      <Modal visible={showIncompleteModal} transparent animationType="fade" onRequestClose={handleContinueEditing}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            {/* Tour v5: a Precí no lugar do ícone (regra 1: ela é a porta-voz). */}
            <PreciReacao naJanela reacao={editId ? 'ops' : reacaoDe('descartar')} tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>{editId ? 'Campos obrigatórios' : 'Descartar?'}</Text>
            {/* Tour v6 (196): item novo ainda não foi salvo; "excluir" soava como apagar algo salvo. */}
            <Text style={styles.incompleteDesc}>
              {editId
                ? 'Preencha todos os campos obrigatórios antes de sair. Deseja excluir esta embalagem ou continuar editando?'
                : 'Faltam dados para salvar a embalagem. Quer continuar preenchendo ou descartar o que digitou?'}
            </Text>
            <TouchableOpacity style={styles.incompleteBtnEdit} onPress={handleContinueEditing} activeOpacity={0.7}>
              <Icon name="edit-2" size={15} color="#fff" duotone={false} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Continuar editando</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.incompleteBtnDelete} onPress={handleDeleteAndExit} activeOpacity={0.7}>
              <Icon name={editId ? 'trash-2' : 'x'} size={15} color={colors.error} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnDeleteText}>{editId ? 'Excluir embalagem' : 'Descartar'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ModalFormWrapper>
  );
}

const styles = StyleSheet.create({
  avisoPrecoVazio: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: -4, marginBottom: 8 },
  carregando: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: spacing.lg },
  carregandoTexto: { fontSize: fonts.small, fontFamily: fontFamily.regular, color: colors.textSecondary },
  wrapper: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenX, paddingTop: spacing.md, paddingBottom: spacing.md },
  formCard: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: 12, padding: compact.cardPadding,
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  fieldCompact: { marginBottom: spacing.sm },
  // Simplificação 12/2026 — mesmo padrão nos 3 formulários (ingrediente,
  // embalagem, receita base): dica de 1 linha, resultado em 1 frase e
  // "Mais opções" recolhido.
  dica: {
    fontSize: 12, lineHeight: 16, color: colors.textSecondary, fontFamily: fontFamily.regular,
    marginTop: -spacing.xs, marginBottom: spacing.sm,
  },
  // Tour v6 (035): no web `flex: 0` vira `flex: 0 1 0%` (base zero) e a faixa
  // "Sai a R$ 0,80 cada" encolhia a 0 (só a moldura vazia aparecia).
  resultadoUnico: { flex: 0, flexBasis: 'auto', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, marginTop: spacing.xs },
  maisOpcoesHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    minHeight: 44, marginTop: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  maisOpcoesTitulo: { flex: 1, fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  maisOpcoesDica: { fontSize: 12, fontFamily: fontFamily.regular, fontWeight: '400', color: colors.textSecondary },
  maisOpcoesCorpo: { paddingTop: spacing.xs },

  // Resultado calculado (compacto)
  resultBar: {
    flexDirection: 'row', gap: spacing.xs + 2,
    marginTop: spacing.sm, paddingHorizontal: 2,
  },
  resultChip: {
    flex: 1, alignItems: 'center',
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.xs,
  },
  resultChipHighlight: {
    backgroundColor: colors.primary + '10',
  },
  resultChipLabel: {
    fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600',
    color: colors.textSecondary, textTransform: 'uppercase',
    letterSpacing: 0.3, marginBottom: 2,
  },
  resultChipValue: {
    fontSize: fonts.regular, fontFamily: fontFamily.bold, fontWeight: '700',
    color: colors.text,
  },

  // Resultado vazio
  resultEmpty: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs, marginTop: spacing.sm,
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
  },
  resultEmptyText: {
    fontSize: fonts.tiny, color: colors.disabled, flex: 1,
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
  autoSaveBar: {
    flexDirection: 'row', alignItems: 'center',
    gap: 6,
  },
  autoSaveText: {
    fontSize: fonts.tiny, fontFamily: fontFamily.medium, fontWeight: '500',
    color: colors.textSecondary,
  },

  // Botão salvar fixo (só para novo)
  stickyFooter: {
    backgroundColor: '#fff',
    borderTopWidth: 1, borderTopColor: colors.border,
    paddingHorizontal: layout.screenX, paddingVertical: spacing.sm + 2,
    paddingBottom: spacing.md,
  },
  btnSave: {
    backgroundColor: colors.primary, minHeight: compact.buttonHeight, justifyContent: 'center',
    borderRadius: compact.radius, alignItems: 'center',
  },
  btnSaveText: { color: colors.textLight, fontWeight: '600', fontSize: compact.buttonFont },
  btnSaveOff: { backgroundColor: colors.disabled },

  // Excluir
  btnDelete: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderWidth: 1, borderColor: colors.error + '40',
    minHeight: compact.buttonSecondaryHeight, paddingHorizontal: 12, borderRadius: compact.radius, marginTop: spacing.xs,
  },
  btnDeleteText: { color: colors.error, fontFamily: fontFamily.semiBold, fontWeight: '600', fontSize: compact.buttonSecondaryFont },

  // Picker customizado
  pickerContainer: { marginBottom: spacing.sm },
  pickerLabel: { fontSize: fonts.small, color: colors.textSecondary, marginBottom: spacing.xs, fontWeight: '600' },
  pickerSelector: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, padding: spacing.sm + 2,
  },
  pickerText: { fontSize: fonts.regular, color: colors.text },
  pickerPlaceholder: { color: colors.disabled },

  // Modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', padding: spacing.sm,
  },
  modalContent: {
    backgroundColor: '#fff', borderRadius: borderRadius.md,
    padding: spacing.lg, width: '100%', maxWidth: 600, maxHeight: '90%',
  },
  modalTitle: { fontSize: fonts.large, fontWeight: '700', color: colors.text, marginBottom: spacing.md, textAlign: 'center' },
  modalLabel: { fontSize: fonts.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs, marginTop: spacing.sm },
  modalInput: {
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, padding: spacing.sm + 2, fontSize: fonts.regular, color: colors.text,
  },

  // Opções de categoria
  catOption: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.border, borderRadius: borderRadius.sm,
  },
  catOptionAtivo: { backgroundColor: colors.primary + '15' },
  catOptionText: { fontSize: fonts.regular, color: colors.text, flex: 1 },
  catOptionTextAtivo: { color: colors.primary, fontWeight: '700' },

  // Botão nova categoria
  novaCatBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: spacing.sm + 4, marginTop: spacing.md,
    borderWidth: 1, borderColor: colors.primary, borderStyle: 'dashed',
    borderRadius: borderRadius.sm, backgroundColor: colors.primary + '08',
  },
  novaCatBtnText: { fontSize: fonts.regular, fontWeight: '600', color: colors.primary },

  // Limpar seleção
  limparBtn: { alignItems: 'center', paddingVertical: spacing.sm, marginTop: spacing.xs },
  limparBtnText: { fontSize: fonts.small, color: colors.error, fontWeight: '600' },

  // Ações do modal
  modalActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.lg, gap: spacing.sm },
  modalCancelBtn: {
    flex: 1, padding: spacing.sm + 2, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  modalCancelText: { color: colors.textSecondary, fontWeight: '600', fontSize: fonts.regular },
  modalSaveBtn: {
    flex: 1, padding: spacing.sm + 2, borderRadius: borderRadius.sm,
    backgroundColor: colors.primary, alignItems: 'center',
  },
  modalSaveText: { color: colors.textLight, fontWeight: '700', fontSize: fonts.regular },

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
  historicoCard: { backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.sm, marginTop: spacing.sm },
  historicoTitle: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text, marginBottom: 8 },
  historicoBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, minHeight: 100, paddingBottom: 4, backgroundColor: colors.background, borderRadius: borderRadius.sm, padding: spacing.sm },
  historicoBarWrapper: { alignItems: 'center', flex: 1, maxWidth: 64 },
  historicoBar: { width: '70%', maxWidth: 28, borderRadius: 4, minHeight: 8 },
  historicoBarPrice: { fontSize: 11, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 4, textAlign: 'center' },
  historicoBarDate: { fontSize: 11, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 3 },
  historicoDeleteBtn: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.error + '12', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
});
