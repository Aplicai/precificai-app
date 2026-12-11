import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, Platform, Modal } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDatabase } from '../database/database';
import { clearQueryCache } from '../database/supabaseDb';
import { supabase } from '../config/supabase';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import {
  SEGMENTOS,
  INSUMOS_POR_SEGMENTO,
  CATEGORIAS_POR_SEGMENTO,
  EMBALAGENS_POR_SEGMENTO,
  PREPAROS_POR_SEGMENTO,
  PRODUTOS_POR_SEGMENTO,
  CATEGORIAS_PRODUTOS_POR_SEGMENTO,
  CATEGORIAS_PREPAROS_POR_SEGMENTO,
  CATEGORIAS_EMBALAGENS_POR_SEGMENTO,
} from '../data/templates';
import { calcFatorCorrecao, safeNum, calcCustoPorKgPreparo, formatCurrency } from '../utils/calculations';
import { avisoApagarKit } from '../utils/kitInicioAviso';
// D-27/D-28: aplica fatores de correção de referência (TACO) automaticamente
import { getFatorCorrecaoReferencia, estimarQuantidadeLiquida } from '../data/fatoresCorrecao';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import BackToSettings from '../components/BackToSettings';
import { exigirEscrita } from '../utils/somenteLeitura';

// APP-14: marcador no campo `marca` pra UI mostrar badge "valor estimado".
// Usar uma string única que o usuário não digitaria por acidente.
export const MARCA_VALOR_ESTIMADO = '__VALOR_ESTIMADO_KIT__';

// Planos: limite de PRODUTOS de exemplo criados pelo Kit de Início. Mantido
// baixo (2) para não consumir os 5 slots do plano Grátis — a pessoa recebe
// exemplos prontos e ainda tem espaço para cadastrar os produtos reais dela.
// Insumos/preparos/embalagens NÃO são limitados (não contam no limite de produtos).
export const MAX_PRODUTOS_KIT = 2;

// F1-J1-01: prefixo da chave de step do WelcomeTour. Mantido em sync com
// `WelcomeTourScreen.js` — chegando aqui o tour é considerado encerrado, então
// removemos o passo salvo para evitar reabrir o usuário no meio do tour caso
// volte para a tela de welcome em algum cenário de fluxo.
const WELCOMETOUR_STEP_KEY_PREFIX = 'welcometour_step_';

const SEGMENT_ICONS = {
  confeitaria: { set: 'material', name: 'cake-variant' },
  hamburgueria: { set: 'material', name: 'hamburger' },
  pizzaria: { set: 'material', name: 'pizza' },
  restaurante: { set: 'material', name: 'silverware-fork-knife' },
  padaria: { set: 'material', name: 'bread-slice' },
  marmitaria: { set: 'feather', name: 'package' },
  acai: { set: 'material', name: 'cup' },
  cafeteria: { set: 'material', name: 'coffee' },
  sorveteria: { set: 'material', name: 'ice-cream' },
  salgaderia: { set: 'material', name: 'food-drumstick' },
  japonesa: { set: 'material', name: 'fish' },
  outro: { set: 'feather', name: 'grid' },
};

export default function KitInicioScreen({ navigation, route }) {
  const isSetup = route?.params?.setup === true;
  const { isMobile } = useResponsiveLayout();
  // Sessão 28.32: KitInicio é pushed sobre RootStack — o tabBar do MainTabs
  // não aparece nesta tela, então NÃO precisa de offset pra limpar tab bar.
  // Sticky CTA agora cola no rodapé do viewport (bottom: 0). Isso elimina o
  // gap que o user reportou ("deslocado pra cima, dando pra ver itens atrás").
  const bottomOffset = 0;
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  // Sessão 28.16: checkbox único pra sobrescrever (substitui fluxo confuso de 2-botões)
  const [sobrescrever, setSobrescrever] = useState(false);
  // Sessão 28.9 — feedback de progresso do kit (modal overlay)
  const [progressStep, setProgressStep] = useState(null);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressCount, setProgressCount] = useState({ categorias: 0, insumos: 0, embalagens: 0, preparos: 0, produtos: 0 });
  // Redesenho de ativação: id do 1º produto-exemplo criado pelo Kit. É o destino
  // do CTA primário do modal de sucesso ("Ver meu primeiro produto") — leva o
  // usuário direto ao EntityCreateModal de edição, onde o Resumo de Custos
  // (CMV/Margem/Lucro) já renderiza = "aha moment". null → fallback gracioso.
  const [firstProdutoId, setFirstProdutoId] = useState(null);

  // F1-J1-01: usuário chegou no Kit de Início → o WelcomeTour ficou para trás.
  // Limpamos a chave de passo salvo (qualquer user_id) para garantir que uma
  // próxima abertura do tour comece do zero. Não bloqueante.
  useEffect(() => {
    (async () => {
      try {
        const keys = await AsyncStorage.getAllKeys();
        const stepKeys = keys.filter(k => k.startsWith(WELCOMETOUR_STEP_KEY_PREFIX));
        if (stepKeys.length > 0) {
          await AsyncStorage.multiRemove(stepKeys);
        }
      } catch (e) {
        console.error('[KitInicio.clearWelcomeTourStep]', e);
      }
    })();
  }, []);

  async function navegarAposKit() {
    // Sessão 28.32: feedback visual imediato + reset SEMPRE pra MainTabs
    // quando user escolheu "Começar do zero" fora do setup. Antes:
    // navigation.goBack() podia voltar pra Mais menu (parecendo que nada
    // aconteceu) → usuário reportou "não funcionou".
    setLoading(true);
    try {
      await AsyncStorage.setItem('onboarding_done', 'true');
      if (selected) {
        try {
          await AsyncStorage.setItem('segmento_negocio', selected);
        } catch (e) {
          console.error('[KitInicio.persistSegmento]', e);
        }
      }
      if (isSetup) {
        // Primeiro acesso: vai para a Home, cujo passo principal é montar o
        // primeiro produto. Antes ia para a tela "Configure seu app" com o
        // Financeiro obrigatório na frente, e quem saía do Kit parava ali.
        navigation.dispatch(
          CommonActions.reset({ index: 0, routes: [{ name: 'MainTabs', params: { initialTab: 'Início' } }] })
        );
      } else {
        // Para "Outro / Começar do zero" + conta existente: reseta SEMPRE pro
        // MainTabs/Painel Geral. Fluxo claro: usuário escolheu começar fresh,
        // mostra a tela principal vazia com call-to-action pra cadastrar.
        navigation.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [{ name: 'MainTabs', params: { initialTab: 'Início' } }],
          })
        );
      }
    } catch (e) {
      console.error('[KitInicio.navegarAposKit]', e);
      // F1-J1-02 (P0): fallback de erro também precisa garantir stack limpo.
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        })
      );
    }
  }

  // No primeiro acesso o Kit é tela do RootStack (sem menu de abas acima):
  // getParent() é undefined e os botões do sucesso caíam todos em
  // navegarAposKit → Financeiro. Aqui abre o app já na aba/tela pedida.
  async function abrirNoApp(tab, tabState) {
    try { await AsyncStorage.setItem('onboarding_done', 'true'); } catch (_) {}
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { initialTab: tab }, state: { index: 0, routes: [{ name: tab, ...(tabState ? { state: tabState } : {}) }] } }],
      })
    );
  }

  // Redesenho de ativação: navega até a aba Insumos (CTA secundário do sucesso).
  // KitInicio é pushed sobre RootStack → precisa subir 2 níveis pra alcançar o
  // Tab navigator (mesmo padrão que o CTA original usava).
  function irParaInsumos() {
    try {
      const parent = navigation.getParent();
      const tabNav = parent?.getParent?.() || parent;
      if (tabNav) tabNav.navigate('Insumos');
      else abrirNoApp('Insumos');
    } catch { navegarAposKit(); }
  }

  // Redesenho de ativação: abre o 1º produto-exemplo do Kit direto no
  // EntityCreateModal de edição (param `openProductEdit`, mesmo deep-link de
  // Relatórios/BCG) — é onde o Resumo de Custos (CMV/Margem/Lucro) aparece, o
  // "aha moment". Fallback gracioso: sem produto criado, abre a criação de
  // produto (openNovoProduto) pra não deixar o usuário num beco sem saída.
  function abrirPrimeiroProduto() {
    try {
      const parent = navigation.getParent();
      const tabNav = parent?.getParent?.() || parent;
      if (!tabNav) {
        abrirNoApp('Produtos', {
          index: 0,
          routes: [{ name: 'ProdutosList', params: firstProdutoId ? { openProductEdit: firstProdutoId } : { openNovoProduto: true } }],
        });
        return;
      }
      if (firstProdutoId) {
        tabNav.navigate('Produtos', { screen: 'ProdutosList', params: { openProductEdit: firstProdutoId } });
      } else {
        tabNav.navigate('Produtos', { screen: 'ProdutosList', params: { openNovoProduto: true } });
      }
    } catch { navegarAposKit(); }
  }

  // Sessão 28.34: helper de wipe extraído pra reutilizar em "Começar do zero".
  // Mesma sequência de fases FK-safe que executarKit usa.
  async function wipeAllData() {
    setLoading(true);
    setProgressStep('limpando');
    setProgressMsg('Apagando dados...');
    try {
      const { data: authData, error: authErr } = await supabase.auth.getUser();
      if (authErr) throw new Error('Erro de autenticação: ' + authErr.message);
      const userId = authData?.user?.id;
      if (!userId) throw new Error('Usuário não autenticado');

      // Audit A11: antes o `{ error }` nem era lido e exceções eram engolidas —
      // "Apagar tudo" podia terminar parcial e o kit era aplicado por cima.
      const falhas = [];
      const collectErrors = async (tables) => {
        await Promise.all(tables.map(async t => {
          try {
            const { error } = await supabase.from(t).delete().eq('user_id', userId);
            if (error) falhas.push(`${t}: ${error.message}`);
          } catch (e) { falhas.push(`${t}: ${e?.message || e}`); }
        }));
      };
      // Fase 1: junctions (sem deps)
      await collectErrors([
        'produto_ingredientes', 'produto_preparos', 'produto_embalagens',
        'preparo_ingredientes', 'delivery_combo_itens', 'delivery_produto_itens',
        'produto_preco_delivery', 'historico_precos',
      ]);
      // Fase 2: entidades principais
      await collectErrors([
        'delivery_combos', 'delivery_produtos', 'delivery_adicionais',
        'delivery_config', 'produtos', 'preparos', 'embalagens',
      ]);
      // Fase 3: materias_primas (FK alvo de outras tabelas)
      const { error: mpErr } = await supabase.from('materias_primas').delete().eq('user_id', userId);
      if (mpErr) throw new Error('Erro ao apagar ingredientes: ' + mpErr.message);
      // Fase 4: categorias
      await collectErrors([
        'categorias_produtos', 'categorias_preparos',
        'categorias_embalagens', 'categorias_insumos',
      ]);
      if (falhas.length > 0) {
        throw new Error('Alguns dados não foram apagados: ' + falhas.join('; '));
      }
      // Limpa cache do wrapper pra outras telas relerem
      try {
        const { clearQueryCache } = await import('../database/supabaseDb');
        clearQueryCache?.();
      } catch {}
    } finally {
      setProgressStep(null);
      setLoading(false);
    }
  }

  async function aplicarKit() {
    if (!selected) return;

    if (selected === 'outro') {
      // Sessão 28.34: "Começar do zero" agora APAGA insumos/preparos/produtos/
      // embalagens/categorias e mantém só o financeiro. Antes apenas navegava
      // sem fazer nada → user reportou "não funciona".
      // Setup (primeiro uso): banco já está vazio, só navega.
      if (isSetup) {
        navegarAposKit();
        return;
      }
      // Só leitura: apagar também é escrita (o servidor recusaria no meio e a
      // conta ficaria pela metade). Avisa antes de qualquer confirmação.
      if (!exigirEscrita()) return;
      const msgOutro = 'Começar do zero vai APAGAR todos os ingredientes, receitas base, produtos, embalagens e categorias atuais. Os dados financeiros (lucro, custos fixos, faturamento) serão MANTIDOS. Esta ação não pode ser desfeita. Deseja continuar?';
      const exec = async () => {
        try {
          await wipeAllData();
          navegarAposKit();
        } catch (e) {
          console.error('[KitInicio.outroFromZero]', e);
          const msgErro = 'Não foi possível apagar tudo agora. Verifique sua conexão e tente de novo. Se o problema continuar, fale com o suporte.';
          if (Platform.OS === 'web') {
            window.alert(msgErro);
          } else {
            Alert.alert('Não deu para apagar', msgErro);
          }
        }
      };
      // AUDITORIA: ação destrutiva irreversível → dupla confirmação.
      // Web: confirma + exige digitar "APAGAR". Nativo: confirmação em 2 etapas.
      if (Platform.OS === 'web') {
        if (!window.confirm(msgOutro)) return;
        const t = (window.prompt('Para confirmar a exclusão DEFINITIVA, digite APAGAR (em maiúsculas):') || '').trim().toUpperCase();
        if (t !== 'APAGAR') { window.alert('Confirmação não confere. Nada foi apagado.'); return; }
        await exec();
      } else {
        Alert.alert('Começar do zero', msgOutro, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Continuar', style: 'destructive', onPress: () => {
            Alert.alert('Tem certeza?', 'A exclusão é DEFINITIVA e não pode ser desfeita.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Apagar tudo', style: 'destructive', onPress: exec },
            ]);
          } },
        ]);
      }
      return;
    }

    // Só leitura (fim do teste / pagamento vencido): aplicar o kit CRIA dados
    // (grava direto via supabase.from, sem passar pela trava do supabaseDb).
    // "Começar do zero" acima também checa antes de apagar.
    if (!exigirEscrita()) return;

    // Sessão 28.16: UX simplificada — checkbox `sobrescrever` decide o comportamento.
    // Substitui o fluxo confuso de "Adicionar/Substituir tudo" + dupla confirmação.
    // Setup (primeiro uso) sempre adiciona — banco vazio.
    if (isSetup) {
      await executarKit(false);
      return;
    }

    if (sobrescrever) {
      const msg = 'Sobrescrever vai APAGAR todos os ingredientes, receitas base, produtos, embalagens e categorias atuais antes de aplicar o kit. Esta ação não pode ser desfeita. Deseja continuar?';
      // AUDITORIA: dupla confirmação (web exige digitar APAGAR; nativo em 2 etapas).
      if (Platform.OS === 'web') {
        if (!window.confirm(msg)) return;
        const t = (window.prompt('Para confirmar a exclusão DEFINITIVA, digite APAGAR (em maiúsculas):') || '').trim().toUpperCase();
        if (t !== 'APAGAR') { window.alert('Confirmação não confere. Nada foi apagado.'); return; }
        await executarKit(true);
      } else {
        Alert.alert('Sobrescrever dados', msg, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Continuar', style: 'destructive', onPress: () => {
            Alert.alert('Tem certeza?', 'A exclusão é DEFINITIVA e não pode ser desfeita.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Apagar e aplicar', style: 'destructive', onPress: () => executarKit(true) },
            ]);
          } },
        ]);
      }
      return;
    }

    // Sessão 28.36: confirmação ao aplicar kit MESMO SEM sobrescrever.
    // Antes: kit era aplicado direto se "sobrescrever" estava desmarcado, sem
    // dar pro user uma última chance. Agora pede confirmação explícita.
    const segLabel = segmentoInfo?.label || 'segmento';
    const msgAdd = `Vamos aplicar o kit "${segLabel}" — vai cadastrar ${insumosCount} ingredientes COM PREÇO ZERADO, pra você preencher com o valor do seu fornecedor. Os dados existentes (ingredientes, receitas base, produtos) serão PRESERVADOS. Continuar?`;
    if (Platform.OS === 'web') {
      if (!window.confirm(msgAdd)) return;
      await executarKit(false);
    } else {
      Alert.alert(`Aplicar kit ${segLabel}`, msgAdd, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Aplicar', onPress: () => executarKit(false) },
      ]);
    }
  }

  async function executarKit(resetar) {
    setLoading(true);
    setProgressStep('iniciando');
    setProgressMsg('Verificando autenticação...');
    setProgressCount({ categorias: 0, insumos: 0 });
    setFirstProdutoId(null);
    try {
      const { data: authData, error: authErr } = await supabase.auth.getUser();
      if (authErr) throw new Error('Erro de autenticação: ' + authErr.message);
      const userId = authData?.user?.id;
      if (!userId) throw new Error('Usuário não autenticado');

      // Sessão 28.34: aplica preços de mercado curados ao template antes de inserir.
      // 28.38 BUG FIX: filtra EMBALAGENS dos INSUMOS — antes itens com categoria
      // 'Embalagens', 'Descartáveis' ou 'Limpeza' do template de INSUMOS eram
      // cadastrados na tabela materias_primas (errado, devem estar em embalagens).
      // User reportou "tem embalagens dentro de Insumos". As embalagens reais
      // já vêm de EMBALAGENS_POR_SEGMENTO num passo separado mais abaixo.
      // Preço de mercado não entra mais (2026-10-13, ver Step 3): o kit grava 0.
      const _todosTemplateInsumos = INSUMOS_POR_SEGMENTO[selected] || [];
      const CATEGORIAS_NAO_INSUMO = new Set(['Embalagens', 'Descartáveis', 'Limpeza']);
      const insumosTemplate = _todosTemplateInsumos.filter(i => !CATEGORIAS_NAO_INSUMO.has(i.categoria));
      const categoriasTemplate = (CATEGORIAS_POR_SEGMENTO[selected] || [])
        .filter(c => !CATEGORIAS_NAO_INSUMO.has(c));

      // Step 1: Clean existing data — sequential in FK-safe order
      // Sessão 28.9 (revisão Kit): erros das fases agora são LOGADOS em vez de
      // engolidos silenciosamente. Antes, qualquer falha de RLS/FK quebrava o
      // kit sem feedback. Agora aparecem no console pra debug se necessário.
      if (resetar) {
        setProgressStep('limpando');
        setProgressMsg('Limpando dados anteriores...');
        const collectErrors = async (phaseName, tables) => {
          const errs = [];
          await Promise.all(tables.map(async t => {
            try {
              const { error } = await supabase.from(t).delete().eq('user_id', userId);
              if (error) errs.push({ table: t, msg: error.message, code: error.code });
            } catch (e) {
              errs.push({ table: t, msg: e?.message || String(e) });
            }
          }));
          if (errs.length > 0) console.warn(`[KitInicio.${phaseName}] erros não-fatais:`, errs);
        };

        // Phase 1: Junction tables (no dependencies)
        await collectErrors('phase1_junctions', [
          'produto_ingredientes', 'produto_preparos', 'produto_embalagens',
          'preparo_ingredientes', 'delivery_combo_itens', 'delivery_produto_itens',
        ]);

        // Phase 2: Main entity tables
        await collectErrors('phase2_entities', [
          'delivery_combos', 'delivery_produtos', 'delivery_adicionais',
          'delivery_config', 'produtos', 'preparos', 'embalagens',
        ]);

        // Phase 3: materias_primas (FK alvo de preparo_ingredientes e produto_ingredientes)
        const { error: mpErr } = await supabase.from('materias_primas').delete().eq('user_id', userId);
        if (mpErr) {
          console.error('[KitInicio.phase3_materias_primas] erro CRÍTICO:', mpErr);
          throw new Error('Erro ao limpar ingredientes antes do reset: ' + mpErr.message);
        }

        // Phase 4: Category tables (materias_primas FK liberada)
        await collectErrors('phase4_categorias', [
          'categorias_produtos', 'categorias_preparos',
          'categorias_embalagens', 'categorias_insumos',
        ]);
      }

      // Step 2: Insert categories and build name→id map
      setProgressStep('categorias');
      setProgressMsg(`Cadastrando ${categoriasTemplate.length} categorias...`);
      const catMap = {};
      if (categoriasTemplate.length > 0) {
        const catRows = categoriasTemplate.map(nome => ({
          user_id: userId,
          nome,
          icone: '',
        }));
        const { data: catData, error: catErr } = await supabase
          .from('categorias_insumos')
          .insert(catRows)
          .select('id, nome');
        if (catErr) {
          console.error('[KitInicio.step2_categorias] erro:', catErr, 'rows:', catRows.length);
          throw new Error('Erro ao cadastrar categorias: ' + catErr.message);
        }
        (catData || []).forEach(cat => { catMap[cat.nome] = cat.id; });
        setProgressCount(p => ({ ...p, categorias: catData?.length || 0 }));
        if (typeof __DEV__ !== 'undefined' && __DEV__) console.log(`[KitInicio] ${catData?.length || 0} categorias cadastradas`);
      }

      // Step 3: Insert insumos with correct category mapping
      setProgressStep('insumos');
      setProgressMsg(`Cadastrando ${insumosTemplate.length} ingredientes...`);
      let criados = 0;
      // APP-52 — total geral de itens preservados (insumos + embalagens + preparos + produtos)
      let totalPulados = 0;
      if (insumosTemplate.length > 0) {
        // APP-52: dedup. Quando aplicando kit ADICIONAL (sem reset), não duplicar
        // insumos que já existem. Compara por nome (case-insensitive, trim).
        let existentesNomes = new Set();
        if (!resetar) {
          try {
            const { data: existentes } = await supabase
              .from('materias_primas')
              .select('nome')
              .eq('user_id', userId);
            (existentes || []).forEach(r => {
              if (r?.nome) existentesNomes.add(String(r.nome).trim().toLowerCase());
            });
          } catch (_) { /* defensivo */ }
        }
        const firstCatId = Object.values(catMap)[0] || null;
        const insumoRowsRaw = insumosTemplate.map(insumo => {
          // D-27/D-28: se template tem FC = 1 mas há referência conhecida (TACO), usa a referência
          let qtBruta = insumo.quantidade_bruta;
          let qtLiquida = insumo.quantidade_liquida;
          const fcTemplate = calcFatorCorrecao(qtBruta, qtLiquida);
          if (Math.abs(fcTemplate - 1) < 0.01) {
            // Template não tem perda — checa se tem referência TACO
            const fcRef = getFatorCorrecaoReferencia(insumo.nome);
            if (fcRef > 1.05) {
              // Aplica FC de referência ajustando quantidade líquida
              qtLiquida = estimarQuantidadeLiquida(qtBruta, insumo.nome);
            }
          }
          const fc = calcFatorCorrecao(qtBruta, qtLiquida);
          // 2026-10-13 — O kit NÃO preenche mais preço.
          //
          // Medido em produção antes desta mudança: 13 das 25 contas com
          // ingredientes tinham usado o kit, e 991 dos 2.626 ingredientes do
          // produto inteiro (38 %) ainda estavam com o preço de tabela que ele
          // chutou. SETE contas estavam 100 % estimadas — ficha técnica, custo,
          // margem e preço sugerido inteiros em cima de média de varejo.
          //
          // O badge "valor estimado" não estava convencendo ninguém a corrigir,
          // e o app preenchido parece PRONTO: é pior que vazio, porque não pede
          // conserto. O que o kit economiza de verdade é a digitação do catálogo
          // (nomes, unidades, fator de correção, categorias, embalagens) — isso
          // fica. O preço sai e passa a ser responsabilidade do dono, cobrado
          // pelo PrecosZeradosBanner, que já conta valor_pago = 0.
          //
          // `precosReferencia.js` e `marketPrices.js` continuam no repositório;
          // quem lê é a tela de sugestão de preço, não mais o cadastro.
          const valorFinal = 0;
          const pb = 0;
          return {
            user_id: userId,
            nome: insumo.nome,
            // Sem marcador: a linha nasce com preço 0 de verdade, e o estado
            // "falta preço" é legível do próprio valor_pago. MARCA_VALOR_ESTIMADO
            // segue reconhecida na leitura por causa das 991 linhas antigas.
            marca: '',
            categoria_id: (insumo.categoria && catMap[insumo.categoria]) || firstCatId,
            quantidade_bruta: qtBruta,
            quantidade_liquida: qtLiquida,
            fator_correcao: fc,
            unidade_medida: insumo.unidade_medida,
            valor_pago: valorFinal,
            preco_por_kg: pb,
          };
        });
        // APP-52: filtra duplicados antes do INSERT
        const insumoRows = insumoRowsRaw.filter(r => !existentesNomes.has(String(r.nome).trim().toLowerCase()));
        const pulados = insumoRowsRaw.length - insumoRows.length;
        totalPulados += pulados;
        if (pulados > 0) {
          if (typeof __DEV__ !== 'undefined' && __DEV__) console.log(`[KitInicio] ${pulados} insumos já existiam — não duplicados (APP-52)`);
        }
        if (insumoRows.length > 0) {
          const { data: insData, error: insErr } = await supabase
            .from('materias_primas')
            .insert(insumoRows)
            .select('id');
          if (insErr) {
            console.error('[KitInicio.step3_insumos] erro:', insErr, 'rows:', insumoRows.length);
            throw new Error('Erro ao cadastrar ingredientes: ' + insErr.message);
          }
          criados = insData?.length || 0;
        }
        setProgressCount(p => ({ ...p, insumos: criados }));
        if (typeof __DEV__ !== 'undefined' && __DEV__) console.log(`[KitInicio] ${criados} insumos cadastrados (${pulados} pulados por já existirem)`);
      }

      // Build map: nome insumo → id (pra usar nos preparos depois)
      // Re-busca após insert pra garantir que pegamos os ids
      const insumosMap = {};
      const precoPorKgInsumo = {}; // preço GRAVADO (0 nos novos; real nos que já existiam)
      try {
        const { data: insumosCadastrados } = await supabase
          .from('materias_primas').select('id, nome, preco_por_kg').eq('user_id', userId);
        (insumosCadastrados || []).forEach(i => { insumosMap[i.nome] = i.id; precoPorKgInsumo[i.nome] = safeNum(i.preco_por_kg); });
      } catch (e) { console.warn('[KitInicio] falha ao buscar insumos cadastrados:', e); }

      // ===== Step 4: Embalagens =====
      const embalagensTemplate = EMBALAGENS_POR_SEGMENTO[selected] || [];
      const catEmbTemplate = CATEGORIAS_EMBALAGENS_POR_SEGMENTO[selected] || [];
      const catEmbMap = {};
      const embalagensMap = {};
      let embsCriadas = 0;
      if (embalagensTemplate.length > 0) {
        setProgressStep('embalagens');
        setProgressMsg(`Cadastrando ${embalagensTemplate.length} embalagens...`);

        // 4a — categorias de embalagens
        if (catEmbTemplate.length > 0) {
          const catEmbRows = catEmbTemplate.map(nome => ({ user_id: userId, nome, icone: '' }));
          const { data: catEmbData, error: catEmbErr } = await supabase
            .from('categorias_embalagens').insert(catEmbRows).select('id, nome');
          if (catEmbErr) console.warn('[KitInicio.embalagens.categorias]', catEmbErr);
          (catEmbData || []).forEach(c => { catEmbMap[c.nome] = c.id; });
        }

        // 4b — embalagens
        const embRows = embalagensTemplate.map(emb => ({
          user_id: userId,
          nome: emb.nome,
          marca: emb.marca || '',
          categoria_id: catEmbMap[emb.categoria] || Object.values(catEmbMap)[0] || null,
          quantidade: emb.quantidade,
          unidade_medida: emb.unidade_medida,
          preco_embalagem: emb.preco_embalagem,
          preco_unitario: emb.preco_unitario,
        }));
        const { data: embData, error: embErr } = await supabase
          .from('embalagens').insert(embRows).select('id, nome');
        if (embErr) {
          console.error('[KitInicio.step4_embalagens] erro:', embErr);
          throw new Error('Erro ao cadastrar embalagens: ' + embErr.message);
        }
        (embData || []).forEach(e => { embalagensMap[e.nome] = e.id; });
        embsCriadas = embData?.length || 0;
        setProgressCount(p => ({ ...p, embalagens: embsCriadas }));
        if (typeof __DEV__ !== 'undefined' && __DEV__) console.log(`[KitInicio] ${embsCriadas} embalagens cadastradas`);
      }

      // ===== Step 5: Preparos =====
      const preparosTemplate = PREPAROS_POR_SEGMENTO[selected] || [];
      const catPrepTemplate = CATEGORIAS_PREPAROS_POR_SEGMENTO[selected] || [];
      const catPrepMap = {};
      const preparosMap = {};
      let prepsCriados = 0;
      if (preparosTemplate.length > 0) {
        setProgressStep('preparos');
        setProgressMsg(`Cadastrando ${preparosTemplate.length} receitas base...`);

        // 5a — categorias de preparos
        if (catPrepTemplate.length > 0) {
          const catPrepRows = catPrepTemplate.map(nome => ({ user_id: userId, nome, icone: '' }));
          const { data: catPrepData, error: catPrepErr } = await supabase
            .from('categorias_preparos').insert(catPrepRows).select('id, nome');
          if (catPrepErr) console.warn('[KitInicio.preparos.categorias]', catPrepErr);
          (catPrepData || []).forEach(c => { catPrepMap[c.nome] = c.id; });
        }

        // 5b — preparos (um por um pra coletar id e inserir ingredientes em sequência)
        for (const prep of preparosTemplate) {
          // Calcular custo total do preparo somando custo dos ingredientes
          let custoTotalPrep = 0;
          const ingsValidos = [];
          for (const ing of prep.ingredientes) {
            const insumoId = insumosMap[ing.nome_insumo];
            if (!insumoId) {
              console.warn(`[KitInicio.preparos] insumo "${ing.nome_insumo}" não encontrado, pulando`);
              continue;
            }
            // Preço do insumo como ficou GRAVADO — não o do template. Antes o
            // custo saía do preço de mercado do template (com escala errada),
            // enquanto o insumo nascia com preço 0: receita com custo fantasma.
            const precoPorKg = precoPorKgInsumo[ing.nome_insumo] || 0;
            // Custo do uso: ing em g/ml/un × preco_por_kg/1000 (ou × preco_por_un se ehUnidade)
            const u = String(ing.unidade || 'g').toLowerCase();
            const ehUn = u === 'un' || u.includes('unid');
            const custoUso = ehUn ? (precoPorKg * ing.quantidade) : (precoPorKg / 1000) * ing.quantidade;
            custoTotalPrep += custoUso;
            ingsValidos.push({ ...ing, insumoId, custoUso });
          }
          const custoPorKg = calcCustoPorKgPreparo(custoTotalPrep, prep.rendimento_total, prep.unidade_medida);

          const prepRow = {
            user_id: userId,
            nome: prep.nome,
            categoria_id: catPrepMap[prep.categoria] || null,
            rendimento_total: prep.rendimento_total,
            unidade_medida: prep.unidade_medida,
            custo_total: custoTotalPrep,
            custo_por_kg: custoPorKg,
            modo_preparo: '',
            observacoes: '',
            validade_dias: 0,
          };
          const { data: prepData, error: prepErr } = await supabase
            .from('preparos').insert(prepRow).select('id').single();
          if (prepErr) {
            console.error('[KitInicio.step5_preparos] erro:', prepErr, 'preparo:', prep.nome);
            continue;
          }
          preparosMap[prep.nome] = prepData.id;
          prepsCriados++;

          // 5c — ingredientes do preparo (FK exige user_id)
          if (ingsValidos.length > 0) {
            const ingRows = ingsValidos.map(ing => ({
              user_id: userId,
              preparo_id: prepData.id,
              materia_prima_id: ing.insumoId,
              quantidade_utilizada: ing.quantidade,
              custo: ing.custoUso,
            }));
            const { error: ingErr } = await supabase.from('preparo_ingredientes').insert(ingRows);
            if (ingErr) console.warn(`[KitInicio.preparos.ingredientes] preparo "${prep.nome}":`, ingErr);
          }
        }
        setProgressCount(p => ({ ...p, preparos: prepsCriados }));
        if (typeof __DEV__ !== 'undefined' && __DEV__) console.log(`[KitInicio] ${prepsCriados} preparos cadastrados`);
      }

      // ===== Step 6: Produtos =====
      // Planos: cap em MAX_PRODUTOS_KIT pra não estourar o limite do plano Grátis.
      const produtosTemplate = (PRODUTOS_POR_SEGMENTO[selected] || []).slice(0, MAX_PRODUTOS_KIT);
      const catProdTemplate = CATEGORIAS_PRODUTOS_POR_SEGMENTO[selected] || [];
      const catProdMap = {};
      let prodsCriados = 0;
      if (produtosTemplate.length > 0) {
        setProgressStep('produtos');
        setProgressMsg(`Cadastrando ${produtosTemplate.length} produtos...`);

        // 6a — categorias de produtos
        if (catProdTemplate.length > 0) {
          const catProdRows = catProdTemplate.map(nome => ({ user_id: userId, nome, icone: '' }));
          const { data: catProdData, error: catProdErr } = await supabase
            .from('categorias_produtos').insert(catProdRows).select('id, nome');
          if (catProdErr) console.warn('[KitInicio.produtos.categorias]', catProdErr);
          (catProdData || []).forEach(c => { catProdMap[c.nome] = c.id; });
        }

        // 6b — produtos (um por um pra inserir ingredientes/preparos/embalagens em sequência)
        for (const prod of produtosTemplate) {
          // ⚠️ Sessão 28.9 fix: temp_*/tempo_* SÃO TEXT no schema, não REAL.
          // Enviar 0 (number) causa erro de tipo no PG. Enviar string vazia.
          const prodRow = {
            user_id: userId,
            nome: prod.nome,
            categoria_id: catProdMap[prod.categoria] || null,
            rendimento_total: prod.rendimento_total,
            unidade_rendimento: prod.unidade_rendimento,
            rendimento_unidades: prod.rendimento_unidades,
            tempo_preparo: 0,
            preco_venda: prod.preco_venda,
            margem_lucro_produto: 0,
            validade_dias: 0,
            temp_congelado: '', tempo_congelado: '',
            temp_refrigerado: '', tempo_refrigerado: '',
            temp_ambiente: '', tempo_ambiente: '',
            modo_preparo: '',
            observacoes: 'Exemplo do Kit de Início — ajuste conforme sua receita.',
          };
          const { data: prodData, error: prodErr } = await supabase
            .from('produtos').insert(prodRow).select('id').single();
          if (prodErr) {
            console.error('[KitInicio.step6_produtos] erro:', prodErr, 'produto:', prod.nome);
            continue;
          }
          prodsCriados++;
          // Redesenho de ativação: guarda o 1º produto criado como destino do CTA
          // de sucesso ("Ver meu primeiro produto").
          if (prodsCriados === 1) setFirstProdutoId(prodData.id);

          // ⚠️ Sessão 28.9 fix: junction tables EXIGEM user_id (NOT NULL + RLS).
          // Sem isso, INSERTs falham silenciosamente (RLS recusa).
          for (const ing of (prod.ingredientes || [])) {
            const insId = insumosMap[ing.nome_insumo];
            if (!insId) { console.warn(`[KitInicio.produtos] insumo "${ing.nome_insumo}" não achado pra produto "${prod.nome}"`); continue; }
            const { error: piErr } = await supabase.from('produto_ingredientes').insert({
              user_id: userId, produto_id: prodData.id, materia_prima_id: insId, quantidade_utilizada: ing.quantidade,
            });
            if (piErr) console.warn(`[KitInicio.produto_ingredientes]`, piErr);
          }
          // preparos do produto
          for (const pp of (prod.preparos || [])) {
            const prepId = preparosMap[pp.nome_preparo];
            if (!prepId) { console.warn(`[KitInicio.produtos] preparo "${pp.nome_preparo}" não achado pra produto "${prod.nome}"`); continue; }
            const { error: ppErr } = await supabase.from('produto_preparos').insert({
              user_id: userId, produto_id: prodData.id, preparo_id: prepId, quantidade_utilizada: pp.quantidade,
            });
            if (ppErr) console.warn(`[KitInicio.produto_preparos]`, ppErr);
          }
          // embalagens do produto
          for (const pe of (prod.embalagens || [])) {
            const embId = embalagensMap[pe.nome_embalagem];
            if (!embId) { console.warn(`[KitInicio.produtos] embalagem "${pe.nome_embalagem}" não achada pra produto "${prod.nome}"`); continue; }
            const { error: peErr } = await supabase.from('produto_embalagens').insert({
              user_id: userId, produto_id: prodData.id, embalagem_id: embId, quantidade_utilizada: pe.quantidade,
            });
            if (peErr) console.warn(`[KitInicio.produto_embalagens]`, peErr);
          }
        }
        setProgressCount(p => ({ ...p, produtos: prodsCriados }));
        if (typeof __DEV__ !== 'undefined' && __DEV__) console.log(`[KitInicio] ${prodsCriados} produtos cadastrados`);
      }

      // Sessão 28.9 — invalidar cache do wrapper supabaseDb pra que outras telas
      // (Materias Primas, Home, etc.) leiam os dados frescos. Sem isso, podia
      // demorar até 2s pra dados aparecerem na UI por causa do TTL do cache.
      setProgressStep('finalizando');
      setProgressMsg('Atualizando o app...');
      try { clearQueryCache(); } catch (e) { /* defensivo */ }
      // Custo das receitas base pela fórmula canônica (unidade do INSUMO, sub-receitas,
      // embalagens) — o cálculo inline acima usa a unidade do template.
      if (prepsCriados > 0) {
        try {
          const { sincronizarCustosPreparos } = await import('../services/cascadeRecalc');
          await sincronizarCustosPreparos(await getDatabase());
        } catch (e) { console.warn('[KitInicio.sincronizarCustos]', e); }
      }

      setProgressStep('sucesso');
      const partes = [];
      if (criados > 0)        partes.push(`${criados} ingrediente${criados === 1 ? '' : 's'}`);
      if (embsCriadas > 0)    partes.push(`${embsCriadas} embalagen${embsCriadas === 1 ? 'm' : 's'}`);
      if (prepsCriados > 0)   partes.push(`${prepsCriados} ${prepsCriados === 1 ? 'receita base' : 'receitas base'}`);
      if (prodsCriados > 0)   partes.push(`${prodsCriados} produto${prodsCriados === 1 ? '' : 's'}`);
      // APP-52 — informa quantos itens foram preservados (multi-kit sem sobrescrever)
      let msgFinal = `Pronto! ${partes.join(', ')}.`;
      if (!resetar && totalPulados > 0) {
        msgFinal += ` ${totalPulados} ite${totalPulados === 1 ? 'm' : 'ns'} já existiam e foram preservados.`;
      }
      setProgressMsg(msgFinal);
      setDone(true);
      setLoading(false);
      // Sessão 28.9 — NÃO auto-fecha. User precisa LER o aviso de "atualize preços"
      // e clicar pra continuar (botão dispara navegação pra Insumos).
    } catch (e) {
      setLoading(false);
      setProgressStep(null);
      // Audit P1: log técnico no console + mensagem amigável (sem expor stack/SQL).
      console.error('[KitInicio.executarKit]', e);
      const errMsg = 'Não foi possível aplicar o kit. Verifique sua conexão e tente novamente. Se o problema continuar, fale com o suporte.';
      if (Platform.OS === 'web') {
        window.alert(errMsg);
      } else {
        Alert.alert('Erro', errMsg);
      }
    }
  }

  const segmentoInfo = selected ? SEGMENTOS.find(s => s.key === selected) : null;
  const insumosCount = selected ? (INSUMOS_POR_SEGMENTO[selected]?.length || 0) : 0;
  const categoriasCount = selected ? (CATEGORIAS_POR_SEGMENTO[selected]?.length || 0) : 0;
  // Planos: preview reflete o cap real de produtos criados (MAX_PRODUTOS_KIT).
  const produtosKit = selected ? (PRODUTOS_POR_SEGMENTO[selected] || []).slice(0, MAX_PRODUTOS_KIT) : [];
  const avisoApagar = avisoApagarKit({ isSetup, selected, sobrescrever });

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Sessão 28.50: "Voltar para Configurações" padrão das outras telas
            quando NÃO está em fluxo de setup inicial (where temos o backBtn próprio). */}
        {!isSetup && <BackToSettings navigation={navigation} />}

        {/* Botão Voltar do setup inicial */}
        {isSetup && (
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.replace('ProfileSetup')}
            activeOpacity={0.7}
          >
            <Feather name="arrow-left" size={18} color={colors.primary} />
            <Text style={styles.backBtnText}>Voltar</Text>
          </TouchableOpacity>
        )}

        {/* Sessão 28.9 — Header limpo, alinhado com padrão dos modais (icon circle + título à esquerda) */}
        <View style={styles.pageHeader}>
          <View style={styles.pageHeaderIcon}>
            <Feather name="zap" size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.pageHeaderTitle}>Kit de Início Rápido</Text>
            <Text style={styles.pageHeaderDesc}>
              {isSetup
                ? 'Escolha seu segmento pra já começar com ingredientes, embalagens e produtos de exemplo.'
                : 'Escolha seu segmento. Cadastramos ingredientes, embalagens, receitas base e produtos de exemplo pra você.'}
            </Text>
          </View>
        </View>

        {/* Aviso de exclusão só quando a ação escolhida apaga de verdade
            ("Começar do zero" ou "Sobrescrever" marcado). Sem sobrescrever o
            kit só adiciona — o aviso antigo dizia que sempre apagava. */}
        {avisoApagar ? (
          <View style={styles.warningCard}>
            <Feather name="alert-triangle" size={16} color={colors.warning} />
            <Text style={styles.warningText}>{avisoApagar}</Text>
          </View>
        ) : null}

        {/* Opt-in: no setup inicial, "começar do zero" é o caminho padrão. O kit
            virou opcional — quem quiser começar com o app vazio pula direto aqui,
            sem precisar selecionar nenhum segmento. */}
        {isSetup && (
          <TouchableOpacity
            style={styles.skipKitBtn}
            onPress={navegarAposKit}
            disabled={loading}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Começar com o app vazio, sem o kit de início"
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.skipKitTitle}>Começar com o app vazio</Text>
              <Text style={styles.skipKitDesc}>
                Cadastre seus próprios ingredientes e produtos do zero. Você pode carregar o kit depois em Configurações.
              </Text>
            </View>
            <Feather name="arrow-right" size={18} color={colors.primary} />
          </TouchableOpacity>
        )}

        {/* Segmentos Grid — visual limpo, ícones Feather padronizados */}
        <Text style={styles.sectionLabel}>Segmento do seu negócio</Text>
        <View style={styles.grid}>
          {SEGMENTOS.map(seg => {
            const iconDef = SEGMENT_ICONS[seg.key];
            const isSelected = selected === seg.key;
            const IconComp = iconDef.set === 'material' ? MaterialCommunityIcons : Feather;
            const hasFullKit = !!(PRODUTOS_POR_SEGMENTO[seg.key] && PRODUTOS_POR_SEGMENTO[seg.key].length > 0);

            return (
              <TouchableOpacity
                key={seg.key}
                style={[styles.segCard, isSelected && styles.segCardSelected]}
                onPress={() => setSelected(seg.key)}
                activeOpacity={0.7}
              >
                <View style={[styles.segIconCircle, isSelected && styles.segIconCircleSelected]}>
                  <IconComp name={iconDef.name} size={20} color={isSelected ? '#fff' : colors.primary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.segLabel, isSelected && styles.segLabelSelected]} numberOfLines={1}>{seg.label}</Text>
                  <Text style={styles.segDesc} numberOfLines={2}>{seg.desc}</Text>
                  {hasFullKit && (
                    <View style={styles.segBadgeFull}>
                      <Feather name="check" size={9} color="#fff" />
                      <Text style={styles.segBadgeFullText}>Kit completo</Text>
                    </View>
                  )}
                </View>
                {isSelected && (
                  <View style={styles.segCheckCircle}>
                    <Feather name="check" size={12} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Preview do que será cadastrado */}
        {selected && selected !== 'outro' && (
          <View style={styles.previewCard}>
            <Text style={styles.previewTitle}>O que será cadastrado</Text>
            <View style={styles.previewRow}>
              <View style={styles.previewItem}>
                <Text style={styles.previewNumber}>{categoriasCount}</Text>
                <Text style={styles.previewLabel}>Categorias</Text>
              </View>
              <View style={styles.previewItem}>
                <Text style={styles.previewNumber}>{insumosCount}</Text>
                <Text style={styles.previewLabel}>Ingredientes</Text>
              </View>
              {(EMBALAGENS_POR_SEGMENTO[selected] || []).length > 0 && (
                <View style={styles.previewItem}>
                  <Text style={styles.previewNumber}>{(EMBALAGENS_POR_SEGMENTO[selected] || []).length}</Text>
                  <Text style={styles.previewLabel}>Embalagens</Text>
                </View>
              )}
              {(PREPAROS_POR_SEGMENTO[selected] || []).length > 0 && (
                <View style={styles.previewItem}>
                  <Text style={styles.previewNumber}>{(PREPAROS_POR_SEGMENTO[selected] || []).length}</Text>
                  <Text style={styles.previewLabel}>Receitas base</Text>
                </View>
              )}
              {produtosKit.length > 0 && (
                <View style={styles.previewItem}>
                  <Text style={styles.previewNumber}>{produtosKit.length}</Text>
                  <Text style={styles.previewLabel}>Produtos</Text>
                </View>
              )}
            </View>
            {/* Aviso forte: preços vêm zerados, user precisa atualizar */}
            <View style={styles.precoZeroWarning}>
              <Feather name="alert-triangle" size={14} color="#B45309" />
              <View style={{ flex: 1 }}>
                <Text style={styles.precoZeroTitle}>Atenção: preços vêm em R$ 0,00</Text>
                <Text style={styles.precoZeroDesc}>
                  Você vai precisar abrir cada ingrediente, embalagem e produto e colocar o valor REAL do seu fornecedor pra que custos e margens fiquem corretos. A gente NÃO inventa preços pra você não confiar em valor errado.
                </Text>
              </View>
            </View>

            {/* Amostras de produtos prontos quando há kit completo */}
            {produtosKit.length > 0 && (
              <View style={styles.previewList}>
                <Text style={styles.previewListTitle}>Produtos de exemplo</Text>
                {produtosKit.map((p, i) => (
                  <View key={i} style={styles.previewListItem}>
                    <Text style={styles.previewListName} numberOfLines={1}>{p.nome}</Text>
                    <Text style={styles.previewListPrice}>{formatCurrency(safeNum(p.preco_venda))}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

      </ScrollView>

      {/* Sticky bottom CTA */}
      {selected && (
        <View style={[styles.stickyFooter, { bottom: bottomOffset }]} pointerEvents="box-none">
          {/* Sessão 28.16: checkbox sobrescrever (apenas fora do setup inicial) */}
          {selected !== 'outro' && !isSetup && (
            <TouchableOpacity
              onPress={() => setSobrescrever(s => !s)}
              activeOpacity={0.7}
              style={{
                flexDirection: 'row', alignItems: 'flex-start', gap: 10,
                padding: 12, marginBottom: 10,
                backgroundColor: sobrescrever ? '#FEF2F2' : '#F9FAFB',
                borderWidth: 1.5,
                borderColor: sobrescrever ? '#DC2626' : '#E5E7EB',
                borderRadius: 10,
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: sobrescrever }}
            >
              <View style={{
                width: 22, height: 22, borderRadius: 4,
                borderWidth: 2, borderColor: sobrescrever ? '#DC2626' : '#9CA3AF',
                backgroundColor: sobrescrever ? '#DC2626' : '#fff',
                alignItems: 'center', justifyContent: 'center', marginTop: 2,
              }}>
                {sobrescrever && <Feather name="check" size={14} color="#fff" />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontFamily: fontFamily.bold, color: sobrescrever ? '#991B1B' : '#111827' }}>
                  Sobrescrever dados existentes
                </Text>
                <Text style={{ fontSize: 12, color: sobrescrever ? '#991B1B' : '#6B7280', marginTop: 2 }}>
                  {sobrescrever
                    ? 'APAGA todos os ingredientes, receitas base, produtos, embalagens e categorias antes de aplicar.'
                    : 'O kit será adicionado AOS dados existentes (nada é apagado).'}
                </Text>
              </View>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.aplicarBtn, loading && { opacity: 0.6 }]}
            onPress={aplicarKit}
            disabled={loading}
            accessibilityRole="button"
            accessibilityState={{ disabled: loading, busy: loading }}
            accessibilityLabel={
              loading
                ? 'Aplicando kit, aguarde'
                : selected === 'outro'
                  ? 'Começar do zero'
                  : `Aplicar Kit ${segmentoInfo?.label || ''}`.trim()
            }
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Feather name={selected === 'outro' ? 'arrow-right' : 'download'} size={18} color="#fff" />
                <Text style={styles.aplicarBtnText}>
                  {selected === 'outro' ? 'Começar do zero' : `Aplicar Kit ${segmentoInfo?.label}`}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Sessão 28.9 — Modal de progresso da aplicação do kit */}
      <Modal visible={!!progressStep} transparent animationType="fade" onRequestClose={() => { if (progressStep === 'sucesso') setProgressStep(null); }}>
        <View style={styles.progressOverlay}>
          <View style={styles.progressCard}>
            {progressStep === 'sucesso' ? (
              <>
                <View style={styles.progressIconCircle}>
                  <Feather name="check" size={28} color="#fff" />
                </View>
                <Text style={styles.progressTitle}>Kit aplicado!</Text>
                <Text style={styles.progressMsg}>{progressMsg}</Text>
                <View style={styles.progressStats}>
                  <View style={styles.progressStat}>
                    <Text style={styles.progressStatNum}>{progressCount.insumos}</Text>
                    <Text style={styles.progressStatLabel}>Ingredientes</Text>
                  </View>
                  {progressCount.embalagens > 0 && (
                    <View style={styles.progressStat}>
                      <Text style={styles.progressStatNum}>{progressCount.embalagens}</Text>
                      <Text style={styles.progressStatLabel}>Embalagens</Text>
                    </View>
                  )}
                  {progressCount.preparos > 0 && (
                    <View style={styles.progressStat}>
                      <Text style={styles.progressStatNum}>{progressCount.preparos}</Text>
                      <Text style={styles.progressStatLabel}>Receitas base</Text>
                    </View>
                  )}
                  {progressCount.produtos > 0 && (
                    <View style={styles.progressStat}>
                      <Text style={styles.progressStatNum}>{progressCount.produtos}</Text>
                      <Text style={styles.progressStatLabel}>Produtos</Text>
                    </View>
                  )}
                </View>
                {/* Aviso forte: precisa atualizar preços */}
                <View style={styles.sucessoWarning}>
                  <Feather name="alert-triangle" size={16} color="#B45309" />
                  <Text style={styles.sucessoWarningText}>
                    <Text style={{ fontFamily: fontFamily.bold }}>Próximo passo:</Text>{' '}
                    abra cada ingrediente e cadastre o valor pago real do seu fornecedor. Sem isso, custos e margens vão ficar zerados.
                  </Text>
                </View>

                {/* CTAs explícitos — user TEM que clicar (não auto-fecha).
                    Redesenho de ativação: o CTA primário leva ao 1º produto
                    precificado (Resumo de Custos = aha moment), não mais à
                    manutenção de preços. "Atualizar preços" continua disponível
                    como ação secundária. */}
                <View style={styles.sucessoActionsCol}>
                  <TouchableOpacity
                    style={styles.sucessoBtnPrimaryFull}
                    onPress={() => { setProgressStep(null); abrirPrimeiroProduto(); }}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Ver meu primeiro produto"
                  >
                    <Feather name="eye" size={15} color="#fff" />
                    <Text style={styles.sucessoBtnPrimaryText}>
                      {firstProdutoId ? 'Ver meu primeiro produto' : 'Criar meu primeiro produto'}
                    </Text>
                  </TouchableOpacity>
                  <View style={styles.sucessoActionsRow}>
                    <TouchableOpacity
                      style={styles.sucessoBtnSecondary}
                      onPress={() => { setProgressStep(null); navegarAposKit(); }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.sucessoBtnSecondaryText}>Depois</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.sucessoBtnSecondary}
                      onPress={() => { setProgressStep(null); irParaInsumos(); }}
                      activeOpacity={0.7}
                    >
                      <Feather name="edit-3" size={13} color={colors.textSecondary} />
                      <Text style={styles.sucessoBtnSecondaryText}>Atualizar preços</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            ) : (
              <>
                <ActivityIndicator color={colors.primary} size="large" />
                <Text style={styles.progressTitle}>
                  Aplicando Kit {segmentoInfo?.label || ''}
                </Text>
                <Text style={styles.progressMsg}>{progressMsg}</Text>
                <View style={styles.progressSteps}>
                  {[
                    { key: 'limpando',    label: 'Limpando dados antigos' },
                    { key: 'categorias',  label: 'Cadastrando categorias' },
                    { key: 'insumos',     label: 'Cadastrando ingredientes' },
                    { key: 'embalagens',  label: 'Cadastrando embalagens' },
                    { key: 'preparos',    label: 'Cadastrando receitas base' },
                    { key: 'produtos',    label: 'Cadastrando produtos' },
                    { key: 'finalizando', label: 'Finalizando' },
                  ].map((step) => {
                    const order = ['iniciando','limpando','categorias','insumos','embalagens','preparos','produtos','finalizando','sucesso'];
                    const currentIdx = order.indexOf(progressStep);
                    const stepIdx = order.indexOf(step.key);
                    const isDone = stepIdx < currentIdx;
                    const isActive = stepIdx === currentIdx;
                    return (
                      <View key={step.key} style={styles.progressStepRow}>
                        <View style={[
                          styles.progressStepDot,
                          isDone && styles.progressStepDotDone,
                          isActive && styles.progressStepDotActive,
                        ]}>
                          {isDone ? (
                            <Feather name="check" size={10} color="#fff" />
                          ) : isActive ? (
                            <View style={styles.progressStepInner} />
                          ) : null}
                        </View>
                        <Text style={[
                          styles.progressStepLabel,
                          (isDone || isActive) && styles.progressStepLabelActive,
                        ]}>
                          {step.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <Text style={styles.progressHint}>Não feche o app. Isso leva poucos segundos.</Text>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, maxWidth: 960, alignSelf: 'center', width: '100%', paddingBottom: 220 },
  stickyFooter: {
    position: 'absolute', left: 0, right: 0,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.border,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 4,
  },
  backBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: spacing.sm, paddingHorizontal: 2,
    marginBottom: spacing.xs, alignSelf: 'flex-start',
  },
  backBtnText: { fontSize: fonts.regular, fontFamily: fontFamily.semiBold, color: colors.primary },

  // Sessão 28.9 — Header alinhado com padrão dos modais novos (icon circle à esquerda + texto)
  pageHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginBottom: spacing.md,
  },
  pageHeaderIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.primary + '12',
    alignItems: 'center', justifyContent: 'center',
  },
  pageHeaderTitle: {
    fontSize: fonts.title, fontFamily: fontFamily.bold,
    color: colors.text,
  },
  pageHeaderDesc: {
    fontSize: fonts.small, fontFamily: fontFamily.regular,
    color: colors.textSecondary, lineHeight: 18, marginTop: 2,
  },

  warningCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FFF3E0',
    borderLeftWidth: 3, borderLeftColor: colors.warning,
    borderRadius: borderRadius.sm,
    padding: spacing.sm, marginBottom: spacing.md,
  },
  warningText: { flex: 1, fontSize: fonts.tiny, fontFamily: fontFamily.medium, color: '#BF360C', lineHeight: 16 },

  // Opt-in: botão de "começar do zero" destacado no setup inicial (kit é opcional)
  skipKitBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1.5, borderColor: colors.primary,
    padding: spacing.md, marginBottom: spacing.md,
  },
  skipKitTitle: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.text },
  skipKitDesc: { fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, lineHeight: 16, marginTop: 2 },

  sectionLabel: {
    fontSize: fonts.tiny, fontFamily: fontFamily.semiBold,
    color: colors.textSecondary, textTransform: 'uppercase',
    marginBottom: spacing.xs, marginTop: spacing.xs, letterSpacing: 0.4,
  },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.lg },
  segCard: {
    width: '48%', minWidth: 150,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md, padding: 10,
    borderWidth: 1, borderColor: colors.border,
    position: 'relative',
  },
  segCardSelected: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primary + '05' },
  segIconCircle: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primary + '12',
    alignItems: 'center', justifyContent: 'center',
  },
  segIconCircleSelected: { backgroundColor: colors.primary },
  segLabel: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  segLabelSelected: { color: colors.primary },
  segDesc: { fontSize: 11, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1 },
  segCheckCircle: {
    position: 'absolute', top: 8, right: 8,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  segBadgeFull: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8,
    backgroundColor: colors.success,
    alignSelf: 'flex-start', marginTop: 4,
  },
  segBadgeFullText: {
    fontSize: 10, color: '#fff',
    fontFamily: fontFamily.semiBold, fontWeight: '700',
  },

  previewCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border,
    marginBottom: spacing.md,
  },
  previewTitle: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.text, marginBottom: spacing.sm },
  previewRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.sm },
  previewItem: { flex: 1, alignItems: 'center', backgroundColor: colors.background, borderRadius: borderRadius.sm, padding: spacing.sm },
  previewNumber: { fontSize: fonts.title, fontFamily: fontFamily.bold, color: colors.primary },
  previewLabel: { fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.medium },
  previewHint: { fontSize: 12, color: colors.textSecondary, fontStyle: 'italic', marginBottom: spacing.sm },

  // Aviso forte de preços zerados (na tela do kit antes de aplicar)
  precoZeroWarning: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#FEF3C7',
    borderLeftWidth: 3, borderLeftColor: '#F59E0B',
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    marginTop: spacing.sm, marginBottom: spacing.xs,
  },
  precoZeroTitle: {
    fontSize: fonts.small, fontFamily: fontFamily.bold,
    color: '#B45309', marginBottom: 2,
  },
  precoZeroDesc: {
    fontSize: fonts.tiny, fontFamily: fontFamily.medium,
    color: '#92400E', lineHeight: 16,
  },

  previewList: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.xs },
  previewListTitle: {
    fontSize: fonts.tiny, fontFamily: fontFamily.semiBold,
    color: colors.textSecondary, textTransform: 'uppercase',
    marginBottom: 4, letterSpacing: 0.4,
  },
  previewListItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border + '40',
  },
  previewListName: { fontSize: fonts.small, color: colors.text, flex: 1 },
  previewListPrice: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary },

  aplicarBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.primary, borderRadius: borderRadius.md,
    paddingVertical: 14, minHeight: 48,
  },
  aplicarBtnText: { fontSize: fonts.regular, fontFamily: fontFamily.bold, color: '#fff' },

  // Sessão 28.9 — Modal de progresso da aplicação do kit
  progressOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center', justifyContent: 'center', padding: spacing.md,
  },
  progressCard: {
    width: '100%', maxWidth: 380,
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.lg, alignItems: 'center',
    ...Platform.select({
      web: { boxShadow: '0 20px 60px rgba(0,0,0,0.25)' },
      default: { elevation: 16 },
    }),
  },
  progressIconCircle: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  progressTitle: {
    fontSize: fonts.title, fontFamily: fontFamily.bold,
    color: colors.text, marginTop: spacing.sm, textAlign: 'center',
  },
  progressMsg: {
    fontSize: fonts.small, fontFamily: fontFamily.medium,
    color: colors.textSecondary, marginTop: 4, textAlign: 'center',
  },
  progressSteps: {
    width: '100%', marginTop: spacing.lg, gap: 10,
  },
  progressStepRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  progressStepDot: {
    width: 18, height: 18, borderRadius: 9,
    borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  progressStepDotDone: {
    backgroundColor: colors.success, borderColor: colors.success,
  },
  progressStepDotActive: {
    borderColor: colors.primary,
  },
  progressStepInner: {
    width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary,
  },
  progressStepLabel: {
    fontSize: fonts.small, fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  progressStepLabelActive: {
    color: colors.text, fontFamily: fontFamily.semiBold, fontWeight: '600',
  },
  progressHint: {
    fontSize: 11, color: colors.textSecondary,
    fontStyle: 'italic', marginTop: spacing.md, textAlign: 'center',
  },
  progressStats: {
    flexDirection: 'row', gap: spacing.md, marginTop: spacing.md,
  },
  progressStat: {
    minWidth: 80, alignItems: 'center',
    backgroundColor: colors.background, borderRadius: borderRadius.md,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
  },
  progressStatNum: {
    fontSize: fonts.title, fontFamily: fontFamily.bold,
    color: colors.primary,
  },
  progressStatLabel: {
    fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.medium,
  },
  // Aviso pós-sucesso: precisa atualizar preços
  sucessoWarning: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#FEF3C7',
    borderLeftWidth: 3, borderLeftColor: '#F59E0B',
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    marginTop: spacing.md,
    width: '100%',
  },
  sucessoWarningText: {
    flex: 1,
    fontSize: fonts.tiny, color: '#92400E',
    fontFamily: fontFamily.medium,
    lineHeight: 16,
  },
  sucessoActions: {
    flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, width: '100%',
  },
  // Redesenho de ativação: layout em coluna — CTA primário em destaque no topo,
  // ações secundárias ("Depois" / "Atualizar preços") na linha de baixo.
  sucessoActionsCol: {
    marginTop: spacing.md, width: '100%', gap: spacing.sm,
  },
  sucessoActionsRow: {
    flexDirection: 'row', gap: spacing.sm, width: '100%',
  },
  sucessoBtnSecondary: {
    flex: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sucessoBtnSecondaryText: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
  },
  sucessoBtnPrimary: {
    flex: 2,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
  },
  sucessoBtnPrimaryFull: {
    width: '100%',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 14, borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
  },
  sucessoBtnPrimaryText: {
    fontSize: fonts.small, fontFamily: fontFamily.bold,
    color: '#fff',
  },
});
