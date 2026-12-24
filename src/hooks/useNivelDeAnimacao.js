/**
 * useNivelDeAnimacao (rodada UX 1.0.1): "quanto mais a pessoa vê, menos anima".
 * Conta uma vez a cada vez que `ativo` liga quantas vezes a animação `chave`
 * já apareceu neste aparelho e devolve nivelDeAnimacao (src/utils/movimento.js):
 * 'completa' nas 3 primeiras, depois 'discreta'; 'nenhuma' com "reduzir
 * movimento". `null` enquanto lê (quem chama não anima ainda: sem flash).
 * Falha/demora do AsyncStorage → conta como primeira vez (comemoração completa).
 */
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nivelDeAnimacao, registrarUso } from '../utils/movimento';

const PRAZO_LEITURA_MS = 600;

/** true/false quando o aparelho pede menos movimento; null enquanto não sabe. */
export function useReduzirMovimentoOuNull() {
  const [reduzir, setReduzir] = useState(null);
  useEffect(() => {
    let vivo = true;
    let sub = null;
    try {
      Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.())
        .then((v) => { if (vivo) setReduzir(!!v); })
        .catch(() => { if (vivo) setReduzir(false); });
      sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => setReduzir(!!v));
    } catch (_) {
      setReduzir(false);
    }
    return () => { vivo = false; try { sub?.remove?.(); } catch (_) {} };
  }, []);
  return reduzir;
}

export default function useNivelDeAnimacao(chave, ativo = true) {
  const reduzir = useReduzirMovimentoOuNull();
  const [vezes, setVezes] = useState(chave ? null : 0);
  const contou = useRef(false);
  useEffect(() => {
    if (!chave) return;
    // Fechou: a próxima vez que abrir conta de novo.
    if (!ativo) { contou.current = false; return; }
    if (contou.current) return;
    contou.current = true;
    setVezes(null);
    const prazo = new Promise((r) => setTimeout(() => r(0), PRAZO_LEITURA_MS));
    Promise.race([registrarUso(chave, AsyncStorage), prazo])
      .then((n) => setVezes(n))
      .catch(() => setVezes(0));
  }, [chave, ativo]);
  if (reduzir === null) return null;
  if (reduzir) return 'nenhuma';
  if (vezes === null) return null;
  return nivelDeAnimacao(vezes, false);
}
