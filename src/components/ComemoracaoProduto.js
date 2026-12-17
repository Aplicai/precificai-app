/**
 * ComemoracaoProduto — comemoração do 2º e do 3º produto feitos pela jornada
 * (mockup X72, 17/12/2026). Tela cheia com confete, o preço do produto que
 * acabou de ficar pronto e o progresso "Faça 3 preços".
 *
 * Dois jeitos de usar:
 *
 * 1) Pedir de qualquer tela (o jeito recomendado para o fim da Entrada com
 *    { modo: 'proximo' }). O host montado no MainTabs mostra por cima de tudo:
 *
 *      import { pedirComemoracaoProduto } from '../../components/ComemoracaoProduto';
 *      pedirComemoracaoProduto({
 *        numero: 2,                                   // quantos produtos com preço a pessoa tem AGORA
 *        produto: { nome: 'Beijinho', preco: 2.65, lucro: 0.40 }, // lucro por venda (mesma conta do resultado)
 *      });
 *      navigation.navigate('MainTabs');               // opcional: a comemoração já cobre a tela
 *
 *    Só comemora 2 e 3 (o 1º tem a comemoração própria do onboarding); outros
 *    números são ignorados. Cada número comemora uma vez por aparelho.
 *    "Voltar para o início" leva ao Início; "Fazer o 3º agora" abre a Entrada
 *    com { modo: 'proximo' }.
 *
 * 2) Renderizar direto (controle total):
 *
 *      <ComemoracaoProduto visible numero={2} produto={...}
 *        onVoltar={() => ...} onFazerProximo={() => ...} />
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, Animated, Easing, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from './Icon';
import { textosComemoracaoProduto } from '../utils/comemoracaoProduto';
import { colors, spacing, fontFamily, borderRadius } from '../utils/theme';

const USA_DRIVER_NATIVO = Platform.OS !== 'web';
const CORES = [colors.coral, colors.yellow, colors.primarySoft, colors.primary, colors.primaryPale];
const CHAVE_VISTAS = 'comemoracao_produto_vistas'; // JSON [2, 3]

// ── Pedido global (o host no MainTabs escuta) ───────────────────────────
let pendente = null;
const ouvintes = new Set();

export function pedirComemoracaoProduto(dados) {
  const numero = Math.floor(Number(dados && dados.numero) || 0);
  if (numero !== 2 && numero !== 3) return false;
  let produto = (dados && dados.produto) || null;
  // O fim da Entrada pede com o lucro; logo depois a Jornada da Home vê o
  // novo preço e pede de novo, só com nome e preço. Não perde o lucro.
  const semLucro = !produto || !Number.isFinite(Number(produto.lucro)) || produto.lucro === null;
  if (semLucro && pendente && pendente.numero === numero && pendente.produto && Number.isFinite(Number(pendente.produto.lucro)) && pendente.produto.lucro !== null) {
    produto = pendente.produto;
  }
  pendente = { numero, produto, k: Date.now() };
  ouvintes.forEach((fn) => { try { fn(pendente); } catch (_) {} });
  return true;
}

function Confete({ ativo }) {
  const pecas = useMemo(() => Array.from({ length: 28 }, (_, i) => ({
    x: Math.random(),
    atraso: Math.random() * 600,
    giro: (Math.random() - 0.5) * 540,
    cor: CORES[i % CORES.length],
    larg: 8 + Math.round(Math.random() * 4),
    anim: new Animated.Value(0),
  })), [ativo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ativo) return undefined;
    const a = Animated.parallel(pecas.map((p) => Animated.timing(p.anim, {
      toValue: 1, duration: 2600, delay: p.atraso, easing: Easing.out(Easing.quad), useNativeDriver: USA_DRIVER_NATIVO,
    })));
    a.start();
    return () => a.stop();
  }, [ativo, pecas]);
  if (!ativo) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pecas.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', top: -16, left: `${Math.round(p.x * 94)}%`,
            width: p.larg, height: p.larg * 1.6, borderRadius: 2, backgroundColor: p.cor,
            opacity: p.anim.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: p.anim.interpolate({ inputRange: [0, 1], outputRange: [0, 620] }) },
              { rotate: p.anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.giro}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

export default function ComemoracaoProduto({ visible, numero = 2, produto = null, onVoltar, onFazerProximo }) {
  const insets = useSafeAreaInsets();
  const t = textosComemoracaoProduto({ numero, produto });
  const entrada = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) { entrada.setValue(0); return; }
    Animated.spring(entrada, { toValue: 1, friction: 6, tension: 60, useNativeDriver: USA_DRIVER_NATIVO }).start();
  }, [visible, entrada]);

  return (
    <Modal visible={!!visible} animationType="fade" onRequestClose={onVoltar} statusBarTranslucent>
      <View style={[styles.tela, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }]}>
        <Confete ativo={!!visible} />
        <View style={styles.meio}>
          <Animated.View style={[styles.icones, { transform: [{ scale: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: entrada }]}>
            {t.progresso > 1 ? (
              <View style={[styles.circulo, styles.circuloAnterior]}>
                <Icon name="cookie" size={40} color={colors.primary} duotone />
              </View>
            ) : null}
            <View style={[styles.circulo, styles.circuloAtual, t.progresso > 1 && { marginLeft: -22 }]}>
              <Icon name="cookie" size={44} color="#fff" weight="fill" />
            </View>
          </Animated.View>
          <Text style={styles.titulo} accessibilityRole="header">{t.titulo}</Text>
          {t.valores ? (
            <View style={styles.valores} accessibilityLabel={t.detalhe}>
              <Text style={styles.valoresNome} numberOfLines={2}>{t.valores.nome}</Text>
              <View style={styles.valoresLinha}>
                <View style={styles.valorCelula}>
                  <Text style={styles.valorRotulo}>Preço</Text>
                  <Text style={styles.valorNumero}>{t.valores.preco}</Text>
                </View>
                <View style={[styles.valorCelula, styles.valorCelulaBorda]}>
                  <Text style={styles.valorRotulo}>{t.valores.prejuizo ? 'Prejuízo em cada' : 'Lucro em cada'}</Text>
                  <Text style={[styles.valorNumero, { color: t.valores.prejuizo ? colors.error : colors.success }]}>{t.valores.lucro}</Text>
                </View>
              </View>
            </View>
          ) : t.detalhe ? <Text style={styles.detalhe}>{t.detalhe}</Text> : null}

          <View style={styles.cartao}>
            <View style={styles.cartaoTopo}>
              <Text style={styles.cartaoRotulo}>{t.rotuloProgresso}</Text>
              <Text style={styles.cartaoConta}>{t.progresso} de {t.total}</Text>
            </View>
            <View style={styles.barraFundo} accessibilityLabel={`${t.progresso} de ${t.total} preços`}>
              <View style={[styles.barra, { width: `${(t.progresso / t.total) * 100}%` }]} />
            </View>
            <Text style={styles.cartaoTexto}>{t.textoProgresso}</Text>
          </View>
        </View>

        <View style={styles.rodape}>
          <TouchableOpacity style={styles.botao} onPress={onVoltar} activeOpacity={0.85} accessibilityRole="button">
            <Text style={styles.botaoTexto}>Voltar para o início</Text>
            <Icon name="arrow-right" size={20} color="#fff" style={{ marginLeft: 8 }} />
          </TouchableOpacity>
          {t.botaoProximo && onFazerProximo ? (
            <TouchableOpacity style={styles.link} onPress={onFazerProximo} accessibilityRole="button">
              <Text style={styles.linkTexto}>{t.botaoProximo}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

/**
 * Host: montado UMA vez (MainTabs). Mostra a comemoração pedida por
 * pedirComemoracaoProduto, uma vez por número em cada aparelho.
 * @param {{ navigation: object }} props navigation do RootStack (MainTabs)
 */
export function ComemoracaoProdutoHost({ navigation }) {
  const [atual, setAtual] = useState(null);
  useEffect(() => {
    const ouvir = async (pedido) => {
      if (!pedido) return;
      let vistas = [];
      try { vistas = JSON.parse((await AsyncStorage.getItem(CHAVE_VISTAS)) || '[]'); } catch (_) { vistas = []; }
      if (!Array.isArray(vistas)) vistas = [];
      if (vistas.includes(pedido.numero)) { if (pendente === pedido) pendente = null; return; }
      // Só marca como vista e solta o pedido ao FECHAR: o fim da Entrada faz
      // reset da navegação, o MainTabs é recriado e o host novo precisa
      // encontrar o pedido ainda pendente (antes ele se perdia no remount).
      setAtual(pedido);
    };
    ouvintes.add(ouvir);
    if (pendente) ouvir(pendente);
    return () => { ouvintes.delete(ouvir); };
  }, []);

  const fechar = () => {
    setAtual((a) => {
      if (a) {
        AsyncStorage.getItem(CHAVE_VISTAS).then((v) => {
          let vistas = [];
          try { vistas = JSON.parse(v || '[]'); } catch (_) { vistas = []; }
          if (!Array.isArray(vistas)) vistas = [];
          if (!vistas.includes(a.numero)) AsyncStorage.setItem(CHAVE_VISTAS, JSON.stringify([...vistas, a.numero])).catch(() => {});
        }).catch(() => {});
      }
      return null;
    });
    pendente = null;
  };
  const voltar = () => {
    fechar();
    try { navigation && navigation.navigate('MainTabs', { screen: 'Início', params: { screen: 'HomeMain' } }); } catch (_) {}
  };
  const proximo = () => {
    fechar();
    try { navigation && navigation.navigate('Entrada', { modo: 'proximo', k: Date.now() }); } catch (_) {}
  };
  return (
    <ComemoracaoProduto
      visible={!!atual}
      numero={atual ? atual.numero : 2}
      produto={atual ? atual.produto : null}
      onVoltar={voltar}
      onFazerProximo={proximo}
    />
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.lg },
  meio: { flex: 1, justifyContent: 'center', alignItems: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' },
  icones: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  circulo: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  circuloAnterior: { backgroundColor: colors.surfaceTint },
  circuloAtual: { backgroundColor: colors.primary },
  titulo: { fontSize: 28, lineHeight: 34, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, textAlign: 'center' },
  detalhe: { fontSize: 16, lineHeight: 24, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm },
  valores: {
    alignSelf: 'stretch', backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border, paddingVertical: spacing.md, paddingHorizontal: spacing.md, marginTop: spacing.md,
  },
  valoresNome: { fontSize: 15, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary, textAlign: 'center' },
  valoresLinha: { flexDirection: 'row', marginTop: 10 },
  valorCelula: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  valorCelulaBorda: { borderLeftWidth: 1, borderLeftColor: colors.border },
  valorRotulo: { fontSize: 13, fontFamily: fontFamily.medium, color: colors.textSecondary, textAlign: 'center' },
  valorNumero: { fontSize: 24, lineHeight: 30, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
  cartao: {
    alignSelf: 'stretch', backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md + 4, marginTop: spacing.lg,
  },
  cartaoTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cartaoRotulo: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary, letterSpacing: 0.6 },
  cartaoConta: { fontSize: 13, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.textSecondary },
  barraFundo: { height: 8, borderRadius: 4, backgroundColor: colors.border, marginTop: 10, overflow: 'hidden' },
  barra: { height: 8, borderRadius: 4, backgroundColor: colors.primarySoft },
  cartaoTexto: { fontSize: 15, lineHeight: 22, fontFamily: fontFamily.regular, color: colors.text, marginTop: 12 },
  rodape: { maxWidth: 480, width: '100%', alignSelf: 'center' },
  botao: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary, borderRadius: borderRadius.lg, minHeight: 56,
  },
  botaoTexto: { color: '#fff', fontSize: 17, fontFamily: fontFamily.bold, fontWeight: '700' },
  link: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: spacing.md, minHeight: 44 },
  linkTexto: { color: colors.primary, fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700', textDecorationLine: 'underline' },
});
