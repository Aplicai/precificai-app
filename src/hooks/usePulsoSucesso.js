/**
 * usePulsoSucesso (rodada UX 1.0.1): o "pulso" de sucesso para botões Salvar
 * feitos à mão nas telas.
 *
 *   const pulso = usePulsoSucesso();
 *   <PressableAnimado style={[styles.btn, pulso.estilo]} onPressIn={pulso.aoPressionar}
 *     onPressOut={pulso.aoSoltar} disabled={saving || pulso.mostrando} ... />
 *   // depois da gravação CONFIRMADA (nunca no erro):
 *   await pulso.pulsar();   // resolve depois do pulso (já com reduzir movimento)
 *   navigation.goBack();
 *
 * `pulso.mostrando` fica true por 1,2 s (rótulo "✓ Salvo"); `pulsar()` resolve
 * depois de o rótulo ser pintado + 600 ms (esperaAntesDeSair). Se a tela desmontar
 * durante a espera, a promessa de `pulsar()` não resolve (o que vem depois não
 * roda). Regras puras em
 * src/utils/pulsoSucesso.js.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable } from 'react-native';
import { useReduzirMovimento } from './useReduzirMovimento';
import { etapasDoPulso, esperaAntesDeSair, criarEspera, TEMPO_SALVO_MS } from '../utils/pulsoSucesso';

/** Resolve depois do próximo quadro pintado (setState já na tela). */
function esperarPintura() {
  return new Promise((resolve) => {
    let feito = false;
    const fim = () => { if (!feito) { feito = true; resolve(); } };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(fim));
    setTimeout(fim, 100);
  });
}

/** Pressable que aceita estilo animado (array, não função). */
export const PressableAnimado = Animated.createAnimatedComponent(Pressable);

/** "Apertou" (instantâneo, sem animação: feedback em < 100 ms). */
export const ESCALA_PRESSIONADO = 0.97;
export const OPACIDADE_PRESSIONADO = 0.8;

export default function usePulsoSucesso() {
  const reduzir = useReduzirMovimento();
  const escala = useRef(new Animated.Value(1)).current;
  const opacidade = useRef(new Animated.Value(1)).current;
  const [mostrando, setMostrando] = useState(false);
  const mostrandoRef = useRef(false);
  const timer = useRef(null);
  const animRef = useRef(null);
  // Revisão UX (7): a tela sumiu no meio do pulso → cancela a espera; o
  // `await pulsar()` não continua (nada de navegar/fechar desmontado).
  const montadoRef = useRef(true);
  const esperasRef = useRef(new Set());

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      if (timer.current) clearTimeout(timer.current);
      animRef.current?.stop?.();
      esperasRef.current.forEach((e) => e.cancelar());
      esperasRef.current.clear();
    };
  }, []);

  const pulsar = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    mostrandoRef.current = true;
    setMostrando(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      mostrandoRef.current = false;
      setMostrando(false);
    }, TEMPO_SALVO_MS);
    const etapas = etapasDoPulso(reduzir);
    animRef.current?.stop?.();
    escala.setValue(1);
    opacidade.setValue(1);
    if (etapas.length) {
      // JS driver: o mesmo valor também recebe setValue no toque (mistura proibida no nativo).
      animRef.current = Animated.sequence(etapas.map((e) => Animated.timing(escala, {
        toValue: e.para, duration: e.ms, easing: Easing.out(Easing.quad), useNativeDriver: false,
      })));
      animRef.current.start();
    }
    if (!montadoRef.current) return new Promise(() => {});
    // Tour v8: o tempo do "✓ Salvo" só começa depois que ele foi pintado
    // (dois quadros; com a aba em segundo plano, no máximo 100 ms).
    return esperarPintura().then(() => {
      if (!montadoRef.current) return new Promise(() => {});
      const espera = criarEspera(esperaAntesDeSair(reduzir));
      esperasRef.current.add(espera);
      return espera.promessa.then(() => { esperasRef.current.delete(espera); });
    });
  }, [reduzir, escala, opacidade]);

  // Opacidade sempre (não é movimento); escala só sem "reduzir movimento".
  const aoPressionar = useCallback(() => {
    if (mostrandoRef.current) return;
    opacidade.setValue(OPACIDADE_PRESSIONADO);
    if (!reduzir) escala.setValue(ESCALA_PRESSIONADO);
  }, [reduzir, escala, opacidade]);
  const aoSoltar = useCallback(() => {
    opacidade.setValue(1);
    if (!mostrandoRef.current) escala.setValue(1);
  }, [escala, opacidade]);

  const estilo = useMemo(() => ({ opacity: opacidade, transform: [{ scale: escala }] }), [escala, opacidade]);
  return { escala, estilo, mostrando, mostrandoRef, pulsar, aoPressionar, aoSoltar };
}
