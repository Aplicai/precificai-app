import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** true quando o sistema pede "reduzir movimento" (iOS/Android/web). */
export function useReduzirMovimento() {
  const [reduzir, setReduzir] = useState(false);
  useEffect(() => {
    let vivo = true;
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.matchMedia) return undefined;
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const atualizar = () => { if (vivo) setReduzir(!!mq.matches); };
      atualizar();
      mq.addEventListener?.('change', atualizar);
      return () => { vivo = false; mq.removeEventListener?.('change', atualizar); };
    }
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (vivo) setReduzir(!!v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => setReduzir(!!v));
    return () => { vivo = false; sub?.remove?.(); };
  }, []);
  return reduzir;
}

export default useReduzirMovimento;
