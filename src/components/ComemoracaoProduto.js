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
import { View, Text, Modal, TouchableOpacity, StyleSheet, Animated, Easing, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from './Icon';
import PreciSvg, { PreciSegura } from './preci/PreciSvg';
import PreciBalao from './preci/PreciBalao';
import { DURACAO_CONFETE } from './onboarding/Comemoracao';
import useNivelDeAnimacao from '../hooks/useNivelDeAnimacao';
import { nivelDaComemoracao } from '../utils/pulsoSucesso';
import { textosComemoracaoProduto, pedidoNaTela, layoutCobreAJanela, PRAZO_LAYOUT_COMEMORACAO_MS, produtoComPrecoCerto } from '../utils/comemoracaoProduto';
import { colors, spacing, fontFamily, borderRadius } from '../utils/theme';

const USA_DRIVER_NATIVO = Platform.OS !== 'web';
const CORES = [colors.coral, colors.yellow, colors.primarySoft, colors.primary, colors.primaryPale];
const CHAVE_VISTAS = 'comemoracao_produto_vistas'; // JSON [2, 3]

// ── Pedido global (o host no MainTabs escuta) ───────────────────────────
let pendente = null;
const ouvintes = new Set();

/** Há comemoração pedida/aberta agora? (outros convites esperam a vez) */
/** Tour v6 (337): pedido da conta que saiu não abre para a próxima. */
export function descartarComemoracaoPendente() { pendente = null; }

export function comemoracaoEmAndamento() {
  return !!pendente;
}

export function pedirComemoracaoProduto(dados) {
  const numero = Math.floor(Number(dados && dados.numero) || 0);
  if (numero !== 2 && numero !== 3) return false;
  let produto = (dados && dados.produto) || null;
  // Tour v5 (198): produto com prejuízo não é "preço certo": sem festa.
  if (produto && produto.lucro != null && Number(produto.preco) > 0 && !produtoComPrecoCerto(produto)) return false;
  // O fim da Entrada pede com o lucro; logo depois a Jornada da Home vê o
  // novo preço e pede de novo, só com nome e preço. Não perde o lucro.
  const semLucro = !produto || !Number.isFinite(Number(produto.lucro)) || produto.lucro === null;
  if (semLucro && pendente && pendente.numero === numero && pendente.produto && Number.isFinite(Number(pendente.produto.lucro)) && pendente.produto.lucro !== null) {
    produto = pendente.produto;
  }
  pendente = { numero, produto, k: Date.now(), imediato: !!(dados && dados.imediato) };
  // Tour 13 (B08b): pedido "imediato" (fim da Entrada, logo antes do reset)
  // não vai para o host de agora (ele vai ser desmontado): o host do MainTabs
  // novo já nasce com a comemoração aberta, sem a Home piscar no meio.
  if (pendente.imediato) {
    // Rede de segurança: se nenhum host novo pegou o pedido (o MainTabs não
    // foi recriado), os hosts de agora mostram como antes.
    const p = pendente;
    setTimeout(() => {
      if (pendente === p && !p.tomado) ouvintes.forEach((fn) => { try { fn({ ...p, imediato: false }); } catch (_) {} });
    }, 800);
    return true;
  }
  ouvintes.forEach((fn) => { try { fn(pendente); } catch (_) {} });
  return true;
}

/** Tour 13 (B08b): a comemoração do número `numero` já foi vista neste aparelho? */
export async function comemoracaoJaVista(numero) {
  try {
    const vistas = JSON.parse((await AsyncStorage.getItem(CHAVE_VISTAS)) || '[]');
    return Array.isArray(vistas) && vistas.includes(Number(numero));
  } catch (_) {
    return false;
  }
}

// Rodada 5 (B11/A56): confete leve, ~1,2 s, e nada com "reduzir movimento".
// Rodada UX 1.0.1: quem chama decide (nivelDaComemoracao).
function Confete({ ativo }) {
  const pecas = useMemo(() => Array.from({ length: 24 }, (_, i) => ({
    x: Math.random(),
    atraso: Math.random() * 150,
    giro: (Math.random() - 0.5) * 540,
    cor: CORES[i % CORES.length],
    larg: 8 + Math.round(Math.random() * 4),
    anim: new Animated.Value(0),
  })), [ativo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ativo) return undefined;
    const a = Animated.parallel(pecas.map((p) => Animated.timing(p.anim, {
      toValue: 1, duration: DURACAO_CONFETE - 150, delay: p.atraso, easing: Easing.out(Easing.quad), useNativeDriver: USA_DRIVER_NATIVO,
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
              { translateY: p.anim.interpolate({ inputRange: [0, 1], outputRange: [0, 480] }) },
              { rotate: p.anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.giro}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

export default function ComemoracaoProduto({ visible, numero = 2, produto = null, onVoltar, onFazerProximo, semFade = false }) {
  const insets = useSafeAreaInsets();
  const t = textosComemoracaoProduto({ numero, produto });
  const entrada = useRef(new Animated.Value(0)).current;
  const { height: alturaJanela } = useWindowDimensions();
  // Rodada UX 1.0.1: completa nas 3 primeiras vezes; depois sem confete nem
  // escala (só o pulinho da Precí); "reduzir movimento": tudo parado.
  const nivel = useNivelDeAnimacao('comemoracao:produto', !!visible);
  const festa = nivelDaComemoracao(nivel);
  // Tour 18 (rodada 19): fundo opaco desde o 1º quadro e conteúdo invisível
  // até a medida cobrir a janela (ver layoutCobreAJanela).
  const [medido, setMedido] = useState(false);
  const prazoRef = useRef(null);
  useEffect(() => {
    if (!visible) { entrada.setValue(0); setMedido(false); return; }
    if (nivel === null) return; // ainda lendo: espera para não dar um pulo à toa
    if (!festa.escala) { entrada.setValue(1); return; }
    entrada.setValue(0);
    Animated.spring(entrada, { toValue: 1, friction: 6, tension: 60, useNativeDriver: USA_DRIVER_NATIVO }).start();
  }, [visible, entrada, nivel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (prazoRef.current) clearTimeout(prazoRef.current); }, []);
  const aoMedir = (ev) => {
    if (medido) return;
    const h = ev?.nativeEvent?.layout?.height;
    if (layoutCobreAJanela(h, alturaJanela)) {
      if (prazoRef.current) { clearTimeout(prazoRef.current); prazoRef.current = null; }
      setMedido(true);
    } else if (!prazoRef.current) {
      prazoRef.current = setTimeout(() => { prazoRef.current = null; setMedido(true); }, PRAZO_LAYOUT_COMEMORACAO_MS);
    }
  };

  return (
    <Modal visible={!!visible} animationType={semFade || nivel === 'nenhuma' ? 'none' : 'fade'} onRequestClose={onVoltar} statusBarTranslucent>
      <View style={styles.fundo} onLayout={aoMedir}>
      <View style={[styles.tela, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg, opacity: medido ? 1 : 0 }]}>
        <Confete ativo={!!visible && festa.confete} />
        <View style={styles.meio}>
          <Animated.View style={[styles.icones, { transform: [{ scale: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: entrada }]}>
            {/* A Precí comemora o preço (decorativa); sem o desenho, o selo de sempre. */}
            <PreciSegura reserva={<View style={[styles.circulo, styles.circuloAtual]}><Icon name="award" size={24} color="#fff" duotone={false} /></View>}>
              <PreciSvg tamanho={120} pose={t.valores && t.valores.prejuizo ? 'parada' : 'comemorando'} gatilho={numero} gesto={nivel === null ? null : festa.gesto} />
            </PreciSegura>
          </Animated.View>
          <Text style={styles.titulo} accessibilityRole="header">{t.titulo}</Text>
          {/* Tour v5 (198): a Precí felicita (o prejuízo nem chega aqui). */}
          {t.fala && !(t.valores && t.valores.prejuizo) ? (
            <PreciBalao texto={t.fala} rabo="nenhum" compacto style={styles.fala} />
          ) : null}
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
            <Icon name="arrow-right" size={16} color="#fff" style={{ marginLeft: 8 }} />
          </TouchableOpacity>
          {t.botaoProximo && onFazerProximo ? (
            <TouchableOpacity style={styles.link} onPress={onFazerProximo} accessibilityRole="button">
              <Text style={styles.linkTexto}>{t.botaoProximo}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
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
  // Pedido imediato (já conferido como não visto por quem pediu): abre no
  // 1º quadro, sem esperar o AsyncStorage nem o fade.
  const [atual, setAtual] = useState(() => {
    if (!(pendente && pendente.imediato)) return null;
    pendente.tomado = true;
    return pendente;
  });
  const semFade = !!(atual && atual.imediato);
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
      // Tour 17 (rodada 18): a Jornada da Home nova pede o MESMO número logo
      // depois do pedido imediato. Trocar o objeto mudava o animationType do
      // Modal ('none' → 'fade'): no Android isso recria o diálogo, a Home
      // aparecia por um quadro e a festa entrava de novo. Mesmo número aberto:
      // fica o que já está na tela.
      setAtual((a) => pedidoNaTela(a, pedido));
    };
    ouvintes.add(ouvir);
    if (pendente && !pendente.imediato) ouvir(pendente);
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
      semFade={semFade}
    />
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: colors.background },
  tela: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.lg },
  meio: { flex: 1, justifyContent: 'center', alignItems: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' },
  icones: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  circulo: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  circuloAnterior: { backgroundColor: colors.surfaceTint },
  circuloAtual: { backgroundColor: colors.primary },
  titulo: { fontSize: 20, lineHeight: 26, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary, textAlign: 'center' },
  detalhe: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm },
  valores: {
    alignSelf: 'stretch', backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border, paddingVertical: 12, paddingHorizontal: 12, marginTop: 12,
  },
  valoresNome: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary, textAlign: 'center' },
  valoresLinha: { flexDirection: 'row', marginTop: 6 },
  valorCelula: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  valorCelulaBorda: { borderLeftWidth: 1, borderLeftColor: colors.border },
  valorRotulo: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.textSecondary, textAlign: 'center' },
  valorNumero: { fontSize: 18, lineHeight: 24, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
  cartao: {
    alignSelf: 'stretch', backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border, padding: 12, marginTop: 12,
  },
  cartaoTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cartaoRotulo: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.textSecondary },
  fala: { alignSelf: 'stretch', marginTop: 10 },
  cartaoConta: { fontSize: 12, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.textSecondary },
  barraFundo: { height: 6, borderRadius: 3, backgroundColor: colors.border, marginTop: 8, overflow: 'hidden' },
  barra: { height: 6, borderRadius: 3, backgroundColor: colors.primarySoft },
  cartaoTexto: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: colors.text, marginTop: 8 },
  rodape: { maxWidth: 480, width: '100%', alignSelf: 'center' },
  botao: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary, borderRadius: 12, minHeight: 40,
  },
  botaoTexto: { color: '#fff', fontSize: 14, fontFamily: fontFamily.bold, fontWeight: '700' },
  link: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: spacing.md, minHeight: 40 },
  linkTexto: { color: colors.primary, fontSize: 13, fontFamily: fontFamily.bold, fontWeight: '700', textDecorationLine: 'underline' },
});
