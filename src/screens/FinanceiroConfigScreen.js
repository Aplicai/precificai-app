import React, { useState, useCallback, useRef, useEffect } from 'react';
import { ehErroDeConexao, aparelhoOnline } from '../utils/cargaSegura';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, Modal, TextInput, Switch, RefreshControl, Platform } from 'react-native';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import ValorPercentualEditavel from '../components/ValorPercentualEditavel';
import { fmtPercEditavel, passoPerc } from '../utils/percentualEditavel';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import CurrencyInputModal from '../components/CurrencyInputModal';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDatabase } from '../database/database';
import { isDbErrorResult, clearQueryCache } from '../database/supabaseDb';
import { inserirVarios } from '../database/inserirVarios';
import PreciDica from '../components/preci/PreciDica';
import useDicaDaVez from '../hooks/useDicaDaVez';
import AjudaPreciModal from '../components/financeiro/AjudaPreciModal';
import { falaFinanceiro, AJUDA_FINANCEIRO, FALA_FOLHA_CUSTOS, FALA_FOLHA } from '../components/financeiro/falaFinanceiro';
import Icon from '../components/Icon';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { colors, spacing, fonts, fontFamily, borderRadius, radius, layout, compact } from '../utils/theme';
import { hitSlopPara } from '../utils/alvoToque';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatCurrency, formatPercent, calcDespesasFixasPercentual, calcMarkup, parseDecimalBR, parseMoneyBR, formatNumberBR, formatPercentBR, aceitarDigitacaoDinheiro, aceitarDigitacaoPercentual } from '../utils/calculations';
import { encontrarValoresSuspeitos, textoValorSuspeito, CHAVE_SUSPEITOS_DISPENSADOS } from '../utils/valoresSuspeitos';
import { exigirEscrita } from '../utils/somenteLeitura';
import { getFinanceiroStatus, montarStatusFinanceiro, publicarStatusFinanceiro, textoPendenciaFinanceiro, pendenciasCustosPorVenda, rotuloChipPendencia } from '../utils/financeiroStatus';
// UX audit 09/09 (Fase B) — wizard guiado de primeiro uso: helpers puros + copy dos passos
import {
  WIZARD_STEPS, SUGESTOES_LUCRO, wizardProgressLabel,
  passoConcluido, primeiroPassoPendente, validarLucroInput, validarFaturamentoInput,
  formatMarkup, exemploMargemEmReais, MARKUP_NAO_FECHA,
  mensagemPendenteWizard, valorContaConfirmado, motivoContinuarDesligado, faltaImpostoAoCompletar,
} from '../components/financeiro/wizardSteps';
// APP-30/33/34 — config centralizada de constantes financeiras
import {
  SALARIO_MINIMO_VIGENTE, SALARIO_MINIMO_FMT,
} from '../config/financeiro';
// Rodada de UX 17/12/2026: imposto, Pix × cartão e perdas em 2 partes (as
// mesmas perguntas do onboarding), gravados pelas mesmas regras da entrada.
import { financeiroParaEstado, categoriaFixa, categoriaVariavel, taxaEfetiva, combinarPerdas, rotuloTaxasDaVenda } from '../utils/onboardingV2';
import { partesConferidas, partesParaGuardar, respostaPendenteDaFolha } from '../utils/ajustesPreco';
import { lerAjustes, salvarAjustes } from '../services/ajustesPreco';
import { gravarRespostasFinanceiro } from '../services/onboardingV2Service';
import { saudeCustosDoMes } from '../utils/saudeCustos';
import { arredondarSomando } from '../utils/relatorios';
import { DAS_MEI, TAXA_CARTAO_PADRAO } from '../data/contasPadrao';
import { normTexto } from '../utils/montarReceita';
import { montarContasDoMes, montarOutrosCustosPorVenda, pareceTaxaDelivery, ehEstimativaDoComeco, estimativasParaZerar, ROTULO_ESTIMATIVA, DETALHE_ESTIMATIVA } from '../utils/contasDoMes';
import TecladoNoModal, { TelaComTeclado } from '../components/TecladoNoModal';
import { validarValorCusto } from '../utils/validarCusto';
import { useAuth } from '../contexts/AuthContext';
import { CHAVE_CACHE_FINANCEIRO, serializarCacheFinanceiro, lerCacheFinanceiro } from '../utils/cacheTelas';
import BotoesRolagem, { useRolagemWeb } from '../components/web/BotoesRolagem';
import { verboDoAparelho } from '../utils/verboToque';
import usePulsoSucesso, { PressableAnimado } from '../hooks/usePulsoSucesso';
import { salvarComPulso } from '../utils/pulsoSucesso';

// Parsing seguro: aceita "12,5" e "12.5", retorna NaN para entrada inválida (não 0 silencioso).
// Só para PERCENTUAIS (margem, custos por venda).
function parseNum(str) {
  if (str == null) return NaN;
  const n = parseDecimalBR(str);
  return Number.isFinite(n) ? n : NaN;
}

// R$ (custos fixos, faturamento): "1.200" é mil e duzentos. parseNum leria 1,2
// — foi assim que contas gravaram aluguel de R$ 2,13 (auditoria 12/2026).
function parseMoney(str) {
  if (str == null) return NaN;
  const n = parseMoneyBR(str);
  return Number.isFinite(n) ? n : NaN;
}

const SUGESTOES_FIXAS = [
  'Aluguel', 'Energia elétrica', 'Água', 'Gás', 'Internet', 'Telefone',
  'Funcionário CLT', 'Funcionário freelancer', 'Pró-labore', 'INSS/MEI', 'Contador',
  'Seguro do imóvel', 'Seguro equipamentos', 'Alvará/Licenças', 'Vigilância sanitária',
  'Limpeza', 'Manutenção equipamentos', 'Software/Sistema', 'Plataforma delivery',
  'Marketing fixo', 'Publicidade', 'Material de escritório', 'Material de limpeza',
  'Uniformes', 'Estacionamento', 'Combustível', 'Frete fixo', 'Armazenamento',
  'Condomínio', 'IPTU', 'Taxa lixo', 'Depreciação equipamentos', 'Depreciação móveis',
  'Assinatura delivery', 'Domínio/Hospedagem', 'Plano de saúde', 'Vale transporte',
  'Vale refeição', 'Segurança', 'Dedetização', 'Jardinagem', 'Consultoria',
  'Advocacia', 'Financiamento', 'Empréstimo', 'Leasing', 'Música ambiente',
  'TV a cabo', 'Associação comercial', 'Sindicato',
];
// APP-32: removido "Perdas e desperdícios" da lista de custos por venda padrão.
// Perda física de produto se cobre via fator de correção do INSUMO (ex: maracujá
// com 65% de perda de polpa) ou via Margem de Segurança — não como % por venda.
// Quem realmente quer pode adicionar manualmente, mas não vai mais sugerido.
const SUGESTOES_VARIAVEIS = [
  // Dono (10/09): PIX é coberto pela regra da maquininha (uma taxa só, a maior) — sai das sugestões.
  'Impostos (Simples)', 'Taxa maquininha',
  'Comissão vendedores', 'Comissão garçom', 'Taxa do app de delivery',
  'Gorjeta', 'Devoluções', 'Bonificações', 'Taxa da franquia', 'Taxa antecipação cartão',
  'Imposto sobre serviço', 'ICMS', 'Contribuição sindical',
];

// Detecta taxa de cartão/maquininha por nome — usado pra permitir SÓ UMA (crédito
// e débito separados somariam no markup e o preço sairia errado).
// Rodada 5 (H07): "15%" e não "15,0%"; só mostra a casa decimal quando existe.
const pctCurto = (v) => {
  const x = Math.round((Number(v) || 0) * 1000) / 10;
  return formatPercentBR(x, Number.isInteger(x) ? 0 : 1);
};

const ehTaxaCartao = (s) => /maquin|cart[aã]o|cr[eé]dito|d[eé]bito/i.test(String(s || ''));

// Tour 18 (rodada 19): "Nome da conta" (Adicionar outra conta) sem borda de
// foco. Mesmo destaque do InputField (borda primária enquanto em foco).
function CampoAdicionar({ style, onFocus, onBlur, ...rest }) {
  const [foco, setFoco] = useState(false);
  return (
    <TextInput
      {...rest}
      style={[style, foco && s.addInputFoco]}
      onFocus={(e) => { setFoco(true); if (onFocus) onFocus(e); }}
      onBlur={(e) => { setFoco(false); if (onBlur) onBlur(e); }}
    />
  );
}

// Rodada 2 Android: offline, o erro genérico não dizia que era a internet.
const MSG_FATURAMENTO_SEM_INTERNET = 'Sem internet agora. O valor não foi salvo, tente de novo.';
function erroAoSalvarFaturamento(e) {
  let rede = false;
  try { rede = ehErroDeConexao(e, { online: aparelhoOnline() }); } catch (_) { rede = false; }
  return rede ? MSG_FATURAMENTO_SEM_INTERNET : 'Não foi possível salvar o faturamento.';
}

export default function FinanceiroConfigScreen({ route } = {}) {
  const { isDesktop } = useResponsiveLayout();
  // Tour v5 (278): setas de rolagem no web (nem todo mundo tem mouse com bolinha).
  const rolagem = useRolagemWeb();
  const isFocused = useIsFocused();
  const navigation = useNavigation();
  // Bug-fix (Agent 4): no iOS o home indicator + BottomTab tampavam os botões
  // "+" inline (fim de "Custos mensais" / "Custos por venda") e o footer
  // "Salvar e voltar". Usamos insets.bottom para somar ao padding base.
  const insets = useSafeAreaInsets();
  const scrollPaddingBottom = 100 + (insets?.bottom || 0);
  const [loadError, setLoadError] = useState(false);
  // Tour 13 (Q07): já houve UMA carga completa nesta tela? Sem ela, um erro de
  // leitura (sem internet) não pode virar "conta nova" (tudo "Falta preencher"
  // com "Salvo automaticamente"): mostra o aviso e o esqueleto, e nada grava.
  const [carregado, setCarregado] = useState(false);
  // Tour 20 (rodada 21): últimos números desta conta guardados no aparelho
  // (app reaberto sem internet mostrava o esqueleto em vez deles).
  const { user: usuarioAtual } = useAuth() || {};
  const uidRef = useRef(usuarioAtual?.id || null);
  uidRef.current = usuarioAtual?.id || null;
  const carregadoRef = useRef(false);
  // Avisos de valor suspeito (auditoria 12/2026): chaves que a pessoa marcou
  // "Está certo" (persistidas no aparelho). null = ainda lendo (não avisa).
  const [suspeitosOk, setSuspeitosOk] = useState(null);
  const [corrigindoSuspeito, setCorrigindoSuspeito] = useState(null);
  const [lucroDesejado, setLucroDesejado] = useState('');
  const [despesasFixas, setDespesasFixas] = useState([]);
  const [despesasVariaveis, setDespesasVariaveis] = useState([]);
  const [faturamento, setFaturamento] = useState([]);
  const [novaFixa, setNovaFixa] = useState({ descricao: '', valor: '' });
  const [mostrarNovaFixa, setMostrarNovaFixa] = useState(false);
  const [mostrarNovaVariavel, setMostrarNovaVariavel] = useState(false);
  const [novaVariavel, setNovaVariavel] = useState({ descricao: '', percentual: '' });
  const [confirmDelete, setConfirmDelete] = useState(null);
  // Tour v5 (236/237): as ajudas do resumo viraram a Precí falando numa folha.
  const [ajuda, setAjuda] = useState(null);
  // Tour v5 (219): com tudo saudável, a Precí do topo dá uma dica da vez.
  const dicaDaVez = useDicaDaVez('financeiro');
  const [editModal, setEditModal] = useState(null);
  const [finStatus, setFinStatus] = useState(null);
  // UX audit 09/09: o card "Configuração completa!" (com botão "Voltar ao Início")
  // aparecia em TODA visita. Agora só quando o usuário acabou de completar aqui.
  const [mostrarCompleto, setMostrarCompleto] = useState(false);
  const completoAntesRef = useRef(null);
  // Cada save dispara loadData sem esperar o anterior: só o status da carga
  // MAIS RECENTE entra na tela (um antigo "incompleto" deixava o aviso de
  // pendência na tela depois de tudo salvo).
  const statusSeqRef = useRef(0);
  const [savedFeedback, setSavedFeedback] = useState(null);
  const [margemSeguranca, setMargemSeguranca] = useState('0');
  const [currencyModal, setCurrencyModal] = useState(null);
  const [configId, setConfigId] = useState(null);
  const [faturamentoMode, setFaturamentoMode] = useState('media'); // 'media' or 'mensal'
  const [faturamentoMedioInput, setFaturamentoMedioInput] = useState('');
  // APP-30 — segmento do perfil pra contextualizar sugestões
  const [segmentoUsuario, setSegmentoUsuario] = useState('');
  // APP-43 — quantitativo de vendas por canal (balcão e delivery)
  const [vendasBalcao, setVendasBalcao] = useState('');
  const [vendasDelivery, setVendasDelivery] = useState('');
  // Wizard guiado (UX audit 09/09, Fase B): `wizardMode` null = formulário completo;
  // 'steps' = um passo por tela; 'resumo' = markup/CMV + botão Concluir.
  // Só abre pelo link "Configurar com ajuda" (rodada 5, I08: não abre sozinho).
  const [wizardMode, setWizardMode] = useState(null);
  // UX 16/12/2026: no celular o resumo começa fechado (o essencial são os
  // 4 passos) e a margem de segurança fica em "mais opções".
  const [resumoAberto, setResumoAberto] = useState(false);
  // Seções em acordeão (UX 17/12/2026): uma caixa aberta por vez.
  const [aberta, setAberta] = useState(null);
  // Trilha da Home (22/12/2026): a parada abre a folha da seção certa
  // (params.secao: vendas | custos | pagamento | lucro; params.k muda a cada toque).
  const secaoPedida = route?.params?.secao || null;
  const secaoPedidaK = route?.params?.k || null;
  useEffect(() => {
    if (!secaoPedida || !['vendas', 'custos', 'imposto', 'pagamento', 'outros', 'perdas', 'lucro'].includes(secaoPedida)) return;
    setAberta(secaoPedida);
    try { navigation.setParams({ secao: undefined, k: undefined }); } catch (_) { /* sem params */ }
  }, [secaoPedida, secaoPedidaK]); // eslint-disable-line react-hooks/exhaustive-deps
  // Respostas do Financeiro no formato do onboarding (financeiroParaEstado) e
  // as partes guardadas (Pix × cartão, 2 perdas, regime), conferidas com os totais.
  const [finEstado, setFinEstado] = useState(null);
  const [partes, setPartes] = useState(null);
  // Edição local de pagamento e perdas (salva no botão).
  const [edPag, setEdPag] = useState(null);
  const [edPerdas, setEdPerdas] = useState(null);
  const [wizardStep, setWizardStep] = useState(0);
  // Feedback inline do wizard (no web o Alert.alert não aparecia de forma confiável):
  // `wizardTentativa` = chave do passo em que o usuário tentou continuar sem
  // concluir (mostra o `pendente`); `wizardErro` = valor digitado inválido.
  const [wizardTentativa, setWizardTentativa] = useState(null);
  const [wizardErro, setWizardErro] = useState('');
  const [wizardLucroInput, setWizardLucroInput] = useState('');
  const [wizardFatInput, setWizardFatInput] = useState('');
  // Densidade global de listas (P3-G)

  const mesesCurtos = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

  const debounceRef = useRef(null);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadData();
      // Ao sair da tela (outra aba, voltar), o wizard antigo ("Passo X de 4")
      // não pode ficar montado: o banner global/Home reabriam o Financeiro
      // ainda no modo passo a passo. Volta sempre para o formulário completo.
      return () => {
        setConfirmDelete(null);
        setWizardMode(null);
        setWizardTentativa(null);
        setWizardErro('');
      };
    }, [])
  );

  // Sessão 28.59 — bug fix: quando user vem direto do Onboarding mobile
  // (Home → navigate('Mais', { screen: 'FinanceiroMain' })) ou do FinanceiroStack
  // standalone, NÃO há tela anterior na pilha → headerLeft global some.
  // Aqui forçamos um back button SEMPRE visível, com fallback para 'Mais > MaisMain'
  // quando não dá pra goBack.
  useEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <TouchableOpacity
          onPress={() => {
            try {
              if (navigation.canGoBack && navigation.canGoBack()) {
                navigation.goBack();
                return;
              }
            } catch (_) {}
            // Fallback: ir para a tab Mais (MaisMain)
            try {
              const parent = navigation.getParent && navigation.getParent();
              if (parent && parent.navigate) {
                parent.navigate('Mais', { screen: 'MaisMain' });
                return;
              }
            } catch (_) {}
            try { navigation.navigate('Mais'); } catch (_) {}
          }}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 0 }}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
        >
          <Icon name="chevron-left" size={22} color="#fff" />
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      let lista = [];
      try {
        const raw = await AsyncStorage.getItem(CHAVE_SUSPEITOS_DISPENSADOS);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) lista = parsed;
      } catch (_) { /* sem lista: avisa tudo */ }
      if (vivo) setSuspeitosOk(lista);
    })();
    return () => { vivo = false; };
  }, []);

  // "Corrigir para R$ 2.125,00": grava valor ×1000 (custo fixo ou os meses do faturamento).
  async function corrigirValorSuspeito(item) {
    if (corrigindoSuspeito) return;
    if (!exigirEscrita()) return;
    const tabela = item.tipo === 'fixa' ? 'despesas_fixas' : 'faturamento_mensal';
    setCorrigindoSuspeito(item.chave);
    try {
      const db = await getDatabase();
      for (const id of item.ids) {
        await db.runAsync(`UPDATE ${tabela} SET valor = ? WHERE id = ?`, [item.sugerido, id]);
      }
      showSaved('Valor corrigido');
      await loadData();
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.corrigirValorSuspeito]', e);
      showError('Não foi possível corrigir. Tente de novo.');
    } finally {
      setCorrigindoSuspeito(null);
    }
  }

  // "Está certo": não avisa mais deste item neste aparelho.
  async function manterValorSuspeito(item) {
    const novos = [...new Set([...(suspeitosOk || []), ...item.chaves])];
    setSuspeitosOk(novos);
    try { await AsyncStorage.setItem(CHAVE_SUSPEITOS_DISPENSADOS, JSON.stringify(novos)); } catch (_) {}
  }

  function renderAvisosSuspeitos() {
    if (suspeitosOk === null || loadError) return null;
    const suspeitos = encontrarValoresSuspeitos({ fixas: despesasFixas, faturamento, dispensados: suspeitosOk });
    if (suspeitos.length === 0) return null;
    return (
      <View style={s.suspeitosBox} accessibilityRole="alert">
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xs }}>
          <Icon name="alert-circle" size={16} color="#E65100" style={{ marginRight: 6 }} />
          <Text style={s.suspeitosTitulo}>Confira {suspeitos.length === 1 ? 'este valor' : 'estes valores'}</Text>
        </View>
        {suspeitos.map((item) => {
          const t = textoValorSuspeito(item, formatCurrency);
          const ocupado = corrigindoSuspeito === item.chave;
          return (
            <View key={item.chave} style={s.suspeitoItem}>
              <Text style={s.suspeitoTexto}>{t.mensagem}</Text>
              <View style={s.suspeitoBotoes}>
                <TouchableOpacity
                  style={[s.suspeitoBtnCorrigir, ocupado && { opacity: 0.6 }]}
                  onPress={() => corrigirValorSuspeito(item)}
                  disabled={!!corrigindoSuspeito}
                  accessibilityRole="button"
                  accessibilityLabel={t.botaoCorrigir}
                >
                  <Text style={s.suspeitoBtnCorrigirText}>{t.botaoCorrigir}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.suspeitoBtnManter}
                  onPress={() => manterValorSuspeito(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.botaoManter}: ${item.rotulo} é ${formatCurrency(item.valor)}`}
                >
                  <Text style={s.suspeitoBtnManterText}>{t.botaoManter}</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>
    );
  }

  async function handleRefresh() {
    setRefreshing(true);
    // Puxar = ler de novo do servidor (o cache de leitura dura 45 s).
    clearQueryCache();
    try { await loadData(); } finally { setRefreshing(false); }
  }

  function showSaved(msg) {
    setSavedFeedback(msg || 'Salvo');
    setTimeout(() => setSavedFeedback(null), 1500);
  }

  function showError(msg) {
    Alert.alert('Erro ao salvar', msg || 'Tente novamente.');
  }

  async function loadData() {
    const seq = ++statusSeqRef.current;
    try {
      setLoadError(false);
    const db = await getDatabase();
    const [configs, fixas, variaveis, fatRaw, perfilRows, ajustes] = await Promise.all([
      db.getAllAsync('SELECT * FROM configuracao'),
      db.getAllAsync('SELECT * FROM despesas_fixas ORDER BY id'),
      db.getAllAsync('SELECT * FROM despesas_variaveis ORDER BY id'),
      db.getAllAsync('SELECT * FROM faturamento_mensal ORDER BY id'),
      // APP-30 — segmento pra sugestões contextualizadas
      db.getAllAsync('SELECT segmento FROM perfil LIMIT 1'),
      lerAjustes(),
    ]);
    // Tour 13 (Q07): qualquer leitura com erro → mantém o último estado
    // conhecido (não troca listas por `[]` de erro) e não semeia nada.
    if ([configs, fixas, variaveis, fatRaw].some(isDbErrorResult)) {
      if (seq === statusSeqRef.current) { setLoadError(true); await usarCacheFinanceiro(seq); }
      return null;
    }
    {
      const fe = financeiroParaEstado({ despesasFixas: fixas, despesasVariaveis: variaveis, faturamentoMensal: fatRaw, configuracao: configs });
      setFinEstado(fe);
      setPartes(partesConferidas(ajustes, fe));
    }
    setSegmentoUsuario(perfilRows?.[0]?.segmento || '');
    let config = configs?.[0];
    let avgStr = '';
    // Audit A10: `[]` por ERRO (rede/RLS) não é "usuário sem dados" — semear
    // aqui duplicava faturamento_mensal (sem UNIQUE) e tentava duplicar configuracao.
    const leituraFalhou = isDbErrorResult(configs) || isDbErrorResult(fatRaw);
    // Tour 19 (rodada 20): conta vazia ainda em "carregando" aos 3 s — a
    // configuração e os 12 meses eram criados um atrás do outro (13 INSERTs +
    // 2 releituras em fila) e depois o status relia as 4 tabelas. Agora: a
    // configuração e os meses vão juntos, os 12 meses numa ida só, e o status
    // sai das linhas já lidas.
    const precisaConfig = !config && !leituraFalhou;
    const precisaMeses = Array.isArray(fatRaw) && fatRaw.length === 0 && !leituraFalhou;
    const [configNova, mesesNovos] = await Promise.all([
      precisaConfig ? (async () => {
        await db.runAsync('INSERT INTO configuracao (lucro_desejado, margem_seguranca) VALUES (0.15, 0)');
        const newConfigs = await db.getAllAsync('SELECT * FROM configuracao');
        return newConfigs?.[0];
      })() : null,
      precisaMeses ? (async () => {
        await inserirVarios(db, 'INSERT INTO faturamento_mensal (mes, valor) VALUES (?, ?)', mesesCurtos.map((mes) => [mes, 0]));
        return db.getAllAsync('SELECT * FROM faturamento_mensal ORDER BY id');
      })() : null,
    ]);
    if (precisaConfig) config = configNova;
    if (config) {
      setConfigId(config.id);
      const lucro = config.lucro_desejado;
      if (lucro && lucro > 0) {
        setLucroDesejado(formatNumberBR(lucro * 100, 1));
      }
      setMargemSeguranca(formatNumberBR((config.margem_seguranca || 0) * 100, 1));
      // APP-43 — vendas por canal
      setVendasBalcao(config.vendas_mes_balcao > 0 ? String(config.vendas_mes_balcao) : '');
      setVendasDelivery(config.vendas_mes_delivery > 0 ? String(config.vendas_mes_delivery) : '');
    }

    setDespesasFixas(fixas);
    setDespesasVariaveis(variaveis);

    let fat = fatRaw;
    if (precisaMeses) {
      fat = Array.isArray(mesesNovos) && !isDbErrorResult(mesesNovos) ? mesesNovos : [];
    } else if (fat.length > 12) {
      const extras = fat.slice(12);
      await Promise.all(extras.map((e) => db.runAsync('DELETE FROM faturamento_mensal WHERE id = ?', [e.id])));
      fat = fat.slice(0, 12);
    }
    fat = fat.map((f, i) => ({ ...f, mes: mesesCurtos[i] || f.mes }));
    setFaturamento(fat);

    // Detect if user filled month-by-month (different values) or single average
    const filledMonths = fat.filter(f => f.valor > 0);
    const uniqueValues = new Set(filledMonths.map(f => f.valor));
    if (filledMonths.length > 1 && uniqueValues.size > 1) {
      setFaturamentoMode('mensal');
    }

    // Set the media input from average
    if (filledMonths.length > 0) {
      const avg = filledMonths.reduce((a, f) => a + f.valor, 0) / filledMonths.length;
      avgStr = String(avg).replace('.', ',');
      setFaturamentoMedioInput(avgStr);
    }

    // Mesma regra do getFinanceiroStatus, com as linhas já lidas (sem reler).
    const status = montarStatusFinanceiro({
      lucroOk: config != null && Number(config.lucro_desejado) > 0,
      faturamentoOk: fat.some((f) => Number(f?.valor) > 0),
      fixasOk: fixas.length > 0,
      variaveisOk: variaveis.length > 0,
    });
    if (seq !== statusSeqRef.current) return status;
    publicarStatusFinanceiro(status);
    setFinStatus(status);
    setCarregado(true);
    carregadoRef.current = true;
    {
      const raw = uidRef.current ? serializarCacheFinanceiro(uidRef.current, {
        config: config || null, configs: config ? [config] : [], fixas, variaveis, fat,
        segmento: perfilRows?.[0]?.segmento || '', ajustes: ajustes ?? null,
      }) : null;
      if (raw) AsyncStorage.setItem(CHAVE_CACHE_FINANCEIRO, raw).catch(() => {});
    }
    if (completoAntesRef.current === false && status?.completo) setMostrarCompleto(true);
    completoAntesRef.current = !!status?.completo;
    // Rodada 5 (I08): a tela SEMPRE abre na lista de seções (o Financeiro novo),
    // mesmo com pendência: o assistente antigo ("Passo 2 de 4") abria sozinho
    // quando o banner/Home levava para cá e duplicava o onboarding. O passo a
    // passo continua no link "Configurar com ajuda".
    return status;
    } catch (e) {
      setLoadError(true);
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.loadData]', e);
      if (seq === statusSeqRef.current) await usarCacheFinanceiro(seq);
      return null;
    }
  }

  // Tour 20 (rodada 21): mesmas telas/estados de uma carga boa, a partir das
  // linhas guardadas desta conta. Só quando nada carregou nesta abertura; não
  // grava nada nem publica o status (o aviso "Mostrando os últimos números
  // carregados" fica por cima).
  async function usarCacheFinanceiro(seq) {
    if (carregadoRef.current || !uidRef.current) return;
    let p = null;
    try { p = lerCacheFinanceiro(await AsyncStorage.getItem(CHAVE_CACHE_FINANCEIRO), uidRef.current); } catch (_) { p = null; }
    if (!p || carregadoRef.current || seq !== statusSeqRef.current) return;
    aplicarLinhasFinanceiro(p);
    setCarregado(true);
  }

  function aplicarLinhasFinanceiro({ config, fixas, variaveis, fat, segmento, ajustes, configs }) {
    const fe = financeiroParaEstado({ despesasFixas: fixas, despesasVariaveis: variaveis, faturamentoMensal: fat, configuracao: configs || (config ? [config] : []) });
    setFinEstado(fe);
    setPartes(partesConferidas(ajustes, fe));
    setSegmentoUsuario(segmento || '');
    if (config) {
      setConfigId(config.id);
      const lucro = config.lucro_desejado;
      if (lucro && lucro > 0) setLucroDesejado(formatNumberBR(lucro * 100, 1));
      setMargemSeguranca(formatNumberBR((config.margem_seguranca || 0) * 100, 1));
      setVendasBalcao(config.vendas_mes_balcao > 0 ? String(config.vendas_mes_balcao) : '');
      setVendasDelivery(config.vendas_mes_delivery > 0 ? String(config.vendas_mes_delivery) : '');
    }
    setDespesasFixas(fixas);
    setDespesasVariaveis(variaveis);
    setFaturamento(fat);
    const filledMonths = fat.filter(f => f.valor > 0);
    const uniqueValues = new Set(filledMonths.map(f => f.valor));
    if (filledMonths.length > 1 && uniqueValues.size > 1) setFaturamentoMode('mensal');
    if (filledMonths.length > 0) {
      const avg = filledMonths.reduce((a, f) => a + f.valor, 0) / filledMonths.length;
      setFaturamentoMedioInput(String(avg).replace('.', ','));
    }
    const status = montarStatusFinanceiro({
      lucroOk: config != null && Number(config.lucro_desejado) > 0,
      faturamentoOk: fat.some((f) => Number(f?.valor) > 0),
      fixasOk: fixas.length > 0,
      variaveisOk: variaveis.length > 0,
    });
    setFinStatus(status);
    return status;
  }

  // Save ÚNICO da margem de lucro — usado pelo formulário completo (modal) e pelo
  // wizard. Audit A5 (browser): "abc"/vazio + OK ZERAVA a margem salva sem aviso →
  // validação em `validarLucroInput`. Retorna o status recarregado, ou null se falhou.
  async function persistLucro(valStr) {
    const r = validarLucroInput(valStr);
    if (!r.ok) {
      showError(r.erro);
      loadData();
      return null;
    }
    try {
      const db = await getDatabase();
      // Sessão 28.17 BUG FIX: o `runAsync` precisa ser awaited ANTES do loadData,
      // senão o state era sobrescrito com o valor antigo (user clicava 2x).
      await db.runAsync('UPDATE configuracao SET lucro_desejado = ? WHERE id > 0', [r.valor]);
      showSaved('Margem salva');
      return await loadData();
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.salvarLucro]', e);
      showError('Não foi possível salvar. Tente de novo.');
      return null;
    }
  }

  async function salvarLucro() {
    return persistLucro(lucroDesejado);
  }

  // APP-43 — salvar volumes de venda por canal (defensivo se coluna não existir)
  async function salvarVendasCanal(campo, valor) {
    const db = await getDatabase();
    const v = Number.isFinite(parseInt(valor, 10)) ? parseInt(valor, 10) : 0;
    const colMap = { balcao: 'vendas_mes_balcao', delivery: 'vendas_mes_delivery' };
    const col = colMap[campo];
    if (!col) return;
    try {
      await db.runAsync(`UPDATE configuracao SET ${col} = ? WHERE id > 0`, [v]);
      showSaved('Volume de vendas salvo');
      loadData();
    } catch (e) {
      console.warn('[FinanceiroConfigScreen.salvarVendasCanal] coluna inexistente?', e?.message);
      showError('Não foi possível salvar (coluna pode estar faltando).');
    }
  }

  /**
   * Imposto, Pix × cartão e perdas: as mesmas regras de gravação do
   * onboarding (gravarRespostasFinanceiro → planejarFinanceiro): casa a linha
   * pela categoria, não duplica, não apaga. As partes vão para ajustesPreco.
   */
  // Rodada UX 1.0.1: "Salvar" das seções (pagamento, perdas) pulsa "✓ Salvo"
  // depois da gravação confirmada e só então fecha; toque duplo não grava 2x.
  const pulsoSecao = usePulsoSucesso();
  const salvandoSecaoRef = useRef(false);
  const [salvandoSecao, setSalvandoSecao] = useState(false);
  async function salvarSecao(gravar, fechar) {
    if (salvandoSecaoRef.current || pulsoSecao.mostrandoRef.current) return;
    salvandoSecaoRef.current = true;
    setSalvandoSecao(true);
    try {
      const ok = await gravar();
      if (ok) { await pulsoSecao.pulsar(); fechar(); }
    } finally {
      salvandoSecaoRef.current = false;
      setSalvandoSecao(false);
    }
  }
  // Rodada UX 1.0.1: editar conta (Salvar), ✓/+ de conta e custo novos e
  // "Pronto, voltar" também pulsam — só depois da gravação confirmada.
  const pulsoEdicao = usePulsoSucesso();
  const travaEdicao = useRef(false);
  const pulsoNovaFixa = usePulsoSucesso();
  const travaNovaFixa = useRef(false);
  const pulsoNovaVariavel = usePulsoSucesso();
  const travaNovaVariavel = useRef(false);
  const pulsoVoltar = usePulsoSucesso();
  const travaVoltar = useRef(false);
  function salvarNovaFixa() {
    return salvarComPulso({ trava: travaNovaFixa, pulso: pulsoNovaFixa, gravar: adicionarDespesaFixa, depois: () => setMostrarNovaFixa(false) });
  }
  function salvarNovaVariavel(fecharLinha) {
    return salvarComPulso({ trava: travaNovaVariavel, pulso: pulsoNovaVariavel, gravar: adicionarDespesaVariavel, depois: fecharLinha ? () => setMostrarNovaVariavel(false) : undefined });
  }
  function salvarEdicaoComPulso() {
    return salvarComPulso({ trava: travaEdicao, pulso: pulsoEdicao, gravar: salvarEdicao, depois: () => setEditModal(null) });
  }
  function BotaoSalvarSecao({ onPress }) {
    return (
      <PressableAnimado
        style={[s.salvarSecaoBtn, pulsoSecao.estilo]}
        onPress={onPress}
        onPressIn={pulsoSecao.aoPressionar}
        onPressOut={pulsoSecao.aoSoltar}
        disabled={salvandoSecao || pulsoSecao.mostrando}
        accessibilityRole="button"
        accessibilityState={{ disabled: salvandoSecao, busy: salvandoSecao }}
      >
        <Text style={s.salvarSecaoBtnText}>{pulsoSecao.mostrando ? '✓ Salvo' : salvandoSecao ? 'Salvando…' : 'Salvar'}</Text>
      </PressableAnimado>
    );
  }

  async function salvarRespostas(estado, msg) {
    if (!exigirEscrita()) return false;
    try {
      const db = await getDatabase();
      await gravarRespostasFinanceiro(db, estado);
      await salvarAjustes(partesParaGuardar(estado));
      showSaved(msg || 'Salvo');
      await loadData();
      return true;
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.salvarRespostas]', e);
      showError('Não foi possível salvar. Tente de novo.');
      return false;
    }
  }

  /** Regime de imposto: MEI (DAS fixo), empresa (% sobre as vendas) ou sem CNPJ. */
  function salvarImposto(regime, { das, perc } = {}) {
    if (regime === 'mei') return salvarRespostas({ mei: true, das: Number(das) > 0 ? Number(das) : DAS_MEI, impostoPerc: 0, regime }, 'Imposto salvo');
    if (regime === 'empresa') return salvarRespostas({ mei: false, das: null, impostoPerc: Number(perc) >= 0 ? Number(perc) : 0.06, regime }, 'Imposto salvo');
    return salvarRespostas({ mei: false, das: null, impostoPerc: 0, regime: 'nenhum' }, 'Imposto salvo');
  }

  /**
   * 1.0.2: conta real gravada (> 0) zera a estimativa do Preço rápido, senão
   * o mesmo gasto conta duas vezes. → texto do aviso (ou o padrão).
   */
  async function tirarEstimativaSeConta(db, contaGravada, valor, msgPadrao = 'Salvo') {
    if (!(valor > 0)) return msgPadrao;
    const ids = estimativasParaZerar(despesasFixas, contaGravada);
    for (const id of ids) await db.runAsync('UPDATE despesas_fixas SET valor = 0 WHERE id = ?', [id]);
    return ids.length ? 'Salvo. A estimativa do começo saiu da conta' : msgPadrao;
  }

  /** → true só se gravou (o pulso de sucesso depende disso). */
  async function adicionarDespesaFixa() {
    if (!novaFixa.descricao.trim()) { Alert.alert('Erro', 'Informe a descrição'); return false; }
    try {
      const db = await getDatabase();
      const valor = parseMoney(novaFixa.valor);
      await db.runAsync('INSERT INTO despesas_fixas (descricao, valor) VALUES (?, ?)',
        [novaFixa.descricao, Number.isFinite(valor) ? valor : 0]);
      const msg = await tirarEstimativaSeConta(db, { descricao: novaFixa.descricao }, valor, 'Despesa adicionada');
      setNovaFixa({ descricao: '', valor: '' });
      showSaved(msg);
      loadData();
      return true;
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.adicionarDespesaFixa]', e);
      showError('Não foi possível salvar. Tente de novo.');
      return false;
    }
  }

  function removerDespesaFixa(id, descricao) {
    setConfirmDelete({
      titulo: 'Excluir custo mensal', nome: descricao,
      onConfirm: async () => {
        try {
          const db = await getDatabase();
          await db.runAsync('DELETE FROM despesas_fixas WHERE id = ?', [id]);
          setConfirmDelete(null);
          loadData();
        } catch (e) {
          if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.removerDespesaFixa]', e);
          showError('Não foi possível excluir. Tente de novo.');
        }
      },
    });
  }

  /** → true só se gravou (o pulso de sucesso depende disso). */
  async function adicionarDespesaVariavel() {
    if (!novaVariavel.descricao.trim()) { Alert.alert('Erro', 'Informe a descrição'); return false; }
    // Anti-duplicata: taxas variáveis SOMAM no markup. Adicionar a mesma (ex.: duas
    // "Taxa maquininha") acumula e sai preço errado. Bloqueia igual ao quick-add.
    const desc = novaVariavel.descricao.trim();
    if (despesasVariaveis.some(d => (d.descricao || '').trim().toLowerCase() === desc.toLowerCase())) {
      Alert.alert('Já está na lista', `“${desc}” já está na lista; mude o valor dela, porque duas iguais somam as taxas e o preço sai errado.`);
      return false;
    }
    // Trava: SÓ UMA taxa de cartão. Crédito + débito separados (ou "maquininha" +
    // "cartão") somariam no markup e o preço sairia errado. Detecta por nome.
    if (ehTaxaCartao(desc) && despesasVariaveis.some(d => ehTaxaCartao(d.descricao))) {
      Alert.alert('Só uma taxa de cartão', 'Você já tem uma taxa de cartão/maquininha. Use SÓ UMA, com a MAIOR taxa que você cobra (crédito parcelado). Duas taxas de cartão somam e o preço sai errado.');
      return false;
    }
    try {
      const db = await getDatabase();
      const p = parseNum(novaVariavel.percentual);
      const finalPerc = Number.isFinite(p) ? p / 100 : 0;
      await db.runAsync('INSERT INTO despesas_variaveis (descricao, percentual) VALUES (?, ?)',
        [novaVariavel.descricao, finalPerc]);
      setNovaVariavel({ descricao: '', percentual: '' });
      showSaved('Despesa adicionada');
      loadData();
      return true;
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.adicionarDespesaVariavel]', e);
      showError('Não foi possível salvar. Tente de novo.');
      return false;
    }
  }

  function removerDespesaVariavel(id, descricao) {
    setConfirmDelete({
      titulo: 'Excluir custo por venda', nome: descricao,
      onConfirm: async () => {
        try {
          const db = await getDatabase();
          await db.runAsync('DELETE FROM despesas_variaveis WHERE id = ?', [id]);
          setConfirmDelete(null);
          loadData();
        } catch (e) {
          if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.removerDespesaVariavel]', e);
          showError('Não foi possível excluir. Tente de novo.');
        }
      },
    });
  }

  function editarDespesaFixa(d) {
    setEditModal({ tipo: 'fixa', id: d.id, descricao: d.descricao, valor: d.valor > 0 ? String(d.valor).replace('.', ',') : '' });
  }

  function editarDespesaVariavel(d) {
    setEditModal({ tipo: 'variavel', id: d.id, descricao: d.descricao, valor: d.percentual > 0 ? String((d.percentual * 100).toFixed(2)).replace('.', ',') : '' });
  }

  /** → true só se gravou; quem fecha o modal é salvarEdicaoComPulso (depois do pulso). */
  async function salvarEdicao() {
    if (!editModal) return false;
    // Auditoria Play 12/2026: campo apagado gravava R$ 0 / 0% sem avisar.
    const lido = editModal.tipo === 'fixa' ? parseMoney(editModal.valor) : parseNum(editModal.valor);
    const v = validarValorCusto(lido, editModal.tipo);
    if (!v.ok) {
      Alert.alert('Valor inválido', v.erro);
      return false;
    }
    try {
      const db = await getDatabase();
      if (editModal.tipo === 'fixa') {
        await db.runAsync('UPDATE despesas_fixas SET descricao = ?, valor = ? WHERE id = ?',
          [editModal.descricao, v.valor, editModal.id]);
      } else {
        await db.runAsync('UPDATE despesas_variaveis SET descricao = ?, percentual = ? WHERE id = ?',
          [editModal.descricao, v.valor / 100, editModal.id]);
      }
      showSaved('Atualizado');
      loadData();
      return true;
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.salvarEdicao]', e);
      showError('Não foi possível salvar. Tente de novo.');
      return false;
    }
  }

  async function salvarFaturamento(id, valor) {
    try {
      const db = await getDatabase();
      const v = parseMoney(valor);
      await db.runAsync('UPDATE faturamento_mensal SET valor = ? WHERE id = ?',
        [Number.isFinite(v) ? v : 0, id]);
      const seq = ++statusSeqRef.current;
      const status = await getFinanceiroStatus();
      if (seq === statusSeqRef.current) setFinStatus(status);
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.salvarFaturamento]', e);
      showError(erroAoSalvarFaturamento(e));
    }
  }

  // Save ÚNICO do faturamento médio — formulário completo (modal) e wizard.
  // Retorna o status recarregado, ou null se inválido/falhou.
  async function salvarFaturamentoMedio(valorStr) {
    const r = validarFaturamentoInput(valorStr);
    if (!r.ok) {
      Alert.alert('Valor inválido', r.erro);
      return null;
    }
    try {
      const db = await getDatabase();
      // Apply same value to all 12 months
      for (const f of faturamento) {
        await db.runAsync('UPDATE faturamento_mensal SET valor = ? WHERE id = ?', [r.valor, f.id]);
      }
      showSaved('Faturamento salvo');
      return await loadData();
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.salvarFaturamentoMedio]', e);
      showError(erroAoSalvarFaturamento(e));
      return null;
    }
  }

  function debounceSave(fn, delay = 600) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(fn, delay);
  }

  async function adicionarSugestaoFixa(descricao) {
    if (despesasFixas.some(d => d.descricao.toLowerCase() === descricao.toLowerCase())) return;
    const db = await getDatabase();
    const result = await db.runAsync('INSERT INTO despesas_fixas (descricao, valor) VALUES (?, ?)', [descricao, 0]);
    await loadData();
    // Auto-open value modal for the newly added item
    const newId = result?.lastInsertRowId;
    if (newId) {
      // APP-33 — Pró-labore tem placeholder com salário mínimo + valor inicial sugerido
      const isProLabore = descricao.toLowerCase().includes('pró-labore') || descricao.toLowerCase().includes('pro-labore');
      const placeholderInicial = isProLabore ? String(SALARIO_MINIMO_VIGENTE).replace('.', ',') : '0,00';
      // D-13: ao abrir modal pra pró-labore, título traz a explicação
      const tituloModal = isProLabore
        ? `${descricao} Quanto você se paga pelo trabalho. Sugestão: ${SALARIO_MINIMO_FMT}+`
        : descricao;
      setTimeout(() => {
        setCurrencyModal({
          // Abre VAZIO: com value '0' o cursor caía depois do zero e "89,90" virava "089,90".
          title: tituloModal, value: '', prefix: 'R$', placeholder: placeholderInicial,
          onConfirm: async (val) => {
            const parsed = parseMoney(val);
            const v = Number.isFinite(parsed) ? parsed : 0;
            // APP-33 — warnings pró-labore (não bloqueante)
            if (isProLabore) {
              if (v === 0) {
                Alert.alert(
                  'Pró-labore zerado',
                  'Seu trabalho também tem custo; coloque pelo menos um valor simbólico, que depois você ajusta.',
                  [
                    { text: 'Voltar e ajustar', style: 'cancel' },
                    { text: 'Salvar zerado mesmo assim', onPress: async () => {
                      const dbx = await getDatabase();
                      await dbx.runAsync('UPDATE despesas_fixas SET valor = ? WHERE id = ?', [v, newId]);
                      const msg = await tirarEstimativaSeConta(dbx, { descricao }, v);
                      setCurrencyModal(null);
                      showSaved(msg);
                      loadData();
                    } },
                  ]
                );
                return;
              }
              if (v > 0 && v < SALARIO_MINIMO_VIGENTE) {
                Alert.alert(
                  'Abaixo do salário mínimo',
                  `Esse valor está abaixo do salário mínimo vigente (${SALARIO_MINIMO_FMT}). Pode salvar mesmo assim, mas considere se o seu trabalho não vale ao menos isso.`,
                  [
                    { text: 'Cancelar', style: 'cancel' },
                    { text: 'Salvar mesmo assim', onPress: async () => {
                      const dbx = await getDatabase();
                      await dbx.runAsync('UPDATE despesas_fixas SET valor = ? WHERE id = ?', [v, newId]);
                      const msg = await tirarEstimativaSeConta(dbx, { descricao }, v);
                      setCurrencyModal(null);
                      showSaved(msg);
                      loadData();
                    } },
                  ]
                );
                return;
              }
            }
            const dbx = await getDatabase();
            await dbx.runAsync('UPDATE despesas_fixas SET valor = ? WHERE id = ?', [v, newId]);
            const msg = await tirarEstimativaSeConta(dbx, { descricao }, v);
            setCurrencyModal(null);
            showSaved(msg);
            loadData();
          },
        });
      }, 300);
    }
  }

  async function adicionarSugestaoVariavel(descricao) {
    if (despesasVariaveis.some(d => d.descricao.toLowerCase() === descricao.toLowerCase())) return;
    if (ehTaxaCartao(descricao) && despesasVariaveis.some(d => ehTaxaCartao(d.descricao))) {
      return Alert.alert('Só uma taxa de cartão', 'Você já tem uma taxa de cartão/maquininha. Use SÓ UMA, com a MAIOR taxa que você cobra.');
    }
    const db = await getDatabase();
    const result = await db.runAsync('INSERT INTO despesas_variaveis (descricao, percentual) VALUES (?, ?)', [descricao, 0]);
    await loadData();
    // Auto-open value modal
    const newId = result?.lastInsertRowId;
    if (newId) {
      setTimeout(() => {
        setCurrencyModal({
          title: descricao, value: '', suffix: '%', placeholder: '0,00',
          onConfirm: async (val) => {
            const p = parseNum(val);
            const v = Number.isFinite(p) ? p / 100 : 0;
            const dbx = await getDatabase();
            await dbx.runAsync('UPDATE despesas_variaveis SET percentual = ? WHERE id = ?', [v, newId]);
            setCurrencyModal(null);
            showSaved();
            loadData();
          },
        });
      }, 300);
    }
  }

  const totalFixas = despesasFixas.reduce((acc, d) => acc + (Number.isFinite(d.valor) ? d.valor : 0), 0);
  const totalVariaveis = despesasVariaveis.reduce((acc, d) => acc + (Number.isFinite(d.percentual) ? d.percentual : 0), 0);
  const mesesComFat = faturamento.filter(f => Number.isFinite(f.valor) && f.valor > 0);
  const faturamentoMedio = mesesComFat.length > 0
    ? mesesComFat.reduce((acc, f) => acc + f.valor, 0) / mesesComFat.length : 0;
  const despFixasPerc = calcDespesasFixasPercentual(totalFixas, faturamentoMedio);
  const lucroPercRaw = parseNum(lucroDesejado);
  const lucroPerc = Number.isFinite(lucroPercRaw) ? lucroPercRaw / 100 : 0;
  const markup = calcMarkup(despFixasPerc, totalVariaveis, lucroPerc);
  // custoBruto = quanto sobra do preço para o ingrediente após deduzir despesas/lucro.
  // Se >= 1 → modelo inviável (despesas + lucro absorvem 100%+ do preço).
  const custoBruto = 1 - despFixasPerc - totalVariaveis - lucroPerc;
  const custoMaxPerc = Math.max(0, custoBruto);
  const modeloInviavel = Number.isFinite(custoBruto) && custoBruto <= 0 && (despFixasPerc > 0 || totalVariaveis > 0 || lucroPerc > 0);
  const markupValido = Number.isFinite(markup) && markup > 0;
  // Sem "∞": quando custos + lucro ≥ 100% o dono vê uma frase que explica o que fazer.
  // Perdas (margem de segurança) também multiplicam o custo no preço
  // (calcPrecoSugerido: custo × (1 + perdas) × markup): o multiplicador mostrado
  // é o que de fato vira preço.
  const perdasPercRaw = parseDecimalBR(margemSeguranca);
  // Perdas exatas do banco (as 2 partes combinadas); o texto arredondado só se ainda não leu.
  const perdasPerc = finEstado && finEstado.perdas != null ? Math.max(0, Number(finEstado.perdas) || 0)
    : Number.isFinite(perdasPercRaw) && perdasPercRaw > 0 ? perdasPercRaw / 100 : 0;
  const markupDisplay = markupValido ? formatMarkup(markup * (1 + perdasPerc)) : MARKUP_NAO_FECHA;
  // Rodada 5 (H07/H08/H16): sem "multiplicador"; frase com o número de vezes.
  const vezesCusto = markupValido ? (markup * (1 + perdasPerc)).toFixed(1).replace('.', ',') : null;
  // Tour 7 (I08): sem vendas do mês nem custos do mês o "1,2 vezes" saía só do
  // lucro padrão — número inventado numa conta vazia. Sem esses dados, um
  // convite neutro no lugar do número.
  const semDadosVezes = !(faturamentoMedio > 0) || !(totalFixas > 0);
  const fraseVezes = semDadosVezes
    ? 'Preencha quanto o negócio vende e os custos do mês para ver quanto o seu preço fica acima do custo.'
    : vezesCusto ? `Seu preço fica cerca de ${vezesCusto} vezes o custo dos ingredientes.` : MARKUP_NAO_FECHA;

  // Tour v5 (219/220/337): UMA Precí no topo, e a fala dela leva o veredito
  // (o que falta preencher, custos do mês em atenção/críticos, preço que não
  // fecha). Saudável: dica da vez (src/data/dicas/gestao.js, chave 'financeiro').
  const saudeCustos = faturamentoMedio > 0 ? saudeCustosDoMes(despesasFixas, faturamentoMedio) : null;
  const falaPreci = (() => {
    const f = falaFinanceiro({
      status: finStatus,
      faltaImposto: !!(finStatus && finStatus.completo && faltaImpostoAoCompletar(finStatus, regimeAtual())),
      inviavel: modeloInviavel,
      faixa: saudeCustos ? (saudeCustos.faixa || 'saudavel') : null,
      percCustos: saudeCustos ? saudeCustos.percTotal : 0,
    });
    if (!f) return null;
    if (f.tipo === 'falta') return f;
    if (f.tipo === 'imposto') return { ...f, botao: { texto: 'Escolher', onPress: () => setAberta('imposto') } };
    if (f.tipo === 'saudavel') {
      const base = dicaDaVez && dicaDaVez.texto ? { texto: dicaDaVez.texto, reacao: dicaDaVez.reacao || 'dica' } : f;
      return markupValido ? { ...base, botao: { texto: 'Entender a conta', onPress: () => setAjuda(AJUDA_FINANCEIRO.vezes) } } : base;
    }
    return { ...f, botao: { texto: 'Quanto é bom?', onPress: () => setAjuda(AJUDA_FINANCEIRO.custos) } };
  })();

  // Custos por venda que não são taxa do cartão/Pix nem imposto (esses têm caixa própria).
  const outrosVariaveis = despesasVariaveis.filter((d) => !categoriaVariavel(d.descricao));
  const totalOutrosVar = outrosVariaveis.reduce((acc, d) => acc + (Number.isFinite(d.percentual) ? d.percentual : 0), 0);

  const faturamentoOrdenado = [...faturamento].sort((a, b) => mesesCurtos.indexOf(a.mes) - mesesCurtos.indexOf(b.mes));

  // ===== SUMMARY PANEL =====
  // `fullWidth`: no wizard (resumo) o painel ocupa a coluna inteira, sem sticky.
  function SummaryPanel({ fullWidth = false } = {}) {
    const slices = [
      // Tour 14: esta barra é a META (preço sugerido), não o resultado de
      // hoje. "Seu lucro R$ 15" aqui contra "Lucro R$ 17" nos Relatórios
      // (preços reais) parecia contradição; agora os rótulos dizem que é o
      // planejado e a legenda soma R$ 100 pelo maior resto.
      { label: 'Ingredientes', value: custoMaxPerc, color: colors.primary },
      { label: 'Contas do mês e seu salário', value: despFixasPerc, color: colors.coral },
      // Tour v6 (061): no MEI o imposto é o DAS (contas do mês); aqui só taxas.
      { label: rotuloTaxasDaVenda(despesasVariaveis), value: totalVariaveis, color: colors.purple },
      { label: 'Lucro que você quer', value: lucroPerc, color: colors.success },
    ].filter(sl => sl.value > 0);
    const total = slices.reduce((a, sl) => a + sl.value, 0);
    const reaisSlices = arredondarSomando(slices.map((sl) => sl.value * 100), Math.round(total * 100));
    // Celular (fora do wizard): começa recolhido, mostrando só o multiplicador.
    const recolhivel = !isDesktop && !fullWidth;
    const mostrarDetalhe = !recolhivel || resumoAberto;

    return (
      <View style={[s.summaryPanel, isDesktop && !fullWidth && s.summaryPanelDesktop]}>
        {recolhivel ? (
          <TouchableOpacity
            style={s.summaryHeaderRow}
            onPress={() => setResumoAberto(v => !v)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={{ expanded: resumoAberto }}
            accessibilityLabel={resumoAberto ? 'Recolher seu resumo' : 'Ver seu resumo'}
          >
            <View style={{ flex: 1 }}>
              <Text style={[s.summaryTitle, { marginBottom: 0 }]}>Seu resumo</Text>
              {markupValido && !semDadosVezes && !resumoAberto && (
                <Text style={s.summaryHeaderHint}>{fraseVezes}</Text>
              )}
            </View>
            <Icon name={resumoAberto ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        ) : (
          <Text style={s.summaryTitle}>Seu resumo</Text>
        )}

        {mostrarDetalhe && (<>
        {/* Tour v5 (220, "bem bagunçado"): menos caixas e hierarquia clara.
            O veredito (selo Atenção/Crítico) e as ajudas dos "?" foram para a
            Precí do topo; aqui ficam a frase das vezes, os custos do mês numa
            linha só e a barra de cada R$ 100 com as 4 linhas. */}
        <Text style={[s.vezesText, !markupValido && !semDadosVezes && { color: colors.error }]}>{fraseVezes}</Text>
        {(() => {
          if (!saudeCustos) return null;
          // Rodada 5 (H02): o número é contas + salário, o mesmo "Contas do
          // mês e seu salário" da barra logo abaixo. Cor da faixa no número.
          const faixa = saudeCustos.faixa || 'saudavel';
          const cor = faixa === 'saudavel' ? colors.success : faixa === 'atencao' ? colors.warningDark : colors.warning;
          const reais = (v) => formatCurrency(Math.round(v || 0)).replace(/,00$/, '');
          return (
            <View style={s.custosLinha}>
              <Text style={s.custosTitulo}>
                Custos do mês: <Text style={{ color: cor }}>{formatPercentBR(saudeCustos.percTotal * 100, 0)}</Text> do que você vende
              </Text>
              <Text style={s.custosConta}>
                {reais(saudeCustos.contas)} de contas e {reais(saudeCustos.salario)} do seu salário, de {reais(faturamentoMedio)} vendidos
              </Text>
            </View>
          );
        })()}

        {/* Composition bar */}
        {total > 0 && (
          <View style={s.compositionSection}>
            <Text style={s.compositionTitle}>Sua meta: de cada R$ 100 que você vende</Text>
            <View style={s.stackedBar}>
              {slices.map((sl, i) => (
                <View key={i} style={{
                  flex: sl.value / total,
                  height: 12,
                  backgroundColor: sl.color,
                  borderTopLeftRadius: i === 0 ? 6 : 0,
                  borderBottomLeftRadius: i === 0 ? 6 : 0,
                  borderTopRightRadius: i === slices.length - 1 ? 6 : 0,
                  borderBottomRightRadius: i === slices.length - 1 ? 6 : 0,
                }} />
              ))}
            </View>
            <View style={s.legendRow}>
              {slices.map((sl, i) => (
                <View key={i} style={s.legendItem}>
                  <View style={[s.legendDot, { backgroundColor: sl.color }]} />
                  <Text style={s.legendLabel}>{sl.label}</Text>
                  <Text style={s.legendValue}>R$ {reaisSlices[i]}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        </>)}

        {modeloInviavel && (
          <View style={s.inviabilityBanner}>
            <Icon name="alert-triangle" size={16} color={colors.error} style={{ marginRight: 6 }} />
            <Text style={s.inviabilityText}>
              {MARKUP_NAO_FECHA} (Hoje somam {formatPercent(despFixasPerc + totalVariaveis + lucroPerc)}.)
            </Text>
          </View>
        )}

        {/* Fora do passo a passo, quem diz o que falta é a Precí do topo. */}
        {fullWidth && finStatus && !finStatus.completo && (
          <View style={s.summaryWarning}>
            <Icon name="info" size={13} color={colors.primary} style={{ marginRight: 4 }} />
            <Text style={s.summaryWarningText}>{textoPendenciaFinanceiro(finStatus) || 'Preencha os 4 passos para o preço sugerido ficar certo.'}</Text>
          </View>
        )}
      </View>
    );
  }

  // ===== MARKUP PREVIEW (STEP 1 e wizard) =====
  function renderMarkupPreview() {
    return (
      <View style={s.markupPreview}>
        {/* Tour v6 (B3): sem o raio (não dizia nada); a frase basta. */}
        <Text style={s.markupPreviewText}>
          <Text style={{ color: markupValido || semDadosVezes ? colors.text : colors.error }}>{fraseVezes}</Text>
        </Text>
      </View>
    );
  }

  // ===== WIZARD GUIADO (design .specs/plans/wizard-financeiro.design.md) =====
  // Entrada: loadData() na 1ª carga com financeiro incompleto, ou "Configurar com
  // ajuda". Saída: "Ver formulário completo" (pula) ou "Concluir" no resumo.
  function abrirWizard() {
    setWizardLucroInput(lucroDesejado ? String(lucroDesejado).replace('.', ',') : '');
    setWizardFatInput(faturamentoMedioInput);
    setWizardStep(Math.max(0, primeiroPassoPendente(finStatus)));
    setWizardMode('steps');
  }

  function fecharWizard() {
    setWizardMode(null);
    // "Concluir"/"Ver formulário completo": relê o status (e avisa o banner
    // global e a Home) em vez de confiar no último que a tela viu.
    loadData();
  }

  async function avancarWizard() {
    const step = WIZARD_STEPS[wizardStep];
    if (!step) return fecharWizard();
    setWizardErro('');
    const vazio = (str) => !String(str ?? '').trim();
    let status = finStatus;
    if (step.key === 'lucro') {
      const r = validarLucroInput(wizardLucroInput);
      if (!r.ok) {
        if (vazio(wizardLucroInput)) return setWizardTentativa(step.key);
        return setWizardErro(r.erro);
      }
      // 0% digitado: mostra o pendente direto (o status salvo pode ainda ter a margem antiga).
      if (!(r.valor > 0)) return setWizardErro(step.pendente);
      status = await persistLucro(wizardLucroInput);
      if (!status) return;
    } else if (step.key === 'faturamento') {
      const r = validarFaturamentoInput(wizardFatInput);
      if (!r.ok) {
        if (vazio(wizardFatInput) || r.valor === 0) return setWizardTentativa(step.key);
        return setWizardErro(r.erro);
      }
      status = await salvarFaturamentoMedio(wizardFatInput);
      if (!status) return;
    }
    // Todos os passos são obrigatórios (custos inclusive): sem item, não avança.
    // O motivo aparece inline, perto do Continuar (mensagemPendenteWizard).
    if (!passoConcluido(status, step.key)) {
      return setWizardTentativa(step.key);
    }
    setWizardTentativa(null);
    if (wizardStep >= WIZARD_STEPS.length - 1) setWizardMode('resumo');
    else setWizardStep(wizardStep + 1);
  }

  function voltarWizard() {
    setWizardTentativa(null);
    setWizardErro('');
    if (wizardMode === 'resumo') { setWizardMode('steps'); setWizardStep(WIZARD_STEPS.length - 1); return; }
    if (wizardStep > 0) setWizardStep(wizardStep - 1);
  }

  function WizardContent() {
    const isResumo = wizardMode === 'resumo';
    const step = WIZARD_STEPS[wizardStep] || WIZARD_STEPS[0];
    const total = WIZARD_STEPS.length;
    const progresso = isResumo ? 1 : wizardStep / total;
    // Rodada 5 (I08): "Continuar" só liga com o passo respondido.
    const preenchido = (str) => !!String(str ?? '').trim();
    const podeContinuar = step.key === 'lucro' ? preenchido(wizardLucroInput)
      : step.key === 'faturamento' ? preenchido(wizardFatInput)
      : passoConcluido(finStatus, step.key);
    return (
      <View style={s.wizardWrap}>
        <View style={s.wizardTop}>
          <Text style={s.wizardProgress}>{isResumo ? 'Pronto' : wizardProgressLabel(wizardStep, total, finStatus)}</Text>
          <TouchableOpacity
            onPress={fecharWizard}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Ver formulário completo"
          >
            <Text style={s.wizardLink}>Ver formulário completo</Text>
          </TouchableOpacity>
        </View>
        <View style={[s.progressBarBg, { marginBottom: spacing.md }]}>
          <View style={[s.progressBarFill, { width: `${progresso * 100}%`, backgroundColor: colors.primary }]} />
        </View>

        {isResumo ? (
          <View>
            <Text style={s.wizardTitle}>{faltaImpostoAoCompletar(finStatus, regimeAtual()) ? 'Quase pronto' : 'Tudo pronto'}</Text>
            <Text style={s.wizardHelp}>
              {faltaImpostoAoCompletar(finStatus, regimeAtual())
                ? verboDoAparelho('Falta só dizer como você paga imposto: toque em Concluir e escolha em “Como você paga imposto”.')
                : 'Esses números guiam o preço de cada produto. Ajuste quando quiser.'}
            </Text>
            {SummaryPanel({ fullWidth: true })}
            <TouchableOpacity
              style={s.wizardPrimaryBtn}
              activeOpacity={0.8}
              onPress={fecharWizard}
              accessibilityRole="button"
              accessibilityLabel="Concluir configuração e ver o formulário completo"
            >
              <Icon name="check" size={18} color="#fff" style={{ marginRight: 8 }} />
              <Text style={s.wizardPrimaryBtnText}>Concluir</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.wizardBackBtn}
              onPress={voltarWizard}
              accessibilityRole="button"
              accessibilityLabel="Voltar ao passo anterior"
            >
              <Text style={s.wizardBackText}>Voltar</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={s.stepCard}>
            <View style={s.stepBody}>
              <Text style={s.wizardTitle}>{step.titulo}</Text>
              <Text style={s.wizardHelp}>{step.ajuda}</Text>
              <Text style={s.wizardExample}>{step.exemplo}</Text>

              {step.key === 'lucro' && (
                <View>
                  <View style={s.wizardInputRow}>
                    <TextInput
                      style={s.wizardInput}
                      value={wizardLucroInput}
                      onChangeText={(t) => { setWizardLucroInput((ant) => aceitarDigitacaoPercentual(ant, t)); setWizardTentativa(null); setWizardErro(''); }}
                      keyboardType="decimal-pad"
                      placeholder="ex.: 15"
                      placeholderTextColor={colors.disabled}
                      accessibilityLabel="Margem de lucro em porcentagem"
                    />
                    <Text style={s.wizardInputUnit}>%</Text>
                  </View>
                  {!!exemploMargemEmReais(wizardLucroInput) && (
                    <Text style={s.fieldMicroCopy}>{exemploMargemEmReais(wizardLucroInput)}</Text>
                  )}
                  <View style={[s.suggestionsRow, { marginBottom: spacing.sm }]}>
                    {SUGESTOES_LUCRO.map(p => (
                      <TouchableOpacity
                        key={p}
                        style={s.suggestionChip}
                        onPress={() => { setWizardLucroInput(String(p)); persistLucro(String(p)); }}
                        accessibilityRole="button"
                        accessibilityLabel={`Usar margem de ${p} por cento`}
                      >
                        <Text style={s.suggestionChipText}>{p}%</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {lucroPerc > 0 && renderMarkupPreview()}
                </View>
              )}

              {step.key === 'faturamento' && (
                <View>
                  <View style={s.wizardInputRow}>
                    <Text style={s.wizardInputUnit}>R$</Text>
                    <TextInput
                      style={s.wizardInput}
                      value={wizardFatInput}
                      onChangeText={(t) => { setWizardFatInput((ant) => aceitarDigitacaoDinheiro(ant, t)); setWizardTentativa(null); setWizardErro(''); }}
                      keyboardType="decimal-pad"
                      placeholder="ex.: 15.000"
                      placeholderTextColor={colors.disabled}
                      accessibilityLabel="Faturamento médio por mês em reais"
                    />
                  </View>
                  <Text style={s.fieldMicroCopy}>Varia muito de um mês para o outro? Preencha mês a mês no formulário completo.</Text>
                </View>
              )}

              {step.key === 'fixas' && renderFixasBody()}
              {step.key === 'variaveis' && renderVariaveisBody()}
            </View>
          </View>
        )}

        {/* Tour v5: o Continuar ficava cinza sem dizer por quê. */}
        {!isResumo && !wizardErro && !mensagemPendenteWizard(finStatus, step.key, wizardTentativa) && motivoContinuarDesligado(step.key, podeContinuar) ? (
          <Text style={[s.fieldMicroCopy, { marginTop: spacing.sm }]} accessibilityLiveRegion="polite">{motivoContinuarDesligado(step.key, podeContinuar)}</Text>
        ) : null}
        {!isResumo && (wizardErro || mensagemPendenteWizard(finStatus, step.key, wizardTentativa)) ? (
          <View style={s.wizardPendente} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Icon name="alert-circle" size={14} color={colors.error} style={{ marginRight: 6, marginTop: 1 }} />
            <Text style={s.wizardPendenteText}>
              {wizardErro || mensagemPendenteWizard(finStatus, step.key, wizardTentativa)}
            </Text>
          </View>
        ) : null}

        {!isResumo && (
          <View style={s.wizardNav}>
            {wizardStep > 0 ? (
              <TouchableOpacity
                style={s.wizardBackBtn}
                onPress={voltarWizard}
                accessibilityRole="button"
                accessibilityLabel="Voltar ao passo anterior"
              >
                <Text style={s.wizardBackText}>Voltar</Text>
              </TouchableOpacity>
            ) : <View />}
            <TouchableOpacity
              style={[s.wizardPrimaryBtn, !podeContinuar && s.wizardPrimaryBtnOff]}
              activeOpacity={0.8}
              onPress={avancarWizard}
              disabled={!podeContinuar}
              accessibilityRole="button"
              accessibilityState={{ disabled: !podeContinuar }}
              accessibilityLabel="Continuar para o próximo passo"
            >
              <Text style={s.wizardPrimaryBtnText}>Continuar</Text>
              <Icon name="arrow-right" size={18} color="#fff" style={{ marginLeft: 8 }} />
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  // ===== CORPO COMPARTILHADO: custos do mês / custos por venda =====
  // Usado pelo formulário completo (STEP 3/4) e pelo wizard (passos 3/4) — a
  // lógica de sugestão, tabela, adição inline e total vive UMA vez aqui.
  // Invocar como função ({renderFixasBody()}), nunca como <Componente /> — ver
  // nota da Sessão 28.50 sobre perda de foco do TextInput.
  // Rodada 4 (B53/B54): as contas comuns já aparecem com R$ 0,00; a pessoa
  // toca na que tem e digita o valor. Saíram os ~45 chips de sugestão.
  function editarContaComum(conta) {
    setCurrencyModal({
      title: conta.rotulo,
      value: conta.valor > 0 ? String(conta.valor).replace('.', ',') : '',
      prefix: 'R$',
      placeholder: conta.chave === 'salario' ? String(SALARIO_MINIMO_VIGENTE).replace('.', ',') : '0,00',
      onConfirm: async (val) => {
        try {
          // Tour v5: OK com o salário vazio usa a sugestão em cinza (antes gravava R$ 0,00).
          const v = valorContaConfirmado(val, { sugestao: conta.chave === 'salario' ? SALARIO_MINIMO_VIGENTE : null });
          const db = await getDatabase();
          if (conta.despesa) {
            await db.runAsync('UPDATE despesas_fixas SET valor = ? WHERE id = ?', [v, conta.despesa.id]);
          } else if (v > 0) {
            await db.runAsync('INSERT INTO despesas_fixas (descricao, valor) VALUES (?, ?)', [conta.rotulo, v]);
          }
          const msg = await tirarEstimativaSeConta(db, conta.despesa || { descricao: conta.rotulo }, v);
          setCurrencyModal(null);
          showSaved(msg);
          loadData();
        } catch (e) {
          if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.editarContaComum]', e);
          showError('Não foi possível salvar. Tente de novo.');
        }
      },
    });
  }

  function linhaConta({ key, rotulo, valorTexto, preenchido, onEditar, onExcluir, detalhe }) {
    return (
      <View key={key} style={s.contaRow}>
        <TouchableOpacity
          style={s.contaRowToque}
          onPress={onEditar}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${rotulo}: ${valorTexto}.${detalhe ? ` ${detalhe}.` : ''} Tocar para mudar`}
        >
          {detalhe ? (
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[s.contaNome, { flex: 0 }]} numberOfLines={2}>{rotulo}</Text>
              <Text style={s.contaDetalhe} numberOfLines={2}>{detalhe}</Text>
            </View>
          ) : (
            <Text style={s.contaNome} numberOfLines={2}>{rotulo}</Text>
          )}
          <Text style={[s.contaValor, preenchido && s.contaValorPreenchido]}>{valorTexto}</Text>
          {/* Tour v6 (B3): lápis visível (era 13 px bege, sumia ao lado do valor). */}
          <Icon name="edit-2" size={16} color={colors.primary} />
        </TouchableOpacity>
        {onExcluir ? (
          <TouchableOpacity
            style={s.despDeleteBtn}
            onPress={onExcluir}
            hitSlop={{ ...hitSlopPara(26), left: spacing.xs }}
            accessibilityRole="button"
            accessibilityLabel={`Excluir ${rotulo}`}
          >
            <Icon name="trash-2" size={14} color={colors.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  function renderFixasBody() {
    const { comuns, outras } = montarContasDoMes(despesasFixas);
    return (
      <View>
        {/* Tour v5 (234): as 2 legendas cinzas viraram uma fala da Precí
            (a folha e o passo do guiado têm a sua, a tela fica por trás). */}
        <PreciDica naJanela texto={FALA_FOLHA_CUSTOS} reacao="contas" style={{ marginBottom: spacing.sm }} />
        <View style={s.contaLista}>
          {comuns.map((c) => linhaConta({
            key: c.chave,
            rotulo: c.rotulo,
            valorTexto: formatCurrency(c.valor),
            preenchido: c.valor > 0,
            onEditar: () => editarContaComum(c),
          }))}
          {outras.filter((d) => categoriaFixa(d.descricao) !== 'das' && !(ehEstimativaDoComeco(d) && !(Number(d.valor) > 0))).map((d) => linhaConta({
            key: `d${d.id}`,
            rotulo: ehEstimativaDoComeco(d) ? ROTULO_ESTIMATIVA : d.descricao,
            detalhe: ehEstimativaDoComeco(d) ? DETALHE_ESTIMATIVA : null,
            valorTexto: formatCurrency(Number.isFinite(d.valor) ? d.valor : 0),
            preenchido: d.valor > 0,
            onEditar: () => editarContaComum({ chave: `d${d.id}`, rotulo: d.descricao, despesa: d, valor: Number.isFinite(d.valor) ? d.valor : 0 }),
            onExcluir: () => removerDespesaFixa(d.id, d.descricao),
          }))}
        </View>

        {/* Rodada 6 (H04b): o DAS só aparece para quem disse que é MEI, como
            linha informativa; o valor muda em "Como você paga imposto". */}
        {regimeAtual() === 'mei' ? (() => {
          const das = outras.filter((d) => categoriaFixa(d.descricao) === 'das').reduce((a, d) => a + (Number(d.valor) || 0), 0);
          if (!(das > 0)) return null;
          return (
            <TouchableOpacity
              style={s.contaRow}
              onPress={() => setAberta('imposto')}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Imposto do MEI, DAS: ${formatCurrency(das)}. Muda em Como você paga imposto`}
            >
              <View style={[s.contaRowToque, { flexDirection: 'row' }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.contaNome} numberOfLines={1}>Imposto do MEI (DAS)</Text>
                  <Text style={s.contaNomeSub} numberOfLines={1}>Muda em “Como você paga imposto”</Text>
                </View>
                <Text style={[s.contaValor, s.contaValorPreenchido]}>{formatCurrency(das)}</Text>
                <Icon name="chevron-right" size={14} color={colors.textSecondary} />
              </View>
            </TouchableOpacity>
          );
        })() : null}

        {mostrarNovaFixa ? (
          <View style={s.addRow}>
            <CampoAdicionar
              style={[s.addInput, { flex: 1 }]}
              value={novaFixa.descricao}
              onChangeText={(v) => setNovaFixa(prev => ({ ...prev, descricao: v }))}
              placeholder="Nome da conta"
              placeholderTextColor={colors.placeholder}
              autoFocus
            />
            <TouchableOpacity
              style={s.addValueBtn}
              accessibilityRole="button"
              accessibilityLabel="Valor da nova conta"
              onPress={() => setCurrencyModal({
                title: novaFixa.descricao || 'Valor da conta',
                value: novaFixa.valor,
                prefix: 'R$',
                placeholder: '0,00',
                onConfirm: (val) => {
                  setNovaFixa(prev => ({ ...prev, valor: val }));
                  setCurrencyModal(null);
                },
              })}
            >
              <Text style={[s.addValueText, novaFixa.valor ? s.addValueTextFilled : null]}>
                {novaFixa.valor ? `R$ ${novaFixa.valor}` : 'R$ 0,00'}
              </Text>
            </TouchableOpacity>
            <PressableAnimado
              style={[s.addCircleBtn, pulsoNovaFixa.estilo]}
              onPress={salvarNovaFixa}
              onPressIn={pulsoNovaFixa.aoPressionar}
              onPressOut={pulsoNovaFixa.aoSoltar}
              disabled={pulsoNovaFixa.mostrando}
              accessibilityRole="button"
              accessibilityLabel={pulsoNovaFixa.mostrando ? 'Conta salva' : 'Salvar a nova conta'}
            >
              <Icon name="check" size={18} color="#fff" />
            </PressableAnimado>
          </View>
        ) : (
          <TouchableOpacity
            style={s.addOutraBtn}
            onPress={() => setMostrarNovaFixa(true)}
            accessibilityRole="button"
            accessibilityLabel="Adicionar outra conta"
          >
            <Icon name="plus" size={14} color={colors.primary} />
            <Text style={s.addOutraTexto}>Adicionar outra conta</Text>
          </TouchableOpacity>
        )}

        <View style={s.totalRow}>
          <Text style={s.totalLabel}>Total por mês</Text>
          <Text style={s.totalValue}>{formatCurrency(totalFixas)}</Text>
        </View>
        {faturamentoMedio > 0 && (
          <Text style={s.totalSub}>São {formatPercent(despFixasPerc)} do que o negócio vende por mês</Text>
        )}
      </View>
    );
  }

  // Rodada 4 (B58): "Outros custos por venda" no mesmo jeito das contas do
  // mês: os mais comuns já listados com 0%, mais "Adicionar outro custo".
  function editarCustoPorVenda(c) {
    setCurrencyModal({
      title: c.rotulo,
      value: c.percentual > 0 ? String(Math.round(c.percentual * 10000) / 100).replace('.', ',') : '',
      suffix: '%',
      placeholder: '0',
      onConfirm: async (val) => {
        try {
          const p = parseNum(val);
          const v = Number.isFinite(p) ? p / 100 : 0;
          const db = await getDatabase();
          if (c.despesa) {
            await db.runAsync('UPDATE despesas_variaveis SET percentual = ? WHERE id = ?', [v, c.despesa.id]);
          } else if (v > 0) {
            await db.runAsync('INSERT INTO despesas_variaveis (descricao, percentual) VALUES (?, ?)', [c.rotulo, v]);
          }
          setCurrencyModal(null);
          showSaved('Salvo');
          loadData();
        } catch (e) {
          if (typeof console !== 'undefined' && console.error) console.error('[FinanceiroConfigScreen.editarCustoPorVenda]', e);
          showError('Não foi possível salvar. Tente de novo.');
        }
      },
    });
  }

  function renderOutrosBody() {
    const { comuns, outras } = montarOutrosCustosPorVenda(outrosVariaveis);
    // Rodada 6 (H05): linha antiga de taxa de app de delivery continua aqui
    // (o valor não some), com um aviso para mover para a aba Delivery.
    const temTaxaDelivery = outras.some((d) => pareceTaxaDelivery(d.descricao) && Number(d.percentual) > 0);
    return (
      <View>
        {temTaxaDelivery ? (
          <Text style={[s.contaDica, { color: colors.warning }]}>Você tem uma taxa de app de delivery aqui; ela entra em toda venda, até no balcão. Se ela é só do app, apague aqui e coloque na aba Delivery.</Text>
        ) : null}
        <View style={s.contaLista}>
          {comuns.map((c) => linhaConta({
            key: c.chave,
            rotulo: c.rotulo,
            valorTexto: formatPercent(c.percentual),
            preenchido: c.percentual > 0,
            onEditar: () => editarCustoPorVenda(c),
          }))}
          {outras.map((d) => linhaConta({
            key: `v${d.id}`,
            rotulo: d.descricao,
            valorTexto: formatPercent(Number.isFinite(d.percentual) ? d.percentual : 0),
            preenchido: d.percentual > 0,
            onEditar: () => editarCustoPorVenda({ rotulo: d.descricao, despesa: d, percentual: Number.isFinite(d.percentual) ? d.percentual : 0 }),
            onExcluir: () => removerDespesaVariavel(d.id, d.descricao),
          }))}
        </View>
        {mostrarNovaVariavel ? (
          <View style={s.addRow}>
            <CampoAdicionar
              style={[s.addInput, { flex: 1 }]}
              value={novaVariavel.descricao}
              onChangeText={(v) => setNovaVariavel(prev => ({ ...prev, descricao: v }))}
              placeholder="Nome do custo"
              placeholderTextColor={colors.placeholder}
              autoFocus
            />
            <TouchableOpacity
              style={s.addValueBtn}
              accessibilityRole="button"
              accessibilityLabel="Percentual do novo custo"
              onPress={() => setCurrencyModal({
                title: novaVariavel.descricao || 'Quanto sai de cada venda',
                value: novaVariavel.percentual,
                suffix: '%',
                placeholder: '0',
                onConfirm: (val) => {
                  setNovaVariavel(prev => ({ ...prev, percentual: val }));
                  setCurrencyModal(null);
                },
              })}
            >
              <Text style={[s.addValueText, novaVariavel.percentual ? s.addValueTextFilled : null]}>
                {novaVariavel.percentual ? `${novaVariavel.percentual}%` : '0%'}
              </Text>
            </TouchableOpacity>
            <PressableAnimado
              style={[s.addCircleBtn, pulsoNovaVariavel.estilo]}
              onPress={() => salvarNovaVariavel(true)}
              onPressIn={pulsoNovaVariavel.aoPressionar}
              onPressOut={pulsoNovaVariavel.aoSoltar}
              disabled={pulsoNovaVariavel.mostrando}
              accessibilityRole="button"
              accessibilityLabel={pulsoNovaVariavel.mostrando ? 'Custo salvo' : 'Salvar o novo custo'}
            >
              <Icon name="check" size={18} color="#fff" />
            </PressableAnimado>
          </View>
        ) : (
          <TouchableOpacity
            style={s.addOutraBtn}
            onPress={() => setMostrarNovaVariavel(true)}
            accessibilityRole="button"
            accessibilityLabel="Adicionar outro custo"
          >
            <Icon name="plus" size={14} color={colors.primary} />
            <Text style={s.addOutraTexto}>Adicionar outro custo</Text>
          </TouchableOpacity>
        )}
        <View style={s.totalRow}>
          <Text style={s.totalLabel}>Sai de cada venda</Text>
          <Text style={s.totalValue}>{formatPercent(totalOutrosVar)}</Text>
        </View>
      </View>
    );
  }

  // soOutros: no formulário em acordeão as taxas do cartão/Pix e o imposto
  // têm caixa própria e ficam fora desta lista. O wizard mostra tudo.
  function renderVariaveisBody({ soOutros = false } = {}) {
    const lista = soOutros ? outrosVariaveis : despesasVariaveis;
    return (
      <View>
        {/* Sugestões como lista selecionável */}
        {(() => {
          // Taxas do cartão/Pix e imposto têm caixa própria: não viram chip.
          const existentes = despesasVariaveis.map(d => normTexto(d.descricao));
          const catsExistentes = new Set(despesasVariaveis.map(d => categoriaVariavel(d.descricao)).filter(Boolean));
          const disponiveis = SUGESTOES_VARIAVEIS.filter(sug => !existentes.includes(normTexto(sug))
            && (soOutros ? !categoriaVariavel(sug) : !catsExistentes.has(categoriaVariavel(sug))));
          if (disponiveis.length === 0) return null;
          return (
            <View style={s.suggestionsList}>
              <Text style={s.suggestionsLabel}>Selecione para adicionar:</Text>
              <View style={s.suggestionsRow}>
                {disponiveis.map(sug => (
                  <TouchableOpacity
                    key={sug}
                    style={s.suggestionChip}
                    onPress={() => adicionarSugestaoVariavel(sug)}
                    accessibilityRole="button"
                    accessibilityLabel={`Adicionar custo por venda: ${sug}`}
                  >
                    <Icon name="plus" size={12} color={colors.primary} />
                    <Text style={s.suggestionChipText}>{sug}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          );
        })()}

        {/* Clean table */}
        {lista.length > 0 && (
          <View style={s.despTable}>
            <View style={s.despTableHeader}>
              <Text style={[s.despTableHeaderText, { flex: 1 }]}>Descrição</Text>
              <Text style={[s.despTableHeaderText, { width: 80, textAlign: 'right' }]}>Percentual</Text>
              <View style={{ width: 32 }} />
            </View>
            {lista.map((d, index) => (
              <View key={d.id} style={[s.despTableRow, index % 2 === 0 && s.despTableRowAlt]}>
                <TouchableOpacity
                  style={{ flex: 1 }}
                  onPress={() => editarDespesaVariavel(d)}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${d.descricao}`}
                >
                  <Text style={s.despTableName} numberOfLines={1}>{d.descricao}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.despTableValueBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar percentual de ${d.descricao}`}
                  onPress={() => setCurrencyModal({
                    title: d.descricao,
                    value: String(((d.percentual || 0) * 100).toFixed(2)).replace('.', ','),
                    suffix: '%',
                    placeholder: '0,00',
                    onConfirm: async (val) => {
                      const p = parseNum(val);
                      const finalPerc = Number.isFinite(p) ? p / 100 : 0;
                      const db = await getDatabase();
                      await db.runAsync('UPDATE despesas_variaveis SET percentual = ? WHERE id = ?',
                        [finalPerc, d.id]);
                      setCurrencyModal(null);
                      showSaved('Salvo');
                      loadData();
                    },
                  })}
                >
                  <Text style={[s.despTableValue, d.percentual > 0 && s.despTableValueFilled]}>
                    {d.percentual > 0 ? formatPercent(d.percentual) : '0%'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.despDeleteBtn}
                  onPress={() => removerDespesaVariavel(d.id, d.descricao)}
                  hitSlop={{ ...hitSlopPara(26), left: spacing.xs }}
                  accessibilityRole="button"
                  accessibilityLabel={`Excluir ${d.descricao}`}
                >
                  <Icon name="trash-2" size={14} color={colors.disabled} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Add inline */}
        <View style={s.addRow}>
          <CampoAdicionar
            style={[s.addInput, { flex: 1 }]}
            value={novaVariavel.descricao}
            onChangeText={(v) => setNovaVariavel(prev => ({ ...prev, descricao: v }))}
            placeholder="Descrição (ex: Comissão)"
            placeholderTextColor={colors.placeholder}
          />
          <TouchableOpacity
            style={s.addValueBtn}
            accessibilityRole="button"
            accessibilityLabel="Informar percentual do novo custo por venda"
            onPress={() => setCurrencyModal({
              title: 'Percentual da despesa',
              value: novaVariavel.percentual,
              suffix: '%',
              placeholder: '0,00',
              onConfirm: (val) => {
                setNovaVariavel(prev => ({ ...prev, percentual: val }));
                setCurrencyModal(null);
              },
            })}
          >
            <Text style={[s.addValueText, novaVariavel.percentual ? s.addValueTextFilled : null]}>
              {novaVariavel.percentual ? `${novaVariavel.percentual}%` : '0%'}
            </Text>
          </TouchableOpacity>
          <PressableAnimado
            style={[s.addCircleBtn, pulsoNovaVariavel.estilo]}
            onPress={() => salvarNovaVariavel(false)}
            onPressIn={pulsoNovaVariavel.aoPressionar}
            onPressOut={pulsoNovaVariavel.aoSoltar}
            disabled={pulsoNovaVariavel.mostrando}
            accessibilityRole="button"
            accessibilityLabel={pulsoNovaVariavel.mostrando ? 'Custo salvo' : 'Adicionar custo por venda'}
          >
            <Icon name={pulsoNovaVariavel.mostrando ? 'check' : 'plus'} size={18} color="#fff" />
          </PressableAnimado>
        </View>

        {/* Total */}
        <View style={s.totalRow}>
          <Text style={s.totalLabel}>Todos os custos por venda</Text>
          <Text style={s.totalValue}>{formatPercent(totalVariaveis)}</Text>
        </View>
      </View>
    );
  }

  // ===== SEÇÕES EM ACORDEÃO (UX 17/12/2026) =====
  // Chamar como função (secao(...)), nunca <Secao />: ver nota da Sessão 28.50.
  // Rodada 4 (B50-B60): lista de seções no estilo dos apps de banco. Cada
  // linha mostra o valor e abre a SUA folha para editar; nada mais abre e
  // fecha no meio da tela (antes a tela pulava ao trocar de caixa).
  const corposSecao = {};
  function secao(chave, { icone, titulo, resumo, pendente }, corpo) {
    corposSecao[chave] = { titulo, corpo };
    return (
      <TouchableOpacity
        key={chave}
        style={s.secaoLinha}
        onPress={() => setAberta(chave)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${titulo}${resumo ? `: ${resumo}` : ''}`}
      >
        {/* Rodada 5 (H01): todos os ícones no mesmo fundo neutro e traço
            primary (antes um quadradinho pastel de cor diferente por linha). */}
        <View style={s.secaoIcone}>
          <Icon name={icone} size={18} color={colors.primary} duotone={false} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.secaoTitulo} numberOfLines={2}>{titulo}</Text>
          {resumo ? <Text style={[s.secaoResumo, pendente && s.secaoResumoPendente]} numberOfLines={2}>{resumo}</Text> : null}
        </View>
        <Icon name="chevron-right" size={18} color={colors.textSecondary} />
      </TouchableOpacity>
    );
  }

  const PAG_PADRAO = { cartao: 0.6, taxaCartao: TAXA_CARTAO_PADRAO, taxaPix: 0 };
  /** O que mudou na folha aberta e ainda não foi salvo (null = nada). */
  function pendenteDaFolha(chave) {
    return respostaPendenteDaFolha(chave, {
      edPag, basePag: partes?.pagamento || PAG_PADRAO, temPag: !!partes?.pagamento,
      edPerdas, basePerdas: { producao: partes?.perdasProducao ?? 0, depois: partes?.perdasDepois ?? 0 }, temPerdas: partes?.perdasProducao != null,
    });
  }

  function renderFolhaSecao() {
    const atual = aberta ? corposSecao[aberta] : null;
    // Tour v5: fechar (X, Fechar, fora, voltar do Android) com o Pix/perdas
    // mudados e sem tocar em "Salvar" salva, em vez de jogar fora.
    const fechar = () => {
      const pend = pendenteDaFolha(aberta);
      const secaoAberta = aberta;
      setAberta(null); setEdPag(null); setEdPerdas(null);
      // 2ª rodada web 26/12: a linha "Adicionar outro custo" não fica aberta ao reabrir.
      setMostrarNovaVariavel(false);
      if (pend) salvarRespostas(pend, secaoAberta === 'perdas' ? 'Perdas salvas' : 'Pagamento salvo');
    };
    return (
      // Tour desktop v6 (#059–#066): no computador a folha de baixo do celular
      // vira uma janela no meio da tela (até 560 de largura).
      <Modal visible={!!atual} transparent animationType={isDesktop ? 'fade' : 'slide'} onRequestClose={fechar}>
        <TecladoNoModal>
          <View style={[s.folhaOverlay, isDesktop && s.folhaOverlayDesktop]}>
            <TouchableOpacity style={isDesktop ? StyleSheet.absoluteFill : { flex: 1 }} activeOpacity={1} onPress={fechar} accessibilityLabel="Fechar" />
            <View style={[s.folha, isDesktop && s.folhaDesktop, { paddingBottom: Math.max(insets?.bottom || 0, spacing.md) }]}>
              <View style={s.folhaHeader}>
                <Text style={s.folhaTitulo} numberOfLines={2}>{atual?.titulo}</Text>
                {/* Tour v8: o toast da tela fica atrás da folha; aqui ele aparece
                    para "Salvo" ser visto quando a conta é editada. Re-check v3
                    (web 24): no cabeçalho, ao lado do título — flutuando sobre a
                    lista ele cobria a linha "Manutenção de equipamentos". */}
                {savedFeedback ? (
                  <View style={s.toastFolha} accessibilityLiveRegion="polite">
                    <Icon name="check-circle" size={14} color="#fff" style={{ marginRight: 6 }} />
                    <Text style={s.toastText} numberOfLines={1}>{savedFeedback}</Text>
                  </View>
                ) : null}
                <TouchableOpacity
                  style={s.folhaFechar}
                  onPress={fechar}
                  hitSlop={hitSlopPara(36)}
                  accessibilityRole="button"
                  accessibilityLabel="Fechar"
                >
                  <Icon name="x" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
              <ScrollView style={s.folhaCorpo} contentContainerStyle={{ paddingBottom: spacing.md }} keyboardShouldPersistTaps="handled">
                {/* Tour v6 (248/255): uma Precí por folha, com uma fala curta da
                    seção ("custos" já tem a dela dentro do corpo). */}
                {atual && FALA_FOLHA[aberta] ? (
                  <PreciDica naJanela texto={FALA_FOLHA[aberta].texto} reacao={FALA_FOLHA[aberta].reacao} style={{ marginBottom: spacing.sm }} />
                ) : null}
                {atual ? atual.corpo() : null}
              </ScrollView>
              <TouchableOpacity style={s.folhaPronto} onPress={fechar} accessibilityRole="button" accessibilityLabel="Fechar e voltar para a lista">
                <Text style={s.folhaProntoTexto} numberOfLines={1}>Fechar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TecladoNoModal>
      </Modal>
    );
  }

  /** 'mei' | 'empresa' | 'nenhum' | null (sem resposta). */
  function regimeAtual() {
    if (finEstado?.mei) return 'mei';
    if (Number(finEstado?.impostoPerc) > 0) return 'empresa';
    return partes?.regime || null;
  }

  function resumoImposto() {
    const r = regimeAtual();
    if (r === 'mei') return `MEI · DAS de ${formatCurrency(finEstado?.das || 0)} por mês`;
    if (r === 'empresa') return `Empresa · ${formatPercentBR((Number(finEstado?.impostoPerc) || 0) * 100, 1)} sobre as vendas`;
    if (r === 'nenhum') return 'Sem CNPJ · sem imposto no preço';
    return verboDoAparelho('Toque para escolher');
  }

  function resumoPagamento() {
    const p = partes?.pagamento;
    if (!p) return verboDoAparelho('Toque para responder');
    const media = fmtPercEditavel(taxaEfetiva(p), { sufixo: true });
    if (p.cartao >= 1) return `Tudo no cartão · ${media} por venda`;
    if (p.cartao <= 0) return taxaEfetiva(p) > 0 ? `Tudo no Pix · ${media} por venda` : 'Tudo no Pix · sem taxa';
    return `Cartão ${Math.round(p.cartao * 100)}% · na média ${media} por venda`;
  }

  function resumoPerdas() {
    const pr = partes?.perdasProducao;
    const dp = partes?.perdasDepois;
    if (pr == null && dp == null) return verboDoAparelho('Toque para responder');
    return `Na produção ${pctCurto(pr)}, depois de pronto ${pctCurto(dp)}`;
  }

  function renderImpostoBody() {
    const r = regimeAtual();
    const das = Number(finEstado?.das) > 0 ? Number(finEstado.das) : DAS_MEI;
    const perc = Number(finEstado?.impostoPerc) > 0 ? Number(finEstado.impostoPerc) : null;
    const op = (chave, titulo, sub, icone) => (
      <TouchableOpacity
        key={chave}
        style={[s.opcaoCard, r === chave && s.opcaoCardOn]}
        onPress={() => { if (r !== chave) salvarImposto(chave, { das, perc: perc ?? 0.06 }); }}
        accessibilityRole="radio"
        accessibilityState={{ checked: r === chave }}
      >
        <Icon name={icone} size={20} color={colors.primary} duotone={false} />
        <View style={{ flex: 1 }}>
          <Text style={s.opcaoTitulo}>{titulo}</Text>
          <Text style={s.opcaoSub}>{sub}</Text>
        </View>
        {r === chave ? <Icon name="check-circle" size={20} color={colors.primary} weight="fill" /> : null}
      </TouchableOpacity>
    );
    return (
      <View style={{ gap: 10 }}>
        {op('mei', 'Sou MEI', 'Pago o DAS todo mês', 'briefcase')}
        {op('empresa', 'Tenho empresa, mas não sou MEI', 'Pago imposto sobre as vendas', 'file-text')}
        {op('nenhum', 'Ainda não tenho CNPJ', 'Vendo como pessoa física', 'user')}
        {r === 'mei' ? (
          <TouchableOpacity
            style={s.inlineValueBtn}
            onPress={() => setCurrencyModal({
              title: 'Seu DAS por mês', value: String(das).replace('.', ','), prefix: 'R$', placeholder: '82,05',
              onConfirm: async (val) => { setCurrencyModal(null); const v = parseMoney(val); if (Number.isFinite(v) && v > 0) await salvarImposto('mei', { das: v }); },
            })}
            accessibilityRole="button"
            accessibilityLabel={`DAS por mês, ${formatCurrency(das)}. Editar`}
          >
            <Text style={[s.inlineValueText, s.inlineValueTextFilled]}>DAS: {formatCurrency(das)} por mês</Text>
            <Icon name="edit-2" size={14} color={colors.primary} />
          </TouchableOpacity>
        ) : null}
        {r === 'empresa' ? (
          <View>
            <Text style={s.fieldHint}>Quanto paga sobre as vendas?</Text>
            <View style={s.suggestionsRow}>
              {[0.04, 0.06, 0.08, 0.1].map((v) => (
                <TouchableOpacity key={v} style={[s.suggestionChip, perc != null && Math.abs(perc - v) < 1e-9 && s.chipOn]} onPress={() => salvarImposto('empresa', { perc: v })} accessibilityRole="button">
                  <Text style={s.suggestionChipText}>{formatPercentBR(v * 100, 0)}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[s.suggestionChip, perc != null && ![0.04, 0.06, 0.08, 0.1].some((v) => Math.abs(perc - v) < 1e-9) && s.chipOn]}
                onPress={() => setCurrencyModal({
                  title: 'Imposto sobre as vendas', value: perc != null ? formatNumberBR(perc * 100, 1) : '', suffix: '%', placeholder: '6',
                  onConfirm: async (val) => { setCurrencyModal(null); const v = parseNum(val); if (Number.isFinite(v) && v >= 0 && v < 50) await salvarImposto('empresa', { perc: v / 100 }); },
                })}
                accessibilityRole="button"
              >
                <Text style={s.suggestionChipText}>{perc != null && ![0.04, 0.06, 0.08, 0.1].some((v) => Math.abs(perc - v) < 1e-9) ? `Outro: ${formatPercentBR(perc * 100, 1)}` : 'Outro'}</Text>
              </TouchableOpacity>
            </View>
            <Text style={s.fieldMicroCopy}>No Simples Nacional, comércio começa em 4% e alimentação costuma ficar perto de 6%. Pergunte ao contador.</Text>
          </View>
        ) : null}
        {r === 'nenhum' ? <Text style={s.fieldMicroCopy}>Sem imposto no preço por enquanto. Quando abrir o MEI, é só mudar aqui e os preços se atualizam.</Text> : null}
      </View>
    );
  }

  function renderPagamentoBody() {
    const base = partes?.pagamento || PAG_PADRAO;
    const p = edPag || base;
    const mudar = (patch) => setEdPag({ ...p, ...patch });
    const mudou = !!pendenteDaFolha('pagamento');
    // −  valor  +: o número do meio também é um campo (toca e digita 3,79%);
    // o − e o + somam o passo ao valor atual (teste da v4 no Android, 12/2026).
    const ajuste = (rotulo, campo, passo, max, desligado) => (
      <View style={[s.ajusteLinha, desligado && { opacity: 0.45 }]}>
        <Text style={s.ajusteRotulo}>{rotulo}</Text>
        <TouchableOpacity style={s.ajusteBtn} onPress={() => mudar({ [campo]: passoPerc(p[campo], -passo, { max }) })} disabled={desligado} accessibilityRole="button" accessibilityLabel={`Diminuir ${rotulo}`}><Text style={s.ajusteSinal}>−</Text></TouchableOpacity>
        <ValorPercentualEditavel valor={p[campo]} onValor={(x) => mudar({ [campo]: x })} max={max} rotulo={rotulo} desligado={desligado} style={s.ajusteValor} estiloCaixa={s.ajusteCaixa} />
        <TouchableOpacity style={s.ajusteBtn} onPress={() => mudar({ [campo]: passoPerc(p[campo], passo, { max }) })} disabled={desligado} accessibilityRole="button" accessibilityLabel={`Aumentar ${rotulo}`}><Text style={s.ajusteSinal}>+</Text></TouchableOpacity>
      </View>
    );
    return (
      <View>
        {/* Rodada 6 (H06): duas partes visuais, 1) quanto vem no cartão, 2) as taxas. */}
        <Text style={s.parteTitulo}>Quanto vem no cartão</Text>
        <Text style={s.opcaoSub}>De cada R$ 100 que você vende, quanto o cliente paga no cartão?</Text>
        {Array.isArray(finEstado?.duplicados?.taxaCartao) && finEstado.duplicados.taxaCartao.length > 1 ? (
          <Text style={[s.fieldMicroCopy, { marginBottom: spacing.sm }]}>
            Hoje você tem {finEstado.duplicados.taxaCartao.length} taxas de cartão ({finEstado.duplicados.taxaCartao.map((d) => `${d.descricao} ${formatPercentBR((d.percentual || 0) * 100, 1)}`).join(', ')}). Ao salvar, elas viram uma taxa média só.
          </Text>
        ) : null}
        <View style={[s.suggestionsRow, { marginTop: 8 }]}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <TouchableOpacity key={v} style={[s.suggestionChip, s.chipPagamento, Math.abs(p.cartao - v) < 1e-9 && s.chipOn]} onPress={() => mudar({ cartao: v })} accessibilityRole="button" hitSlop={{ top: 5, bottom: 5, left: 2, right: 2 }}>
              <Text style={[s.suggestionChipText, s.chipPagamentoTexto]}>{v === 0 ? 'Tudo no Pix' : v === 1 ? 'Tudo no cartão' : `${Math.round(v * 100)}%`}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {ajuste('No cartão', 'cartao', 0.05, 1)}
        <View style={s.parteDivisor} />
        <Text style={s.parteTitulo}>Taxas</Text>
        <Text style={s.opcaoSub}>A da maquininha é uma média de crédito, débito e das maquininhas que você usa.</Text>
        {ajuste('Maquininha (média)', 'taxaCartao', 0.005, 0.15, p.cartao === 0)}
        {ajuste('Pix', 'taxaPix', 0.005, 0.05, p.cartao === 1)}
        <Text style={[s.fieldMicroCopy, { marginTop: spacing.sm }]}>Somando cartão e Pix, sai {fmtPercEditavel(taxaEfetiva(p), { sufixo: true })} de taxa em cada venda, e é isso que entra no preço.</Text>
        {mudou ? (
          BotaoSalvarSecao({ onPress: () => salvarSecao(
            () => salvarRespostas({ pagamento: p, taxaCartao: taxaEfetiva(p) }, 'Pagamento salvo'),
            () => { setEdPag(null); setAberta(null); },
          ) })
        ) : null}
      </View>
    );
  }

  function renderPerdasBody() {
    const base = { producao: partes?.perdasProducao ?? 0, depois: partes?.perdasDepois ?? 0 };
    const v = edPerdas || base;
    const mudou = !!pendenteDaFolha('perdas');
    // Rodada 6 (H08): opções como botões de verdade (borda, fundo cheio quando
    // escolhida, com check), numa linha só, e textos mais curtos.
    const OPS = [{ v: 0, t: 'Quase nada' }, { v: 0.05, t: '5%' }, { v: 0.1, t: '10%' }];
    const bloco = (campo, titulo, desc) => {
      const atual = v[campo];
      const outro = !OPS.some((o) => Math.abs(o.v - atual) < 1e-9);
      const botao = (key, rotulo, on, onPress, a11y) => (
        <TouchableOpacity
          key={key}
          style={[s.perdaBtn, rotulo.length > 6 && { flex: 1.7 }, on && s.perdaBtnOn]}
          onPress={onPress}
          activeOpacity={0.7}
          accessibilityRole="radio"
          accessibilityState={{ selected: on }}
          accessibilityLabel={`${titulo}: ${a11y || rotulo}`}
        >
          {on ? <Icon name="check" size={13} color="#fff" /> : null}
          <Text style={[s.perdaBtnTexto, on && s.perdaBtnTextoOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{rotulo}</Text>
        </TouchableOpacity>
      );
      return (
        <View style={{ marginTop: spacing.md }}>
          <Text style={s.opcaoTitulo}>{titulo}</Text>
          <Text style={s.opcaoSub}>{desc}</Text>
          <View style={s.perdaRow} accessibilityRole="radiogroup">
            {OPS.map((o) => botao(o.v, o.t, !outro && Math.abs(atual - o.v) < 1e-9, () => setEdPerdas({ ...v, [campo]: o.v })))}
            {/* Tour v6 (B3): '3%' no mesmo formato dos botões ('5%'), não '3,0%'. */}
            {botao('outro', outro ? fmtPercEditavel(atual, { sufixo: true }) : 'Outro', outro, () => setCurrencyModal({
              title: titulo, value: formatNumberBR(atual * 100, 1), suffix: '%', placeholder: '5',
              onConfirm: (val) => { setCurrencyModal(null); const n = parseNum(val); if (Number.isFinite(n) && n >= 0 && n < 90) setEdPerdas({ ...v, [campo]: n / 100 }); },
            }), outro ? `outro valor, ${fmtPercEditavel(atual, { sufixo: true })}` : 'outro valor')}
          </View>
        </View>
      );
    };
    const total = combinarPerdas(v.producao, v.depois);
    return (
      <View>
        <Text style={s.opcaoSub}>{verboDoAparelho('Toque numa opção em cada parte.')}</Text>
        {bloco('producao', 'Na produção', 'O que fica na panela e o doce que sai feio.')}
        {bloco('depois', 'Depois de pronto', 'Bolo que quebra na entrega, doce que passa da validade.')}
        <Text style={[s.fieldMicroCopy, { marginTop: spacing.sm }]}>
          {total > 0 ? `Juntas, as perdas somam ${formatPercentBR(total * 100, 1)} ao custo dos ingredientes.` : 'Sem perdas, o custo dos ingredientes fica como está.'}
        </Text>
        {mudou ? (
          BotaoSalvarSecao({ onPress: () => salvarSecao(
            () => salvarRespostas({ perdasProducao: v.producao, perdasDepois: v.depois, perdas: total }, 'Perdas salvas'),
            () => { setEdPerdas(null); setAberta(null); },
          ) })
        ) : null}
      </View>
    );
  }

  // ===== FORM CONTENT (Steps) =====
  function FormContent() {
    // Tour 8 (H01/C19): até o 1º carregamento terminar, as linhas mostravam
    // "Falta preencher" / "Toque para escolher" em laranja (estado vazio) por
    // ~3 s numa conta preenchida, e o cartão de Progresso entrava depois,
    // empurrando a lista. Agora: esqueleto neutro até `finStatus` chegar
    // (é o último set do loadData), e tudo aparece de uma vez.
    if (!finStatus || !carregado) {
      return (
        <View style={[s.formColumn, isDesktop && s.formColumnDesktop]} accessibilityLabel="Carregando os números do negócio">
          <View style={s.secaoGrupo}>
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <View key={i} style={s.secaoLinha}>
                <View style={s.secaoIcone} />
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <View style={[s.esqueletoBarra, { width: i % 2 ? '55%' : '70%' }]} />
                  <View style={[s.esqueletoBarra, { width: '40%', height: 10 }]} />
                </View>
              </View>
            ))}
          </View>
        </View>
      );
    }
    // Tour 12 (C21/I05): imposto e pagamento só em laranja enquanto a etapa
    // "Custos por venda" faltar (a contagem "Faltam N de 4" é por etapa).
    const pendCPV = pendenciasCustosPorVenda({
      variaveisOk: !!finStatus?.etapas?.find((e) => e.key === 'variaveis')?.done,
      impostoRespondido: !!regimeAtual(),
      pagamentoRespondido: !!partes?.pagamento,
    });
    return (
      <View style={[s.formColumn, isDesktop && s.formColumnDesktop]}>
        {/* Progress bar */}
        {finStatus && !finStatus.completo && (
          <View style={s.progressSection}>
            <View style={s.progressHeader}>
              <Text style={s.progressLabel}>Progresso</Text>
              <Text style={s.progressCount}>{finStatus.total - finStatus.concluidas === 1 ? `Falta 1 de ${finStatus.total}` : `Faltam ${finStatus.total - finStatus.concluidas} de ${finStatus.total}`}</Text>
            </View>
            <TouchableOpacity
              onPress={abrirWizard}
              style={{ alignSelf: 'flex-start', marginBottom: spacing.xs }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Configurar com ajuda, passo a passo"
            >
              <Text style={s.wizardLink}>Configurar com ajuda</Text>
            </TouchableOpacity>
            <View style={s.progressBarBg}>
              <View style={[s.progressBarFill, { width: `${finStatus.progresso * 100}%` }]} />
            </View>
            <View style={s.pendenciasRow}>
              {finStatus.etapas.filter(e => !e.done).map(e => (
                <View key={e.key} style={s.pendenciaChip}>
                  <Icon name="circle" size={8} color="#E65100" style={{ marginRight: 4 }} />
                  <Text style={s.pendenciaText}>{rotuloChipPendencia(e)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
        {/* Tour v5: o guiado não pergunta o imposto; sem ele, nada de "Configuração completa!".
            Quem pede o imposto agora é a Precí do topo (fala + botão "Escolher"). */}
        {finStatus && finStatus.completo && mostrarCompleto && !faltaImpostoAoCompletar(finStatus, regimeAtual()) && (
          <View style={[s.progressSection, { backgroundColor: colors.success + '10', borderColor: colors.success + '30' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name="check-circle" size={20} color={colors.success} />
              <View style={{ flex: 1 }}>
                <Text style={[s.progressLabel, { color: colors.success }]}>Configuração completa!</Text>
                <Text style={{ fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 }}>
                  Seus preços e margens serão calculados com base nestas configurações.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={{ marginTop: spacing.sm, backgroundColor: colors.success, borderRadius: radius.md, paddingVertical: spacing.sm, alignItems: 'center' }}
              onPress={() => navigation.navigate('Início')}
              accessibilityRole="button"
              accessibilityLabel="Voltar ao Início"
            >
              <Text style={{ color: '#fff', fontFamily: fontFamily.semiBold, fontSize: fonts.small }}>Voltar ao Início</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Rodada 4: lista de seções (uma linha cada) na ordem do onboarding;
            tocar abre a folha daquela seção. */}
        <View style={s.secaoGrupo}>
        {secao('vendas', {
          icone: 'trending-up', cor: colors.accent,
          titulo: 'Quanto o negócio vende por mês',
          resumo: faturamentoMedio > 0 ? `${formatCurrency(faturamentoMedio)} por mês` : 'Falta preencher',
          pendente: !(faturamentoMedio > 0),
        }, () => (
          <View>
            {/* APP-31 — Mode toggle com legendas explicativas */}
            <Text style={s.modeToggleHeader}>Como prefere informar?</Text>
            <View style={s.modeToggle}>
              <TouchableOpacity
                style={[s.modeBtnCard, faturamentoMode === 'media' && s.modeBtnCardActive]}
                onPress={() => setFaturamentoMode('media')}
                accessibilityRole="button"
                accessibilityLabel="Informar faturamento médio mensal"
                accessibilityState={{ selected: faturamentoMode === 'media' }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="dollar-sign" size={14} color={faturamentoMode === 'media' ? colors.primary : colors.textSecondary} />
                  <Text style={[s.modeBtnCardTitle, faturamentoMode === 'media' && s.modeBtnCardTitleActive]}>
                    Um valor médio
                  </Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modeBtnCard, faturamentoMode === 'mensal' && s.modeBtnCardActive]}
                onPress={() => setFaturamentoMode('mensal')}
                accessibilityRole="button"
                accessibilityLabel="Informar faturamento mês a mês"
                accessibilityState={{ selected: faturamentoMode === 'mensal' }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="calendar" size={14} color={faturamentoMode === 'mensal' ? colors.primary : colors.textSecondary} />
                  <Text style={[s.modeBtnCardTitle, faturamentoMode === 'mensal' && s.modeBtnCardTitleActive]}>
                    Mês a mês
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
            <Text style={[s.fieldMicroCopy, { marginBottom: spacing.sm }]}>
              {faturamentoMode === 'media'
                ? 'Mais rápido, se você vende parecido todo mês.'
                : 'Melhor se tem meses fortes, como Páscoa e Natal.'}
            </Text>

            {faturamentoMode === 'media' ? (
              <View>
                <Text style={s.fieldHint}>Quanto você vende por mês, em média:</Text>
                <TouchableOpacity
                  style={s.bigValueBtn}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={faturamentoMedio > 0 ? `Editar faturamento médio mensal, atual ${formatCurrency(faturamentoMedio)}` : 'Definir faturamento médio mensal'}
                  onPress={() => setCurrencyModal({
                    title: 'Faturamento médio por mês',
                    value: faturamentoMedioInput,
                    prefix: 'R$',
                    placeholder: '0,00',
                    onConfirm: (val) => {
                      setFaturamentoMedioInput(val);
                      setCurrencyModal(null);
                      salvarFaturamentoMedio(val);
                    },
                  })}
                >
                  <Text style={s.bigValueText}>
                    {faturamentoMedio > 0 ? formatCurrency(faturamentoMedio) : 'R$ 0,00'}
                  </Text>
                  <Icon name="edit-2" size={14} color={colors.primary} style={{ marginLeft: 8 }} />
                </TouchableOpacity>
                {/* APP-31 — total anual também no modo média (×12) */}
                {faturamentoMedio > 0 && (
                  <View style={[s.avgRow, { marginTop: 8 }]}>
                    <Text style={s.avgLabel}>Total anual estimado</Text>
                    <Text style={s.avgValue}>{formatCurrency(faturamentoMedio * 12)}</Text>
                  </View>
                )}
              </View>
            ) : (
              <View>
                <Text style={s.fieldHint}>Preencha os meses que você tem:</Text>
                <View style={s.fatGrid}>
                  {faturamentoOrdenado.map((f) => (
                    <TouchableOpacity
                      key={f.id}
                      style={[s.fatItem, isDesktop && s.fatItemDesktop]}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`Editar faturamento de ${f.mes}${f.valor > 0 ? `, atual ${formatCurrency(f.valor)}` : ''}`}
                      onPress={() => setCurrencyModal({
                        title: `Faturamento - ${f.mes}`,
                        value: f.valor > 0 ? String(f.valor).replace('.', ',') : '',
                        prefix: 'R$',
                        placeholder: '0,00',
                        onConfirm: (val) => {
                          const clean = val.replace(/[^0-9,\.]/g, '');
                          const parsed = parseMoney(clean);
                          const novoValor = Number.isFinite(parsed) ? parsed : 0;
                          setFaturamento(prev => prev.map(item =>
                            item.id === f.id ? { ...item, valor: novoValor } : item
                          ));
                          salvarFaturamento(f.id, clean);
                          setCurrencyModal(null);
                        },
                      })}
                    >
                      <Text style={s.fatLabel}>{f.mes}</Text>
                      <View style={[s.fatValueBox, f.valor > 0 && s.fatValueBoxFilled]}>
                        <Text style={[s.fatValueText, f.valor > 0 && s.fatValueTextFilled]}>
                          {f.valor > 0 ? formatCurrency(f.valor) : '---'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={s.avgRow}>
                  <Text style={s.avgLabel}>Média mensal</Text>
                  <Text style={s.avgValue}>{formatCurrency(faturamentoMedio)}</Text>
                </View>
                {mesesComFat.length > 0 && (
                  <Text style={s.avgSub}>{mesesComFat.length} {mesesComFat.length === 1 ? 'mês preenchido' : 'meses preenchidos'}</Text>
                )}
                {/* APP-31 — total anual em tempo real */}
                <View style={[s.avgRow, { marginTop: 4, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }]}>
                  <Text style={s.avgLabel}>Total anual</Text>
                  <Text style={s.avgValue}>
                    {formatCurrency((faturamento || []).reduce((acc, f) => acc + (Number.isFinite(f.valor) ? f.valor : 0), 0))}
                  </Text>
                </View>
                {/* D-11: botão "Replicar valor para todos os meses" removido (Daniele
                    achou que não fazia sentido). Quem quer mesmo valor em tudo usa o
                    modo "Faturamento médio mensal". */}
              </View>
            )}

          </View>
        ))}

        {secao('custos', {
          icone: 'home', cor: colors.coral,
          titulo: 'Custos do mês',
          resumo: totalFixas > 0 ? `${formatCurrency(totalFixas)} por mês` : 'Falta preencher',
          pendente: !(totalFixas > 0),
        }, () => (
          <View>
            {renderFixasBody()}
          </View>
        ))}

        {secao('imposto', { icone: 'file-text', cor: colors.primary, titulo: 'Como você paga imposto', resumo: resumoImposto(), pendente: pendCPV.imposto || faltaImpostoAoCompletar(finStatus, regimeAtual()) }, renderImpostoBody)}

        {secao('pagamento', { icone: 'credit-card', cor: colors.purple, titulo: 'Como seus clientes pagam', resumo: resumoPagamento(), pendente: pendCPV.pagamento }, renderPagamentoBody)}

        {secao('outros', {
          icone: 'percent', cor: colors.purple,
          titulo: 'Outros custos por venda',
          resumo: outrosVariaveis.length ? `${pctCurto(totalOutrosVar)} de cada venda` : 'Taxa de serviço, comissão, franquia',
        }, () => (
          <View>
            {/* Tour v6 (255): a legenda e a nota do delivery viraram a fala da
                Precí no topo da folha (FALA_FOLHA.outros). */}
            {renderOutrosBody()}
          </View>
        ))}

        {secao('perdas', { icone: 'trash-2', cor: colors.warning, titulo: 'Perdas', resumo: resumoPerdas() }, renderPerdasBody)}

        {secao('lucro', {
          icone: 'award', cor: colors.success,
          titulo: 'Lucro do negócio',
          resumo: lucroPerc > 0 ? `${pctCurto(lucroPerc)} de cada venda, além do seu salário` : 'Falta preencher',
          pendente: !(lucroPerc > 0),
        }, () => (
          <View>
            <Text style={s.stepSubtitle}>De cada R$ 100 que você vende, quanto fica de lucro para o negócio depois de pagar tudo, inclusive o seu salário.</Text>
            <TouchableOpacity
              style={s.bigValueBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={lucroDesejado ? `Editar margem de lucro, atual ${lucroDesejado}%` : 'Definir margem de lucro'}
              onPress={() => setCurrencyModal({
                title: 'Lucro do negócio',
                value: lucroDesejado,
                suffix: '%',
                placeholder: '15',
                onConfirm: async (val) => {
                  setLucroDesejado(val);
                  setCurrencyModal(null);
                  await persistLucro(val);
                },
              })}
            >
              <Text style={[s.bigValueText, !lucroDesejado && { color: colors.disabled }]}>
                {lucroDesejado ? `${lucroDesejado}%` : 'Definir lucro desejado'}
              </Text>
              <Icon name="edit-2" size={14} color={colors.primary} style={{ marginLeft: 8 }} />
            </TouchableOpacity>

            <Text style={[s.fieldMicroCopy, { marginBottom: spacing.md }]}>A maioria usa 15%, e o seu salário já entra nas contas do mês.</Text>

            {/* Real-time markup preview */}
            {renderMarkupPreview()}


          </View>
        ))}

        </View>
        {renderFolhaSecao()}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {/* Auditoria Play 12/2026: no app instalado o teclado cobria os campos de
          faturamento/custos/despesas — a rolagem encolhe acima do teclado. */}
      <TelaComTeclado>
      <ScrollView
        ref={rolagem.ref}
        style={s.container}
        contentContainerStyle={[s.content, { paddingBottom: scrollPaddingBottom }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={Platform.OS !== 'web' ? (
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        ) : undefined}
        {...rolagem.props()}
      >
        {loadError && (
          <View style={s.errorBanner}>
            <Icon name="alert-triangle" size={16} color={colors.error} style={{ marginRight: 8 }} />
            <Text style={s.errorBannerText}>{carregado
              ? 'Sem conexão com o servidor. Mostrando os últimos números carregados.'
              : 'Sem conexão com o servidor. Seus dados estão salvos; toque em “Tentar de novo”.'}</Text>
            <TouchableOpacity onPress={loadData} style={s.errorBannerBtn} activeOpacity={0.7}>
              <Text style={s.errorBannerBtnText}>Tentar de novo</Text>
            </TouchableOpacity>
          </View>
        )}
        {renderAvisosSuspeitos()}
        {wizardMode && carregado ? WizardContent() : (<>
        {/* Page header */}
        <View style={s.pageHeader}>
          <View style={s.pageHeaderIcon}>
            <Icon name="settings" size={18} color={colors.primary} duotone={false} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.pageTitle}>Os números do seu negócio</Text>
          </View>
          {/* C20b/I05 (tour 9): o "1/4" daqui repetia o cartão de Progresso
              logo abaixo. O progresso aparece uma vez só, no cartão. */}
        </View>

        {/* APP-11 → UX audit 09/09: o aviso de auto-save era uma faixa verde em
            toda visita; virou uma legenda discreta (a informação continua). */}
        {!loadError && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm, paddingHorizontal: 4 }}>
          <Icon name="check-circle" size={13} color={colors.success} />
          <Text style={{ fontSize: fonts.tiny, fontFamily: fontFamily.regular, color: colors.textSecondary }}>
            Salvo automaticamente a cada valor confirmado.
          </Text>
        </View>
        )}

        {/* Tour v5 (219/337): a única Precí desta tela. */}
        {carregado && finStatus && falaPreci ? (
          <PreciDica
            texto={falaPreci.texto}
            reacao={falaPreci.reacao}
            botao={falaPreci.botao}
            tamanho={isDesktop ? 64 : 56}
            style={s.preciTopo}
          />
        ) : null}

        {/* Desktop: 2-column layout */}
        {/* Sessão 28.50 — BUG FIX CRÍTICO: FormContent/SummaryPanel são funções
            declaradas DENTRO do FinanceiroConfigScreen. Usá-las como <Component />
            faz o React tratar como "tipo novo" a cada render (nova ref de fn)
            → unmount/mount da subárvore → TextInput de descrição perde foco
            a cada keystroke. Fix: invocar como FUNÇÃO ({FormContent()}) ao invés
            de elemento JSX, eliminando o reconciler entre re-renders. */}
        {isDesktop ? (
          <View style={s.desktopLayout}>
            {FormContent()}
            {carregado && !semDadosVezes && SummaryPanel()}
          </View>
        ) : (
          <View>
            {carregado && !semDadosVezes && SummaryPanel()}
            {FormContent()}
            {/* Sessão 28.15: botão "Salvar e voltar" agora INLINE no fim do conteúdo
                (antes era position: absolute e cobria a página o tempo todo).
                Tour 10 (C21a): escondido durante o esqueleto (aparecia no meio
                da tela e pulava para baixo quando os dados chegavam). */}
            {(finStatus && carregado) ? (
            <View style={s.inlineFooter}>
              <PressableAnimado
                style={[s.stickyFooterBtn, pulsoVoltar.estilo]}
                onPressIn={pulsoVoltar.aoPressionar}
                onPressOut={pulsoVoltar.aoSoltar}
                disabled={pulsoVoltar.mostrando}
                // Tudo já foi gravado campo a campo: confirma com o pulso e só
                // então volta (antes: toast + 600 ms parado).
                onPress={() => salvarComPulso({
                  trava: travaVoltar,
                  pulso: pulsoVoltar,
                  gravar: async () => { showSaved('Tudo salvo!'); return true; },
                  depois: () => {
                    try {
                      // Tab raiz se chama 'Início' (não 'Home'). Como esta tela
                      // pode estar dentro de stack aninhado (Mais > Configuração),
                      // tentamos primeiro o parent navigator (tab navigator).
                      if (navigation) {
                        const parent = navigation.getParent && navigation.getParent();
                        if (parent && parent.navigate) {
                          parent.navigate('Início');
                        } else if (navigation.navigate) {
                          // Fallback: navegar diretamente à tab 'Início' via MainTabs
                          try {
                            navigation.navigate('MainTabs', { screen: 'Início' });
                          } catch {
                            navigation.navigate('Início');
                          }
                        }
                      }
                    } catch (e) {
                      console.warn('[FinanceiroConfigScreen.salvarVoltar]', e);
                    }
                  },
                })}
                accessibilityRole="button"
                accessibilityLabel="Tudo já está salvo. Voltar para o painel"
              >
                <Icon name="check" size={18} color="#fff" style={{ marginRight: 8 }} />
                <Text style={s.stickyFooterBtnText}>{pulsoVoltar.mostrando ? 'Salvo' : 'Pronto, voltar ao painel'}</Text>
              </PressableAnimado>
            </View>
            ) : null}
          </View>
        )}
        </>)}
      </ScrollView>
      </TelaComTeclado>
      <BotoesRolagem rolagem={rolagem} />

      {/* Save feedback toast. Tour v8 re-check (web): com a folha aberta o
          "Salvo" aparece só dentro dela (antes um 2º ficava atrás do overlay). */}
      {savedFeedback && !aberta && (
        <View style={s.toast}>
          <Icon name="check-circle" size={14} color="#fff" style={{ marginRight: 6 }} />
          <Text style={s.toastText}>{savedFeedback}</Text>
        </View>
      )}

      {/* Edit Despesa Modal.
          Tour v8 (web): o Modal do RNW cria o portal (div no fim do <body>) ao
          MONTAR, não ao abrir. Montados junto com a tela, estes diálogos ficavam
          ANTES da folha "Custos do mês" (que só monta depois do carregamento) e
          abriam escondidos atrás dela. Montar só quando abre põe o portal por
          último, por cima de qualquer folha aberta. */}
      {editModal ? (
      <Modal visible={!!editModal && isFocused} transparent animationType="fade" onRequestClose={() => setEditModal(null)}>
        <TecladoNoModal>
        <TouchableOpacity style={s.modalOverlay} activeOpacity={1} onPress={() => setEditModal(null)}>
          <TouchableOpacity activeOpacity={1} style={s.modalContent} onPress={() => {}}>
            <Text style={s.modalTitle}>
              {editModal?.tipo === 'fixa' ? 'Editar custo mensal' : 'Editar custo por venda'}
            </Text>
            <View style={{ marginBottom: spacing.md }}>
              <Text style={s.modalLabel}>Descrição</Text>
              <TextInput
                style={s.modalInput}
                value={editModal?.descricao || ''}
                onChangeText={(v) => setEditModal(prev => prev ? { ...prev, descricao: v } : null)}
                placeholder="Descrição"
                placeholderTextColor={colors.placeholder}
              />
            </View>
            <View style={{ marginBottom: spacing.md }}>
              <Text style={s.modalLabel}>{editModal?.tipo === 'fixa' ? 'Valor (R$)' : 'Percentual (%)'}</Text>
              <TextInput
                style={s.modalInput}
                value={editModal?.valor || ''}
                onChangeText={(v) => setEditModal(prev => prev ? { ...prev, valor: prev.tipo === 'fixa' ? aceitarDigitacaoDinheiro(prev.valor, v) : aceitarDigitacaoPercentual(prev.valor, v) } : null)}
                keyboardType="decimal-pad"
                placeholder="0,00"
                placeholderTextColor={colors.placeholder}
                {...selecionarTudoAoFocarProps(Platform.OS)}
              />
            </View>
            <View style={s.modalActions}>
              <TouchableOpacity style={s.modalCancelBtn} onPress={() => setEditModal(null)}>
                <Text style={s.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <PressableAnimado
                style={[s.modalSaveBtn, pulsoEdicao.estilo]}
                onPress={salvarEdicaoComPulso}
                onPressIn={pulsoEdicao.aoPressionar}
                onPressOut={pulsoEdicao.aoSoltar}
                disabled={pulsoEdicao.mostrando}
                accessibilityRole="button"
                accessibilityLabel={pulsoEdicao.mostrando ? 'Salvo' : 'Salvar'}
              >
                <Icon name="check" size={16} color="#fff" style={{ marginRight: 4 }} />
                <Text style={s.modalSaveText}>{pulsoEdicao.mostrando ? 'Salvo' : 'Salvar'}</Text>
              </PressableAnimado>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
        </TecladoNoModal>
      </Modal>
      ) : null}

      {currencyModal ? (
      <CurrencyInputModal
        visible={!!currencyModal && isFocused}
        title={currencyModal?.title}
        value={currencyModal?.value}
        prefix={currencyModal?.prefix}
        suffix={currencyModal?.suffix}
        placeholder={currencyModal?.placeholder}
        onConfirm={(val) => currencyModal?.onConfirm(val)}
        onCancel={() => setCurrencyModal(null)}
      />
      ) : null}

      {ajuda ? <AjudaPreciModal ajuda={ajuda} onFechar={() => setAjuda(null)} /> : null}
      {confirmDelete ? (
      <ConfirmDeleteModal
        visible={!!confirmDelete}
        isFocused={isFocused}
        titulo={confirmDelete?.titulo}
        nome={confirmDelete?.nome}
        onConfirm={confirmDelete?.onConfirm}
        onCancel={() => setConfirmDelete(null)}
      />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, width: '100%' },

  // Wizard guiado (UX audit 09/09, Fase B)
  wizardWrap: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  wizardTop: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  wizardProgress: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  wizardLink: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.primary, textDecorationLine: 'underline' },
  wizardTitle: { fontSize: compact.sectionTitle + 1, lineHeight: 21, fontFamily: fontFamily.bold, color: colors.text, marginBottom: 4 },
  wizardHelp: { fontFamily: fontFamily.regular, fontSize: compact.body, color: colors.text, lineHeight: compact.bodyLineHeight },
  wizardExample: { fontFamily: fontFamily.regular, fontSize: compact.small, color: colors.textSecondary, marginTop: 2, marginBottom: spacing.sm },
  wizardInputRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.primary + '08',
    borderWidth: 1, borderColor: colors.primary + '25',
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4, marginBottom: spacing.sm,
  },
  wizardInput: {
    flex: 1, fontSize: 16, fontFamily: fontFamily.semiBold, color: colors.primary,
    paddingVertical: 0, height: compact.inputHeight,
  },
  wizardInputUnit: { fontSize: 16, fontFamily: fontFamily.semiBold, color: colors.primary, marginHorizontal: 4 },
  wizardPendente: {
    flexDirection: 'row', alignItems: 'flex-start',
    marginTop: spacing.sm, paddingHorizontal: spacing.xs,
  },
  wizardPendenteText: { flex: 1, fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.error, lineHeight: 18 },
  wizardNav: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: spacing.sm, gap: spacing.sm,
  },
  wizardPrimaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: spacing.lg, height: compact.buttonHeight, flexGrow: 1,
  },
  wizardPrimaryBtnOff: { backgroundColor: colors.disabled },
  wizardPrimaryBtnText: { color: '#fff', fontFamily: fontFamily.semiBold, fontSize: compact.buttonFont },
  wizardBackBtn: { paddingHorizontal: spacing.md, height: compact.buttonHeight, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
  wizardBackText: { color: colors.text, fontFamily: fontFamily.semiBold, fontSize: compact.buttonSecondaryFont },
  // Sessão 28.15: footer agora inline, padding normal
  // Bug-fix (Agent 4): paddingBottom era spacing.lg (24), insuficiente —
  // os botões "+" inline (adicionar custo mensal / custo por venda) e o
  // botão "Salvar e voltar" ficavam encobertos pelo BottomTab (~66pt)
  // + safe-area do home indicator no iOS. Padrão do projeto = 100.
  content: { paddingHorizontal: layout.screenX, paddingTop: spacing.md, width: '100%', paddingBottom: 120, maxWidth: 960, alignSelf: 'center' },

  // APP-30 — microcopy + warning inline
  fieldMicroCopy: {
    fontFamily: fontFamily.regular, fontSize: fonts.tiny, color: colors.textSecondary,
    marginTop: 6, paddingHorizontal: 2, lineHeight: 14,
  },
  warningInline: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.warning + '14',
    borderLeftWidth: 3, borderLeftColor: colors.warning,
    borderRadius: 4, padding: 8, marginTop: 6,
  },
  warningInlineText: {
    flex: 1, fontSize: fonts.tiny, color: colors.warning,
    fontFamily: fontFamily.medium, lineHeight: 14,
  },

  // APP-31 — toggle visual com card + subtitle
  modeToggleHeader: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold,
    color: colors.text, marginBottom: spacing.sm,
  },
  // Erick 26/12: conteúdo centralizado e as duas opções com a mesma altura
  // (a borda de 2px da ativa é compensada no padding, sem "pular").
  modeBtnCard: {
    flex: 1, padding: spacing.sm + 3, minHeight: 48,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, marginHorizontal: 4,
    backgroundColor: colors.surface,
  },
  modeBtnCardActive: {
    borderColor: colors.primary, borderWidth: 2, padding: spacing.sm + 2,
    backgroundColor: colors.primary + '0A',
  },
  modeBtnCardTitle: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold,
    color: colors.textSecondary, marginLeft: 6,
  },
  modeBtnCardTitleActive: { color: colors.primary },
  replicarBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 8, paddingHorizontal: 12,
    backgroundColor: colors.primary + '0F',
    borderRadius: borderRadius.sm,
    marginTop: spacing.sm,
  },
  replicarBtnText: {
    fontSize: fonts.tiny, color: colors.primary,
    fontFamily: fontFamily.semiBold,
  },

  // APP-11: banner explicando auto-save
  autoSaveBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.success + '0F',
    borderLeftWidth: 3,
    borderLeftColor: colors.success,
    borderRadius: borderRadius.sm,
    padding: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  autoSaveIcon: { marginRight: spacing.sm, marginTop: 1 },
  autoSaveTitle: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text, marginBottom: 2,
  },
  autoSaveText: {
    fontFamily: fontFamily.regular, fontSize: fonts.tiny, color: colors.textSecondary, lineHeight: 16,
  },

  // Sessão 28.15: footer agora inline (não mais absolute), faz parte do scroll
  // Tour 13 (H01): o vão acima do botão (20 + 24) deixava o "Pronto, voltar ao
  // painel" cortado pela barra de abas na 1ª tela. Vão menor: cabe inteiro.
  inlineFooter: {
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  // Sessão 28.20: stickyFooter morto removido (não tem mais call site após o
  // botão "Salvar e voltar" virar inline na sessão 28.15).
  // Botão primário full-width — refinamento visual 09/09: altura 44, raio 10, texto 15/600.
  stickyFooterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    minHeight: 44,
    width: '100%',
    maxWidth: 420,
  },
  stickyFooterBtnText: {
    color: '#fff',
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
  },

  // Page header
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  pageHeaderIcon: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primary + '12',
    alignItems: 'center', justifyContent: 'center',
    marginRight: spacing.sm + 2,
  },
  pageTitle: {
    fontSize: fonts.large, fontFamily: fontFamily.bold, color: colors.text,
  },
  pageSubtitle: {
    fontFamily: fontFamily.regular, fontSize: fonts.tiny, color: colors.textSecondary, marginTop: 1,
  },
  statusBadge: {
    width: 36, height: 36, borderRadius: 18,
    justifyContent: 'center', alignItems: 'center',
  },
  statusBadgeOk: { backgroundColor: colors.success + '15' },
  statusBadgePending: { backgroundColor: '#FFF3E0' },
  statusBadgeText: { fontSize: fonts.small, fontFamily: fontFamily.extraBold, color: '#E65100' },

  // Desktop layout
  desktopLayout: {
    flexDirection: 'row',
    gap: spacing.md,
  },

  // Summary Panel — refinamento visual 09/09: sem sombra, borda 1px (regra: sombra só em modal/FAB).
  summaryPanel: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: spacing.md,
  },
  summaryPanelDesktop: {
    width: 320,
    alignSelf: 'flex-start',
    position: 'sticky',
    top: spacing.md,
    marginBottom: 0,
  },
  summaryTitle: {
    fontSize: fonts.regular, fontFamily: fontFamily.semiBold,
    color: colors.text, marginBottom: spacing.sm + 2,
  },
  summaryHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  summaryHeaderHint: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  vezesText: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.semiBold, color: colors.text },
  // Tour v5 (220): custos do mês numa linha (antes número + selo + "?" + 3 caixas).
  custosLinha: { marginTop: spacing.sm, gap: 2 },
  custosTitulo: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.semiBold, color: colors.text },
  custosConta: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: colors.textSecondary },
  // Precí do topo: no computador não estica o balão (PreciDica já limita a 720).
  preciTopo: { marginBottom: spacing.sm },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  // UX 16/12/2026: número solto (sem caixa dentro do painel).
  kpiCard: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  kpiValue: {
    fontSize: fonts.title, fontFamily: fontFamily.semiBold,
    color: colors.primary, marginBottom: 2,
  },
  kpiLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  kpiLabel: {
    fontSize: 13, color: colors.textSecondary, fontFamily: fontFamily.regular, textAlign: 'center',
  },
  compositionSection: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  compositionTitle: {
    fontSize: 13, fontFamily: fontFamily.semiBold,
    color: colors.text, marginBottom: spacing.sm,
  },
  stackedBar: {
    flexDirection: 'row',
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  legendRow: {
    flexDirection: 'column',
    gap: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    minHeight: 24,
  },
  legendDot: {
    width: 8, height: 8, borderRadius: 4, marginRight: 5,
  },
  legendLabel: {
    fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary, flex: 1,
  },
  legendValue: {
    fontSize: 13, fontFamily: fontFamily.semiBold,
  },
  summaryWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  summaryWarningText: {
    fontFamily: fontFamily.regular, fontSize: 13, color: colors.primary, flex: 1,
  },
  kpiValueNaoFecha: {
    fontFamily: fontFamily.regular, fontSize: 11, lineHeight: 15, color: colors.error, textAlign: 'center',
  },

  inviabilityBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fee2e2',
    borderRadius: borderRadius.sm,
    borderLeftWidth: 4,
    borderLeftColor: colors.error,
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  inviabilityText: {
    flex: 1,
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    color: colors.error,
    lineHeight: 16,
  },

  // Error banner (loadData)
  suspeitosBox: {
    backgroundColor: '#FFF3E0', borderColor: '#FFB74D', borderWidth: 1,
    borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md,
  },
  suspeitosTitulo: { fontSize: fonts.body, fontFamily: fontFamily.semiBold, color: colors.text },
  suspeitoItem: { marginTop: spacing.sm },
  suspeitoTexto: { fontSize: fonts.body, fontFamily: fontFamily.regular, color: colors.text, lineHeight: 20 },
  suspeitoBotoes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  suspeitoBtnCorrigir: {
    backgroundColor: colors.primary, borderRadius: borderRadius.md,
    paddingVertical: 10, paddingHorizontal: spacing.md, minHeight: 44, justifyContent: 'center',
  },
  suspeitoBtnCorrigirText: { color: '#fff', fontFamily: fontFamily.semiBold, fontSize: fonts.small },
  suspeitoBtnManter: {
    borderColor: colors.border, borderWidth: 1, borderRadius: borderRadius.md,
    paddingVertical: 10, paddingHorizontal: spacing.md, minHeight: 44, justifyContent: 'center',
  },
  suspeitoBtnManterText: { color: colors.text, fontFamily: fontFamily.semiBold, fontSize: fonts.small },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fee2e2',
    borderLeftWidth: 4,
    borderLeftColor: colors.error,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    flex: 1,
    fontSize: fonts.small,
    color: colors.error,
    fontFamily: fontFamily.semiBold,
    marginRight: spacing.sm,
  },
  errorBannerBtn: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.error,
    borderRadius: borderRadius.sm,
  },
  errorBannerBtnText: {
    color: '#fff',
    fontSize: fonts.tiny,
    fontFamily: fontFamily.bold,
  },

  // Progress — refinamento visual 09/09: sem sombra, borda 1px.
  progressSection: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  progressLabel: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text,
  },
  progressCount: {
    fontSize: fonts.tiny, fontFamily: fontFamily.medium, color: colors.textSecondary,
  },
  progressBarBg: {
    height: 6, backgroundColor: colors.border, borderRadius: 3,
    overflow: 'hidden', marginBottom: spacing.sm,
  },
  progressBarFill: { height: 6, borderRadius: 3, backgroundColor: '#FF8F00' },
  pendenciasRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pendenciaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  pendenciaText: { fontFamily: fontFamily.regular, fontSize: 11, color: '#E65100' },

  // Form column
  formColumn: { flex: 1 },
  formColumnDesktop: { flex: 1, marginRight: 0 },

  // Step cards — refinamento visual 09/09: sem sombra, borda 1px.
  stepCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    paddingBottom: 0,
  },
  stepCircle: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    marginRight: spacing.sm + 2,
  },
  stepCircleText: {
    fontSize: fonts.regular, fontFamily: fontFamily.bold, color: '#fff',
  },
  stepTitle: {
    fontSize: fonts.regular, fontFamily: fontFamily.bold, color: colors.text,
  },
  stepSubtitle: {
    fontFamily: fontFamily.regular, fontSize: 14, lineHeight: compact.bodyLineHeight, color: colors.textSecondary, marginTop: 1, marginBottom: spacing.md,
  },
  // Visual original preservado: radius 12 (não-pílula) + padding um pouco maior.
  // Cor (bg + fg) e tipografia (fonts.tiny + fontFamily.bold) ficam por conta do Chip.
  stepBadge: {
    borderRadius: 12,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  stepBody: {
    padding: compact.cardPadding,
  },

  // Big value button (margem, faturamento)
  bigValueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary + '08',
    borderWidth: 1.5,
    borderColor: colors.primary + '25',
    borderRadius: compact.radius,
    minHeight: compact.inputHeight,
    paddingHorizontal: spacing.md,
    // Rodada 5 (H09/H16): caixa do valor centralizada na linha.
    alignSelf: 'center',
    minWidth: 140,
    marginBottom: spacing.md,
  },
  bigValueText: {
    fontSize: 18, fontFamily: fontFamily.bold, color: colors.primary,
  },

  // Markup preview
  markupPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accent + '08',
    borderRadius: borderRadius.sm,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.sm,
  },
  markupPreviewText: {
    fontFamily: fontFamily.regular, fontSize: fonts.small, color: colors.text, marginLeft: spacing.xs,
  },

  // Benchmarks
  benchmarkRow: {
    marginBottom: spacing.sm,
  },
  benchmarkTitle: {
    fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.medium,
    marginBottom: spacing.xs,
  },
  benchmarkChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  benchmarkChip: {
    backgroundColor: colors.inputBg,
    borderRadius: 10,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  benchmarkChipText: {
    fontFamily: fontFamily.regular, fontSize: 11, color: colors.textSecondary,
  },

  // Sub section (margem seguranca inside step 1)
  subSection: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  subSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  subSectionTitle: {
    fontSize: 13, fontFamily: fontFamily.semiBold,
    color: colors.text, marginLeft: spacing.xs + 2,
  },
  subSectionValue: {
    fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary,
    marginRight: spacing.xs,
  },
  inlineValueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    height: 40,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  inlineValueText: {
    fontFamily: fontFamily.regular, fontSize: fonts.regular, color: colors.disabled,
  },
  inlineValueTextFilled: {
    color: colors.text, fontFamily: fontFamily.semiBold,
  },

  // Mode toggle (faturamento)
  modeToggle: {
    flexDirection: 'row',
    backgroundColor: colors.inputBg,
    borderRadius: borderRadius.sm,
    padding: 3,
    marginBottom: spacing.md,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.sm - 2,
    gap: spacing.xs,
  },
  // Refinamento visual 09/09: sem sombra — contraste de cor já marca o estado ativo.
  modeBtnActive: {
    backgroundColor: colors.primary,
  },
  modeBtnText: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.textSecondary,
  },
  modeBtnTextActive: {
    color: '#fff',
  },
  fieldHint: {
    fontFamily: fontFamily.regular, fontSize: fonts.tiny, color: colors.textSecondary, marginBottom: spacing.sm,
  },

  // Faturamento grid
  fatGrid: {
    flexDirection: 'row', flexWrap: 'wrap',
    marginHorizontal: -spacing.xs / 2,
  },
  fatItem: {
    width: '33.33%',
    paddingHorizontal: spacing.xs / 2,
    marginBottom: spacing.sm,
  },
  fatItemDesktop: { width: '25%' },
  fatLabel: {
    fontSize: 10, color: colors.textSecondary, fontFamily: fontFamily.bold,
    textAlign: 'center', marginBottom: 2,
  },
  fatValueBox: {
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm - 2,
    borderWidth: 1, borderColor: colors.border,
    paddingVertical: spacing.xs + 2, paddingHorizontal: 4,
    alignItems: 'center', minHeight: 36, justifyContent: 'center',
  },
  fatValueBoxFilled: {
    backgroundColor: colors.primary + '08', borderColor: colors.primary + '30',
  },
  fatValueText: {
    fontFamily: fontFamily.regular, fontSize: 10, color: colors.disabled, textAlign: 'center',
  },
  fatValueTextFilled: {
    color: colors.text, fontFamily: fontFamily.semiBold,
  },
  avgRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.primary + '10', borderRadius: borderRadius.sm,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.sm,
    marginTop: spacing.sm,
  },
  avgLabel: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text },
  avgValue: { fontSize: fonts.regular, fontFamily: fontFamily.extraBold, color: colors.primary },
  avgSub: { fontFamily: fontFamily.regular, fontSize: 10, color: colors.textSecondary, textAlign: 'right', marginTop: 2 },

  // Despesas table
  despTable: {
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  despTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary + '08',
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 2,
  },
  despTableHeaderText: {
    fontSize: 11, fontFamily: fontFamily.semiBold,
    color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5,
  },
  despTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    paddingLeft: spacing.sm + 2,
    paddingRight: spacing.xs,
    minHeight: 44,
  },
  despTableRowAlt: {
    backgroundColor: colors.inputBg + '80',
  },
  despTableName: {
    fontSize: fonts.small, fontFamily: fontFamily.medium, color: colors.text,
  },
  despTableValueBtn: {
    width: 100,
    alignItems: 'flex-end',
  },
  despTableValue: {
    fontFamily: fontFamily.regular, fontSize: fonts.small, color: colors.disabled,
  },
  despTableValueFilled: {
    color: colors.primary, fontFamily: fontFamily.bold,
  },
  despDeleteBtn: {
    padding: spacing.xs + 2,
    marginLeft: spacing.xs,
  },

  // Add row
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  // Android: sem o padding vertical padrão o texto não corta em 40 dp.
  addInput: {
    height: 40,
    paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center',
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    fontFamily: fontFamily.regular, fontSize: fonts.small,
    color: colors.text,
  },
  addInputFoco: { borderColor: colors.primary },
  addValueBtn: {
    height: 40,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    minWidth: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addValueText: {
    fontFamily: fontFamily.regular, fontSize: fonts.small, color: colors.disabled,
  },
  addValueTextFilled: {
    color: colors.text, fontFamily: fontFamily.semiBold,
  },
  addCircleBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },

  // Suggestions
  suggestionsSection: {
    marginBottom: spacing.md,
  },
  suggestionsLabel: {
    fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.medium,
    marginBottom: spacing.xs,
  },
  suggestionsList: {
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  suggestionsLabel: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary + '08',
    borderWidth: 1,
    borderColor: colors.primary + '20',
    borderRadius: 16,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 1,
    gap: 4,
  },
  suggestionChipText: {
    fontSize: fonts.tiny, color: colors.primary, fontFamily: fontFamily.medium,
  },
  // Tour 10 (H07): chips de "Quanto vem no cartão" na altura padrão (34) e
  // letra legível; hitSlop leva o toque a 44.
  chipPagamento: { minHeight: 34, paddingHorizontal: spacing.sm + 4, borderRadius: 17 },
  chipPagamentoTexto: { fontSize: fonts.small },
  inlineSuggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  miniSuggestionChip: {
    backgroundColor: colors.inputBg,
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  miniSuggestionText: {
    fontSize: 11, color: colors.primary, fontFamily: fontFamily.medium,
  },

  // Total row
  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.primary + '10', borderRadius: borderRadius.sm,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.sm,
    marginTop: spacing.xs,
  },
  totalLabel: { fontSize: fonts.small, fontFamily: fontFamily.semiBold, color: colors.text },
  totalValue: { fontSize: fonts.regular, fontFamily: fontFamily.extraBold, color: colors.primary },
  totalSub: { fontFamily: fontFamily.regular, fontSize: 10, color: colors.textSecondary, textAlign: 'right', marginTop: 2 },

  // Toast
  toast: {
    position: 'absolute', bottom: 20, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.success, borderRadius: borderRadius.full,
    paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.lg,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
  toastText: { color: colors.textLight, fontSize: fonts.small, fontFamily: fontFamily.semiBold },
  // Re-check v3 (web 24): "Salvo" da folha no cabeçalho (não cobre linhas).
  toastFolha: {
    flexDirection: 'row', alignItems: 'center', flexShrink: 0,
    backgroundColor: colors.success, borderRadius: borderRadius.full,
    paddingVertical: 4, paddingHorizontal: spacing.sm + 2,
  },

  // Edit Modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', padding: spacing.lg,
  },
  modalContent: {
    backgroundColor: '#fff', borderRadius: radius.lg,
    padding: spacing.lg, width: '100%', maxWidth: 400,
  },
  modalTitle: {
    fontSize: fonts.large, fontFamily: fontFamily.bold,
    color: colors.text, marginBottom: spacing.lg, textAlign: 'center',
  },
  modalLabel: {
    fontSize: fonts.small, fontFamily: fontFamily.semiBold,
    color: colors.textSecondary, marginBottom: spacing.xs,
  },
  modalInput: {
    height: 40,
    paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center',
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    fontFamily: fontFamily.regular, fontSize: fonts.regular,
    color: colors.text,
  },
  modalActions: {
    flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm,
  },
  modalCancelBtn: {
    flex: 1, paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  modalCancelText: {
    color: colors.textSecondary, fontFamily: fontFamily.semiBold, fontSize: fonts.regular,
  },
  modalSaveBtn: {
    flex: 1, flexDirection: 'row',
    paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.sm, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  modalSaveText: { color: '#fff', fontFamily: fontFamily.bold, fontSize: fonts.regular },
  // Acordeão (UX 17/12/2026)
  secaoCard: { paddingVertical: 0, paddingHorizontal: 0, overflow: 'hidden' },
  secaoCardAberta: { borderColor: colors.primary + '55' },
  secaoHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 },
  // Rodada 4: lista agrupada (um cartão, linhas com divisória) + folha por seção.
  secaoGrupo: {
    backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    overflow: 'hidden', marginBottom: spacing.md,
  },
  secaoLinha: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: compact.listItemPaddingV, minHeight: 56,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  folhaOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  folha: {
    backgroundColor: colors.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18,
    maxHeight: '92%', width: '100%', maxWidth: 720, alignSelf: 'center',
  },
  folhaOverlayDesktop: { justifyContent: 'center', padding: spacing.lg },
  folhaDesktop: { maxWidth: 560, maxHeight: '86%', borderRadius: 18 },
  folhaHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: layout.screenX, paddingTop: 18, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  folhaTitulo: { flex: 1, fontSize: 17, fontFamily: fontFamily.bold, color: colors.text },
  folhaFechar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceTint, alignItems: 'center', justifyContent: 'center' },
  // Sem flex: 1 (o mesmo bug do "Novo combo" no Android): mede o conteúdo e
  // encolhe só quando passa do maxHeight da folha.
  folhaCorpo: { flexGrow: 0, flexShrink: 1, paddingHorizontal: layout.screenX, paddingTop: spacing.md },
  folhaPronto: {
    marginHorizontal: layout.screenX, marginTop: spacing.sm, minHeight: compact.buttonSecondaryHeight,
    borderRadius: compact.radius, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  folhaProntoTexto: { fontSize: compact.buttonSecondaryFont, fontFamily: fontFamily.semiBold, color: colors.text },
  // Contas do mês / custos por venda: linhas com valor à direita.
  contaDica: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, fontFamily: fontFamily.regular, marginBottom: spacing.sm },
  contaLista: { borderTopWidth: 1, borderTopColor: colors.border },
  contaRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border },
  contaRowToque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 8 },
  contaNome: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text, fontFamily: fontFamily.regular },
  contaDetalhe: { fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 2 },
  contaValor: { fontSize: 14, color: colors.textSecondary, fontFamily: fontFamily.regular },
  contaNomeSub: { fontSize: 12, lineHeight: 16, color: colors.textSecondary, fontFamily: fontFamily.regular },
  notaDelivery: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surfaceTint, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginBottom: spacing.sm },
  notaDeliveryTexto: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.text, fontFamily: fontFamily.regular },
  contaValorPreenchido: { color: colors.primary, fontFamily: fontFamily.semiBold, },
  addOutraBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, marginTop: spacing.xs },
  addOutraTexto: { fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.primary },
  secaoIcone: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceTint },
  secaoTitulo: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text },
  secaoResumo: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2 },
  secaoResumoPendente: { color: '#B54708', fontFamily: fontFamily.semiBold },
  esqueletoBarra: { height: 13, borderRadius: 6, backgroundColor: colors.surfaceTint },
  secaoCorpo: { paddingHorizontal: 16, paddingBottom: 18, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  opcaoCard: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: '#fff' },
  opcaoCardOn: { borderColor: colors.primary, backgroundColor: colors.primary + '0D' },
  opcaoTitulo: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text },
  opcaoSub: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 1 },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primary + '14' },
  ajusteLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  ajusteRotulo: { flex: 1, fontSize: 14, fontFamily: fontFamily.regular, color: colors.text },
  ajusteBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primary + '12', alignItems: 'center', justifyContent: 'center' },
  ajusteSinal: { fontSize: 18, fontFamily: fontFamily.bold, color: colors.primary },
  ajusteValor: { minWidth: 56, textAlign: 'center', fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text },
  // Tour v6 (B3): o número parecia texto sublinhado; agora tem cara de campo.
  ajusteCaixa: { borderWidth: 1, borderBottomWidth: 1, borderColor: colors.border, borderBottomColor: colors.border, borderRadius: 8, backgroundColor: colors.surface, paddingHorizontal: 6, marginHorizontal: 6, minHeight: 36 },
  perdaRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  perdaBtn: { flex: 1, height: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.primary + '40', backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4 },
  perdaBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  perdaBtnTexto: { fontSize: 13, fontFamily: fontFamily.medium, color: colors.primary },
  perdaBtnTextoOn: { color: '#fff', fontFamily: fontFamily.semiBold },
  parteTitulo: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text, marginBottom: 2 },
  parteDivisor: { height: 1, backgroundColor: colors.border, marginTop: 14, marginBottom: 12 },
  salvarSecaoBtn: { marginTop: 14, minHeight: compact.buttonHeight, borderRadius: compact.radius, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  salvarSecaoBtnText: { color: '#fff', fontSize: compact.buttonFont, fontFamily: fontFamily.semiBold },
});
