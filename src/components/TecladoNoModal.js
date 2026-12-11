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
import React, { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

/** Comportamento para os KeyboardAvoidingView que já existem nas telas. */
export const COMPORTAMENTO_TECLADO = Platform.OS === 'web' ? undefined : 'padding';

/**
 * keyboardShouldPersistTaps dos ScrollViews dentro de folhas/janelas: no app,
 * tocar num botão com o teclado aberto já aciona o botão (antes o 1º toque só
 * fechava o teclado). No web fica o padrão de antes.
 */
export const TOQUES_COM_TECLADO = Platform.OS === 'web' ? undefined : 'handled';

export default function TecladoNoModal({ children }) {
  if (Platform.OS === 'web') return children;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      {children}
    </KeyboardAvoidingView>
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
  const medir = useCallback(() => {
    try {
      ref.current?.measureInWindow?.((_x, y) => { if (Number.isFinite(y)) setTopo(Math.max(0, y)); });
    } catch (_) {}
  }, []);
  if (Platform.OS === 'web') return children;
  return (
    <View ref={ref} style={{ flex: 1 }} collapsable={false} onLayout={medir}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={topo}>
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
