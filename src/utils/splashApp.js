/**
 * Abertura nativa (expo-splash-screen): segura ao carregar o app e esconde
 * quando a 1ª tela de verdade desenhou. No navegador não faz nada.
 * Regras (prazo, uma vez só) em src/utils/splashControle.js.
 */
import { Platform } from 'react-native';
import { criarControleSplash } from './splashControle';

let SplashScreen = null;
if (Platform.OS !== 'web') {
  try { SplashScreen = require('expo-splash-screen'); } catch (_) { SplashScreen = null; }
}

const controle = criarControleSplash({
  esconder: () => (SplashScreen ? SplashScreen.hideAsync() : undefined),
});

/** Chamar no carregamento do módulo do App (antes do 1º render). */
export function segurarSplash() {
  if (!SplashScreen) return;
  try {
    const r = SplashScreen.preventAutoHideAsync();
    if (r && typeof r.catch === 'function') r.catch(() => {});
  } catch (_) { /* sem a abertura nativa: segue */ }
  controle.segurar();
}

/**
 * `atrasoMs`: respiro para uma tela carregada sob demanda (React.lazy).
 * A tela de verdade terminou o layout: esconde no próximo quadro (já
 * desenhada por baixo). Idempotente: só a 1ª chamada vale.
 */
export function liberarSplash({ atrasoMs = 0 } = {}) {
  if (!SplashScreen || controle.liberado()) return;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
  const esconder = () => raf(() => controle.liberar());
  if (atrasoMs > 0) setTimeout(esconder, atrasoMs);
  else esconder();
}
