/**
 * Teclado no app instalado (Android/iOS).
 *
 * O Android do app é edge-to-edge (Expo SDK 54 / RN 0.81): a janela não encolhe
 * sozinha quando o teclado abre (adjustResize não vale com edge-to-edge), nem a
 * da tela nem a do <Modal>. Sem ajuste, o teclado cobre os campos das folhas e
 * janelas. O KeyboardAvoidingView com 'padding' mede o teclado pelos eventos do
 * RN e empurra o conteúdo para cima nas duas plataformas.
 *
 *   <Modal ...>
 *     <TecladoNoModal>
 *       <TouchableOpacity style={styles.overlay} ...>  // overlay com flex: 1
 *
 * No web nada muda: o componente devolve os filhos sem embrulho (no navegador
 * quem cuida do teclado é o useKeyboardInset).
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TecladoAbertoContext = createContext(false);

/** Comportamento para os KeyboardAvoidingView que já existem nas telas. */
export const COMPORTAMENTO_TECLADO = Platform.OS === 'web' ? undefined : 'padding';

/**
 * keyboardShouldPersistTaps dos ScrollViews dentro de folhas/janelas: no app,
 * tocar num botão com o teclado aberto já aciona o botão (antes o 1º toque só
 * fechava o teclado). No web fica o padrão de antes.
 */
export const TOQUES_COM_TECLADO = Platform.OS === 'web' ? undefined : 'handled';

/**
 * Altura do teclado aberto (0 com ele fechado), pelos eventos do RN.
 * Tour 9 (G05/H16b): o KeyboardAvoidingView 'padding' dentro do <Modal>
 * edge-to-edge do Android mede o próprio frame contra o topo do teclado; ao
 * FECHAR o teclado sobrava ~45 px (a barra de navegação) de padding — a folha
 * ficava levantada, com a barra de abas aparecendo por baixo, e a folha
 * parava de rolar. Aqui o recuo é exatamente a altura do teclado e volta a 0
 * no keyboardDidHide.
 */
export function useAlturaTeclado() {
  const [altura, setAltura] = useState(0);
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEvt, (e) => {
      const h = e?.endCoordinates?.height;
      setAltura(Number.isFinite(h) && h > 0 ? h : 0);
    });
    const h = Keyboard.addListener(hideEvt, () => setAltura(0));
    return () => { s.remove(); h.remove(); };
  }, []);
  return altura;
}

export default function TecladoNoModal({ children }) {
  const altura = useAlturaTeclado();
  const insets = useSafeAreaInsets();
  if (Platform.OS === 'web') return children;
  // O <Modal> ocupa a tela inteira (edge-to-edge). No Android a altura do
  // evento NÃO inclui a barra de navegação (ReactRootView: ime - systemBars),
  // então somamos o inset de baixo. Fundo escuro no recuo para não aparecer a
  // tela de trás.
  const recuo = altura > 0 ? altura + (Platform.OS === 'android' ? (insets?.bottom || 0) : 0) : 0;
  return (
    <TecladoAbertoContext.Provider value={altura > 0}>
      <View style={{ flex: 1, paddingBottom: recuo, backgroundColor: recuo > 0 ? 'rgba(0,0,0,0.5)' : 'transparent' }}>
        {children}
      </View>
    </TecladoAbertoContext.Provider>
  );
}

/**
 * Margem de baixo para rodapés de folhas/janelas no app: a altura da barrinha
 * de gestos / navegação do sistema (safe area), ou 0 com o teclado aberto
 * dentro de um TecladoNoModal (aí o teclado já cobre essa faixa). No web: 0.
 */
export function useRecuoInferior() {
  const insets = useSafeAreaInsets();
  const tecladoAberto = useContext(TecladoAbertoContext);
  if (Platform.OS === 'web' || tecladoAberto) return 0;
  return insets?.bottom || 0;
}

/**
 * Rodapé (botões) de folha/janela que fica acima da barrinha de gestos do
 * Android/iPhone: soma useRecuoInferior() ao paddingBottom do estilo.
 * Precisa estar DENTRO do <TecladoNoModal> para saber do teclado.
 */
export function RodapeSeguro({ style, children, ...rest }) {
  const recuo = useRecuoInferior();
  const plano = StyleSheet.flatten(style) || {};
  const base = plano.paddingBottom ?? plano.paddingVertical ?? plano.padding ?? 0;
  return (
    <View style={[style, recuo > 0 && { paddingBottom: base + recuo }]} {...rest}>
      {children}
    </View>
  );
}

/**
 * Para telas com cabeçalho (o conteúdo não começa no topo da janela): mede onde
 * a área começa na janela e passa como keyboardVerticalOffset, senão o
 * KeyboardAvoidingView erra pela altura do cabeçalho. No web devolve os filhos.
 *
 *   <TelaComTeclado><ScrollView style={{ flex: 1 }}>...</ScrollView></TelaComTeclado>
 */
export function TelaComTeclado({ children }) {
  const ref = useRef(null);
  const [topo, setTopo] = useState(0);
  const alturaTeclado = useAlturaTeclado();
  const insets = useSafeAreaInsets();
  const medir = useCallback(() => {
    try {
      ref.current?.measureInWindow?.((_x, y) => { if (Number.isFinite(y)) setTopo(Math.max(0, y)); });
    } catch (_) {}
  }, []);
  if (Platform.OS === 'web') return children;
  // Tour 10 (A03b): no Android edge-to-edge o KeyboardAvoidingView com offset
  // deixava o rodapé (botão Continuar do "Seu negócio") meio atrás do teclado,
  // porque a altura do evento não inclui a barra de navegação. Aqui é o mesmo
  // recuo do TecladoNoModal (validado no aparelho): teclado + barra de baixo.
  // Errar para mais só deixa uma folga; errar para menos esconde o botão.
  if (Platform.OS === 'android') {
    const recuo = alturaTeclado > 0 ? alturaTeclado + (insets?.bottom || 0) : 0;
    return (
      <TecladoAbertoContext.Provider value={alturaTeclado > 0}>
        <View style={{ flex: 1, paddingBottom: recuo }}>
          {children}
        </View>
      </TecladoAbertoContext.Provider>
    );
  }
  return (
    <View ref={ref} style={{ flex: 1 }} collapsable={false} onLayout={medir}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={topo}>
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
