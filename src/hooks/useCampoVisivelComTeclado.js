import { useEffect, useRef, useCallback } from 'react';
import { Keyboard, Platform, TextInput, Dimensions } from 'react-native';

/**
 * Tour 13 (H26b): em "Mais ajustes" do Delivery, com o teclado aberto, a tela
 * mudava de lugar DEPOIS que o teclado abria (o recuo do TelaComTeclado entra
 * no keyboardDidShow) e o toque seguinte caía no campo de cima (o valor das
 * "Unidades" foi parar no Cupom).
 *
 * Aqui a rolagem acontece UMA vez, logo depois que o teclado termina de abrir
 * (ou quando outro campo ganha o foco com ele aberto): se o campo focado ficou
 * atrás do teclado, rola só o necessário para ele aparecer. Nada rola durante
 * o toque, então o próximo toque cai onde a pessoa vê.
 *
 * Uso: const rolagem = useCampoVisivelComTeclado(scrollRef);
 *      <ScrollView ref={scrollRef} onScroll={rolagem.onScroll} scrollEventThrottle={16} ...>
 *      <TextInput onFocus={rolagem.aoFocar} ...>   (opcional; o teclado abrindo já cobre o 1º foco)
 */
const FOLGA = 24;
const ESPERA_LAYOUT_MS = 80;

export default function useCampoVisivelComTeclado(scrollRef) {
  const yRef = useRef(0);
  const tecladoRef = useRef(0);
  const timerRef = useRef(null);

  const garantirVisivel = useCallback(() => {
    if (Platform.OS === 'web') return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const alturaTeclado = tecladoRef.current;
      if (!alturaTeclado) return;
      let input = null;
      try { input = TextInput.State.currentlyFocusedInput?.(); } catch (_) { input = null; }
      if (!input || typeof input.measureInWindow !== 'function') return;
      input.measureInWindow((_x, y, _w, h) => {
        if (!Number.isFinite(y) || !Number.isFinite(h)) return;
        const limite = Dimensions.get('window').height - alturaTeclado - FOLGA;
        const fundo = y + h;
        if (fundo <= limite) return;
        scrollRef.current?.scrollTo?.({ y: Math.max(0, yRef.current + (fundo - limite)), animated: true });
      });
    }, ESPERA_LAYOUT_MS);
  }, [scrollRef]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEvt, (e) => {
      const h = e?.endCoordinates?.height;
      tecladoRef.current = Number.isFinite(h) && h > 0 ? h : 0;
      garantirVisivel();
    });
    const h = Keyboard.addListener(hideEvt, () => { tecladoRef.current = 0; });
    return () => {
      s.remove(); h.remove();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [garantirVisivel]);

  const onScroll = useCallback((e) => {
    yRef.current = e?.nativeEvent?.contentOffset?.y || 0;
  }, []);

  // Outro campo focado com o teclado JÁ aberto (não há novo keyboardDidShow).
  const aoFocar = useCallback(() => {
    if (tecladoRef.current) garantirVisivel();
  }, [garantirVisivel]);

  return { onScroll, aoFocar };
}
