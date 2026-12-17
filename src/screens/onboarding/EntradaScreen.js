/**
 * Entrada do onboarding v2: "o preço vai se montando" (plano
 * ~/.claude/plans/magical-greeting-harp.md, contrato docs/onboarding/contrato-v2.md).
 *
 * Uma pergunta por tela, em 3 partes (rodada de UX de 17/12/2026), com o
 * preço fixo no topo ("Preço do X até agora" + o que acabou de entrar + "Ver a
 * conta" em tela cheia):
 *   0. O que vamos fazer (3 passos animados)
 *   1. A receita: por qual produto começar (texto livre, a IA monta) →
 *      receita → quanto rende → preços (carrossel dos mais caros + embalagem)
 *      → "Receita pronta!"
 *   2. Seus custos: salário, onde produz (em casa pula o aluguel), aluguel,
 *      contas do mês, como paga imposto (MEI / empresa % / sem CNPJ)
 *   3. Vendas e lucro: vendas do mês, como os clientes pagam (Pix × cartão),
 *      quanto a maquininha cobra (pulada com tudo no Pix; taxa média), perdas
 *      (na produção e depois de pronto) e lucro do negócio
 *   Resultado: "Parabéns! Seu primeiro preço está pronto", "Quanto você cobra
 *   hoje (ou pretende cobrar)?" com o lucro/prejuízo na hora (obrigatório para
 *   "Entrar no app", ou "Ainda não vendo esse produto") e "Calcular outro
 *   produto agora".
 * Rodada 3 (17/12/2026): pedido que parece receita base ("massa de
 * brigadeiro") pergunta antes (src/utils/tipoPedido.js): receita base → aba
 * Receitas; produto → segue. Params { pedido } ("Montar com IA" em Produtos)
 * já começa montando esse nome.
 * As partes de pagamento/perdas/local/regime ficam em src/services/ajustesPreco.js
 * (o preço usa os totais do Financeiro).
 *
 * route.params.modo === 'proximo': 2º e 3º produto, só a Fase 1 + resultado
 * (o Financeiro já está feito: financeiroCompleto).
 *
 * Cardápio com IA (docs/ia-importar/contrato.md; refeito em 16/12/2026): no
 * passo 'pedido', "Tenho cardápio" → lendo → lista com caixas de marcar →
 * "Salvar N produtos" (salvarProdutosDoCardapio: todos entram em Produtos com
 * o preço de hoje e a categoria do cardápio) → "Pronto! N produtos salvos",
 * com "Calcular" em cada um. Calcular completa o MESMO produto (produtoId) e o
 * resultado deixa a pessoa escolher entre manter o preço dela e usar o calculado.
 * Params: { itemCardapio: itemDoProduto(produto) } começa direto nesse produto;
 * { abrirCardapio: true } abre a tela "Importe seu cardápio".
 *
 * Cálculo e gravação: src/utils/onboardingV2.js + src/services/onboardingV2Service.js.
 * Progresso: src/services/jornada.js (salvarEntradaParcial a cada passo; retoma
 * de lerJornada().entrada). Regras puras desta tela: ./entradaHelpers.js.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, ScrollView, StyleSheet, KeyboardAvoidingView, Platform, Image,
  Pressable, Modal, ActivityIndicator, Animated, Easing, BackHandler, Linking, Keyboard,
} from 'react-native';
import Icon from '../../components/Icon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommonActions, StackActions, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, fontFamily } from '../../utils/theme';
import { formatCurrency, parseDecimalBR, parseMoneyBR, parseQuantidadeBR } from '../../utils/calculations';
import { COMPORTAMENTO_TECLADO } from '../../components/TecladoNoModal';
import { lerOutro, precoMedio, normTexto } from '../../utils/montarReceita';
import { mensagemErroSalvar } from '../../utils/planGate';
import { exigirEscrita, estaSomenteLeitura } from '../../utils/somenteLeitura';
import { syncPlanFromServer } from '../../hooks/usePlan';
import { CHAVE_ENTRADA_ADIADA } from '../../utils/perfilSetup';
import { marcarEntradaConferida } from '../../utils/initialRoute';
import { classificarPedido, tipoFinal, FRASE_BASE } from '../../utils/tipoPedido';
import useKeyboardInset from '../../hooks/useKeyboardInset';
import { trackEvent } from '../../utils/marketing';
import { notifyDataChanged } from '../../utils/dataSync';
import { buscarSugestao, nomesConhecidos } from '../../services/montarReceitaService';
import { getDatabase } from '../../database/database';
import { clearQueryCache } from '../../database/supabaseDb';
import { countOrThrow, isErrorResult } from '../../database/dbResult';
import { supabase } from '../../config/supabase';
import { entenderPedido, valoresPadrao, pilhaDoPreco, taxaEfetiva, combinarPerdas } from '../../utils/onboardingV2';
import { partesConferidas, partesParaGuardar } from '../../utils/ajustesPreco';
import { lerAjustes, salvarAjustes } from '../../services/ajustesPreco';
import { SALARIO_MINIMO_ANO } from '../../config/financeiro';
import { salvarEntrada, financeiroCompleto, lerEstadoFinanceiro } from '../../services/onboardingV2Service';
import {
  lerJornada, salvarEntradaParcial, concluirMissao,
} from '../../services/jornada';
import { salvarProdutosDoCardapio, lerProdutosSemReceita } from '../../services/produtosCardapioService';
import { escolherArquivo, chamarFuncaoIA } from '../../services/arquivoIA';
import {
  normalizarItensCardapio, comparacaoDoCardapio, mensagemErroCardapio, reais, itemDoProduto, precoParaManter,
} from '../../utils/cardapio';
import PilhaDoPreco, { TelaDaConta } from '../../components/onboarding/PilhaDoPreco';
import CartaoEscolha, { ChipToque, VERDE, VERDE_ESC, MENTA_CL, AMARELO, AMARELO_CL } from '../../components/onboarding/CartaoEscolha';
import Comemoracao from '../../components/onboarding/Comemoracao';
import { pedirComemoracaoProduto } from '../../components/ComemoracaoProduto';
import BarraFases from '../../components/onboarding/BarraFases';
import { podeVenderNoApp } from '../../utils/vendaNoApp';
import { SEGMENTOS, exemplosDoSegmento, QUANTIDADES_MES, perdaNoMes, linkWhatsAppDoPreco } from '../../utils/entradaExtras';
import {
  FASES_ENTRADA, CONTA_ALUGUEL, linhaEntrou, fmtReais2, lucroCobrando, textoCobrando, CONTAS_DO_MES, PADROES, SALARIO_MINIMO,
  contasPreenchidas, contasParaGravar, totalDasContas, valorSugeridoConta, rendePeloTamanho,
  faseDoPasso, numeroDaFase, proximoPasso, passoAnterior,
  receitaDaSugestao, ingredienteDeCusto, cartoesDePreco, pesoNoCusto,
  foraDaMedia, pesoDaPorcao, precoPorKg, normOpcoes, comoFracao,
  fmtReais, fmtPerc, rotuloCompra, estadoInicial, retomada, textoDoAviso,
  financeiroTemRespostas, estadoParaProximo, outrosDoFinanceiro, camadasDoPreco, opcoesComAtual,
  faturamentoSazonal, contaCombinada, taxasDuplicadas, textoTaxasDuplicadas,
} from './entradaHelpers';

const CHAVE_SEGMENTO = 'entrada_segmento';
const NATIVO = Platform.OS !== 'web';
const LOGO_P = require('../../../assets/images/logo-p-green.png');
// Comparação do "quanto você cobra": verde = lucro, vermelho = prejuízo.
const COR_GANHA = '#1f7a3a';
const COR_PERDE = '#b3261e';
// Telas sem o preço no topo (abertura e comemorações).
const SEM_PILHA = ['inicio', 'receitaPronta', 'resultado'];

const passoQtd = (un, q) => (un === 'un' ? 1 : q < 30 ? 1 : q < 200 ? 5 : q < 1000 ? 10 : 50);
const fmtNum = (v) => (Number(v) > 0 ? String(Math.round(Number(v) * 100) / 100).replace('.', ',') : '');
const fmtDin = (v) => (Number(v) > 0 ? Number(v).toFixed(2).replace('.', ',') : '');
const lerNum = (t) => { const n = parseDecimalBR(t); return Number.isFinite(n) ? n : NaN; };
// Quantidade (g, mL, unidades): "1.000" é mil (lerNum leria 1 → preço 1000× maior).
const lerQtd = (t) => { const n = parseQuantidadeBR(t); return Number.isFinite(n) ? n : NaN; };
// R$: "1.200" é mil e duzentos (lerNum leria 1,2).
const lerDin = (t) => { const n = parseMoneyBR(t); return Number.isFinite(n) ? n : NaN; };
// "Brigadeiro" → "brigadeiro" (no meio da frase).
const nomeMinusculo = (n) => { const t = String(n || 'produto').trim(); return /^[A-ZÀ-Ý]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1); };

/** Pilha do preço → a conta do lucro por unidade (entradaHelpers.lucroCobrando). */
function contaDaPilha(p) {
  const pc = p?.percentuais || {};
  return {
    custo: Number(p?.custo) || 0,
    fixasPerc: Number(pc.fixas) || 0,
    variaveisPerc: Number(pc.taxas) || 0,
    perdasPerc: Number(pc.perdas) || 0,
    faturamento: Number(p?.faturamentoUsado) || 0,
  };
}

function pilhaSegura(estado) {
  try {
    const p = pilhaDoPreco(estado);
    if (p && Array.isArray(p.camadas)) return p;
  } catch (e) {
    if (__DEV__) console.warn('[Entrada.pilhaDoPreco]', e);
  }
  return { camadas: [], preco: 0, avisos: [] };
}

function padroesSeguros(nicho) {
  let v = {};
  try { v = valoresPadrao(nicho) || {}; } catch (_) { v = {}; }
  const contas = { ...PADROES.contas, ...(v.contas && typeof v.contas === 'object' ? v.contas : {}) };
  return {
    salarioOpcoes: normOpcoes(v.salarioOpcoes, PADROES.salarioOpcoes),
    contas,
    das: Number(v.das) > 0 ? Number(v.das) : PADROES.das,
    faturamentoOpcoes: normOpcoes(v.faturamentoOpcoes, PADROES.faturamentoOpcoes),
    taxaCartao: comoFracao(v.taxaCartao, PADROES.taxaCartao) || PADROES.taxaCartao,
    impostoSimples: comoFracao(v.impostoSimples, PADROES.impostoSimples) || PADROES.impostoSimples,
    perdasOpcoes: normOpcoes(v.perdasOpcoes, PADROES.perdasOpcoes, { fracao: true }),
    lucroOpcoes: normOpcoes(v.lucroOpcoes, PADROES.lucroOpcoes, { fracao: true }),
  };
}

/** Campo numérico que não reescreve o texto enquanto a pessoa digita. */
function CampoNumero({ valor, onValor, fmt = fmtNum, ler = lerNum, style, ...props }) {
  const [texto, setTexto] = useState(() => fmt(valor));
  const foco = useRef(false);
  // Valor mudou por fora (botão "Não tenho", + e −): reescreve, mesmo com o campo em foco.
  useEffect(() => {
    const n = texto.trim() ? ler(texto) : null;
    const igual = (n == null && valor == null) || (Number.isFinite(n) && valor != null && Math.abs(n - Number(valor)) < 1e-9);
    if (!foco.current || !igual) setTexto(fmt(valor));
  }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <TextInput
      {...props}
      style={style}
      value={texto}
      keyboardType="decimal-pad"
      inputMode="decimal"
      placeholderTextColor={colors.placeholder}
      onFocus={() => { foco.current = true; }}
      onChangeText={(t) => {
        setTexto(t);
        if (!t.trim()) { onValor(null); return; }
        if (/[.,]$/.test(t.trim())) return;
        const n = ler(t);
        if (Number.isFinite(n) && n >= 0) onValor(n);
      }}
      onBlur={() => { foco.current = false; setTexto(fmt(valor)); }}
    />
  );
}

function CampoDinheiro({ valor, onValor, label, autoFocus, sufixo }) {
  return (
    <View style={s.campoDin}>
      <Text style={s.campoDinRS}>R$</Text>
      <CampoNumero valor={valor} onValor={onValor} fmt={fmtDin} ler={lerDin} style={s.campoDinInput} placeholder="0,00" accessibilityLabel={label} autoFocus={autoFocus} />
      {sufixo ? <Text style={s.campoDinSufixo}>{sufixo}</Text> : null}
    </View>
  );
}

function Pergunta({ titulo, sub }) {
  return (
    <View style={{ marginBottom: 24 }}>
      <Text style={s.h1} accessibilityRole="header">{titulo}</Text>
      {sub ? <Text style={s.sub}>{sub}</Text> : null}
    </View>
  );
}

function Botao({ texto, onPress, tipo = 'pri', disabled, icone, carregando }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || carregando}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || carregando) }}
      style={({ pressed }) => [s.btn, s[`btn_${tipo}`], (disabled || carregando) && s.btnOff, pressed && { transform: [{ scale: 0.98 }] }]}
    >
      {carregando ? <ActivityIndicator color={tipo === 'pri' ? '#fff' : VERDE} /> : (
        <>
          <Text style={[s.btnTexto, s[`btnTexto_${tipo}`]]}>{texto}</Text>
          {icone ? <Icon name={icone} size={18} color={tipo === 'pri' ? '#fff' : VERDE} /> : null}
        </>
      )}
    </Pressable>
  );
}

function Link({ texto, onPress, icone }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={texto} style={[s.link, icone && s.linkIcone]}>
      {icone ? <Icon name={icone} size={17} color={VERDE} /> : null}
      <Text style={s.linkTexto}>{texto}</Text>
    </Pressable>
  );
}

function Aviso({ texto }) {
  if (!texto) return null;
  return (
    <View style={s.aviso} accessibilityLiveRegion="polite">
      <Icon name="alert-triangle" size={16} color="#6b5208" />
      <Text style={s.avisoTexto}>{texto}</Text>
    </View>
  );
}

function Pontos({ total, atual }) {
  if (total <= 1) return null;
  return (
    <View style={s.pontos} accessibilityLabel={`${atual + 1} de ${total}`}>
      {Array.from({ length: total }, (_, i) => <View key={i} style={[s.pontosItem, i === atual && s.pontosAtual]} />)}
    </View>
  );
}

/** Abertura (X10): os 3 passos entram um de cada vez. */
function PassosAnimados() {
  const passos = [
    { t: '1. A receita', d: 'O que vai no produto e quanto custa.', i: 'shopping-bag' },
    { t: '2. Seus custos', d: 'Seu salário e as contas do mês.', i: 'home' },
    { t: '3. Seu lucro', d: 'O que sobra para o negócio crescer.', i: 'trending-up' },
  ];
  const vs = useRef(passos.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const anim = Animated.stagger(450, vs.map((v) => Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVO })));
    anim.start();
    return () => anim.stop();
  }, [vs]);
  return (
    <View style={{ gap: 12 }}>
      {passos.map((p, i) => (
        <Animated.View key={p.t} style={[s.passoInicio, { opacity: vs[i], transform: [{ translateY: vs[i].interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
          <View style={s.passoInicioIcone}><Icon name={p.i} size={24} color={VERDE} duotone /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.passoInicioT}>{p.t}</Text>
            <Text style={s.passoInicioD}>{p.d}</Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/** −  valor  + (taxas, quantidades pequenas). */
function Ajuste({ rotulo, valor, onMenos, onMais, desligado, nomeMenos, nomeMais }) {
  return (
    <View style={[s.ajuste, desligado && { opacity: 0.45 }]}>
      <Text style={s.ajusteRotulo}>{rotulo}</Text>
      <View style={s.ajusteCaixa}>
        <Pressable style={s.ajusteBtn} onPress={onMenos} disabled={desligado} accessibilityRole="button" accessibilityLabel={nomeMenos || `Diminuir ${rotulo}`}><Text style={s.ajusteSinal}>−</Text></Pressable>
        <Text style={s.ajusteValor}>{valor}</Text>
        <Pressable style={s.ajusteBtn} onPress={onMais} disabled={desligado} accessibilityRole="button" accessibilityLabel={nomeMais || `Aumentar ${rotulo}`}><Text style={s.ajusteSinal}>+</Text></Pressable>
      </View>
    </View>
  );
}

/** "A IA está montando sua receita…" */
function Buscando({ produto }) {
  const [etapa, setEtapa] = useState(0);
  const [lento, setLento] = useState(false);
  const pulso = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t1 = setTimeout(() => setEtapa(1), 700);
    const t2 = setTimeout(() => setEtapa(2), 2600);
    const t3 = setTimeout(() => setLento(true), 6500);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulso, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVO }),
      Animated.timing(pulso, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVO }),
    ]));
    loop.start();
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); loop.stop(); };
  }, [pulso]);
  const etapas = [`Entendi: ${produto}`, 'Procurando a receita', 'Colocando os preços do mercado'];
  return (
    <View style={{ alignItems: 'center', paddingTop: 8 }} accessibilityLiveRegion="polite">
      <Animated.View style={[s.orbe, { transform: [{ scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] }]}>
        <Icon name="zap" size={40} color="#fff" />
      </Animated.View>
      <Text style={[s.h1, { textAlign: 'center' }]}>A IA está montando sua receita…</Text>
      <View style={{ marginTop: 22, gap: 14, alignSelf: 'stretch' }}>
        {etapas.map((t, i) => (
          <View key={t} style={s.etapa}>
            <View style={[s.etapaBola, i < etapa && s.etapaOk]}>
              {i < etapa ? <Icon name="check" size={14} color={VERDE_ESC} /> : i === etapa ? <ActivityIndicator size="small" color="#00c9a7" /> : null}
            </View>
            <Text style={[s.etapaTexto, i <= etapa && { color: colors.text, fontFamily: fontFamily.semiBold }]}>{t}</Text>
          </View>
        ))}
      </View>
      {lento ? <Text style={s.lento}>Está levando um pouquinho mais. Já já fica pronto.</Text> : null}
    </View>
  );
}

/** "Lendo seu cardápio…" (mesmo jeito do Buscando). */
function LendoCardapio() {
  const [etapa, setEtapa] = useState(0);
  const [lento, setLento] = useState(false);
  const pulso = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t1 = setTimeout(() => setEtapa(1), 900);
    const t2 = setTimeout(() => setEtapa(2), 5000);
    const t3 = setTimeout(() => setLento(true), 12000);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulso, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVO }),
      Animated.timing(pulso, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVO }),
    ]));
    loop.start();
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); loop.stop(); };
  }, [pulso]);
  const etapas = ['Recebi seu cardápio', 'Lendo os produtos', 'Separando os preços'];
  return (
    <View style={{ alignItems: 'center', paddingTop: 8 }} accessibilityLiveRegion="polite">
      <Animated.View style={[s.orbe, { transform: [{ scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] }]}>
        <Icon name="book-open" size={40} color="#fff" />
      </Animated.View>
      <Text style={[s.h1, { textAlign: 'center' }]}>Lendo seu cardápio…</Text>
      <View style={{ marginTop: 22, gap: 14, alignSelf: 'stretch' }}>
        {etapas.map((t, i) => (
          <View key={t} style={s.etapa}>
            <View style={[s.etapaBola, i < etapa && s.etapaOk]}>
              {i < etapa ? <Icon name="check" size={14} color={VERDE_ESC} /> : i === etapa ? <ActivityIndicator size="small" color="#00c9a7" /> : null}
            </View>
            <Text style={[s.etapaTexto, i <= etapa && { color: colors.text, fontFamily: fontFamily.semiBold }]}>{t}</Text>
          </View>
        ))}
      </View>
      {lento ? <Text style={s.lento}>Cardápio grande leva um pouquinho mais. Já já fica pronto.</Text> : null}
    </View>
  );
}

export default function EntradaScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const pedidoProximo = route?.params?.modo === 'proximo';
  // Cardápio: item da fila da jornada (começa direto nele) ou abrir a escolha do arquivo.
  const itemParam = route?.params?.itemCardapio && route.params.itemCardapio.pedido ? route.params.itemCardapio : null;
  const abrirCardapioParam = !!route?.params?.abrirCardapio;
  // "Montar com IA" (Produtos): já começa montando a receita desse nome.
  const pedidoParam = typeof route?.params?.pedido === 'string' && route.params.pedido.trim().length >= 2 ? route.params.pedido.trim().slice(0, 80) : null;
  const [modo, setModo] = useState(pedidoProximo ? 'proximo' : 'completo');
  const [pronto, setPronto] = useState(false);
  const [estado, setEstado] = useState(estadoInicial);
  const [passo, setPasso] = useState('pedido');
  const [texto, setTexto] = useState('');
  // "O que você vende?" (Headspace/Canva): troca os exemplos; fica lembrado.
  const [segmento, setSegmento] = useState(null);
  useEffect(() => { AsyncStorage.getItem(CHAVE_SEGMENTO).then((v) => { if (v) setSegmento(v); }).catch(() => {}); }, []);
  const escolherSegmento = (chave) => {
    const nova = segmento === chave ? null : chave;
    setSegmento(nova);
    if (nova) { AsyncStorage.setItem(CHAVE_SEGMENTO, nova).catch(() => {}); trackEvent('EntradaSegmento', { content_name: nova }); }
    else AsyncStorage.removeItem(CHAVE_SEGMENTO).catch(() => {});
  };
  // Resultado: "quanto você cobra hoje?" (quem não veio do cardápio) e vendas no mês.
  const [precoHoje, setPrecoHoje] = useState(null);
  const [qtdMes, setQtdMes] = useState(100);
  // "Ver a conta" do resultado (tela cheia).
  const [verConta, setVerConta] = useState(false);
  // "Seu salário: + R$ 0,34 em cada unidade": o que a última resposta mudou no preço.
  const [entrou, setEntrou] = useState(null);
  const precoTelaRef = useRef(0);
  // Conteúdo maior que a tela: fade + "Role para ver mais" (sem cara de botão).
  const [maisAbaixo, setMaisAbaixo] = useState(false);
  const rolagemRef = useRef({ alto: 0, conteudo: 0, y: 0 });
  // Teclado aberto: o "Role para ver mais" some (não pode cobrir o campo).
  // App: eventos do teclado. Navegador: campo em foco ou o visual viewport encolhido.
  const insetTecladoWeb = useKeyboardInset();
  const [tecladoNativo, setTecladoNativo] = useState(false);
  const [campoEmFocoWeb, setCampoEmFocoWeb] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return undefined;
      const ehCampo = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
      const entrou = (ev) => { if (ehCampo(ev.target)) setCampoEmFocoWeb(true); };
      const saiu = () => setTimeout(() => setCampoEmFocoWeb(ehCampo(document.activeElement)), 0);
      document.addEventListener('focusin', entrou);
      document.addEventListener('focusout', saiu);
      return () => { document.removeEventListener('focusin', entrou); document.removeEventListener('focusout', saiu); };
    }
    const a = Keyboard.addListener('keyboardDidShow', () => setTecladoNativo(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setTecladoNativo(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  const tecladoAberto = tecladoNativo || campoEmFocoWeb || insetTecladoWeb > 0;
  // Contas zeradas com "Não pago essa": o valor de antes, para o "Desfazer".
  const [contasAntes, setContasAntes] = useState({});
  // Parece receita base ("massa de brigadeiro"): { pedido, item, e } enquanto a pessoa escolhe o caminho.
  const [base, setBase] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [sair, setSair] = useState(false);
  // Edição local da tela atual (valor "outro", preço editado...).
  const [edit, setEdit] = useState(null);
  const [outroIng, setOutroIng] = useState(null);
  const [msg, setMsg] = useState(null);
  // Cardápio no passo 'pedido': { etapa: 'escolher'|'lendo'|'lista'|'salvos', itens, marcados: { [id]: true }, produtos }.
  const [cardapio, setCardapio] = useState(null);
  const [fonteCardapio, setFonteCardapio] = useState(false); // janela câmera / galeria / arquivo
  const leituraRef = useRef(0);
  const autoRef = useRef(false);
  const salvandoPrecoRef = useRef(false);
  // Veio do cardápio (params) no fluxo completo: não grava progresso parcial
  // por cima da 1ª entrada que a pessoa deixou parada.
  const semProgressoRef = useRef(false);
  const dbRef = useRef(null);
  const segmentoRef = useRef('');
  const buscaRef = useRef(0);
  const salvandoRef = useRef(false);
  const avancoRef = useRef(null);
  const scrollRef = useRef(null);
  // Só leitura (teste acabou / pagamento vencido): mostra o cartão de assinar.
  const [leitura, setLeitura] = useState(false);
  // Gravações do progresso em fila: chegam na ordem em que foram feitas.
  const filaRef = useRef(Promise.resolve());
  // Terminou (ou já adiou): sair da tela não marca "adiada" de novo.
  const terminouRef = useRef(false);
  const modoRef = useRef(modo);
  const passoRef = useRef(passo);
  const estadoRef = useRef(estado);
  modoRef.current = modo;
  passoRef.current = passo;
  estadoRef.current = estado;

  const padroes = useMemo(() => padroesSeguros(estado.nicho), [estado.nicho]);
  const pilha = useMemo(() => pilhaSegura(estado), [estado]);
  const fase = faseDoPasso(passo);
  const ui = estado._ui || {};
  // Financeiro que a conta já tinha (cada cartão mostra "Seu valor atual").
  const atual = ui.atual || null;
  const [porcao, porcoes] = Array.isArray(ui.porcao) ? ui.porcao : ['unidade', 'unidades'];

  // ── Início: só leitura, Financeiro da conta, modo e retomada ─────────
  useEffect(() => {
    let vivo = true;
    (async () => {
      // Na abertura do app o acesso ainda não veio do servidor ("legado"):
      // espera a assinatura (até 4 s, com a tela de carregando) antes de decidir.
      try {
        await Promise.race([
          Promise.resolve().then(() => syncPlanFromServer()),
          new Promise((ok) => setTimeout(ok, 4000)),
        ]);
      } catch (_) { /* sem resposta: decide com o que tem */ }
      if (!vivo) return;
      // Conta só para leitura: nem começa as 5 fases (exigirEscrita abre a assinatura).
      if (!exigirEscrita()) {
        terminouRef.current = true;
        if (vivo) { setLeitura(true); setPronto(true); }
        return;
      }
      let db = null;
      try { db = await getDatabase(); } catch (_) { /* segue: a gravação tenta de novo */ }
      dbRef.current = db;
      try {
        const rows = db ? await db.getAllAsync('SELECT segmento FROM perfil LIMIT 1') : [];
        if (Array.isArray(rows) && !isErrorResult(rows)) segmentoRef.current = rows[0]?.segmento || '';
      } catch (_) { /* sem segmento */ }
      let jornada = null;
      try { jornada = await lerJornada(); } catch (_) { jornada = null; }
      // Financeiro da conta: completo = 2º produto (só a receita); com
      // linhas = fluxo completo, mas cada cartão já mostra o valor dela.
      let completo = false;
      try { completo = !!(db && await financeiroCompleto(db)); } catch (_) { completo = false; }
      let fin = null;
      try { fin = db ? await lerEstadoFinanceiro(db) : null; } catch (_) { fin = null; }
      // Partes guardadas (Pix × cartão, 2 perdas, onde produz, imposto),
      // conferidas com os totais do Financeiro.
      let partes = null;
      try { partes = partesConferidas(await lerAjustes(), fin || {}); } catch (_) { partes = null; }
      if (fin && partes) fin = { ...fin, partes };
      // Valores de cada mês: vendas diferentes por mês (sazonal) mudam a nota da Fase 4.
      if (fin && !Array.isArray(fin.faturamentoMeses)) {
        try {
          const meses = await db.getAllAsync('SELECT valor FROM faturamento_mensal');
          if (Array.isArray(meses) && !isErrorResult(meses)) fin = { ...fin, faturamentoMeses: meses.map((m) => Number(m.valor) || 0) };
        } catch (_) { /* sem a nota */ }
      }
      if (!vivo) return;
      const m = completo && fin ? 'proximo' : 'completo';
      setModo(m);
      if (m === 'proximo') {
        setEstado({ ...estadoInicial(), ...estadoParaProximo(fin) });
        trackEvent('EntradaVista', { content_name: 'proximo' });
      } else {
        const temFin = financeiroTemRespostas(fin);
        const extra = temFin ? outrosDoFinanceiro(fin) : {};
        // Veio do cardápio: começa nele, sem retomar (nem sobrescrever) a entrada parada.
        semProgressoRef.current = !!(itemParam || abrirCardapioParam || pedidoParam);
        const r = semProgressoRef.current ? null : retomada(jornada?.entrada);
        if (r) {
          setEstado({ ...r.estado, ...extra, _ui: { ...r.estado._ui, atual: temFin ? fin : null } });
          setPasso(r.passo);
          setTexto(r.estado.pedido || '');
          try { precoTelaRef.current = Number(pilhaSegura(r.estado).preco) || 0; } catch (_) { precoTelaRef.current = 0; }
        } else {
          const e0 = estadoInicial();
          setEstado({ ...e0, ...extra, _ui: { ...e0._ui, atual: temFin ? fin : null } });
          // Do cardápio já começa no produto; senão, a abertura (o que vamos fazer).
          if (!semProgressoRef.current) setPasso('inicio');
        }
        trackEvent('EntradaVista', { content_name: r ? `retomou_${r.passo}` : temFin ? 'com_financeiro' : 'nova' });
      }
      setPronto(true);
    })();
    return () => { vivo = false; clearTimeout(avancoRef.current); };
  }, [pedidoProximo]);

  // Params do cardápio: depois de pronto, começa no item ou abre a escolha do arquivo.
  useEffect(() => {
    if (!pronto || leitura || autoRef.current) return;
    autoRef.current = true;
    if (itemParam) buscar(itemParam.pedido, itemParam);
    else if (abrirCardapioParam) setCardapio({ etapa: 'escolher' });
    else if (pedidoParam) { setPasso('pedido'); buscar(pedidoParam); }
  }, [pronto, leitura]); // eslint-disable-line react-hooks/exhaustive-deps

  // Saiu da tela sem terminar (voltar do navegador, outra rota): adiada.
  useEffect(() => () => { adiar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A Entrada já abriu nesta sessão: a Home não manda de volta para cá.
  useEffect(() => { marcarEntradaConferida(); }, []);

  function enfileirar(fn) {
    filaRef.current = filaRef.current.then(fn).catch(() => {});
    return filaRef.current;
  }

  /**
   * "Sair por agora" ou saiu sem terminar: não volta sozinha para a Entrada
   * (initialRoute lê `entrada_adiada` e jornada.dados.entrada.adiada_em).
   * A Jornada da Home continua abrindo a Entrada, que retoma de onde parou.
   */
  function adiar() {
    if (terminouRef.current || modoRef.current !== 'completo') return;
    terminouRef.current = true;
    const quando = new Date().toISOString();
    AsyncStorage.setItem(CHAVE_ENTRADA_ADIADA, quando).catch(() => {});
    const p = passoRef.current === 'buscando' ? 'pedido' : passoRef.current;
    const e = estadoRef.current || {};
    if (semProgressoRef.current) return;
    enfileirar(() => salvarEntradaParcial(faseDoPasso(p), { ...e, _ui: { ...(e._ui || {}), passo: p } }, { adiada_em: quando }));
  }

  // ── Navegação entre passos ────────────────────────────────────────────
  const persistir = useCallback((p, e) => {
    if (modo !== 'completo' || semProgressoRef.current || p === 'buscando' || p === 'resultado') return;
    const est = { ...e, _ui: { ...(e._ui || {}), passo: p } };
    enfileirar(() => salvarEntradaParcial(faseDoPasso(p), est));
  }, [modo]);

  /** "Seu salário: + R$ 0,34 em cada unidade": quanto a resposta de `origem` mudou o preço. */
  function anotarEntrou(e, origem) {
    const pn = pilhaSegura(e);
    const novo = pn.bloqueado ? 0 : Number(pn.preco) || 0;
    // Próximo produto: salário, contas e lucro já estão salvos, então a 1ª
    // parte que aparece é o preço inteiro — não é "o que entrou da receita".
    const primeiraDoProximo = modo === 'proximo' && !(precoTelaRef.current > 0);
    const pc = Array.isArray(e?._ui?.porcao) && e._ui.porcao[0] ? e._ui.porcao[0] : 'unidade';
    const l = origem && !pn.bloqueado && !primeiraDoProximo ? linhaEntrou(origem, novo - precoTelaRef.current, pc) : null;
    setEntrou(l ? { id: Date.now(), texto: l.texto, sinal: l.sinal } : null);
    precoTelaRef.current = novo;
  }

  /** Mostra "Role para ver mais" quando falta rolar mais de 40 px. */
  function conferirRolagem() {
    const r = rolagemRef.current;
    const mais = r.alto > 0 && r.conteudo - r.alto - r.y > 40;
    setMaisAbaixo((m) => (m === mais ? m : mais));
  }

  /** Vai para a tela `p`. `origem` = a tela que a pessoa acabou de responder (indo para frente). */
  function irPara(p, e = estado, origem = null) {
    // Contas do mês: luz, água, gás e internet já entram preenchidas (a pilha mostra na hora).
    const base = p === 'contas' ? { ...e, contas: contasPreenchidas(e.contas, padroes.contas, e._ui?.atual || null) } : e;
    const novo = { ...base, _ui: { ...(base._ui || {}), passo: p } };
    anotarEntrou(novo, origem);
    setEstado(novo);
    setPasso(p);
    setEdit(null);
    setErro(null);
    setMsg(null);
    setOutroIng(null);
    persistir(p, novo);
    try { scrollRef.current?.scrollTo?.({ y: 0, animated: false }); } catch (_) {}
  }

  /** Resposta da tela atual → próximo passo (ou grava, no fim). */
  function avancar(patch = {}, uiPatch = {}) {
    const e = { ...estado, ...patch, _ui: { ...ui, ...uiPatch } };
    const prox = proximoPasso(passo, e, modo);
    if (!prox || prox === 'resultado') { finalizar(e); return; }
    irPara(prox, e, passo);
  }

  /** Toque numa opção: marca e segue em seguida (dá tempo de ver o ✓). */
  function escolherEAvancar(patch, uiPatch) {
    setEstado((e) => ({ ...e, ...patch, _ui: { ...(e._ui || {}), ...(uiPatch || {}) } }));
    clearTimeout(avancoRef.current);
    avancoRef.current = setTimeout(() => avancar(patch, uiPatch), 280);
  }

  function voltar() {
    clearTimeout(avancoRef.current);
    setEntrou(null);
    if (edit) { setEdit(null); return; }
    if (passo === 'pedido' && base) { setBase(null); return; }
    if (passo === 'pedido' && cardapio) {
      // Veio de "Importar cardápio" (Produtos): voltar da escolha do arquivo volta para o app.
      if (cardapio.etapa === 'escolher' && modo === 'proximo') { irParaApp([], 'Produtos'); return; }
      leituraRef.current += 1;
      setCardapio(null);
      return;
    }
    if (passo === 'precos' && (ui.precoIdx || 0) > 0) { setEstado((e) => ({ ...e, _ui: { ...e._ui, precoIdx: (ui.precoIdx || 0) - 1 } })); return; }
    if (passo === 'buscando') buscaRef.current += 1;
    const ant = passoAnterior(passo, estado, modo);
    if (ant) { irPara(ant); return; }
    if (modo === 'proximo') { irParaApp(); return; }
    setSair(true);
  }

  // Botão voltar do Android: antes a tela (rota inicial) fechava o app. Agora
  // volta um passo como a seta; no primeiro passo mostra o "Quer parar agora?".
  const voltarRef = useRef(null);
  const seguraVoltarRef = useRef(() => false);
  seguraVoltarRef.current = () => pronto && !leitura;
  voltarRef.current = () => {
    if (!pronto || leitura) return false; // tela de só leitura: comportamento padrão
    if (salvando) return true; // gravando: ignora
    if (passo === 'resultado') { irParaApp(); return true; }
    voltar();
    return true;
  };
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => voltarRef.current());
    return () => sub.remove();
  }, []));
  // Rede de segurança no Android: qualquer "voltar" da navegação (gesto do
  // sistema, goBack de fora) que tiraria a Entrada da pilha no meio do fluxo
  // vira o mesmo voltar da seta (passo anterior; no resultado, vai para o app).
  // reset (Ir para o app) e replace (próximo produto) passam direto. Web: o
  // voltar do navegador continua igual.
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    return navigation.addListener('beforeRemove', (ev) => {
      const tipo = ev?.data?.action?.type;
      if (tipo !== 'GO_BACK' && tipo !== 'POP' && tipo !== 'POP_TO_TOP') return;
      if (!seguraVoltarRef.current()) return;
      ev.preventDefault();
      voltarRef.current();
    });
  }, [navigation]);

  function irParaApp(extra = [], aba = 'Início') {
    const routes = [{ name: 'MainTabs', params: { initialTab: aba } }, ...extra];
    navigation.dispatch(CommonActions.reset({ index: routes.length - 1, routes }));
  }

  // ── Fase 1: receita ───────────────────────────────────────────────────
  async function buscar(pedidoTexto, itemCardapio = null, { comoProduto = false } = {}) {
    const t = String(pedidoTexto || '').trim();
    if (t.length < 2) return;
    setTexto(t);
    setBase(null);
    // Receita base ("massa de brigadeiro", "ganache") × produto vendido: a
    // heurística local decide antes da IA; item do cardápio é sempre produto.
    const tipoLocal = itemCardapio || comoProduto ? null : classificarPedido(t);
    if (tipoLocal && tipoLocal.tipo === 'base' && tipoLocal.certeza === 'alta') {
      trackEvent('EntradaPareceBase', { content_name: t.slice(0, 60) });
      setBase({ pedido: t });
      setPasso('pedido');
      return;
    }
    let ent = {};
    try { ent = entenderPedido(t) || {}; } catch (_) { ent = {}; }
    const produto = String(ent.produto || t).trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 80);
    const id = ++buscaRef.current;
    // Item do cardápio: o novo, ou o de antes se o texto continua o mesmo (voltou e seguiu).
    const anterior = ui.itemCardapio && normTexto(ui.itemCardapio.pedido) === normTexto(t) ? ui.itemCardapio : null;
    const item = itemCardapio && itemCardapio.pedido
      ? { id: itemCardapio.id || null, produtoId: Number(itemCardapio.produtoId) > 0 ? Number(itemCardapio.produtoId) : null, pedido: itemCardapio.pedido, nome: itemCardapio.nome || null, tamanho: itemCardapio.tamanho || null, preco: Number(itemCardapio.preco) > 0 ? Number(itemCardapio.preco) : null, nicho: itemCardapio.nicho || null }
      : anterior;
    const e0 = { ...estado, pedido: t, produto, precoAtual: item?.preco || null, _ui: { ...ui, porcaoPedido: ent.porcao || null, itemCardapio: item } };
    setEstado(e0);
    setPasso('buscando');
    setErro(null);
    trackEvent('EntradaPedido', { content_name: t.slice(0, 60) });
    const inicio = Date.now();
    let sug = null;
    try {
      const invocar = (fn, opts) => supabase.functions.invoke(fn, opts);
      sug = await buscarSugestao({ db: dbRef.current, nomeProduto: t.slice(0, 80), segmento: segmentoRef.current, invocar });
    } catch (_) { sug = null; }
    // A tela de "montando" fica pelo menos um instante (receita da biblioteca é instantânea).
    const falta = 1400 - (Date.now() - inicio);
    if (falta > 0) await new Promise((ok) => setTimeout(ok, falta));
    if (id !== buscaRef.current) return;
    const rec = receitaDaSugestao(sug);
    const semReceita = !rec.ingredientes.length;
    const e = {
      ...e0,
      nicho: ent.nicho || sug?.nicho || item?.nicho || null,
      // Tamanho no pedido ("de 25 g"): já começa com o rendimento desse tamanho.
      receita: { rende: rendePeloTamanho(rec, ent.porcao) || Math.max(1, Math.round(Number(sug?.rende) || 1)), ingredientes: rec.ingredientes, embalagem: rec.embalagem },
      _ui: {
        ...e0._ui,
        porcao: Array.isArray(sug?.porcao) ? sug.porcao : ['unidade', 'unidades'],
        fonte: sug ? sug.fonte : 'falhou',
        parecida: sug?.parecida || null,
        semReceita,
        sugeridos: rec.ingredientes,
        receitaOk: false,
        precoIdx: 0,
        cartoes: null,
        rendeManual: false,
      },
    };
    trackEvent('EntradaSugestao', { content_name: e._ui.fonte, value: rec.ingredientes.length });
    // A IA (ou a heurística com pouca certeza) acha que é receita base: pergunta.
    if (tipoLocal && tipoFinal(tipoLocal, sug?.tipo) === 'base') {
      setEstado(e);
      setBase({ pedido: t, e, semReceita });
      setPasso('pedido');
      return;
    }
    irPara(semReceita ? 'custo' : 'receita', e, 'pedido');
  }

  /** Parece receita base: abre (ou cria) a receita base na aba Receitas. */
  async function abrirReceitaBase(nome) {
    if (!exigirEscrita()) { setLeitura(true); return; }
    const limpo = String(nome || '').trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 80);
    let id = null;
    try {
      const db = dbRef.current || await getDatabase();
      dbRef.current = db;
      const rows = await db.getAllAsync('SELECT id, nome FROM preparos');
      if (Array.isArray(rows) && !isErrorResult(rows)) id = rows.find((r) => normTexto(r.nome) === normTexto(limpo))?.id || null;
    } catch (_) { /* sem a lista: cria uma nova */ }
    trackEvent('EntradaReceitaBase', { content_name: id ? 'abriu' : 'criou' });
    const params = id ? { openPreparoEdit: id } : { abrirNovoPreparo: limpo };
    // Aba Receitas já com a receita base aberta (o modal de criar/editar da lista).
    navigation.dispatch(CommonActions.reset({
      index: 0,
      routes: [{
        name: 'MainTabs',
        params: { initialTab: 'Preparos' },
        state: { routes: [{ name: 'Preparos', state: { routes: [{ name: 'Preparos', params }] } }] },
      }],
    }));
  }

  /** "É um produto que eu vendo": segue para o preço com a receita já montada (ou monta agora). */
  function seguirComoProduto() {
    const b = base;
    setBase(null);
    if (b?.e) { irPara(b.semReceita ? 'custo' : 'receita', b.e, 'pedido'); return; }
    buscar(b?.pedido || texto, null, { comoProduto: true });
  }

  // ── Cardápio ──────────────────────────────────────────────────────────
  /** Botão "Tenho cardápio". Na web abre a janela de arquivo no mesmo toque. */
  function abrirCardapio() {
    setErro(null);
    if (!exigirEscrita()) { setLeitura(true); return; }
    if (NATIVO) { setFonteCardapio(true); return; }
    lerCardapio('arquivo');
  }

  /** Escolhe o arquivo e lê pela IA. Na web, nada de await antes do escolherArquivo (gesto). */
  async function lerCardapio(fonte) {
    setFonteCardapio(false);
    setErro(null);
    if (!exigirEscrita()) { setLeitura(true); return; }
    let arq = null;
    try {
      if (NATIVO) await new Promise((ok) => setTimeout(ok, 350)); // a janela fecha antes do picker abrir
      arq = await escolherArquivo({ aceitar: NATIVO ? ['imagem'] : ['imagem', 'pdf'], fonte });
    } catch (e) {
      setErro(mensagemErroCardapio(e?.codigo === 'permissao' ? 'permissao' : 'arquivo'));
      return;
    }
    if (!arq) return;
    const id = ++leituraRef.current;
    // Veio da tela "Importe seu cardápio": erro de leitura volta para ela, não para "O que você vende?".
    const voltaPara = cardapio?.etapa === 'escolher' ? { etapa: 'escolher' } : null;
    setCardapio({ etapa: 'lendo', voltaPara });
    trackEvent('CardapioEnviado', { content_name: arq.mime });
    const inicio = Date.now();
    const r = await chamarFuncaoIA('ler-cardapio', { arquivo: arq.base64, mime: arq.mime });
    const falta = 1200 - (Date.now() - inicio);
    if (falta > 0) await new Promise((ok) => setTimeout(ok, falta));
    if (id !== leituraRef.current) return;
    if (!r || !r.ok) {
      setCardapio(voltaPara);
      setErro(mensagemErroCardapio(r?.error, r?.motivo));
      trackEvent('CardapioErro', { content_name: String(r?.motivo || r?.error || 'erro') });
      return;
    }
    const itens = normalizarItensCardapio(r.itens).map((it) => ({ ...it, nicho: r.nicho || null }));
    if (!itens.length) { setCardapio(voltaPara); setErro(mensagemErroCardapio('vazio')); return; }
    const marcados = {};
    itens.forEach((it) => { if (!it.duvidoso) marcados[it.id] = true; });
    trackEvent('CardapioLido', { value: itens.length });
    setCardapio({ etapa: 'lista', itens, marcados });
  }

  function marcadosDoCardapio(c = cardapio) {
    return c && Array.isArray(c.itens) ? c.itens.filter((it) => c.marcados && c.marcados[it.id]) : [];
  }

  /**
   * "Salvar N produtos": todos os marcados entram em Produtos agora (preço de
   * hoje + categoria do cardápio). Depois, "Pronto!" com "Calcular" em cada um.
   */
  async function salvarCardapio() {
    const sel = marcadosDoCardapio();
    if (!sel.length || cardapio?.salvando) return;
    if (!exigirEscrita()) { setLeitura(true); return; }
    setErro(null);
    setCardapio((c) => ({ ...c, salvando: true }));
    try {
      const db = dbRef.current || await getDatabase();
      dbRef.current = db;
      const salvos = await salvarProdutosDoCardapio(db, sel);
      try { clearQueryCache(); } catch (_) {}
      ['produtos', 'categorias_produtos'].forEach((t) => notifyDataChanged(t));
      // Quais ainda estão sem receita (um nome repetido pode ser produto que já tinha receita).
      let semReceita = null;
      try { semReceita = new Set((await lerProdutosSemReceita(db)).map((p) => Number(p.id))); } catch (_) { semReceita = null; }
      const vistos = new Set();
      const produtos = [];
      for (const sv of salvos) {
        if (vistos.has(sv.produtoId)) continue;
        vistos.add(sv.produtoId);
        produtos.push({ ...sv, semReceita: semReceita ? semReceita.has(sv.produtoId) : !sv.existia });
      }
      trackEvent('CardapioSalvo', { value: salvos.filter((x) => !x.existia).length });
      setCardapio({ etapa: 'salvos', produtos, novos: salvos.filter((x) => !x.existia).length });
    } catch (err) {
      console.error('[Entrada.salvarCardapio]', err);
      setCardapio((c) => (c ? { ...c, salvando: false } : c));
      if (err?.somenteLeitura || estaSomenteLeitura()) { setLeitura(true); return; }
      setErro(mensagemErroSalvar(err, 'Não consegui salvar os produtos. Verifique a internet e tente de novo.'));
    }
  }

  /** "Calcular" num produto salvo do cardápio: monta a receita e completa ESSE produto. */
  function calcularDoCardapio(prod) {
    const item = itemDoProduto({ id: prod.produtoId, nome: prod.nome, preco_venda: prod.preco });
    trackEvent('CardapioPrimeiro', { value: 1 });
    setCardapio(null);
    buscar(item.pedido, item);
  }

  /** Resultado: a pessoa escolhe qual preço fica gravado (o dela ou o calculado). */
  async function escolherPreco(valor) {
    const r = resultado;
    if (!r?.produtoId || !(valor > 0) || salvandoPrecoRef.current || Math.abs((r.precoGravado || 0) - valor) < 0.005) return;
    if (!exigirEscrita()) { setLeitura(true); return; }
    salvandoPrecoRef.current = true;
    const antes = r.precoGravado;
    setResultado((x) => ({ ...x, precoGravado: valor }));
    try {
      const db = dbRef.current || await getDatabase();
      dbRef.current = db;
      await db.runAsync('UPDATE produtos SET preco_venda = ? WHERE id = ?', [valor, r.produtoId]);
      try { clearQueryCache(); } catch (_) {}
      notifyDataChanged('produtos');
      trackEvent('CardapioPrecoEscolhido', { content_name: Math.abs(valor - r.preco) < 0.005 ? 'calculado' : 'atual', value: valor, currency: 'BRL' });
    } catch (err) {
      setResultado((x) => ({ ...x, precoGravado: antes }));
      setErro(mensagemErroSalvar(err, 'Não consegui trocar o preço. Tente de novo.'));
    } finally {
      salvandoPrecoRef.current = false;
    }
  }

  function mudarIngrediente(i, patch) {
    setEstado((e) => {
      const ingredientes = e.receita.ingredientes.map((x, j) => (j === i ? { ...x, ...patch } : x));
      return { ...e, receita: { ...e.receita, ingredientes } };
    });
  }
  function tirarIngrediente(i) {
    const nome = estado.receita.ingredientes[i]?.nome;
    setEstado((e) => ({ ...e, receita: { ...e.receita, ingredientes: e.receita.ingredientes.filter((_, j) => j !== i) } }));
    setMsg(nome ? `Tirei ${nome} da receita.` : null);
  }
  function porOutroIngrediente() {
    const l = lerOutro(outroIng || '', nomesConhecidos());
    if (!l) { setMsg('Escreva assim: 100 g de coco ralado.'); return; }
    const [n, q, un] = l;
    if (estado.receita.ingredientes.some((x) => normTexto(x.nome) === normTexto(n))) { setMsg(`${n} já está na receita.`); setOutroIng(null); return; }
    const medio = precoMedio(n, un);
    const novo = { nome: n, quantidade: q, unidade: un, precoCompra: medio, qtdCompra: 1, unidadeCompra: un === 'ml' ? 'L' : un === 'un' ? 'un' : 'kg', fonte: 'mercado', medio, contaId: null, contaTabela: null };
    setEstado((e) => ({ ...e, receita: { ...e.receita, ingredientes: [...e.receita.ingredientes, novo] } }));
    setOutroIng(null);
    setMsg(medio ? `Coloquei ${n} com o preço médio do mercado.` : `Coloquei ${n}. Você põe o preço daqui a pouco.`);
  }

  function irParaPrecos(e) {
    const cartoes = cartoesDePreco(e.receita);
    const e2 = { ...e, _ui: { ...e._ui, cartoes, precoIdx: 0 } };
    if (!cartoes.length) {
      // Nada para conferir: a receita está pronta.
      const e3 = { ...e2, _ui: { ...e2._ui, receitaOk: true } };
      const prox = proximoPasso('precos', e3, modo);
      if (!prox || prox === 'resultado') { finalizar(e3); return; }
      irPara(prox, e3, 'precos');
      return;
    }
    irPara('precos', e2, 'rende');
  }

  /** Confirma o cartão de preço atual e passa ao próximo. */
  function confirmarCartao(eNovo) {
    const e = eNovo || estado;
    const cartoes = e._ui?.cartoes || [];
    const idx = (e._ui?.precoIdx || 0) + 1;
    setEdit(null);
    if (idx < cartoes.length) {
      const prox = { ...e, _ui: { ...e._ui, precoIdx: idx } };
      anotarEntrou(prox, 'precos');
      setEstado(prox);
      persistir('precos', prox);
      return;
    }
    setEstado(e);
    // Passa pelo avancar com o estado já atualizado.
    const eFim = { ...e, _ui: { ...e._ui, receitaOk: true } };
    const prox = proximoPasso('precos', eFim, modo);
    if (!prox || prox === 'resultado') { finalizar(eFim); return; }
    irPara(prox, eFim, 'precos');
  }

  // ── Fase 3: aluguel (sim ou não) e as outras contas numa tela só ──────
  function responderAluguel(valor) {
    setEdit(null);
    avancar({ contas: { ...(estado.contas || {}), aluguel: Math.max(0, Number(valor) || 0) } });
  }

  function mudarConta(chave, valor) {
    setEstado((e) => ({ ...e, contas: { ...(e.contas || {}), [chave]: valor == null ? null : Math.max(0, Number(valor) || 0) } }));
  }

  /** Confirma luz, água, gás e internet: as 5 contas seguem para o cálculo como antes. */
  function responderContas() {
    const contas = contasParaGravar(contasPreenchidas(estado.contas, padroes.contas, atual));
    avancar({ contas });
  }

  // ── Gravação final ────────────────────────────────────────────────────
  async function finalizar(e) {
    if (salvandoRef.current) return;
    // Virou só leitura no meio (o teste acabou): cartão de assinar, sem erro de gravação.
    if (!exigirEscrita()) { setEstado(e); setLeitura(true); return; }
    const p = pilhaSegura(e);
    if (p.bloqueado || !(Number(p.preco) > 0) || !Number.isFinite(Number(p.preco))) {
      setEstado(e);
      const aviso = (p.avisos || []).map(textoDoAviso).find(Boolean);
      setErro(p.bloqueado && aviso ? aviso : 'Com esses números, a conta não fecha. Diminua o lucro ou aumente as vendas do mês.');
      return;
    }
    salvandoRef.current = true;
    setSalvando(true);
    setErro(null);
    setEstado(e);
    try {
      const db = dbRef.current || await getDatabase();
      dbRef.current = db;
      const { _ui: _descartar, ...limpo } = e;
      // Fluxo completo: toda resposta não nula foi confirmada nesta tela (os
      // cartões vinham com o valor atual da conta), então ela vale por cima
      // do que estava no Financeiro.
      // Produto do cardápio: completa o mesmo produto e grava o preço que a
      // pessoa já cobra (por unidade); no resultado ela escolhe se troca.
      const itemC = e._ui?.itemCardapio || null;
      let manter = { precoManter: null, nome: null };
      if (Number(e.precoAtual) > 0) {
        manter = precoParaManter({
          precoAtual: e.precoAtual,
          tamanho: itemC?.tamanho,
          nome: itemC?.nome,
          pedido: itemC?.pedido || e.pedido,
          pesoPorcao: e._ui?.semReceita ? null : pesoDaPorcao(e.receita, e.receita?.rende),
        }, itemC?.produtoId ? itemC.nome : null);
      }
      const res = await salvarEntrada(db, limpo, {
        financeiroJaFeito: modo === 'proximo',
        sobrescrever: modo === 'completo',
        produtoId: itemC?.produtoId || null,
        precoVenda: manter.precoManter,
        nome: itemC?.produtoId ? manter.nome || itemC.nome : null,
      });
      terminouRef.current = true;
      try { clearQueryCache(); } catch (_) {}
      // Depois do produto salvo, tudo que falta é independente: vai junto
      // (antes era uma ida ao servidor atrás da outra).
      const preco = Number(res?.preco) > 0 ? Number(res.preco) : Number(p.preco);
      const [, comPreco, pFinal, proximo] = await Promise.all([
        modo === 'completo'
          ? Promise.all([
            // Depois do progresso parcial que ainda estiver na fila.
            filaRef.current.then(() => concluirMissao('entrada')).catch(() => { /* a Home vê o produto mesmo assim */ }),
            AsyncStorage.setItem('onboarding_done', 'true').catch(() => {}),
            // Partes (Pix × cartão, 2 perdas, onde produz, imposto) para o Financeiro reabrir.
            salvarAjustes(partesParaGuardar(e)).catch(() => false),
          ])
          : null,
        countOrThrow(db, 'SELECT COUNT(*) as n FROM produtos WHERE preco_venda > 0').catch(() => 0),
        // Camadas do resultado a partir do Financeiro como ficou gravado (o
        // preço do produto sai dele): somam exatamente o preço salvo.
        lerEstadoFinanceiro(db).then((fin) => pilhaSegura({ ...e, ...estadoParaProximo(fin) })).catch(() => p),
        // Próximo produto sem receita (do cardápio ou não) vira o botão do resultado.
        lerProdutosSemReceita(db).then((lista) => {
          const sem = lista.filter((x) => Number(x.id) !== Number(res?.produtoId));
          return { proximoCardapio: sem[0] ? itemDoProduto(sem[0]) : null, faltamCardapio: sem.length };
        }).catch(() => ({ proximoCardapio: null, faltamCardapio: 0 })),
      ]);
      const { proximoCardapio, faltamCardapio } = proximo;
      // Avisa as outras telas só agora: elas recarregam e não disputam a rede com as leituras acima.
      ['materias_primas', 'embalagens', 'produtos', 'faturamento_mensal', 'despesas_fixas', 'despesas_variaveis', 'configuracao', 'perfil'].forEach((t) => notifyDataChanged(t));
      trackEvent('PrecoRapido', { content_name: modo === 'proximo' ? 'entrada_proximo' : 'entrada', value: preco, currency: 'BRL' });
      trackEvent('EntradaConcluida', { content_name: modo, value: preco, currency: 'BRL' });
      const precoGravado = Number(res?.precoGravado) > 0 ? Number(res.precoGravado) : preco;
      const camadasFinais = camadasDoPreco(pFinal.camadas, preco);
      // 2º e 3º produto (pela jornada): a comemoração do produto (X72, por
      // cima do app) no lugar da tela de resultado. Produto do cardápio (a
      // pessoa ainda escolhe qual preço fica) ou fila do cardápio: resultado.
      if (modo === 'proximo' && (comPreco === 2 || comPreco === 3) && !manter.precoManter && !proximoCardapio) {
        const lucroVenda = camadasFinais.find((c) => c.chave === 'lucro')?.valor || null;
        if (pedirComemoracaoProduto({ numero: comPreco, produto: { nome: itemC?.produtoId ? (manter.nome || itemC.nome) : e.produto, preco: precoGravado, lucro: lucroVenda } })) {
          irParaApp();
          return;
        }
      }
      setResultado({
        preco, precoGravado, precoManter: manter.precoManter, produtoId: res?.produtoId || null, comPreco,
        nome: itemC?.produtoId ? (manter.nome || itemC.nome) : null,
        camadas: camadasFinais, proximoCardapio, faltamCardapio,
        // "Quanto você cobra hoje?": a conta do lucro com o Financeiro como ficou gravado.
        conta: contaDaPilha(pFinal),
      });
      setPasso('resultado');
    } catch (err) {
      console.error('[Entrada.salvar]', err);
      if (err?.somenteLeitura || estaSomenteLeitura()) { setLeitura(true); return; }
      setErro(mensagemErroSalvar(err, 'Não conseguimos salvar. Verifique a internet e tente de novo.'));
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  // ── Telas ─────────────────────────────────────────────────────────────
  /** Abertura (X10): o que vamos fazer, em 3 partes. */
  function telaInicio() {
    return {
      corpo: (
        <>
          <Pergunta titulo="Vamos descobrir o preço certo do seu primeiro produto" sub="São 3 partes rápidas. Você responde do seu jeito e o preço vai se montando na hora." />
          <PassosAnimados />
          <View style={s.inicioTempo}>
            <Icon name="clock" size={18} color={VERDE} />
            <Text style={s.inicioTempoTexto}>Uns 3 minutos. No fim, você sai com o preço certo do seu primeiro produto.</Text>
          </View>
        </>
      ),
      rodape: <Botao texto="Começar" icone="arrow-right" onPress={() => irPara('pedido')} />,
    };
  }

  function telaPedido() {
    const ok = texto.trim().length >= 2;
    return {
      corpo: (
        <>
          <Pergunta
            titulo={modo === 'proximo' ? 'Qual o próximo produto?' : 'Por qual produto vamos começar?'}
            sub={modo === 'proximo' ? 'Suas contas já estão salvas. Agora é só a receita.' : 'Escolha um item que você vende. O resto do cardápio você coloca depois.'}
          />
          {modo !== 'proximo' ? (
            <View style={[s.chips, { marginBottom: 16 }]} accessibilityRole="radiogroup" accessibilityLabel="O que você vende">
              {SEGMENTOS.map((sg) => <ChipToque key={sg.chave} texto={sg.rotulo} ativo={segmento === sg.chave} onPress={() => escolherSegmento(sg.chave)} />)}
            </View>
          ) : null}
          <View style={s.caixaTexto}>
            <TextInput
              style={s.textoGrande}
              value={texto}
              onChangeText={setTexto}
              placeholder={`Ex.: ${exemplosDoSegmento(segmento)[0].toLowerCase()}`}
              placeholderTextColor="#9aa5ad"
              multiline
              maxLength={80}
              returnKeyType="go"
              blurOnSubmit
              onSubmitEditing={() => ok && buscar(texto)}
              accessibilityLabel="Qual produto"
            />
          </View>
          <View style={s.privado}>
            <Icon name="zap" size={16} color={VERDE} duotone />
            <Text style={s.privadoTexto}>Escreva do seu jeito que a nossa IA monta a receita. Ela recebe só o nome do produto.</Text>
          </View>
          <Text style={s.rotuloPeq}>Ou toque num exemplo</Text>
          <View style={s.chips}>
            {exemplosDoSegmento(segmento).map((x) => <ChipToque key={x} texto={x} onPress={() => buscar(x)} />)}
          </View>
          <View style={s.cardapioCartao}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <View style={s.cardapioIcone}><Icon name="book-open" size={22} color={VERDE} duotone /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.cardapioT}>Tem um restaurante ou cardápio grande?</Text>
                <Text style={s.cardapioD}>Comece pelo prato que mais sai. Ou mande o cardápio e a nossa IA de cardápio coloca todos os seus produtos no app.</Text>
              </View>
            </View>
            <Pressable onPress={abrirCardapio} style={({ pressed }) => [s.cardapioBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Icon name={NATIVO ? 'camera' : 'upload'} size={18} color={VERDE} />
              <Text style={s.cardapioBtnTexto}>{NATIVO ? 'Mandar foto do cardápio' : 'Mandar o cardápio (foto ou PDF)'}</Text>
            </Pressable>
          </View>
        </>
      ),
      rodape: <Botao texto="Montar a receita" icone="arrow-right" disabled={!ok} onPress={() => buscar(texto)} />,
    };
  }

  /** Parece receita base (rodada 3): explica em uma frase e oferece os dois caminhos. */
  function telaBase() {
    const nome = String(base?.pedido || texto || '').trim();
    return {
      corpo: (
        <>
          <View style={{ alignItems: 'center', marginBottom: 8 }}>
            <View style={s.baseIcone}><Icon name="layers" size={36} color={VERDE} duotone /></View>
          </View>
          <Pergunta titulo={`"${nome}" é uma receita base?`} sub={`${FRASE_BASE} Ela fica na aba Receitas e você usa em quantos produtos quiser.`} />
          <View style={s.infoCartao}>
            <Icon name="info" size={18} color={VERDE} />
            <Text style={s.infoCartaoTexto}>Exemplos: massa de brigadeiro, ganache, recheio de ninho, molho de tomate. Produto vendido é o que vai para o cliente: brigadeiro de 25 g, bolo de pote, marmita.</Text>
          </View>
        </>
      ),
      rodape: (
        <View style={{ gap: 10 }}>
          <Botao texto="Criar como receita base" icone="layers" onPress={() => abrirReceitaBase(nome)} />
          <Botao texto="Não, é um produto que eu vendo" tipo="sec" onPress={seguirComoProduto} />
          <Link texto="Escrever outro produto" onPress={() => setBase(null)} />
        </View>
      ),
    };
  }

  function telaCardapio() {
    if (cardapio.etapa === 'lendo') return { corpo: <LendoCardapio />, rodape: null };
    if (cardapio.etapa === 'escolher') {
      return {
        corpo: (
          <>
            <Pergunta titulo="Importe seu cardápio" sub="Foto, print ou PDF. Você confere antes de salvar." />
            <View style={{ gap: 10 }}>
              {NATIVO ? (
                <>
                  <Botao texto="Tirar foto do cardápio" icone="camera" onPress={() => lerCardapio('camera')} />
                  <Botao texto="Escolher da galeria" tipo="sec" icone="image" onPress={() => lerCardapio('galeria')} />
                </>
              ) : (
                <Botao texto="Escolher arquivo" icone="upload" onPress={() => lerCardapio('arquivo')} />
              )}
            </View>
            <View style={s.privado}>
              <Icon name="lock" size={15} color={VERDE} />
              <Text style={s.privadoTexto}>A IA lê só os produtos e os preços do arquivo.</Text>
            </View>
            <Link texto="Prefiro escrever o produto" onPress={() => setCardapio(null)} />
          </>
        ),
        rodape: null,
      };
    }
    if (cardapio.etapa === 'salvos') {
      const prods = cardapio.produtos || [];
      const faltam = prods.filter((p) => p.semReceita);
      const novos = Number(cardapio.novos) || 0;
      const titulo = novos === 0 ? 'Esses produtos já estavam no app' : novos === 1 ? 'Pronto! 1 produto salvo' : `Pronto! ${novos} produtos salvos`;
      const sub = faltam.length
        ? 'Já estão em Produtos. Agora toque em um para ver se o preço dá lucro (1 minuto cada).'
        : 'Já estão em Produtos, com o preço que você cobra hoje.';
      return {
        corpo: (
          <>
            <View style={{ alignItems: 'center', marginBottom: 6 }}>
              <View style={s.trofeu}><Icon name="check" size={40} color={VERDE_ESC} /></View>
            </View>
            <Pergunta titulo={titulo} sub={sub} />
            {faltam.length ? (
              <>
                <Text style={s.rotuloPeq}>{faltam.length === 1 ? 'Falta a receita de 1' : `Falta a receita de ${faltam.length}`}</Text>
                <View style={s.grade}>
                  {faltam.map((p) => (
                    <CartaoEscolha
                      key={p.produtoId}
                      titulo={p.nome}
                      subtitulo={p.preco ? `Você cobra ${reais(p.preco)}` : 'Sem preço no cardápio'}
                      destaque="Calcular →"
                      onPress={() => calcularDoCardapio(p)}
                      accessibilityLabel={`Calcular ${p.nome}`}
                    />
                  ))}
                </View>
              </>
            ) : null}
          </>
        ),
        rodape: modo === 'proximo' || !faltam.length
          ? <Botao texto="Ver meus produtos" tipo={faltam.length ? 'sec' : 'pri'} icone="arrow-right" onPress={() => irParaApp([], 'Produtos')} />
          : <Link texto="Fazer depois" onPress={() => setSair(true)} />,
      };
    }
    const itens = cardapio.itens || [];
    const sel = marcadosDoCardapio();
    const n = itens.length;
    const todos = sel.length === n;
    const alternar = (id) => setCardapio((c) => ({ ...c, marcados: { ...c.marcados, [id]: !c.marcados[id] } }));
    const marcarTodos = () => setCardapio((c) => ({ ...c, marcados: todos ? {} : Object.fromEntries(c.itens.map((it) => [it.id, true])) }));
    return {
      corpo: (
        <>
          <Pergunta titulo={n === 1 ? 'Encontrei 1 item. Marque se você vende.' : `Encontrei ${n} itens. Marque os que você vende.`} sub="Eles vão para Produtos com o preço de hoje." />
          <View style={s.lista}>
            <View style={s.listaTopo}>
              <Text style={[s.listaTitulo, { flex: 1 }]}>{sel.length} DE {n} MARCADOS</Text>
              <Pressable onPress={marcarTodos} style={s.listaAcao} accessibilityRole="button">
                <Text style={s.listaAcaoTexto}>{todos ? 'Desmarcar todos' : 'Marcar todos'}</Text>
              </Pressable>
            </View>
            {itens.map((it) => {
              const on = !!cardapio.marcados[it.id];
              const detalhe = [it.tamanho, it.categoria].filter(Boolean).join(' · ');
              return (
                <Pressable
                  key={it.id}
                  onPress={() => alternar(it.id)}
                  style={s.item}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${it.pedido}${it.preco ? `, ${reais(it.preco)}` : ', sem preço'}`}
                >
                  <View style={[s.marcar, on && s.marcarOn]}>{on ? <Icon name="check" size={16} color="#fff" /> : null}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.itemNome} numberOfLines={2}>{it.nome}</Text>
                    {detalhe ? <Text style={s.itemSub} numberOfLines={1}>{detalhe}</Text> : null}
                  </View>
                  <Text style={[s.itemPreco, !it.preco && s.itemSemPreco]}>{it.preco ? reais(it.preco) : 'sem preço'}</Text>
                </Pressable>
              );
            })}
          </View>
          <Link texto="Prefiro escrever o produto" onPress={() => setCardapio(null)} />
        </>
      ),
      rodape: <Botao texto={sel.length === 1 ? 'Salvar 1 produto' : `Salvar ${sel.length} produtos`} icone="check" disabled={!sel.length} carregando={!!cardapio.salvando} onPress={salvarCardapio} />,
    };
  }

  function telaReceita() {
    const ings = estado.receita.ingredientes || [];
    const fonte = ui.fonte;
    const titulo = ui.parecida ? 'Não achei a receita exata. Esta parecida serve?'
      : fonte === 'nicho' || fonte === 'falhou' ? 'Comecei com o básico do seu ramo'
        : `Receita do ${estado.produto}`;
    const sub = ui.parecida ? `É a de ${String(ui.parecida).toLowerCase()}. Ajuste o que precisar.`
      : fonte === 'nicho' || fonte === 'falhou' ? 'Ajuste a lista ou digite quanto gasta.'
        : `Montamos uma receita de ${nomeMinusculo(estado.produto)} para você começar. Ajuste as quantidades ou tire o que não usa.`;
    const ajustando = !!edit?.ajustar;
    const seguir = () => {
      const receita = { ...estado.receita, ingredientes: ings.filter((x) => Number(x.quantidade) > 0) };
      // Mudou as quantidades: o rendimento pelo tamanho acompanha (se a pessoa não mexeu nele).
      const peloTamanho = ui.rendeManual ? null : rendePeloTamanho(receita, ui.porcaoPedido);
      avancar({ receita: peloTamanho ? { ...receita, rende: peloTamanho } : receita });
    };
    const temQtd = ings.some((x) => Number(x.quantidade) > 0);
    return {
      corpo: (
        <>
          <Pergunta titulo={titulo} sub={sub} />
          {fonte === 'ia' ? <View style={s.selo}><Icon name="zap" size={12} color={VERDE} /><Text style={s.seloTexto}>Montada pela IA</Text></View> : null}
          <View style={s.lista}>
            <Text style={s.listaTitulo}>RECEITA INTEIRA ({ings.length})</Text>
            {ings.map((it, i) => (
              <View key={`${it.nome}-${i}`} style={s.item}>
                <Text style={s.itemNome} numberOfLines={2}>{it.nome}</Text>
                <View style={s.stepper}>
                  <Pressable style={s.stepBtn} onPress={() => mudarIngrediente(i, { quantidade: Math.max(0, Math.round((it.quantidade - passoQtd(it.unidade, it.quantidade - 0.001)) * 100) / 100) })} accessibilityRole="button" accessibilityLabel={`Menos ${it.nome}`}>
                    <Text style={s.stepSinal}>−</Text>
                  </Pressable>
                  <CampoNumero style={s.stepInput} valor={it.quantidade} ler={lerQtd} onValor={(x) => mudarIngrediente(i, { quantidade: x || 0 })} accessibilityLabel={`Quantidade de ${it.nome} em ${it.unidade}`} />
                  <Text style={s.stepUn}>{it.unidade}</Text>
                  <Pressable style={s.stepBtn} onPress={() => mudarIngrediente(i, { quantidade: Math.round((it.quantidade + passoQtd(it.unidade, it.quantidade)) * 100) / 100 })} accessibilityRole="button" accessibilityLabel={`Mais ${it.nome}`}>
                    <Text style={s.stepSinal}>+</Text>
                  </Pressable>
                </View>
                <Pressable onPress={() => tirarIngrediente(i)} style={s.tirar} accessibilityRole="button" accessibilityLabel={`Tirar ${it.nome}`}>
                  <Icon name="x" size={18} color="#8a929c" />
                </Pressable>
              </View>
            ))}
            {estado.receita.embalagem ? (
              <View style={s.item}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemNome}>{estado.receita.embalagem.nome}</Text>
                  <Text style={s.itemSub}>Embalagem, 1 por {porcao}</Text>
                </View>
                <Pressable onPress={() => setEstado((e) => ({ ...e, receita: { ...e.receita, embalagem: null } }))} style={s.tirar} accessibilityRole="button" accessibilityLabel="Tirar a embalagem">
                  <Icon name="x" size={18} color="#8a929c" />
                </Pressable>
              </View>
            ) : null}
            {outroIng !== null ? (
              <View style={s.outro}>
                <TextInput style={s.outroInput} value={outroIng} onChangeText={setOutroIng} onSubmitEditing={porOutroIngrediente} autoFocus placeholder="100 g de coco ralado" placeholderTextColor={colors.placeholder} accessibilityLabel="Outro ingrediente com a quantidade" />
                <Pressable style={s.outroBtn} onPress={porOutroIngrediente} accessibilityRole="button"><Text style={s.outroBtnTexto}>Pôr</Text></Pressable>
              </View>
            ) : (
              <Pressable onPress={() => setOutroIng('')} style={s.mais} accessibilityRole="button">
                <Icon name="plus" size={18} color={VERDE} />
                <Text style={s.maisTexto}>Outro ingrediente</Text>
              </Pressable>
            )}
          </View>
          {msg ? <Text style={s.msg} accessibilityLiveRegion="polite">{msg}</Text> : null}
          <Link texto="Prefiro digitar quanto gasto na receita" onPress={() => irPara('custo', { ...estado, _ui: { ...ui, semReceita: true, sugeridos: ings.length ? ings : ui.sugeridos } })} />
        </>
      ),
      // A pergunta fica colada aos botões (X12).
      rodape: ajustando ? (
        <View style={{ gap: 8 }}>
          <Text style={s.perguntaRodape}>Mude as quantidades, tire o que não usa ou ponha outro ingrediente.</Text>
          <Botao texto="Pronto, continuar" icone="arrow-right" disabled={!temQtd} onPress={seguir} />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={s.perguntaRodape}>Parece com a sua receita?</Text>
          <View style={s.botoesLado}>
            <View style={{ flex: 1 }}><Botao texto="Vou ajustar" tipo="sec" onPress={() => setEdit({ ajustar: true })} /></View>
            <View style={{ flex: 1 }}><Botao texto="Parece, sim" icone="check" disabled={!temQtd} onPress={seguir} /></View>
          </View>
        </View>
      ),
    };
  }

  function telaCusto() {
    const atual = estado.receita.ingredientes?.length === 1 && /\(custo\)$/.test(estado.receita.ingredientes[0].nome) ? estado.receita.ingredientes[0].precoCompra : null;
    const valor = edit?.custo !== undefined ? edit.custo : atual;
    const temSugeridos = Array.isArray(ui.sugeridos) && ui.sugeridos.length > 0;
    return {
      corpo: (
        <>
          <Pergunta titulo="Quanto você gasta para fazer uma receita inteira?" sub="Some tudo que vai na panela. Uma ideia já serve." />
          <CampoDinheiro valor={valor} onValor={(x) => setEdit({ custo: x })} label="Quanto gasta na receita inteira" autoFocus />
          {temSugeridos ? <Link texto="Voltar para a receita montada" onPress={() => irPara('receita', { ...estado, receita: { ...estado.receita, ingredientes: ui.sugeridos }, _ui: { ...ui, semReceita: false } })} /> : null}
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" disabled={!(Number(valor) > 0)} onPress={() => avancar({ receita: { ...estado.receita, ingredientes: [ingredienteDeCusto(estado.produto, valor)] } }, { semReceita: true })} />,
    };
  }

  function telaRende() {
    const rende = Math.max(1, Math.round(Number(estado.receita.rende) || 1));
    const setRende = (r) => setEstado((e) => ({ ...e, receita: { ...e.receita, rende: Math.min(1000, Math.max(1, Math.round(r))) }, _ui: { ...(e._ui || {}), rendeManual: true } }));
    const peso = pesoDaPorcao(estado.receita, rende);
    const pedida = ui.porcaoPedido;
    // Rendimento pelo tamanho do pedido: já é o valor inicial; só sugere de novo se a pessoa mudou bastante.
    const peloTamanho = ui.semReceita ? null : rendePeloTamanho(estado.receita, pedida);
    const noTamanho = peloTamanho != null && Math.abs(peloTamanho - rende) / rende <= 0.15;
    const sugestao = peloTamanho != null && !noTamanho ? peloTamanho : null;
    return {
      corpo: (
        <>
          <Pergunta titulo="Quanto a receita rende?" sub={`Quantas ${porcoes} saem da receita inteira.`} />
          <View style={s.contador}>
            <Pressable style={s.contadorBtn} onPress={() => setRende(rende - 1)} accessibilityRole="button" accessibilityLabel="Menos um"><Text style={s.contadorSinal}>−</Text></Pressable>
            <View style={{ alignItems: 'center', minWidth: 110 }}>
              <CampoNumero style={s.contadorNum} valor={rende} fmt={(v) => String(v || '')} ler={lerQtd} onValor={(x) => { if (x >= 1) setRende(x); }} accessibilityLabel={`Quanto a receita rende, em ${porcoes}`} />
              <Text style={s.contadorUn}>{rende === 1 ? porcao : porcoes}</Text>
            </View>
            <Pressable style={s.contadorBtn} onPress={() => setRende(rende + 1)} accessibilityRole="button" accessibilityLabel="Mais um"><Text style={s.contadorSinal}>+</Text></Pressable>
          </View>
          {peso && !ui.semReceita ? (
            <Text style={s.peso}>Cada {porcao} fica com uns {peso.valor} {peso.unidade}{noTamanho ? ', o tamanho que você disse.' : '.'}</Text>
          ) : null}
          {sugestao ? (
            <View style={{ alignItems: 'center', marginTop: 12, gap: 8 }}>
              <Text style={s.dica}>Você disse {pedida.valor} {pedida.unidade}. Nesse tamanho, rende uns {sugestao}.</Text>
              <ChipToque texto={`Usar ${sugestao}`} onPress={() => setRende(sugestao)} />
            </View>
          ) : null}
        </>
      ),
      rodape: <Botao texto="Isso mesmo" icone="check" onPress={() => irParaPrecos({ ...estado, receita: { ...estado.receita, rende } })} />,
    };
  }

  /** Muda a embalagem principal (ou uma das outras, `i` ≥ 0). */
  function mudarEmbalagem(patch, i = -1) {
    setEstado((e) => {
      if (i < 0) return { ...e, receita: { ...e.receita, embalagem: { ...e.receita.embalagem, ...patch } } };
      const outras = (e.receita.outrasEmbalagens || []).map((x, j) => (j === i ? { ...x, ...patch } : x));
      return { ...e, receita: { ...e.receita, outrasEmbalagens: outras } };
    });
  }

  /** Cartão anterior/próximo do carrossel sem mudar nada. */
  function irCartao(delta) {
    const cartoes = ui.cartoes || cartoesDePreco(estado.receita);
    const idx = Math.min(ui.precoIdx || 0, Math.max(0, cartoes.length - 1)) + delta;
    if (idx < 0) return;
    if (idx >= cartoes.length) { confirmarCartao(); return; }
    setEdit(null);
    setEstado((e) => ({ ...e, _ui: { ...e._ui, precoIdx: idx } }));
  }

  function telaPrecos() {
    const cartoes = ui.cartoes || cartoesDePreco(estado.receita);
    const idx = Math.min(ui.precoIdx || 0, Math.max(0, cartoes.length - 1));
    const c = cartoes[idx];
    if (!c) return { corpo: null, rodape: <Botao texto="Continuar" onPress={() => confirmarCartao()} /> };
    const emb = c.tipo === 'embalagem';
    const ing = emb ? null : estado.receita.ingredientes[c.indice];
    const item = emb ? estado.receita.embalagem : ing;
    if (!item) return { corpo: null, rodape: <Botao texto="Continuar" onPress={() => confirmarCartao()} /> };

    // Ingrediente: por kg/L/un. Embalagem: o pacote (preço + quantas vêm) e o preço de cada uma.
    const qtdPacote = Math.max(1, Number(item.quantidade) || 1);
    const precoAtual = emb ? (Number(item.preco) > 0 ? Number(item.preco) : null) : precoPorKg(item);
    const cadaEmb = emb && precoAtual ? precoAtual / qtdPacote : null;
    const semPreco = !(precoAtual > 0);
    const editando = (!!edit && edit.preco !== undefined) || semPreco;
    const unBase = emb ? 'un' : item.unidade;
    const opcoesUn = unBase === 'g' ? ['kg', 'g'] : unBase === 'ml' ? ['L', 'ml'] : ['un'];
    const ed = edit && edit.preco !== undefined ? edit : { preco: null, qtd: emb ? qtdPacote : 1, un: opcoesUn[0] };
    const fator = { kg: 1000, L: 1000, g: 1, ml: 1, un: 1 }[ed.un] || 1;
    const porKgEd = Number(ed.preco) > 0 && Number(ed.qtd) > 0 ? (unBase === 'un' ? Number(ed.preco) / Number(ed.qtd) : (Number(ed.preco) / (Number(ed.qtd) * fator)) * 1000) : null;
    const fora = porKgEd != null && foraDaMedia(porKgEd, item.medio);
    const peso = emb ? 0 : pesoNoCusto(estado.receita, c.indice);
    const daConta = !!item.contaId;
    const nIng = cartoes.filter((x) => x.tipo !== 'embalagem').length;
    const produto = estado.produto || 'produto';
    const outras = Array.isArray(estado.receita.outrasEmbalagens) ? estado.receita.outrasEmbalagens : [];
    const porUnidade = Math.max(1, Number(item.porUnidade) || 1);

    function gravarEdicao() {
      if (!(Number(ed.preco) > 0) || !(Number(ed.qtd) > 0)) return;
      let e;
      if (emb) {
        e = { ...estado, receita: { ...estado.receita, embalagem: { ...item, preco: Number(ed.preco), quantidade: Number(ed.qtd), fonte: 'usuario' } } };
      } else {
        const novo = { ...item, precoCompra: Number(ed.preco), qtdCompra: Number(ed.qtd), unidadeCompra: ed.un, fonte: 'usuario' };
        e = { ...estado, receita: { ...estado.receita, ingredientes: estado.receita.ingredientes.map((x, j) => (j === c.indice ? novo : x)) } };
      }
      confirmarCartao(e);
    }

    function porOutraEmbalagem() {
      const o = edit?.outraEmb || {};
      const nome = String(o.nome || '').trim();
      if (!nome || !(Number(o.preco) > 0) || !(Number(o.qtd) > 0)) return;
      setEstado((e) => ({ ...e, receita: { ...e.receita, outrasEmbalagens: [...(e.receita.outrasEmbalagens || []), { nome, preco: Number(o.preco), quantidade: Number(o.qtd), porUnidade: 1, fonte: 'usuario' }] } }));
      setEdit(null);
    }

    const cabeca = (
      <View style={s.cartaoTopo}>
        <View style={s.cartaoIconePeq}><Icon name={emb ? 'package' : 'shopping-bag'} size={22} color={VERDE} duotone /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {emb && edit?.nomeEmb !== undefined ? (
            <TextInput style={s.nomeEmbInput} value={edit.nomeEmb} onChangeText={(t) => setEdit({ nomeEmb: t })} autoFocus placeholder="Nome da embalagem" placeholderTextColor={colors.placeholder} onSubmitEditing={() => { if (edit.nomeEmb.trim()) mudarEmbalagem({ nome: edit.nomeEmb.trim(), contaId: null }); setEdit(null); }} accessibilityLabel="Nome da embalagem" />
          ) : <Text style={s.cartaoNomePeq} numberOfLines={2}>{item.nome}</Text>}
          {!emb ? <Text style={s.cartaoUso}>{idx + 1} de {nIng}{peso > 0 ? ` · ${Math.round(peso * 100)}% no custo da receita` : ''}</Text> : null}
        </View>
        {emb ? (
          edit?.nomeEmb !== undefined
            ? <Pressable onPress={() => { if (edit.nomeEmb.trim()) mudarEmbalagem({ nome: edit.nomeEmb.trim(), contaId: null }); setEdit(null); }} style={s.trocar} accessibilityRole="button"><Text style={s.trocarTexto}>OK</Text></Pressable>
            : <Pressable onPress={() => setEdit({ nomeEmb: item.nome })} style={s.trocar} accessibilityRole="button" accessibilityLabel="Trocar a embalagem"><Text style={s.trocarTexto}>Trocar</Text></Pressable>
        ) : (
          <View style={s.setas}>
            <Pressable onPress={() => irCartao(-1)} disabled={idx === 0} style={[s.seta, idx === 0 && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel="Ingrediente anterior"><Icon name="chevron-left" size={20} color={VERDE} /></Pressable>
            <Pressable onPress={() => irCartao(1)} style={s.seta} accessibilityRole="button" accessibilityLabel="Próximo"><Icon name="chevron-right" size={20} color={VERDE} /></Pressable>
          </View>
        )}
      </View>
    );

    const linhaQtd = emb ? (
      <View style={s.cartaoLinha}>
        <Text style={s.cartaoLinhaT}>Quantas por {porcao}</Text>
        <View style={s.stepper}>
          <Pressable style={s.stepBtn} onPress={() => mudarEmbalagem({ porUnidade: Math.max(1, porUnidade - 1) })} accessibilityRole="button" accessibilityLabel="Menos uma embalagem"><Text style={s.stepSinal}>−</Text></Pressable>
          <Text style={s.stepValor}>{porUnidade}</Text>
          <Pressable style={s.stepBtn} onPress={() => mudarEmbalagem({ porUnidade: Math.min(50, porUnidade + 1) })} accessibilityRole="button" accessibilityLabel="Mais uma embalagem"><Text style={s.stepSinal}>+</Text></Pressable>
        </View>
      </View>
    ) : (
      <View style={s.cartaoLinha}>
        <Text style={s.cartaoLinhaT}>Na receita</Text>
        <View style={s.stepper}>
          <Pressable style={s.stepBtn} onPress={() => mudarIngrediente(c.indice, { quantidade: Math.max(0, Math.round((item.quantidade - passoQtd(item.unidade, item.quantidade - 0.001)) * 100) / 100) })} accessibilityRole="button" accessibilityLabel={`Menos ${item.nome}`}><Text style={s.stepSinal}>−</Text></Pressable>
          <CampoNumero style={s.stepInput} valor={item.quantidade} ler={lerQtd} onValor={(x) => mudarIngrediente(c.indice, { quantidade: x || 0 })} accessibilityLabel={`Quantidade de ${item.nome} em ${item.unidade}`} />
          <Text style={s.stepUn}>{item.unidade}</Text>
          <Pressable style={s.stepBtn} onPress={() => mudarIngrediente(c.indice, { quantidade: Math.round((item.quantidade + passoQtd(item.unidade, item.quantidade)) * 100) / 100 })} accessibilityRole="button" accessibilityLabel={`Mais ${item.nome}`}><Text style={s.stepSinal}>+</Text></Pressable>
        </View>
      </View>
    );

    const selo = daConta || item.fonte === 'usuario' ? 'O preço que você já usa' : 'Preço médio do mercado';
    return {
      corpo: (
        <>
          <Pergunta
            titulo={emb ? 'E a embalagem?' : `Quanto você paga nos ingredientes do ${produto}?`}
            sub={emb ? `O que vai junto em cada ${porcao} vendido.` : 'Já colocamos o preço médio do mercado. Conferimos os mais caros da receita.'}
          />
          <View style={s.cartaoPeq}>
            {cabeca}
            {linhaQtd}
            {!editando ? (
              <View style={[s.cartaoLinha, { alignItems: 'flex-start' }]}>
                <Text style={[s.cartaoLinhaT, { marginTop: 6 }]}>Você paga</Text>
                <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                    <Text style={s.precoMedio}>{formatCurrency(precoAtual)}</Text>
                    <Text style={s.precoMedioQ}>{emb ? (qtdPacote > 1 ? `o pacote com ${fmtNum(qtdPacote)}` : 'cada uma') : `o ${rotuloCompra(item.unidade)}`}</Text>
                  </View>
                  <View style={s.seloAm}><Text style={s.seloAmTexto}>{emb && qtdPacote > 1 ? `${fmtReais2(cadaEmb)} cada · ${selo.toLowerCase()}` : selo}</Text></View>
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 14, gap: 10 }}>
                <Text style={[s.rotuloPeq, { marginTop: 0 }]}>{semPreco ? 'Quanto você paga?' : 'Quanto você paga, então?'}</Text>
                <CampoDinheiro valor={ed.preco} onValor={(x) => setEdit({ ...ed, preco: x })} label={`Preço de ${item.nome}`} autoFocus={!semPreco} />
                <View style={s.porLinha}>
                  <Text style={s.porTexto}>{emb ? 'o pacote com' : 'por'}</Text>
                  <CampoNumero style={s.porInput} valor={ed.qtd} ler={lerQtd} onValor={(x) => setEdit({ ...ed, qtd: x })} accessibilityLabel="Quantidade que vem nesse preço" />
                  {opcoesUn.length > 1 ? opcoesUn.map((u) => (
                    <Pressable key={u} onPress={() => setEdit({ ...ed, un: u })} style={[s.unChip, ed.un === u && s.unChipOn]} accessibilityRole="button" accessibilityState={{ selected: ed.un === u }}>
                      <Text style={[s.unChipTexto, ed.un === u && { color: '#fff' }]}>{u}</Text>
                    </Pressable>
                  )) : <Text style={s.porTexto}>{Number(ed.qtd) === 1 ? 'unidade' : 'unidades'}</Text>}
                </View>
                {fora ? <Aviso texto={`Bem longe da média (${formatCurrency(item.medio)} ${emb || unBase === 'un' ? 'a unidade' : `o ${rotuloCompra(unBase)}`}). Confira o preço e a quantidade.`} /> : null}
                {semPreco && !emb ? <Text style={s.dica}>Sem preço, ele fica fora do custo por enquanto.</Text> : null}
              </View>
            )}
          </View>
          {!emb ? <Pontos total={nIng} atual={idx} /> : null}
          {emb ? (
            <View style={{ marginTop: 14, gap: 8 }}>
              {outras.map((o, i) => (
                <View key={`${o.nome}-${i}`} style={s.outraEmb}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.itemNome}>{o.nome}</Text>
                    <Text style={s.itemSub}>{fmtReais2((Number(o.preco) || 0) / Math.max(1, Number(o.quantidade) || 1))} cada · {Math.max(1, Number(o.porUnidade) || 1)} por {porcao}</Text>
                  </View>
                  <Pressable onPress={() => setEstado((e) => ({ ...e, receita: { ...e.receita, outrasEmbalagens: outras.filter((_, j) => j !== i) } }))} style={s.tirar} accessibilityRole="button" accessibilityLabel={`Tirar ${o.nome}`}>
                    <Icon name="x" size={18} color="#8a929c" />
                  </Pressable>
                </View>
              ))}
              {edit?.outraEmb ? (
                <View style={s.outraEmbForm}>
                  <TextInput style={s.outroInput} value={edit.outraEmb.nome || ''} onChangeText={(t) => setEdit({ outraEmb: { ...edit.outraEmb, nome: t } })} autoFocus placeholder="Caixinha, saquinho, etiqueta..." placeholderTextColor={colors.placeholder} accessibilityLabel="Nome da outra embalagem" />
                  <CampoDinheiro valor={edit.outraEmb.preco ?? null} onValor={(x) => setEdit({ outraEmb: { ...edit.outraEmb, preco: x } })} label="Preço do pacote" />
                  <View style={s.porLinha}>
                    <Text style={s.porTexto}>o pacote com</Text>
                    <CampoNumero style={s.porInput} valor={edit.outraEmb.qtd ?? 1} ler={lerQtd} onValor={(x) => setEdit({ outraEmb: { ...edit.outraEmb, qtd: x } })} accessibilityLabel="Quantas vêm no pacote" />
                    <Text style={s.porTexto}>unidades</Text>
                  </View>
                  <View style={s.botoesLado}>
                    <View style={{ flex: 1 }}><Botao texto="Cancelar" tipo="sec" onPress={() => setEdit(null)} /></View>
                    <View style={{ flex: 1 }}><Botao texto="Pôr" icone="plus" disabled={!(String(edit.outraEmb.nome || '').trim() && Number(edit.outraEmb.preco) > 0 && Number(edit.outraEmb.qtd ?? 1) > 0)} onPress={() => porOutraEmbalagem()} /></View>
                  </View>
                </View>
              ) : !editando ? (
                <Pressable onPress={() => setEdit({ outraEmb: { nome: '', preco: null, qtd: 1 } })} style={s.maisSolto} accessibilityRole="button" accessibilityLabel="Outra embalagem: caixinha, saquinho, etiqueta">
                  <Icon name="plus" size={18} color={VERDE} />
                  {/* Cabe na largura: o exemplo vai embaixo, em letra menor (antes vazava para a direita). */}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.maisTexto}>Outra embalagem</Text>
                    <Text style={s.maisSub}>Caixinha, saquinho, etiqueta</Text>
                  </View>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </>
      ),
      // Sempre 2 botões do mesmo tamanho: mesma posição em todos os cartões.
      rodape: edit?.outraEmb || edit?.nomeEmb !== undefined ? null : !editando ? (
        <View style={{ gap: 10 }}>
          <Botao texto="Pago isso mesmo" icone="check" onPress={() => confirmarCartao()} />
          {emb ? (
            <View style={s.botoesLado}>
              <View style={{ flex: 1 }}><Botao texto="Pago outro valor" tipo="sec" onPress={() => setEdit({ preco: null, qtd: qtdPacote, un: 'un' })} /></View>
              <View style={{ flex: 1 }}><Botao texto="Não uso" tipo="sec" onPress={() => confirmarCartao({ ...estado, receita: { ...estado.receita, embalagem: null } })} /></View>
            </View>
          ) : <Botao texto="Pago outro valor" tipo="sec" onPress={() => setEdit({ preco: null, qtd: 1, un: opcoesUn[0] })} />}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Botao texto="Confirmar" icone="check" disabled={!(Number(ed.preco) > 0 && Number(ed.qtd) > 0)} onPress={gravarEdicao} />
          {semPreco ? <Botao texto={emb ? 'Não uso embalagem' : 'Não sei agora'} tipo="sec" onPress={() => confirmarCartao(emb ? { ...estado, receita: { ...estado.receita, embalagem: null } } : undefined)} />
            : <Botao texto="Voltar ao preço médio" tipo="sec" onPress={() => setEdit(null)} />}
        </View>
      ),
    };
  }

  /** Tela de opções com "Outro valor" (salário, vendas, imposto). */
  function telaOpcoes({ titulo, sub, opcoes: base, atual: atualResp, seu, rotulo, subRotulo, destaque, onEscolher, outro, nota, metade, confirmar, notaEscolha }) {
    // confirmar: o toque só marca; segue no botão (para dar tempo de ler a nota da escolha).
    const marcado = confirmar && edit?.sel !== undefined ? edit.sel : null;
    const atual = marcado != null ? marcado : atualResp;
    // seu = valor que a conta já tem no Financeiro: entra nas opções, marcado.
    const temSeu = seu != null && Number.isFinite(Number(seu));
    const opcoes = temSeu ? opcoesComAtual(base, seu) : base;
    const ehSeu = (v) => temSeu && Math.abs(v - Number(seu)) < 1e-9;
    const emOutro = edit?.outro !== undefined;
    const ehOpcao = opcoes.some((o) => atual != null && Math.abs(o.valor - atual) < 1e-9);
    return {
      corpo: (
        <>
          <Pergunta titulo={titulo} sub={sub} />
          <View style={[s.grade, metade && s.gradeDupla]}>
            {opcoes.map((o) => (
              <CartaoEscolha
                key={String(o.valor)}
                metade={metade}
                titulo={o.rotulo || rotulo(o.valor)}
                subtitulo={subRotulo ? subRotulo(o.valor) : null}
                destaque={ehSeu(o.valor) ? 'Seu valor atual' : destaque ? destaque(o.valor) : null}
                selecionado={!emOutro && atual != null && Math.abs(o.valor - atual) < 1e-9}
                onPress={() => { if (confirmar) { setEdit({ sel: o.valor }); return; } setEdit(null); onEscolher(o.valor); }}
              />
            ))}
            <CartaoEscolha metade={metade} titulo="Outro valor" icone="edit-3" selecionado={emOutro || (atual != null && !ehOpcao)} onPress={() => setEdit({ outro: atual != null && !ehOpcao ? atual : null })} />
          </View>
          {emOutro ? <View style={{ marginTop: 14 }}>{outro.campo(edit.outro, (x) => setEdit({ outro: x }))}</View> : null}
          {notaEscolha ? <Aviso texto={notaEscolha(emOutro ? (outro.valido(edit.outro) ? outro.converter(edit.outro) : null) : marcado)} /> : null}
          {nota ? (typeof nota === 'string' ? <Text style={[s.dica, { marginTop: 16 }]}>{nota}</Text> : <View style={{ marginTop: 16 }}>{nota}</View>) : null}
        </>
      ),
      rodape: emOutro ? <Botao texto="Continuar" icone="arrow-right" disabled={!outro.valido(edit.outro)} onPress={() => onEscolher(outro.converter(edit.outro), true)} />
        : marcado != null ? <Botao texto="Continuar" icone="arrow-right" onPress={() => onEscolher(marcado, true)} /> : null,
    };
  }

  /** Comemoração da receita (X22): confete, quanto custa cada unidade, parte 1 feita. */
  function telaReceitaPronta() {
    const cu = pilha.camadas.filter((c) => c.chave === 'ingredientes' || c.chave === 'embalagem').reduce((a, c) => a + (Number(c.valor) || 0), 0);
    const nomeEmb = estado.receita?.embalagem?.nome ? String(estado.receita.embalagem.nome).toLowerCase() : null;
    return {
      corpo: (
        <View style={{ alignItems: 'center', paddingTop: 24 }}>
          <View style={s.festaIcone}><Icon name="check-circle" size={46} color="#fff" weight="fill" /></View>
          <Text style={[s.h1, { textAlign: 'center' }]}>Receita pronta!</Text>
          <View style={s.festaCartao}>
            <Text style={s.festaRotulo}>Cada {porcao} custa</Text>
            <Text style={s.festaValor}>{formatCurrency(cu)}</Text>
            <Text style={s.festaRotulo}>para fazer{nomeEmb ? `, com a ${nomeEmb}` : ''}.</Text>
          </View>
          <View style={s.festaSelo}><Icon name="star" size={16} color="#a17d12" weight="fill" /><Text style={s.festaSeloTexto}>Parte 1 de 3 feita!</Text></View>
        </View>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" onPress={() => avancar()} />,
    };
  }

  function telaSalario() {
    return telaOpcoes({
      titulo: 'Quanto você quer tirar de salário por mês com o negócio?',
      sub: 'Pense no quanto quer receber no fim do mês pelo seu trabalho.',
      opcoes: padroes.salarioOpcoes,
      atual: estado.salario,
      seu: Number(atual?.salario) > 0 ? atual.salario : null,
      rotulo: fmtReais,
      subRotulo: (v) => (v === SALARIO_MINIMO ? `Um salário mínimo (${SALARIO_MINIMO_ANO})` : null),
      onEscolher: (v, direto) => (direto ? avancar({ salario: v }) : escolherEAvancar({ salario: v })),
      outro: { campo: (v, set) => <CampoDinheiro valor={v} onValor={set} label="Quanto quer tirar de salário por mês" autoFocus sufixo="por mês" />, valido: (v) => Number(v) > 0, converter: Number },
    });
  }

  /** Onde você produz? (X31) Em casa pula o aluguel e as contas viram "a parte da produção". */
  function telaLocal() {
    const seu = atual?.partes?.local || null;
    const escolher = (local) => escolherEAvancar(local === 'casa'
      ? { local, contas: { ...(estado.contas || {}), aluguel: 0 } }
      : { local });
    const op = (chave, titulo, subtitulo, icone) => (
      <CartaoEscolha titulo={titulo} subtitulo={subtitulo} icone={icone} destaque={seu === chave ? 'Sua resposta de antes' : null} selecionado={estado.local === chave} onPress={() => escolher(chave)} />
    );
    return {
      corpo: (
        <>
          <Pergunta titulo="Onde você produz?" sub="Muda o jeito de contar aluguel e contas de casa." />
          <View style={s.grade}>
            {op('casa', 'Em casa', 'Uso a cozinha de casa', 'home')}
            {op('espaco', 'Num espaço do negócio', 'Ponto, cozinha alugada ou própria', 'storefront')}
            {op('ambos', 'Os dois', 'Produzo em casa e tenho um ponto', 'layers')}
          </View>
        </>
      ),
      rodape: null,
    };
  }

  function telaAluguel() {
    const conta = CONTA_ALUGUEL;
    const combinada = contaCombinada(atual, conta.chave);
    const seuConta = atual?.contas?.[conta.chave];
    const temSeu = !combinada && seuConta != null && Number.isFinite(Number(seuConta));
    const tipico = Math.max(0, Number(temSeu ? seuConta : padroes.contas[conta.chave]) || 0);
    const emOutro = edit?.conta !== undefined;
    return {
      corpo: (
        <>
          <Pergunta titulo={conta.pergunta} sub={estado.local === 'ambos' ? 'Do ponto ou da cozinha que você aluga. A casa não entra aqui.' : estado.local === 'espaco' ? 'Do ponto ou da cozinha do negócio.' : conta.dica} />
          <View style={s.cartao}>
            <View style={[s.cartaoIcone, { backgroundColor: MENTA_CL }]}><Icon name={conta.icone} size={24} color={VERDE} /></View>
            <Text style={s.cartaoNome}>{conta.titulo}</Text>
            {combinada && !emOutro ? (
              <View style={s.precoGrande}>
                <Text style={s.precoGrandeQ}>{combinada.descricao ? `Já está na sua conta '${combinada.descricao}' (${fmtReais(combinada.valor)}).` : 'Já está numa conta junta com outra.'}</Text>
                <View style={s.seloAm}><Text style={s.seloAmTexto}>Seu valor atual</Text></View>
              </View>
            ) : emOutro ? (
              <View style={{ marginTop: 14 }}>
                <CampoDinheiro valor={edit.conta} onValor={(x) => setEdit({ conta: x })} label={`Quanto paga de ${conta.titulo}`} autoFocus sufixo="por mês" />
              </View>
            ) : tipico > 0 ? (
              <View style={s.precoGrande}>
                <Text style={s.precoGrandeValor}>{fmtReais(tipico)}</Text>
                <Text style={s.precoGrandeQ}>por mês</Text>
                <View style={s.seloAm}><Text style={s.seloAmTexto}>{temSeu ? 'Seu valor atual' : 'Valor comum no seu ramo'}</Text></View>
              </View>
            ) : temSeu ? (
              <View style={s.seloAm}><Text style={s.seloAmTexto}>Seu valor atual: não tem essa conta</Text></View>
            ) : null}
          </View>
        </>
      ),
      rodape: emOutro ? (
        <View style={{ gap: 10 }}>
          <Botao texto="Confirmar" icone="check" disabled={!(Number(edit.conta) >= 0) || edit.conta === null} onPress={() => responderAluguel(edit.conta)} />
          <Botao texto="Não pago aluguel" tipo="sec" onPress={() => responderAluguel(0)} />
        </View>
      ) : combinada ? (
        <View style={{ gap: 10 }}>
          <Botao texto="Já está incluída" icone="check" onPress={() => responderAluguel(0)} />
          <Botao texto="Pago outro valor" tipo="sec" onPress={() => setEdit({ conta: null })} />
        </View>
      ) : tipico > 0 ? (
        <View style={{ gap: 10 }}>
          <Botao texto={temSeu ? `Continua ${fmtReais(tipico)}` : `Pago perto de ${fmtReais(tipico)}`} icone="check" onPress={() => responderAluguel(tipico)} />
          <Botao texto="Pago outro valor" tipo="sec" onPress={() => setEdit({ conta: null })} />
          <Link texto="Não pago aluguel" onPress={() => responderAluguel(0)} />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {/* Rodada 3: quem chega aqui tem um espaço do negócio, então o normal é pagar. */}
          <Botao texto="Pago, vou digitar" icone="edit-3" onPress={() => setEdit({ conta: null })} />
          <Botao texto="Não pago aluguel" tipo="sec" onPress={() => responderAluguel(0)} />
        </View>
      ),
    };
  }

  /** Luz, água, gás e internet numa tela só: valores já preenchidos, cada um editável ou "Não tenho". */
  function telaContas() {
    const contas = contasPreenchidas(estado.contas, padroes.contas, atual);
    const chaves = CONTAS_DO_MES.map((c) => c.chave);
    const total = totalDasContas(contas, chaves);
    const temSeus = CONTAS_DO_MES.some((c) => atual?.contas?.[c.chave] != null);
    const emCasa = estado.local === 'casa';
    const DICA_CASA = {
      energia: 'Forno, geladeira e freezer. Só a parte da produção.',
      agua: 'A que vai na produção e na limpeza.',
      gas: 'Botijão ou encanado, só o que usa para produzir.',
      internet: 'A parte que usa para vender e atender.',
    };
    return {
      corpo: (
        <>
          <Pergunta
            titulo={emCasa ? 'Quanto a produção gasta das contas de casa?' : 'Suas contas do mês'}
            sub={temSeus ? 'Esses são os valores que você já tinha. Mude o que precisar.'
              : emCasa ? 'Só a parte do negócio. Não sabe? Uns 30% da conta costuma ser um bom chute.'
                : 'Só a parte do negócio. Já pusemos valores comuns no seu ramo: troque pelo seu ou toque em "Não pago essa".'}
          />
          <View style={s.lista}>
            {CONTAS_DO_MES.map((conta, i) => {
              const v = contas[conta.chave];
              const nao = !(Number(v) > 0);
              const combinada = contaCombinada(atual, conta.chave);
              const sugerido = valorSugeridoConta(conta.chave, padroes.contas, atual);
              const seu = atual?.contas?.[conta.chave];
              const nota = combinada
                ? (combinada.descricao ? `Já está na sua conta '${combinada.descricao}'.` : 'Já está numa conta junta com outra.')
                : nao ? 'Não entra no preço.'
                  : seu != null && Number.isFinite(Number(seu)) ? 'Seu valor atual' : emCasa ? DICA_CASA[conta.chave] || conta.dica : conta.dica;
              // "Não pago essa" zera a conta e vira "Desfazer" (volta o valor de antes).
              const naoPago = () => {
                setContasAntes((a) => ({ ...a, [conta.chave]: Number(v) > 0 ? Number(v) : null }));
                mudarConta(conta.chave, 0);
              };
              const desfazer = () => {
                const antes = Number(contasAntes[conta.chave]) > 0 ? Number(contasAntes[conta.chave]) : sugerido > 0 ? sugerido : (Number(padroes.contas[conta.chave]) || null);
                mudarConta(conta.chave, antes);
              };
              return (
                <View key={conta.chave} style={[s.conta, i === 0 && { borderTopWidth: 0 }]}>
                  <View style={s.contaLinha}>
                    <View style={s.contaIcone}><Icon name={conta.icone} size={20} color={VERDE} /></View>
                    <Text style={s.contaNome} numberOfLines={2}>{conta.titulo}</Text>
                    <View style={[s.contaCampo, nao && s.contaCampoOff]}>
                      <Text style={s.contaRS}>R$</Text>
                      <CampoNumero
                        valor={v}
                        onValor={(x) => mudarConta(conta.chave, x)}
                        fmt={fmtDin}
                        ler={lerDin}
                        style={s.contaInput}
                        placeholder="0,00"
                        accessibilityLabel={`Quanto paga de ${conta.titulo} por mês`}
                      />
                    </View>
                  </View>
                  <View style={s.contaRodape}>
                    <Text style={s.contaNota} numberOfLines={2}>{nota}</Text>
                    {combinada && nao ? (
                      <View style={[s.contaNao, s.contaNaoOn]}>
                        <Icon name="check" size={14} color="#fff" />
                        <Text style={[s.contaNaoTexto, { color: '#fff' }]}>Já incluída</Text>
                      </View>
                    ) : nao ? (
                      <Pressable onPress={desfazer} style={s.contaNao} accessibilityRole="button" accessibilityLabel={`Desfazer: voltar a pagar ${conta.titulo}`}>
                        <Icon name="rotate-ccw" size={14} color={VERDE} />
                        <Text style={s.contaNaoTexto}>Desfazer</Text>
                      </Pressable>
                    ) : (
                      <Pressable onPress={naoPago} style={s.contaNao} accessibilityRole="button" accessibilityLabel={`Não pago ${conta.titulo}`}>
                        <Text style={s.contaNaoTexto}>Não pago essa</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
          <View style={s.contaTotal}>
            <Text style={s.contaTotalT}>Total por mês</Text>
            <Text style={s.contaTotalV}>{fmtReais2(total)}</Text>
          </View>
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" onPress={responderContas} />,
    };
  }

  /** Como você paga imposto? (X40–X42) MEI → DAS; empresa → % sobre as vendas; sem CNPJ → nada. */
  function telaMei() {
    const seuMei = atual ? (atual.mei ? 'mei' : Number(atual.impostoPerc) > 0 ? 'empresa' : atual.partes?.regime || null) : null;
    const cnpj = edit?.cnpj || ui.cnpj || seuMei || null;
    const das = edit?.das !== undefined ? edit.das : (estado.das || (Number(atual?.das) > 0 ? atual.das : padroes.das));
    const seuPerc = Number(atual?.impostoPerc) > 0 ? Number(atual.impostoPerc) : null;
    const percAtual = edit?.perc !== undefined ? edit.perc : (Number(estado.impostoPerc) > 0 ? estado.impostoPerc : seuPerc ?? padroes.impostoSimples);
    const emOutro = edit?.outroPerc !== undefined;
    const base = [0.04, 0.06, 0.08, 0.1];
    const opcoes = seuPerc != null && !base.some((x) => Math.abs(x - seuPerc) < 1e-9) ? [...base, seuPerc].sort((a, b) => a - b) : base;
    const ehOpcao = opcoes.some((o) => Math.abs(o - percAtual) < 1e-9);
    const percOutro = emOutro ? (Number(edit.outroPerc) >= 0 && edit.outroPerc != null ? Number(edit.outroPerc) / 100 : null) : null;
    const escolher = (k) => setEdit({ cnpj: k, das, perc: percAtual });
    const op = (k, titulo, subtitulo, icone) => (
      <CartaoEscolha titulo={titulo} subtitulo={subtitulo} destaque={seuMei === k ? 'Seu valor atual' : null} icone={icone} selecionado={cnpj === k} onPress={() => escolher(k)} />
    );
    let rodape = null;
    if (cnpj === 'mei') rodape = <Botao texto="Continuar" icone="arrow-right" disabled={!(Number(das) > 0)} onPress={() => avancar({ mei: true, das: Number(das), impostoPerc: atual?.mei ? null : 0 }, { cnpj: 'mei' })} />;
    else if (cnpj === 'empresa') {
      const perc = emOutro ? percOutro : percAtual;
      rodape = <Botao texto="Continuar" icone="arrow-right" disabled={!(perc >= 0 && perc < 0.5) || perc == null} onPress={() => avancar({ mei: false, das: null, impostoPerc: perc }, { cnpj: 'empresa' })} />;
    } else if (cnpj === 'nenhum') rodape = <Botao texto="Continuar" icone="arrow-right" onPress={() => avancar({ mei: false, das: null, impostoPerc: 0 }, { cnpj: 'nenhum' })} />;
    return {
      corpo: (
        <>
          <Pergunta titulo="Como você paga imposto?" sub="Muda como o imposto entra no preço." />
          <View style={s.grade}>
            {op('mei', 'Sim, sou MEI', 'Pago o DAS todo mês', 'briefcase')}
            {op('empresa', 'Tenho empresa, mas não sou MEI', 'Pago imposto sobre as vendas', 'file-text')}
            {op('nenhum', 'Ainda não tenho CNPJ', 'Vendo como pessoa física', 'user')}
          </View>
          {cnpj === 'mei' ? (
            <View style={{ marginTop: 18, gap: 8 }}>
              <Text style={[s.rotuloPeq, { marginTop: 0 }]}>Seu DAS por mês</Text>
              <CampoDinheiro valor={das} onValor={(x) => setEdit({ cnpj: 'mei', das: x, perc: percAtual })} label="Valor do DAS por mês" sufixo="por mês" />
              <Text style={s.dica}>Já vem o valor de {SALARIO_MINIMO_ANO}. Entra junto com as contas do mês.</Text>
            </View>
          ) : null}
          {cnpj === 'empresa' ? (
            <View style={{ marginTop: 18, gap: 10 }}>
              <Text style={[s.rotuloPeq, { marginTop: 0 }]}>Quanto paga sobre as vendas?</Text>
              <View style={s.chips}>
                {opcoes.map((o) => <ChipToque key={o} texto={fmtPerc(o)} ativo={!emOutro && Math.abs(o - percAtual) < 1e-9} onPress={() => setEdit({ cnpj: 'empresa', das, perc: o })} />)}
                <ChipToque texto="Outro" ativo={emOutro || !ehOpcao} onPress={() => setEdit({ cnpj: 'empresa', das, perc: percAtual, outroPerc: !ehOpcao ? Math.round(percAtual * 1000) / 10 : null })} />
              </View>
              {emOutro ? (
                <View style={s.campoDin}>
                  <CampoNumero valor={edit.outroPerc} onValor={(x) => setEdit({ ...edit, outroPerc: x })} style={s.campoDinInput} placeholder="6" accessibilityLabel="Imposto em porcentagem" autoFocus />
                  <Text style={s.campoDinRS}>%</Text>
                </View>
              ) : null}
              <Text style={s.dica}>No Simples Nacional, comércio começa em 4% e alimentação costuma ficar perto de 6%. Pergunte ao contador.</Text>
            </View>
          ) : null}
          {cnpj === 'nenhum' ? (
            <View style={[s.infoCartao, { marginTop: 18 }]}>
              <Icon name="info" size={18} color={VERDE} />
              <Text style={s.infoCartaoTexto}>Sem imposto no preço por enquanto. Quando abrir o MEI, é só mudar no Financeiro e os preços se atualizam.</Text>
            </View>
          ) : null}
        </>
      ),
      rodape,
    };
  }

  function telaFaturamento() {
    // Exemplo com o valor marcado (ou o sugerido): quanto cada unidade paga de salário e contas.
    const fatEx = Number(edit?.sel) > 0 ? Number(edit.sel) : Number(estado.faturamento) > 0 ? Number(estado.faturamento) : Number(atual?.faturamento) > 0 ? Number(atual.faturamento) : (padroes.faturamentoOpcoes[1]?.valor || 4000);
    let exemplo = null;
    try {
      const px = pilhaDoPreco({ ...estado, faturamento: fatEx });
      const sc = px.camadas.filter((c) => (c.chave === 'salario' || c.chave === 'contas') && !c.pendente).reduce((a, c) => a + c.valor, 0);
      if (!px.bloqueado && sc > 0) exemplo = `Com ${fmtReais(fatEx)} de vendas, cada ${porcao} paga ${fmtReais2(sc)} de salário e contas.`;
    } catch (_) { exemplo = null; }
    const porque = (
      <View>
        <Pressable onPress={() => setEdit((x) => ({ ...(x || {}), porque: !x?.porque }))} style={s.porque} accessibilityRole="button" accessibilityState={{ expanded: !!edit?.porque }}>
          <Icon name="help-circle" size={18} color={VERDE} />
          <Text style={s.porqueTexto}>Por que perguntamos?</Text>
          <Icon name={edit?.porque ? 'chevron-up' : 'chevron-down'} size={16} color={VERDE} />
        </Pressable>
        {edit?.porque ? (
          <View style={s.porqueCaixa}>
            <Text style={s.porqueCorpo}>Seu salário e as contas são divididos pelas vendas. Vendendo mais, cada produto carrega menos.</Text>
            {exemplo ? <Text style={[s.porqueCorpo, { fontFamily: fontFamily.semiBold, color: VERDE_ESC, marginTop: 8 }]}>{exemplo}</Text> : null}
          </View>
        ) : null}
      </View>
    );
    return telaOpcoes({
      titulo: 'Quanto o negócio vende por mês, somando tudo?',
      sub: 'Um mês normal, todos os produtos juntos. Se está começando, coloque quanto espera vender.',
      opcoes: padroes.faturamentoOpcoes,
      atual: estado.faturamento,
      // Média sem arredondar: igual à do banco, então "manter" não grava nada.
      seu: Number(atual?.faturamento) > 0 ? Number(atual.faturamento) : null,
      // Meses diferentes na conta: um valor só passa a valer para o ano todo.
      confirmar: faturamentoSazonal(atual),
      notaEscolha: faturamentoSazonal(atual)
        ? (v) => (v != null && Math.abs(Number(v) - (Number(atual.faturamento) || 0)) > 1 ? 'Esse valor vale para todos os meses do ano.' : null)
        : null,
      rotulo: fmtReais,
      metade: true,
      nota: porque,
      onEscolher: (v, direto) => (direto ? avancar({ faturamento: v }) : escolherEAvancar({ faturamento: v })),
      outro: { campo: (v, set) => <CampoDinheiro valor={v} onValor={set} label="Quanto vende por mês" autoFocus sufixo="por mês" />, valido: (v) => Number(v) > 0, converter: Number },
    });
  }

  /** Pagamento de agora (resposta desta vez, a de antes ou o padrão 60% no cartão a 3,5%). */
  function pagamentoAtual() {
    const seu = atual?.partes?.pagamento || null;
    return { base: estado.pagamento || seu || { cartao: 0.6, taxaCartao: padroes.taxaCartao, taxaPix: 0 }, seu };
  }

  /**
   * Tela A (rodada 3): "Como seus clientes pagam?" — só a divisão Pix/dinheiro × cartão.
   * As taxas ficam na tela B ('maquininha'); com tudo no Pix ela é pulada.
   */
  function telaPagamento() {
    const dupTaxas = taxasDuplicadas(atual);
    const { base, seu } = pagamentoAtual();
    const pag = edit?.pag || base;
    const mudar = (patch) => setEdit({ pag: { ...pag, ...patch } });
    const r3 = (x) => Math.round(x * 1000) / 1000;
    const pct = Math.round(pag.cartao * 100);
    const seguir = () => {
      const p = { cartao: pag.cartao, taxaCartao: pag.taxaCartao, taxaPix: pag.taxaPix };
      avancar({ pagamento: p, taxaCartao: taxaEfetiva(p) });
    };
    return {
      corpo: (
        <>
          <Pergunta titulo="Como seus clientes pagam?" sub="De cada R$ 100 que você vende, quanto vem no cartão?" />
          {dupTaxas ? (
            <View style={[s.aviso, { marginTop: 0, marginBottom: 12 }]}>
              <Icon name="info" size={16} color="#6b5208" />
              <Text style={s.avisoTexto}>{textoTaxasDuplicadas(dupTaxas)} Sua resposta aqui troca esse total por uma taxa média.</Text>
            </View>
          ) : null}
          <View style={s.cartaoPeq}>
            <View style={s.pagTopo}>
              <View style={s.pagLado}><Icon name="credit-card" size={18} color={VERDE} /><Text style={s.pagLadoT}>Cartão {pct}%</Text></View>
              <View style={s.pagLado}><Icon name="smartphone" size={18} color={VERDE} /><Text style={s.pagLadoT}>Pix e dinheiro {100 - pct}%</Text></View>
            </View>
            <View style={s.pagBarra}><View style={[s.pagBarraCartao, { flex: Math.max(0.0001, pag.cartao) }]} /><View style={{ flex: Math.max(0.0001, 1 - pag.cartao) }} /></View>
            <View style={[s.chips, { marginTop: 12 }]}>
              {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                <ChipToque key={v} texto={v === 0 ? 'Tudo no Pix' : v === 1 ? 'Tudo no cartão' : `${Math.round(v * 100)}%`} ativo={Math.abs(pag.cartao - v) < 1e-9} onPress={() => mudar({ cartao: v })} />
              ))}
            </View>
            <Ajuste rotulo="No cartão" valor={`${pct}%`} onMenos={() => mudar({ cartao: Math.max(0, r3(pag.cartao - 0.05)) })} onMais={() => mudar({ cartao: Math.min(1, r3(pag.cartao + 0.05)) })} nomeMenos="Menos vendas no cartão" nomeMais="Mais vendas no cartão" />
          </View>
          <Text style={[s.dica, { marginTop: 14 }]}>
            {pag.cartao === 0 ? 'Tudo no Pix e no dinheiro: sem taxa de maquininha.' : 'Na próxima tela você diz quanto a maquininha cobra.'}
            {seu && !estado.pagamento && !edit?.pag ? ' (Sua resposta de antes.)' : ''}
          </Text>
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" onPress={seguir} />,
    };
  }

  /**
   * Tela B (rodada 3): "Quanto a maquininha cobra?" (padrão 3,5%) e, se tem Pix,
   * "Sua conta cobra taxa no Pix?" (padrão 0%). Taxa média = %cartão × taxa do
   * cartão + resto × taxa do Pix (taxaEfetiva, a mesma de antes).
   */
  function telaMaquininha() {
    const { base } = pagamentoAtual();
    const pag = edit?.pag || base;
    const mudar = (patch) => setEdit({ pag: { ...pag, ...patch } });
    const r3 = (x) => Math.round(x * 1000) / 1000;
    const temPix = pag.cartao < 1;
    const media = taxaEfetiva(pag);
    const pct = Math.round(pag.cartao * 100);
    const seguir = () => {
      const p = { cartao: pag.cartao, taxaCartao: pag.taxaCartao, taxaPix: temPix ? pag.taxaPix : 0 };
      avancar({ pagamento: p, taxaCartao: taxaEfetiva(p) });
    };
    return {
      corpo: (
        <>
          <Pergunta titulo="Quanto a maquininha cobra?" sub={`A taxa que sai de cada venda no cartão (${pct}% das suas vendas). Não sabe? 3,5% é o comum.`} />
          <View style={s.cartaoPeq}>
            <Ajuste rotulo="Taxa da maquininha" valor={fmtPerc(pag.taxaCartao)} onMenos={() => mudar({ taxaCartao: Math.max(0, r3(pag.taxaCartao - 0.005)) })} onMais={() => mudar({ taxaCartao: Math.min(0.15, r3(pag.taxaCartao + 0.005)) })} />
          </View>
          {temPix ? (
            <>
              <Text style={[s.rotuloPeq, { marginTop: 22 }]}>Sua conta cobra taxa no Pix?</Text>
              <View style={s.chips}>
                <ChipToque texto="Não cobra" ativo={!(pag.taxaPix > 0)} onPress={() => mudar({ taxaPix: 0 })} />
                <ChipToque texto="Cobra" ativo={pag.taxaPix > 0} onPress={() => mudar({ taxaPix: pag.taxaPix > 0 ? pag.taxaPix : 0.01 })} />
              </View>
              {pag.taxaPix > 0 ? (
                <View style={[s.cartaoPeq, { marginTop: 12 }]}>
                  <Ajuste rotulo="Taxa no Pix" valor={fmtPerc(pag.taxaPix)} onMenos={() => mudar({ taxaPix: Math.max(0, r3(pag.taxaPix - 0.005)) })} onMais={() => mudar({ taxaPix: Math.min(0.05, r3(pag.taxaPix + 0.005)) })} />
                </View>
              ) : <Text style={[s.dica, { marginTop: 8 }]}>A maioria das contas não cobra Pix de quem vende como pessoa ou MEI.</Text>}
            </>
          ) : null}
          <View style={[s.infoCartao, { marginTop: 18 }]}>
            <Icon name="percent" size={18} color={VERDE} />
            <Text style={s.infoCartaoTexto}>Na média, você paga {fmtPerc(media)} de taxa em cada venda.</Text>
          </View>
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" onPress={seguir} />,
    };
  }

  /** Perdas (X52): na produção (fator de segurança) e depois de pronto (perda). Se multiplicam. */
  function telaPerdas() {
    const seuP = atual?.partes || null;
    const ini = (campo, seuCampo) => (estado[campo] != null ? Number(estado[campo]) : seuP && seuP[seuCampo] != null ? Number(seuP[seuCampo]) : null);
    const prod = edit?.prod !== undefined ? edit.prod : ini('perdasProducao', 'perdasProducao');
    const dep = edit?.dep !== undefined ? edit.dep : ini('perdasDepois', 'perdasDepois');
    const outro = edit?.outro || {};
    const OPS = [{ v: 0, t: 'Quase nada', d: 'Não muda o custo' }, { v: 0.05, t: 'Um pouco', d: '5% a mais no custo' }, { v: 0.1, t: 'Bastante', d: '10% a mais no custo' }];
    const set = (campo, v, emOutro = false) => setEdit({ prod, dep, ...(edit || {}), [campo]: v, outro: { ...outro, [campo]: emOutro } });
    const bloco = (campo, titulo, desc, icone, valor) => {
      const emOutro = !!outro[campo] || (valor != null && !OPS.some((o) => Math.abs(o.v - valor) < 1e-9));
      return (
        <View style={s.perdaBloco}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={s.cartaoIconePeq}><Icon name={icone} size={22} color={VERDE} duotone /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.perdaT}>{titulo}</Text>
              <Text style={s.perdaD}>{desc}</Text>
            </View>
          </View>
          <View style={[s.grade, { marginTop: 12, gap: 8 }]}>
            {OPS.map((o) => (
              <Pressable key={o.v} onPress={() => set(campo, o.v)} style={[s.perdaOp, !emOutro && valor != null && Math.abs(valor - o.v) < 1e-9 && s.perdaOpOn]} accessibilityRole="radio" accessibilityState={{ checked: !emOutro && valor != null && Math.abs(valor - o.v) < 1e-9 }}>
                <Text style={s.perdaOpT}>{o.t}</Text>
                <Text style={s.perdaOpD}>{o.d}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => set(campo, valor, true)} style={[s.perdaOp, emOutro && s.perdaOpOn]} accessibilityRole="radio" accessibilityState={{ checked: emOutro }}>
              <Text style={s.perdaOpT}>Outro valor</Text>
              {emOutro ? (
                <View style={[s.campoDin, { minHeight: 44, flex: 1, marginLeft: 8 }]}>
                  <CampoNumero valor={valor != null ? Math.round(valor * 1000) / 10 : null} onValor={(x) => set(campo, x == null ? null : Math.min(90, x) / 100, true)} style={[s.campoDinInput, { fontSize: 20 }]} placeholder="0" accessibilityLabel={`${titulo}, em porcentagem`} />
                  <Text style={s.campoDinRS}>%</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>
      );
    };
    const pronto = prod != null && dep != null;
    const total = pronto ? combinarPerdas(prod, dep) : null;
    return {
      corpo: (
        <>
          <Pergunta titulo="Quanto se perde do que você produz?" sub="Conte as duas coisas:" />
          {bloco('prod', 'Na produção', 'Massa que gruda, doce que sai feio', 'tool', prod)}
          {bloco('dep', 'Depois de pronto', 'Quebra, sobra e estraga sem vender', 'trash-2', dep)}
          {pronto ? (
            <View style={[s.infoCartao, { marginTop: 14 }]}>
              <Icon name="info" size={18} color={VERDE} />
              <Text style={s.infoCartaoTexto}>{total > 0 ? `Juntas, as perdas põem ${fmtPerc(total)} a mais no custo.` : 'Sem perdas: o custo fica como está.'}</Text>
            </View>
          ) : null}
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" disabled={!pronto} onPress={() => avancar({ perdasProducao: prod, perdasDepois: dep, perdas: total })} />,
    };
  }

  function telaLucro() {
    const avisos = (pilha.avisos || []).map(textoDoAviso).filter(Boolean);
    const fat = Number(estado.faturamento) > 0 ? Number(estado.faturamento) : null;
    const lucroEx = estado.lucro != null ? Number(estado.lucro) : Number(atual?.lucro) > 0 ? Number(atual.lucro) : 0.15;
    return {
      corpo: (
        <>
          <Pergunta titulo="Quanto o negócio deve lucrar, além do seu salário?" sub="Seu salário já está no preço. Esse lucro fica para a empresa: reserva, equipamento novo, crescer." />
          <View style={[s.grade, s.gradeDupla]}>
            {(Number(atual?.lucro) > 0 ? opcoesComAtual(padroes.lucroOpcoes, atual.lucro) : padroes.lucroOpcoes).map((o) => (
              <CartaoEscolha
                key={String(o.valor)}
                metade
                titulo={o.rotulo || fmtReais(o.valor * 100)}
                subtitulo={Math.abs(o.valor - 0.15) < 1e-9 ? 'de cada R$ 100 · mais comum' : 'de cada R$ 100'}
                destaque={Number(atual?.lucro) > 0 && Math.abs(o.valor - atual.lucro) < 1e-9 ? 'Seu valor atual' : null}
                selecionado={estado.lucro != null && Math.abs(estado.lucro - o.valor) < 1e-9}
                disabled={salvando}
                onPress={() => escolherEAvancar({ lucro: o.valor })}
              />
            ))}
          </View>
          {fat ? (
            <View style={[s.infoCartao, { marginTop: 16 }]}>
              <Icon name="trending-up" size={18} color={VERDE} />
              <Text style={s.infoCartaoTexto}>Com {fmtReais(fat)} de vendas, {fmtPerc(lucroEx)} são <Text style={{ fontFamily: fontFamily.bold }}>{fmtReais(Math.round(fat * lucroEx * 100) / 100)} por mês</Text> sobrando no caixa, depois de pagar tudo e você.</Text>
            </View>
          ) : null}
          {avisos.map((a) => <Aviso key={a} texto={a} />)}
        </>
      ),
      rodape: erro && estado.lucro != null && !pilha.bloqueado ? <Botao texto="Tentar de novo" icone="refresh-cw" carregando={salvando} onPress={() => finalizar(estado)} /> : null,
    };
  }

  function telaResultado() {
    const r = resultado || { preco: pilha.preco, camadas: camadasDoPreco(pilha.camadas, pilha.preco), comPreco: 0 };
    const camadas = r.camadas || [];
    const lucro = camadas.find((c) => c.chave === 'lucro');
    const nProd = r.comPreco || 1;
    const tabela = modo === 'proximo' && nProd >= 3;
    // Fila do cardápio: o próximo botão já abre o próximo item dela.
    const proxC = r.proximoCardapio || null;
    const faltam = Number(r.faltamCardapio) || 0;
    const proximoTexto = proxC ? `Calcular ${proxC.nome || proxC.pedido}` : 'Calcular outro produto agora';
    const fazerProximo = () => navigation.dispatch(StackActions.replace('Entrada', proxC ? { modo: 'proximo', itemCardapio: proxC, k: Date.now() } : { modo: 'proximo', k: Date.now() }));
    // Mesma unidade: pacote (cento, dúzia) vira preço por unidade; peso diferente da porção não compara.
    const itemC = ui.itemCardapio || {};
    const comparacao = comparacaoDoCardapio({
      precoAtual: estado.precoAtual,
      tamanho: itemC.tamanho,
      nome: itemC.nome,
      pedido: itemC.pedido || estado.pedido,
      pesoPorcao: ui.semReceita ? null : pesoDaPorcao(estado.receita, estado.receita?.rende),
    }, r.preco);
    // Sem preço do cardápio: "Quanto você cobra hoje (ou pretende cobrar)?" é
    // obrigatório (rodada 3) e mostra na hora o lucro/prejuízo por unidade e no mês.
    const pedeCobra = !comparacao && !(r.produtoId && Number(r.precoManter) > 0 && Math.abs(Number(r.precoManter) - r.preco) >= 0.01);
    const contaR = r.conta || contaDaPilha(pilha);
    const cobrando = pedeCobra && Number(precoHoje) > 0 ? lucroCobrando(precoHoje, contaR) : null;
    const textoCobra = cobrando ? textoCobrando(precoHoje, cobrando, { porcao, produto: r.nome || estado.produto, faturamento: contaR.faturamento }) : null;
    const podeEntrar = !pedeCobra || Number(precoHoje) > 0;
    const entrar = (acao) => {
      if (Number(precoHoje) > 0 && cobrando) trackEvent('EntradaCobraHoje', { content_name: cobrando.ganha ? 'ganha' : cobrando.empata ? 'empata' : 'perde', value: precoHoje, currency: 'BRL' });
      acao();
    };
    const comp = comparacao;
    const perde = comp?.tipo === 'perde';
    const perdaMes = perde ? perdaNoMes(comp.diferenca, qtdMes) : null;
    const linkZap = linkWhatsAppDoPreco(r.nome || estado.produto, formatCurrency(Number(r.precoGravado) > 0 ? Number(r.precoGravado) : r.preco));
    // Produto do cardápio: o preço de hoje ficou gravado; a pessoa escolhe se troca.
    const manter = Number(r.precoManter) > 0 ? Number(r.precoManter) : null;
    const gravado = Number(r.precoGravado) > 0 ? Number(r.precoGravado) : r.preco;
    const temEscolha = !!(r.produtoId && manter && Math.abs(manter - r.preco) >= 0.01);
    const titulo = modo === 'proximo' ? 'Mais um preço pronto!' : 'Parabéns! Seu primeiro preço está pronto';
    return {
      corpo: (
        <>
          <View style={{ alignItems: 'center', paddingTop: 8 }}>
            <View style={s.festaIcone}><Icon name="award" size={44} color="#fff" weight="fill" /></View>
            <Text style={[s.h1, { textAlign: 'center' }]} accessibilityRole="header">{titulo}</Text>
            {r.nome && r.nome !== estado.produto ? <Text style={[s.sub, { textAlign: 'center' }]}>{r.nome}</Text> : null}
          </View>
          <View style={s.resCartao}>
            <Text style={s.resPrecoL}>{temEscolha ? `Preço certo de cada ${porcao}` : `Venda cada ${porcao} por`}</Text>
            <Text style={s.resPreco}>{formatCurrency(r.preco)}</Text>
            {lucro && Number(lucro.valor) > 0 ? (
              <Text style={s.resPrecoU}>Sobram <Text style={{ fontFamily: fontFamily.bold, color: VERDE_ESC }}>{formatCurrency(lucro.valor)}</Text> de lucro em cada um, com salário e contas pagos.</Text>
            ) : null}
            {!temEscolha ? <View style={s.salvo}><Icon name="check-circle" size={14} color={VERDE} /><Text style={s.salvoTexto}>Já está salvo no app</Text></View> : null}
          </View>
          {pedeCobra ? (
            <View style={s.cobraHoje}>
              <Text style={s.cobraHojeT}>Quanto você cobra hoje (ou pretende cobrar)?</Text>
              <CampoDinheiro valor={precoHoje} onValor={setPrecoHoje} label={`Quanto você cobra hoje por cada ${porcao}`} sufixo={`cada ${porcao}`} />
              {textoCobra ? (
                <View style={[s.cobraRes, cobrando.ganha || cobrando.empata ? s.cobraResGanha : s.cobraResPerde]} accessibilityLiveRegion="polite">
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                    <Icon name={cobrando.ganha || cobrando.empata ? 'trending-up' : 'trending-down'} size={20} color={cobrando.ganha || cobrando.empata ? COR_GANHA : COR_PERDE} />
                    <Text style={[s.cobraResT, { color: cobrando.ganha || cobrando.empata ? COR_GANHA : COR_PERDE }]}>{textoCobra.titulo}</Text>
                  </View>
                  {textoCobra.mes ? <Text style={[s.cobraResMes, { color: cobrando.ganha ? COR_GANHA : COR_PERDE }]}>{textoCobra.mes}</Text> : null}
                </View>
              ) : null}
            </View>
          ) : null}
          {comp ? (
            <View style={[s.comparacao, perde ? s.comparacaoPerde : s.comparacaoGanha]} accessibilityLiveRegion="polite">
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <Icon name={perde ? 'alert-triangle' : comp.tipo === 'ganha' ? 'info' : 'check-circle'} size={18} color={perde ? '#6b5208' : VERDE} />
                <Text style={[s.comparacaoTexto, { color: perde ? '#6b5208' : VERDE }]}>{comp.texto}</Text>
              </View>
              {perdaMes ? (
                <View style={s.perdaMes}>
                  <Text style={s.perdaMesT}>Vendendo por mês:</Text>
                  <View style={s.chips}>
                    {QUANTIDADES_MES.map((q) => <ChipToque key={q} texto={String(q)} ativo={qtdMes === q} onPress={() => setQtdMes(q)} />)}
                  </View>
                  <Text style={s.perdaMesV}>você deixa de ganhar {formatCurrency(perdaMes)} por mês</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          {temEscolha ? (
            <View style={{ marginTop: 18 }}>
              <Text style={s.rotuloPeq}>Qual preço fica no app?</Text>
              <View style={s.grade}>
                <CartaoEscolha
                  titulo={`Manter ${reais(manter)}`}
                  subtitulo="O que você cobra hoje"
                  destaque={!perde ? 'Já paga tudo e o seu lucro' : null}
                  selecionado={Math.abs(gravado - manter) < 0.005}
                  onPress={() => escolherPreco(manter)}
                />
                <CartaoEscolha
                  titulo={`Usar ${reais(r.preco)}`}
                  subtitulo={perde ? 'Cobre tudo e dá o seu lucro' : 'O preço calculado, menor que o seu'}
                  destaque={perde ? 'Recomendado' : null}
                  selecionado={Math.abs(gravado - r.preco) < 0.005}
                  onPress={() => escolherPreco(r.preco)}
                />
              </View>
            </View>
          ) : null}
          {/* Extras: dois links lado a lado. */}
          <View style={s.resLinks}>
            <Pressable onPress={() => setVerConta(true)} style={s.resLink} accessibilityRole="button">
              <Icon name="layers" size={18} color={VERDE} />
              <Text style={s.resLinkTexto}>Ver a conta</Text>
            </Pressable>
            {!tabela && linkZap ? (
              <Pressable
                onPress={() => { trackEvent('EntradaWhatsApp', { content_name: modo || 'entrada' }); Linking.openURL(linkZap).catch(() => {}); }}
                style={s.resLink}
                accessibilityRole="button"
              >
                <Icon name="whatsapp" size={18} color={VERDE} />
                <Text style={s.resLinkTexto}>Mandar no WhatsApp</Text>
              </Pressable>
            ) : null}
          </View>
          {tabela ? <Text style={[s.dica, { textAlign: 'center', marginTop: 14 }]}>Com 3 preços, sua tabela para o WhatsApp está pronta.</Text> : null}
          {faltam > 0 ? <Text style={[s.dica, { textAlign: 'center', marginTop: 14 }]}>{faltam === 1 ? 'Falta a receita de 1 produto.' : `Falta a receita de ${faltam} produtos.`}</Text> : null}
          <TelaDaConta visivel={verConta} onFechar={() => setVerConta(false)} camadas={camadas} preco={r.preco} produto={r.nome || estado.produto} />
        </>
      ),
      // Uma ação principal; o resto vira link.
      rodape: (
        <View style={{ gap: 4 }}>
          {tabela
            ? <Botao texto="Ver minha tabela de preços" icone="share-2" disabled={!podeEntrar} onPress={() => entrar(() => irParaApp([{ name: 'TabelaPrecos', params: { pronta: true } }]))} />
            : <Botao texto="Entrar no app" icone="arrow-right" disabled={!podeEntrar} onPress={() => entrar(() => irParaApp())} />}
          <View style={s.linksRodape}>
            {/* Sem o valor: link discreto para quem ainda não vende esse produto. */}
            {!podeEntrar ? <Link texto="Ainda não vendo esse produto" onPress={() => { trackEvent('EntradaCobraHoje', { content_name: 'ainda_nao_vende' }); irParaApp(); }} /> : null}
            <Link texto={proximoTexto} onPress={() => entrar(fazerProximo)} />
            {tabela && podeEntrar ? <Link texto="Entrar no app" onPress={() => entrar(() => irParaApp())} /> : null}
          </View>
        </View>
      ),
    };
  }

  const TELAS = {
    inicio: telaInicio,
    pedido: telaPedido,
    receita: telaReceita,
    custo: telaCusto,
    rende: telaRende,
    precos: telaPrecos,
    receitaPronta: telaReceitaPronta,
    salario: telaSalario,
    local: telaLocal,
    aluguel: telaAluguel,
    contas: telaContas,
    mei: telaMei,
    faturamento: telaFaturamento,
    pagamento: telaPagamento,
    maquininha: telaMaquininha,
    perdas: telaPerdas,
    lucro: telaLucro,
    resultado: telaResultado,
  };

  if (!pronto) {
    return <View style={[s.tela, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={VERDE} /></View>;
  }

  if (leitura) {
    const voltarDaLeitura = () => (navigation.canGoBack() ? navigation.goBack() : irParaApp());
    return (
      <View style={[s.tela, { paddingTop: insets.top + 24, paddingHorizontal: 20 }]}>
        <View style={[s.coluna, s.cartao]}>
          <View style={[s.cartaoIcone, { backgroundColor: MENTA_CL }]}><Icon name="lock" size={24} color={VERDE} /></View>
          <Text style={s.cartaoNome}>Sua conta está só para leitura.</Text>
          <Text style={[s.sub, { marginTop: 6 }]}>{podeVenderNoApp() ? 'Assine para calcular novos preços.' : 'Você pode consultar seus preços, mas não calcular novos.'}</Text>
          <View style={{ gap: 10, marginTop: 20 }}>
            {podeVenderNoApp() && <Botao texto="Assinar" icone="arrow-right" onPress={() => { exigirEscrita(); }} />}
            <Botao texto="Voltar" tipo="sec" onPress={voltarDaLeitura} />
          </View>
        </View>
      </View>
    );
  }

  const ehResultado = passo === 'resultado';
  const telaDoCardapio = passo === 'pedido' && !!cardapio;
  const telaDaBase = passo === 'pedido' && !cardapio && !!base;
  const tela = passo === 'buscando'
    ? { corpo: <Buscando produto={estado.produto || texto} />, rodape: null }
    : passo === 'pedido' && cardapio ? telaCardapio()
      : telaDaBase ? telaBase()
        : (TELAS[passo] || telaPedido)();
  const numFase = numeroDaFase(fase);
  const tituloFase = FASES_ENTRADA[numFase - 1]?.titulo;

  return (
    <KeyboardAvoidingView style={[s.tela, { paddingTop: insets.top }]} behavior={COMPORTAMENTO_TECLADO}>
      {/* Fundo claro: hora/bateria escuras (o app usa claras sobre o verde). */}
      <StatusBar style="dark" />
      {!SEM_PILHA.includes(passo) || (passo === 'inicio') ? (
        <View style={s.coluna}>
          <View style={s.topo}>
            <Pressable onPress={voltar} style={s.voltar} accessibilityRole="button" accessibilityLabel="Voltar">
              <Icon name="arrow-left" size={22} color={VERDE} />
            </Pressable>
            {passo === 'inicio'
              ? <View style={{ flex: 1, alignItems: 'center' }}><Image source={LOGO_P} style={s.logoP} resizeMode="contain" accessibilityLabel="Precificaí" /></View>
              : telaDoCardapio || telaDaBase
              ? <View style={{ flex: 1 }}><Text style={s.topoTexto}>{telaDaBase ? 'Receita base' : 'Seu cardápio'}</Text></View>
              : modo === 'proximo'
                ? <View style={{ flex: 1 }}><Text style={s.topoTexto}>Próximo produto · só a receita</Text></View>
                : <BarraFases atual={numFase} titulo={tituloFase} />}
            <Pressable onPress={() => (modo === 'proximo' ? irParaApp() : setSair(true))} style={s.depois} accessibilityRole="button" accessibilityLabel="Fazer depois">
              <Text style={s.depoisTexto}>Depois</Text>
            </Pressable>
          </View>
          {/* Nas telas do cardápio a pilha do preço (R$ 0,00) não tem o que mostrar. */}
          {!telaDoCardapio && !telaDaBase && !SEM_PILHA.includes(passo) ? (
            <View style={{ paddingHorizontal: 24, paddingTop: 6 }}>
              <PilhaDoPreco pilha={pilha} produto={estado.produto} entrou={entrou} vazio={passo === 'pedido' || passo === 'buscando'} />
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={s.conteudo}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={64}
          onLayout={(ev) => { rolagemRef.current.alto = ev.nativeEvent.layout.height; conferirRolagem(); }}
          onContentSizeChange={(_, h) => { rolagemRef.current.conteudo = h; conferirRolagem(); }}
          onScroll={(ev) => { rolagemRef.current.y = ev.nativeEvent.contentOffset.y; conferirRolagem(); }}
        >
          <View style={s.coluna} key={`${passo}-${cardapio?.etapa || ''}-${base ? 'base' : ''}-${ui.precoIdx || 0}`}>
            <Entra>{tela.corpo}</Entra>
            {erro ? <Text style={s.erro} accessibilityLiveRegion="assertive">{erro}</Text> : null}
          </View>
        </ScrollView>
        {/* Tem mais conteúdo embaixo: fade + aviso discreto, sem cara de botão (não é clicável). */}
        {maisAbaixo && !tecladoAberto ? (
          <View pointerEvents="none" style={s.fadeFim} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {[0.15, 0.35, 0.55, 0.75, 0.92].map((o) => <View key={o} style={[s.fadeFaixa, { opacity: o }]} />)}
            <View style={s.fadeTextoLinha}>
              <Icon name="chevron-down" size={14} color="#8a929c" />
              <Text style={s.fadeTexto}>Role para ver mais</Text>
            </View>
          </View>
        ) : null}
      </View>

      {tela.rodape ? (
        <View style={[s.rodape, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
          <View style={s.coluna}>{tela.rodape}</View>
        </View>
      ) : null}

      {salvando ? (
        <View style={s.salvandoFundo} accessibilityLiveRegion="polite">
          <View style={s.salvando}><ActivityIndicator color={VERDE} /><Text style={s.salvandoTexto}>Montando seu preço…</Text></View>
        </View>
      ) : null}

      {ehResultado ? <Comemoracao key={resultado?.produtoId || 'festa'} /> : null}
      {passo === 'receitaPronta' ? <Comemoracao key="receita" pecas={30} /> : null}

      <Modal visible={sair} transparent animationType="fade" onRequestClose={() => setSair(false)}>
        <Pressable style={s.modalFundo} onPress={() => setSair(false)} accessibilityRole="button" accessibilityLabel="Fechar">
          <Pressable style={s.modalCaixa} onPress={() => {}}>
            <Text style={s.modalTitulo}>Quer parar agora?</Text>
            <Text style={s.modalTexto}>Seu progresso fica salvo. Quando voltar, você continua de onde parou.</Text>
            <View style={{ gap: 10, marginTop: 18 }}>
              <Botao texto="Continuar aqui" onPress={() => setSair(false)} />
              <Botao texto="Sair por agora" tipo="sec" onPress={() => { setSair(false); trackEvent('EntradaSaiu', { content_name: passo }); adiar(); irParaApp(); }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={fonteCardapio} transparent animationType="fade" onRequestClose={() => setFonteCardapio(false)}>
        <Pressable style={s.modalFundo} onPress={() => setFonteCardapio(false)} accessibilityRole="button" accessibilityLabel="Fechar">
          <Pressable style={s.modalCaixa} onPress={() => {}}>
            <Text style={s.modalTitulo}>Seu cardápio</Text>
            <Text style={s.modalTexto}>{NATIVO ? 'Tire uma foto do cardápio ou escolha uma imagem.' : 'Escolha uma foto, um print ou o PDF do cardápio.'} A IA lê só os produtos e os preços.</Text>
            <View style={{ gap: 10, marginTop: 18 }}>
              {NATIVO ? (
                <>
                  <Botao texto="Tirar foto" icone="camera" onPress={() => lerCardapio('camera')} />
                  <Botao texto="Escolher da galeria" tipo="sec" icone="image" onPress={() => lerCardapio('galeria')} />
                </>
              ) : (
                <Botao texto="Escolher arquivo" icone="upload" onPress={() => lerCardapio('arquivo')} />
              )}
              <Link texto="Agora não" onPress={() => setFonteCardapio(false)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

/** Conteúdo da tela entra subindo (a cada passo novo, pela `key` do pai). */
function Entra({ children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVO }).start();
  }, [v]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#f4f6f5' },
  coluna: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 16, paddingTop: 6, paddingBottom: 10 },
  logoP: { width: 30, height: 40 },
  voltar: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  topoTexto: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  depois: { minHeight: 48, minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  depoisTexto: { fontSize: 14, fontFamily: fontFamily.bold, color: VERDE },
  // paddingBottom maior que o fade (56): o último campo nunca fica por baixo do aviso.
  conteudo: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 80 },
  rodape: { paddingHorizontal: 24, paddingTop: 12, backgroundColor: '#f4f6f5', borderTopWidth: 1, borderTopColor: '#e2e8e6' },
  h1: { fontSize: 26, lineHeight: 32, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, letterSpacing: -0.2 },
  sub: { fontSize: 15.5, lineHeight: 23, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 10 },
  rotuloPeq: { fontSize: 12, fontFamily: fontFamily.bold, color: '#8a929c', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 18, marginBottom: 8 },
  dica: { fontSize: 13.5, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673' },
  caixaTexto: { backgroundColor: '#fff', borderRadius: 20, borderWidth: 2, borderColor: '#00c9a7', padding: 16, minHeight: 110 },
  textoGrande: { fontSize: 20, lineHeight: 27, fontFamily: fontFamily.semiBold, color: colors.text, minHeight: 76, textAlignVertical: 'top', ...Platform.select({ web: { outlineStyle: 'none' } }) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  privado: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 12 },
  privadoTexto: { flex: 1, fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular, color: '#5d6673' },
  btn: { minHeight: 56, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16 },
  btn_pri: { backgroundColor: VERDE },
  btn_sec: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#cfdcd8' },
  btn_link: { minHeight: 48 },
  btnOff: { opacity: 0.4 },
  btnTexto: { fontSize: 17, fontFamily: fontFamily.bold },
  btnTexto_pri: { color: '#fff' },
  btnTexto_sec: { color: VERDE },
  btnTexto_link: { color: VERDE, textDecorationLine: 'underline' },
  link: { minHeight: 48, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 8, marginTop: 6 },
  linkIcone: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkTexto: { fontSize: 14.5, fontFamily: fontFamily.semiBold, color: VERDE, textDecorationLine: 'underline' },
  aviso: { flexDirection: 'row', gap: 8, backgroundColor: AMARELO_CL, borderRadius: 12, padding: 12, marginTop: 12 },
  avisoTexto: { flex: 1, fontSize: 13.5, lineHeight: 19, fontFamily: fontFamily.medium, color: '#6b5208' },
  erro: { marginTop: 14, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.semiBold, color: colors.error, textAlign: 'center' },
  msg: { marginTop: 10, fontSize: 13.5, fontFamily: fontFamily.medium, color: VERDE, backgroundColor: MENTA_CL, borderRadius: 12, padding: 10 },
  // Buscando
  orbe: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#00a98d', alignItems: 'center', justifyContent: 'center', marginTop: 16, marginBottom: 24, borderWidth: 6, borderColor: '#bff3e9' },
  etapa: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  etapaBola: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#d3dbd8', alignItems: 'center', justifyContent: 'center' },
  etapaOk: { backgroundColor: '#00c9a7', borderColor: '#00c9a7' },
  etapaTexto: { flex: 1, fontSize: 15.5, fontFamily: fontFamily.regular, color: '#a7b0b8' },
  lento: { marginTop: 22, fontSize: 13.5, fontFamily: fontFamily.regular, color: '#5d6673', backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8e6', alignSelf: 'stretch' },
  // Receita
  selo: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 5, backgroundColor: MENTA_CL, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 10, marginTop: -6 },
  seloTexto: { fontSize: 12, fontFamily: fontFamily.bold, color: VERDE },
  lista: { backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, borderColor: '#e2e8e6', overflow: 'hidden' },
  listaTitulo: { fontSize: 11.5, fontFamily: fontFamily.bold, color: '#8a929c', letterSpacing: 0.6, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#eef2f0', minHeight: 60 },
  itemNome: { flex: 1, fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text },
  itemSub: { fontSize: 12.5, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 12, backgroundColor: '#f4f6f5' },
  stepBtn: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepSinal: { fontSize: 22, color: VERDE, fontFamily: fontFamily.bold },
  stepInput: { width: 52, height: 42, textAlign: 'right', fontSize: 15, fontFamily: fontFamily.bold, color: colors.text, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  stepUn: { fontSize: 13, color: '#5d6673', marginLeft: 3, minWidth: 18 },
  tirar: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  mais: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: '#eef2f0' },
  maisTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE, flexShrink: 1 },
  maisSub: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular, color: '#5d6673', flexShrink: 1 },
  outro: { flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: '#eef2f0' },
  outroInput: { flex: 1, minHeight: 48, borderWidth: 1.5, borderColor: '#e2e8e6', borderRadius: 12, paddingHorizontal: 12, fontSize: 15, fontFamily: fontFamily.regular, color: colors.text },
  outroBtn: { backgroundColor: VERDE, borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center', minHeight: 48 },
  outroBtnTexto: { color: '#fff', fontFamily: fontFamily.bold, fontSize: 15 },
  // Cardápio
  listaTopo: { flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  listaAcao: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  listaAcaoTexto: { fontSize: 13.5, fontFamily: fontFamily.bold, color: VERDE, textDecorationLine: 'underline' },
  marcar: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: '#cfdcd8', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  marcarOn: { backgroundColor: VERDE, borderColor: VERDE },
  itemPreco: { fontSize: 15, fontFamily: fontFamily.bold, color: colors.text, paddingRight: 10, fontVariant: ['tabular-nums'] },
  itemSemPreco: { fontSize: 13, fontFamily: fontFamily.regular, color: '#8a929c' },
  cobraHoje: { marginTop: 22, gap: 8 },
  cobraHojeT: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text },
  cobraHojeOp: { fontSize: 14, fontFamily: fontFamily.regular, color: '#8a929c' },
  cobraRes: { borderRadius: 16, padding: 14, marginTop: 4, borderWidth: 1 },
  cobraResGanha: { backgroundColor: '#e7f6ec', borderColor: '#b7e2c4' },
  cobraResPerde: { backgroundColor: '#fdecec', borderColor: '#f3c2c2' },
  cobraResT: { flex: 1, fontSize: 16, lineHeight: 22, fontFamily: fontFamily.bold },
  cobraResMes: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.medium, marginTop: 8, paddingLeft: 30 },
  perdaMes: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#6b520826', gap: 8 },
  perdaMesT: { fontSize: 14, fontFamily: fontFamily.regular, color: '#6b5208' },
  perdaMesV: { fontSize: 15, fontFamily: fontFamily.bold, color: '#6b5208' },
  comparacao: { borderRadius: 18, padding: 14, marginTop: 14 },
  comparacaoPerde: { backgroundColor: AMARELO_CL },
  comparacaoGanha: { backgroundColor: MENTA_CL },
  comparacaoTexto: { flex: 1, fontSize: 15, lineHeight: 21, fontFamily: fontFamily.semiBold },
  // Rende
  contador: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#fff', borderRadius: 24, paddingVertical: 22, borderWidth: 1, borderColor: '#e2e8e6' },
  contadorBtn: { width: 60, height: 60, borderRadius: 18, backgroundColor: '#e8f1f0', alignItems: 'center', justifyContent: 'center' },
  contadorSinal: { fontSize: 28, color: VERDE, fontFamily: fontFamily.bold },
  contadorNum: { fontSize: 52, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, textAlign: 'center', minWidth: 110, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  contadorUn: { fontSize: 14, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  contadorPeq: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 18, padding: 6, borderWidth: 1, borderColor: '#e2e8e6' },
  contadorBtnPeq: { width: 52, height: 52, borderRadius: 14, backgroundColor: '#e8f1f0', alignItems: 'center', justifyContent: 'center' },
  contadorNumPeq: { fontSize: 26, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, minWidth: 80, textAlign: 'center' },
  peso: { textAlign: 'center', marginTop: 14, fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text },
  // Cartões de preço / conta
  pontos: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 14 },
  pontosItem: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#d6dedb' },
  pontosAtual: { width: 20, backgroundColor: VERDE },
  cartao: { marginTop: 14, backgroundColor: '#fff', borderRadius: 26, padding: 20, borderWidth: 1, borderColor: '#e2e8e6', shadowColor: '#003833', shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 2 },
  cartaoIcone: { width: 52, height: 52, borderRadius: 16, backgroundColor: AMARELO_CL, alignItems: 'center', justifyContent: 'center' },
  cartaoNome: { fontSize: 23, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, marginTop: 12 },
  cartaoUso: { fontSize: 14, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 4 },
  pesoBarra: { height: 8, borderRadius: 4, backgroundColor: '#eef2f0', overflow: 'hidden', marginTop: 12 },
  pesoBarraDentro: { height: 8, borderRadius: 4, backgroundColor: AMARELO },
  pesoTexto: { fontSize: 12.5, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 6 },
  precoGrande: { marginTop: 16 },
  precoGrandeValor: { fontSize: 38, fontFamily: fontFamily.extraBold || fontFamily.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  precoGrandeQ: { fontSize: 14.5, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  seloAm: { alignSelf: 'flex-start', backgroundColor: AMARELO_CL, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5, marginTop: 10 },
  seloAmTexto: { fontSize: 12, fontFamily: fontFamily.bold, color: '#7a5d07' },
  campoDin: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderWidth: 2, borderColor: '#00c9a7', borderRadius: 16, paddingHorizontal: 14, minHeight: 60 },
  campoDinRS: { fontSize: 22, fontFamily: fontFamily.bold, color: '#8a929c' },
  campoDinInput: { flex: 1, minWidth: 0, fontSize: 28, fontFamily: fontFamily.extraBold || fontFamily.bold, color: colors.text, paddingVertical: 8, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  campoDinSufixo: { fontSize: 14, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  porLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  porTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  porInput: { width: 76, minHeight: 48, borderWidth: 1.5, borderColor: '#e2e8e6', borderRadius: 12, textAlign: 'center', fontSize: 17, fontFamily: fontFamily.bold, color: colors.text, backgroundColor: '#fff' },
  unChip: { minHeight: 48, minWidth: 52, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#cfdcd8', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  unChipOn: { backgroundColor: VERDE, borderColor: VERDE },
  unChipTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE },
  // Contas do mês (tela única)
  conta: { paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#eef2f0', gap: 8 },
  contaLinha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contaIcone: { width: 40, height: 40, borderRadius: 12, backgroundColor: MENTA_CL, alignItems: 'center', justifyContent: 'center' },
  contaNome: { flex: 1, fontSize: 15.5, fontFamily: fontFamily.bold, color: colors.text },
  contaCampo: { flexDirection: 'row', alignItems: 'center', gap: 4, width: 128, minHeight: 48, borderWidth: 1.5, borderColor: '#00c9a7', borderRadius: 12, paddingHorizontal: 10, backgroundColor: '#fff' },
  contaCampoOff: { borderColor: '#e2e8e6', opacity: 0.6 },
  contaRS: { fontSize: 15, fontFamily: fontFamily.bold, color: '#8a929c' },
  contaInput: { flex: 1, minWidth: 0, fontSize: 18, fontFamily: fontFamily.bold, color: colors.text, textAlign: 'right', paddingVertical: 6, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  contaRodape: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 50 },
  contaNota: { flex: 1, fontSize: 12.5, lineHeight: 17, fontFamily: fontFamily.regular, color: '#5d6673' },
  contaNao: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: '#cfdcd8', backgroundColor: '#fff' },
  contaNaoOn: { backgroundColor: VERDE, borderColor: VERDE },
  contaNaoTexto: { fontSize: 13.5, fontFamily: fontFamily.bold, color: VERDE },
  contaTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingHorizontal: 4 },
  contaTotalT: { fontSize: 14, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  contaTotalV: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE_ESC, fontVariant: ['tabular-nums'] },
  // Opções
  grade: { gap: 10 },
  gradeDupla: { flexDirection: 'row', flexWrap: 'wrap' },
  salvandoFundo: { ...StyleSheet.absoluteFillObject, backgroundColor: '#f4f6f5cc', alignItems: 'center', justifyContent: 'center' },
  salvando: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16, borderWidth: 1, borderColor: '#e2e8e6' },
  salvandoTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: VERDE },
  // Resultado
  baseIcone: { width: 76, height: 76, borderRadius: 24, backgroundColor: MENTA_CL, alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 14 },
  trofeu: { width: 92, height: 92, borderRadius: 30, backgroundColor: AMARELO, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 18 },
  resPrecoL: { fontSize: 15, fontFamily: fontFamily.regular, color: '#5d6673' },
  resPreco: { fontSize: 54, lineHeight: 62, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, fontVariant: ['tabular-nums'], marginTop: 2 },
  resPrecoU: { fontSize: 14.5, lineHeight: 21, fontFamily: fontFamily.regular, color: '#5d6673', textAlign: 'center', marginTop: 4 },
  salvo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  salvoTexto: { fontSize: 14, fontFamily: fontFamily.regular, color: VERDE },
  extras: { marginTop: 18, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8e6', overflow: 'hidden' },
  extraLinha: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16 },
  extraLinhaBorda: { borderTopWidth: 1, borderTopColor: '#eef2f0' },
  extraTexto: { flex: 1, fontSize: 15, fontFamily: fontFamily.semiBold, color: VERDE },
  explica: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4 },
  explicaTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#eef2f0', marginTop: 14, paddingTop: 12 },
  explicaTotalT: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text },
  explicaTotalV: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE_ESC, fontVariant: ['tabular-nums'] },
  linksRodape: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16 },
  // Rodada de UX 17/12/2026
  passoInicio: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#e2e8e6', padding: 16 },
  passoInicioIcone: { width: 48, height: 48, borderRadius: 14, backgroundColor: MENTA_CL, alignItems: 'center', justifyContent: 'center' },
  passoInicioT: { fontSize: 16.5, fontFamily: fontFamily.bold, color: VERDE_ESC },
  passoInicioD: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  inicioTempo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20 },
  inicioTempoTexto: { flex: 1, fontSize: 14.5, lineHeight: 20, fontFamily: fontFamily.medium, color: '#5d6673' },
  cardapioCartao: { marginTop: 24, backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#e2e8e6', padding: 16, gap: 12 },
  cardapioIcone: { width: 42, height: 42, borderRadius: 12, backgroundColor: MENTA_CL, alignItems: 'center', justifyContent: 'center' },
  cardapioT: { fontSize: 15.5, fontFamily: fontFamily.bold, color: colors.text },
  cardapioD: { fontSize: 13.5, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 3 },
  cardapioBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: '#cfdcd8' },
  cardapioBtnTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE },
  perguntaRodape: { fontSize: 16, fontFamily: fontFamily.bold, color: VERDE_ESC, textAlign: 'center' },
  botoesLado: { flexDirection: 'row', gap: 10 },
  cartaoPeq: { marginTop: 4, backgroundColor: '#fff', borderRadius: 22, padding: 16, borderWidth: 1, borderColor: '#e2e8e6', shadowColor: '#003833', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 1 },
  cartaoTopo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cartaoIconePeq: { width: 44, height: 44, borderRadius: 14, backgroundColor: MENTA_CL, alignItems: 'center', justifyContent: 'center' },
  cartaoNomePeq: { fontSize: 17.5, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC },
  nomeEmbInput: { minHeight: 44, borderWidth: 1.5, borderColor: '#00c9a7', borderRadius: 12, paddingHorizontal: 10, fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  trocar: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  trocarTexto: { fontSize: 14, fontFamily: fontFamily.bold, color: VERDE, textDecorationLine: 'underline' },
  setas: { flexDirection: 'row', gap: 6 },
  seta: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#e8f1f0', alignItems: 'center', justifyContent: 'center' },
  cartaoLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 16 },
  cartaoLinhaT: { fontSize: 15, fontFamily: fontFamily.medium, color: '#3d4650' },
  stepValor: { minWidth: 40, textAlign: 'center', fontSize: 16, fontFamily: fontFamily.bold, color: colors.text },
  precoMedio: { fontSize: 26, fontFamily: fontFamily.extraBold || fontFamily.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  precoMedioQ: { fontSize: 14, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  outraEmb: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8e6', paddingLeft: 14, paddingVertical: 6 },
  outraEmbForm: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#e2e8e6', padding: 12, gap: 10 },
  maisSolto: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  festaIcone: { width: 96, height: 96, borderRadius: 48, backgroundColor: VERDE, alignItems: 'center', justifyContent: 'center', marginBottom: 22, borderWidth: 6, borderColor: '#bff3e9' },
  festaCartao: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#e2e8e6', paddingVertical: 22, paddingHorizontal: 16, marginTop: 24 },
  festaRotulo: { fontSize: 15, lineHeight: 21, fontFamily: fontFamily.regular, color: '#5d6673', textAlign: 'center' },
  festaValor: { fontSize: 46, lineHeight: 54, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, fontVariant: ['tabular-nums'], marginVertical: 4 },
  festaSelo: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: AMARELO_CL, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 8, marginTop: 22 },
  festaSeloTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: '#7a5d07' },
  infoCartao: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: MENTA_CL, borderRadius: 14, padding: 14 },
  infoCartaoTexto: { flex: 1, fontSize: 14.5, lineHeight: 21, fontFamily: fontFamily.medium, color: VERDE_ESC },
  porque: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, alignSelf: 'flex-start' },
  porqueTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE, textDecorationLine: 'underline' },
  porqueCaixa: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8e6', padding: 14, marginTop: 4 },
  porqueCorpo: { fontSize: 14.5, lineHeight: 21, fontFamily: fontFamily.regular, color: '#3d4650' },
  pagTopo: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  pagLado: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pagLadoT: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE_ESC },
  pagBarra: { flexDirection: 'row', height: 10, borderRadius: 5, backgroundColor: '#d9efe9', overflow: 'hidden', marginTop: 12 },
  pagBarraCartao: { backgroundColor: VERDE },
  ajuste: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 10 },
  ajusteRotulo: { flex: 1, fontSize: 15, fontFamily: fontFamily.medium, color: '#3d4650' },
  ajusteCaixa: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6' },
  ajusteBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e8f1f0', borderRadius: 11 },
  ajusteSinal: { fontSize: 22, color: VERDE, fontFamily: fontFamily.bold },
  ajusteValor: { minWidth: 64, textAlign: 'center', fontSize: 16, fontFamily: fontFamily.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  perdaBloco: { backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, borderColor: '#e2e8e6', padding: 16, marginBottom: 14 },
  perdaT: { fontSize: 16, fontFamily: fontFamily.bold, color: VERDE_ESC },
  perdaD: { fontSize: 13.5, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  perdaOp: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: '#e2e8e6' },
  perdaOpOn: { borderColor: VERDE, backgroundColor: '#e8f1f0' },
  perdaOpT: { fontSize: 15.5, fontFamily: fontFamily.bold, color: colors.text },
  perdaOpD: { fontSize: 13.5, fontFamily: fontFamily.regular, color: '#5d6673' },
  resCartao: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#e2e8e6', paddingVertical: 22, paddingHorizontal: 18, marginTop: 22 },
  resLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 22, rowGap: 4, marginTop: 18 },
  resLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  resLinkTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE },
  fadeFim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 56, justifyContent: 'flex-end' },
  fadeFaixa: { height: 8, backgroundColor: '#f4f6f5' },
  fadeTextoLinha: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingVertical: 6, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  fadeTexto: { fontSize: 12.5, fontFamily: fontFamily.medium, color: '#8a929c' },
  // Modal
  modalFundo: { flex: 1, backgroundColor: '#00000066', alignItems: 'center', justifyContent: 'flex-end', padding: 16 },
  modalCaixa: { width: '100%', maxWidth: 480, backgroundColor: '#fff', borderRadius: 24, padding: 22, marginBottom: 12 },
  modalTitulo: { fontSize: 21, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC },
  modalTexto: { fontSize: 15, lineHeight: 21, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 8 },
});
