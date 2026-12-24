/**
 * CresceNoLugar (Rodada UX 1.0.1, "expandir no lugar"): quando `chave` muda
 * (faixa da trilha ↔ trilha inteira), a caixa vai da altura antiga para a nova
 * em até 250 ms e o conteúdo novo entra com um fade curto — o olho não perde o
 * lugar. O que está embaixo acompanha (a altura é de verdade, não um efeito).
 *
 * Animated do RN (driver JS: altura não roda no nativo), igual no web e no
 * celular. "Reduzir movimento": troca direta. Regra pura em utils/cresceNoLugar.
 */
import React, { useLayoutEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { planoDeAltura } from '../../utils/cresceNoLugar';

export default function CresceNoLugar({ chave, reduzir = false, children, style }) {
  const altura = useRef(new Animated.Value(0)).current;
  const opacidade = useRef(new Animated.Value(1)).current;
  const ultimaRef = useRef(0);
  const chaveRef = useRef(chave);
  const pendenteRef = useRef(false);
  const animRef = useRef(null);
  const [fixo, setFixo] = useState(false);

  // Antes de pintar o conteúdo novo: segura a altura antiga (sem o pulo).
  useLayoutEffect(() => {
    if (chaveRef.current === chave) return undefined;
    chaveRef.current = chave;
    if (reduzir || !(ultimaRef.current > 0)) return undefined;
    if (animRef.current) { animRef.current.stop(); animRef.current = null; }
    pendenteRef.current = true;
    altura.setValue(ultimaRef.current);
    opacidade.setValue(0);
    setFixo(true);
    // Conteúdo novo nunca mediu (raro): solta a altura mesmo assim.
    const t = setTimeout(() => { if (pendenteRef.current) { pendenteRef.current = false; setFixo(false); } }, 400);
    return () => clearTimeout(t);
  }, [chave, reduzir, altura, opacidade]);

  const aoMedir = (e) => {
    const h = e?.nativeEvent?.layout?.height || 0;
    const antes = ultimaRef.current;
    ultimaRef.current = h;
    if (!pendenteRef.current) return;
    pendenteRef.current = false;
    const plano = planoDeAltura({ antes, depois: h, reduzir });
    if (!plano) { setFixo(false); return; }
    altura.setValue(plano.de);
    opacidade.setValue(0);
    const a = Animated.parallel([
      Animated.timing(altura, { toValue: plano.para, duration: plano.duracao, useNativeDriver: false }),
      Animated.timing(opacidade, { toValue: 1, duration: Math.min(200, plano.duracao), useNativeDriver: false }),
    ]);
    animRef.current = a;
    a.start(({ finished }) => {
      if (animRef.current === a) animRef.current = null;
      if (finished) setFixo(false);
    });
  };

  return (
    <Animated.View style={[style, fixo ? { height: altura, overflow: 'hidden' } : null]}>
      <Animated.View key={String(chave)} onLayout={aoMedir} style={{ opacity: fixo ? opacidade : 1 }}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}
