/**
 * Pilha do preço (onboarding v2): fica fixa no topo da entrada. Cada resposta
 * soma uma parte ao preço, que sobe contando; a linha "Seu salário: + R$ X em cada unidade" diz
 * o que acabou de entrar. "Ver a conta" abre a tela cheia com cada parte
 * (as que ainda não foram respondidas aparecem como "falta").
 *
 * Recebe o resultado de `pilhaDoPreco(estado)` (src/utils/onboardingV2.js):
 * { camadas: [{ chave, rotulo, valor, pendente }], preco, avisos }.
 * Animações com Animated (driver JS no web).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../Icon';
import { fontFamily } from '../../utils/theme';
import { formatCurrency } from '../../utils/calculations';
import { notaDoQuantoSomou, faixaSemRepetirPreco } from '../../screens/onboarding/entradaHelpers';
import PreciDica from '../preci/PreciDica';

const NATIVO = Platform.OS !== 'web';

export const COR_CAMADA = {
  ingredientes: '#00c9a7',
  embalagem: '#72dbd3',
  perdas: '#f8db89',
  salario: '#e3b842',
  contas: '#ea8262',
  impostos_taxas: '#c7a4f0',
  lucro: '#ffffff',
};

export const EXPLICA_CAMADA = {
  ingredientes: 'O que vai na receita, dividido por unidade.',
  embalagem: 'Forminha, pote, copo ou caixa de cada um.',
  perdas: 'O que se perde na produção e depois de pronto (quebra, sobra, estraga).',
  salario: 'Sua parte em cada venda, para fechar o mês com o salário que você quer.',
  contas: 'Aluguel, luz, água, gás, internet, as outras contas do mês e o DAS do MEI, divididos pelas vendas.',
  impostos_taxas: 'Taxas do cartão e do Pix e o imposto sobre a venda.',
  lucro: 'O que fica para o negócio crescer, depois de pagar tudo e o seu salário.',
};

// Fundo claro (pilha e resultado): o lucro branco some, vira verde.
const corClara = (chave) => (chave === 'lucro' ? '#004d47' : COR_CAMADA[chave] || '#004d47');

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

const DURACAO_CONTANDO_MS = 700;

/** Preço que sobe contando até o valor novo. */
export function PrecoContando({ valor, style }) {
  const alvo = num(valor);
  const v = useRef(new Animated.Value(alvo)).current;
  const [mostra, setMostra] = useState(alvo);
  useEffect(() => {
    const id = v.addListener(({ value }) => setMostra(value));
    return () => v.removeListener(id);
  }, [v]);
  useEffect(() => {
    const anim = Animated.timing(v, { toValue: alvo, duration: DURACAO_CONTANDO_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    anim.start(({ finished }) => { if (finished) setMostra(alvo); });
    // Tour v8 (d-light-21): no navegador a contagem anda por requestAnimationFrame,
    // que para com a aba/janela em segundo plano; o número grande ficava parado
    // no meio (R$ 2,05) enquanto o selo já dizia o valor certo (+R$ 0,94 → R$ 2,64).
    // Passado o tempo da animação, o número vai direto para o valor certo.
    const t = setTimeout(() => { anim.stop(); v.setValue(alvo); setMostra(alvo); }, DURACAO_CONTANDO_MS + 150);
    return () => clearTimeout(t);
  }, [alvo, v]);
  return <Text style={style} accessibilityLabel={formatCurrency(alvo)}>{formatCurrency(mostra)}</Text>;
}

/** Uma linha da lista de camadas; entra deslizando quando deixa de ser pendente. */
function LinhaCamada({ c, explicar, escuro }) {
  const ativa = !c.pendente;
  const v = useRef(new Animated.Value(ativa ? 1 : 0)).current;
  const antes = useRef(ativa);
  useEffect(() => {
    if (ativa && !antes.current) {
      v.setValue(0);
      Animated.timing(v, { toValue: 1, duration: 450, easing: Easing.out(Easing.back(1.6)), useNativeDriver: NATIVO }).start();
    }
    if (!ativa) v.setValue(0);
    antes.current = ativa;
  }, [ativa, v]);
  const corTexto = escuro ? '#e3f1ee' : '#1B2A27';
  return (
    <Animated.View
      style={[
        styles.linha,
        !ativa && { opacity: 0.55 },
        ativa && { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }), transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) }] },
      ]}
    >
      <View style={[styles.ponto, { backgroundColor: ativa ? (COR_CAMADA[c.chave] || '#fff') : escuro ? '#ffffff33' : '#d6dedb' }, !escuro && c.chave === 'lucro' && ativa && { backgroundColor: '#004d47' }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.linhaRotulo, { color: corTexto }]}>{c.rotulo}</Text>
        {explicar ? <Text style={[styles.linhaExplica, { color: escuro ? '#bfe0da' : '#5F706E' }]}>{EXPLICA_CAMADA[c.chave] || ''}</Text> : null}
      </View>
      <Text style={[styles.linhaValor, { color: ativa ? corTexto : escuro ? '#ffffff88' : '#8a929c' }]}>
        {ativa ? formatCurrency(num(c.valor)) : 'falta'}
      </Text>
    </Animated.View>
  );
}

export function ListaCamadas({ camadas, explicar = false, escuro = false }) {
  return (
    <View style={{ gap: explicar ? 12 : 6 }}>
      {(camadas || []).map((c) => <LinhaCamada key={c.chave} c={c} explicar={explicar} escuro={escuro} />)}
    </View>
  );
}

/**
 * Barra "Do que é feito o preço": uma cor por parte, largura ∝ valor
 * (pendentes ficam de fora). Sem legenda aqui: quem usa põe a ListaCamadas.
 */
export function BarraDoPreco({ camadas, altura = 14 }) {
  const feitas = (camadas || []).filter((c) => !c.pendente && num(c.valor) > 0);
  const total = feitas.reduce((a, c) => a + num(c.valor), 0);
  if (!(total > 0)) return <View style={[styles.barra, { height: altura, backgroundColor: '#e8eeec' }]} />;
  return (
    <View style={[styles.barra, { height: altura }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {feitas.map((c) => <View key={c.chave} style={{ flex: num(c.valor) / total, height: altura, backgroundColor: corClara(c.chave) }} />)}
    </View>
  );
}

/**
 * "Ver a conta": tela cheia (não bottom sheet) com a barra, a legenda das
 * cores, o valor de cada parte e o total. Durante as perguntas as partes que
 * faltam aparecem como "falta".
 */
export function TelaDaConta({ visivel, onFechar, camadas, preco, produto, somou, aviso, acaoAviso }) {
  const insets = useSafeAreaInsets();
  const lista = Array.isArray(camadas) ? camadas : [];
  const falta = lista.some((c) => c.pendente);
  return (
    <Modal visible={!!visivel} animationType="slide" onRequestClose={onFechar} presentationStyle="fullScreen">
      <View style={[styles.contaTela, { paddingTop: insets.top + 8, paddingBottom: Math.max(16, insets.bottom + 8) }]}>
        <View style={styles.contaTopo}>
          <Pressable onPress={onFechar} style={styles.contaFechar} accessibilityRole="button" accessibilityLabel="Fechar a conta">
            <Icon name="x" size={24} color="#004d47" />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.contaConteudo}>
          <Text style={styles.contaTitulo} accessibilityRole="header">Do que é feito o preço</Text>
          <Text style={styles.contaSub}>
            {produto ? `${produto}: cada` : 'Cada'} cor da barra é uma parte do preço de {formatCurrency(num(preco))}.
          </Text>
          {/* A42 (r6): o aviso do resultado (preço alto) mora aqui, não na tela do preço. */}
          {aviso ? (
            <View style={styles.contaAviso}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                <Icon name="alert-triangle" size={16} color="#7a5d07" duotone={false} />
                <Text style={styles.contaAvisoTexto}>{aviso}</Text>
              </View>
              {acaoAviso ? (
                <Pressable onPress={() => { onFechar?.(); acaoAviso.onPress(); }} accessibilityRole="button" hitSlop={6} style={{ marginTop: 6, alignSelf: 'flex-start' }}>
                  <Text style={styles.contaAvisoLink}>{acaoAviso.texto}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <View style={{ marginTop: 16 }}><BarraDoPreco camadas={lista} altura={14} /></View>
          <View style={styles.contaLista}>
            <ListaCamadas camadas={lista} explicar />
            <View style={styles.contaTotal}>
              <Text style={styles.contaTotalT}>{falta ? 'Preço até agora' : 'Preço certo'}</Text>
              <Text style={styles.contaTotalV}>{formatCurrency(num(preco))}</Text>
            </View>
          </View>
          {/* Tour v5 (#041): a dica da conta é a Precí falando (uma só nesta tela). */}
          <PreciDica
            naJanela
            reacao="calcula"
            style={{ marginTop: 14 }}
            texto={falta
              ? 'As partes que faltam entram conforme você responde, e o preço vai se completando.'
              : 'Cada parte aqui já está dentro do preço, então nada ficou esquecido.'}
          />
          {/* Rodada 5 (#6): os mesmos "+R$ X" que apareceram no topo a cada
              resposta, somando até o preço (o selo e a conta conversam). */}
          {Array.isArray(somou) && somou.length > 1 ? (
            <>
              <Text style={styles.contaSecao}>Quanto cada resposta somou</Text>
              <View style={styles.contaLista}>
                <View style={{ gap: 6 }}>
                  {somou.map((l, i) => (
                    <View key={l.chave} style={styles.linha}>
                      <Text style={[styles.linhaRotulo, { flex: 1, color: '#1B2A27' }]}>{i === 0 ? `${l.rotulo} (começo)` : l.rotulo}</Text>
                      <Text style={[styles.linhaValor, { color: '#1B2A27' }]}>{i === 0 ? formatCurrency(num(l.valor)) : `${num(l.valor) < 0 ? '−' : '+'}${formatCurrency(Math.abs(num(l.valor)))}`}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.contaTotal}>
                  <Text style={styles.contaTotalT}>{falta ? 'Preço até agora' : 'Preço certo'}</Text>
                  <Text style={styles.contaTotalV}>{formatCurrency(num(preco))}</Text>
                </View>
              </View>
              {/* Tour v6 (088): diz por que o lucro de baixo é maior que o de cima. */}
              <Text style={styles.contaNota}>{notaDoQuantoSomou(lista, somou)}</Text>
            </>
          ) : null}
        </ScrollView>
        {/* Tour v8 (d-light-25): no computador o Voltar ficava no canto esquerdo;
            agora alinhado à coluna do conteúdo (até 520 px, no meio). */}
        <View style={styles.contaRodape}>
          <Pressable onPress={onFechar} style={({ pressed }) => [styles.contaBotao, pressed && { opacity: 0.9 }]} accessibilityRole="button">
            <Text style={styles.contaBotaoTexto}>Voltar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Cabeçalho fixo do preço (rodada de UX de 17/12/2026): "Preço do <produto>
 * até agora", o valor, a linha do que acabou de mudar ("Seu salário: + R$ 0,34 em cada unidade"; antes "R$ 0,34 entrou do
 * seu salário") e o link "Ver a conta" (tela cheia).
 * props: pilha, produto, vazio (antes da receita), entrou ({ id, texto, sinal: 1 | -1 } | null).
 * bloqueio: texto do aviso quando a conta não fecha (avisoBloqueioDoTopo) | null.
 */
export default function PilhaDoPreco({ pilha, produto, porcao = null, vazio = false, entrou, somou, bloqueio = null }) {
  const [conta, setConta] = useState(false);
  const camadas = Array.isArray(pilha?.camadas) ? pilha.camadas : [];
  const preco = num(pilha?.preco);
  const algo = !vazio && camadas.some((c) => !c.pendente && num(c.valor) > 0);
  const v = useRef(new Animated.Value(0)).current;
  const [texto, setTexto] = useState(null);

  useEffect(() => {
    // A linha NÃO some sozinha: se sumisse no meio da tela, tudo subiria e o
    // toque cairia na opção de baixo (bug 17/12). Ela troca quando a pessoa
    // responde outra tela.
    // Print 033 (23/12): o preço já está grande logo acima; a faixa diz só o que mudou.
    const curto = faixaSemRepetirPreco(entrou?.texto);
    if (!curto) { setTexto(null); return undefined; }
    setTexto(curto);
    v.setValue(0);
    const anim = Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(1.4)), useNativeDriver: NATIVO });
    anim.start();
    return () => anim.stop();
  }, [entrou?.id, entrou?.texto]); // eslint-disable-line react-hooks/exhaustive-deps

  const nome = String(produto || '').trim();
  return (
    <View style={styles.caixa} accessibilityLiveRegion="polite">
      {/* A02/A05: antes da receita, uma linha só (rótulo e R$ 0,00 lado a lado). */}
      {!algo ? (
        <View style={styles.linhaVazia}>
          <Text style={[styles.rotulo, { flex: 1 }]} numberOfLines={1}>Seu preço vai se montar aqui</Text>
          <Text style={styles.precoVazio}>R$ 0,00</Text>
        </View>
      ) : null}
      {algo ? (
      <Text style={styles.rotulo} numberOfLines={1}>
        {nome ? `${nome}, preço até agora` : 'Seu preço até agora'}
      </Text>
      ) : null}
      {algo ? (
      <View style={styles.linhaPreco}>
        {/* Rodada 22: bloqueada (salário e contas ≥ vendas), nada de "R$ 0,00" mudo. */}
        {bloqueio ? <Text style={styles.precoBloqueado}>A conta não fecha</Text> : <View style={styles.precoComPorcao}><PrecoContando valor={preco} style={styles.preco} />{porcao ? <Text style={styles.porPorcao}>{` por ${porcao}`}</Text> : null}</View>}
        <Pressable onPress={() => setConta(true)} style={styles.verConta} accessibilityRole="button" accessibilityLabel="Ver a conta do preço" hitSlop={8}>
          <Text style={styles.verContaTexto}>Ver a conta</Text>
          <Icon name="chevron-right" size={16} color="#004d47" />
        </Pressable>
      </View>
      ) : null}
      {/* Tour v7 Android (014): o aviso inteiro (3-4 linhas) entrava no topo
          enquanto a pessoa digitava uma conta e empurrava a lista: o toque
          seguinte caía no campo errado. No topo fica UMA linha, da mesma altura
          da faixa "+R$ X"; o texto inteiro está em "Ver a conta". */}
      {algo && bloqueio ? (
        <Pressable onPress={() => setConta(true)} style={styles.bloqueio} accessibilityRole="button" accessibilityLabel={`A conta não fecha. ${bloqueio} Ver a conta.`}>
          <Icon name="alert-triangle" size={16} color="#7a5d07" duotone={false} />
          <Text style={styles.bloqueioTexto} numberOfLines={1}>Toque em Ver a conta para saber o que ajustar</Text>
        </Pressable>
      ) : null}
      {algo && texto && !bloqueio ? (
        <Animated.View style={[styles.entrou, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>
          <Icon name={entrou?.sinal < 0 ? 'minus-circle' : entrou?.sinal === 0 ? 'check-circle' : 'plus-circle'} size={16} color="#00a98d" weight="fill" />
          <View style={{ flex: 1 }}>
            <Text style={styles.entrouTexto}>{texto}</Text>
          </View>
        </Animated.View>
      ) : null}
      <TelaDaConta visivel={conta} onFechar={() => setConta(false)} camadas={camadas} preco={preco} produto={nome} somou={somou} aviso={bloqueio} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Fundo claro: o verde-escuro sólido fica só no botão principal da tela.
  caixa: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8e6', borderRadius: 12, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, overflow: 'hidden' },
  rotulo: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, color: '#5d6673' },
  linhaPreco: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 },
  preco: { fontSize: 20, lineHeight: 26, fontFamily: fontFamily.extraBold || fontFamily.bold, color: '#003833', fontVariant: ['tabular-nums'] },
  precoComPorcao: { flexDirection: 'row', alignItems: 'baseline', flexShrink: 1 },
  porPorcao: { fontSize: 14, fontFamily: fontFamily.semiBold, color: '#3d5a56' },
  verConta: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32, paddingLeft: 8 },
  verContaTexto: { fontSize: 13, fontFamily: fontFamily.bold, color: '#004d47' },
  entrou: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, backgroundColor: '#e3f8f4', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  entrouTexto: { color: '#003833', fontSize: 13, lineHeight: 18, fontFamily: fontFamily.semiBold },
  linhaVazia: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  precoVazio: { fontSize: 15, fontFamily: fontFamily.bold, color: '#c4ccca', fontVariant: ['tabular-nums'] },
  precoBloqueado: { fontSize: 17, lineHeight: 26, fontFamily: fontFamily.bold, color: '#7a5d07' },
  bloqueio: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, backgroundColor: '#fbf4dc', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  bloqueioTexto: { flex: 1, color: '#5e4806', fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular },
  entrouNota: { color: '#3d5a56', fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, marginTop: 2 },
  barra: { flexDirection: 'row', borderRadius: 8, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 24 },
  ponto: { width: 12, height: 12, borderRadius: 3 },
  linhaRotulo: { fontSize: 14, fontFamily: fontFamily.semiBold },
  linhaExplica: { fontSize: 12, fontFamily: fontFamily.regular, marginTop: 2, lineHeight: 17 },
  linhaValor: { fontSize: 14, fontFamily: fontFamily.bold, fontVariant: ['tabular-nums'] },
  contaTela: { flex: 1, backgroundColor: '#f4f6f5' },
  contaTopo: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12 },
  contaFechar: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  contaConteudo: { paddingHorizontal: 24, paddingBottom: 24, width: '100%', maxWidth: 520, alignSelf: 'center' },
  contaTitulo: { fontSize: 20, lineHeight: 26, fontFamily: fontFamily.extraBold || fontFamily.bold, color: '#003833' },
  contaSub: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 8 },
  contaLista: { marginTop: 16, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8e6', padding: 12 },
  contaTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#eef2f0', marginTop: 12, paddingTop: 10 },
  contaTotalT: { fontSize: 15, fontFamily: fontFamily.bold, color: '#1B2A27' },
  contaTotalV: { fontSize: 18, fontFamily: fontFamily.extraBold || fontFamily.bold, color: '#003833', fontVariant: ['tabular-nums'] },
  contaSecao: { fontSize: 15, lineHeight: 20, fontFamily: fontFamily.bold, color: '#003833', marginTop: 20 },
  contaNota: { fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5d6673', marginTop: 12 },
  contaAviso: { marginTop: 12, backgroundColor: '#fbf4dc', borderRadius: 10, padding: 12 },
  contaAvisoTexto: { flex: 1, fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: '#5e4806' },
  contaAvisoLink: { fontSize: 13, fontFamily: fontFamily.bold, color: '#004d47', textDecorationLine: 'underline' },
  contaRodape: { paddingHorizontal: 24, width: '100%', maxWidth: 520, alignSelf: 'center' },
  contaBotao: { minHeight: 40, borderRadius: 12, backgroundColor: '#004d47', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  contaBotaoTexto: { color: '#fff', fontSize: 14, fontFamily: fontFamily.semiBold },
});
