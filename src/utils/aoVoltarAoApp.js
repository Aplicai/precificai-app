/**
 * Equivalentes do app instalado para os eventos de aba do navegador.
 *
 *   visibilitychange (aba voltou)  → aoVoltarAoApp(fn): app volta para 'active'
 *   pagehide (aba vai fechar)      → aoSairDoApp(fn):   app vai para 'background'
 *
 * No web não fazem nada (lá as telas já escutam os eventos do documento) e
 * devolvem uma função de parar vazia.
 */
import { AppState, Platform } from 'react-native';

const nada = () => {};

export function aoVoltarAoApp(fn) {
  if (Platform.OS === 'web' || !AppState?.addEventListener) return nada;
  let anterior = AppState.currentState;
  const sub = AppState.addEventListener('change', (estado) => {
    const voltou = estado === 'active' && (anterior === 'background' || anterior === 'inactive');
    anterior = estado;
    if (voltou) { try { fn(); } catch (_) {} }
  });
  return () => { try { sub?.remove?.(); } catch (_) {} };
}

export function aoSairDoApp(fn) {
  if (Platform.OS === 'web' || !AppState?.addEventListener) return nada;
  const sub = AppState.addEventListener('change', (estado) => {
    if (estado === 'background') { try { fn(); } catch (_) {} }
  });
  return () => { try { sub?.remove?.(); } catch (_) {} };
}
