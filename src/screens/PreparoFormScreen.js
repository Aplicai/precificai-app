import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScrollView, View, Text, StyleSheet, TouchableOpacity, Alert, Modal, TextInput, Platform } from 'react-native';
import Icon from '../components/Icon';
import { getDatabase } from '../database/database';
import { rowsOrThrow } from '../database/dbResult';
import { serializarSalvamento, piorErroCarga, podeGravarComposicao } from '../utils/gravacaoSegura';
import CargaErroBanner from '../components/CargaErroBanner';
import InputField from '../components/InputField';
import Card from '../components/Card';
import PickerSelect from '../components/PickerSelect';
import InfoTooltip from '../components/InfoTooltip';
import PreciDica from '../components/preci/PreciDica';
import { falaFormReceitaBase } from '../components/preci/formularios';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import PreciReacao from '../components/preci/PreciReacao';
import SaveStatus from '../components/SaveStatus';
import ModalFormWrapper from '../components/ModalFormWrapper';
import SomenteLeituraFaixa from '../components/SomenteLeituraFaixa';
import usePlan from '../hooks/usePlan';
import { exigirEscrita, estaSomenteLeitura } from '../utils/somenteLeitura';
import { useIsFocused, useFocusEffect } from '@react-navigation/native';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import useListDensity from '../hooks/useListDensity';
import { t } from '../i18n/pt-BR';
import { colors, spacing, fonts, fontFamily, borderRadius, layout, compact } from '../utils/theme';
import { corDaCategoria } from '../utils/corCategoria';
// Área 4 (Preparos) — toast de confirmação ao salvar
import { showToast } from '../utils/toastBus';
// Sprint 2 S5 — checagem central de dependências antes de delete (audit P0-05).
import { contarDependencias, formatarMensagemDeps } from '../services/dependenciesService';
// Sessão 28.8 — exibe nome+marca p/ distinguir insumos com mesmo nome
import { formatInsumoLabel, formatIngLabel } from '../utils/formatInsumo';
import { UNIDADES_MEDIDA, formatCurrency, calcCustoIngrediente, calcCustoPreparo, parseDecimalBR, calcCustoPorKgPreparo } from '../utils/calculations';
import TecladoNoModal, { TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import TrocaUnidadeModal from '../components/TrocaUnidadeModal';
import { fatorTrocaUnidade, converterUsosDoPreparo, contarReceitasDoPreparo, trocaPrecisaAviso, mensagemTrocaFamilia } from '../utils/conversaoUnidadeUso';
import CampoNumero from '../components/CampoNumero';
import { formatarNumeroCampo } from '../utils/campoNumero';
import UndoToast from '../components/UndoToast';


// Auditoria 2026-09-09 [B1]: custo das embalagens da receita base.
// Σ preco_unitario × quantidade_utilizada (qtd vazia/0 conta como 1, igual à linha da UI).
function calcCustoEmbalagensPreparo(lista) {
  return (lista || []).reduce((acc, pe) => {
    const preco = Number(pe?.preco_unitario) || 0;
    const qtd = Number(pe?.quantidade_utilizada) || 1;
    const v = preco * qtd;
    return acc + (Number.isFinite(v) ? v : 0);
  }, 0);
}

const REMOVE_HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

export default function PreparoFormScreen({ route, navigation }) {
  const editId = route.params?.id;
  const isFocused = useIsFocused();
  // Só leitura (fim do teste / pagamento vencido): consulta sim, autosave não.
  const { acesso } = usePlan();
  const somenteLeitura = acesso?.modo === 'leitura';
  const { isDesktop, isMobile } = useResponsiveLayout();
  const { isCompact, buttonHeight } = useListDensity();
  // Sessão Forms-Mobile — agrupamentos 2-col viram coluna no mobile p/ não
  // espremer os inputs e respeitar o padrão de 1-campo-por-linha.
  const rowStyle = isMobile
    ? { flexDirection: 'column', gap: 0 }
    : { flexDirection: 'row', gap: spacing.sm };
  const [form, setForm] = useState({ nome: '', rendimento_total: '', unidade_medida: 'g', categoria_id: null, modo_preparo: '', observacoes: '', validade_dias: '', temp_congelado: '', tempo_congelado: '', temp_refrigerado: '', tempo_refrigerado: '', temp_ambiente: '', tempo_ambiente: '' });
  const [showInfoAdicional, setShowInfoAdicional] = useState(false); // collapsed by default for compactness
  const [ingredientes, setIngredientes] = useState([]);
  const [materiasPrimas, setMateriasPrimas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [novoIng, setNovoIng] = useState({ materia_prima_id: null, quantidade: '' });
  const [quantityPrompt, setQuantityPrompt] = useState(null);
  // Área 4 — pickerResetKey força remontagem do PickerSelect (e seu modal interno
  // com search/lista) a cada novo "Adicionar Insumo/Embalagem", garantindo estado
  // 100% limpo. Sem isso, o searchText interno e o destaque do último item
  // selecionado persistiam entre aberturas, dando a sensação de "form preenchido
  // com o último item adicionado".
  const [pickerResetKey, setPickerResetKey] = useState(0);
  // D-20: embalagens opcionais (alguns preparos precisam de embalagem de armazenamento)
  const [embalagens, setEmbalagens] = useState([]); // catálogo
  const [preparoEmbalagens, setPreparoEmbalagens] = useState([]); // selecionadas neste preparo
  const preparoEmbalagensRef = useRef(preparoEmbalagens);
  preparoEmbalagensRef.current = preparoEmbalagens;
  // Sessão 28.37 — feature "preparo dentro de preparo".
  // preparosCatalogo = catálogo de TODOS os preparos do usuário, filtrado pra
  // remover (a) o próprio preparo sendo editado, (b) preparos que já usam o
  // atual transitivamente — evita ciclos (A→B→A). O CHECK constraint do banco
  // só bloqueia o caso direto (A→A); ciclos indiretos são prevenidos aqui.
  const [preparosCatalogo, setPreparosCatalogo] = useState([]);
  const [subpreparos, setSubpreparos] = useState([]); // { sub_preparo_id, sub_nome, sub_custo_por_kg, sub_unidade_medida, quantidade_utilizada }
  const [itemRemovido, setItemRemovido] = useState(null);
  const itemRemovidoRef = useRef(null);
  itemRemovidoRef.current = itemRemovido;
  const subpreparosRef = useRef(subpreparos);
  subpreparosRef.current = subpreparos;
  const [embPickerVisible, setEmbPickerVisible] = useState(false);
  const qtyInputRef = useRef(null);
  const [catPickerVisible, setCatPickerVisible] = useState(false);
  const [novaCatMode, setNovaCatMode] = useState(false);
  const [novaCatNome, setNovaCatNome] = useState('');
  // Tour v5 (prints 151/152): saiu do "Nova categoria" sem salvar → campo limpo
  // (o texto velho se juntava ao novo na vez seguinte).
  useEffect(() => { if (!novaCatMode) setNovaCatNome(''); }, [novaCatMode]);
  const [novaCatIcone, setNovaCatIcone] = useState('tag');
  const [confirmDelete, setConfirmDelete] = useState(null);
  // Evita toque duplo no "Salvar Preparo" (criava preparo duplicado).
  const [saving, setSaving] = useState(false);
  const [ingAdicionado, setIngAdicionado] = useState(false);
  const [errors, setErrors] = useState({});
  const [showIncompleteModal, setShowIncompleteModal] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const pendingNavAction = useRef(null);

  // Auto-save state
  const [saveStatus, setSaveStatus] = useState(null); // null | 'saving' | 'saved'
  const [loaded, setLoaded] = useState(false);
  const saveTimerRef = useRef(null);
  const formRef = useRef(form);
  formRef.current = form;
  const ingredientesRef = useRef(ingredientes);
  ingredientesRef.current = ingredientes;
  // Unidade de rendimento gravada no banco (carga / último save). As
  // quantidades desta receita base em produtos e outras receitas ficam NESTA
  // unidade: g↔kg converte ao salvar; troca de família pede confirmação.
  const unidadeSalvaRef = useRef(null);
  const [avisoTrocaUnidade, setAvisoTrocaUnidade] = useState(null); // { unidade, mensagem }
  const allowExit = useRef(false);
  // Falha ao carregar (null | 'composicao' | 'registro') — bloqueia o autosave.
  const [erroCarga, setErroCarga] = useState(null);
  const erroCargaRef = useRef(null);
  function definirErroCarga(nivel) {
    erroCargaRef.current = nivel;
    setErroCarga(nivel);
  }

  // Validação dos campos obrigatórios
  function validateForm(f) {
    const errs = {};
    if (!f.nome.trim()) errs.nome = true;
    if (!f.rendimento_total || parseDecimalBR(f.rendimento_total) <= 0) errs.rendimento_total = true;
    return errs;
  }

  function isFormComplete(f) {
    return Object.keys(validateForm(f)).length === 0;
  }

  useEffect(() => {
    navigation.setOptions({ title: editId ? 'Editar receita base' : 'Nova receita base' });
    loadMateriasPrimas();
    if (editId) {
      loadItem();
    } else {
      setLoaded(true);
    }
  }, [editId]);

  // Recarregar lista de insumos ao voltar (ex: após criar novo insumo)
  // F2-J2-01: também recarrega categorias (criada inline em outro form precisa aparecer)
  // Sessão 28.37: também recarrega catálogo de preparos (pra incluir um recém-criado via cascata).
  useFocusEffect(useCallback(() => {
    loadMateriasPrimas();
    loadCategorias();
    loadEmbalagens();
    loadPreparosCatalogo();
  }, [editId]));

  // Intercepta saída para validar campos
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (allowExit.current) return;
      if (editId) return; // Auto-save handles edit mode

      const f = formRef.current;
      // Tour v6 (126): ingrediente/receita/embalagem já escolhidos também contam
      // (antes só nome e rendimento seguravam a saída).
      const temItens = (ingredientesRef.current || []).length > 0
        || (subpreparosRef.current || []).length > 0
        || (preparoEmbalagensRef.current || []).length > 0;
      if (!f.nome.trim() && !f.rendimento_total && !temItens) return;

      e.preventDefault();
      pendingNavAction.current = e.data.action;
      if (!isFormComplete(f)) {
        setErrors(validateForm(f));
        setShowIncompleteModal(true);
        return;
      }
      // Tour v6 (126): completo mas ainda NÃO salvo (modo criar) — saía calado
      // e perdia tudo. Pergunta como no Ingrediente.
      setShowUnsavedModal(true);
    });
    return unsubscribe;
  }, [navigation, editId]);

  // Auto-save: debounce 600ms após mudança no form (só no modo edição).
  // No só leitura não agenda nada (o efeito dispara ao abrir, mesmo sem mudança).
  useEffect(() => {
    if (!editId || !loaded || somenteLeitura) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    setSaveStatus(null);
    saveTimerRef.current = setTimeout(() => {
      autoSave();
    }, 600);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [form, ingredientes, preparoEmbalagens, subpreparos, loaded, somenteLeitura]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Sessão 28.37: carrega catálogo de preparos disponíveis pra serem usados como
  // ingrediente DENTRO deste preparo. Filtra:
  //  - o próprio preparo sendo editado (CHECK do banco bloqueia A→A direto)
  //  - preparos que JÁ USAM o atual transitivamente (evita ciclo B→A→B)
  async function loadPreparosCatalogo() {
    try {
      const db = await getDatabase();
      const all = await db.getAllAsync('SELECT id, nome, custo_por_kg, unidade_medida FROM preparos ORDER BY nome');
      if (!editId) {
        // criando novo preparo (sem id ainda) → todos disponíveis
        setPreparosCatalogo(all || []);
        return;
      }
      // BFS reverso: começa do editId, vai descobrindo preparos que dependem dele.
      // Cada preparo dependente é excluído do catálogo (escolhê-lo criaria ciclo).
      const dependentes = new Set([editId]);
      let frontier = [editId];
      // Limite de profundidade defensivo (10 níveis é mais do que real-world).
      for (let depth = 0; depth < 10 && frontier.length > 0; depth++) {
        const placeholders = frontier.map(() => '?').join(',');
        const next = await db.getAllAsync(
          `SELECT DISTINCT preparo_id FROM preparo_subpreparos WHERE sub_preparo_id IN (${placeholders})`,
          frontier
        ).catch(() => []);
        const novos = [];
        for (const r of (next || [])) {
          if (!dependentes.has(r.preparo_id)) {
            dependentes.add(r.preparo_id);
            novos.push(r.preparo_id);
          }
        }
        frontier = novos;
      }
      setPreparosCatalogo((all || []).filter(p => !dependentes.has(p.id)));
    } catch (e) {
      // Tabela preparo_subpreparos pode não existir em DB legado — fallback seguro.
      try {
        const db = await getDatabase();
        const all = await db.getAllAsync('SELECT id, nome, custo_por_kg, unidade_medida FROM preparos ORDER BY nome');
        setPreparosCatalogo((all || []).filter(p => p.id !== editId));
      } catch (_) { setPreparosCatalogo([]); }
    }
  }

  async function loadMateriasPrimas() {
    const db = await getDatabase();
    setMateriasPrimas(await db.getAllAsync('SELECT * FROM materias_primas ORDER BY nome'));
  }

  async function loadCategorias() {
    const db = await getDatabase();
    setCategorias(await db.getAllAsync('SELECT * FROM categorias_preparos ORDER BY nome'));
  }

  // D-20: carrega catálogo de embalagens (sempre) e relação preparo×embalagem (se editId)
  async function loadEmbalagens() {
    try {
      const db = await getDatabase();
      const embs = await db.getAllAsync('SELECT id, nome, preco_unitario FROM embalagens ORDER BY nome');
      setEmbalagens(embs || []);
    } catch (e) {
      // tabela não existe / outro erro — silencia, módulo opcional
      setEmbalagens([]);
    }
  }

  // Devolve false se a leitura falhou (aí a lista vazia NÃO é a real).
  async function loadPreparoEmbalagens(id) {
    if (!id) return true;
    try {
      const db = await getDatabase();
      const rows = rowsOrThrow(await db.getAllAsync(
        `SELECT pe.id, pe.embalagem_id, pe.quantidade_utilizada, e.nome, e.preco_unitario
         FROM preparo_embalagens pe LEFT JOIN embalagens e ON e.id = pe.embalagem_id
         WHERE pe.preparo_id = ?`, [id]
      ));
      setPreparoEmbalagens(rows);
      return true;
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[PreparoForm.loadPreparoEmbalagens]', e?.message || e);
      setPreparoEmbalagens([]);
      return false;
    }
  }

  // Falha ao CARREGAR: antes a composição vinha vazia e o autosave (que roda
  // logo após a carga) regravava a receita base VAZIA — apagando a de verdade.
  // Agora qualquer falha marca erroCarga, que bloqueia o autosave inteiro (o
  // custo_total da linha deriva da composição, então nem ela pode gravar).
  // O erro só é trocado no FIM da carga (ver ProdutoFormScreen.loadProduto).
  async function loadItem() {
    const carga = { erro: null };
    try {
      await loadItemImpl(carga);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[PreparoForm.loadItem]', e);
      carga.erro = piorErroCarga(carga.erro, 'registro');
      setLoaded(true);
    } finally {
      definirErroCarga(carga.erro);
    }
  }

  async function loadItemImpl(carga) {
    const db = await getDatabase();
    // Tour 19 (rodada 20): a receita base, os ingredientes, as embalagens e as
    // receitas dentro dela numa leva só (antes 4 idas em fila).
    const [item, ings, embOk, subsRaw] = await Promise.all([
      db.getFirstAsync('SELECT * FROM preparos WHERE id = ?', [editId]),
      db.getAllAsync(
        `SELECT pi.*, mp.nome as mp_nome, mp.marca as mp_marca, mp.preco_por_kg, mp.unidade_medida as mp_unidade FROM preparo_ingredientes pi
         JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.preparo_id = ?`, [editId]
      ),
      Promise.resolve().then(() => loadPreparoEmbalagens(editId)).catch(() => false),
      Promise.resolve(db.getAllAsync(
        `SELECT ps.sub_preparo_id, ps.quantidade_utilizada,
                p.nome AS sub_nome, p.custo_por_kg AS sub_custo_por_kg, p.unidade_medida AS sub_unidade_medida
         FROM preparo_subpreparos ps
         JOIN preparos p ON p.id = ps.sub_preparo_id
         WHERE ps.preparo_id = ?`, [editId]
      )).catch((e) => e),
    ]);
    // getFirstAsync devolve null em erro E em "não existe" — nos dois o form
    // fica vazio e gravar sobrescreveria a receita.
    if (!item) carga.erro = piorErroCarga(carga.erro, 'registro');
    if (item) {
      unidadeSalvaRef.current = item.unidade_medida || 'g';
      setForm({ nome: item.nome, rendimento_total: String(item.rendimento_total || '').replace('.', ','), unidade_medida: item.unidade_medida || 'g', categoria_id: item.categoria_id || null, modo_preparo: item.modo_preparo || '', observacoes: item.observacoes || '', validade_dias: String(item.validade_dias || ''), temp_congelado: item.temp_congelado || '', tempo_congelado: item.tempo_congelado || '', temp_refrigerado: item.temp_refrigerado || '', tempo_refrigerado: item.tempo_refrigerado || '', temp_ambiente: item.temp_ambiente || '', tempo_ambiente: item.tempo_ambiente || '' });
      if (item.modo_preparo || item.observacoes || item.validade_dias) setShowInfoAdicional(true);
      try {
        setIngredientes(rowsOrThrow(ings));
      } catch (e) {
        if (typeof console !== 'undefined' && console.error) console.error('[PreparoForm.loadIngredientes]', e);
        setIngredientes([]);
        carga.erro = piorErroCarga(carga.erro, 'composicao');
      }
      // D-20: carrega embalagens deste preparo (se schema existir)
      if (!embOk) carga.erro = piorErroCarga(carga.erro, 'composicao');
      // Sessão 28.37: carrega subpreparos (preparos usados como ingrediente)
      try {
        if (subsRaw instanceof Error) throw subsRaw;
        const subs = rowsOrThrow(subsRaw);
        setSubpreparos(subs);
      } catch (e) {
        if (typeof console !== 'undefined') console.warn('[PreparoForm.loadSubpreparos]', e?.message || e);
        setSubpreparos([]);
        carga.erro = piorErroCarga(carga.erro, 'composicao');
      }
      // Marca como carregado após setar o form para evitar auto-save imediato
      setTimeout(() => setLoaded(true), 100);
    } else {
      setLoaded(true);
    }
  }

  const parseNum = (v) => {
    const n = parseDecimalBR(v);
    return Number.isFinite(n) ? n : 0;
  };
  const safeCusto = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);

  function getUnidadeIngrediente(mpId) {
    const mp = materiasPrimas.find(m => m.id === mpId);
    return mp?.unidade_medida || 'g';
  }

  function getUnidadeDoIngrediente(ing) {
    const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
    return mp?.unidade_medida || ing.mp_unidade || 'g';
  }

  const custoInsumos = ingredientes.reduce((acc, ing) => {
    const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
    const precoBase = mp?.preco_por_kg || ing.preco_por_kg || 0;
    const unidade = getUnidadeDoIngrediente(ing);
    return acc + safeCusto(calcCustoIngrediente(precoBase, ing.quantidade_utilizada, unidade, unidade));
  }, 0);

  // Sessão 28.37: custo dos sub-preparos usados como ingrediente.
  // Usa custo_por_kg LIVE do catálogo (preparosCatalogo) com fallback pro snapshot
  // gravado quando foi adicionado — mesmo padrão dos insumos (live > snapshot).
  const custoSubpreparos = subpreparos.reduce((acc, sp) => {
    const live = preparosCatalogo.find(p => p.id === sp.sub_preparo_id);
    const custoKg = live?.custo_por_kg ?? sp.sub_custo_por_kg ?? 0;
    const unidade = live?.unidade_medida || sp.sub_unidade_medida || 'g';
    return acc + safeCusto(calcCustoPreparo(custoKg, sp.quantidade_utilizada, unidade));
  }, 0);

  // Auditoria 2026-09-09 [B1]: embalagens da receita base ENTRAM no custo
  // (a UI abaixo promete "O custo entra no total do preparo"; antes só exibia a
  // linha). Σ preco_unitario × quantidade_utilizada — mesma conta de
  // cascadeRecalc.recalcularPreparo, pra custo_total/custo_por_kg baterem nos dois.
  const custoEmbalagens = calcCustoEmbalagensPreparo(preparoEmbalagens);

  // Total de ingredientes + sub-receitas (rodapé da lista de ingredientes).
  const custoIngredientesESub = custoInsumos + custoSubpreparos;
  const custoTotal = custoIngredientesESub + custoEmbalagens;
  const rendimento = parseNum(form.rendimento_total);
  const custoKg = calcCustoPorKgPreparo(custoTotal, rendimento, form.unidade_medida);
  const temCustos = ingredientes.length > 0 || subpreparos.length > 0 || preparoEmbalagens.length > 0;
  // Simplificação 12/2026: embalagens entram no custo, então se a receita base
  // já tem alguma, "Mais opções" abre sozinho para ela não ficar escondida.
  const temEmbalagens = preparoEmbalagens.length > 0;
  useEffect(() => {
    if (temEmbalagens) setShowInfoAdicional(true);
  }, [temEmbalagens]);

  function openQuantityPrompt(mpId) {
    const mp = materiasPrimas.find(m => m.id === mpId);
    if (!mp) return;
    setQuantityPrompt({
      materia_prima_id: mp.id,
      nome: mp.nome,
      marca: mp.marca || '',
      unidade: mp.unidade_medida || 'g',
      preco_por_kg: mp.preco_por_kg,
      quantidade: '',
    });
    setTimeout(() => qtyInputRef.current?.focus(), 200);
  }

  function confirmQuantity() {
    if (!quantityPrompt) return;
    const qtd = parseNum(quantityPrompt.quantidade);
    if (!Number.isFinite(qtd) || qtd <= 0) {
      // mantém modal aberto para o usuário corrigir
      try { showToast('Informe uma quantidade válida (maior que zero)', 'alert-circle', 3500); } catch (_) {}
      return;
    }
    // APP-06: modo edição — atualiza o ingrediente existente em vez de adicionar
    if (Number.isInteger(quantityPrompt.editIndex)) {
      const idx = quantityPrompt.editIndex;
      setIngredientes(prev => prev.map((ing, i) => i === idx ? {
        ...ing,
        materia_prima_id: quantityPrompt.materia_prima_id,
        mp_nome: quantityPrompt.nome,
        mp_marca: quantityPrompt.marca || '',
        preco_por_kg: quantityPrompt.preco_por_kg,
        mp_unidade: quantityPrompt.unidade,
        quantidade_utilizada: qtd,
      } : ing));
      setQuantityPrompt(null);
      return;
    }
    setIngredientes(prev => [...prev, {
      materia_prima_id: quantityPrompt.materia_prima_id,
      mp_nome: quantityPrompt.nome,
      mp_marca: quantityPrompt.marca || '',
      preco_por_kg: quantityPrompt.preco_por_kg,
      mp_unidade: quantityPrompt.unidade,
      quantidade_utilizada: qtd,
    }]);
    setQuantityPrompt(null);
    // Área 4 — reseta o picker pra próximo "Adicionar" abrir limpo
    setPickerResetKey(k => k + 1);
    setNovoIng({ materia_prima_id: null, quantidade: '' });
    setIngAdicionado(true);
    setTimeout(() => setIngAdicionado(false), 1500);
  }

  // APP-06: abre o modal em modo edição pra trocar quantidade (e potencialmente o insumo)
  // sem precisar excluir e recriar.
  function editarIngrediente(index) {
    const ing = ingredientes[index];
    if (!ing) return;
    const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
    setQuantityPrompt({
      editIndex: index,
      materia_prima_id: ing.materia_prima_id,
      nome: ing.mp_nome || mp?.nome || '',
      marca: ing.mp_marca || mp?.marca || '',
      unidade: ing.mp_unidade || mp?.unidade_medida || 'g',
      preco_por_kg: ing.preco_por_kg || mp?.preco_por_kg || 0,
      quantidade: String(ing.quantidade_utilizada || ''),
    });
    setTimeout(() => qtyInputRef.current?.focus(), 200);
  }

  function adicionarIngrediente() {
    if (!novoIng.materia_prima_id) {
      try { showToast('Escolha um ingrediente antes de adicionar', 'alert-circle', 3000); } catch (_) {}
      return;
    }
    openQuantityPrompt(novoIng.materia_prima_id);
    setNovoIng({ materia_prima_id: null, quantidade: '' });
  }

  // ✕ da receita: o item sai na hora e um aviso com "Desfazer" fica 5 s
  // (auditoria pré-Play: alvo pequeno + sem volta → remoção sem querer).
  const SETTER_POR_TIPO = { ingrediente: setIngredientes, sub: setSubpreparos, embalagem: setPreparoEmbalagens };
  const ID_POR_TIPO = { ingrediente: 'materia_prima_id', sub: 'sub_preparo_id', embalagem: 'embalagem_id' };

  function removerItemReceita(tipo, index, nome) {
    const lista = tipo === 'ingrediente' ? ingredientes : tipo === 'sub' ? subpreparos : preparoEmbalagens;
    const item = lista[index];
    if (!item) return;
    SETTER_POR_TIPO[tipo](prev => prev.filter((_, i) => i !== index));
    setItemRemovido({ tipo, item, index, mensagem: `${nome || 'Item'} saiu da receita` });
  }

  function removerIngrediente(index) {
    const ing = ingredientes[index];
    const mp = ing ? materiasPrimas.find(m => m.id === ing.materia_prima_id) : null;
    removerItemReceita('ingrediente', index, ing?.mp_nome || mp?.nome);
  }

  const desfazerRemocao = useCallback(() => {
    const atual = itemRemovidoRef.current;
    setItemRemovido(null);
    if (!atual) return;
    const idKey = ID_POR_TIPO[atual.tipo];
    SETTER_POR_TIPO[atual.tipo](prev => {
      if (prev.some(x => x[idKey] === atual.item[idKey])) return prev; // já voltou pela busca
      const novo = [...prev];
      novo.splice(Math.min(atual.index, novo.length), 0, atual.item);
      return novo;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const encerrarDesfazer = useCallback(() => setItemRemovido(null), []);

  // Auto-save para modo edição
  // Bug das gravações: o autosave (debounce 600ms) e "Salvar e voltar" (que
  // chama autoSave de novo) regravavam a composição EM PARALELO — as duas
  // execuções liam os mesmos ids antigos e cada uma inseria o seu conjunto →
  // ingredientes duplicados. Agora passam pela fila da receita base
  // (utils/gravacaoSegura): nunca em paralelo, e o pedido feito durante uma
  // gravação roda uma vez depois, lendo o estado mais recente dos refs.
  function autoSave() {
    if (estaSomenteLeitura()) return Promise.resolve(); // só leitura: nada é gravado
    if (!podeGravarComposicao(erroCargaRef.current)) return Promise.resolve(); // carga falhou (ver loadItem)
    if (!formRef.current.nome.trim()) return Promise.resolve(); // não salva sem nome
    return serializarSalvamento(`preparo:${editId}`, autoSaveImpl);
  }

  // g↔kg e mL↔L: troca direto (o salvar converte os usos). Entre famílias com
  // a receita base em uso: modal "Trocar mesmo assim?".
  async function escolherUnidade(v) {
    const salva = unidadeSalvaRef.current;
    if (editId && salva && v !== formRef.current.unidade_medida && trocaPrecisaAviso(salva, v)) {
      let n = null;
      try { n = await contarReceitasDoPreparo(await getDatabase(), editId); } catch (_) { n = null; }
      if (n !== 0) {
        setAvisoTrocaUnidade({ unidade: v, mensagem: mensagemTrocaFamilia(n, salva, v, 'Essa receita base') });
        return;
      }
    }
    setForm(p => ({ ...p, unidade_medida: v }));
  }

  async function autoSaveImpl() {
    if (!podeGravarComposicao(erroCargaRef.current)) return;
    const f = formRef.current;
    if (!f.nome.trim()) return; // não salva sem nome

    const rend = parseNum(f.rendimento_total);
    const ings = ingredientesRef.current;
    const subs = subpreparosRef.current || [];

    const ctInsumos = ings.reduce((acc, ing) => {
      const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
      const precoBase = mp?.preco_por_kg || ing.preco_por_kg || 0;
      const unidade = getUnidadeDoIngrediente(ing);
      return acc + safeCusto(calcCustoIngrediente(precoBase, ing.quantidade_utilizada, unidade, unidade));
    }, 0);
    // Sessão 28.37: também soma custo dos sub-preparos.
    const ctSub = subs.reduce((acc, sp) => {
      const live = preparosCatalogo.find(p => p.id === sp.sub_preparo_id);
      const custoKg = live?.custo_por_kg ?? sp.sub_custo_por_kg ?? 0;
      const unidade = live?.unidade_medida || sp.sub_unidade_medida || 'g';
      return acc + safeCusto(calcCustoPreparo(custoKg, sp.quantidade_utilizada, unidade));
    }, 0);
    // Auditoria 2026-09-09 [B1]: embalagens entram no custo (mesma conta do render).
    const ctEmb = calcCustoEmbalagensPreparo(preparoEmbalagensRef.current || []);
    const ct = ctInsumos + ctSub + ctEmb;
    const ck = calcCustoPorKgPreparo(ct, rend, f.unidade_medida);
    const validadeDias = parseNum(f.validade_dias);

    setSaveStatus('saving');
    try {
      const db = await getDatabase();
      // Tour 7: troca g↔kg / mL↔L da unidade de rendimento converte as
      // quantidades desta receita base em produtos, outras receitas e delivery
      // (50 g → 0,05 kg). Lê tudo antes (erro → nada gravado), grava linha a
      // linha e desfaz se o UPDATE da receita falhar.
      let unidadeAntes = unidadeSalvaRef.current;
      try {
        const atual = await db.getFirstAsync('SELECT unidade_medida FROM preparos WHERE id = ?', [editId]);
        if (atual?.unidade_medida) unidadeAntes = atual.unidade_medida;
      } catch (_) { /* fica a unidade da carga */ }
      const fatorUso = fatorTrocaUnidade(unidadeAntes, f.unidade_medida);
      let conversao = null;
      if (fatorUso && fatorUso !== 1) conversao = await converterUsosDoPreparo(db, editId, fatorUso);
      try {
        await db.runAsync('UPDATE preparos SET nome=?, categoria_id=?, rendimento_total=?, unidade_medida=?, custo_total=?, custo_por_kg=?, modo_preparo=?, observacoes=?, validade_dias=?, temp_congelado=?, tempo_congelado=?, temp_refrigerado=?, tempo_refrigerado=?, temp_ambiente=?, tempo_ambiente=? WHERE id=?',
          [f.nome, f.categoria_id, rend, f.unidade_medida, ct, ck, f.modo_preparo || '', f.observacoes || '', validadeDias, f.temp_congelado || '', f.tempo_congelado || '', f.temp_refrigerado || '', f.tempo_refrigerado || '', f.temp_ambiente || '', f.tempo_ambiente || '', editId]);
      } catch (e) {
        if (conversao) await conversao.reverter();
        throw e;
      }
      const unidadeMudou = (unidadeAntes || '') !== (f.unidade_medida || '');
      unidadeSalvaRef.current = f.unidade_medida;
      // P1 — perda de dados no WEB: NÃO há transação (supabaseDb.execAsync é no-op),
      // então DELETE-then-INSERT podia apagar a receita e não recuperar se um INSERT
      // falhasse. Novo padrão "insere primeiro, apaga depois, com rollback manual":
      //  1) captura ids das linhas ANTIGAS
      //  2) insere as linhas NOVAS (guardando lastInsertRowId)
      //  3) só com TODOS os inserts ok, apaga as ANTIGAS uma a uma
      //  4) se algum insert falhar, apaga só as NOVAS (rollback) e mantém as ANTIGAS.
      // Sessão 28.36: INSERT single-row em loop (bulk VALUES quebra no wrapper Supabase).

      // --- preparo_ingredientes (crítico) ---
      // rowsOrThrow: leitura com erro vinha como `[]` → inseria as linhas novas
      // sem apagar as antigas (duplicava). Falha aqui cai no catch externo
      // ANTES de qualquer INSERT.
      const oldIngIds = rowsOrThrow(await db.getAllAsync('SELECT id FROM preparo_ingredientes WHERE preparo_id = ?', [editId])).map(r => r.id);
      const newIngIds = [];
      try {
        for (const ing of ings) {
          const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
          const precoBase = mp?.preco_por_kg || ing.preco_por_kg || 0;
          const unidade = getUnidadeDoIngrediente(ing);
          const custo = safeCusto(calcCustoIngrediente(precoBase, ing.quantidade_utilizada, unidade, unidade));
          const r = await db.runAsync(
            'INSERT INTO preparo_ingredientes (preparo_id, materia_prima_id, quantidade_utilizada, custo) VALUES (?,?,?,?)',
            [editId, ing.materia_prima_id, ing.quantidade_utilizada, custo]
          );
          if (r?.lastInsertRowId != null) newIngIds.push(r.lastInsertRowId);
        }
      } catch (insertErr) {
        for (const id of newIngIds) { try { await db.runAsync('DELETE FROM preparo_ingredientes WHERE id = ?', [id]); } catch (_) {} }
        if (typeof console !== 'undefined' && console.error) console.error('[PreparoForm.autoSave.rollback ingredientes]', insertErr);
        setSaveStatus('error');
        try { showToast('Não foi possível salvar. Sua receita anterior foi mantida — tente de novo.', 'alert-circle', 4500); } catch (_) {}
        return; // mantém as linhas ANTIGAS intactas
      }
      for (const id of oldIngIds) { try { await db.runAsync('DELETE FROM preparo_ingredientes WHERE id = ?', [id]); } catch (_) {} }

      // --- preparo_embalagens (opcional — schema pode não existir) ---
      try {
        // Erro de leitura → pula o bloco (mantém as antigas, não duplica).
        const oldEmbIds = rowsOrThrow(await db.getAllAsync('SELECT id FROM preparo_embalagens WHERE preparo_id = ?', [editId])).map(r => r.id);
        const embs = preparoEmbalagensRef.current || [];
        const newEmbIds = [];
        try {
          for (const pe of embs) {
            const r = await db.runAsync(
              'INSERT INTO preparo_embalagens (preparo_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)',
              [editId, pe.embalagem_id, pe.quantidade_utilizada || 1]
            );
            if (r?.lastInsertRowId != null) newEmbIds.push(r.lastInsertRowId);
          }
        } catch (insertErr) {
          for (const id of newEmbIds) { try { await db.runAsync('DELETE FROM preparo_embalagens WHERE id = ?', [id]); } catch (_) {} }
          throw insertErr; // mantém ANTIGAS; cai no catch externo do bloco opcional
        }
        for (const id of oldEmbIds) { try { await db.runAsync('DELETE FROM preparo_embalagens WHERE id = ?', [id]); } catch (_) {} }
      } catch (e) {
        if (typeof console !== 'undefined') console.warn('[PreparoForm.autoSave embalagens]', e?.message || e);
      }

      // --- preparo_subpreparos (opcional — schema pode não existir) ---
      try {
        // Erro de leitura → pula o bloco (mantém as antigas, não duplica).
        const oldSubIds = rowsOrThrow(await db.getAllAsync('SELECT id FROM preparo_subpreparos WHERE preparo_id = ?', [editId])).map(r => r.id);
        const newSubIds = [];
        try {
          for (const sp of subs) {
            const live = preparosCatalogo.find(p => p.id === sp.sub_preparo_id);
            const custoKg = live?.custo_por_kg ?? sp.sub_custo_por_kg ?? 0;
            const unidade = live?.unidade_medida || sp.sub_unidade_medida || 'g';
            const custo = safeCusto(calcCustoPreparo(custoKg, sp.quantidade_utilizada, unidade));
            const r = await db.runAsync(
              'INSERT INTO preparo_subpreparos (preparo_id, sub_preparo_id, quantidade_utilizada, custo) VALUES (?,?,?,?)',
              [editId, sp.sub_preparo_id, sp.quantidade_utilizada, custo]
            );
            if (r?.lastInsertRowId != null) newSubIds.push(r.lastInsertRowId);
          }
        } catch (insertErr) {
          for (const id of newSubIds) { try { await db.runAsync('DELETE FROM preparo_subpreparos WHERE id = ?', [id]); } catch (_) {} }
          throw insertErr; // mantém ANTIGAS; cai no catch externo do bloco opcional
        }
        for (const id of oldSubIds) { try { await db.runAsync('DELETE FROM preparo_subpreparos WHERE id = ?', [id]); } catch (_) {} }
      } catch (e) {
        if (typeof console !== 'undefined') console.warn('[PreparoForm.autoSave subpreparos]', e?.message || e);
      }
      // Unidade trocada: recalcula esta receita, as que a usam como sub-receita
      // e os combos (mesma cascata do ProdutoForm).
      if (unidadeMudou) {
        try {
          const { cascadeFromPreparo } = await import('../services/cascadeRecalc');
          await cascadeFromPreparo(db, editId);
        } catch (e) { if (typeof console !== 'undefined') console.warn('[PreparoForm.cascadeUnidade]', e?.message || e); }
      }
      setSaveStatus('saved');
      // Audit M7: outras telas (Produtos, Home, Combos) precisam reler o custo.
      try {
        const { clearQueryCache } = await import('../database/supabaseDb');
        clearQueryCache?.();
        const { notifyDataChanged } = await import('../utils/dataSync');
        notifyDataChanged('preparos');
        notifyDataChanged('produtos');
      } catch (_) {}
    } catch (e) {
      console.error('[PreparoForm.autoSave]', e);
      setSaveStatus('error');
    }
  }

  // Salvar manual para modo criação
  async function salvarNovo() {
    if (saving) return; // guarda contra toque duplo
    const errs = validateForm(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      // Tour v6 (021): sem toast repetindo o aviso da Precí e do campo.
      // Tour v5 (127): o aviso agora é a Precí no topo do formulário (sem Alert).
      return;
    }
    setErrors({});
    setSaving(true);
    allowExit.current = true;
    try {
    const db = await getDatabase();

    const result = await db.runAsync('INSERT INTO preparos (nome, categoria_id, rendimento_total, unidade_medida, custo_total, custo_por_kg, modo_preparo, observacoes, validade_dias, temp_congelado, tempo_congelado, temp_refrigerado, tempo_refrigerado, temp_ambiente, tempo_ambiente) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [form.nome, form.categoria_id, rendimento, form.unidade_medida, custoTotal, custoKg, form.modo_preparo || '', form.observacoes || '', parseNum(form.validade_dias), form.temp_congelado || '', form.tempo_congelado || '', form.temp_refrigerado || '', form.tempo_refrigerado || '', form.temp_ambiente || '', form.tempo_ambiente || '']);
    const newId = result.lastInsertRowId;
    for (const ing of ingredientes) {
      const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
      const precoBase = mp?.preco_por_kg || 0;
      const unidade = getUnidadeDoIngrediente(ing);
      const custo = calcCustoIngrediente(precoBase, ing.quantidade_utilizada, unidade, unidade);
      await db.runAsync('INSERT INTO preparo_ingredientes (preparo_id, materia_prima_id, quantidade_utilizada, custo) VALUES (?,?,?,?)',
        [newId, ing.materia_prima_id, ing.quantidade_utilizada, custo]);
    }
    // D-20: salva embalagens (silencioso se schema não existir)
    try {
      for (const pe of preparoEmbalagens) {
        await db.runAsync(
          'INSERT INTO preparo_embalagens (preparo_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)',
          [newId, pe.embalagem_id, pe.quantidade_utilizada || 1]
        );
      }
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[PreparoForm.salvarNovo embalagens]', e?.message || e);
    }
    // Sessão 28.37: salva sub-preparos
    try {
      for (const sp of subpreparos) {
        const live = preparosCatalogo.find(p => p.id === sp.sub_preparo_id);
        const custoKg = live?.custo_por_kg ?? sp.sub_custo_por_kg ?? 0;
        const unidade = live?.unidade_medida || sp.sub_unidade_medida || 'g';
        const custo = safeCusto(calcCustoPreparo(custoKg, sp.quantidade_utilizada, unidade));
        await db.runAsync(
          'INSERT INTO preparo_subpreparos (preparo_id, sub_preparo_id, quantidade_utilizada, custo) VALUES (?,?,?,?)',
          [newId, sp.sub_preparo_id, sp.quantidade_utilizada, custo]
        );
      }
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[PreparoForm.salvarNovo subpreparos]', e?.message || e);
    }
    // Área 4 — toast de confirmação após salvar preparo novo
    try { showToast('Receita base salva', 'check-circle'); } catch (_) {}
    navigation.goBack();
    } catch (e) {
      allowExit.current = false;
      if (typeof console !== 'undefined' && console.error) console.error('[PreparoForm.salvarNovo]', e);
      try { showToast('Não foi possível salvar a receita base. Tente de novo.', 'alert-circle', 4500); } catch (_) {}
    } finally {
      setSaving(false);
    }
  }

  // Ações do modal de campos incompletos
  async function handleDeleteAndExit() {
    setShowIncompleteModal(false);
    allowExit.current = true;
    if (editId) {
      const db = await getDatabase();
      await db.runAsync('DELETE FROM preparo_ingredientes WHERE preparo_id = ?', [editId]);
      await db.runAsync('DELETE FROM preparos WHERE id = ?', [editId]);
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

  function handleDiscardAndExit() {
    setShowUnsavedModal(false);
    allowExit.current = true;
    const action = pendingNavAction.current;
    pendingNavAction.current = null;
    if (action) navigation.dispatch(action); else navigation.goBack();
  }

  async function handleSaveAndExit() {
    setShowUnsavedModal(false);
    pendingNavAction.current = null;
    // salvarNovo já volta (e libera a saída) quando dá certo.
    await salvarNovo();
  }

  async function solicitarExclusao() {
    if (!editId) return;
    // Sprint 2 S5 — antes de excluir, mostra ao usuário em quantos produtos/preparos
    // este preparo é utilizado (evita órfãos silenciosos no CMV).
    let mensagemExtra = null;
    try {
      const db = await getDatabase();
      const deps = await contarDependencias(db, 'preparo', editId);
      if (deps.total > 0) {
        mensagemExtra = formatarMensagemDeps(deps, { acao: 'excluir', entidade: 'receita base', artigo: 'esta' });
      }
    } catch (e) {
      console.error('[PreparoForm.solicitarExclusao.deps]', e);
    }
    setConfirmDelete({
      titulo: 'Excluir receita base',
      nome: form.nome || 'esta receita base',
      mensagemExtra,
      onConfirm: async () => {
        const db = await getDatabase();
        await db.runAsync('DELETE FROM preparo_ingredientes WHERE preparo_id = ?', [editId]);
        await db.runAsync('DELETE FROM preparos WHERE id = ?', [editId]);
        setConfirmDelete(null);
        allowExit.current = true;
        navigation.goBack();
      },
    });
  }

  const formTitle = editId ? 'Editar receita base' : 'Nova receita base';

  return (
    <ModalFormWrapper title={formTitle} onClose={() => navigation.goBack()}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CargaErroBanner
          mensagem={erroCarga ? 'Não conseguimos carregar esta receita base. Salvar fica bloqueado até carregar — nada foi apagado.' : null}
          onRetry={loadItem}
        />
        <SomenteLeituraFaixa />

        {/* Tour v5 (126, 127): a Precí explica o que é uma receita base e,
            se faltar campo, vira o aviso de validação. Uma Precí por tela. */}
        {(() => {
          const f = falaFormReceitaBase({ editando: !!editId, erros: errors });
          return <PreciDica texto={f.texto} reacao={f.reacao} style={{ marginBottom: spacing.sm }} />;
        })()}

        {/* Bloco 1 — Dados do Preparo */}
        <Card title="Dados da receita base">
          <InputField
            label="Nome da receita base"
            value={form.nome}
            onChangeText={(v) => { setForm(p => ({ ...p, nome: v })); setErrors(p => ({ ...p, nome: undefined })); }}
            placeholder="Ex: Cebola Caramelizada"
            error={errors.nome}
          />

          {/* Rodada 4: campo de rendimento do tamanho do número, unidade ao lado. */}
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
            <View style={{ width: compact.numberInputWidth + 24 }}>
              <InputField
                label="Rende"
                value={form.rendimento_total}
                onChangeText={(v) => { setForm(p => ({ ...p, rendimento_total: v })); setErrors(p => ({ ...p, rendimento_total: undefined })); }}
                keyboardType="decimal-pad"
                placeholder="Ex: 500"
                error={errors.rendimento_total}
                rightLabel={
                  <InfoTooltip
                    reacao="balanca"
                    title="Rendimento total"
                    text="Quanto a receita base dá depois de pronta, que é o que você usa nos produtos; uma massa de brigadeiro que rende 450 g, por exemplo."
                    examples={[
                      'Calda de chocolate: 500g após pronta',
                      'Massa de bolo: 1200 g de massa pronta para assar',
                      'Cebola caramelizada: 300g após redução',
                    ]}
                  />
                }
              />
            </View>
            <View style={{ width: 120 }}>
              <PickerSelect
                label="Unidade"
                value={form.unidade_medida}
                onValueChange={escolherUnidade}
                options={UNIDADES_MEDIDA.map(u => ({ label: u.label, value: u.value }))}
              />
            </View>
          </View>
        </Card>

        {/* Bloco 2 — Ingredientes */}
        <Card title="Ingredientes" style={{ marginTop: spacing.sm }}>
          {/* Adicionar ingrediente — insumo OU preparo (sessão 28.37: usuário pediu
              UNIFICAR — ambos são "ingredientes" do preparo, sem seção separada). */}
          <View style={styles.addIngSection}>
            <PickerSelect
              key={`pick-insumo-${pickerResetKey}`}
              label="Adicionar ingrediente"
              value={null}
              onValueChange={(v) => { if (v) openQuantityPrompt(v); }}
              options={materiasPrimas.map(mp => ({ label: formatInsumoLabel(mp), value: mp.id }))}
              placeholder="Selecione um ingrediente"
              onCreateNew={async () => {
                // Sessão 28.50 — cascata: marca pra que ao voltar de MateriaPrimaForm
                // o user retorne pro PreparoForm com o preparoId preservado.
                try {
                  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
                  await AsyncStorage.setItem('reopenPreparoFormAfterEdit', JSON.stringify({
                    preparoId: editId || null,
                    ts: Date.now(),
                  }));
                } catch (_) {}
                navigation.navigate('MateriaPrimaForm');
              }}
              createLabel="Cadastrar novo ingrediente"
            />
            {/* Sessão 28.37: picker de preparo na MESMA seção. Só aparece se há
                preparos disponíveis no catálogo OU já tem algum adicionado. */}
            {(preparosCatalogo.length > 0 || subpreparos.length > 0) && (
              <View style={{ marginTop: spacing.sm }}>
                <PickerSelect
                  key={`pick-subpreparo-${pickerResetKey}`}
                  label="Adicionar receita base (opcional)"
                  value={null}
                  onValueChange={(v) => {
                    if (!v) return;
                    if (subpreparos.some(sp => sp.sub_preparo_id === v)) {
                      try { showToast('Essa receita base já foi adicionada', 'alert-circle', 2500); } catch (_) {}
                      return;
                    }
                    const pr = preparosCatalogo.find(p => p.id === v);
                    if (!pr) return;
                    setSubpreparos(prev => [...prev, {
                      sub_preparo_id: pr.id,
                      sub_nome: pr.nome,
                      sub_custo_por_kg: pr.custo_por_kg,
                      sub_unidade_medida: pr.unidade_medida || 'g',
                      quantidade_utilizada: 0,
                    }]);
                    setPickerResetKey(k => k + 1);
                  }}
                  options={preparosCatalogo.map(p => ({ label: `${p.nome} — ${formatCurrency(p.custo_por_kg || 0)}/kg`, value: p.id }))}
                  placeholder={preparosCatalogo.length === 0 ? 'Crie outra receita base primeiro' : 'Use uma receita base como ingrediente (ex: fermento na massa)'}
                  onCreateNew={async () => {
                    try {
                      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
                      await AsyncStorage.setItem('reopenPreparoFormAfterEdit', JSON.stringify({
                        preparoId: editId || null,
                        ts: Date.now(),
                      }));
                    } catch (_) {}
                    navigation.navigate('PreparoForm', {});
                  }}
                  createLabel="Cadastrar nova receita base"
                />
              </View>
            )}
            {ingAdicionado && (
              <Text style={styles.addFeedback}>Ingrediente adicionado!</Text>
            )}
          </View>

          {/* Lista unificada — insumos + preparos (sessão 28.37) */}
          {(ingredientes.length > 0 || subpreparos.length > 0) && (
            <View style={styles.ingListContainer}>
              {/* Tour v5 (172): a tabela era "busy" (cabeçalho escuro, zebra, 4
                  colunas). Agora cada linha é o nome com "300 g" embaixo e o
                  custo à direita; toque na linha para mudar a quantidade. */}

              {ingredientes.map((ing, idx) => {
                const mp = materiasPrimas.find(m => m.id === ing.materia_prima_id);
                const precoBase = mp?.preco_por_kg || ing.preco_por_kg || 0;
                const unidade = getUnidadeDoIngrediente(ing);
                const custo = calcCustoIngrediente(precoBase, ing.quantidade_utilizada, unidade, unidade);
                return (
                  <TouchableOpacity
                    key={`ing-${idx}`}
                    style={styles.ingRow}
                    onPress={() => editarIngrediente(idx)}
                    activeOpacity={0.6}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar ${formatIngLabel(ing) || formatInsumoLabel(mp)}, ${ing.quantidade_utilizada} ${unidade}`}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.ingCell} numberOfLines={1}>{ing.mp_nome || mp?.nome || ''}</Text>
                      <Text style={styles.ingSub} numberOfLines={1}>
                        {formatarNumeroCampo(ing.quantidade_utilizada)} {unidade}{(ing.mp_marca || mp?.marca) ? ` · ${ing.mp_marca || mp?.marca}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.ingCellCusto}>{formatCurrency(custo)}</Text>
                    <TouchableOpacity onPress={(e) => { e.stopPropagation && e.stopPropagation(); removerIngrediente(idx); }} style={styles.ingRemoveBtn} hitSlop={REMOVE_HIT_SLOP} accessibilityRole="button" accessibilityLabel={`Tirar ${ing.mp_nome || mp?.nome || 'ingrediente'} da receita`}>
                      <Icon name="x" size={14} color={colors.textSecondary} duotone={false} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}

              {/* Sessão 28.37: preparos como ingrediente — mesmas linhas, com
                  ícone pequeno discreto à esquerda do nome pra diferenciar. */}
              {subpreparos.map((sp, idx) => {
                const live = preparosCatalogo.find(p => p.id === sp.sub_preparo_id);
                const custoKg = live?.custo_por_kg ?? sp.sub_custo_por_kg ?? 0;
                const unidade = live?.unidade_medida || sp.sub_unidade_medida || 'g';
                const custo = calcCustoPreparo(custoKg, sp.quantidade_utilizada, unidade);
                const rowIdx = ingredientes.length + idx;
                return (
                  <View key={`sub-${sp.sub_preparo_id}`} style={styles.ingRow}>
                    <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Icon name="layers" size={11} color={colors.textSecondary} />
                      <Text style={[styles.ingCell, { flex: 1 }]} numberOfLines={1}>{live?.nome || sp.sub_nome}</Text>
                    </View>
                    <CampoNumero
                      style={[styles.ingCell, styles.ingQtyInput]}
                      valor={sp.quantidade_utilizada}
                      tipo="quantidade"
                      onChange={(num) => {
                        setSubpreparos(prev => prev.map((it, i) => i === idx ? { ...it, quantidade_utilizada: num } : it));
                      }}
                      placeholder="0"
                      accessibilityLabel={`Quantidade de ${live?.nome || sp.sub_nome || 'receita base'}`}
                    />
                    <Text style={[styles.ingSub, { marginHorizontal: 6 }]}>{unidade}</Text>
                    <Text style={styles.ingCellCusto}>{formatCurrency(safeCusto(custo))}</Text>
                    <TouchableOpacity
                      onPress={() => removerItemReceita('sub', idx, live?.nome || sp.sub_nome)}
                      style={styles.ingRemoveBtn}
                      hitSlop={REMOVE_HIT_SLOP}
                      accessibilityRole="button"
                      accessibilityLabel={`Tirar ${live?.nome || sp.sub_nome || 'receita base'} da receita`}
                    >
                      <Icon name="x" size={14} color={colors.textSecondary} duotone={false} />
                    </TouchableOpacity>
                  </View>
                );
              })}

              {/* Tour v5 (172): o total some quando o resumo abaixo já mostra o
                  "Custo total da receita" (era o mesmo número duas vezes). */}
              {!(temCustos && rendimento > 0) ? (
                <View style={styles.ingFooter}>
                  <Text style={styles.ingFooterLabel}>Total dos ingredientes</Text>
                  <Text style={styles.ingFooterValue}>{formatCurrency(custoIngredientesESub)}</Text>
                </View>
              ) : null}
            </View>
          )}

          {ingredientes.length === 0 && subpreparos.length === 0 && (
            <View style={styles.ingEmpty}>
              <Text style={styles.ingEmptyText}>
                Busque os ingredientes {preparosCatalogo.length > 0 ? 'ou receitas base ' : ''}para montar a receita base.
              </Text>
            </View>
          )}
        </Card>

        {/* Custos Calculados */}
        {/* Simplificação 12/2026: uma frase só (antes: 3 caixinhas, uma
            repetindo o rendimento digitado). Mesmos valores. */}
        {temCustos && rendimento > 0 ? (
          <View style={[styles.resultChip, styles.resultChipHighlight, styles.resultadoUnico]}>
            <Text style={[styles.resultChipValue, { color: colors.primary, fontSize: fonts.large }]}>
              {formatCurrency(custoKg)} {form.unidade_medida === 'L' || form.unidade_medida === 'mL' ? 'o litro' : form.unidade_medida === 'un' ? 'cada unidade' : 'o kg'}
            </Text>
            <Text numberOfLines={1} style={styles.resultadoDetalhe}>
              Custo total da receita: {formatCurrency(custoTotal)}
            </Text>
          </View>
        ) : (
          <View style={styles.resultEmpty}>
            <Icon name="bar-chart-2" size={14} color={colors.disabled} />
            <Text style={styles.resultEmptyText}>
              {ingredientes.length === 0
                ? 'Adicione ingredientes e informe o rendimento para ver os custos.'
                : 'Informe o rendimento total para calcular o custo por kg.'}
            </Text>
          </View>
        )}

        {/* Mais opções (recolhido): categoria, embalagens, modo de preparo,
            observações, validade e conservação */}
        <TouchableOpacity
          style={styles.collapsibleHeader}
          onPress={() => setShowInfoAdicional(!showInfoAdicional)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: showInfoAdicional }}
          accessibilityLabel="Mais opções"
        >
          <Text style={styles.collapsibleText}>Mais opções <Text style={styles.collapsibleDica}>(categoria, embalagens e mais)</Text></Text>
          <Icon name={showInfoAdicional ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        {showInfoAdicional && (
          <View style={styles.infoAdicionalBody}>
          <View style={styles.pickerContainer}>
            <Text style={styles.pickerLabel}>Categoria</Text>
            <TouchableOpacity style={styles.pickerSelector} onPress={() => { setCatPickerVisible(true); setNovaCatMode(false); }}>
              <Text style={[styles.pickerText, !form.categoria_id && styles.pickerPlaceholder]}>
                {form.categoria_id
                  ? (() => { const c = categorias.find(x => x.id === form.categoria_id); return c ? c.nome : 'Selecione...'; })()
                  : 'Selecione'}
              </Text>
              <Icon name="chevron-down" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

        {/* D-20: Embalagens opcionais (ex: pote pra armazenar a calda, saco pra massa) */}
        <Card title={`Embalagens${preparoEmbalagens.length > 0 ? ` (${preparoEmbalagens.length})` : ''}`} style={{ marginTop: spacing.xs, marginBottom: spacing.sm }}>
          <Text numberOfLines={1} style={styles.dica}>
            Pote ou saco para guardar. O custo entra no total.
          </Text>
          <PickerSelect
            key={`pick-embalagem-${pickerResetKey}`}
            label="Adicionar embalagem"
            value={null}
            onValueChange={(v) => {
              if (!v) return;
              const em = embalagens.find(e => e.id === v);
              if (!em) return;
              if (preparoEmbalagens.some(pe => pe.embalagem_id === v)) return; // já adicionada
              setPreparoEmbalagens(prev => [...prev, {
                embalagem_id: em.id,
                nome: em.nome,
                preco_unitario: em.preco_unitario,
                quantidade_utilizada: 1,
              }]);
              // Área 4 — força remontagem pra próxima adição vir limpa
              setPickerResetKey(k => k + 1);
            }}
            options={embalagens.map(e => ({ label: `${e.nome} — ${formatCurrency(e.preco_unitario || 0)}/un`, value: e.id }))}
            placeholder={embalagens.length === 0 ? 'Cadastre uma embalagem primeiro' : 'Selecione uma embalagem'}
            onCreateNew={async () => {
              // Sessão 28.50 — cascata: marca pra que ao voltar de EmbalagemForm
              // o user retorne pro PreparoForm (mesmo id) com o estado preservado.
              try {
                const AsyncStorage = require('@react-native-async-storage/async-storage').default;
                await AsyncStorage.setItem('reopenPreparoFormAfterEdit', JSON.stringify({
                  preparoId: editId || null,
                  ts: Date.now(),
                }));
              } catch (_) {}
              navigation.navigate('Embalagens', { screen: 'EmbalagemForm' });
            }}
            createLabel="Cadastrar nova embalagem"
          />
          {preparoEmbalagens.length > 0 && (
            <View style={[styles.ingListContainer, { marginTop: spacing.sm }]}>
              <View style={styles.ingListHeader}>
                <Text style={[styles.ingHeaderText, { flex: 2 }]}>Embalagem</Text>
                <Text style={[styles.ingHeaderText, { flex: 1, textAlign: 'center' }]}>Qtd</Text>
                <Text style={[styles.ingHeaderText, { flex: 1.2, textAlign: 'right', paddingRight: 28 }]}>Custo</Text>
              </View>
              {preparoEmbalagens.map((pe, idx) => {
                const totalPe = (Number(pe.preco_unitario) || 0) * (Number(pe.quantidade_utilizada) || 1);
                return (
                  <View key={pe.embalagem_id} style={[styles.ingRow, idx % 2 === 0 && styles.ingRowEven]}>
                    <Text style={[styles.ingCell, { flex: 2 }]} numberOfLines={1}>{pe.nome}</Text>
                    <CampoNumero
                      style={[styles.ingCell, styles.ingQtyInput]}
                      valor={pe.quantidade_utilizada}
                      tipo="quantidade"
                      onChange={(n) => {
                        setPreparoEmbalagens(prev => prev.map((it, i) => i === idx ? { ...it, quantidade_utilizada: n } : it));
                      }}
                      accessibilityLabel={`Quantidade de ${pe.nome || 'embalagem'}`}
                    />
                    <View style={{ flex: 1.2, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
                      <Text style={styles.ingCellCusto}>{formatCurrency(totalPe)}</Text>
                      <TouchableOpacity
                        onPress={() => removerItemReceita('embalagem', idx, pe.nome)}
                        style={styles.ingRemoveBtn}
                        hitSlop={REMOVE_HIT_SLOP}
                        accessibilityRole="button"
                        accessibilityLabel={`Tirar ${pe.nome || 'embalagem'} da receita`}
                      >
                        <Icon name="x" size={14} color={colors.textSecondary} duotone={false} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Card>

            <InputField
              label="Modo de preparo"
              value={form.modo_preparo}
              onChangeText={(v) => setForm(p => ({ ...p, modo_preparo: v }))}
              placeholder="Descreva o passo a passo..."
              multiline
              numberOfLines={4}
              style={{ minHeight: 80, textAlignVertical: 'top' }}
            />
            <InputField
              label="Observações"
              value={form.observacoes}
              onChangeText={(v) => setForm(p => ({ ...p, observacoes: v }))}
              placeholder="Dicas, variações, alérgenos..."
              multiline
              numberOfLines={3}
              style={{ minHeight: 60, textAlignVertical: 'top' }}
            />
            <View style={isMobile ? { flexDirection: 'column' } : { flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <InputField
                  label="Validade (dias)"
                  value={form.validade_dias}
                  onChangeText={(v) => setForm(p => ({ ...p, validade_dias: v }))}
                  keyboardType="numeric"
                  placeholder="Ex: 7"
                />
              </View>
              {!isMobile && <View style={{ flex: 2 }} />}
            </View>

            <Text style={{ fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.text, marginTop: spacing.sm, marginBottom: 4 }}>Conservação</Text>
            {[
              { key: 'congelado', icon: 'box', label: 'Congelado', tempKey: 'temp_congelado', tempoKey: 'tempo_congelado' },
              { key: 'refrigerado', icon: 'thermometer', label: 'Refrigerado', tempKey: 'temp_refrigerado', tempoKey: 'tempo_refrigerado' },
              { key: 'ambiente', icon: 'sun', label: 'Ambiente', tempKey: 'temp_ambiente', tempoKey: 'tempo_ambiente' },
            ].map(c => (
              <View key={c.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: 6 }}>
                <Icon name={c.icon} size={13} color={colors.textSecondary} />
                <Text style={{ fontSize: 12, fontFamily: fontFamily.medium, color: colors.text, width: 80 }}>{c.label}</Text>
                <TextInput
                  style={styles.conservInput}
                  value={form[c.tempKey]}
                  onChangeText={(v) => setForm(p => ({ ...p, [c.tempKey]: v }))}
                  placeholder="Temp."
                  placeholderTextColor={colors.placeholder}
                />
                <TextInput
                  style={styles.conservInput}
                  value={form[c.tempoKey]}
                  onChangeText={(v) => setForm(p => ({ ...p, [c.tempoKey]: v }))}
                  placeholder="Duração"
                  placeholderTextColor={colors.placeholder}
                />
              </View>
            ))}
          </View>
        )}

        {/* Excluir */}
        {editId && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.md, marginTop: spacing.sm }}>
            {isFormComplete(form) && <TouchableOpacity style={[styles.btnDelete, { borderColor: colors.primary + '30' }]} onPress={async () => {
              if (!exigirEscrita()) return; // só leitura: abre a assinatura
              const f = formRef.current;
              // CR-5: catch antes era silencioso — log do erro de auto-save antes de duplicar
              try { await autoSave(); } catch(e) {
                if (typeof console !== 'undefined' && console.error) console.error('[PreparoForm.duplicar.autoSave]', e);
              }
              const db = await getDatabase();
              const result = await db.runAsync('INSERT INTO preparos (nome, categoria_id, rendimento_total, unidade_medida, custo_total, custo_por_kg, modo_preparo, observacoes, validade_dias) VALUES (?,?,?,?,?,?,?,?,?)',
                [f.nome.trim() + ' (cópia)', f.categoria_id, parseNum(f.rendimento_total), f.unidade_medida, 0, 0, f.modo_preparo || '', f.observacoes || '', parseNum(f.validade_dias)]);
              const newId = result?.lastInsertRowId;
              if (newId) {
                const ings = await db.getAllAsync('SELECT * FROM preparo_ingredientes WHERE preparo_id = ?', [editId]);
                for (const ing of ings) {
                  await db.runAsync('INSERT INTO preparo_ingredientes (preparo_id, materia_prima_id, quantidade_utilizada, custo) VALUES (?,?,?,?)',
                    [newId, ing.materia_prima_id, ing.quantidade_utilizada, ing.custo]);
                }
                // Audit A13: cópia também de sub-preparos e embalagens + recálculo do custo
                // (antes gravava custo 0 e perdia parte da receita).
                try {
                  const subs = await db.getAllAsync('SELECT * FROM preparo_subpreparos WHERE preparo_id = ?', [editId]);
                  for (const sp of (subs || [])) {
                    await db.runAsync('INSERT INTO preparo_subpreparos (preparo_id, sub_preparo_id, quantidade_utilizada, custo) VALUES (?,?,?,?)',
                      [newId, sp.sub_preparo_id, sp.quantidade_utilizada, sp.custo || 0]);
                  }
                } catch (_) { /* schema legado */ }
                try {
                  const embs = await db.getAllAsync('SELECT * FROM preparo_embalagens WHERE preparo_id = ?', [editId]);
                  for (const pe of (embs || [])) {
                    await db.runAsync('INSERT INTO preparo_embalagens (preparo_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)',
                      [newId, pe.embalagem_id, pe.quantidade_utilizada]);
                  }
                } catch (_) { /* schema legado */ }
                try {
                  const { recalcularPreparo } = await import('../services/cascadeRecalc');
                  await recalcularPreparo(db, newId);
                } catch (_) {}
                allowExit.current = true;
                navigation.replace('PreparoForm', { id: newId });
              }
            }}>
              <Icon name="copy" size={13} color={colors.primary} style={{ marginRight: 5 }} />
              <Text style={[styles.btnDeleteText, { color: colors.primary }]}>Duplicar</Text>
            </TouchableOpacity>}
            <TouchableOpacity style={styles.btnDelete} onPress={solicitarExclusao}>
              <Icon name="trash-2" size={13} color={colors.error} style={{ marginRight: 5 }} />
              <Text style={styles.btnDeleteText}>Excluir</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 80 }} />
      </ScrollView>

      {/* Footer: save+back (edição) ou botão salvar (novo) */}
      {editId ? (
        <View style={styles.editFooter}>
          {saveStatus && (
            <View style={styles.autoSaveBar}>
              <SaveStatus status={saveStatus} variant="badge" />
            </View>
          )}
          <TouchableOpacity style={styles.saveBackBtn} onPress={async () => {
            // Só leitura: o autosave não grava (e o toast "salva" mentiria).
            if (!exigirEscrita()) return;
            if (!podeGravarComposicao(erroCargaRef.current)) {
              Alert.alert('Não dá pra salvar ainda', 'Não conseguimos carregar esta receita base. Toque em "Tentar novamente" no topo da tela — nada foi apagado.');
              return;
            }
            allowExit.current = true; try { await autoSave(); try { showToast('Receita base salva', 'check-circle'); } catch (_) {} } catch(e) {
            // CR-5: catch antes era silencioso — log + status de erro p/ feedback
            if (typeof console !== 'undefined' && console.error) console.error('[PreparoForm.saveBackBtn]', e);
            setSaveStatus('error');
          }
            // Cascata de edição — se viemos de "editar" um preparo dentro do
            // EntityCreateModal de um produto (3 níveis), o modal salvou a flag
            // reopenEntityModalAfterEdit. Navegamos de volta pra tab do produto
            // pra a tela-pai reabrir o modal via focus effect, em vez de cair na
            // lista de Preparos e exigir troca de tab manual.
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
            const returnTo = route.params?.returnTo; if (returnTo) { navigation.navigate(returnTo); } else { navigation.goBack(); } }}>
            <Icon name="check" size={16} color="#fff" />
            <Text style={styles.saveBackBtnText}>Salvar e voltar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.stickyFooter}>
          <TouchableOpacity
            style={[
              styles.btnSave,
              { minHeight: buttonHeight, paddingVertical: isCompact ? spacing.sm : spacing.md },
              isDesktop && { maxWidth: 360, alignSelf: 'center', width: '100%' },
              saving && { opacity: 0.6 },
            ]}
            onPress={salvarNovo}
            disabled={saving}
          >
            <Text style={styles.btnSaveText}>{saving ? 'Salvando...' : 'Salvar receita base'}</Text>
          </TouchableOpacity>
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
                  {categorias.map((c, idx) => {
                    const dotColor = corDaCategoria(c.nome);
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.catOption, form.categoria_id === c.id && styles.catOptionAtivo]}
                        onPress={() => {
                          setForm(p => ({ ...p, categoria_id: c.id }));
                          setCatPickerVisible(false);
                        }}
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
                  placeholder="Ex: Recheios, Caldas..."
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
                    const result = await db.runAsync('INSERT INTO categorias_preparos (nome, icone) VALUES (?, ?)', [novaCatNome.trim(), 'tag']);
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

      {/* Modal Quantity Prompt — key força remontagem do TextInput a cada novo
          prompt, garantindo que não fique nem rastros visuais nem do input nativo
          do último insumo adicionado (bug Área 4). */}
      <Modal visible={!!quantityPrompt} transparent animationType="fade" onRequestClose={() => { setQuantityPrompt(null); setPickerResetKey(k => k + 1); }}>
        <TecladoNoModal>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => { setQuantityPrompt(null); setPickerResetKey(k => k + 1); }}>
          <TouchableOpacity activeOpacity={1} style={[styles.modalContent, { maxWidth: 360 }]} onPress={() => {}}>
            {quantityPrompt && (
              <View key={`qty-${quantityPrompt.materia_prima_id}-${quantityPrompt.editIndex ?? 'new'}-${pickerResetKey}`}>
                <Text style={styles.modalTitle}>{quantityPrompt.nome}</Text>
                <Text style={styles.modalLabel}>Quantidade ({quantityPrompt.unidade})</Text>
                <TextInput
                  ref={qtyInputRef}
                  style={styles.modalInput}
                  value={quantityPrompt.quantidade}
                  onChangeText={(v) => setQuantityPrompt(prev => prev ? { ...prev, quantidade: v } : null)}
                  keyboardType="decimal-pad"
                  placeholder="Ex: 200 ou 0,25"
                  placeholderTextColor={colors.placeholder}
                  autoFocus
                  onSubmitEditing={confirmQuantity}
                  returnKeyType="done"
                />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancelBtn} onPress={() => { setQuantityPrompt(null); setPickerResetKey(k => k + 1); }}>
                    <Text style={styles.modalCancelText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSaveBtn} onPress={confirmQuantity}>
                    <Text style={styles.modalSaveText}>Adicionar</Text>
                  </TouchableOpacity>
                </View>
              </View>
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

      <TrocaUnidadeModal
        mensagem={avisoTrocaUnidade?.mensagem}
        onCancelar={() => setAvisoTrocaUnidade(null)}
        onConfirmar={() => { const v = avisoTrocaUnidade?.unidade; setAvisoTrocaUnidade(null); if (v) setForm(p => ({ ...p, unidade_medida: v })); }}
      />

      {/* Modal de campos incompletos */}
      <Modal visible={showIncompleteModal} transparent animationType="fade" onRequestClose={handleContinueEditing}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            {/* Tour v5: a Precí no lugar do ícone (regra 1: ela é a porta-voz). */}
            <PreciReacao naJanela reacao="ops" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>{editId ? 'Campos obrigatórios' : 'Descartar?'}</Text>
            {/* Tour v6 (196): item novo ainda não foi salvo; "excluir" soava como apagar algo salvo. */}
            <Text style={styles.incompleteDesc}>
              {editId
                ? 'Preencha todos os campos obrigatórios antes de sair. Deseja excluir esta receita base ou continuar editando?'
                : 'Faltam dados para salvar a receita base. Quer continuar preenchendo ou descartar o que digitou?'}
            </Text>
            <TouchableOpacity style={styles.incompleteBtnEdit} onPress={handleContinueEditing} activeOpacity={0.7}>
              <Icon name="edit-2" size={15} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnEditText}>Continuar editando</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.incompleteBtnDelete} onPress={handleDeleteAndExit} activeOpacity={0.7}>
              <Icon name={editId ? 'trash-2' : 'x'} size={15} color={colors.error} style={{ marginRight: 6 }} />
              <Text style={styles.incompleteBtnDeleteText}>{editId ? 'Excluir receita base' : 'Descartar'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Tour v6 (126): receita base nova completa e não salva. */}
      <Modal visible={showUnsavedModal} transparent animationType="fade" onRequestClose={handleContinueEditing}>
        <View style={styles.modalOverlay}>
          <View style={styles.incompleteModal}>
            <PreciReacao naJanela reacao="atencao" tamanho={80} style={{ alignSelf: 'center', marginBottom: spacing.xs }} />
            <Text style={styles.incompleteTitle}>Salvar antes de sair?</Text>
            <Text style={styles.incompleteDesc}>
              Você preencheu esta receita base mas ainda não salvou. Se sair agora, ela se perde.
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
      <UndoToast
        visible={!!itemRemovido}
        message={itemRemovido?.mensagem}
        onUndo={desfazerRemocao}
        onTimeout={encerrarDesfazer}
      />
    </ModalFormWrapper>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  content: { paddingHorizontal: layout.screenX, paddingVertical: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },

  // Adicionar ingrediente
  addIngSection: { marginBottom: spacing.sm },
  addRow: { flexDirection: 'row', alignItems: 'flex-end' },
  addBtn: {
    backgroundColor: colors.primary, width: 36, height: 36, borderRadius: 18,
    justifyContent: 'center', alignItems: 'center', marginBottom: spacing.md,
  },
  addFeedback: {
    fontSize: fonts.tiny, color: colors.success, fontWeight: '600',
    textAlign: 'center', marginTop: spacing.xs,
  },

  // Lista de ingredientes
  ingListContainer: { marginTop: spacing.sm },
  ingListHeader: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.xs,
    backgroundColor: colors.primary, borderRadius: borderRadius.sm, marginBottom: 2,
  },
  ingHeaderText: { fontSize: fonts.tiny, fontWeight: '700', color: colors.textLight },
  ingRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  ingSub: { fontSize: fonts.tiny, color: colors.textSecondary, marginTop: 2 },
  ingRowEven: { backgroundColor: colors.inputBg },
  ingCell: { fontSize: fonts.small, color: colors.text },
  // Campo de quantidade na linha: ≥ 36 dp e sem padding de fonte (no Android
  // o padding vertical padrão cortava o número em campos baixos).
  ingQtyInput: {
    width: 64, minHeight: 36, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false,
    borderWidth: 1, borderColor: colors.border, borderRadius: 4, paddingVertical: 0,
  },
  ingCellCusto: { fontSize: fonts.small, fontWeight: '600', color: colors.primary },
  // ✕: 28×32 + hitSlop = alvo de 44×48 (antes ~40×28).
  ingRemoveBtn: { width: 28, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  ingRemoveText: { color: colors.disabled, fontSize: 13, fontWeight: '600' },
  ingFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.xs,
    paddingRight: spacing.xs + 28 + spacing.sm,
    marginTop: spacing.xs,
  },
  ingFooterLabel: { fontSize: fonts.small, fontWeight: '700', color: colors.text },
  ingFooterValue: { fontSize: fonts.regular, fontWeight: '700', color: colors.primary },

  // Ingredientes vazio
  ingEmpty: { alignItems: 'center', paddingVertical: spacing.md },
  ingEmptyText: { fontSize: fonts.small, color: colors.textSecondary, textAlign: 'center', fontStyle: 'italic' },

  // Custos calculados (chips)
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
    backgroundColor: colors.primary, paddingVertical: 8, paddingHorizontal: 16,
    borderRadius: borderRadius.md,
  },
  saveBackBtnText: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff' },
  autoSaveBar: {
    flexDirection: 'row', alignItems: 'center',
    gap: 6,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  autoSaveText: {
    fontSize: fonts.tiny, fontFamily: fontFamily.medium, fontWeight: '500',
    color: colors.textSecondary,
  },

  // Botão salvar fixo (só para novo)
  stickyFooter: {
    backgroundColor: '#fff',
    borderTopWidth: 1, borderTopColor: colors.border,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2,
    paddingBottom: spacing.md,
  },
  btnSave: {
    backgroundColor: colors.primary, padding: spacing.md,
    borderRadius: borderRadius.sm, alignItems: 'center',
  },
  btnSaveText: { color: colors.textLight, fontWeight: '700', fontSize: fonts.regular },

  // Excluir
  // Simplificação 12/2026 — mesmo padrão nos 3 formulários (ingrediente,
  // embalagem, receita base): "Mais opções" recolhido, dica de 1 linha e
  // resultado em 1 frase.
  collapsibleHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    minHeight: 44, marginTop: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  collapsibleText: { flex: 1, fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  collapsibleDica: { fontSize: 12, fontFamily: fontFamily.regular, fontWeight: '400', color: colors.textSecondary },
  dica: { fontSize: 12, lineHeight: 16, color: colors.textSecondary, fontFamily: fontFamily.regular, marginBottom: spacing.sm },
  // Tour v6 (035, mesma causa da embalagem): no web `flex: 0` = base zero e a
  // faixa do resultado encolhia a 0; flexBasis 'auto' mede o conteúdo.
  resultadoUnico: { flex: 0, flexBasis: 'auto', alignItems: 'flex-start', paddingHorizontal: spacing.sm + 2, marginTop: spacing.sm },
  resultadoDetalhe: { fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 2 },
  infoAdicionalBody: { paddingTop: spacing.xs },
  conservInput: {
    // Android: 32 dp + padding vertical padrão cortava o texto.
    flex: 1, height: 36, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center', borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, paddingHorizontal: 8,
    fontSize: 12, fontFamily: fontFamily.regular, color: colors.text,
    backgroundColor: colors.background,
  },
  btnDelete: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderWidth: 1, borderColor: colors.error + '40',
    padding: spacing.xs + 4, borderRadius: borderRadius.sm, marginTop: spacing.sm,
  },
  btnDeleteText: { color: colors.error, fontWeight: '600', fontSize: fonts.small },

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
});
