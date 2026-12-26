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
  Pressable, Modal, ActivityIndicator, Animated, Easing, BackHandler, Linking, Keyboard, Dimensions,
} from 'react-native';
import { larguraColunaTelaCheia } from '../../utils/layoutDesktop';
import Icon from '../../components/Icon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommonActions, StackActions, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, fontFamily } from '../../utils/theme';
import { hitSlopPara } from '../../utils/alvoToque';
import { formatCurrency, parseDecimalBR, parseMoneyBR, parseQuantidadeBR, aceitarDigitacaoDinheiro } from '../../utils/calculations';
import { avisoValorSemVirgula } from '../../utils/insumoFormHelpers';
import { COMPORTAMENTO_TECLADO } from '../../components/TecladoNoModal';
import { lerOutro, precoMedio, normTexto, nichoDoSegmento, nichoDoProduto } from '../../utils/montarReceita';
import { mensagemErroSalvar } from '../../utils/planGate';
import { exigirEscrita, estaSomenteLeitura } from '../../utils/somenteLeitura';
import { syncPlanFromServer, getAcesso } from '../../hooks/usePlan';
import { CHAVE_ENTRADA_ADIADA } from '../../utils/perfilSetup';
import { marcarEntradaConferida } from '../../utils/initialRoute';
import { classificarPedido, tipoFinal, FRASE_BASE } from '../../utils/tipoPedido';
import useKeyboardInset from '../../hooks/useKeyboardInset';
import { trackEvent } from '../../utils/marketing';
import { notifyDataChanged } from '../../utils/dataSync';
import { buscarSugestao, nomesConhecidos, ingredientesParaReceitaBase } from '../../services/montarReceitaService';
import { getDatabase } from '../../database/database';
import Skeleton from '../../components/Skeleton';
import { clearQueryCache } from '../../database/supabaseDb';
import { countOrThrow, isErrorResult } from '../../database/dbResult';
import { supabase } from '../../config/supabase';
import { entenderPedido, valoresPadrao, pilhaDoPreco, taxaEfetiva, combinarPerdas, categoriaFixa, contasDaLinha, itensDaReceita } from '../../utils/onboardingV2';
import { partesConferidas, partesParaGuardar } from '../../utils/ajustesPreco';
import { lerAjustes, salvarAjustes } from '../../services/ajustesPreco';
import { SALARIO_MINIMO_ANO } from '../../config/financeiro';
import { salvarEntrada, lerEstadoFinanceiro, estadoDoFinanceiro, lerFinanceiroDaEntrada } from '../../services/onboardingV2Service';
import {
  lerJornada, salvarEntradaParcial, concluirMissao, rascunhoDoProduto, salvarRascunhoProduto, apagarRascunhoProduto, missoesDerivadas,
} from '../../services/jornada';
import PreciCompanheira from '../../components/preci/PreciCompanheira';
import PreciDica from '../../components/preci/PreciDica';
import { falaImportarCardapio } from '../../components/preci/formularios';
import { companheiraVisivel, entradaFeita as entradaFeitaDe, reacaoDaComparacao } from '../../components/preci/regras';
import { salvarProdutosDoCardapio, lerProdutosSemReceita } from '../../services/produtosCardapioService';
import { chamarFuncaoIA } from '../../services/arquivoIA';
import { escolherCardapio, salvarBasesEIngredientesDoCardapio } from '../../services/cardapioService';
import {
  normalizarItensCardapio, comparacaoDoCardapio, mensagemErroCardapio, reais, itemDoProduto, precoParaManter, listaDoCardapioDepois,
  descricaoTemIngredientes,
  opcoesDaDuvida, perguntasPendentes, responderDuvida, separarPorTipo, resumoDoQueSalva, rotuloDaDuvida, leituraSemPrecos,
} from '../../utils/cardapio';
import PilhaDoPreco, { TelaDaConta } from '../../components/onboarding/PilhaDoPreco';
import CartaoEscolha, { ChipToque, VERDE, VERDE_ESC, MENTA_CL, AMARELO, AMARELO_CL } from '../../components/onboarding/CartaoEscolha';
import Comemoracao from '../../components/onboarding/Comemoracao';
import { pedirComemoracaoProduto, comemoracaoJaVista } from '../../components/ComemoracaoProduto';
import { escolherComemoracao } from '../../utils/comemoracaoProduto';
import { produtosComPrecoEConta } from '../../services/lucroProduto';
import BarraFases from '../../components/onboarding/BarraFases';
import { podeVenderNoApp } from '../../utils/vendaNoApp';
import { SEGMENTOS, exemplosSemRepetir, segmentoPeloNicho, QUANTIDADES_MES, perdaNoMes, linkWhatsAppDoPreco } from '../../utils/entradaExtras';
import {
  FASES_ENTRADA, CONTA_ALUGUEL, linhaEntrou, fmtReais2, lucroCobrando, textoCobrando, precoParaGravarNaEntrada, CONTAS_DO_MES, PADROES, SALARIO_MINIMO,
  contasPreenchidas, contasParaGravar, totalDasContas, valorSugeridoConta, rendePeloTamanho,
  faseDoPasso, numeroDaFase, proximoPasso, passoAnterior,
  receitaDaSugestao, ingredienteDeCusto, cartoesDePreco, pesoNoCusto,
  foraDaMedia, pesoDaPorcao, precoPorKg, normOpcoes, comoFracao,
  fmtReais, fmtPerc, rotuloCompra, camadasComLucroDaVenda, nomeDaUnidade, estadoInicial, retomada, retomadaDoProduto, idRascunhoDoEstado, textoDoAviso, faixaPrecoAgora, avisoBloqueioDoTopo, precoDeRetomada,
  financeiroTemRespostas, estadoParaProximo, outrosDoFinanceiro, camadasDoPreco, opcoesComAtual,
  faturamentoSazonal, contaCombinada, taxasDuplicadas, textoTaxasDuplicadas,
  seloDoPasso, deltaDoPasso, avisoPrecoAlto, pagamentoPodeSeguir, pagamentoAoMudar, pagamentoParaGravar, dicaDoPagamento, estadoComPrevia,
  somarPasso, somarNoPasso, precoAntesDoPasso, linhasQuantoSomou, avisoDaConta, avisoUnicoDoLucro, impostoPodeSeguir, respostaDoImposto, deveMostrarDicaRolagem, exemploPrecoPago, nomeComTamanho, CONTAS_SUGERIDAS, extrasPreenchidos, totalExtras,
  perguntarComoVende, aplicarComoVende, porcoesConhecidas, podeSairDoResultado, confirmarPrecoAlto, precoParaExemplo, esperaAssinaturaAoAbrir, perguntaAntesDeDescartarCardapio,
  rotasAoSairDaEntrada, regimeDoFinanceiro, subtituloProximoProduto, recuoDaFaixaDoTopo,
  perguntaDoRende, chaveDoSalvamento, mensagemCalculando, PRAZO_QUASE_LA_MS, tomDoCobrando, precoHojeForaDoNormal,
} from './entradaHelpers';
import { rendeDaReceita, rendeSeguro, receitaParaSeguir, anteriorSemRende, edicaoDoPrecoMostrado } from './receitaComRende';
import { selecionarTudoAoFocarProps } from '../../utils/selecionarAoFocar';
import ValorPercentualEditavel from '../../components/ValorPercentualEditavel';
import { fmtPercEditavel, passoPerc } from '../../utils/percentualEditavel';
import { verboDoAparelho } from '../../utils/verboToque';

const CHAVE_SEGMENTO = 'entrada_segmento';
// Receitas base que a pessoa citou no 1º preço (#8), para montar depois na aba Receitas.
const CHAVE_BASES_ANOTADAS = 'entrada_bases_anotadas';
const NATIVO = Platform.OS !== 'web';
const LOGO_P = require('../../../assets/images/logo-p-green.png');
// Comparação do "quanto você cobra": verde = lucro, vermelho = prejuízo.
const COR_GANHA = '#1f7a3a';
const COR_PERDE = '#b3261e';
// Telas sem o preço no topo (abertura e comemorações).
const SEM_PILHA = ['inicio', 'receitaPronta', 'resultado'];

const passoQtd = (un, q) => (un === 'un' ? 1 : q < 30 ? 1 : q < 200 ? 5 : q < 1000 ? 10 : 50);
const fmtNum = (v) => (Number(v) > 0 ? String(Math.round(Number(v) * 100) / 100).replace('.', ',') : '');
// Tour 12 (A14c): "2500" fora do foco vira "2.500,00" (lerDin relê o ponto como milhar).
const fmtDin = (v) => (Number(v) > 0 ? Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '');
const lerNum = (t) => { const n = parseDecimalBR(t); return Number.isFinite(n) ? n : NaN; };
// Quantidade (g, mL, unidades): "1.000" é mil (lerNum leria 1 → preço 1000× maior).
const lerQtd = (t) => { const n = parseQuantidadeBR(t); return Number.isFinite(n) ? n : NaN; };
// R$: "1.200" é mil e duzentos (lerNum leria 1,2).
const lerDin = (t) => { const n = parseMoneyBR(t); return Number.isFinite(n) ? n : NaN; };
// "Brigadeiro" → "brigadeiro" (no meio da frase).
// Tour 7 (C25): "Tchó Tchó" virava "tchó Tchó". Nome com outra palavra em
// maiúscula (nome próprio, marca) ou sigla fica como veio; só o "Brigadeiro"
// que o app mesmo capitalizou volta para minúscula no meio da frase.
const nomeMinusculo = (n) => {
  const t = String(n || 'produto').trim();
  if (/^[A-ZÀ-Ý]{2}/.test(t) || /\s[A-ZÀ-Ý]/.test(t)) return t;
  return t.charAt(0).toLowerCase() + t.slice(1);
};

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

const PASSOS_RECEITA_SOMA = ['pedido', 'receita', 'custo', 'rende', 'precos', 'receitaPronta'];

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

/**
 * Tour 14: caixa de texto grande (nome do produto, descrição) com a borda
 * verde SÓ em foco. Antes era verde sempre e parecia focada sem estar.
 */
function CaixaTexto({ onFocus, onBlur, ...props }) {
  const [foco, setFoco] = useState(false);
  return (
    <View style={[s.caixaTexto, foco && s.campoFoco]}>
      <TextInput
        {...props}
        style={s.textoGrande}
        onFocus={(e) => { setFoco(true); if (onFocus) onFocus(e); }}
        onBlur={(e) => { setFoco(false); if (onBlur) onBlur(e); }}
      />
    </View>
  );
}

/** Valor de uma conta do mês (R$ na mesma linha do nome); borda verde só em foco. */
function CampoConta({ valor, onValor, titulo }) {
  const [foco, setFoco] = useState(false);
  return (
    <View style={[s.contaCampo, foco && s.campoFoco]}>
      <Text style={s.contaRS}>R$</Text>
      <CampoNumero valor={Number(valor) > 0 ? valor : null} onValor={onValor} fmt={fmtDin} ler={lerDin} style={s.contaInput} placeholder="0,00" accessibilityLabel={`Quanto paga de ${titulo} por mês`} onFoco={setFoco} />
    </View>
  );
}

/** Campo numérico que não reescreve o texto enquanto a pessoa digita. */
function CampoNumero({ valor, onValor, fmt = fmtNum, ler = lerNum, style, onFoco, onTexto, campoRef, ...props }) {
  const [texto, setTexto] = useState(() => fmt(valor));
  const foco = useRef(false);
  const inputRef = useRef(null);
  // Tour 13 (A14c): o voltar do Android fecha o teclado sem tirar o foco, e o
  // campo ficava "2500" cru. Teclado fechou → sai do foco (onBlur formata).
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      if (foco.current && inputRef.current) inputRef.current.blur();
    });
    return () => sub.remove();
  }, []);
  // Valor mudou por fora (botão "Não tenho", + e −): reescreve, mesmo com o campo em foco.
  useEffect(() => {
    const n = texto.trim() ? ler(texto) : null;
    const igual = (n == null && valor == null) || (Number.isFinite(n) && valor != null && Math.abs(n - Number(valor)) < 1e-9);
    if (!foco.current || !igual) setTexto(fmt(valor));
  }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <TextInput
      {...props}
      ref={(el) => { inputRef.current = el; if (campoRef) campoRef.current = el; }}
      style={style}
      value={texto}
      keyboardType="decimal-pad"
      inputMode="decimal"
      placeholderTextColor={colors.placeholder}
      onFocus={(ev) => { foco.current = true; if (onFoco) onFoco(true); if (props.onFocus) props.onFocus(ev); }}
      onChangeText={(bruto) => {
        // 2ª rodada web 26/12: campo de R$ aceita uma vírgula e 2 casas.
        const t = ler === lerDin ? aceitarDigitacaoDinheiro(texto, bruto) : bruto;
        setTexto(t);
        if (onTexto) onTexto(t);
        if (!t.trim()) { onValor(null); return; }
        if (/[.,]$/.test(t.trim())) return;
        const n = ler(t);
        if (Number.isFinite(n) && n >= 0) onValor(n);
      }}
      onBlur={() => { foco.current = false; setTexto(fmt(valor)); if (onFoco) onFoco(false); }}
    />
  );
}

// A30/A33: borda verde só no campo em foco (antes todo campo preenchido parecia "em edição").
function CampoDinheiro({ valor, onValor, label, autoFocus, sufixo, encolhe = false, campoRef, selecionarTudo = false }) {
  const [foco, setFoco] = useState(false);
  // Tour 12 (A14b/A14c): mesma dica do ingrediente — "2500" sem vírgula mostra
  // "Entendi R$ 2.500,00. Se foi R$ 25,00, escreva 25,00." (com e sem teclado),
  // enquanto o valor gravado for o que foi digitado.
  const [digitado, setDigitado] = useState('');
  // Tour 13 (A14b): valor por mês (salário, contas, vendas) não ganha o
  // "Se foi R$ 25,00…" (ninguém ganha R$ 25 por mês): "Entendi R$ 2.500,00 por mês."
  const dica = !encolhe ? avisoValorSemVirgula(digitado, { porMes: sufixo === 'por mês' }) : null;
  const dicaVale = dica && Number.isFinite(lerDin(digitado)) && valor != null && Math.abs(lerDin(digitado) - Number(valor)) < 1e-9;
  // encolhe (linha "Pago outro valor", A09/A10 r6): caixa mais baixa e estreita.
  const campo = (
    <View style={[s.campoDin, foco && s.campoFoco, encolhe && s.campoDinBaixo]}>
      <Text style={s.campoDinRS}>R$</Text>
      <CampoNumero campoRef={campoRef} valor={valor} onValor={onValor} fmt={fmtDin} ler={lerDin} style={encolhe ? s.campoDinInputFlex : s.campoDinInput} placeholder="0,00" accessibilityLabel={label} autoFocus={autoFocus} {...(selecionarTudo ? selecionarTudoAoFocarProps(Platform.OS) : {})} onFoco={setFoco} onTexto={setDigitado} />
      {sufixo ? <Text style={s.campoDinSufixo}>{sufixo}</Text> : null}
    </View>
  );
  if (encolhe) return campo;
  return (
    <View>
      {campo}
      {dicaVale ? <Text style={[s.dica, { marginTop: 6 }]} accessibilityLiveRegion="polite">{dica}</Text> : null}
    </View>
  );
}

function Pergunta({ titulo, sub }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.h1} accessibilityRole="header">{titulo}</Text>
      {sub ? <Text style={s.sub}>{sub}</Text> : null}
    </View>
  );
}

// quebra (feedback 22/12/2026): par de botões lado a lado com a MESMA letra.
// O adjustsFontSizeToFit encolhia só o "Pago isso mesmo" (tem ícone; no
// Android o minimumFontScale é ignorado): agora quebra em 2 linhas sem encolher.
function Botao({ texto, onPress, tipo = 'pri', disabled, icone, carregando, quebra = false }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || carregando}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || carregando) }}
      style={({ pressed }) => [s.btn, tipo === 'sec' && s.btnSec, s[`btn_${tipo}`], quebra && s.btnQuebra, (disabled || carregando) && s.btnOff, pressed && { transform: [{ scale: 0.98 }] }]}
    >
      {carregando ? <ActivityIndicator color={tipo === 'pri' ? '#fff' : VERDE} /> : (
        <>
          {quebra
            ? <Text style={[s.btnTexto, s[`btnTexto_${tipo}`], s.btnTextoQuebra, { flexShrink: 1 }]} numberOfLines={2}>{texto}</Text>
            : <Text style={[s.btnTexto, s[`btnTexto_${tipo}`], { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{texto}</Text>}
          {icone ? <Icon name={icone} size={16} color={tipo === 'pri' ? '#fff' : VERDE} /> : null}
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
      <Icon name="alert-triangle" size={16} color="#6b5208" duotone={false} />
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
    { t: '1. A receita', d: 'O que vai no produto e quanto você paga em cada ingrediente.', i: 'shopping-bag' },
    { t: '2. Seus custos', d: 'O salário que você quer receber e as contas que o negócio paga todo mês.', i: 'home' },
    { t: '3. Vendas e lucro', d: 'Quanto você vende e o que sobra para o negócio crescer.', i: 'trending-up' },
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
          <View style={s.passoInicioIcone}><Icon name={p.i} size={18} color={VERDE} duotone /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.passoInicioT}>{p.t}</Text>
            <Text style={s.passoInicioD}>{p.d}</Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/**
 * −  valor  + (taxas, quantidades pequenas). Com `perc` ({ valor, onValor,
 * max }), o número do meio é um campo: toca e digita qualquer taxa (3,79%);
 * o − e o + continuam como atalhos (teste da v4 no Android, 12/2026).
 */
function Ajuste({ rotulo, valor, onMenos, onMais, desligado, nomeMenos, nomeMais, perc }) {
  return (
    <View style={[s.ajuste, desligado && { opacity: 0.45 }]}>
      <Text style={s.ajusteRotulo}>{rotulo}</Text>
      <View style={s.ajusteCaixa}>
        <Pressable style={s.ajusteBtn} onPress={onMenos} disabled={desligado} accessibilityRole="button" accessibilityLabel={nomeMenos || `Diminuir ${rotulo}`}><Text style={s.ajusteSinal}>−</Text></Pressable>
        {perc ? (
          <ValorPercentualEditavel valor={perc.valor} onValor={perc.onValor} max={perc.max} rotulo={rotulo} desligado={desligado} style={s.ajusteValor} />
        ) : <Text style={s.ajusteValor}>{valor}</Text>}
        <Pressable style={s.ajusteBtn} onPress={onMais} disabled={desligado} accessibilityRole="button" accessibilityLabel={nomeMais || `Aumentar ${rotulo}`}><Text style={s.ajusteSinal}>+</Text></Pressable>
      </View>
    </View>
  );
}

/**
 * "A IA está montando sua receita…". Item do cardápio (tour 16, rodada 17):
 * muitas vezes a resposta é a pergunta "O que vai no X?" (nome que a IA não
 * conhece); o título fica neutro ("Procurando a receita…") e serve aos dois.
 */
function tituloBuscando(doCardapio) {
  return doCardapio ? 'Procurando a receita…' : 'A IA está montando sua receita…';
}

function Buscando({ produto, doCardapio = false }) {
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
  const etapas = doCardapio
    ? [`Entendi: ${produto}`, 'Vendo o que vai nele', 'Colocando os preços do mercado']
    : [`Entendi: ${produto}`, 'Procurando a receita', 'Colocando os preços do mercado'];
  return (
    <View style={{ alignItems: 'center', paddingTop: 8 }} accessibilityLiveRegion="polite">
      <Animated.View style={[s.orbe, { transform: [{ scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] }]}>
        <Icon name="zap" size={24} color="#fff" duotone={false} />
      </Animated.View>
      <Text style={[s.h1, { textAlign: 'center' }]}>{tituloBuscando(doCardapio)}</Text>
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
      {lento ? <Text style={s.lento}>Está levando um pouquinho mais que o normal, já já fica pronto.</Text> : null}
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
        <Icon name="book-open" size={24} color="#fff" duotone={false} />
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
      {lento ? <Text style={s.lento}>Cardápio grande leva um pouquinho mais, já já fica pronto.</Text> : null}
    </View>
  );
}

// Tour 18 (rodada 19): campos de "outro" (ingrediente, embalagem, conta) com
// a mesma borda de foco dos outros campos da Entrada (s.campoFoco).
function CampoOutro({ style, onFocus, onBlur, ...rest }) {
  const [foco, setFoco] = useState(false);
  return (
    <TextInput
      {...rest}
      style={[s.outroInput, foco && s.campoFoco, style]}
      onFocus={(e) => { setFoco(true); if (onFocus) onFocus(e); }}
      onBlur={(e) => { setFoco(false); if (onBlur) onBlur(e); }}
    />
  );
}

export default function EntradaScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const pedidoProximo = route?.params?.modo === 'proximo';
  // Cardápio: item da fila da jornada (começa direto nele) ou abrir a escolha do arquivo.
  const itemParam = route?.params?.itemCardapio && route.params.itemCardapio.pedido ? route.params.itemCardapio : null;
  const abrirCardapioParam = !!route?.params?.abrirCardapio;
  // C09 (r6): volta para a lista "Seus produtos do cardápio" depois de calcular um deles.
  const listaCardapioParam = Array.isArray(route?.params?.listaCardapio) ? route.params.listaCardapio : null;
  // "Montar com IA" (Produtos): já começa montando a receita desse nome.
  const pedidoParam = typeof route?.params?.pedido === 'string' && route.params.pedido.trim().length >= 2 ? route.params.pedido.trim().slice(0, 80) : null;
  const [modo, setModo] = useState(pedidoProximo ? 'proximo' : 'completo');
  const [pronto, setPronto] = useState(false);
  const [estado, setEstado] = useState(estadoInicial);
  const [passo, setPasso] = useState('pedido');
  const [texto, setTexto] = useState('');
  // Tour 8 (D05): "Novo produto" (modo 'proximo', sem cardápio nem pedido
  // pronto) desenha o "Por qual produto vamos começar?" na hora, sem esperar
  // assinatura, perfil, produtos, jornada e Financeiro (1–2 s de carregando).
  // Esses dados chegam por trás; o que depende deles (montar a receita, ler o
  // cardápio) fica guardado em `intencao` e roda quando estiverem prontos.
  const desenhaCedo = pedidoProximo && !itemParam && !abrirCardapioParam && !listaCardapioParam && !pedidoParam;
  const prontoRef = useRef(false);
  const textoRef = useRef('');
  textoRef.current = texto;
  const [intencao, setIntencao] = useState(null);
  const mexeuCedoRef = useRef(false);
  // "O que você vende?" (Headspace/Canva): troca os exemplos; fica lembrado.
  // Tour 6 (C02): a chave era do aparelho e a conta nova herdava o segmento da
  // anterior. Agora fica por conta (user_id); sem sessão, não lembra nada.
  const [segmento, setSegmento] = useState(null);
  const chaveSegmentoRef = useRef(null);
  useEffect(() => {
    let vivo = true;
    supabase.auth.getSession()
      .then(({ data }) => {
        const uid = data?.session?.user?.id;
        if (!uid || !vivo) return null;
        chaveSegmentoRef.current = `${CHAVE_SEGMENTO}:${uid}`;
        return AsyncStorage.getItem(chaveSegmentoRef.current);
      })
      .then((v) => { if (vivo && v) setSegmento(v); })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);
  const escolherSegmento = (chave) => {
    const nova = segmento === chave ? null : chave;
    setSegmento(nova);
    if (nova) trackEvent('EntradaSegmento', { content_name: nova });
    const k = chaveSegmentoRef.current;
    if (!k) return;
    if (nova) AsyncStorage.setItem(k, nova).catch(() => {});
    else AsyncStorage.removeItem(k).catch(() => {});
  };
  // Resultado: "quanto você cobra hoje?" (quem não veio do cardápio) e vendas no mês.
  const [precoHoje, setPrecoHoje] = useState(null);
  // Tour v8: preço de hoje fora do normal que a pessoa confirmou ("É isso mesmo").
  const [precoHojeConferido, setPrecoHojeConferido] = useState(null);
  const [qtdMes, setQtdMes] = useState(100);
  // Tour desktop final (109–111): largura da área da tela (no computador,
  // dentro da sidebar). A Precí decide por ela se cabe ao lado da coluna.
  const [larguraArea, setLarguraArea] = useState(0);
  // Tour desktop final (112): o carregamento inicial ficava no esqueleto para
  // sempre quando a leitura travava (sessão caindo). Passado o prazo, a Precí
  // avisa e oferece "Tentar de novo" (refaz a leitura).
  const [tentativaCarga, setTentativaCarga] = useState(0);
  const [cargaTravou, setCargaTravou] = useState(false);
  // "Ver a conta" do resultado (tela cheia).
  const [verConta, setVerConta] = useState(false);
  // A49: quando a "Ver a conta" fechou e se o resultado já está indo para outra pergunta.
  const contaFechadaEmRef = useRef(0);
  const mudandoRef = useRef(false);
  // Último preço salvo nesta Entrada (chave das respostas + resultado), ver chaveDoSalvamento.
  const ultimoSalvoRef = useRef(null);
  const verContaRef = useRef(false);
  verContaRef.current = verConta;
  // A49: o teclado do "quanto você cobra hoje" fecha antes (o foco não volta ao fechar a conta).
  const abrirConta = () => { Keyboard.dismiss(); setVerConta(true); };
  const fecharConta = () => { Keyboard.dismiss(); contaFechadaEmRef.current = Date.now(); setVerConta(false); };
  // "Seu salário: + R$ 0,34 em cada unidade": o que a última resposta mudou no preço.
  const [entrou, setEntrou] = useState(null);
  const seloPorPassoRef = useRef({}); // Tour 13 (A15d): selo de cada tela, para o voltar
  // Tour 17 (rodada 18): quanto cada tela já tinha somado ao preço nas visitas
  // anteriores (capturado ao chegar nela). Na volta, o selo mostra o total
  // daquela resposta (+R$ 0,10), não só a mudança desta visita (+R$ 0,02): o
  // último selo de cada resposta é o que aparece em "Quanto cada resposta somou".
  const jaSomouRef = useRef({});
  const antesDoPasso = (p) => precoAntesDoPasso(precoTelaRef.current, jaSomouRef.current[p]);
  const entrouAgoraRef = useRef(null); // faixa "Preço agora" como está na tela (último render)
  const precoTelaRef = useRef(0);
  // Conteúdo maior que a tela: fade + "Role para ver mais" (sem cara de botão).
  const [maisAbaixo, setMaisAbaixo] = useState(false);
  const rolagemRef = useRef({ alto: 0, conteudo: 0, y: 0, jaRolou: false });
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
    const b = Keyboard.addListener('keyboardDidHide', () => {
      setTecladoNativo(false);
      // Tour 14: fechar o teclado (voltar do Android) no "Trocar nome" da
      // embalagem vale como OK; antes o rodapé (Pago isso mesmo / Pago outro
      // valor / Não uso) sumia até tocar no OK.
      if (fecharNomeEmbRef.current) fecharNomeEmbRef.current();
    });
    return () => { a.remove(); b.remove(); };
  }, []);
  const tecladoAberto = tecladoNativo || campoEmFocoWeb || insetTecladoWeb > 0;
  // Teclado de tela de verdade (app ou navegador do celular), não só um campo em foco no computador.
  const tecladoCobreTela = tecladoNativo || insetTecladoWeb > 0;
  // Contas zeradas com "Não pago essa": o valor de antes, para o "Desfazer".
  const [contasAntes, setContasAntes] = useState({});
  // Parece receita base ("massa de brigadeiro"): { pedido, item, e } enquanto a pessoa escolhe o caminho.
  const [base, setBase] = useState(null);
  // Rodada 5 (C10): produto que a IA não conhece ("Tchó Tchó"): a pessoa descreve.
  const [descricaoTxt, setDescricaoTxtRaw] = useState('');
  // C16: o que a pessoa escreveu em "O que vai no X?" fica guardado por produto
  // (voltar e montar de novo não perde o texto).
  const descricoesRef = useRef({});
  const descricaoChaveRef = useRef('');
  const setDescricaoTxt = (v) => {
    setDescricaoTxtRaw(v);
    if (descricaoChaveRef.current) descricoesRef.current[descricaoChaveRef.current] = v;
  };
  // C14/C15: lista "Salvei N produtos" do cardápio, para o ‹ da receita voltar a ela.
  const cardapioSalvosRef = useRef(null);
  const [salvando, setSalvando] = useState(false);
  // Tour 12 (A27c/B08): gravação passando de 4 s (internet ou servidor lento)
  // diz o que está acontecendo, em vez de ficar só girando.
  const [salvandoLento, setSalvandoLento] = useState(false);
  useEffect(() => {
    if (!salvando) { setSalvandoLento(false); return undefined; }
    const t = setTimeout(() => setSalvandoLento(true), PRAZO_QUASE_LA_MS);
    return () => clearTimeout(t);
  }, [salvando]);
  const [erro, setErro] = useState(null);
  // Tour v6 (133): a companheira está na tela (a dica própria do "próximo produto" sai, uma Precí por vez).
  const comPreciRef = useRef(false);
  // Tour v6 (131): erro do arquivo/câmera do cardápio vira fala da Precí na tela "Importe seu cardápio".
  const codErroCardapio = erro ? ['permissao', 'pdf_grande', 'arquivo'].find((k) => erro === mensagemErroCardapio(k)) || null : null;
  const falaCardapio = falaImportarCardapio(codErroCardapio);
  const [resultado, setResultado] = useState(null);
  const [sair, setSair] = useState(false);
  // Rodada 19: "Descartar os itens lidos?" ao voltar da lista do cardápio.
  const [descartarLidos, setDescartarLidos] = useState(false);
  const descartarLidosOkRef = useRef(false);
  // Voltar do Android no resultado: só tira o confete (não sai da tela).
  const [festaFechada, setFestaFechada] = useState(false);
  // Edição local da tela atual (valor "outro", preço editado...).
  const [edit, setEdit] = useState(null);
  // Tour 14: confirma o nome da embalagem em edição (ver keyboardDidHide).
  const fecharNomeEmbRef = useRef(null);
  // Tour 15 (rodada 16): "Outro valor" aberto por passo, guardado no ‹ (ver voltar).
  const outroGuardadoRef = useRef({});
  fecharNomeEmbRef.current = () => {
    if (!edit || edit.nomeEmb === undefined) return;
    const nome = String(edit.nomeEmb || '').trim();
    if (nome) mudarEmbalagem({ nome, contaId: null });
    setEdit(null);
  };
  // A25b (r6): conta com a descrição aberta (tocar no nome mostra o texto inteiro).
  const [contaAberta, setContaAberta] = useState(null);
  const [outroIng, setOutroIng] = useState(null);
  const [msg, setMsg] = useState(null);
  // Cardápio no passo 'pedido': { etapa: 'escolher'|'lendo'|'lista'|'salvos', itens, marcados: { [id]: true }, produtos }.
  const [cardapio, setCardapio] = useState(null);
  // Tour desktop v6 (025): com o cardápio aberto, o cabeçalho (e a aba do
  // navegador) dizia "Novo produto". O título acompanha o que está na tela.
  const cardapioNaTela = !!cardapio;
  useEffect(() => {
    if (!pedidoProximo) return;
    // Pediu o cardápio e ele ainda vai abrir (carregando): já é "Importar cardápio".
    const esperado = cardapioNaTela || (abrirCardapioParam && !autoRef.current);
    if (route?.params?.cardapioAberto === esperado) return;
    try { navigation?.setParams?.({ cardapioAberto: esperado }); } catch (_) { /* fora de um navegador */ }
  }, [cardapioNaTela, pedidoProximo, route?.params?.cardapioAberto]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fonteCardapio, setFonteCardapio] = useState(false); // janela câmera / galeria / arquivo
  const leituraRef = useRef(0);
  // C04: erro da leitura do cardápio no topo, com "Tentar de novo" (mesmo arquivo).
  const [erroLeitura, setErroLeitura] = useState(null);
  const arqCardapioRef = useRef(null);
  useEffect(() => { setErroLeitura(null); }, [passo]);
  useEffect(() => {
    if (erroLeitura) { try { scrollRef.current?.scrollTo({ y: 0, animated: true }); } catch (_) {} }
  }, [erroLeitura]);
  const autoRef = useRef(false);
  // Produto do cardápio retomado do rascunho: não pede a receita à IA de novo.
  const retomouItemRef = useRef(false);
  const salvandoPrecoRef = useRef(false);
  // Veio do cardápio (params) no fluxo completo: não grava progresso parcial
  // por cima da 1ª entrada que a pessoa deixou parada.
  const semProgressoRef = useRef(false);
  const dbRef = useRef(null);
  const segmentoRef = useRef('');
  const negocioRef = useRef(''); // nome do negócio (mensagem do WhatsApp, tour 7 A59)
  // B02: produtos que a conta já tem (os exemplos do próximo produto não repetem).
  const [feitos, setFeitos] = useState([]);
  // Tour v6 (344): Financeiro completo mas nenhum produto ainda: o fluxo é o
  // curto (só a receita), mas não é o "próximo" produto, é o primeiro.
  const [semProdutos, setSemProdutos] = useState(false);
  // Tour v6 (342): como a conta paga imposto (null = o Financeiro ainda pede).
  const [regimeFin, setRegimeFin] = useState(undefined);
  // Tour 13 (D04): a tela da Entrada fica montada na pilha; ao voltar pelo
  // "Novo produto" os exemplos vinham da lista de quando ela abriu (Brigadeiro
  // e Beijinho, que já existiam). Relê os produtos a cada vez que ela ganha o foco.
  useFocusEffect(useCallback(() => {
    let vivo = true;
    (async () => {
      try {
        const db = await getDatabase();
        const ps = await db.getAllAsync('SELECT nome FROM produtos');
        if (vivo && Array.isArray(ps) && !isErrorResult(ps)) setFeitos(ps.map((x) => x?.nome).filter(Boolean).slice(0, 50));
      } catch (_) { /* fica com a lista que já tinha */ }
    })();
    return () => { vivo = false; };
  }, [route?.params?.k]));
  const buscaRef = useRef(0);
  const salvandoRef = useRef(false);
  const avancoRef = useRef(null);
  const scrollRef = useRef(null);
  // Tour 20 (rodada 21): "Corrigir" no "R$ 1.500,00 o kg? Confere?" volta ao campo do preço.
  const precoCartaoRef = useRef(null);
  // Saída do modo 'proximo' pelo goBack (volta para onde a pessoa estava): o beforeRemove deixa passar.
  const saindoRef = useRef(false);
  // Só leitura (teste acabou / pagamento vencido): mostra o cartão de assinar.
  const [leitura, setLeitura] = useState(false);
  // Precí no canto (fase A): só enquanto a conta não tem o 1º preço.
  // null = ainda não sabe (não aparece).
  const [preciEntradaFeita, setPreciEntradaFeita] = useState(null);
  // Gravações do progresso em fila: chegam na ordem em que foram feitas.
  const filaRef = useRef(Promise.resolve());
  // Rascunho do produto do cardápio ainda não gravado (só o mais novo vale).
  const rascunhoPendenteRef = useRef(null);
  // Tour 19 (rodada 20): progresso parcial da 1ª entrada também coalescido
  // (cada passo enfileirava 3 idas ao servidor; no "Montando seu preço" e no
  // "Entrar no app" a fila ainda estava gravando passos antigos).
  const parcialPendenteRef = useRef(null);
  // Este produto tem (ou pode ter) rascunho no servidor: só então apaga ao salvar o preço.
  const temRascunhoRef = useRef(false);
  // Terminou (ou já adiou): sair da tela não marca "adiada" de novo.
  const terminouRef = useRef(false);
  const modoRef = useRef(modo);
  const passoRef = useRef(passo);
  const estadoRef = useRef(estado);
  modoRef.current = modo;
  passoRef.current = passo;
  estadoRef.current = estado;

  const padroes = useMemo(() => padroesSeguros(estado.nicho), [estado.nicho]);
  // Tour v6 (079): nas perdas e no pagamento a escolha ainda não confirmada
  // (edit) já mexe no preço do topo.
  const pilha = useMemo(() => pilhaSegura(estadoComPrevia(passo, estado, edit)), [estado, passo, edit]);
  const fase = faseDoPasso(passo);
  const ui = estado._ui || {};
  // Tela nova (passo, etapa do cardápio, receita base, preço do ingrediente):
  // a dica "Role para ver mais" pode voltar a aparecer.
  useEffect(() => {
    rolagemRef.current.jaRolou = false;
    rolagemRef.current.y = 0;
  }, [passo, cardapio?.etapa, !!base, ui.precoIdx]); // eslint-disable-line react-hooks/exhaustive-deps
  // Financeiro que a conta já tinha (cada cartão mostra "Seu valor atual").
  const atual = ui.atual || null;
  const [porcao, porcoes] = Array.isArray(ui.porcao) ? ui.porcao : ['unidade', 'unidades'];

  // ── Início: só leitura, Financeiro da conta, modo e retomada ─────────
  useEffect(() => {
    let vivo = true;
    (async () => {
      // Tour 11 (velocidade): a assinatura e TODAS as leituras saem juntas
      // (eram ~8 idas ao servidor, uma atrás da outra: 3 a 5 s de carregando
      // depois do "Seu negócio"). Só leitura continua decidindo antes de abrir.
      // Na abertura do app o acesso ainda não veio do servidor ("legado"):
      // espera a assinatura (até 4 s, com a tela de carregando) antes de decidir.
      // Rodada 19: com o acesso já conhecido, a leitura vai por trás (não segura a abertura).
      const syncP = Promise.resolve().then(() => syncPlanFromServer()).catch(() => {});
      let esperar = true;
      try { esperar = esperaAssinaturaAoAbrir(getAcesso()); } catch (_) { esperar = true; }
      const planoP = esperar ? Promise.race([syncP, new Promise((ok) => setTimeout(ok, 4000))]) : null;
      let db = null;
      try { db = await getDatabase(); } catch (_) { /* segue: a gravação tenta de novo */ }
      dbRef.current = db;
      const semErro = (r) => (Array.isArray(r) && !isErrorResult(r) ? r : null);
      const [, perfilRows, ps, jornada, finLido, ajustes] = await Promise.all([
        planoP,
        db ? db.getAllAsync('SELECT segmento, nome_negocio FROM perfil LIMIT 1').then(semErro).catch(() => null) : null,
        db ? db.getAllAsync('SELECT nome FROM produtos').then(semErro).catch(() => null) : null,
        lerJornada().catch(() => null),
        // Financeiro da conta: completo = 2º produto (só a receita); com
        // linhas = fluxo completo, mas cada cartão já mostra o valor dela.
        // Valores de cada mês: vendas diferentes por mês (sazonal) mudam a nota da Fase 4.
        // Tour v6 (item 2): as 4 tabelas lidas UMA vez (eram 9 idas para o mesmo dado).
        db ? lerFinanceiroDaEntrada(db).catch(() => null) : null,
        lerAjustes().catch(() => null),
      ]);
      const completo = !!finLido?.completo;
      const fin0 = finLido ? finLido.estado : null;
      const meses = finLido ? finLido.meses : null;
      if (!vivo) return;
      // Precí: missão 'entrada' gravada; senão o que os dados provam (contas
      // antigas), lido por trás sem atrasar a Entrada.
      {
        const feita = entradaFeitaDe(jornada, null);
        if (feita !== false) setPreciEntradaFeita(feita);
        else if (db) {
          missoesDerivadas(db)
            .then((der) => { if (vivo) setPreciEntradaFeita(entradaFeitaDe(jornada, der)); })
            .catch(() => {});
        }
      }
      // Conta só para leitura: nem começa as 5 fases (exigirEscrita abre a assinatura).
      if (!exigirEscrita()) {
        terminouRef.current = true;
        if (vivo) { setLeitura(true); prontoRef.current = true; setPronto(true); }
        return;
      }
      if (perfilRows) {
        segmentoRef.current = perfilRows[0]?.segmento || '';
        negocioRef.current = String(perfilRows[0]?.nome_negocio || '').trim();
      }
      if (ps) setFeitos(ps.map((x) => x?.nome).filter(Boolean).slice(0, 50));
      if (ps) setSemProdutos(ps.length === 0);
      let fin = fin0;
      // Partes guardadas (Pix × cartão, 2 perdas, onde produz, imposto),
      // conferidas com os totais do Financeiro.
      let partes = null;
      try { partes = partesConferidas(ajustes || {}, fin || {}); } catch (_) { partes = null; }
      if (fin && partes) fin = { ...fin, partes };
      try { setRegimeFin(regimeDoFinanceiro(fin, partes)); } catch (_) { /* fica sem saber */ }
      if (fin && !Array.isArray(fin.faturamentoMeses) && meses) fin = { ...fin, faturamentoMeses: meses.map((m) => Number(m.valor) || 0) };
      const m = completo && fin ? 'proximo' : 'completo';
      setModo(m);
      // Tour 16 (rodada 17): produto do cardápio reaberto continua de onde parou
      // (receita, porções, "No cardápio: …"), em vez de começar do zero.
      const rascItem = itemParam?.produtoId ? rascunhoDoProduto(jornada, itemParam.produtoId) : null;
      if (rascItem) temRascunhoRef.current = true;
      if (m === 'proximo') {
        const rp = rascItem ? retomadaDoProduto(rascItem, 'proximo') : null;
        if (rp) {
          retomouItemRef.current = true;
          setEstado({ ...rp.estado, ...estadoParaProximo(fin), _ui: rp.estado._ui });
          setPasso(rp.passo);
          setTexto(rp.estado.pedido || '');
          try { precoTelaRef.current = Number(pilhaSegura({ ...rp.estado, ...estadoParaProximo(fin) }).preco) || 0; } catch (_) { precoTelaRef.current = 0; }
        } else {
          setEstado({ ...estadoInicial(), ...estadoParaProximo(fin) });
        }
        trackEvent('EntradaVista', { content_name: rp ? `retomou_produto_${rp.passo}` : 'proximo' });
      } else {
        const temFin = financeiroTemRespostas(fin);
        const extra = temFin ? outrosDoFinanceiro(fin) : {};
        // Veio do cardápio: começa nele, sem retomar (nem sobrescrever) a entrada parada.
        semProgressoRef.current = !!(itemParam || abrirCardapioParam || pedidoParam);
        // D05: desenhada cedo e a pessoa já mexeu (digitou, tocou num exemplo):
        // fica no "pedido" com o que ela fez, sem pular para a retomada/abertura.
        const ficaNoPedido = desenhaCedo && (mexeuCedoRef.current || !!String(textoRef.current || '').trim());
        const rItem = rascItem ? retomadaDoProduto(rascItem, 'completo') : null;
        if (rItem) {
          retomouItemRef.current = true;
          // A 1ª entrada estava parada NESTE produto: continua gravando nela.
          if (rascItem.deEntrada) semProgressoRef.current = false;
        }
        const r = rItem || (semProgressoRef.current || ficaNoPedido ? null : retomada(jornada?.entrada));
        if (r) {
          const eR = { ...r.estado, ...extra, contasExtras: r.estado.contasExtras || extra.contasExtras || null, _ui: { ...r.estado._ui, atual: temFin ? fin : null } };
          setEstado(eR);
          setPasso(r.passo);
          setTexto(r.estado.pedido || '');
          // Rodada 22: o preço de partida (base dos selos) sai do MESMO estado
          // que a tela mostra (com as linhas do Financeiro), não do rascunho sozinho.
          precoTelaRef.current = precoDeRetomada(pilhaSegura(eR));
        } else {
          const e0 = estadoInicial();
          setEstado({ ...e0, ...extra, _ui: { ...e0._ui, atual: temFin ? fin : null } });
          // Do cardápio já começa no produto; senão, a abertura (o que vamos fazer).
          if (!semProgressoRef.current && !ficaNoPedido) setPasso('inicio');
        }
        trackEvent('EntradaVista', { content_name: r ? `retomou_${r.passo}` : temFin ? 'com_financeiro' : 'nova' });
      }
      prontoRef.current = true;
      setPronto(true);
    })();
    return () => { vivo = false; clearTimeout(avancoRef.current); };
  }, [pedidoProximo, tentativaCarga]);

  // Tour desktop final (112): prazo do carregamento inicial.
  useEffect(() => {
    if (pronto) { setCargaTravou(false); return undefined; }
    const t = setTimeout(() => setCargaTravou(true), PRAZO_CARGA_ENTRADA_MS);
    return () => clearTimeout(t);
  }, [pronto, tentativaCarga]);

  // D05: o toque feito antes dos dados chegarem roda agora (com o estado novo).
  useEffect(() => {
    if (!pronto || !intencao) return;
    const i = intencao;
    setIntencao(null);
    if (leitura) return;
    if (i.tipo === 'buscar') buscar(...i.args);
    else if (i.tipo === 'cardapio') abrirCardapio();
  }, [pronto, intencao, leitura]); // eslint-disable-line react-hooks/exhaustive-deps

  // Params do cardápio: depois de pronto, começa no item ou abre a escolha do arquivo.
  useEffect(() => {
    if (!pronto || leitura || autoRef.current) return;
    autoRef.current = true;
    if (itemParam) { if (!retomouItemRef.current) buscar(itemParam.pedido, itemParam); }
    else if (abrirCardapioParam) setCardapio({ etapa: 'escolher' });
    else if (listaCardapioParam) { setPasso('pedido'); setCardapio({ etapa: 'salvos', volta: true, produtos: listaCardapioParam }); }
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
    guardarRascunhoDoItem();
    if (terminouRef.current || modoRef.current !== 'completo') return;
    terminouRef.current = true;
    const quando = new Date().toISOString();
    AsyncStorage.setItem(CHAVE_ENTRADA_ADIADA, quando).catch(() => {});
    const p = passoRef.current === 'buscando' ? 'pedido' : passoRef.current;
    const e = estadoRef.current || {};
    if (semProgressoRef.current) return;
    enfileirar(() => salvarEntradaParcial(faseDoPasso(p), { ...e, _ui: { ...(e._ui || {}), passo: p } }, { adiada_em: quando }));
  }

  /**
   * Tour 16 (rodada 17): produto do cardápio fora da 1ª entrada (aberto pela
   * Home, ou o 2º produto em diante): o progresso dele vai para o rascunho do
   * produto (jornada 'rascunhos_cardapio'), para continuar de onde parou.
   */
  function guardarRascunhoDoItem(p = passoRef.current, e = estadoRef.current) {
    if (terminouRef.current) return;
    const id = idRascunhoDoEstado(e, p, { modo: modoRef.current, semProgresso: semProgressoRef.current });
    if (!id) return;
    const est = { ...e, _ui: { ...(e._ui || {}), passo: p } };
    // Tour 17 (rodada 18): cada passo enfileirava uma gravação (3 idas ao
    // servidor cada) e elas corriam junto com o "Montando seu preço". Agora
    // fica só a mais nova: se já há uma na fila, ela grava o último passo.
    const jaNaFila = !!rascunhoPendenteRef.current;
    rascunhoPendenteRef.current = { id, fase: faseDoPasso(p), est };
    if (jaNaFila) return;
    enfileirar(() => {
      const r = rascunhoPendenteRef.current;
      rascunhoPendenteRef.current = null;
      if (!r) return null;
      temRascunhoRef.current = true;
      return salvarRascunhoProduto(r.id, r.fase, r.est);
    });
  }

  // ── Navegação entre passos ────────────────────────────────────────────
  const persistir = useCallback((p, e) => {
    if (p === 'buscando' || p === 'resultado') return;
    if (modo !== 'completo' || semProgressoRef.current) { guardarRascunhoDoItem(p, e); return; }
    const est = { ...e, _ui: { ...(e._ui || {}), passo: p } };
    const jaNaFila = !!parcialPendenteRef.current;
    parcialPendenteRef.current = { fase: faseDoPasso(p), est };
    if (jaNaFila) return;
    enfileirar(() => {
      const r = parcialPendenteRef.current;
      parcialPendenteRef.current = null;
      return r ? salvarEntradaParcial(r.fase, r.est) : null;
    });
  }, [modo]); // eslint-disable-line react-hooks/exhaustive-deps

  /** "Preço agora R$ 2,03 (+R$ 0,19 com as perdas)": quanto a resposta de `origem` mudou o preço. */
  function anotarEntrou(e, origem) {
    const pn = pilhaSegura(e);
    const novo = pn.bloqueado ? 0 : Number(pn.preco) || 0;
    // Próximo produto: salário, contas e lucro já estão salvos, então a 1ª
    // parte que aparece é o preço inteiro — não é "o que entrou da receita".
    const primeiraDoProximo = modo === 'proximo' && !(precoTelaRef.current > 0);
    // Rodada 4 (#6): "Preço agora R$ X (+R$ Y com <passo>)". Y = preço de agora
    // menos o preço com que a pessoa chegou nesta tela (precoTelaRef), os dois
    // da pilha do estado atual. Ir e voltar sem mudar nada dá "igual ao de antes".
    const l = origem && !pn.bloqueado && !primeiraDoProximo ? seloDoPasso(origem, e, pilhaSegura, antesDoPasso(origem)) : null;
    const destino = e?._ui?.passo;
    let selo = l ? { id: Date.now(), texto: l.texto, sinal: l.sinal, preco: novo } : null;
    // Tour 13 (A15d): voltar (sem origem) para uma tela que tinha o selo
    // mostra o mesmo selo, se o preço não mudou. Antes ele sumia e as opções
    // subiam ~150 px (o toque no mesmo lugar acertava outra opção).
    if (!origem && destino) {
      const guardado = seloPorPassoRef.current[destino];
      if (guardado && !pn.bloqueado && Math.abs((Number(guardado.preco) || 0) - novo) < 0.005) selo = guardado;
    } else if (destino) seloPorPassoRef.current[destino] = selo;
    setEntrou(selo);
    if (!pn.bloqueado) precoTelaRef.current = novo;
  }

  /**
   * Rodada 5 (#6): o quanto a tela que a pessoa está deixando (`deixando`)
   * mudou o preço vai para _ui.somas (mesmo X do selo), que a "Ver a conta"
   * mostra em "Quanto cada passo somou".
   */
  function comSomaDoPasso(e, deixando) {
    const pn = pilhaSegura(e);
    if (pn.bloqueado || !(precoTelaRef.current > 0)) return e;
    const delta = deltaDoPasso(precoTelaRef.current, pn.preco);
    if (!delta) return e;
    return { ...e, _ui: { ...(e._ui || {}), somas: somarPasso(e._ui?.somas, deixando, delta), somasPasso: somarNoPasso(e._ui?.somasPasso, deixando, delta) } };
  }

  /** "Role para ver mais": só com conteúdo abaixo da dobra e antes de a pessoa rolar esta tela. */
  function conferirRolagem() {
    const r = rolagemRef.current;
    if (r.y > 16) r.jaRolou = true;
    const mais = deveMostrarDicaRolagem(r);
    setMaisAbaixo((m) => (m === mais ? m : mais));
  }

  /** Vai para a tela `p`. `origem` = a tela que a pessoa acabou de responder (indo para frente). */
  function irPara(p, e = estado, origem = null) {
    // Contas do mês (rodada 4): vêm zeradas (ou com o valor que a conta já tinha); a pessoa preenche as que tem.
    const base = p === 'contas' ? { ...e, contas: contasPreenchidas(e.contas, {}, e._ui?.atual || null) } : e;
    const novo = comSomaDoPasso({ ...base, _ui: { ...(base._ui || {}), passo: p } }, passo);
    // Tour 15 (rodada 16): a faixa "Preço agora" guardada da tela era a da
    // CHEGADA nela; se o preço mudou ali (ex.: preço do 3º ingrediente), ao
    // voltar com ‹ o preço não batia e a faixa sumia. Guarda a faixa como
    // estava na tela ao sair dela para a frente.
    if (origem && origem === passo) {
      let guardar = entrouAgoraRef.current;
      let pe = null;
      try { const x = pilhaSegura(e); pe = x.bloqueado ? null : Number(x.preco) || 0; } catch (_) { pe = null; }
      // A resposta que sai agora (ex.: preço editado no último cartão) mudou o preço: faixa da tela com ele.
      if (pe != null && (!guardar || Math.abs((Number(guardar.preco) || 0) - pe) >= 0.005)) {
        const l = precoTelaRef.current > 0 ? seloDoPasso(passo, e, pilhaSegura, antesDoPasso(passo)) : null;
        if (l) guardar = { id: `volta-${passo}`, texto: l.texto, sinal: l.sinal, preco: pe };
      }
      if (guardar) seloPorPassoRef.current[passo] = guardar;
    }
    anotarEntrou(novo, origem);
    // A receita é a linha "começo" (o resto do preço): seus selos ficam como eram.
    jaSomouRef.current[p] = PASSOS_RECEITA_SOMA.includes(p) ? 0 : Number(novo._ui?.somasPasso?.[p]) || 0;
    setEstado(novo);
    setPasso(p);
    // "Outro valor" deixado aberto ao voltar (‹) reaparece com o valor digitado.
    const outroGuardado = outroGuardadoRef.current[p] || null;
    delete outroGuardadoRef.current[p];
    setEdit(outroGuardado);
    setErro(null);
    setMsg(null);
    setOutroIng(null);
    persistir(p, novo);
    rolagemRef.current.jaRolou = false;
    rolagemRef.current.y = 0;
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

  /** Modo 'proximo' (Produtos, Home, Importar cardápio): sair volta para a tela de onde veio. */
  function sairDoProximo(aba = 'Início') {
    if (navigation.canGoBack()) { saindoRef.current = true; navigation.goBack(); return; }
    irParaApp([], aba);
  }

  function voltar() {
    clearTimeout(avancoRef.current);
    setEntrou(null);
    // C14: na receita vazia (pessoa vai colocar os ingredientes), o ‹ volta de
    // verdade em vez de só fechar a edição.
    const receitaVazia = passo === 'receita' && !(estado.receita?.ingredientes || []).length;
    // Tour 15 (rodada 16): com "Outro valor" aberto (salário, faturamento...),
    // o ‹ só fechava o campo, apagava o valor digitado e desmarcava a opção.
    // Agora volta uma tela; o valor fica guardado e volta junto com a tela.
    const comOutro = !!edit && edit.outro !== undefined;
    if (edit && !comOutro && !(edit.ajustar && receitaVazia)) { setEdit(null); return; }
    if (edit && !comOutro) setEdit(null);
    // A explicação da parte 2 é o mesmo passo (salário): o campo fica como está.
    if (comOutro && !(passo === 'salario' && ui.viuPorqueCustos && estado.salario == null)) {
      outroGuardadoRef.current[passo] = edit;
      setEdit(null);
    }
    // C14/C15: item do cardápio: o ‹ da receita (ou do "O que vai no X?") volta
    // para a lista "Salvei N produtos", sem perder o contexto do cardápio.
    const doCardapio = cardapioSalvosRef.current && ui.itemCardapio?.produtoId
      && ((passo === 'pedido' && (base?.descrever || base?.dividir)) || (passoAnterior(passo, estado, modo) === 'pedido'));
    if (doCardapio) {
      buscaRef.current += 1;
      setBase(null);
      setMsg(null);
      setCardapio(cardapioSalvosRef.current);
      setPasso('pedido');
      return;
    }
    if (passo === 'pedido' && base) { setBase(null); return; }
    if (passo === 'pedido' && cardapio) {
      // Rodada 19: itens lidos na lista não somem sem perguntar.
      if (!descartarLidosOkRef.current && perguntaAntesDeDescartarCardapio(cardapio)) { setDescartarLidos(true); return; }
      descartarLidosOkRef.current = false;
      // Veio de "Importar cardápio" (Produtos): voltar da escolha do arquivo volta para o app.
      if (cardapio.etapa === 'escolher' && modo === 'proximo') { sairDoProximo('Produtos'); return; }
      if (cardapio.volta && modo === 'proximo') { sairDoProximo('Produtos'); return; }
      leituraRef.current += 1;
      setErro(null); // Tour v6 (132): erro do cardápio não segue para a tela de escrever
      setCardapio(null);
      // Tour 19 (rodada 20): a lista estava rolada; a tela de antes volta do topo (título à vista).
      setTimeout(() => { try { scrollRef.current?.scrollTo?.({ y: 0, animated: false }); } catch (_) {} }, 0);
      return;
    }
    if (passo === 'precos' && (ui.precoIdx || 0) > 0) { setEstado((e) => ({ ...e, _ui: { ...e._ui, precoIdx: (ui.precoIdx || 0) - 1 } })); return; }
    // A39: a pergunta do salário volta para a explicação da parte 2.
    if (passo === 'salario' && ui.viuPorqueCustos && estado.salario == null) { setEstado((e) => ({ ...e, _ui: { ...e._ui, viuPorqueCustos: false } })); return; }
    if (passo === 'buscando') { buscaRef.current += 1; setIntencao(null); }
    // Feedback 22/12/2026: o rendimento está na tela da receita; o ‹ dos preços volta para ela.
    const ant = anteriorSemRende(passoAnterior(passo, estado, modo), ui);
    if (ant === 'precos') {
      // #3: depois de "Não uso" a embalagem volta para a pessoa decidir de novo (nada de tela vazia).
      const tirada = ui.embalagemTirada;
      if (!estado.receita?.embalagem && tirada) {
        irPara('precos', { ...estado, receita: { ...estado.receita, embalagem: tirada }, _ui: { ...ui, embalagemTirada: null } });
        return;
      }
    }
    if (ant) { irPara(ant); return; }
    if (modo === 'proximo') { sairDoProximo(); return; }
    setSair(true);
  }

  // Botão voltar do Android: antes a tela (rota inicial) fechava o app. Agora
  // volta um passo como a seta; no primeiro passo mostra o "Quer parar agora?".
  const voltarRef = useRef(null);
  const [setaN, setSetaN] = useState(0); // remonta a seta ‹ depois do voltar do Android
  const seguraVoltarRef = useRef(() => false);
  seguraVoltarRef.current = () => pronto && !leitura;
  voltarRef.current = () => {
    if (!pronto || leitura) return false; // tela de só leitura: comportamento padrão
    if (salvando) return true; // gravando: ignora
    // #2: no "Parabéns" o voltar do Android não sai do onboarding (o preço
    // ainda pede "quanto você cobra hoje"): fica na tela, como fechar a festa.
    if (passo === 'resultado') { setFestaFechada(true); return true; }
    // Tour 16 (rodada 17): a seta ficava cinza depois do voltar do Android
    // (o focusable={false} da rodada 16 não bastou). Ao fechar o campo em
    // foco, o Android passa o foco para a 1ª vista da tela (a seta) e o
    // estado nativo (foco/pressionado) ficava desenhado. Agora: tira o foco
    // do campo antes e a seta nasce de novo (key) depois de cada voltar.
    try { const foco = TextInput.State?.currentlyFocusedInput?.(); if (foco && foco.blur) foco.blur(); } catch (_) { /* segue */ }
    setSetaN((n) => n + 1);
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
      if (saindoRef.current || !seguraVoltarRef.current()) return;
      ev.preventDefault();
      voltarRef.current();
    });
  }, [navigation]);

  // A44: missão "entrada" + onboarding_done gravando por trás depois do 1º preço.
  // Tour 8 (A26): "Adicionar outra conta" é o fim da tela das contas (só o
  // total embaixo). Com o teclado aberto o campo do valor e os botões ficavam
  // atrás dele: rola até o fim quando o teclado sobe com o formulário aberto.
  const novaContaAberta = passo === 'contas' && !!edit?.novaConta;
  useEffect(() => {
    if (!novaContaAberta || !tecladoCobreTela) return undefined;
    const t = setTimeout(() => { try { scrollRef.current?.scrollToEnd?.({ animated: true }); } catch (_) {} }, 120);
    return () => clearTimeout(t);
  }, [novaContaAberta, tecladoCobreTela]);
  // Tour 10 (A15b): "Outro valor" (salário, vendas...) com o teclado aberto: o
  // campo ficava meio coberto pelo rodapé do Continuar. Rola até o campo.
  const outroValorAberto = !!edit && edit.outro !== undefined;
  useEffect(() => {
    if (!outroValorAberto || !tecladoCobreTela) return undefined;
    const t = setTimeout(() => { try { scrollRef.current?.scrollToEnd?.({ animated: true }); } catch (_) {} }, 120);
    return () => clearTimeout(t);
  }, [outroValorAberto, tecladoCobreTela]);
  const fimMissaoRef = useRef(null);
  const flagOnboardingRef = useRef(null);
  const saindoComMontandoRef = useRef(false);
  const indoParaAppRef = useRef(false);
  // Tour v5 (#102): o 1º preço acabou de ficar pronto (modo completo, salvo).
  const primeiroPrecoProntoRef = useRef(false);
  function irParaApp(extra = [], aba = 'Início') {
    // Tour v5 (#102): logo depois do 1º preço a pessoa cai na trilha (a Home
    // abre o mapa da trilha com `abrirTrilha`) para entender os próximos passos.
    const routes = rotasAoSairDaEntrada({ extra, aba, abrirTrilha: primeiroPrecoProntoRef.current });
    const ir = () => navigation.dispatch(CommonActions.reset({ index: routes.length - 1, routes }));
    // Esperando a missão: um 2º toque não faz um 2º reset.
    if (indoParaAppRef.current) return;
    const pendente = fimMissaoRef.current;
    if (!pendente) { ir(); return; }
    indoParaAppRef.current = true;
    fimMissaoRef.current = null;
    let foi = false;
    const uma = () => { if (!foi) { foi = true; ir(); } };
    // Tour 10 (F12) / rodada 20: a missão no servidor, quando termina depois
    // da Home aberta, recarrega a Jornada pelo aviso 'jornada_missoes'.
    pendente.then(() => notifyDataChanged('jornada_missoes'), () => {});
    // Tour 20 (rodada 21): "Entrar no app" → Home levou 3,24 s uma vez (a
    // espera pela missão no servidor). Agora só espera a flag local
    // onboarding_done (AsyncStorage, milissegundos; sem ela a Home reabriria
    // a Entrada), com teto de 250 ms.
    const flag = flagOnboardingRef.current || Promise.resolve();
    flag.then(uma, uma);
    setTimeout(uma, 250);
  }

  // ── Fase 1: receita ───────────────────────────────────────────────────
  async function buscar(pedidoTexto, itemCardapio = null, { comoProduto = false, descricao = null } = {}) {
    const t = String(pedidoTexto || '').trim();
    if (t.length < 2) return;
    // D05: dados ainda chegando: guarda o toque e mostra o botão carregando.
    if (!prontoRef.current) {
      mexeuCedoRef.current = true;
      setTexto(t);
      setIntencao({ tipo: 'buscar', args: [t, itemCardapio, { comoProduto, descricao }] });
      // Tour 19 (rodada 20): "Calcular" num item do cardápio mostra na hora o
      // "Procurando a receita…" (antes ficava na tela do pedido, com o botão
      // carregando, até os dados chegarem).
      if (itemCardapio) {
        setEstado((e) => ({ ...e, produto: String(itemCardapio.nome || t).slice(0, 80), _ui: { ...(e._ui || {}), itemCardapio } }));
        setPasso('buscando');
      }
      return;
    }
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
    // "Brigadeiro de 25 g" → "Brigadeiro 25 g" (o tamanho que a pessoa digitou fica no nome).
    const produto = nomeComTamanho(String(ent.produto || t).trim(), ent.porcao).replace(/^./, (c) => c.toUpperCase()).slice(0, 80);
    const id = ++buscaRef.current;
    // Item do cardápio: o novo, ou o de antes se o texto continua o mesmo (voltou e seguiu).
    const anterior = ui.itemCardapio && normTexto(ui.itemCardapio.pedido) === normTexto(t) ? ui.itemCardapio : null;
    const item = itemCardapio && itemCardapio.pedido
      ? { id: itemCardapio.id || null, produtoId: Number(itemCardapio.produtoId) > 0 ? Number(itemCardapio.produtoId) : null, pedido: itemCardapio.pedido, nome: itemCardapio.nome || null, tamanho: itemCardapio.tamanho || null, preco: Number(itemCardapio.preco) > 0 ? Number(itemCardapio.preco) : null, nicho: itemCardapio.nicho || null, descricao: itemCardapio.descricao || null }
      : anterior;
    // Tour v6 (036/040): pedido novo = receita nova. O "(±R$ …)" da faixa
    // "Preço agora" comparava com o preço do produto de antes (bolo → pudim).
    precoTelaRef.current = 0;
    jaSomouRef.current = {};
    seloPorPassoRef.current = {};
    const e0 = { ...estado, pedido: t, produto, precoAtual: item?.preco || null, _ui: { ...ui, porcaoPedido: ent.porcao || null, itemCardapio: item } };
    setEstado(e0);
    setPasso('buscando');
    setErro(null);
    trackEvent('EntradaPedido', { content_name: t.slice(0, 60) });
    const inicio = Date.now();
    let sug = null;
    // C10 (r6): a descrição do cardápio só vai para a IA quando diz o que vai
    // no produto ("carne de sol com mandioca"); frase de marketing fica de fora.
    const descItem = item?.descricao && descricaoTemIngredientes(item.descricao) ? String(item.descricao).trim().slice(0, 160) : null;
    try {
      const invocar = (fn, opts) => supabase.functions.invoke(fn, opts);
      sug = await buscarSugestao({ db: dbRef.current, nomeProduto: t.slice(0, 80), segmento: segmentoRef.current, invocar, descricao: descricao || descItem || null });
    } catch (_) { sug = null; }
    // C10: a IA não sabe o que é (ou só sobrou a lista genérica do ramo):
    // nada de receita de outro ramo; a pessoa conta o que vai no produto.
    const generica = !sug || sug.desconhecido || sug.fonte === 'nicho';
    // A tela de "montando" fica pelo menos um instante (receita da biblioteca é
    // instantânea). Tour 16 (rodada 17): quando a resposta é a pergunta "O que
    // vai no X?", ela aparece assim que chega (sem segurar o carregando).
    const falta = (generica && !descricao ? 0 : 1400) - (Date.now() - inicio);
    if (falta > 0) await new Promise((ok) => setTimeout(ok, falta));
    if (id !== buscaRef.current) return;
    if (generica && !descricao) {
      trackEvent('EntradaDescrever', { content_name: t.slice(0, 60) });
      setEstado(e0);
      // C10: a descrição do cardápio ("prato-assinatura da casa") não diz o que
      // vai no prato: campo vazio, com ela só como dica acima do campo.
      descricaoChaveRef.current = normTexto(t);
      // Na dúvida pergunta; se a descrição do cardápio já lista ingredientes, ela vem no campo.
      setDescricaoTxtRaw(descricoesRef.current[descricaoChaveRef.current] || descItem || '');
      setBase({ descrever: true, pedido: t, item });
      setPasso('pedido');
      return;
    }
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
    if (generica) {
      // Nem com a descrição a IA montou: a pessoa coloca os ingredientes
      // (nada da lista genérica do ramo, que não tem a ver com o produto).
      irPara('receita', { ...e, receita: { ...e.receita, rende: 1, ingredientes: [], embalagem: null }, _ui: { ...e._ui, fonte: 'manual', sugeridos: [] } }, 'pedido');
      setEdit({ ajustar: true });
      setMsg(`Não consegui montar a receita sozinho, então toque em Outro ingrediente e coloque o que vai na receita de ${nomeMinusculo(produto)}.`);
      return;
    }
    seguirComReceita(e, semReceita, descricao || item?.descricao || null);
  }

  /**
   * Receita montada: segue para a receita (ou o custo). Prato de dividir
   * (tábua, porção, "serve 4", pizza/bolo inteiro) com a IA rendendo mais de 1
   * para antes na pergunta "Inteiro ou por porção?" (telaComoVende).
   */
  function seguirComReceita(e, semReceita, descricaoDigitada = null) {
    const nome = `${e?.pedido || ''} ${e?.produto || ''}`.trim();
    // C15 (tour 9): a dica do cardápio ("o prato de dividir que mais vende")
    // conta junto com o que a pessoa digitou, em qualquer caminho.
    const descItem = e?._ui?.itemCardapio?.descricao || null;
    const descricao = [descricaoDigitada, descItem && descItem !== descricaoDigitada ? descItem : null].filter(Boolean).join(' ') || null;
    if (perguntarComoVende({ nome, descricao, rende: e?.receita?.rende })) {
      trackEvent('EntradaPratoDividir', { content_name: String(e?.produto || '').slice(0, 60), value: Number(e?.receita?.rende) || 0 });
      setEstado(e);
      setBase({ dividir: true, pedido: e?.pedido || '', e, semReceita, escolha: null, item: e?._ui?.itemCardapio || null, descricao });
      setPasso('pedido');
      return;
    }
    irPara(semReceita ? 'custo' : 'receita', e, 'pedido');
  }

  /** "Inteiro" → rende 1 (preço do prato); "Por porção" → o rendimento da IA. */
  function responderComoVende(escolha) {
    const b = base;
    if (!b?.e) return;
    trackEvent('EntradaComoVende', { content_name: escolha });
    setBase(null);
    irPara(b.semReceita ? 'custo' : 'receita', aplicarComoVende(b.e, escolha, { descricao: b.descricao || b.item?.descricao || null, porcoes: escolha === 'porcao' ? b.porcoes : null }), 'pedido');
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
    // Tour 6 (B05): a receita que a IA montou vai junto; o formulário da
    // receita base abre com os ingredientes e o rendimento (antes, vazio).
    let prefill = null;
    if (!id && !base?.semReceita) {
      try {
        const db = dbRef.current || await getDatabase();
        dbRef.current = db;
        // Tour 7 (B06): "massa de brigadeiro" a heurística local já reconhece
        // como receita base ANTES da IA (setBase({ pedido }) sem `e`), então
        // não havia receita para levar e o formulário abria vazio. Sem a
        // receita em mãos, pede agora (mostra o "montando" enquanto isso).
        let e = base?.e || null;
        if (!e) {
          setPasso('buscando');
          let sug = null;
          try {
            const invocar = (fn, opts) => supabase.functions.invoke(fn, opts);
            sug = await buscarSugestao({ db, nomeProduto: limpo, segmento: segmentoRef.current, invocar });
          } catch (_) { sug = null; }
          setPasso('pedido');
          const generica = !sug || sug.desconhecido || sug.fonte === 'nicho';
          if (!generica) e = { receita: { ingredientes: receitaDaSugestao(sug).ingredientes, embalagem: null } };
        }
        if (e) {
          const r = await ingredientesParaReceitaBase(db, itensDaReceita(e), limpo);
          if (r.itens.length) prefill = r;
          // Ingredientes novos acabaram de ser criados: o formulário relê a lista.
          try { const { clearQueryCache } = await import('../../database/supabaseDb'); clearQueryCache(); } catch (_) {}
        }
      } catch (_) { prefill = null; /* abre só com o nome */ }
    }
    trackEvent('EntradaReceitaBase', { content_name: id ? 'abriu' : prefill ? 'criou_ia' : 'criou' });
    const params = id
      ? { openPreparoEdit: id }
      : { abrirNovoPreparo: limpo, ...(prefill ? { itensIniciais: prefill.itens, rendeInicial: prefill.rende } : {}) };
    // B06: veio do app (Produtos, Home): cancelar a receita base volta para a
    // aba de onde a pessoa abriu o "Montar com IA", não fica em Receitas.
    if (modo === 'proximo' && navigation.canGoBack()) {
      let abaDeOrigem = null;
      try {
        const raiz = navigation.getState();
        const abas = raiz?.routes?.find((r) => r.name === 'MainTabs')?.state;
        abaDeOrigem = abas?.routes?.[abas.index ?? 0]?.name || null;
      } catch (_) { abaDeOrigem = null; }
      saindoRef.current = true;
      navigation.navigate('MainTabs', {
        screen: 'Preparos',
        params: { screen: 'Preparos', params: { ...params, voltarAoCancelar: abaDeOrigem && abaDeOrigem !== 'Preparos' ? abaDeOrigem : null } },
      });
      return;
    }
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

  /**
   * #8 (1º preço): receita base não tira a pessoa do fluxo guiado. Fica
   * anotada (a Home/Receitas podem oferecer montar depois) e ela volta para
   * "Por qual produto vamos começar?" com uma dica.
   */
  function anotarBaseEContinuar(nome) {
    const limpo = String(nome || '').trim().slice(0, 80);
    AsyncStorage.getItem(CHAVE_BASES_ANOTADAS)
      .then((v) => {
        let lista = [];
        try { lista = JSON.parse(v || '[]'); } catch (_) { lista = []; }
        if (!Array.isArray(lista)) lista = [];
        if (limpo && !lista.some((x) => normTexto(x) === normTexto(limpo))) lista.push(limpo);
        return AsyncStorage.setItem(CHAVE_BASES_ANOTADAS, JSON.stringify(lista.slice(-20)));
      })
      .catch(() => {});
    trackEvent('EntradaReceitaBase', { content_name: 'anotou' });
    setBase(null);
    setTexto('');
    setMsg(`Anotei ${limpo.toLowerCase()} para você montar na aba Receitas. Agora escreva um produto que você vende, como brigadeiro de 25\u00A0g.`);
  }

  /** "É um produto que eu vendo": segue para o preço com a receita já montada (ou monta agora). */
  function seguirComoProduto() {
    const b = base;
    setBase(null);
    if (b?.e) { seguirComReceita(b.e, b.semReceita); return; }
    buscar(b?.pedido || texto, null, { comoProduto: true });
  }

  // ── Cardápio ──────────────────────────────────────────────────────────
  /** Botão "Tenho cardápio (foto ou PDF)". Na web abre a janela de arquivo no mesmo toque. */
  function abrirCardapio() {
    setErro(null);
    if (!prontoRef.current) { mexeuCedoRef.current = true; setIntencao({ tipo: 'cardapio' }); return; }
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
      // Foto (câmera/galeria) ou PDF (celular: expo-document-picker; web: a mesma janela).
      arq = await escolherCardapio({ fonte });
    } catch (e) {
      const cod = e?.codigo;
      setErro(mensagemErroCardapio(cod === 'permissao' || cod === 'pdf_grande' ? cod : 'arquivo'));
      return;
    }
    if (!arq) return;
    arqCardapioRef.current = arq;
    await enviarCardapio(arq);
  }

  /** Manda o arquivo para a IA (também o "Tentar de novo" do erro, com o mesmo arquivo). */
  async function enviarCardapio(arq) {
    setErro(null);
    setErroLeitura(null);
    if (!arq) return;
    const id = ++leituraRef.current;
    // Veio da tela "Importe seu cardápio": erro de leitura volta para ela, não para "O que você vende?".
    const voltaPara = cardapio?.etapa === 'escolher' || cardapio?.voltaPara ? { etapa: 'escolher' } : null;
    setCardapio({ etapa: 'lendo', voltaPara });
    trackEvent('CardapioEnviado', { content_name: arq.mime });
    const inicio = Date.now();
    // O servidor já troca de modelo sozinho (até 55 s): aqui é 1 chamada só, sem repetir.
    const r = await chamarFuncaoIA('ler-cardapio', { arquivo: arq.base64, mime: arq.mime }, { prazoMs: 60000, tentativas: 1 });
    const falta = 1200 - (Date.now() - inicio);
    if (falta > 0) await new Promise((ok) => setTimeout(ok, falta));
    if (id !== leituraRef.current) return;
    if (!r || !r.ok) {
      setCardapio(voltaPara);
      setErroLeitura({ texto: mensagemErroCardapio(r?.error, r?.motivo), repetir: r?.error === 'rede' || r?.error === 'ia' || r?.error === 'erro' });
      trackEvent('CardapioErro', { content_name: String(r?.motivo || r?.error || 'erro') });
      return;
    }
    const itens = normalizarItensCardapio(r.itens).map((it) => ({ ...it, nicho: r.nicho || null }));
    if (!itens.length) { setCardapio(voltaPara); setErroLeitura({ texto: mensagemErroCardapio('vazio'), repetir: false }); return; }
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
      // C09: cada item vai para o seu lugar (produto, receita base ou ingrediente).
      const grupos = separarPorTipo(sel);
      const salvos = grupos.produtos.length ? await salvarProdutosDoCardapio(db, grupos.produtos) : [];
      const outros = await salvarBasesEIngredientesDoCardapio(db, { bases: grupos.bases, ingredientes: grupos.ingredientes });
      const descricoes = new Map(grupos.produtos.map((it) => [it.id, it.descricao || null]));
      try { clearQueryCache(); } catch (_) {}
      // Trilha da Home: "Importar o cardápio pela foto" feito (evidência gravada).
      if (salvos.length || grupos.bases.length || grupos.ingredientes.length) {
        import('../../services/trilha').then((m) => m.marcarNaTrilha('cardapio')).catch(() => {});
      }
      ['produtos', 'categorias_produtos', 'preparos', 'materias_primas'].forEach((t) => notifyDataChanged(t));
      // Quais ainda estão sem receita (um nome repetido pode ser produto que já tinha receita).
      let semReceita = null;
      try { semReceita = new Set((await lerProdutosSemReceita(db)).map((p) => Number(p.id))); } catch (_) { semReceita = null; }
      const vistos = new Set();
      const produtos = [];
      for (const sv of salvos) {
        if (vistos.has(sv.produtoId)) continue;
        vistos.add(sv.produtoId);
        produtos.push({ ...sv, descricao: descricoes.get(sv.itemId) || null, semReceita: semReceita ? semReceita.has(sv.produtoId) : !sv.existia });
      }
      trackEvent('CardapioSalvo', { value: salvos.filter((x) => !x.existia).length });
      setCardapio({
        etapa: 'salvos',
        produtos,
        novos: salvos.filter((x) => !x.existia).length,
        bases: outros.bases.filter((x) => !x.existia).length,
        ingredientes: outros.ingredientes.filter((x) => !x.existia).length,
      });
    } catch (err) {
      console.error('[Entrada.salvarCardapio]', err);
      setCardapio((c) => (c ? { ...c, salvando: false } : c));
      if (err?.somenteLeitura || estaSomenteLeitura()) { setLeitura(true); return; }
      setErro(mensagemErroSalvar(err, 'Não consegui salvar os produtos. Verifique a internet e tente de novo.'));
    }
  }

  /** "Calcular" num produto salvo do cardápio: monta a receita e completa ESSE produto. */
  function calcularDoCardapio(prod) {
    const item = { ...itemDoProduto({ id: prod.produtoId, nome: prod.nome, preco_venda: prod.preco }), descricao: prod.descricao || null };
    trackEvent('CardapioPrimeiro', { value: 1 });
    if (cardapio?.etapa === 'salvos') cardapioSalvosRef.current = cardapio;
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

  /**
   * Resultado (22/12/2026, decisão do dono): ao sair, o produto fica com o
   * preço que a pessoa cobra hoje (o digitado), não o calculado — o calculado
   * segue na tela como recomendação. true = pode seguir.
   */
  async function gravarPrecoDeHoje(valor) {
    const r = resultado;
    if (!r?.produtoId || !(valor > 0)) return true;
    const atual = Number(r.precoGravado) > 0 ? Number(r.precoGravado) : r.preco;
    if (Math.abs(atual - valor) < 0.005) return true;
    if (salvandoPrecoRef.current) return false;
    if (!exigirEscrita()) { setLeitura(true); return false; }
    salvandoPrecoRef.current = true;
    try {
      const db = dbRef.current || await getDatabase();
      dbRef.current = db;
      await db.runAsync('UPDATE produtos SET preco_venda = ? WHERE id = ?', [valor, r.produtoId]);
      try { clearQueryCache(); } catch (_) {}
      notifyDataChanged('produtos');
      setResultado((x) => (x ? { ...x, precoGravado: valor } : x));
      return true;
    } catch (err) {
      setErro(mensagemErroSalvar(err, 'Não consegui gravar o preço que você cobra. Tente de novo.'));
      return false;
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
    if (!l) { setMsg('Escreva a quantidade e o nome, por exemplo 100 g de coco ralado.'); return; }
    const [n, q, un] = l;
    if (estado.receita.ingredientes.some((x) => normTexto(x.nome) === normTexto(n))) { setMsg(`${n} já está na receita.`); setOutroIng(null); return; }
    const medio = precoMedio(n, un);
    const novo = { nome: n, quantidade: q, unidade: un, precoCompra: medio, qtdCompra: 1, unidadeCompra: un === 'ml' ? 'L' : un === 'un' ? 'un' : 'kg', fonte: 'mercado', medio, contaId: null, contaTabela: null };
    setEstado((e) => ({ ...e, receita: { ...e.receita, ingredientes: [...e.receita.ingredientes, novo] } }));
    setOutroIng(null);
    setMsg(medio ? `Coloquei ${n} com o preço médio do mercado.` : `Coloquei ${n}, e o preço você coloca daqui a pouco.`);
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
    // Origem = a tela de onde veio (a receita, que agora tem o rendimento, ou o 'rende' de quem digitou o custo).
    irPara('precos', e2, passo);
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
      try { scrollRef.current?.scrollTo?.({ y: 0, animated: false }); } catch (_) {}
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

  /** Confirma as contas: as 5 de sempre seguem para o cálculo como antes, e as extras (contador, ajudante...) junto. */
  function responderContas() {
    const contas = contasParaGravar(contasPreenchidas(estado.contas, {}, atual));
    const contasExtras = extrasPreenchidos(estado.contasExtras).map(({ descricao, valor }) => ({ descricao, valor }));
    avancar({ contas, contasExtras });
  }

  // ── Gravação final ────────────────────────────────────────────────────
  async function finalizar(e0) {
    if (salvandoRef.current) return;
    // Virou só leitura no meio (o teste acabou): cartão de assinar, sem erro de gravação.
    if (!exigirEscrita()) { setEstado(e0); setLeitura(true); return; }
    const p = pilhaSegura(e0);
    // #6: a última resposta (o lucro) também entra em "Quanto cada passo somou".
    const e = comSomaDoPasso(e0, passo);
    if (!p.bloqueado && Number(p.preco) > 0) precoTelaRef.current = Number(p.preco);
    if (p.bloqueado || !(Number(p.preco) > 0) || !Number.isFinite(Number(p.preco))) {
      setEstado(e);
      const aviso = (p.avisos || []).map(textoDoAviso).find(Boolean);
      setErro(p.bloqueado && aviso ? aviso : 'Com esses números, a conta não fecha. Diminua o lucro ou aumente as vendas do mês.');
      return;
    }
    // Tour v7 Android (028): voltou de "Mudar o lucro" sem mudar nada → o
    // resultado salvo volta na hora (antes regravava tudo, ~2,2 s de "Montando").
    const chaveAgora = chaveDoSalvamento(e);
    const salvo = ultimoSalvoRef.current;
    if (salvo && chaveAgora && salvo.chave === chaveAgora && salvo.modo === modo) {
      setErro(null);
      setEstado(e);
      setFestaFechada(false);
      mudandoRef.current = false;
      setResultado(salvo.resultado);
      setPasso('resultado');
      return;
    }
    salvandoRef.current = true;
    setSalvando(true);
    setErro(null);
    setEstado(e);
    // O preço vai ser salvo agora: o rascunho que ainda não foi gravado não
    // precisa mais ir (não disputa a rede com o salvarEntrada).
    if (rascunhoPendenteRef.current) { temRascunhoRef.current = true; rascunhoPendenteRef.current = null; }
    // Tour 19 (rodada 20): idem o progresso parcial (a missão concluída vale por ele).
    if (modo === 'completo') parcialPendenteRef.current = null;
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
        substituirReceita: !!itemC?.refazer,
        precoVenda: manter.precoManter,
        nome: itemC?.produtoId ? manter.nome || itemC.nome : null,
      });
      terminouRef.current = true;
      // Preço salvo: o rascunho deste produto do cardápio não serve mais.
      // Tour 17 (rodada 18): só se ele existe ou pode existir (antes eram 2-3
      // idas ao servidor a cada preço, junto com as leituras do resultado), e
      // depois dessas leituras (ver abaixo).
      const apagarRascunho = itemC?.produtoId && (temRascunhoRef.current || retomouItemRef.current) ? itemC.produtoId : null;
      try { clearQueryCache(); } catch (_) {}
      // Depois do produto salvo, tudo que falta é independente: vai junto
      // (antes era uma ida ao servidor atrás da outra).
      const preco = Number(res?.preco) > 0 ? Number(res.preco) : Number(p.preco);
      // Tour 8 (A44): a missão espera a fila do progresso parcial (idas ao
      // servidor uma atrás da outra) e segurava o "Montando seu preço…" por
      // ~4 s. Agora corre por trás; sair do resultado espera por ela (até 3 s),
      // então a Home nunca abre com a missão ainda pendente.
      if (modo === 'completo') {
        primeiroPrecoProntoRef.current = true;
        // Tour 20 (rodada 21): só a flag local segura o "Entrar no app" (ms);
        // a missão no servidor termina com a Home já na tela (aviso abaixo).
        const flagLocal = AsyncStorage.setItem('onboarding_done', 'true').catch(() => {});
        flagOnboardingRef.current = flagLocal;
        fimMissaoRef.current = Promise.all([
          // Depois do progresso parcial que ainda estiver na fila.
          // Tour v6 (093): o preço CERTO vai junto (a trilha mostra ele na parada 0,
          // não o preço que a pessoa cobra hoje). "Mudar o lucro" regrava.
          filaRef.current.then(() => concluirMissao('entrada', preco > 0 ? { preco_certo: preco, produto_id: res?.produtoId ?? null } : undefined)).catch(() => { /* a Home vê o produto mesmo assim */ }),
          flagLocal,
          // Partes (Pix × cartão, 2 perdas, onde produz, imposto) para o Financeiro reabrir.
          salvarAjustes(partesParaGuardar(e)).catch(() => false),
        ]).catch(() => {});
      }
      const [, comPreco, pFinal, proximo] = await Promise.all([
        null,
        countOrThrow(db, 'SELECT COUNT(*) as n FROM produtos WHERE preco_venda > 0').catch(() => 0),
        // Camadas do resultado a partir do Financeiro como ficou gravado (o
        // preço do produto sai dele): somam exatamente o preço salvo.
        // contasExtras fora: depois de gravadas elas já estão em outrosFixos (não conta duas vezes).
        // Tour 15 (rodada 16): 1º produto — o Financeiro gravado volta do
        // salvarEntrada (sem reler as 4 tabelas). 2º produto: lê.
        (res?.financeiro ? Promise.resolve().then(() => estadoDoFinanceiro(res.financeiro)) : lerEstadoFinanceiro(db))
          .then((fin) => pilhaSegura({ ...e, contasExtras: null, ...estadoParaProximo(fin) })).catch(() => p),
        // Próximo produto sem receita (do cardápio ou não) vira o botão do resultado.
        lerProdutosSemReceita(db).then((lista) => {
          const sem = lista.filter((x) => Number(x.id) !== Number(res?.produtoId));
          return { proximoCardapio: sem[0] ? itemDoProduto(sem[0]) : null, faltamCardapio: sem.length, semReceitaLista: sem };
        }).catch(() => ({ proximoCardapio: null, faltamCardapio: 0, semReceitaLista: null })),
      ]);
      const { proximoCardapio, faltamCardapio, semReceitaLista } = proximo;
      if (apagarRascunho) enfileirar(() => apagarRascunhoProduto(apagarRascunho));
      // Avisa as outras telas só agora: elas recarregam e não disputam a rede com as leituras acima.
      ['materias_primas', 'embalagens', 'produtos', 'faturamento_mensal', 'despesas_fixas', 'despesas_variaveis', 'configuracao', 'perfil'].forEach((t) => notifyDataChanged(t));
      trackEvent('PrecoRapido', { content_name: modo === 'proximo' ? 'entrada_proximo' : 'entrada', value: preco, currency: 'BRL' });
      trackEvent('EntradaConcluida', { content_name: modo, value: preco, currency: 'BRL' });
      const precoGravado = Number(res?.precoGravado) > 0 ? Number(res.precoGravado) : preco;
      const camadasFinais = camadasComLucroDaVenda(pFinal.camadas, preco, contaDaPilha(pFinal));
      // 2º e 3º produto (pela jornada): a comemoração do produto (X72, por
      // cima do app) no lugar da tela de resultado. Produto do cardápio (a
      // pessoa ainda escolhe qual preço fica) ou fila do cardápio: resultado.
      // Tour v6 (137): "2 produtos com preço certo!" saía com o Pudim vendido
      // ABAIXO do preço sugerido. Só abre a festa se todos os produtos com
      // preço têm preço certo (lucro e preço ≥ sugerido); senão, o resultado.
      let todosCertos = false;
      if (modo === 'proximo' && (comPreco === 2 || comPreco === 3) && !manter.precoManter && !proximoCardapio) {
        try {
          const lista = await produtosComPrecoEConta(db, comPreco);
          // Tour v6 (conf 024): festa = "N preços prontos" quando o produto que acabou
          // de sair está com o preço certo (mesma regra da Jornada).
          todosCertos = lista.length === comPreco && !!escolherComemoracao(lista);
        } catch (_) { todosCertos = false; }
      }
      if (todosCertos) {
        const lucroVenda = camadasFinais.find((c) => c.chave === 'lucro')?.valor || null;
        const pedidoFesta = { numero: comPreco, produto: { nome: itemC?.produtoId ? (manter.nome || itemC.nome) : e.produto, preco: precoGravado, lucro: lucroVenda } };
        // Tour 8 (B13): antes a comemoração era pedida ANTES do reset: o host
        // velho (MainTabs de baixo) abria a festa enquanto a Entrada saía com o
        // "Montando seu preço…" ainda na tela — três camadas por ~1 s. Agora:
        // tira o "Montando", faz o reset e só então pede a festa (o host do
        // MainTabs novo pega o pedido, mesmo se montar depois).
        // Tour 13 (B08b): o atraso de 350 ms + o fade deixavam a Home (esqueleto)
        // piscar entre o "Montando" e a festa. Agora o pedido é "imediato": o
        // host do MainTabs novo já nasce com a festa aberta, sem fade. O
        // "Montando" fica até o reset (a Entrada sai junto).
        const jaVista = await comemoracaoJaVista(comPreco);
        salvandoRef.current = false;
        // Tour 20 (rodada 21, B08): o "Montando seu preço…" fica até a Entrada
        // sair. Antes o `finally` tirava a camada antes do reset e aparecia um
        // quadro da tela anterior (só o rodapé) entre o "Montando" e a festa.
        saindoComMontandoRef.current = true;
        // Segurança: se a saída não acontecer, a camada sai sozinha.
        setTimeout(() => { saindoComMontandoRef.current = false; setSalvando(false); }, 4000);
        if (jaVista) { irParaApp(); return; }
        pedirComemoracaoProduto({ ...pedidoFesta, imediato: true });
        irParaApp();
        return;
      }
      setFestaFechada(false);
      mudandoRef.current = false;
      const resultadoNovo = {
        preco, precoGravado, precoManter: manter.precoManter, produtoId: res?.produtoId || null, comPreco,
        nome: itemC?.produtoId ? (manter.nome || itemC.nome) : null,
        camadas: camadasFinais, proximoCardapio, faltamCardapio, semReceitaLista,
        // "Quanto você cobra hoje?": a conta do lucro com o Financeiro como ficou gravado.
        conta: contaDaPilha(pFinal),
        avisoAlto: avisoPrecoAlto(pFinal),
        // A65: na tela do lucro fica o aviso do preço alto; o da soma (salário,
        // contas, taxas e lucro já levam X%) aparece aqui no resultado.
        // A48: só acima de 85% (com 70% aparecia num preço normal).
        avisoConta: avisoDaConta(pFinal),
      };
      ultimoSalvoRef.current = { chave: chaveDoSalvamento(e), modo, resultado: resultadoNovo };
      setResultado(resultadoNovo);
      setPasso('resultado');
    } catch (err) {
      console.error('[Entrada.salvar]', err);
      if (err?.somenteLeitura || estaSomenteLeitura()) { setLeitura(true); return; }
      setErro(mensagemErroSalvar(err, 'Não conseguimos salvar. Verifique a internet e tente de novo.'));
    } finally {
      salvandoRef.current = false;
      if (!saindoComMontandoRef.current) setSalvando(false);
    }
  }

  // ── Telas ─────────────────────────────────────────────────────────────
  /** Abertura (X10): o que vamos fazer, em 3 partes. */
  function telaInicio() {
    return {
      corpo: (
        <>
          <Pergunta titulo="Vamos descobrir o preço certo do seu primeiro produto" sub="Você responde três partes do seu jeito e vê o preço se montando na hora." />
          <PassosAnimados />
          <View style={s.inicioTempo}>
            <Icon name="clock" size={16} color={VERDE} />
            <Text style={s.inicioTempoTexto}>Leva uns 3 minutos.</Text>
          </View>
        </>
      ),
      rodape: <Botao texto="Começar" icone="arrow-right" onPress={() => irPara('pedido')} />,
    };
  }

  function telaPedido() {
    const ok = texto.trim().length >= 2;
    // B02: no "próximo produto" os exemplos seguem o ramo da conta e não repetem o que já foi feito.
    const segEx = segmento || segmentoPeloNicho(nichoDoSegmento(segmentoRef.current) || nichoDoProduto(feitos[0] || '')) || null;
    const exemplos = exemplosSemRepetir(segEx, feitos);
    const ex1 = String(exemplos[0] || 'brigadeiro de 25 g').toLowerCase().replace(/ (\d+) (g|ml|kg|cm)\b/, ' $1\u00A0$2');
    // Tour v5 (#031): o 1º passo do 1º preço estava cheio demais. No modo
    // completo: sem subtítulo, a explicação da IA é a fala da Precí (embaixo),
    // 3 exemplos (eram 5) e o cardápio vira um link só (era um cartão).
    const primeiro = modo !== 'proximo';
    return {
      corpo: (
        <>
          <Pergunta
            titulo={primeiro ? 'Por qual produto vamos começar?' : semProdutos ? 'Qual o seu primeiro produto?' : 'Qual o próximo produto?'}
            sub={primeiro ? null : subtituloProximoProduto({ regime: regimeFin === undefined ? 'desconhecido' : regimeFin })}
          />
          {primeiro ? (
            <View style={[s.chips, { marginBottom: 16 }]} accessibilityRole="radiogroup" accessibilityLabel="O que você vende">
              {SEGMENTOS.map((sg) => <ChipToque key={sg.chave} texto={sg.rotulo} ativo={segmento === sg.chave} onPress={() => escolherSegmento(sg.chave)} />)}
            </View>
          ) : null}
          <CaixaTexto
              value={texto}
              onChangeText={setTexto}
              placeholder={`Ex.: ${String(exemplos[0] || '').toLowerCase()}`}
              placeholderTextColor="#9aa5ad"
              multiline
              maxLength={80}
              returnKeyType="go"
              blurOnSubmit
              onSubmitEditing={() => ok && buscar(texto)}
              accessibilityLabel="Qual produto"
            />
          {/* Tour v5 (139): fora da Entrada completa a companheira não aparece,
              então a dica da IA é a Precí falando (uma Precí por tela). */}
          {!primeiro && modo !== 'completo' && !comPreciRef.current ? (
            <PreciDica reacao="calcula" texto={`Escreva do seu jeito, tipo ${ex1}, que a nossa IA monta a receita e os preços.`} style={{ marginTop: 10 }} />
          ) : !primeiro && !comPreciRef.current ? (
            <View style={s.privado}>
              <Icon name="zap" size={15} color={VERDE} duotone />
              <Text style={s.privadoTexto}>{`Escreva do seu jeito, por exemplo ${ex1}, que a IA monta a receita com as quantidades e os preços do mercado.`}</Text>
            </View>
          ) : null}
          {msg ? <Text style={s.msg} accessibilityLiveRegion="polite">{msg}</Text> : null}
          <Text style={s.rotuloPeq}>{verboDoAparelho('Ou toque num exemplo')}</Text>
          <View style={s.chips}>
            {/* Tour v6 conf-desktop (021): o exemplo preenche o campo para a pessoa
                revisar (tamanho, sabor); a IA só roda no "Montar a receita". */}
            {(primeiro ? exemplos.slice(0, 3) : exemplos).map((x) => <ChipToque key={x} texto={x} ativo={texto.trim() === x} onPress={() => setTexto(x)} />)}
          </View>
          {primeiro ? (
            <View style={{ marginTop: 18 }}>
              <Link icone="upload" texto="Já tem cardápio? Mande a foto ou o PDF" onPress={abrirCardapio} />
            </View>
          ) : (
            <View style={s.cardapioCartao}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <View style={s.cardapioIcone}><Icon name="book-open" size={18} color={VERDE} duotone /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardapioT}>Já tem cardápio pronto?</Text>
                  <Text style={s.cardapioD}>Mande a foto ou o PDF e a nossa IA de cardápio coloca todos os seus produtos no app, com o preço que você cobra hoje.</Text>
                </View>
              </View>
              <Pressable onPress={abrirCardapio} style={({ pressed }) => [s.cardapioBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Icon name="upload" size={16} color={VERDE} />
                <Text style={s.cardapioBtnTexto} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Tenho cardápio (foto ou PDF)</Text>
              </Pressable>
            </View>
          )}
        </>
      ),
      rodape: <Botao texto="Montar a receita" icone="arrow-right" disabled={!ok} carregando={!!intencao} onPress={() => buscar(texto)} />,
    };
  }

  /** C10: produto que a IA não conhece. A pessoa descreve e a IA monta pela descrição. */
  function telaDescrever() {
    const nome = String(estado.produto || base?.pedido || texto || '').trim();
    const ok = descricaoTxt.trim().length >= 3;
    const montar = () => ok && buscar(base?.pedido || texto, base?.item || null, { descricao: descricaoTxt.trim().slice(0, 160) });
    const doZero = () => {
      const e = { ...estado, receita: { rende: 1, ingredientes: [], embalagem: null }, _ui: { ...ui, fonte: 'manual', semReceita: false, sugeridos: [], receitaOk: false, precoIdx: 0, cartoes: null, rendeManual: false } };
      setBase(null);
      irPara('receita', e, 'pedido');
      setEdit({ ajustar: true });
    };
    return {
      corpo: (
        <>
          <Pergunta titulo={`O que vai na receita de ${nome}?`} sub="Não conheço esse nome, então conte em poucas palavras o que vai nele e a IA monta a receita a partir disso." />
          {base?.item?.descricao ? (
            <Text style={s.dicaCardapio} numberOfLines={3}>No cardápio: “{String(base.item.descricao).trim()}”</Text>
          ) : null}
          <CaixaTexto
              value={descricaoTxt}
              onChangeText={setDescricaoTxt}
              placeholder="Ex.: tábua com picanha, linguiça, mandioca e farofa"
              placeholderTextColor="#9aa5ad"
              multiline
              maxLength={160}
              autoCapitalize="none"
              accessibilityLabel={`O que vai na receita de ${nome}`}
            />
        </>
      ),
      rodape: (
        <View style={{ gap: 4 }}>
          <Botao texto="Montar a receita" icone="arrow-right" disabled={!ok} onPress={montar} />
          <Link texto="Prefiro colocar os ingredientes" onPress={doZero} />
        </View>
      ),
    };
  }

  /** Parece receita base (rodada 3): explica em uma frase e oferece os dois caminhos. */
  /** Prato de dividir: a pessoa vende o prato inteiro ou por porção? */
  function telaComoVende() {
    const nome = String(base?.e?.produto || base?.pedido || '').trim();
    const escolha = base?.escolha || null;
    // Tour 10 (C14/C16): "(a receita rende 1)" no "Por porção" confundia e a
    // porção ficava com o prato inteiro (1 porção de 1.600 g). Sem o número
    // (IA rende 1 e a descrição não diz "serve N"), pergunta quantas saem.
    const conhecidas = porcoesConhecidas(base?.e, base?.descricao || base?.item?.descricao || null);
    const perguntar = escolha === 'porcao' && !conhecidas;
    const porcoes = Math.round(Number(base?.porcoes)) || null;
    const op = (k, titulo, subtitulo, icone) => (
      <CartaoEscolha titulo={titulo} subtitulo={subtitulo} icone={icone} selecionado={escolha === k} onPress={() => setBase((b) => ({ ...b, escolha: k }))} />
    );
    const CHIPS_PORCOES = [2, 4, 6];
    const emOutro = !!base?.porcoesOutro || (porcoes && !CHIPS_PORCOES.includes(porcoes));
    return {
      corpo: (
        <>
          <Pergunta titulo="Você vende esse prato inteiro ou por pedaço/porção?" sub={nome ? `${nome} parece um prato para dividir, então o preço depende de como ele sai para o cliente.` : 'O preço depende de como ele sai para o cliente.'} />
          <View style={s.grade}>
            {op('inteiro', 'Inteiro', 'O cliente pede o prato todo e o preço é do prato inteiro', 'tag')}
            {op('porcao', 'Por porção', conhecidas ? `Vendo em pedaços ou porções (rende ${conhecidas} porções)` : 'Vendo em pedaços ou porções', 'pie-chart')}
          </View>
          {perguntar ? (
            <View style={{ marginTop: 16 }}>
              <Text style={s.dica}>Quantas porções saem?</Text>
              <View style={[s.chips, { marginTop: 8 }]} accessibilityRole="radiogroup" accessibilityLabel="Quantas porções saem">
                {CHIPS_PORCOES.map((n) => (
                  <ChipToque key={n} texto={String(n)} ativo={!emOutro && porcoes === n} onPress={() => setBase((b) => ({ ...b, porcoes: n, porcoesOutro: false }))} />
                ))}
                <ChipToque texto="Outro" ativo={emOutro} onPress={() => setBase((b) => ({ ...b, porcoesOutro: true, porcoes: null }))} />
              </View>
              {emOutro ? (
                <View style={{ alignItems: 'center', marginTop: 12 }}>
                  <CampoNumero style={s.contadorNum} valor={porcoes} fmt={(v) => String(v || '')} onValor={(x) => { const r = Math.round(x); setBase((b) => ({ ...b, porcoes: r >= 1 ? Math.min(r, 1000) : null })); }} keyboardType="number-pad" inputMode="numeric" accessibilityLabel="Quantas porções saem" />
                  <Text style={s.contadorUn}>porções</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" disabled={!escolha || (perguntar && !(porcoes >= 2))} onPress={() => responderComoVende(escolha)} />,
    };
  }

  function telaBase() {
    if (base?.descrever) return telaDescrever();
    if (base?.dividir) return telaComoVende();
    const nome = String(base?.pedido || texto || '').trim();
    return {
      corpo: (
        <>
          <View style={{ alignItems: 'center', marginBottom: 8 }}>
            <View style={s.baseIcone}><Icon name="layers" size={32} color={VERDE} duotone /></View>
          </View>
          <Pergunta titulo={`“${nome}” é uma receita base?`} sub={`${FRASE_BASE} Ela fica na aba Receitas e você usa em quantos produtos quiser.`} />
          {/* Tour v5: a explicação é a Precí falando (a companheira fica fora desta tela). */}
          <PreciDica reacao="estudiosa" texto={`Receita base entra em outros produtos, como ganache, e produto é o que vai para o cliente, como brigadeiro de 25\u00A0g.`} />
          {modo === 'completo' ? <Text style={[s.dica, { marginTop: 14 }]}>Agora a gente calcula um produto que você vende, e a receita base você monta depois na aba Receitas.</Text> : null}
        </>
      ),
      rodape: (
        <View style={{ gap: 10 }}>
          {/* #8: no 1º preço (modo completo) não sai do fluxo guiado: anota a base e pede um produto. */}
          {modo === 'completo'
            ? <Botao texto="É receita base, vou escrever um produto" icone="edit-3" onPress={() => anotarBaseEContinuar(nome)} />
            : <Botao texto="Criar como receita base" icone="layers" onPress={() => abrirReceitaBase(nome)} />}
          <Botao texto="Não, é um produto que eu vendo" tipo="sec" onPress={seguirComoProduto} />
          {modo !== 'completo' ? <Link texto="Escrever outro produto" onPress={() => setBase(null)} /> : null}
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
            {/* Tour v5 (137): aqui a companheira não aparece (cardápio), então a
                explicação é a Precí. Uma Precí por tela. */}
            <Pergunta titulo="Importe seu cardápio" />
            {/* Tour v6 (131): câmera negada / arquivo ruim é a Precí ('ops')
                dizendo o que fazer, como no Importar nota (sem texto vermelho solto). */}
            <PreciDica
              reacao={falaCardapio.reacao}
              texto={falaCardapio.texto}
              botao={codErroCardapio === 'permissao' && NATIVO
                ? { texto: 'Abrir configurações', onPress: () => { Linking.openSettings().catch(() => {}); } }
                : undefined}
              style={{ marginBottom: 12 }}
            />
            <View style={{ gap: 10 }}>
              {NATIVO ? (
                <>
                  <Botao texto="Tirar foto do cardápio" icone="camera" onPress={() => lerCardapio('camera')} />
                  <Botao texto="Escolher da galeria" tipo="sec" icone="image" onPress={() => lerCardapio('galeria')} />
                  <Botao texto="Escolher o PDF" tipo="sec" icone="file-text" onPress={() => lerCardapio('pdf')} />
                </>
              ) : (
                <Botao texto="Escolher arquivo" icone="upload" onPress={() => lerCardapio('arquivo')} />
              )}
            </View>
            <View style={s.privado}>
              <Icon name="lock" size={15} color={VERDE} />
              <Text style={s.privadoTexto}>A IA lê só os produtos e os preços do arquivo, e o PDF pode ter até 4 MB.</Text>
            </View>
            <Link texto="Prefiro escrever o produto" onPress={() => { setErro(null); setCardapio(null); }} />
          </>
        ),
        rodape: null,
      };
    }
    if (cardapio.etapa === 'salvos' && cardapio.volta) {
      // C09 (r6): de volta à lista depois de calcular um produto do cardápio.
      const prods = cardapio.produtos || [];
      const faltam = prods.filter((p) => p.semReceita);
      const feitos = prods.length - faltam.length;
      return {
        corpo: (
          <>
            <Pergunta
              titulo="Seus produtos do cardápio"
              sub={faltam.length
                ? `${feitos === 1 ? '1 já tem preço' : `${feitos} já têm preço`}; toque em Calcular para seguir com os outros.`
                : 'Todos já têm preço calculado.'}
            />
            <View style={s.lista}>
              {prods.map((p, i) => (p.semReceita ? (
                <Pressable
                  key={p.produtoId}
                  onPress={() => calcularDoCardapio(p)}
                  style={[s.item, i === 0 && { borderTopWidth: 0 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Calcular ${p.nome}`}
                >
                  <View style={s.listaPonto} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.itemNome} numberOfLines={1}>{p.nome}</Text>
                    <Text style={s.itemSub} numberOfLines={1}>{p.preco ? `Você cobra ${reais(p.preco)}` : 'Falta a receita'}</Text>
                  </View>
                  <Text style={s.listaAcaoTexto}>Calcular</Text>
                  <Icon name="chevron-right" size={16} color={VERDE} duotone={false} />
                </Pressable>
              ) : (
                <View key={p.produtoId} style={[s.item, i === 0 && { borderTopWidth: 0 }]} accessibilityLabel={`${p.nome}, já tem preço`}>
                  <View style={s.listaFeito}><Icon name="check" size={12} color="#fff" duotone={false} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.itemNome} numberOfLines={1}>{p.nome}</Text>
                    <Text style={s.itemSub} numberOfLines={1}>{p.precoCalculado ? `Preço calculado ${reais(p.precoCalculado)}` : 'Receita e preço prontos'}</Text>
                  </View>
                </View>
              )))}
            </View>
            <View style={[s.infoCartao, { marginTop: 12 }]}>
              <Icon name="info" size={16} color={VERDE} duotone={false} />
              <Text style={s.infoCartaoTexto}>Todos já estão salvos em Produtos, e os que ainda não têm preço aparecem lá como "Falta a receita".</Text>
            </View>
          </>
        ),
        rodape: <Botao texto="Ver meus produtos" tipo={faltam.length ? 'sec' : 'pri'} icone="arrow-right" onPress={() => irParaApp([], 'Produtos')} />,
      };
    }
    if (cardapio.etapa === 'salvos') {
      const prods = cardapio.produtos || [];
      const faltam = prods.filter((p) => p.semReceita);
      const novos = Number(cardapio.novos) || 0;
      const nBases = Number(cardapio.bases) || 0;
      const nIngs = Number(cardapio.ingredientes) || 0;
      const resumo = resumoDoQueSalva({ produtos: novos, bases: nBases, ingredientes: nIngs });
      const titulo = !resumo ? 'Isso tudo já estava no app' : `Salvei ${resumo}`;
      const onde = [
        novos ? (novos === 1 ? 'o produto está em Produtos' : 'os produtos estão em Produtos') : null,
        nBases ? (nBases === 1 ? 'a receita base está em Receitas, para montar quando quiser' : 'as receitas base estão em Receitas, para montar quando quiser') : null,
        nIngs ? (nIngs === 1 ? 'o ingrediente está em Ingredientes, sem preço por enquanto' : 'os ingredientes estão em Ingredientes, sem preço por enquanto') : null,
      ].filter(Boolean);
      const sub = faltam.length
        ? verboDoAparelho(`${faltam.length === 1 ? 'Toque no produto' : 'Toque em um produto'} para montar a receita e ver se o preço dá lucro, leva um minuto cada.`)
        : onde.length ? `${onde.join(', ').replace(/^./, (x) => x.toUpperCase())}.` : 'Está tudo em Produtos, com o preço que você cobra hoje.';
      return {
        corpo: (
          <>
            <View style={{ alignItems: 'center', marginBottom: 4 }}>
              {/* C09: igual às outras comemorações (círculo verde, ícone branco). */}
              <View style={s.festaIcone}><Icon name="check" size={22} color="#fff" duotone={false} /></View>
            </View>
            <Pergunta titulo={titulo} sub={sub} />
            {faltam.length && onde.length > 1 ? <Text style={[s.dica, { marginTop: 8 }]}>{`${onde.slice(1).join(', ').replace(/^./, (x) => x.toUpperCase())}.`}</Text> : null}
            {faltam.length ? (
              <>
                <Text style={s.rotuloPeq}>{faltam.length === 1 ? 'Falta a receita de 1 produto' : `Falta a receita de ${faltam.length} produtos`}</Text>
                <View style={s.lista}>
                  {faltam.map((p, i) => (
                    <Pressable
                      key={p.produtoId}
                      onPress={() => calcularDoCardapio(p)}
                      style={[s.item, i === 0 && { borderTopWidth: 0 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Calcular ${p.nome}`}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.itemNome} numberOfLines={1}>{p.nome}</Text>
                        <Text style={s.itemSub} numberOfLines={1}>{p.preco ? `Você cobra ${reais(p.preco)}` : 'Sem preço no cardápio'}</Text>
                      </View>
                      <Text style={s.listaAcaoTexto}>Calcular</Text>
                      <Icon name="chevron-right" size={16} color={VERDE} />
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </>
        ),
        rodape: modo === 'proximo' || !faltam.length
          ? <Botao texto={novos || !(nBases || nIngs) ? 'Ver meus produtos' : 'Ir para o app'} tipo={faltam.length ? 'sec' : 'pri'} icone="arrow-right" onPress={() => irParaApp([], novos || !(nBases || nIngs) ? 'Produtos' : 'Início')} />
          : <Link texto="Fazer depois" onPress={() => setSair(true)} />,
      };
    }
    const itens = cardapio.itens || [];
    const sel = marcadosDoCardapio();
    const n = itens.length;
    const todos = sel.length === n;
    const alternar = (id) => setCardapio((c) => ({ ...c, marcados: { ...c.marcados, [id]: !c.marcados[id] } }));
    const marcarTodos = () => setCardapio((c) => ({ ...c, marcados: todos ? {} : Object.fromEntries(c.itens.map((it) => [it.id, true])) }));
    // C09: a pergunta respondida põe o item no grupo certo (e marcado).
    const responder = (id, tipo) => setCardapio((c) => ({ ...c, itens: responderDuvida(c.itens, id, tipo), marcados: { ...c.marcados, [id]: true } }));
    const perguntas = perguntasPendentes(itens);
    const semPergunta = itens.filter((it) => !perguntas.includes(it));
    const grupos = separarPorTipo(semPergunta);
    const qtd = separarPorTipo(sel.filter((it) => !perguntas.includes(it)));
    const linha = (it, i) => {
      const on = !!cardapio.marcados[it.id];
      const detalhe = [it.tamanho, it.tipo === 'produto' ? it.categoria : null].filter(Boolean).join(' · ');
      return (
        <Pressable
          key={it.id}
          onPress={() => alternar(it.id)}
          style={[s.item, i === 0 && { borderTopWidth: 0 }]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          accessibilityLabel={`${it.pedido}${it.tipo === 'produto' ? (it.preco ? `, ${reais(it.preco)}` : ', sem preço') : ''}`}
        >
          <View style={[s.marcar, on && s.marcarOn]}>{on ? <Icon name="check" size={14} color="#fff" /> : null}</View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.itemNome} numberOfLines={1}>{it.nome}</Text>
            {detalhe ? <Text style={s.itemSub} numberOfLines={1}>{detalhe}</Text> : null}
          </View>
          {it.tipo === 'produto' ? <Text style={[s.itemPreco, !it.preco && s.itemSemPreco]}>{it.preco ? reais(it.preco) : 'sem preço'}</Text> : null}
        </Pressable>
      );
    };
    const secao = (titulo, sub, lista) => (lista.length ? (
      <View style={{ marginTop: 16 }}>
        <Text style={s.secaoT}>{titulo}</Text>
        {sub ? <Text style={s.secaoD}>{sub}</Text> : null}
        <View style={[s.lista, { marginTop: 8 }]}>{lista.map(linha)}</View>
      </View>
    ) : null);
    const total = sel.length;
    const textoBotao = perguntas.length
      ? (perguntas.length === 1 ? 'Responda à pergunta acima' : `Responda às ${perguntas.length} perguntas acima`)
      : !(qtd.bases.length || qtd.ingredientes.length)
        ? (total === 1 ? 'Salvar 1 produto' : `Salvar ${total} produtos`)
        : (total === 1 ? 'Salvar 1 item' : `Salvar ${total} itens`);
    return {
      corpo: (
        <>
          <Pergunta
            titulo={n === 1 ? 'Encontrei 1 item no cardápio' : `Encontrei ${n} itens no cardápio`}
            sub={grupos.bases.length || grupos.ingredientes.length || perguntas.length
              ? 'Separei o que você vende, o que você faz para usar nos produtos e o que compra pronto, e é só desmarcar o que não quiser salvar.'
              : 'Marque os que você vende, e eles vão para Produtos com o preço de hoje.'}
          />
          {leituraSemPrecos(itens) ? (
            // Tour 12 (C05b): leitura sem NENHUM preço (a 1ª leitura do PDF da
            // Arena veio assim). Avisa em vez de seguir calado.
            <View style={s.aviso} accessibilityLiveRegion="polite">
              <Icon name="alert-triangle" size={16} color="#6b5208" duotone={false} />
              {/* Tour 17 (rodada 18): o texto daqui fica numa COLUNA; com
                  flex:1 (s.avisoTexto, feito para a linha) o aviso e o "Ler de
                  novo" esticavam até o rodapé e a lista e as perguntas sumiam.
                  Na coluna o texto não tem flex. */}
              <View style={s.avisoColuna}>
                <Text style={s.avisoTextoCol}>Não consegui ler os preços deste cardápio. Confira: você pode ler de novo ou pôr o preço de cada produto depois.</Text>
                {arqCardapioRef.current ? (
                  <Pressable onPress={() => enviarCardapio(arqCardapioRef.current)} accessibilityRole="button" hitSlop={8} style={s.avisoAcao}>
                    <Text style={[s.avisoTextoCol, { textDecorationLine: 'underline', fontFamily: fontFamily.semiBold }]}>Ler de novo</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}
          {perguntas.length ? (
            <View style={{ marginTop: 14, gap: 8 }}>
              {perguntas.map((it) => (
                <View key={it.id} style={s.duvida}>
                  <Text style={s.duvidaNome} numberOfLines={2}>{rotuloDaDuvida(it)}</Text>
                  <Text style={s.duvidaT}>{it.duvida}</Text>
                  <View style={[s.chips, { marginTop: 8 }]}>
                    {opcoesDaDuvida(it).map((o) => <ChipToque key={o.tipo} texto={o.rotulo} onPress={() => responder(it.id, o.tipo)} />)}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <View style={s.listaTopo}>
            <Text style={[s.dica, { flex: 1 }]}>{total} de {n} marcados</Text>
            <Pressable onPress={marcarTodos} style={s.listaAcao} accessibilityRole="button">
              <Text style={s.listaAcaoTexto}>{todos ? 'Desmarcar todos' : 'Marcar todos'}</Text>
            </Pressable>
          </View>
          {secao('Produtos que você vende', 'Vão para Produtos com o preço de hoje.', grupos.produtos)}
          {secao('Receitas que você faz', 'Vão para Receitas, para você montar depois e usar nos produtos.', grupos.bases)}
          {secao('Ingredientes que você compra pronto', 'Vão para Ingredientes, e o preço você coloca depois.', grupos.ingredientes)}
          <Link texto="Prefiro escrever o produto" onPress={() => { setErro(null); setCardapio(null); }} />
        </>
      ),
      rodape: <Botao texto={textoBotao} icone={perguntas.length ? null : 'check'} disabled={!!perguntas.length || !total} carregando={!!cardapio.salvando} onPress={salvarCardapio} />,
    };
  }

  function telaReceita() {
    const ings = estado.receita.ingredientes || [];
    const fonte = ui.fonte;
    const manual = fonte === 'manual';
    const titulo = ui.parecida ? 'Não achei a receita exata. Esta parecida serve?'
      : manual ? `Receita de ${estado.produto}`
      : fonte === 'nicho' || fonte === 'falhou' ? 'Comecei com o básico do seu ramo'
        : `Receita de ${estado.produto}`;
    const sub = ui.parecida ? `É a de ${String(ui.parecida).toLowerCase()}. Ajuste o que precisar.`
      : manual ? 'Toque em Outro ingrediente e coloque o que vai na receita inteira, com as quantidades, por exemplo 500 g de picanha.'
      : fonte === 'nicho' || fonte === 'falhou' ? 'Ajuste a lista do jeito que você faz, mudando as quantidades ou tirando o que não usa.'
        : 'Uma receita para começar. Mude as quantidades e tire o que você não usa.';
    const ajustando = !!edit?.ajustar;
    // Feedback 22/12/2026: o rendimento fica no topo desta tela (antes era a
    // tela seguinte). Segue direto para os preços com o rendimento mostrado
    // (o pelo tamanho acompanha as quantidades, se a pessoa não mexeu nele).
    const seguir = () => {
      const { receita, ok } = receitaParaSeguir(estado.receita, ui);
      if (!ok) return;
      irParaPrecos({ ...estado, receita });
    };
    const temQtd = ings.some((x) => Number(x.quantidade) > 0);
    const rendeTopo = blocoRende({ noTopo: true });
    return {
      corpo: (
        <>
          {rendeTopo.jsx}
          <View style={{ marginTop: 22 }}>
            <Text style={s.h2Receita} accessibilityRole="header">{titulo}</Text>
            {sub ? <Text style={[s.sub, { marginBottom: 12 }]}>{sub}</Text> : null}
          </View>
          {fonte === 'ia' ? <View style={s.selo}><Icon name="zap" size={12} color={VERDE} /><Text style={s.seloTexto}>Montada pela IA</Text></View> : null}
          <View style={s.lista}>
            {/* Tour 8 (A07): a contagem diz o que é (a embalagem é uma linha à parte). */}
            <Text style={s.listaTitulo}>{`Receita inteira · ${ings.length} ${ings.length === 1 ? 'ingrediente' : 'ingredientes'}${estado.receita.embalagem ? ' e a embalagem' : ''}`}</Text>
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
                <Pressable onPress={() => tirarIngrediente(i)} style={s.tirar} hitSlop={hitSlopPara(32, 34)} accessibilityRole="button" accessibilityLabel={`Tirar ${it.nome}`}>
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
                <Pressable onPress={() => setEstado((e) => ({ ...e, receita: { ...e.receita, embalagem: null } }))} style={s.tirar} hitSlop={hitSlopPara(32, 34)} accessibilityRole="button" accessibilityLabel="Tirar a embalagem">
                  <Icon name="x" size={18} color="#8a929c" />
                </Pressable>
              </View>
            ) : null}
            {outroIng !== null ? (
              <View style={s.outro}>
                <CampoOutro value={outroIng} onChangeText={setOutroIng} onSubmitEditing={porOutroIngrediente} autoFocus autoCapitalize="none" placeholder="Ex.: 100 g de coco ralado" placeholderTextColor={colors.placeholder} accessibilityLabel="Outro ingrediente com a quantidade" />
                <Pressable style={s.outroBtn} onPress={porOutroIngrediente} accessibilityRole="button"><Text style={s.outroBtnTexto} numberOfLines={1}>Adicionar</Text></Pressable>
                <Pressable style={s.outroFechar} hitSlop={hitSlopPara(32, 40)} onPress={() => setOutroIng(null)} accessibilityRole="button" accessibilityLabel="Fechar sem adicionar"><Icon name="x" size={16} color="#8a929c" /></Pressable>
              </View>
            ) : (
              <Pressable onPress={() => setOutroIng('')} style={s.mais} accessibilityRole="button">
                <Icon name="plus" size={18} color={VERDE} />
                <Text style={s.maisTexto}>Outro ingrediente</Text>
              </Pressable>
            )}
          </View>
          {msg ? <Text style={s.msg} accessibilityLiveRegion="polite">{msg}</Text> : null}
        </>
      ),
      // A pergunta fica colada aos botões (X12).
      rodape: ajustando ? (
        <View style={{ gap: 8 }}>
          <Text style={s.perguntaRodape}>Mude as quantidades, tire o que não usa ou adicione outro ingrediente</Text>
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
          <Pergunta titulo="Quanto você gasta para fazer uma receita inteira?" sub="Some tudo que vai na panela, e um valor aproximado já serve." />
          <CampoDinheiro valor={valor} onValor={(x) => setEdit({ custo: x })} label="Quanto gasta na receita inteira" autoFocus />
          {temSugeridos ? <Link texto="Voltar para a receita montada" onPress={() => irPara('receita', { ...estado, receita: { ...estado.receita, ingredientes: ui.sugeridos }, _ui: { ...ui, semReceita: false } })} /> : null}
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" disabled={!(Number(valor) > 0)} onPress={() => avancar({ receita: { ...estado.receita, ingredientes: [ingredienteDeCusto(estado.produto, valor)] } }, { semReceita: true })} />,
    };
  }

  /**
   * Pergunta do rendimento (contador + peso de cada porção + "Usar N" pelo
   * tamanho do pedido). Feedback 22/12/2026: vai no TOPO da tela da receita
   * (noTopo) e a lista vem logo abaixo; a tela própria (telaRende) fica para
   * quem digitou o custo da receita inteira e para retomadas antigas.
   */
  function blocoRende({ noTopo = false } = {}) {
    const rende = noTopo ? rendeDaReceita(estado.receita, ui) : rendeSeguro(estado.receita.rende);
    const setRende = (r) => setEstado((e) => ({ ...e, receita: { ...e.receita, rende: rendeSeguro(r) }, _ui: { ...(e._ui || {}), rendeManual: true } }));
    const peso = pesoDaPorcao(estado.receita, rende);
    const pedida = ui.porcaoPedido;
    // Rendimento pelo tamanho do pedido: já é o valor inicial; só sugere de novo se a pessoa mudou bastante.
    const peloTamanho = ui.semReceita ? null : rendePeloTamanho(estado.receita, pedida);
    const noTamanho = peloTamanho != null && Math.abs(peloTamanho - rende) / rende <= 0.15;
    const sugestao = peloTamanho != null && !noTamanho ? peloTamanho : null;
    return {
      rende,
      jsx: (
        <>
          <Pergunta titulo={noTopo ? 'Quantos essa receita rende?' : 'Quanto a receita rende?'} sub={perguntaDoRende(porcoes)} />
          <View style={s.contador}>
            <Pressable style={s.contadorBtn} onPress={() => setRende(rende - 1)} accessibilityRole="button" accessibilityLabel="Menos um"><Text style={s.contadorSinal}>−</Text></Pressable>
            <View style={{ alignItems: 'center', minWidth: 96 }}>
              <CampoNumero style={s.contadorNum} valor={rende} fmt={(v) => String(v || '')} ler={lerQtd} onValor={(x) => { if (x >= 1) setRende(x); }} accessibilityLabel={`Quanto a receita rende, em ${porcoes}`} />
              <Text style={s.contadorUn}>{rende === 1 ? porcao : porcoes}</Text>
            </View>
            <Pressable style={s.contadorBtn} onPress={() => setRende(rende + 1)} accessibilityRole="button" accessibilityLabel="Mais um"><Text style={s.contadorSinal}>+</Text></Pressable>
          </View>
          {peso && !ui.semReceita ? (
            <Text style={s.peso}>Cada {porcao} fica com uns {String(peso.valor).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} {peso.unidade}{noTamanho ? ', o tamanho que você disse.' : '.'}</Text>
          ) : null}
          {sugestao ? (
            <View style={{ alignItems: 'center', marginTop: 12, gap: 8 }}>
              <Text style={s.dica}>Você disse {pedida.valor} {pedida.unidade}. Nesse tamanho, rende uns {sugestao}.</Text>
              <ChipToque texto={`Usar ${sugestao}`} onPress={() => setRende(sugestao)} />
            </View>
          ) : null}
        </>
      ),
    };
  }

  function telaRende() {
    const { rende, jsx } = blocoRende();
    return {
      corpo: jsx,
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
    try { scrollRef.current?.scrollTo?.({ y: 0, animated: false }); } catch (_) {}
  }

  function telaPrecos() {
    // #3: sem embalagem (e sem a que foi tirada) o cartão dela some, em vez de deixar a tela vazia.
    const cartoes = (ui.cartoes || cartoesDePreco(estado.receita)).filter((x) => x.tipo !== 'embalagem' || !!estado.receita?.embalagem);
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

    function gravarEdicao({ conferido = false } = {}) {
      if (!(Number(ed.preco) > 0) || !(Number(ed.qtd) > 0)) return;
      // Tour 19 (rodada 20): preço muito acima do normal pergunta antes ("R$ 1.500,00 o kg? Confere?").
      if (!emb && !conferido) {
        const pergunta = confirmarPrecoAlto({ porKg: porKgEd, unidade: unBase, medio: item.medio });
        if (pergunta) { setEdit({ ...ed, conferirAlto: pergunta }); return; }
      }
      let e;
      if (emb) {
        e = { ...estado, receita: { ...estado.receita, embalagem: { ...item, preco: Number(ed.preco), quantidade: Number(ed.qtd), fonte: 'usuario' } } };
      } else {
        // Tour 20 (rodada 21): preço alto confirmado ("Sim, é isso") fica marcado; o exemplo do campo só usa preço conferido.
        const novo = { ...item, precoCompra: Number(ed.preco), qtdCompra: Number(ed.qtd), unidadeCompra: ed.un, fonte: 'usuario', precoAltoConferido: !!conferido };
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
        <View style={s.cartaoIconePeq}><Icon name={emb ? 'package' : 'shopping-bag'} size={18} color={VERDE} duotone /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {emb && edit?.nomeEmb !== undefined ? (
            <TextInput style={s.nomeEmbInput} value={edit.nomeEmb} onChangeText={(t) => setEdit({ nomeEmb: t })} autoFocus placeholder="Ex.: caixinha, saquinho" placeholderTextColor={colors.placeholder} onSubmitEditing={() => { if (edit.nomeEmb.trim()) mudarEmbalagem({ nome: edit.nomeEmb.trim(), contaId: null }); setEdit(null); }} accessibilityLabel="Nome da embalagem" />
          ) : <Text style={s.cartaoNomePeq} numberOfLines={2}>{item.nome}</Text>}
          {!emb ? <Text style={s.cartaoUso}>{idx + 1} de {nIng}{peso > 0 ? ` · ${Math.round(peso * 100)}% no custo da receita` : ''}</Text> : null}
        </View>
        {emb ? (
          edit?.nomeEmb !== undefined
            ? <Pressable onPress={() => { if (edit.nomeEmb.trim()) mudarEmbalagem({ nome: edit.nomeEmb.trim(), contaId: null }); setEdit(null); }} style={s.trocar} accessibilityRole="button"><Text style={s.trocarTexto}>OK</Text></Pressable>
            : <Pressable onPress={() => setEdit({ nomeEmb: item.nome })} style={s.trocar} accessibilityRole="button" accessibilityLabel="Trocar o nome da embalagem"><Text style={s.trocarTexto}>Trocar nome</Text></Pressable>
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
            titulo={emb ? 'E a embalagem?' : `Quanto você paga nos ingredientes de ${produto}?`}
            sub={emb ? `Forminha, caixinha ou saquinho que vai com cada ${porcao}.` : 'Começamos pelos ingredientes que mais impactam o custo da receita; os outros já estão com o preço médio do mercado.'}
          />
          <View style={s.cartaoPeq}>
            {cabeca}
            {linhaQtd}
            {!editando ? (
              <View style={[s.cartaoLinha, { alignItems: 'flex-start' }]}>
                <Text style={[s.cartaoLinhaT, { marginTop: 10 }]}>Você paga</Text>
                <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
                  {/* Feedback 22/12/2026: a caixa do preço é tocável. Abre o campo já
                      com o preço mostrado (selecionado: digitar troca) e o teclado. */}
                  <Pressable
                    onPress={() => setEdit(edicaoDoPrecoMostrado({ emb, precoAtual, qtdPacote, opcoesUn }))}
                    style={({ pressed }) => [s.caixaPreco, pressed && { borderColor: VERDE }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Mudar quanto você paga em ${item.nome}: ${formatCurrency(precoAtual)}`}
                    accessibilityHint="Abre o campo do preço com o teclado"
                  >
                    <Text style={s.precoMedio}>{formatCurrency(precoAtual)}</Text>
                    <Text style={[s.precoMedioQ, { flexShrink: 1 }]}>{emb ? (qtdPacote > 1 ? `o pacote com ${fmtNum(qtdPacote)}` : 'cada uma') : `o ${rotuloCompra(item.unidade)}`}</Text>
                    <Icon name="edit-2" size={15} color={VERDE} />
                  </Pressable>
                  <View style={s.seloAm}><Text style={s.seloAmTexto}>{emb && qtdPacote > 1 ? `${fmtReais2(cadaEmb)} cada · ${selo.toLowerCase()}` : selo}</Text></View>
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 14, gap: 10 }}>
                <Text style={s.rotuloCampo}>{emb ? 'Quanto você paga no pacote?' : `Quanto você paga e em que quantidade de ${String(item.nome || '').toLowerCase()}`}</Text>
                {/* A09: tudo numa linha só (o chip "g" quebrava sozinho); o campo do R$ encolhe. */}
                <View style={[s.porLinha, { flexWrap: 'nowrap', gap: 6 }]}>
                  {/* Tour 6 (A09/A09b): o campo do R$ ocupa o espaço que sobra na linha
                      (antes encolhia até o mínimo e o "18,99" vazava sobre o "por"). */}
                  <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
                    <CampoDinheiro encolhe campoRef={precoCartaoRef} valor={ed.preco} onValor={(x) => setEdit({ ...ed, preco: x, conferirAlto: null })} label={`Preço de ${item.nome}`} autoFocus={!semPreco} selecionarTudo={!!ed.selecionar} />
                  </View>
                  <Text style={s.porTexto}>{emb ? 'com' : 'por'}</Text>
                  <CampoNumero style={[s.porInput, s.porInputBaixo]} valor={ed.qtd} ler={lerQtd} onValor={(x) => setEdit({ ...ed, qtd: x, conferirAlto: null })} accessibilityLabel="Quantidade que vem nesse preço" />
                  {opcoesUn.length > 1 ? opcoesUn.map((u) => (
                    <Pressable key={u} onPress={() => setEdit({ ...ed, un: u, conferirAlto: null })} style={[s.unChip, s.unChipPeq, ed.un === u && s.unChipOn]} accessibilityRole="button" accessibilityState={{ selected: ed.un === u }}>
                      <Text style={[s.unChipTexto, { fontSize: 12 }, ed.un === u && { color: '#fff' }]}>{u}</Text>
                    </Pressable>
                  )) : <Text style={s.porTexto}>{Number(ed.qtd) === 1 ? 'unidade' : 'unidades'}</Text>}
                </View>
                {ed.conferirAlto ? (
                  <View style={s.conferirAlto} accessibilityLiveRegion="polite">
                    <Text style={s.conferirAltoTexto}>{ed.conferirAlto}</Text>
                    <View style={s.botoesLado}>
                      <View style={{ flex: 1 }}><Botao texto="Corrigir" tipo="sec" onPress={() => { setEdit({ ...ed, conferirAlto: null }); setTimeout(() => { try { precoCartaoRef.current?.focus?.(); } catch (_) {} }, 50); }} /></View>
                      <View style={{ flex: 1 }}><Botao texto="Sim, é isso" onPress={() => gravarEdicao({ conferido: true })} /></View>
                    </View>
                  </View>
                ) : null}
                {!ed.conferirAlto && fora ? <Aviso texto={`Bem longe da média (${formatCurrency(item.medio)} ${emb || unBase === 'un' ? 'a unidade' : `o ${rotuloCompra(unBase)}`}). Confira o preço e a quantidade.`} /> : null}
                {semPreco && !emb ? <Text style={s.dica}>Sem preço, ele fica fora do custo por enquanto.</Text> : null}
                {!emb ? <Text style={s.dica}>{exemploPrecoPago(item.nome, unBase, precoParaExemplo({ precoAtual, unidade: unBase, medio: item.medio, conferido: !!item.precoAltoConferido }))}</Text> : null}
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
                  <Pressable onPress={() => setEstado((e) => ({ ...e, receita: { ...e.receita, outrasEmbalagens: outras.filter((_, j) => j !== i) } }))} style={s.tirar} hitSlop={hitSlopPara(32, 34)} accessibilityRole="button" accessibilityLabel={`Tirar ${o.nome}`}>
                    <Icon name="x" size={18} color="#8a929c" />
                  </Pressable>
                </View>
              ))}
              {edit?.outraEmb ? (
                <View style={s.outraEmbForm}>
                  <CampoOutro value={edit.outraEmb.nome || ''} onChangeText={(t) => setEdit({ outraEmb: { ...edit.outraEmb, nome: t } })} autoFocus placeholder="Ex.: caixinha, saquinho, etiqueta" placeholderTextColor={colors.placeholder} accessibilityLabel="Nome da outra embalagem" />
                  <View style={s.porLinha}>
                    <View>
                      <CampoDinheiro valor={edit.outraEmb.preco ?? null} onValor={(x) => setEdit({ outraEmb: { ...edit.outraEmb, preco: x } })} label="Preço do pacote" />
                    </View>
                    <Text style={s.porTexto}>com</Text>
                    <CampoNumero style={s.porInput} valor={edit.outraEmb.qtd ?? 1} ler={lerQtd} onValor={(x) => setEdit({ outraEmb: { ...edit.outraEmb, qtd: x } })} accessibilityLabel="Quantas vêm no pacote" />
                    <Text style={s.porTexto}>unidades</Text>
                  </View>
                  <View style={s.botoesLado}>
                    <View style={{ flex: 1 }}><Botao texto="Cancelar" tipo="sec" onPress={() => setEdit(null)} /></View>
                    <View style={{ flex: 1 }}><Botao texto="Adicionar" icone="plus" disabled={!(String(edit.outraEmb.nome || '').trim() && Number(edit.outraEmb.preco) > 0 && Number(edit.outraEmb.qtd ?? 1) > 0)} onPress={() => porOutraEmbalagem()} /></View>
                  </View>
                </View>
              ) : !editando ? (
                <Pressable onPress={() => setEdit({ outraEmb: { nome: '', preco: null, qtd: 1 } })} style={s.maisSolto} accessibilityRole="button" accessibilityLabel="Outra embalagem: caixinha, saquinho, etiqueta">
                  <Icon name="plus" size={16} color={VERDE} />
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
        <View style={{ gap: 8 }}>
          {/* A12: no ingrediente os dois ficam lado a lado (menos altura). */}
          {emb ? <Botao quebra texto="Pago isso mesmo" icone="check" onPress={() => confirmarCartao()} /> : (
            <View style={s.botoesLado}>
              <View style={{ flex: 1 }}><Botao quebra texto="Pago outro valor" tipo="sec" onPress={() => setEdit({ preco: null, qtd: 1, un: opcoesUn[0] })} /></View>
              <View style={{ flex: 1 }}><Botao quebra texto="Pago isso mesmo" icone="check" onPress={() => confirmarCartao()} /></View>
            </View>
          )}
          {emb ? (
            <View style={s.botoesLado}>
              <View style={{ flex: 1 }}><Botao quebra texto="Pago outro valor" tipo="sec" onPress={() => setEdit({ preco: null, qtd: qtdPacote, un: 'un' })} /></View>
              <View style={{ flex: 1 }}><Botao quebra texto="Não uso" tipo="sec" onPress={() => confirmarCartao({ ...estado, receita: { ...estado.receita, embalagem: null }, _ui: { ...ui, embalagemTirada: item } })} /></View>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={s.botoesLado}>
          <View style={{ flex: 1 }}><Botao quebra texto="Confirmar" icone="check" disabled={!(Number(ed.preco) > 0 && Number(ed.qtd) > 0)} onPress={gravarEdicao} /></View>
          {semPreco ? <View style={{ flex: 1 }}><Botao quebra texto={emb ? 'Não uso' : 'Não sei agora'} tipo="sec" onPress={() => confirmarCartao(emb ? { ...estado, receita: { ...estado.receita, embalagem: null }, _ui: { ...ui, embalagemTirada: item } } : undefined)} /></View>
            : <View style={{ flex: 1 }}><Botao quebra texto={ed.selecionar ? 'Cancelar' : 'Preço médio'} tipo="sec" onPress={() => setEdit(null)} /></View>}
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
    const un = porcao === 'unidade' ? nomeMinusculo(estado.produto || 'unidade') : porcao;
    // A15 (r6): mini-resumo da receita entre o título e o cartão (a tela ficava vazia).
    const rende = Math.max(1, Math.round(Number(estado.receita?.rende) || 1));
    const peso = ui.semReceita ? null : pesoDaPorcao(estado.receita, rende);
    const nIngs = (estado.receita?.ingredientes || []).length;
    const resumo = [
      `Rende ${rende} ${rende === 1 ? porcao : porcoes}${peso ? ` de ${peso.valor} ${peso.unidade}` : ''}`,
      !ui.semReceita && nIngs > 0 ? `${nIngs} ${nIngs === 1 ? 'ingrediente' : 'ingredientes'}` : null,
    ].filter(Boolean).join(' · ');
    return {
      corpo: (
        <View style={{ alignItems: 'center' }}>
          <View style={s.festaIcone}><Icon name="check-circle" size={22} color="#fff" duotone={false} /></View>
          <Text style={[s.h1, { textAlign: 'center' }]}>Receita pronta</Text>
          <View style={s.festaResumo}>
            <Icon name="chef-hat" size={16} color={VERDE} duotone={false} />
            <Text style={s.festaResumoTexto}>{resumo}</Text>
          </View>
          <View style={s.festaCartao}>
            <Text style={s.festaRotulo}>Cada {un} custa</Text>
            <Text style={s.festaValor}>{formatCurrency(cu)}</Text>
            <Text style={s.festaRotulo}>{/* Tour v6 (055): o nome da embalagem no meio da frase ficava estranho. */}
            {nomeEmb ? 'com ingredientes e embalagem' : 'com ingredientes'}</Text>
          </View>
          <View style={s.festaSelo}><Icon name="star" size={14} color="#a17d12" weight="fill" /><Text style={s.festaSeloTexto}>Parte 1 de 3 feita</Text></View>
        </View>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" onPress={() => avancar()} />,
    };
  }

  /** A39: antes da parte 2, por que vamos perguntar salário, contas, vendas e taxas. */
  function telaPorqueCustos() {
    const itens = [
      { i: 'user', t: 'Seu salário', d: 'O que você quer receber todo mês pelo seu trabalho.' },
      { i: 'home', t: 'As contas do mês', d: 'Luz, gás, aluguel e o que mais o negócio paga, mesmo sem vender nada.' },
      { i: 'credit-card', t: 'Vendas e taxas', d: 'Quanto você vende e o que a maquininha e o imposto levam de cada venda.' },
    ];
    return {
      corpo: (
        <>
          <Pergunta titulo="Agora, o que vai além da receita" sub="O preço precisa pagar o seu salário e as contas do mês, não só os ingredientes. Se o preço não cobre seu trabalho e as contas, você trabalha e o dinheiro some." />
          <View style={{ gap: 10 }}>
            {itens.map((x) => (
              <View key={x.t} style={s.passoInicio}>
                <View style={s.passoInicioIcone}><Icon name={x.i} size={18} color={VERDE} duotone /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.passoInicioT}>{x.t}</Text>
                  <Text style={s.passoInicioD}>{x.d}</Text>
                </View>
              </View>
            ))}
          </View>
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" onPress={() => { setEstado((e) => ({ ...e, _ui: { ...(e._ui || {}), viuPorqueCustos: true } })); try { scrollRef.current?.scrollTo?.({ y: 0, animated: false }); } catch (_) {} }} />,
    };
  }

  function telaSalario() {
    if (modo === 'completo' && !ui.viuPorqueCustos && estado.salario == null) return telaPorqueCustos();
    return telaOpcoes({
      titulo: 'Quanto você quer receber por mês com o negócio?',
      sub: 'O valor que você quer ganhar no fim do mês pelo seu trabalho, além de pagar as contas.',
      opcoes: padroes.salarioOpcoes,
      atual: estado.salario,
      seu: Number(atual?.salario) > 0 ? atual.salario : null,
      rotulo: fmtReais,
      subRotulo: (v) => (v === SALARIO_MINIMO ? `Um salário mínimo (${SALARIO_MINIMO_ANO})` : null),
      onEscolher: (v, direto) => (direto ? avancar({ salario: v }) : escolherEAvancar({ salario: v })),
      outro: { campo: (v, set) => <CampoDinheiro valor={v} onValor={set} label="Quanto quer receber por mês" autoFocus sufixo="por mês" />, valido: (v) => Number(v) > 0, converter: Number },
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
          <Pergunta titulo="Onde você produz?" sub="Isso muda como entram o aluguel e as contas de casa no preço." />
          <View style={s.grade}>
            {op('casa', 'Em casa', 'Uso a cozinha de casa', 'home')}
            {op('espaco', 'Numa cozinha do negócio', 'Cozinha alugada ou própria, só para produzir', 'storefront')}
            {op('ponto', 'Num ponto de venda', 'Loja, quiosque ou ponto próprio, onde também vendo', 'shopping-bag')}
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
    const temSeu = !combinada && seuConta != null && Number.isFinite(Number(seuConta)) && Number(seuConta) > 0;
    const respondido = Number(estado.contas?.aluguel) > 0 ? Number(estado.contas.aluguel) : null;
    const valor = edit?.conta !== undefined ? edit.conta : (respondido ?? (temSeu ? Number(seuConta) : null));
    const sub = estado.local === 'ambos' ? 'Do ponto ou da cozinha que você aluga, sem contar a sua casa.'
      : estado.local === 'ponto' ? 'Do ponto de venda, da loja ou do quiosque.'
        : 'Do ponto ou da cozinha do negócio.';
    return {
      corpo: (
        <>
          <Pergunta titulo={conta.pergunta} sub={sub} />
          {combinada ? (
            <View style={[s.infoCartao, { marginBottom: 12 }]}>
              <Icon name="info" size={16} color={VERDE} duotone={false} />
              <Text style={s.infoCartaoTexto}>{combinada.descricao ? `O aluguel já está na sua conta '${combinada.descricao}' (${fmtReais(combinada.valor)}), então aqui fica zero.` : 'O aluguel já está numa conta junta com outra, então aqui fica zero.'}</Text>
            </View>
          ) : null}
          {!combinada ? (
            <View style={s.cartaoPeq}>
              <Text style={[s.cartaoLinhaT, { marginBottom: 8 }]}>Quanto você paga por mês?</Text>
              <CampoDinheiro valor={valor} onValor={(x) => setEdit({ conta: x })} label={`Quanto paga de ${conta.titulo}`} sufixo="por mês" />
              {temSeu ? <View style={s.seloAm}><Text style={s.seloAmTexto}>Seu valor atual</Text></View> : null}
            </View>
          ) : null}
        </>
      ),
      rodape: (
        <View style={{ gap: 4 }}>
          {combinada
            ? <Botao texto="Continuar" icone="arrow-right" onPress={() => responderAluguel(0)} />
            : <Botao texto="Continuar" icone="arrow-right" disabled={!(Number(valor) > 0)} onPress={() => responderAluguel(valor)} />}
          {!combinada ? <Link texto="Não pago aluguel" onPress={() => responderAluguel(0)} /> : null}
        </View>
      ),
    };
  }

  /**
   * Contas do mês (rodada 4, A46/A53): luz, água, gás e internet + as contas
   * comuns de alimentação (contador, ajudante...), todas zeradas; a pessoa
   * preenche só as que tem e pode adicionar outra (nome + valor).
   */
  function telaContas() {
    const contas = contasPreenchidas(estado.contas, {}, atual);
    const extras = extrasPreenchidos(estado.contasExtras);
    const total = totalDasContas(contas, CONTAS_DO_MES.map((c) => c.chave)) + totalExtras(extras);
    const emCasa = estado.local === 'casa' || estado.local === 'ambos';
    const DICA_CASA = {
      energia: 'Só a parte do forno, da geladeira e do freezer da produção',
      agua: 'Só a que vai na produção e na limpeza',
      gas: 'Só o que usa para produzir, por exemplo um terço do botijão',
      internet: 'A parte que você usa para vender e atender',
    };
    const mudarExtra = (descricao, valor) => setEstado((e) => {
      const lista = extrasPreenchidos(e.contasExtras).map((x) => (normTexto(x.descricao) === normTexto(descricao) ? { ...x, valor: Math.max(0, Number(valor) || 0) } : x));
      return { ...e, contasExtras: lista.map(({ descricao: d, valor: v }) => ({ descricao: d, valor: v })) };
    });
    const tirarExtra = (descricao) => setEstado((e) => ({ ...e, contasExtras: (e.contasExtras || []).filter((x) => normTexto(x.descricao) !== normTexto(descricao)) }));
    const nova = edit?.novaConta || null;
    const adicionarNova = () => {
      const nome = String(nova?.nome || '').trim().slice(0, 60);
      if (!nome) return;
      // Nome de uma conta que já está na lista (ex.: "Luz" é a Energia): avisa em vez de duplicar.
      const cat = categoriaFixa(nome);
      const repetida = extras.some((x) => normTexto(x.descricao) === normTexto(nome));
      if (cat || contasDaLinha(nome).length > 0 || repetida) {
        const qual = cat === 'das' ? 'O DAS do MEI entra na próxima pergunta, do imposto' : cat === 'salario' ? 'O seu salário já entrou na pergunta do salário' : 'Essa conta já está na lista, é só preencher o valor nela';
        setMsg(`${qual}.`);
        return;
      }
      setEstado((e) => ({ ...e, contasExtras: [...extrasPreenchidos(e.contasExtras).map(({ descricao: d, valor: v }) => ({ descricao: d, valor: v })), { descricao: nome, valor: Math.max(0, Number(nova?.valor) || 0) }] }));
      setEdit(null);
      setMsg(null);
    };
    const linha = ({ chave, titulo, nota, valor, onValor, onTirar, i }) => (
      <View key={chave} style={[s.conta, i === 0 && { borderTopWidth: 0 }]}>
        <View style={s.contaLinha}>
          {/* A25b (r6): descrição em 2 linhas; tocar abre o texto inteiro. */}
          <Pressable
            style={{ flex: 1, minWidth: 0 }}
            disabled={!nota}
            onPress={() => setContaAberta((c) => (c === chave ? null : chave))}
            accessibilityRole={nota ? 'button' : undefined}
            accessibilityLabel={nota ? `${titulo}. ${nota}` : titulo}
            accessibilityState={nota ? { expanded: contaAberta === chave } : undefined}
          >
            <Text style={s.contaNome} numberOfLines={2}>{titulo}</Text>
            {nota ? <Text style={s.contaNota} numberOfLines={contaAberta === chave ? undefined : 2}>{nota}</Text> : null}
          </Pressable>
          <CampoConta valor={valor} onValor={onValor} titulo={titulo} />
          {onTirar ? (
            <Pressable onPress={onTirar} style={s.contaTirar} hitSlop={hitSlopPara(28, 40)} accessibilityRole="button" accessibilityLabel={`Tirar ${titulo}`}><Icon name="x" size={14} color="#8a929c" /></Pressable>
          ) : null}
        </View>
      </View>
    );
    return {
      corpo: (
        <>
          <Pergunta
            titulo="Suas contas do mês"
            sub={emCasa
              ? 'Preencha só as contas que você tem e, quando a conta é da sua casa, coloque só a parte gasta com a produção, como um terço do gás.'
              : 'Preencha só as contas que o negócio tem, e o que ficar em branco não entra no preço.'}
          />
          <View style={s.lista}>
            {CONTAS_DO_MES.map((conta, i) => {
              const combinada = contaCombinada(atual, conta.chave);
              const seu = atual?.contas?.[conta.chave];
              const nota = combinada
                ? (combinada.descricao ? `Já está na sua conta '${combinada.descricao}'` : 'Já está numa conta junta com outra')
                : seu != null && Number(seu) > 0 ? 'Seu valor atual' : emCasa ? DICA_CASA[conta.chave] : conta.dica;
              return linha({ chave: conta.chave, titulo: conta.titulo, nota, valor: contas[conta.chave], onValor: (x) => mudarConta(conta.chave, x), i });
            })}
            {extras.map((x) => {
              const sug = CONTAS_SUGERIDAS.find((c) => c.descricao === x.descricao);
              return linha({
                chave: `x-${x.descricao}`,
                titulo: x.descricao,
                nota: sug ? sug.dica : null,
                valor: x.valor,
                onValor: (v) => mudarExtra(x.descricao, v),
                onTirar: x.sugerida ? null : () => tirarExtra(x.descricao),
                i: 1,
              });
            })}
            {nova ? (
              <View style={[s.conta, { gap: 8 }]}>
                <CampoOutro value={nova.nome || ''} onChangeText={(t) => setEdit({ novaConta: { ...nova, nome: t } })} autoFocus placeholder="Nome da conta, ex.: aluguel da máquina" placeholderTextColor={colors.placeholder} accessibilityLabel="Nome da outra conta" />
                <View style={s.porLinha}>
                  <View>
                    <CampoDinheiro valor={nova.valor ?? null} onValor={(v) => setEdit({ novaConta: { ...nova, valor: v } })} label="Valor por mês da outra conta" sufixo="por mês" />
                  </View>
                </View>
                <View style={s.botoesLado}>
                  <View style={{ flex: 1 }}><Botao texto="Cancelar" tipo="sec" onPress={() => { setEdit(null); setMsg(null); }} /></View>
                  <View style={{ flex: 1 }}><Botao texto="Adicionar" icone="plus" disabled={!String(nova.nome || '').trim()} onPress={adicionarNova} /></View>
                </View>
              </View>
            ) : (
              <Pressable onPress={() => setEdit({ novaConta: { nome: '', valor: null } })} style={s.mais} accessibilityRole="button">
                <Icon name="plus" size={16} color={VERDE} />
                <Text style={s.maisTexto}>Adicionar outra conta</Text>
              </Pressable>
            )}
          </View>
          {msg ? <Text style={s.msg} accessibilityLiveRegion="polite">{msg}</Text> : null}
          <View style={s.contaTotal}>
            <Text style={s.contaTotalT}>Total por mês</Text>
            <Text style={s.contaTotalV}>{fmtReais2(total)}</Text>
          </View>
        </>
      ),
      // Regra da rodada 5: sem nenhuma conta preenchida, o botão pede a resposta explícita.
      rodape: nova ? null : total > 0
        ? <Botao texto="Continuar" icone="arrow-right" onPress={responderContas} />
        : <Botao texto="Não tenho nenhuma dessas contas" tipo="sec" onPress={responderContas} />,
    };
  }

  /** Como você paga imposto? (X40–X42) MEI → DAS; empresa → % sobre as vendas; sem CNPJ → nada. */
  function telaMei() {
    const seuMei = atual ? (atual.mei ? 'mei' : Number(atual.impostoPerc) > 0 ? 'empresa' : atual.partes?.regime || null) : null;
    const cnpj = edit?.cnpj || ui.cnpj || seuMei || null;
    const das = edit?.das !== undefined ? edit.das : (estado.das || (Number(atual?.das) > 0 ? atual.das : padroes.das));
    const seuPerc = Number(atual?.impostoPerc) > 0 ? Number(atual.impostoPerc) : null;
    // A37/A40: nada de % automático; só o que a pessoa escolheu (ou o que a conta já tinha).
    const percAtual = edit?.perc !== undefined ? edit.perc : (Number(estado.impostoPerc) > 0 ? estado.impostoPerc : seuPerc ?? null);
    const emOutro = edit?.outroPerc !== undefined;
    const base = [0.04, 0.06, 0.08, 0.1];
    const opcoes = seuPerc != null && !base.some((x) => Math.abs(x - seuPerc) < 1e-9) ? [...base, seuPerc].sort((a, b) => a - b) : base;
    const ehOpcao = percAtual == null || opcoes.some((o) => Math.abs(o - percAtual) < 1e-9);
    const percOutro = emOutro ? (Number(edit.outroPerc) >= 0 && edit.outroPerc != null ? Number(edit.outroPerc) / 100 : null) : null;
    // "Tenho empresa" abre a tela própria da porcentagem (em vez de aparecer lá embaixo).
    const escolher = (k) => setEdit({ cnpj: k, das, perc: percAtual, telaEmpresa: k === 'empresa' });
    const op = (k, titulo, subtitulo, icone) => (
      <CartaoEscolha titulo={titulo} subtitulo={subtitulo} destaque={seuMei === k ? 'Seu valor atual' : null} icone={icone} selecionado={cnpj === k} onPress={() => escolher(k)} />
    );
    // Tour v5: a última escolha vale e limpa a do outro regime (respostaDoImposto).
    const seguir = (k, extra) => {
      const r = respostaDoImposto(k, { das, perc: extra?.perc, contaEraMei: !!atual?.mei });
      if (r) avancar(r.patch, r.ui);
    };
    let rodape = null;
    if (cnpj === 'mei') rodape = <Botao texto="Continuar" icone="arrow-right" disabled={!impostoPodeSeguir('mei', { das })} onPress={() => seguir('mei')} />;
    else if (cnpj === 'empresa') {
      const perc = emOutro ? percOutro : percAtual;
      rodape = <Botao texto="Continuar" icone="arrow-right" disabled={!impostoPodeSeguir('empresa', { perc })} onPress={() => seguir('empresa', { perc })} />;
      if (!edit?.telaEmpresa) rodape = <Botao texto="Continuar" icone="arrow-right" onPress={() => setEdit({ cnpj: 'empresa', das, perc: percAtual, telaEmpresa: true })} />;
    } else if (cnpj === 'nenhum') rodape = <Botao texto="Continuar" icone="arrow-right" onPress={() => seguir('nenhum')} />;
    if (cnpj === 'empresa' && edit?.telaEmpresa) {
      return {
        corpo: (
          <>
            <Pergunta titulo="Quanto de imposto você paga sobre as vendas?" sub="É a porcentagem que sai de cada venda. No Simples Nacional, alimentação costuma ficar perto de 6%, e o seu contador sabe o número certo." />
            <View style={s.chips}>
              {opcoes.map((o) => <ChipToque key={o} texto={fmtPerc(o)} ativo={!emOutro && percAtual != null && Math.abs(o - percAtual) < 1e-9} onPress={() => setEdit({ cnpj: 'empresa', telaEmpresa: true, das, perc: o })} />)}
              <ChipToque texto="Outro" ativo={emOutro || !ehOpcao} onPress={() => setEdit({ cnpj: 'empresa', telaEmpresa: true, das, perc: percAtual, outroPerc: !ehOpcao ? Math.round(percAtual * 1000) / 10 : null })} />
            </View>
            {emOutro ? (
              <View style={[s.campoDin, { marginTop: 12 }]}>
                <CampoNumero valor={edit.outroPerc} onValor={(x) => setEdit({ ...edit, outroPerc: x })} style={[s.campoDinInput, { width: 64 }]} placeholder="6" accessibilityLabel="Imposto em porcentagem" autoFocus />
                <Text style={s.campoDinRS}>%</Text>
              </View>
            ) : null}
            {/* Tour v5: as outras opções (MEI, sem CNPJ) ficavam escondidas; um
                toque onde estava "Sou MEI" caía no chip de 10%. */}
            <Pressable onPress={() => setEdit({ cnpj: 'empresa', das, perc: percAtual, telaEmpresa: false })} accessibilityRole="button" hitSlop={8} style={{ marginTop: 22, alignSelf: 'flex-start' }}>
              <Text style={s.linkTexto}>Sou MEI ou ainda não tenho CNPJ</Text>
            </Pressable>
          </>
        ),
        rodape,
      };
    }
    return {
      corpo: (
        <>
          <Pergunta titulo="Como você paga imposto?" sub="Quem é MEI paga um valor fixo por mês, quem tem empresa paga uma parte de cada venda e quem ainda não tem CNPJ fica sem imposto por enquanto." />
          <View style={s.grade}>
            {op('mei', 'Sou MEI', 'Pago o DAS, um valor fixo todo mês', 'briefcase')}
            {op('empresa', 'Tenho empresa, mas não sou MEI', 'Pago uma porcentagem de cada venda', 'file-text')}
            {op('nenhum', 'Ainda não tenho CNPJ', 'Vendo como pessoa física', 'user')}
          </View>
          {cnpj === 'mei' ? (
            <View style={{ marginTop: 18, gap: 8 }}>
              <Text style={[s.rotuloPeq, { marginTop: 0 }]}>Seu DAS por mês</Text>
              <CampoDinheiro valor={das} onValor={(x) => setEdit({ cnpj: 'mei', das: x, perc: percAtual })} label="Valor do DAS por mês" sufixo="por mês" />
              <Text style={s.dica}>O valor de {SALARIO_MINIMO_ANO} já vem preenchido e entra no preço junto com as contas do mês.</Text>
            </View>
          ) : null}
          {cnpj === 'nenhum' ? (
            <View style={[s.infoCartao, { marginTop: 18 }]}>
              <Icon name="info" size={18} color={VERDE} duotone={false} />
              <Text style={s.infoCartaoTexto}>Por enquanto o preço fica sem imposto, e quando você abrir o MEI é só mudar no Financeiro que os preços se atualizam.</Text>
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
      // Tour 6 (A35): antes era o R$ do preço parcial (R$ 1,06, sem taxas,
      // perdas e lucro), diferente do "Ver a conta" (R$ 2,00). Sem o lucro
      // respondido o R$ final ainda não existe: mostra a fatia em %, que é a
      // mesma do fim (61%). Com tudo respondido (voltou para mudar), o R$
      // sai da mesma pilha do resultado.
      const px = pilhaDoPreco({ ...estado, faturamento: fatEx });
      const tudoRespondido = estado.lucro != null && !px.camadas.some((c) => c.pendente);
      const sc = px.camadas.filter((c) => (c.chave === 'salario' || c.chave === 'contas') && !c.pendente).reduce((a, c) => a + c.valor, 0);
      const pc = Math.round((Number(px.percentuais?.fixas) || 0) * 100);
      if (!px.bloqueado && tudoRespondido && sc > 0) exemplo = `Com ${fmtReais(fatEx)} de vendas, cada ${porcao} paga ${fmtReais2(sc)} de salário e contas.`;
      else if (pc > 0) exemplo = `Com ${fmtReais(fatEx)} de vendas, seu salário e as contas levam ${pc}% do preço de cada ${porcao}.`;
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
            <Text style={s.porqueCorpo}>Seu salário e as contas são divididos pelas vendas: cada unidade paga uma parte. Até aqui usamos uma venda estimada. Se você vende menos que ela, essa parte sobe; se vende mais, ela desce.</Text>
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
    // A35/A36: sair de "Tudo no Pix" (ou ir para tudo no cartão) zera a taxa do Pix antiga.
    const mudar = (patch) => setEdit({ pag: pagamentoAoMudar(pag, patch) });
    const pct = Math.round(pag.cartao * 100);
    // A46: Continuar só depois de a pessoa escolher (ou já ter respondido antes);
    // em "Tudo no Pix", também a pergunta da taxa do Pix.
    const { escolheu, pixRespondido, podeSeguir } = pagamentoPodeSeguir(pag, { editado: !!edit?.pag, respondidoAntes: !!(estado.pagamento || seu) });
    const seguir = () => {
      // Tour v7 mobile: igual ao passo de Perdas — Continuar sem a resposta do Pix
      // diz o que falta embaixo da pergunta e rola até ela.
      if (!podeSeguir) {
        setEdit({ ...(edit || {}), faltouPix: true });
        try { scrollRef.current?.scrollToEnd?.({ animated: true }); } catch (_) {}
        return;
      }
      const p = pagamentoParaGravar(pag);
      avancar({ pagamento: p, taxaCartao: taxaEfetiva(p) });
    };
    return {
      corpo: (
        <>
          <Pergunta titulo="Como seus clientes pagam?" sub="De cada R$ 100 que você vende, quanto vem no cartão, somando crédito e débito?" />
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
            <Ajuste rotulo="No cartão" perc={{ valor: pag.cartao, max: 1, onValor: (x) => mudar({ cartao: x }) }} onMenos={() => mudar({ cartao: passoPerc(pag.cartao, -0.05) })} onMais={() => mudar({ cartao: passoPerc(pag.cartao, 0.05) })} nomeMenos="Menos vendas no cartão" nomeMais="Mais vendas no cartão" />
          </View>
          {pag.cartao === 0 ? (
            <>
              <Text style={[s.rotuloPeq, { marginTop: 18 }]}>Sua conta cobra taxa no Pix?</Text>
              <View style={s.chips}>
                <ChipToque texto="Não cobra" ativo={pixRespondido && !(pag.taxaPix > 0)} onPress={() => mudar({ taxaPix: 0, pixOk: true })} />
                <ChipToque texto="Cobra" ativo={pixRespondido && pag.taxaPix > 0} onPress={() => mudar({ taxaPix: pag.taxaPix > 0 ? pag.taxaPix : 0.01, pixOk: true })} />
              </View>
              {edit?.faltouPix && !pixRespondido ? (
                <Text style={s.perdaFalta} accessibilityRole="alert" accessibilityLiveRegion="polite">Escolha se a sua conta cobra taxa no Pix para continuar.</Text>
              ) : null}
              {pixRespondido && pag.taxaPix > 0 ? (
                <View style={[s.cartaoPeq, { marginTop: 12 }]}>
                  <Ajuste rotulo="Taxa no Pix" perc={{ valor: pag.taxaPix, max: 0.05, onValor: (x) => mudar({ taxaPix: x }) }} onMenos={() => mudar({ taxaPix: passoPerc(pag.taxaPix, -0.005, { max: 0.05 }) })} onMais={() => mudar({ taxaPix: passoPerc(pag.taxaPix, 0.005, { max: 0.05 }) })} />
                </View>
              ) : null}
            </>
          ) : null}
          <Text style={[s.dica, { marginTop: 14 }]}>
            {escolheu ? dicaDoPagamento(pag, { pixRespondido }) : ''}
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
    const temPix = pag.cartao > 0 && pag.cartao < 1;
    const media = taxaEfetiva(pagamentoParaGravar(pag));
    const pct = Math.round(pag.cartao * 100);
    // Tour 7 (A39×A44): a mesma pergunta do Pix vinha com "Não cobra" já
    // marcado aqui e sem marcação em "Tudo no Pix". Agora nas duas ela começa
    // sem marcação e o Continuar espera a resposta (ou uma resposta de antes:
    // desta tela, do Financeiro ou uma taxa do Pix já marcada).
    const pixRespondido = !temPix || !!(pag.pixOk || pag.taxaPix > 0 || ui.pixMaqOk || atual?.partes?.pagamento);
    const seguir = () => {
      // Tour v7 mobile: Continuar cinza sem dizer o porquê. Agora, sem a resposta
      // do Pix, avisa embaixo da pergunta e rola até ela (como em Perdas).
      if (!pixRespondido) {
        setEdit({ ...(edit || {}), faltouPix: true });
        try { scrollRef.current?.scrollToEnd?.({ animated: true }); } catch (_) {}
        return;
      }
      const p = pagamentoParaGravar({ ...pag, taxaPix: temPix ? pag.taxaPix : 0 });
      avancar({ pagamento: p, taxaCartao: taxaEfetiva(p) }, temPix ? { pixMaqOk: true } : {});
    };
    return {
      corpo: (
        <>
          <Pergunta titulo="Quanto a maquininha cobra, em média?" sub={`Pense numa média entre crédito e débito, de todas as maquininhas que você usa; se não souber, 3,5% é o comum. Vale para os ${pct}% das vendas que vêm no cartão.`} />
          <View style={s.cartaoPeq}>
            <Ajuste rotulo="Taxa da maquininha" perc={{ valor: pag.taxaCartao, max: 0.15, onValor: (x) => mudar({ taxaCartao: x }) }} onMenos={() => mudar({ taxaCartao: passoPerc(pag.taxaCartao, -0.005, { max: 0.15 }) })} onMais={() => mudar({ taxaCartao: passoPerc(pag.taxaCartao, 0.005, { max: 0.15 }) })} />
          </View>
          {temPix ? (
            <>
              <Text style={[s.rotuloPeq, { marginTop: 22 }]}>Sua conta cobra taxa no Pix?</Text>
              <View style={s.chips}>
                <ChipToque texto="Não cobra" ativo={pixRespondido && !(pag.taxaPix > 0)} onPress={() => mudar({ taxaPix: 0, pixOk: true })} />
                <ChipToque texto="Cobra" ativo={pag.taxaPix > 0} onPress={() => mudar({ taxaPix: pag.taxaPix > 0 ? pag.taxaPix : 0.01, pixOk: true })} />
              </View>
              {edit?.faltouPix && !pixRespondido ? (
                <Text style={s.perdaFalta} accessibilityRole="alert" accessibilityLiveRegion="polite">Escolha se a sua conta cobra taxa no Pix para continuar.</Text>
              ) : null}
              {pag.taxaPix > 0 ? (
                <View style={[s.cartaoPeq, { marginTop: 12 }]}>
                  <Ajuste rotulo="Taxa no Pix" perc={{ valor: pag.taxaPix, max: 0.05, onValor: (x) => mudar({ taxaPix: x }) }} onMenos={() => mudar({ taxaPix: passoPerc(pag.taxaPix, -0.005, { max: 0.05 }) })} onMais={() => mudar({ taxaPix: passoPerc(pag.taxaPix, 0.005, { max: 0.05 }) })} />
                  {/* A49: a taxa veio de uma resposta anterior (ex.: "Tudo no Pix"); fica à vista e já está no preço. */}
                  {!edit?.pag ? <Text style={[s.dica, { marginTop: 8 }]}>Você marcou essa taxa antes e ela já está no preço; se o seu banco não cobra Pix, toque em Não cobra.</Text> : null}
                </View>
              ) : pixRespondido ? <Text style={[s.dica, { marginTop: 8 }]}>A maioria dos bancos não cobra Pix de quem vende como pessoa física ou MEI.</Text> : null}
            </>
          ) : null}
          <View style={[s.infoCartao, { marginTop: 18 }]}>
            <Icon name="percent" size={16} color={VERDE} duotone={false} />
            <Text style={s.infoCartaoTexto}>{temPix ? `Somando cartão e Pix, você paga em média ${fmtPercEditavel(media, { sufixo: true })} de taxa em cada venda.` : `Você paga ${fmtPercEditavel(media, { sufixo: true })} de taxa em cada venda.`}</Text>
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
    const OPS = [{ v: 0, t: 'Quase nada', d: 'não muda o custo' }, { v: 0.05, t: 'Um pouco', d: '5% a mais no custo' }, { v: 0.1, t: 'Bastante', d: '10% a mais no custo' }];
    const set = (campo, v, emOutro = false) => setEdit({ prod, dep, ...(edit || {}), [campo]: v, outro: { ...outro, [campo]: emOutro } });
    const bloco = (campo, titulo, desc, icone, valor) => {
      const emOutro = !!outro[campo] || (valor != null && !OPS.some((o) => Math.abs(o.v - valor) < 1e-9));
      return (
        <View style={s.perdaBloco}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={s.cartaoIconePeq}><Icon name={icone} size={18} color={VERDE} duotone /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.perdaT}>{titulo}</Text>
              <Text style={s.perdaD}>{desc}</Text>
            </View>
          </View>
          <View style={[s.grade, { marginTop: 12, gap: 8 }]}>
            {OPS.map((o) => (
              <Pressable key={o.v} onPress={() => set(campo, o.v)} style={[s.perdaOp, !emOutro && valor != null && Math.abs(valor - o.v) < 1e-9 && s.perdaOpOn]} accessibilityRole="radio" accessibilityState={{ checked: !emOutro && valor != null && Math.abs(valor - o.v) < 1e-9 }}>
                <Text style={s.perdaOpT}>{o.t}</Text>
                <Text style={[s.perdaOpD, { flex: 1 }]} numberOfLines={1}>{o.d}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => set(campo, valor, true)} style={[s.perdaOp, emOutro && s.perdaOpOn]} accessibilityRole="radio" accessibilityState={{ checked: emOutro }}>
              <Text style={s.perdaOpT}>Outro valor</Text>
              {emOutro ? (
                <View style={[s.campoDin, { minHeight: 32, marginLeft: 8 }]}>
                  <CampoNumero valor={valor != null ? Math.round(valor * 1000) / 10 : null} onValor={(x) => set(campo, x == null ? null : Math.min(90, x) / 100, true)} style={[s.campoDinInput, { width: 48 }]} placeholder="0" accessibilityLabel={`${titulo}, em porcentagem`} />
                  <Text style={s.campoDinRS}>%</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
          {/* Tour v7 Android (022): Continuar sem responder dizia nada. */}
          {edit?.faltou && valor == null ? (
            <Text style={s.perdaFalta} accessibilityRole="alert" accessibilityLiveRegion="polite">Escolha uma opção em "{titulo}" para continuar.</Text>
          ) : null}
        </View>
      );
    };
    const pronto = prod != null && dep != null;
    // Tour v7 Android (022): "Depois de pronto" fica abaixo da dobra (atrás da
    // Precí); o Continuar desabilitado não avançava nem avisava. Agora toca,
    // diz o que falta embaixo do bloco e rola até ele.
    const continuarPerdas = () => {
      if (pronto) { avancar({ perdasProducao: prod, perdasDepois: dep, perdas: total }); return; }
      setEdit({ prod, dep, ...(edit || {}), faltou: true });
      try {
        if (prod == null) scrollRef.current?.scrollTo?.({ y: 0, animated: true });
        else scrollRef.current?.scrollToEnd?.({ animated: true });
      } catch (_) {}
    };
    const total = pronto ? combinarPerdas(prod, dep) : null;
    return {
      corpo: (
        <>
          <Pergunta titulo="Quanto se perde do que você produz?" sub="Pense no que vai para o lixo ou não dá para vender, na produção e depois de pronto." />
          {bloco('prod', 'Na produção', 'Massa que gruda na panela, doce que sai torto, recheio que sobra no saco de confeitar, bolo que sola', 'tool', prod)}
          {bloco('dep', 'Depois de pronto', 'O que quebra na entrega, sobra no fim do dia, passa da validade ou você dá de prova para cliente', 'trash-2', dep)}
          {pronto ? (
            <View style={[s.infoCartao, { marginTop: 14 }]}>
              <Icon name="info" size={16} color={VERDE} duotone={false} />
              <Text style={s.infoCartaoTexto}>{total > 0 ? `Somando as duas, as perdas colocam ${fmtPerc(total)} a mais no custo.` : 'Sem perdas, o custo fica como está.'}</Text>
            </View>
          ) : null}
        </>
      ),
      rodape: <Botao texto="Continuar" icone="arrow-right" onPress={continuarPerdas} />,
    };
  }

  function telaLucro() {
    const fat = Number(estado.faturamento) > 0 ? Number(estado.faturamento) : null;
    const lucroEx = estado.lucro != null ? Number(estado.lucro) : Number(atual?.lucro) > 0 ? Number(atual.lucro) : 0.15;
    // A54: opções sem o preço do produto ("R$ 10 a cada R$ 100"); aviso de preço alto (#1).
    const pilhaLucro = pilhaSegura({ ...estado, lucro: lucroEx });
    const avisoAltoLucro = avisoPrecoAlto(pilhaLucro);
    // A46/A65: no máximo UM aviso amarelo nesta tela.
    const aviso = avisoUnicoDoLucro(pilhaLucro, avisoAltoLucro);
    return {
      corpo: (
        <>
          <Pergunta titulo="Quanto o negócio deve lucrar, além do seu salário?" sub="Seu salário já está no preço, e esse lucro fica para o negócio guardar uma reserva, trocar equipamentos ou crescer." />
          <View style={[s.grade, s.gradeDupla]}>
            {(Number(atual?.lucro) > 0 ? opcoesComAtual(padroes.lucroOpcoes, atual.lucro) : padroes.lucroOpcoes).map((o) => (
              <CartaoEscolha
                key={String(o.valor)}
                metade
                compacto
                titulo={`${fmtReais(o.valor * 100)} a cada R$ 100`}
                subtitulo={`${fmtPerc(o.valor)} das vendas`}
                destaque={Number(atual?.lucro) > 0 && Math.abs(o.valor - atual.lucro) < 1e-9 ? 'Seu valor atual' : null}
                selecionado={estado.lucro != null && Math.abs(estado.lucro - o.valor) < 1e-9}
                disabled={salvando}
                // A41/A47: tocar só escolhe; "Ver meu preço" monta o preço.
                onPress={() => { setErro(null); setEstado((e) => ({ ...e, lucro: o.valor })); }}
              />
            ))}
          </View>
          {/* A54: só fala do lucro escolhido (nada de 15% sem nenhuma opção marcada). */}
          {fat && estado.lucro != null ? (
            <View style={[s.infoCartao, { marginTop: 16 }]}>
              <Icon name="trending-up" size={16} color={VERDE} duotone={false} />
              <Text style={s.infoCartaoTexto}>Com {fmtReais(fat)} de vendas, {fmtPerc(lucroEx)} são <Text style={{ fontFamily: fontFamily.bold }}>{fmtReais(Math.round(fat * lucroEx * 100) / 100)} por mês</Text> que ficam no caixa, depois de pagar as contas e o seu salário.</Text>
            </View>
          ) : null}
          {aviso ? (
            <View>
              <Aviso texto={aviso.texto} />
              {aviso.alto || /já (levam|somam)/.test(aviso.texto) ? <Link texto="Ajustar quanto vendo por mês" onPress={() => irPara('faturamento')} /> : null}
            </View>
          ) : null}
        </>
      ),
      rodape: erro && estado.lucro != null && !pilha.bloqueado
        ? <Botao texto="Tentar de novo" icone="refresh-cw" carregando={salvando} onPress={() => finalizar(estado)} />
        : <Botao texto="Ver meu preço" icone="arrow-right" disabled={estado.lucro == null || salvando} carregando={salvando} onPress={() => avancar()} />,
    };
  }

  function telaResultado() {
    const r = resultado || { preco: pilha.preco, camadas: camadasComLucroDaVenda(pilha.camadas, pilha.preco, contaDaPilha(pilha)), comPreco: 0 };
    const camadas = r.camadas || [];
    const lucro = camadas.find((c) => c.chave === 'lucro');
    const nProd = r.comPreco || 1;
    const tabela = modo === 'proximo' && nProd >= 3;
    // Fila do cardápio: o próximo botão já abre o próximo item dela.
    const proxC = r.proximoCardapio || null;
    const faltam = Number(r.faltamCardapio) || 0;
    const proximoTexto = proxC ? `Calcular ${proxC.nome || proxC.pedido}` : 'Calcular outro produto agora';
    const fazerProximo = () => navigation.dispatch(StackActions.replace('Entrada', proxC ? { modo: 'proximo', itemCardapio: proxC, k: Date.now() } : { modo: 'proximo', k: Date.now() }));
    // C09 (r6): produto do cardápio: ao terminar, volta para a lista "Seus
    // produtos do cardápio" (com ✓ nos que já têm preço) para seguir com os outros.
    const anterioresCardapio = cardapioSalvosRef.current?.produtos || listaCardapioParam || [];
    const doCardapio = !!ui.itemCardapio?.produtoId && (faltam > 0 || anterioresCardapio.length > 1);
    const voltarParaLista = (precoFinal) => {
      const precoFicou = Number(precoFinal) > 0 ? Number(precoFinal) : Number(r.precoGravado) > 0 ? Number(r.precoGravado) : r.preco;
      const lista = listaDoCardapioDepois({
        anteriores: anterioresCardapio,
        semReceita: r.semReceitaLista || [],
        atual: r.produtoId ? { produtoId: r.produtoId, nome: r.nome || estado.produto, preco: precoFicou } : null,
      });
      navigation.dispatch(StackActions.replace('Entrada', { modo: 'proximo', listaCardapio: lista, k: Date.now() }));
    };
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
    // Tour v8 (d-light-27): "250" para um brigadeiro de R$ 2,64 → pergunta
    // "R$ 250,00 mesmo?" antes de comemorar (e antes de deixar entrar).
    const conferirPrecoHoje = pedeCobra && Number(precoHoje) > 0 && precoHojeForaDoNormal(Number(precoHoje), r.preco) && precoHojeConferido !== Number(precoHoje);
    const cobrando = pedeCobra && Number(precoHoje) > 0 && !conferirPrecoHoje ? lucroCobrando(precoHoje, contaR) : null;
    const textoCobra = cobrando ? textoCobrando(precoHoje, cobrando, { porcao, produto: r.nome || estado.produto, faturamento: contaR.faturamento }) : null;
    // Tour v8 (Android 18): com lucro mas abaixo do preço certo, o cartão é aviso (amarelo), não verde.
    const tomCobra = cobrando ? tomDoCobrando({ cobrado: Number(precoHoje), certo: r.preco, ganha: cobrando.ganha, empata: cobrando.empata }) : null;
    const corCobra = tomCobra === 'ganha' ? COR_GANHA : tomCobra === 'abaixo' ? '#6b5208' : COR_PERDE;
    const podeEntrar = !pedeCobra || (Number(precoHoje) > 0 && !conferirPrecoHoje);
    // A49: só sai para o app com o resultado de verdade na tela (ver podeSairDoResultado).
    const podeSair = () => podeSairDoResultado({ passo: passoRef.current, contaAberta: verContaRef.current, fechouContaEm: contaFechadaEmRef.current, mudando: mudandoRef.current });
    const entrar = async (acao) => {
      if (!podeSair()) return;
      if (Number(precoHoje) > 0 && cobrando) trackEvent('EntradaCobraHoje', { content_name: cobrando.ganha ? 'ganha' : cobrando.empata ? 'empata' : 'perde', value: precoHoje, currency: 'BRL' });
      // O produto fica com o preço de hoje (digitado); vazio/inválido → o calculado.
      let precoFinal;
      if (pedeCobra) {
        precoFinal = precoParaGravarNaEntrada({ digitado: precoHoje, calculado: r.preco });
        if (!(await gravarPrecoDeHoje(precoFinal))) return;
      }
      acao(precoFinal);
    };
    const comp = comparacao;
    const perde = comp?.tipo === 'perde';
    const perdaMes = perde ? perdaNoMes(comp.diferenca, qtdMes) : null;
    const linkZap = linkWhatsAppDoPreco(r.nome || estado.produto, formatCurrency(Number(r.precoGravado) > 0 ? Number(r.precoGravado) : r.preco), { porcao, negocio: negocioRef.current });
    // Produto do cardápio: o preço de hoje ficou gravado; a pessoa escolhe se troca.
    const manter = Number(r.precoManter) > 0 ? Number(r.precoManter) : null;
    const gravado = Number(r.precoGravado) > 0 ? Number(r.precoGravado) : r.preco;
    const temEscolha = !!(r.produtoId && manter && Math.abs(manter - r.preco) >= 0.01);
    const titulo = modo === 'proximo' ? 'Mais um preço pronto' : 'Seu primeiro preço está pronto';
    // A42 (r6): o aviso (preço alto, conta estranha) vai para "Ver a conta".
    const avisoRes = r.avisoConta || (r.avisoAlto && modo !== 'completo' ? r.avisoAlto : null);
    // #1: volta para "quanto vende por mês" e recalcula o MESMO produto (nada de produto repetido).
    const refazerEm = (tela) => {
      if (mudandoRef.current) return;
      Keyboard.dismiss();
      mudandoRef.current = true;
      semProgressoRef.current = true;
      const e2 = r.produtoId
        ? { ...estado, _ui: { ...ui, itemCardapio: { id: null, produtoId: r.produtoId, refazer: true, pedido: estado.pedido || estado.produto, nome: r.nome || estado.produto, tamanho: null, preco: null, nicho: estado.nicho || null } } }
        : estado;
      setResultado(null);
      // Tour 6 (A56): é o mesmo produto; o "quanto você cobra hoje" já
      // digitado fica (antes era apagado e a pessoa digitava de novo).
      irPara(tela, e2);
    };
    const ajustarVendas = () => refazerEm('faturamento');
    // A41/A47: volta à tela do lucro e recalcula o MESMO produto (substituirReceita).
    const mudarLucro = () => refazerEm('lucro');
    // Tour v6 (086): a companheira reage à comparação com o preço de hoje.
    let preciComparacao = null;
    if (cobrando) {
      preciComparacao = reacaoDaComparacao({ cobrado: Number(precoHoje), certo: r.preco, lucro: cobrando.lucro });
    } else if (comp) {
      const cobradoComp = comp.tipo === 'perde' ? r.preco - comp.diferenca : comp.tipo === 'ganha' ? r.preco + comp.diferenca : r.preco;
      preciComparacao = reacaoDaComparacao({ cobrado: cobradoComp, certo: r.preco, lucro: lucroCobrando(cobradoComp, contaR)?.lucro });
    }
    return {
      preciComparacao,
      corpo: (
        <>
          <View style={{ alignItems: 'center', paddingTop: 8 }}>
            <View style={s.festaIcone}><Icon name="award" size={22} color="#fff" duotone={false} /></View>
            <Text style={[s.h1, { textAlign: 'center' }]} accessibilityRole="header">{titulo}</Text>
            {r.nome && r.nome !== estado.produto ? <Text style={[s.sub, { textAlign: 'center' }]}>{r.nome}</Text> : null}
          </View>
          <View style={s.resCartao}>
            <Text style={s.resPrecoL}>{temEscolha ? `Preço certo de cada ${porcao}` : `Venda cada ${porcao} por`}</Text>
            <Text style={s.resPreco}>{formatCurrency(r.preco)}</Text>
            {lucro && Number(lucro.valor) > 0 ? (
              <Text style={s.resPrecoU}>Lucro de <Text style={{ fontFamily: fontFamily.bold, color: VERDE_ESC }}>{formatCurrency(lucro.valor)}</Text> em cada {nomeDaUnidade(porcao, r.nome || estado.produto)}, já com o seu salário e as contas pagos</Text>
            ) : null}
          </View>
          {pedeCobra ? (
            <View style={s.cobraHoje}>
              <Text style={s.cobraHojeT}>Quanto você cobra hoje (ou pretende cobrar)?</Text>
              {/* Tour v7 Android (030): era máscara de centavos (15 → R$ 0,15); agora é
                  o mesmo campo de R$ das contas do mês (15 → R$ 15,00). */}
              <CampoDinheiro valor={precoHoje} onValor={setPrecoHoje} label={`Quanto você cobra hoje por cada ${porcao}`} sufixo={`cada ${porcao}`} />
              {conferirPrecoHoje ? (
                <View style={[s.cobraRes, s.cobraResAbaixo]} accessibilityLiveRegion="polite">
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                    <Icon name="alert-triangle" size={20} color="#6b5208" />
                    <Text style={[s.cobraResT, { color: '#6b5208' }]}>{`${formatCurrency(Number(precoHoje))} mesmo? O preço certo deu ${formatCurrency(r.preco)} por ${nomeDaUnidade(porcao, r.nome || estado.produto)}.`}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                    <Pressable onPress={() => setPrecoHoje(null)} style={s.cobraConferirBtn} accessibilityRole="button" accessibilityLabel="Corrigir o preço de hoje">
                      <Text style={s.cobraConferirBtnT}>Corrigir</Text>
                    </Pressable>
                    <Pressable onPress={() => setPrecoHojeConferido(Number(precoHoje))} style={[s.cobraConferirBtn, s.cobraConferirBtnSec]} accessibilityRole="button" accessibilityLabel={`Sim, cobro ${formatCurrency(Number(precoHoje))}`}>
                      <Text style={[s.cobraConferirBtnT, { color: '#6b5208' }]}>É isso mesmo</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
              {textoCobra ? (
                <View style={[s.cobraRes, tomCobra === 'ganha' ? s.cobraResGanha : tomCobra === 'abaixo' ? s.cobraResAbaixo : s.cobraResPerde]} accessibilityLiveRegion="polite">
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                    <Icon name={tomCobra === 'ganha' ? 'trending-up' : tomCobra === 'abaixo' ? 'alert-triangle' : 'trending-down'} size={20} color={corCobra} />
                    <Text style={[s.cobraResT, { color: corCobra }]}>{textoCobra.titulo}</Text>
                  </View>
                  {tomCobra === 'abaixo' ? <Text style={[s.cobraResMes, { color: corCobra }]}>{`Ainda abaixo do preço certo (${formatCurrency(r.preco)}).`}</Text> : null}
                  {textoCobra.mes ? <Text style={[s.cobraResMes, { color: corCobra }]}>{textoCobra.mes}</Text> : null}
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
            <Pressable onPress={abrirConta} style={s.resLink} accessibilityRole="button">
              <Icon name={avisoRes ? 'alert-triangle' : 'layers'} size={16} color={avisoRes ? '#a17d12' : VERDE} duotone={false} />
              <Text style={s.resLinkTexto}>{avisoRes ? 'Ver a conta e o aviso' : 'Ver a conta'}</Text>
            </Pressable>
            {modo === 'completo' ? (
              <Pressable onPress={mudarLucro} style={s.resLink} accessibilityRole="button">
                <Icon name="trending-up" size={16} color={VERDE} />
                <Text style={s.resLinkTexto}>Mudar o lucro</Text>
              </Pressable>
            ) : null}
            {!tabela && linkZap ? (
              <Pressable
                onPress={() => { trackEvent('EntradaWhatsApp', { content_name: modo || 'entrada' }); Linking.openURL(linkZap).catch(() => {}); }}
                style={s.resLink}
                accessibilityRole="button"
              >
                <Icon name="whatsapp" size={16} color={VERDE} />
                <Text style={s.resLinkTexto}>Mandar o preço no WhatsApp</Text>
              </Pressable>
            ) : null}
          </View>
          {tabela ? <Text style={[s.dica, { textAlign: 'center', marginTop: 14 }]}>Com 3 preços, sua tabela para mandar aos clientes no WhatsApp está pronta.</Text> : null}
          {faltam > 0 && !doCardapio ? <Text style={[s.dica, { textAlign: 'center', marginTop: 14 }]}>{faltam === 1 ? 'Falta a receita de 1 produto.' : `Falta a receita de ${faltam} produtos.`}</Text> : null}
          <TelaDaConta visivel={verConta} onFechar={fecharConta} camadas={camadas} preco={r.preco} produto={r.nome || estado.produto} somou={linhasQuantoSomou(ui.somas, r.preco)} aviso={avisoRes} acaoAviso={avisoRes ? { texto: 'Ajustar quanto vendo por mês', onPress: ajustarVendas } : null} />
        </>
      ),
      // Uma ação principal; o resto vira link.
      rodape: (
        doCardapio ? (
          <View style={{ gap: 4 }}>
            <Botao texto={faltam > 0 ? 'Calcular os outros do cardápio' : 'Ver a lista do cardápio'} icone="arrow-right" disabled={!podeEntrar} onPress={() => entrar(voltarParaLista)} />
            <View style={s.linksRodape}>
              {!podeEntrar ? <Link texto="Ainda não vendo esse produto" onPress={() => { trackEvent('EntradaCobraHoje', { content_name: 'ainda_nao_vende' }); voltarParaLista(); }} /> : null}
              {podeEntrar ? <Link texto="Entrar no app" onPress={() => entrar(() => irParaApp())} /> : null}
            </View>
          </View>
        ) : (
        <View style={{ gap: 4 }}>
          {tabela
            ? <Botao texto="Ver minha tabela de preços" icone="share-2" disabled={!podeEntrar} onPress={() => entrar(() => irParaApp([{ name: 'TabelaPrecos', params: { pronta: true } }]))} />
            : <Botao texto="Entrar no app" icone="arrow-right" disabled={!podeEntrar} onPress={() => entrar(() => irParaApp())} />}
          <View style={s.linksRodape}>
            {/* Sem o valor: link discreto para quem ainda não vende esse produto. */}
            {!podeEntrar ? <Link texto="Ainda não vendo esse produto" onPress={() => { if (!podeSair()) return; trackEvent('EntradaCobraHoje', { content_name: 'ainda_nao_vende' }); irParaApp(); }} /> : null}
            <Link texto={proximoTexto} onPress={() => entrar(fazerProximo)} />
            {tabela && podeEntrar ? <Link texto="Entrar no app" onPress={() => entrar(() => irParaApp())} /> : null}
          </View>
        </View>
        )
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

  if (!pronto && cargaTravou) {
    return (
      <View style={[s.tela, { paddingTop: insets.top }]} accessibilityLiveRegion="polite">
        <StatusBar style="dark" />
        <View style={s.coluna}>
          <View style={s.topo}>
            <View style={{ flex: 1, alignItems: 'center' }}><Image source={LOGO_P} style={s.logoP} resizeMode="contain" accessibilityLabel="Precificaí" /></View>
          </View>
        </View>
        <View style={[s.conteudo, { gap: 16 }]}>
          <View style={s.coluna}>
            <PreciDica reacao="semResultado" texto="Não consegui carregar suas informações. Confira a internet e tente de novo." />
            <View style={{ marginTop: 16 }}>
              <Botao texto="Tentar de novo" icone="refresh-cw" onPress={() => { setCargaTravou(false); setTentativaCarga((n) => n + 1); }} />
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (!pronto && !desenhaCedo) {
    // I03: fundo claro no carregamento: hora e bateria escuras.
    // Rodada 19 (tour 18): em vez da tela branca com só o carregando, o
    // esqueleto da abertura (logo no topo, título, passos e o botão) — a
    // passagem do "Seu negócio" para a abertura não pisca em branco.
    return (
      <View style={[s.tela, { paddingTop: insets.top }]} accessibilityLabel="Carregando" accessibilityLiveRegion="polite">
        <StatusBar style="dark" />
        <View style={s.coluna}>
          <View style={s.topo}>
            <View style={{ flex: 1, alignItems: 'center' }}><Image source={LOGO_P} style={s.logoP} resizeMode="contain" accessibilityLabel="Precificaí" /></View>
          </View>
        </View>
        <View style={[s.conteudo, { gap: 12 }]}>
          <Skeleton width="90%" height={26} />
          <Skeleton width="70%" height={26} />
          <Skeleton width="95%" height={14} style={{ marginTop: 6 }} />
          <Skeleton width="80%" height={14} />
          <Skeleton width="100%" height={64} radius={14} style={{ marginTop: 18 }} />
          <Skeleton width="100%" height={64} radius={14} />
          <Skeleton width="100%" height={64} radius={14} />
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 16 }}>
          <Skeleton width="100%" height={52} radius={14} />
        </View>
      </View>
    );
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
  // #6 (A25/A47): o preço já mudou nesta tela (a pessoa está respondendo): a
  // faixa mostra o preço novo e quanto ESTA tela está somando, nada de
  // "igual ao de antes" com o número do topo diferente.
  // Tour 16 (rodada 17): a faixa sai do preço da tela agora (faixaPrecoAgora):
  // com preço, ela sempre aparece, inclusive ao voltar com ‹.
  const entrouAgora = faixaPrecoAgora({
    entrou, passo, estado, pilha, precoTela: precoTelaRef.current > 0 ? antesDoPasso(passo) : 0, pilhaFn: pilhaSegura,
    vazio: passo === 'pedido' || passo === 'buscando',
  });
  entrouAgoraRef.current = entrouAgora;

  const telaDoCardapio = passo === 'pedido' && !!cardapio;
  const telaDaBase = passo === 'pedido' && !cardapio && !!base;
  // Tour v5 (#037/#041): a Precí dá dica em TODA tela do 1º preço, inclusive
  // "Como você vende" e "O que vai nele" (antes sumia nelas). A tela "é
  // receita base?" tem a Precí própria no lugar da caixa de explicação.
  const telaBaseComPreci = telaDaBase && (!!base.dividir || !!base.descrever);
  const comPreci = companheiraVisivel({
    pronto, leitura, modo, entradaFeita: preciEntradaFeita, cardapio: !!cardapio, base: !!base && !telaBaseComPreci,
  });
  comPreciRef.current = comPreci;
  const tela = passo === 'buscando'
    ? { corpo: <Buscando produto={estado.produto || texto} doCardapio={!!ui.itemCardapio} />, rodape: null }
    : passo === 'pedido' && cardapio ? telaCardapio()
      : telaDaBase ? telaBase()
        : (TELAS[passo] || telaPedido)();
  const numFase = numeroDaFase(fase);
  const tituloFase = FASES_ENTRADA[numFase - 1]?.titulo;
  const temRodape = !!tela.rodape && !(tecladoAberto && passo === 'receita' && outroIng !== null);
  const passoPreci = telaBaseComPreci ? (base.dividir ? 'comoVende' : 'descrever') : passo;
  const propsPreci = { fase, passo: passoPreci, preco: pilha?.bloqueado ? 0 : Number(pilha?.preco) || 0, tecladoAberto, modo, comparacao: tela.preciComparacao || null, larguraColuna: COLUNA(520), larguraArea };

  return (
    // Tour 11 (A07/A08): no Android, depois de o teclado abrir e fechar na
    // mesma montagem (digitar "brigadeiro de 25 g"), o KeyboardAvoidingView
    // ficava com um resto de padding embaixo (rodapé alto, faixa vazia). Só
    // liga o desvio enquanto o teclado está aberto de fato.
    <KeyboardAvoidingView style={[s.tela, { paddingTop: insets.top }]} behavior={COMPORTAMENTO_TECLADO} enabled={Platform.OS !== 'android' || tecladoNativo} onLayout={(ev) => { const w = Math.round(ev.nativeEvent.layout.width); if (w > 0 && w !== larguraArea) setLarguraArea(w); }}>
      {/* Fundo claro: hora/bateria escuras (o app usa claras sobre o verde). */}
      <StatusBar style="dark" />
      {!SEM_PILHA.includes(passo) || (passo === 'inicio') ? (
        <View style={s.coluna}>
          <View style={s.topo}>
            {/* Tour 15 (rodada 16): o voltar do Android tira o app do "modo toque"
                e a seta (último toque) ficava com o fundo cinza de foco. Sem foco
                de teclado nela (o leitor de tela continua lendo o botão). */}
            {/* Rodada 17: sem fundo em nenhum estado (pressionado/foco) e nova a cada voltar do Android (key). */}
            <Pressable key={`seta-${setaN}`} onPress={voltar} style={estiloSeta} focusable={Platform.OS !== 'android'} android_ripple={null} accessibilityRole="button" accessibilityLabel="Voltar">
              <Icon name="arrow-left" size={22} color={VERDE} />
            </Pressable>
            {passo === 'inicio'
              ? <View style={{ flex: 1, alignItems: 'center' }}><Image source={LOGO_P} style={s.logoP} resizeMode="contain" accessibilityLabel="Precificaí" /></View>
              : telaDoCardapio || telaDaBase
              ? <View style={{ flex: 1 }}><Text style={s.topoTexto}>{telaDaBase ? (base?.descrever ? 'Montar a receita' : base?.dividir ? 'Como você vende' : 'Receita base') : 'Seu cardápio'}</Text></View>
              : modo === 'proximo'
                ? <View style={{ flex: 1 }}><Text style={s.topoTexto}>{semProdutos ? 'Primeiro produto · só a receita' : 'Próximo produto · só a receita'}</Text></View>
                : <BarraFases atual={numFase} titulo={tituloFase} />}
            <Pressable onPress={() => (modo === 'proximo' ? sairDoProximo() : setSair(true))} style={s.depois} accessibilityRole="button" accessibilityLabel="Fazer depois">
              <Text style={s.depoisTexto}>Depois</Text>
            </Pressable>
          </View>
          {/* Nas telas do cardápio a pilha do preço (R$ 0,00) não tem o que mostrar. */}
          {/* A09/A14/A29: com o teclado aberto o cartão do preço sai do topo e
              sobra área para o campo (o rodapé continua acima do teclado). */}
          {/* Tour v5 (#031): no 1º passo do 1º preço o "Seu preço vai se montar aqui" (R$ 0,00) só pesava. */}
          {!telaDoCardapio && !telaDaBase && !SEM_PILHA.includes(passo) && !tecladoCobreTela && !(passo === 'pedido' && modo !== 'proximo') ? (
            <View style={{ paddingHorizontal: recuoDaFaixaDoTopo(larguraArea, COLUNA(520)), paddingTop: 6 }}>
              <PilhaDoPreco pilha={pilha} produto={estado.produto} porcao={estado.produto ? porcao : null} entrou={entrouAgora} somou={linhasQuantoSomou(precoTelaRef.current > 0 && !pilha.bloqueado ? somarPasso(ui.somas, passo, deltaDoPasso(precoTelaRef.current, pilha.preco)) : ui.somas, pilha.preco)} vazio={passo === 'pedido' || passo === 'buscando'} bloqueio={avisoBloqueioDoTopo(pilha)} />
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={[s.conteudo, passo === 'receitaPronta' && s.conteudoCentro]}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={64}
          onLayout={(ev) => { rolagemRef.current.alto = ev.nativeEvent.layout.height; conferirRolagem(); }}
          onContentSizeChange={(_, h) => { rolagemRef.current.conteudo = h; conferirRolagem(); }}
          onScroll={(ev) => { rolagemRef.current.y = ev.nativeEvent.contentOffset.y; conferirRolagem(); }}
        >
          <View style={s.coluna} key={`${passo}-${cardapio?.etapa || ''}-${base ? 'base' : ''}-${ui.precoIdx || 0}`}>
            {erroLeitura && cardapio?.etapa !== 'lendo' ? (
              <View style={s.erroTopo} accessibilityLiveRegion="assertive">
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <Icon name="alert-circle" size={18} color={colors.error} />
                  <Text style={s.erroTopoTexto}>{erroLeitura.texto}</Text>
                  <Pressable onPress={() => setErroLeitura(null)} hitSlop={hitSlopPara(16)} accessibilityRole="button" accessibilityLabel="Fechar aviso">
                    <Icon name="x" size={16} color="#6b7280" />
                  </Pressable>
                </View>
                {erroLeitura.repetir && arqCardapioRef.current ? (
                  <Pressable onPress={() => enviarCardapio(arqCardapioRef.current)} style={s.erroTopoBotao} accessibilityRole="button">
                    <Icon name="refresh-cw" size={15} color={VERDE} />
                    <Text style={s.erroTopoBotaoTexto}>Tentar de novo</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {/* Tour 15 (rodada 16): nas comemorações o corpo entrava com fade
                (1º quadro transparente) e o rodapé não: aparecia um quadro só
                com o rodapé. Lá o corpo aparece junto com ele (o confete anima). */}
            {PASSOS_COMEMORACAO.includes(passo) ? tela.corpo : <Entra>{tela.corpo}</Entra>}
            {erro && !(cardapio?.etapa === 'escolher' && falaCardapio.erroComPreci) ? <Text style={s.erro} accessibilityLiveRegion="assertive">{erro}</Text> : null}
          </View>
        </ScrollView>
        {/* Tem mais conteúdo embaixo: aviso discreto no pé da rolagem (não é
            clicável). Some ao rolar. Tour 6 (A44): fica POR CIMA da rolagem;
            na faixa própria, ao sumir, a rolagem crescia 24 px, a lista pulava
            e o toque caía na opção de cima/baixo. */}
        {maisAbaixo && !tecladoAberto ? (
          <View pointerEvents="none" style={s.dicaRolagem} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="chevron-down" size={14} color="#8a929c" />
            <Text style={s.fadeTexto}>Role para ver mais</Text>
          </View>
        ) : null}
      </View>

      {/* Precí no celular: faixa no fluxo, acima do rodapé (não cobre botão nem campo). */}
      {/* Tela sem rodapé (só opções, ex.: salário): a faixa fica acima da barra de gestos do sistema. */}
      {comPreci ? <PreciCompanheira onde="base" {...propsPreci} margemBaixo={temRodape || tecladoCobreTela ? 0 : insets.bottom} /> : null}

      {/* A09: digitando outro ingrediente, a pergunta "Parece com a sua receita?" sai e sobra espaço para a lista. */}
      {temRodape ? (
        <View style={[s.rodape, { paddingBottom: tecladoCobreTela ? 10 : Math.max(16, insets.bottom + 8) }]}>
          <View style={s.coluna}>{tela.rodape}</View>
        </View>
      ) : null}

      {/* UX 1.0.1 (Doherty): no mesmo quadro do toque em "Ver meu preço", o
          esqueleto do resultado (o preço e a faixa) com "Calculando seu
          preço…"; passou de 4 s, "Quase lá…" com o porquê. */}
      {salvando ? (() => {
        const msg = mensagemCalculando(salvandoLento ? PRAZO_QUASE_LA_MS : 0);
        return (
          <View style={s.salvandoFundo} accessibilityLiveRegion="polite">
            <View style={s.salvandoCartao}>
              <View style={s.salvando}>
                <ActivityIndicator color={VERDE} />
                <View style={{ flexShrink: 1 }}>
                  <Text style={s.salvandoTexto}>{msg.titulo}</Text>
                  {msg.detalhe ? <Text style={s.salvandoLento}>{msg.detalhe}</Text> : null}
                </View>
              </View>
              <View style={s.salvandoEsqueleto} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Skeleton width={72} height={12} />
                <Skeleton width={132} height={30} radius={8} />
                <Skeleton width="100%" height={12} radius={6} style={{ marginTop: 4 }} />
              </View>
            </View>
          </View>
        );
      })() : null}

      {/* Precí no computador largo: na sobra ao lado do formulário. */}
      {comPreci ? <PreciCompanheira onde="lado" {...propsPreci} topo={insets.top + 150} /> : null}

      {ehResultado && !festaFechada ? <Comemoracao key={resultado?.produtoId || 'festa'} tipo="resultado" queda={0.28} onFim={() => setFestaFechada(true)} /> : null}
      {passo === 'receitaPronta' ? <Comemoracao key="receita" tipo="receita-pronta" pecas={30} /> : null}

      <Modal visible={sair} transparent animationType="fade" onRequestClose={() => setSair(false)}>
        <Pressable style={s.modalFundo} onPress={() => setSair(false)} accessibilityRole="button" accessibilityLabel="Fechar">
          <Pressable style={[s.modalCaixa, NATIVO && { paddingBottom: Math.max(20, insets.bottom + 12) }]} onPress={() => {}}>
            {NATIVO ? <View style={s.modalAlca} /> : null}
            <Text style={s.modalTitulo}>Quer parar agora?</Text>
            <Text style={s.modalTexto}>Seu progresso fica salvo. Quando voltar, você continua de onde parou.</Text>
            <View style={{ gap: 10, marginTop: 18 }}>
              <Botao texto="Continuar aqui" onPress={() => setSair(false)} />
              <Botao texto="Sair por agora" tipo="sec" onPress={() => { setSair(false); trackEvent('EntradaSaiu', { content_name: passo }); adiar(); irParaApp(); }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Rodada 19: mesmo padrão do "Descartar este combo?". */}
      <Modal visible={descartarLidos} transparent animationType="fade" onRequestClose={() => setDescartarLidos(false)}>
        <Pressable style={s.modalFundo} onPress={() => setDescartarLidos(false)} accessibilityRole="button" accessibilityLabel="Fechar">
          <Pressable style={[s.modalCaixa, NATIVO && { paddingBottom: Math.max(20, insets.bottom + 12) }]} onPress={() => {}}>
            {NATIVO ? <View style={s.modalAlca} /> : null}
            <Text style={s.modalTitulo} accessibilityRole="header">Descartar os itens lidos?</Text>
            <Text style={s.modalTexto}>{(() => { const n = (cardapio?.itens || []).length; return n === 1 ? 'O item que a IA leu do seu cardápio será perdido.' : `Os ${n} itens que a IA leu do seu cardápio serão perdidos.`; })()}</Text>
            <View style={{ gap: 10, marginTop: 18 }}>
              <Botao texto="Continuar revisando" onPress={() => setDescartarLidos(false)} />
              <Botao texto="Descartar" tipo="sec" onPress={() => { setDescartarLidos(false); descartarLidosOkRef.current = true; voltar(); }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={fonteCardapio} transparent animationType="fade" onRequestClose={() => setFonteCardapio(false)}>
        <Pressable style={s.modalFundo} onPress={() => setFonteCardapio(false)} accessibilityRole="button" accessibilityLabel="Fechar">
          <Pressable style={[s.modalCaixa, NATIVO && { paddingBottom: Math.max(20, insets.bottom + 12) }]} onPress={() => {}}>
            {NATIVO ? <View style={s.modalAlca} /> : null}
            <Text style={s.modalTitulo}>Seu cardápio</Text>
            {/* Tour v6 (028): a Precí explica a folha (naJanela: a da página some). */}
            <PreciDica naJanela reacao="cardapio" texto="Mande uma foto, um print ou o PDF do cardápio que eu leio os produtos e os preços." style={{ marginTop: 8 }} />
            <View style={{ gap: 10, marginTop: 18 }}>
              {NATIVO ? (
                <>
                  <Botao texto="Tirar foto" icone="camera" onPress={() => lerCardapio('camera')} />
                  <Botao texto="Escolher da galeria" tipo="sec" icone="image" onPress={() => lerCardapio('galeria')} />
                  <Botao texto="Escolher o PDF" tipo="sec" icone="file-text" onPress={() => lerCardapio('pdf')} />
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
/** Seta ‹ da Entrada: fundo transparente pressionada ou não (tour 16, rodada 17). */
function estiloSeta({ pressed }) {
  return [s.voltar, { backgroundColor: 'transparent', opacity: pressed ? 0.6 : 1 }];
}

/** Telas de comemoração: corpo sem o fade de entrada (aparece junto com o rodapé). */
const PASSOS_COMEMORACAO = ['receitaPronta', 'resultado'];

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

/** Tour desktop final (112): prazo do carregamento inicial antes do aviso com "Tentar de novo". */
const PRAZO_CARGA_ENTRADA_MS = 15000;

// Tour desktop v6: no computador a coluna vai à largura de formulário (760).
const COLUNA = (base) => larguraColunaTelaCheia(base, { web: Platform.OS === 'web', largura: Dimensions.get('window').width });
const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#f4f6f5' },
  coluna: { width: '100%', maxWidth: COLUNA(520), alignSelf: 'center' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 16, paddingTop: 6, paddingBottom: 10 },
  logoP: { width: 30, height: 40 },
  voltar: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  topoTexto: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
  depois: { minHeight: 48, minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  depoisTexto: { fontSize: 14, fontFamily: fontFamily.bold, color: VERDE },
  // paddingBottom maior que o fade (56): o último campo nunca fica por baixo do aviso.
  conteudo: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 80 },
  // A15 (r6): comemoração da receita no meio da tela, não colada no topo.
  conteudoCentro: { flexGrow: 1, justifyContent: 'center', paddingBottom: 40 },
  rodape: { paddingHorizontal: 24, paddingTop: 12, backgroundColor: '#f4f6f5', borderTopWidth: 1, borderTopColor: '#e2e8e6' },
  h1: { fontSize: 20, lineHeight: 26, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, letterSpacing: -0.2 },
  sub: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 8 },
  rotuloPeq: { fontSize: 12, fontFamily: fontFamily.bold, color: '#8a929c', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 14, marginBottom: 8 },
  rotuloCampo: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.semiBold, color: '#3d4650' },
  dica: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673' },
  caixaTexto: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1.5, borderColor: '#dbe3e0', paddingHorizontal: 12, paddingVertical: 6, minHeight: 52 },
  textoGrande: { fontSize: 15, lineHeight: 21, fontFamily: fontFamily.semiBold, color: colors.text, minHeight: 40, textAlignVertical: 'top', ...Platform.select({ web: { outlineStyle: 'none' } }) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  privado: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 12 },
  privadoTexto: { flex: 1, fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673' },
  btn: { minHeight: 40, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 },
  btn_pri: { backgroundColor: VERDE },
  btn_sec: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#cfdcd8' },
  btn_link: { minHeight: 40 },
  btnOff: { opacity: 0.4 },
  btnTexto: { fontSize: 14, fontFamily: fontFamily.semiBold },
  btnTexto_pri: { color: '#fff' },
  btnTexto_sec: { color: VERDE, fontSize: 13 },
  btnTexto_link: { color: VERDE, textDecorationLine: 'underline' },
  h2Receita: { fontSize: 17, lineHeight: 23, fontFamily: fontFamily.bold, color: VERDE_ESC, marginBottom: 4 },
  caixaPreco: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#dbe3e0', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, minHeight: 44 },
  btnQuebra: { minHeight: 44, paddingVertical: 6, paddingHorizontal: 10, gap: 6 },
  btnTextoQuebra: { fontSize: 14, lineHeight: 18, textAlign: 'center' },
  link: { minHeight: 36, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 8, marginTop: 4 },
  linkIcone: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkTexto: { fontSize: 13, fontFamily: fontFamily.semiBold, color: VERDE, textDecorationLine: 'underline' },
  aviso: { flexDirection: 'row', gap: 8, backgroundColor: AMARELO_CL, borderRadius: 10, padding: 12, marginTop: 10 },
  avisoTexto: { flex: 1, fontSize: 13, lineHeight: 19, fontFamily: fontFamily.medium, color: '#6b5208' },
  avisoColuna: { flex: 1, minWidth: 0 },
  avisoTextoCol: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.medium, color: '#6b5208' },
  avisoAcao: { marginTop: 6, alignSelf: 'flex-start' },
  dicaCardapio: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular, color: '#6b7280', marginBottom: 8 },
  erroTopo: { marginBottom: 12, padding: 12, borderRadius: 10, backgroundColor: '#FDECEC', borderWidth: 1, borderColor: '#F5C2C0', gap: 10 },
  erroTopoTexto: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.medium, color: '#7A1F1B' },
  erroTopoBotao: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: '#fff', borderWidth: 1, borderColor: VERDE },
  erroTopoBotaoTexto: { fontSize: 14, fontFamily: fontFamily.semiBold, color: VERDE },
  erro: { marginTop: 14, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.semiBold, color: colors.error, textAlign: 'center' },
  msg: { marginTop: 10, fontSize: 13, lineHeight: 19, fontFamily: fontFamily.medium, color: VERDE, backgroundColor: MENTA_CL, borderRadius: 12, padding: 10 },
  // Buscando
  orbe: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#00a98d', alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 16, borderWidth: 4, borderColor: '#bff3e9' },
  etapa: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  etapaBola: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#d3dbd8', alignItems: 'center', justifyContent: 'center' },
  etapaOk: { backgroundColor: '#00c9a7', borderColor: '#00c9a7' },
  etapaTexto: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: '#a7b0b8' },
  lento: { marginTop: 22, fontSize: 13.5, fontFamily: fontFamily.regular, color: '#5d6673', backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8e6', alignSelf: 'stretch' },
  // Receita
  selo: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 5, backgroundColor: MENTA_CL, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 10, marginTop: -6 },
  seloTexto: { fontSize: 12, fontFamily: fontFamily.bold, color: VERDE },
  lista: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8e6', overflow: 'hidden' },
  listaTitulo: { fontSize: 12.5, fontFamily: fontFamily.bold, color: '#5d6673', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 4, paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#eef2f0', minHeight: 48 },
  itemNome: { flex: 1, fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.text },
  itemSub: { fontSize: 12, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 34, borderRadius: 10, backgroundColor: '#f4f6f5' },
  stepBtn: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepSinal: { fontSize: 16, lineHeight: 20, color: VERDE, fontFamily: fontFamily.bold, includeFontPadding: false },
  stepInput: { width: 44, height: 34, paddingVertical: 0, paddingHorizontal: 0, textAlign: 'right', textAlignVertical: 'center', includeFontPadding: false, fontSize: 14, fontFamily: fontFamily.bold, color: colors.text, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  stepUn: { fontSize: 13, lineHeight: 34, height: 34, textAlignVertical: 'center', includeFontPadding: false, color: '#5d6673', marginLeft: 3, minWidth: 18 },
  tirar: { width: 32, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  mais: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: '#eef2f0' },
  maisTexto: { fontSize: 14, fontFamily: fontFamily.bold, color: VERDE, flexShrink: 1 },
  maisSub: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular, color: '#5d6673', flexShrink: 1 },
  outro: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#eef2f0' },
  outroInput: { flex: 1, minHeight: 36, borderWidth: 1.5, borderColor: '#e2e8e6', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, fontSize: 14, fontFamily: fontFamily.regular, color: colors.text },
  outroBtn: { backgroundColor: VERDE, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center', minHeight: 36 },
  outroBtnTexto: { color: '#fff', fontFamily: fontFamily.semiBold, fontSize: 13 },
  // Cardápio
  listaTopo: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  listaAcao: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 },
  listaAcaoTexto: { fontSize: 13, fontFamily: fontFamily.bold, color: VERDE },
  marcar: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#cfdcd8', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  marcarOn: { backgroundColor: VERDE, borderColor: VERDE },
  secaoT: { fontSize: 15, lineHeight: 20, fontFamily: fontFamily.bold, color: VERDE_ESC },
  secaoD: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  duvida: { backgroundColor: AMARELO_CL, borderRadius: 12, borderWidth: 1, borderColor: '#f1e2b5', padding: 12 },
  duvidaNome: { fontSize: 12, fontFamily: fontFamily.bold, color: '#7a5d07' },
  duvidaT: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.semiBold, color: colors.text, marginTop: 2 },
  itemPreco: { fontSize: 14, fontFamily: fontFamily.bold, color: colors.text, paddingRight: 8, fontVariant: ['tabular-nums'] },
  itemSemPreco: { fontSize: 12, fontFamily: fontFamily.regular, color: '#8a929c' },
  cobraHoje: { marginTop: 14, gap: 8 },
  cobraHojeT: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.semiBold, color: colors.text },
  cobraHojeOp: { fontSize: 14, fontFamily: fontFamily.regular, color: '#8a929c' },
  cobraRes: { borderRadius: 10, padding: 12, marginTop: 4, borderWidth: 1 },
  cobraResGanha: { backgroundColor: '#e7f6ec', borderColor: '#b7e2c4' },
  cobraResPerde: { backgroundColor: '#fdecec', borderColor: '#f3c2c2' },
  cobraResAbaixo: { backgroundColor: AMARELO_CL, borderColor: '#ecd9a0' },
  cobraConferirBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, backgroundColor: '#6b5208', alignItems: 'center', justifyContent: 'center' },
  cobraConferirBtnSec: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#6b5208' },
  cobraConferirBtnT: { fontSize: 14, fontFamily: fontFamily.semiBold, color: '#fff' },
  cobraResT: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.bold },
  cobraResMes: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.medium, marginTop: 6, paddingLeft: 30 },
  perdaMes: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#6b520826', gap: 8 },
  perdaMesT: { fontSize: 14, fontFamily: fontFamily.regular, color: '#6b5208' },
  perdaMesV: { fontSize: 15, fontFamily: fontFamily.bold, color: '#6b5208' },
  comparacao: { borderRadius: 12, padding: 12, marginTop: 12 },
  comparacaoPerde: { backgroundColor: AMARELO_CL },
  comparacaoGanha: { backgroundColor: MENTA_CL },
  comparacaoTexto: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.semiBold },
  // Rende
  contador: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 10, borderWidth: 1, borderColor: '#e2e8e6' },
  contadorBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#e8f1f0', alignItems: 'center', justifyContent: 'center' },
  contadorSinal: { fontSize: 18, color: VERDE, fontFamily: fontFamily.bold },
  contadorNum: { fontSize: 24, lineHeight: 30, paddingVertical: 0, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, textAlign: 'center', minWidth: 80, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  contadorUn: { fontSize: 12, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  contadorPeq: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 18, padding: 6, borderWidth: 1, borderColor: '#e2e8e6' },
  contadorBtnPeq: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#e8f1f0', alignItems: 'center', justifyContent: 'center' },
  contadorNumPeq: { fontSize: 20, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, minWidth: 64, textAlign: 'center' },
  peso: { marginTop: 10, fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#3d4650' },
  // Cartões de preço / conta
  pontos: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 10 },
  pontosItem: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#d6dedb' },
  pontosAtual: { width: 20, backgroundColor: VERDE },
  cartao: { marginTop: 12, backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8e6' },
  cartaoIcone: { width: 32, height: 32, borderRadius: 10, backgroundColor: AMARELO_CL, alignItems: 'center', justifyContent: 'center' },
  cartaoNome: { fontSize: 16, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, marginTop: 8 },
  cartaoUso: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  pesoBarra: { height: 8, borderRadius: 4, backgroundColor: '#eef2f0', overflow: 'hidden', marginTop: 12 },
  pesoBarraDentro: { height: 8, borderRadius: 4, backgroundColor: AMARELO },
  pesoTexto: { fontSize: 12.5, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 6 },
  precoGrande: { marginTop: 12 },
  precoGrandeValor: { fontSize: 18, fontFamily: fontFamily.extraBold || fontFamily.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  precoGrandeQ: { fontSize: 13, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  seloAm: { alignSelf: 'flex-start', backgroundColor: AMARELO_CL, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, marginTop: 3 },
  seloAmTexto: { fontSize: 11, fontFamily: fontFamily.bold, color: '#7a5d07' },
  campoDin: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#dbe3e0', borderRadius: 10, paddingHorizontal: 10, minHeight: 40 },
  campoDinRS: { fontSize: 14, fontFamily: fontFamily.bold, color: '#8a929c' },
  campoDinInputFlex: { flex: 1, minWidth: 52, paddingHorizontal: 0, fontSize: 14, fontFamily: fontFamily.bold, color: colors.text, paddingVertical: 4, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  campoDinInput: { width: 96, fontSize: 15, fontFamily: fontFamily.bold, color: colors.text, paddingVertical: 4, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  campoDinBaixo: { alignSelf: 'auto', flexShrink: 1, minWidth: 0, minHeight: 36, paddingHorizontal: 8, gap: 4 },
  porInputBaixo: { width: 46, minHeight: 36, paddingVertical: 2 },
  unChipPeq: { minHeight: 30, minWidth: 30, paddingHorizontal: 6, borderRadius: 8, flexShrink: 0 },
  campoDinSufixo: { fontSize: 13, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  porLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  porTexto: { fontSize: 14, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  porInput: { width: 64, minHeight: 40, paddingVertical: 4, borderWidth: 1.5, borderColor: '#e2e8e6', borderRadius: 10, textAlign: 'center', fontSize: 14, fontFamily: fontFamily.bold, color: colors.text, backgroundColor: '#fff' },
  unChip: { minHeight: 34, minWidth: 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1.5, borderColor: '#cfdcd8', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  unChipOn: { backgroundColor: VERDE, borderColor: VERDE },
  unChipTexto: { fontSize: 13, fontFamily: fontFamily.bold, color: VERDE },
  // Contas do mês (tela única)
  conta: { paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#eef2f0' },
  contaLinha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contaIcone: { width: 40, height: 40, borderRadius: 12, backgroundColor: MENTA_CL, alignItems: 'center', justifyContent: 'center' },
  contaNome: { fontSize: 14, fontFamily: fontFamily.bold, color: colors.text },
  // Tour v7 mobile: 108 cortava "R$ 5.000,00" (".000,00"); 124 + fonte 13,5 cabe até 99.999,99.
  contaCampo: { flexDirection: 'row', alignItems: 'center', gap: 4, width: 124, minHeight: 36, borderWidth: 1.5, borderColor: '#dbe3e0', borderRadius: 10, paddingHorizontal: 8, backgroundColor: '#fff' },
  contaCampoOff: { borderColor: '#e2e8e6', opacity: 0.6 },
  contaRS: { fontSize: 13, fontFamily: fontFamily.bold, color: '#8a929c' },
  contaInput: { flex: 1, minWidth: 0, fontSize: 13.5, fontFamily: fontFamily.bold, color: colors.text, textAlign: 'right', paddingVertical: 2, paddingHorizontal: 0, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  contaRodape: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 50 },
  contaNota: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  contaNao: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: '#cfdcd8', backgroundColor: '#fff' },
  contaNaoOn: { backgroundColor: VERDE, borderColor: VERDE },
  contaNaoTexto: { fontSize: 13.5, fontFamily: fontFamily.bold, color: VERDE },
  contaTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingHorizontal: 4 },
  contaTotalT: { fontSize: 14, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  contaTotalV: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE_ESC, fontVariant: ['tabular-nums'] },
  // Opções
  grade: { gap: 8 },
  gradeDupla: { flexDirection: 'row', flexWrap: 'wrap' },
  salvandoFundo: { ...StyleSheet.absoluteFillObject, backgroundColor: '#f4f6f5f5', alignItems: 'center', justifyContent: 'center' },
  salvandoCartao: { width: 280, maxWidth: '86%', backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1, borderColor: '#e2e8e6', gap: 14 },
  salvando: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  salvandoEsqueleto: { gap: 8 },
  salvandoTexto: { fontSize: 14, fontFamily: fontFamily.semiBold, color: VERDE },
  salvandoLento: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: colors.textSecondary, marginTop: 2, maxWidth: 230 },
  // Resultado
  baseIcone: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 8 },
  trofeu: { width: 44, height: 44, borderRadius: 14, backgroundColor: AMARELO, alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 10 },
  resPrecoL: { fontSize: 13, fontFamily: fontFamily.regular, color: '#5d6673' },
  resPreco: { fontSize: 24, lineHeight: 30, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, fontVariant: ['tabular-nums'], marginTop: 2 },
  resPrecoU: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673', textAlign: 'center', marginTop: 4 },
  salvo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  salvoTexto: { fontSize: 13, fontFamily: fontFamily.regular, color: VERDE },
  extras: { marginTop: 14, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8e6', overflow: 'hidden' },
  extraLinha: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 12 },
  extraLinhaBorda: { borderTopWidth: 1, borderTopColor: '#eef2f0' },
  extraTexto: { flex: 1, fontSize: 14, fontFamily: fontFamily.semiBold, color: VERDE },
  explica: { paddingHorizontal: 12, paddingBottom: 12, paddingTop: 4 },
  explicaTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#eef2f0', marginTop: 14, paddingTop: 12 },
  explicaTotalT: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.text },
  explicaTotalV: { fontSize: 15, fontFamily: fontFamily.bold, color: VERDE_ESC, fontVariant: ['tabular-nums'] },
  linksRodape: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16 },
  // Rodada de UX 17/12/2026
  passoInicio: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', paddingHorizontal: 12, paddingVertical: 10 },
  passoInicioIcone: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  passoInicioT: { fontSize: 14, fontFamily: fontFamily.bold, color: VERDE_ESC },
  passoInicioD: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  inicioTempo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  inicioTempoTexto: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: fontFamily.medium, color: '#5d6673' },
  cardapioCartao: { marginTop: 16, backgroundColor: AMARELO_CL, borderRadius: 12, borderWidth: 1, borderColor: '#f1e2b5', padding: 12, gap: 10 },
  cardapioIcone: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  cardapioT: { fontSize: 14, fontFamily: fontFamily.bold, color: colors.text },
  cardapioD: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  cardapioBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 36, borderRadius: 10, borderWidth: 1.5, borderColor: '#cfdcd8', backgroundColor: '#fff', paddingHorizontal: 12 },
  cardapioBtnTexto: { fontSize: 13, fontFamily: fontFamily.bold, color: VERDE, flexShrink: 1 },
  perguntaRodape: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.bold, color: VERDE_ESC, textAlign: 'center' },
  botoesLado: { flexDirection: 'row', gap: 8 },
  conferirAlto: { backgroundColor: '#fff8e6', borderRadius: 12, borderWidth: 1, borderColor: '#f3d38b', padding: 12, gap: 10 },
  conferirAltoTexto: { fontSize: 15, color: colors.text, fontFamily: fontFamily.semiBold },
  cartaoPeq: { marginTop: 4, backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8e6' },
  cartaoTopo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cartaoIconePeq: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  cartaoNomePeq: { fontSize: 15, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC },
  nomeEmbInput: { minHeight: 40, borderWidth: 1.5, borderColor: '#00c9a7', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.text, ...Platform.select({ web: { outlineStyle: 'none' } }) },
  trocar: { minHeight: 36, paddingHorizontal: 6, justifyContent: 'center' },
  trocarTexto: { fontSize: 13, fontFamily: fontFamily.bold, color: VERDE, textDecorationLine: 'underline' },
  setas: { flexDirection: 'row', gap: 6 },
  seta: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#e8f1f0', alignItems: 'center', justifyContent: 'center' },
  cartaoLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10 },
  cartaoLinhaT: { fontSize: 14, fontFamily: fontFamily.medium, color: '#3d4650' },
  stepValor: { minWidth: 36, textAlign: 'center', fontSize: 14, fontFamily: fontFamily.bold, color: colors.text },
  precoMedio: { fontSize: 16, lineHeight: 22, fontFamily: fontFamily.extraBold || fontFamily.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  precoMedioQ: { fontSize: 12, lineHeight: 22, fontFamily: fontFamily.semiBold, color: '#5d6673' },
  outraEmb: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', paddingLeft: 12, paddingVertical: 4 },
  outraEmbForm: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', padding: 12, gap: 8 },
  maisSolto: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 },
  festaIcone: { width: 48, height: 48, borderRadius: 24, backgroundColor: VERDE, alignItems: 'center', justifyContent: 'center', marginBottom: 10, borderWidth: 3, borderColor: '#bff3e9' },
  festaCartao: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', paddingVertical: 12, paddingHorizontal: 12, marginTop: 14 },
  festaResumo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: '#e8f6f2' },
  festaResumoTexto: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.semiBold, color: '#3d4650', flexShrink: 1, textAlign: 'center' },
  festaRotulo: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673', textAlign: 'center' },
  festaValor: { fontSize: 24, lineHeight: 30, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC, fontVariant: ['tabular-nums'], marginVertical: 2 },
  festaSelo: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: AMARELO_CL, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, marginTop: 12 },
  festaSeloTexto: { fontSize: 12, fontFamily: fontFamily.bold, color: '#7a5d07' },
  infoCartao: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: MENTA_CL, borderRadius: 10, padding: 12 },
  infoCartaoTexto: { flex: 1, fontSize: 13, lineHeight: 19, fontFamily: fontFamily.medium, color: VERDE_ESC },
  porque: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, alignSelf: 'flex-start' },
  porqueTexto: { fontSize: 13, fontFamily: fontFamily.bold, color: VERDE, textDecorationLine: 'underline' },
  porqueCaixa: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', padding: 12, marginTop: 4 },
  porqueCorpo: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#3d4650' },
  pagTopo: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  pagLado: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pagLadoT: { fontSize: 13, fontFamily: fontFamily.bold, color: VERDE_ESC },
  pagBarra: { flexDirection: 'row', height: 8, borderRadius: 4, backgroundColor: '#d9efe9', overflow: 'hidden', marginTop: 10 },
  pagBarraCartao: { backgroundColor: VERDE },
  ajuste: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 10 },
  ajusteRotulo: { flex: 1, fontSize: 14, fontFamily: fontFamily.medium, color: '#3d4650' },
  ajusteCaixa: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6' },
  ajusteBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e8f1f0', borderRadius: 10 },
  ajusteSinal: { fontSize: 16, color: VERDE, fontFamily: fontFamily.bold },
  ajusteValor: { minWidth: 56, textAlign: 'center', fontSize: 14, fontFamily: fontFamily.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  perdaBloco: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', padding: 12, marginBottom: 10 },
  perdaT: { fontSize: 14, fontFamily: fontFamily.bold, color: VERDE_ESC },
  perdaD: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 2 },
  perdaOp: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: '#e2e8e6' },
  perdaOpOn: { borderColor: VERDE, backgroundColor: '#e8f1f0' },
  perdaFalta: { marginTop: 8, fontSize: 13, lineHeight: 18, fontFamily: fontFamily.semiBold, color: colors.error },
  perdaOpT: { fontSize: 13, fontFamily: fontFamily.bold, color: colors.text },
  perdaOpD: { fontSize: 12, fontFamily: fontFamily.regular, color: '#5d6673' },
  resCartao: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', paddingVertical: 12, paddingHorizontal: 12, marginTop: 14 },
  listaPonto: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#cfdcd8' },
  listaFeito: { width: 18, height: 18, borderRadius: 9, backgroundColor: VERDE, alignItems: 'center', justifyContent: 'center' },
  resLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 20, rowGap: 0, marginTop: 10 },
  resLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  resLinkTexto: { fontSize: 13, fontFamily: fontFamily.bold, color: VERDE },
  dicaRolagem: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: '#f4f6f5' },
  fadeTexto: { fontSize: 12, fontFamily: fontFamily.regular, color: '#8a929c' },
  // Modal
  // Tour 12 (I02×C17): no celular, a mesma folha de baixo do app (Pendências):
  // largura toda, cantos de cima 20 e a alça. Na web, caixa no meio.
  modalFundo: NATIVO
    ? { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }
    : { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCaixa: NATIVO
    ? { width: '100%', backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 6, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 10 }
    : { width: '100%', maxWidth: 480, backgroundColor: '#fff', borderRadius: 16, padding: 20 },
  modalAlca: { width: 36, height: 4, borderRadius: 2, backgroundColor: '#dfe3e6', alignSelf: 'center', marginTop: 4, marginBottom: 14 },
  modalTitulo: { fontSize: 18, lineHeight: 24, fontFamily: fontFamily.extraBold || fontFamily.bold, color: VERDE_ESC },
  modalTexto: { fontSize: 14, lineHeight: 21, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 8 },
  btnSec: { minHeight: 36 },
  campoFoco: { borderColor: '#00c9a7' },
  outroFechar: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  contaCampoVazio: { borderColor: '#dbe3e0' },
  contaTirar: { width: 28, height: 40, alignItems: 'center', justifyContent: 'center' },
});
