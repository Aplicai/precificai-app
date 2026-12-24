/**
 * Confete (onboarding v2): peças coloridas caindo, só com Animated + View
 * (funciona no web e no nativo, sem dependência nova). Não bloqueia toques.
 * Para disparar de novo, mude a `key` ou passe `ativo` de false para true.
 * Rodada 5 (A22/A56): leve e rápido (~1,2 s) e nada com "reduzir movimento"
 * ligado no aparelho (useReduzirMovimento).
 * Rodada UX 1.0.1: `tipo` conta quantas vezes este confete já caiu no
 * aparelho (useNivelDeAnimacao): completo nas 3 primeiras, depois some (a
 * reação pequena de quem chama basta). Sem confete, `onFim` vem logo.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import useNivelDeAnimacao, { useReduzirMovimentoOuNull } from '../../hooks/useNivelDeAnimacao';
import { nivelDaComemoracao } from '../../utils/pulsoSucesso';

/** true quando o aparelho pede menos movimento (null enquanto não sabe). */
export { useReduzirMovimentoOuNull as useReduzirMovimento };

/** Duração total do confete (atraso máximo + queda mais longa), em ms. */
export const DURACAO_CONFETE = 1200;

const CORES = ['#00c9a7', '#e3b842', '#004d47', '#ea8262', '#72dbd3', '#f8db89', '#ffffff'];
const NATIVO = Platform.OS !== 'web';

// Tour 7 (A51): `queda` = fração da altura da tela que o confete percorre.
// Na tela do resultado ele parava em cima do campo "Quanto você cobra hoje";
// lá a queda é curta (só sobre o topo) e o confete sai ao terminar.
export default function Comemoracao({ ativo: ativoProp = true, pecas = 32, onFim, queda = 0.6, tipo = 'confete' }) {
  const { width, height } = useWindowDimensions();
  const nivel = useNivelDeAnimacao(`comemoracao:${tipo}`, !!ativoProp);
  // Só anima quando sabe que pode (evita um flash de confete para quem pediu
  // menos movimento ou já viu este confete muitas vezes).
  const ativo = !!ativoProp && nivelDaComemoracao(nivel).confete;
  const lista = useMemo(() => Array.from({ length: pecas }, (_, i) => ({
    id: i,
    x: Math.random() * width,
    deriva: (Math.random() - 0.5) * 140,
    giro: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540),
    atraso: Math.random() * 150,
    duracao: 800 + Math.random() * (DURACAO_CONFETE - 950),
    cor: CORES[i % CORES.length],
    largura: 6 + Math.random() * 6,
    altura: 9 + Math.random() * 8,
    redondo: Math.random() > 0.7,
    v: new Animated.Value(0),
  })), [pecas, width]);
  const fimRef = useRef(onFim);
  fimRef.current = onFim;

  // Sem confete (reduzir movimento ou repetido): termina na hora.
  useEffect(() => {
    if (ativoProp && nivel !== null && !nivelDaComemoracao(nivel).confete && fimRef.current) fimRef.current();
  }, [ativoProp, nivel]);

  useEffect(() => {
    if (!ativo) return undefined;
    lista.forEach((p) => p.v.setValue(0));
    const anim = Animated.parallel(lista.map((p) => Animated.timing(p.v, {
      toValue: 1,
      duration: p.duracao,
      delay: p.atraso,
      easing: Easing.out(Easing.quad),
      useNativeDriver: NATIVO,
    })));
    anim.start(({ finished }) => { if (finished && fimRef.current) fimRef.current(); });
    return () => anim.stop();
  }, [ativo, lista]);

  if (!ativo) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {lista.map((p) => (
        <Animated.View
          key={p.id}
          style={{
            position: 'absolute',
            left: p.x,
            top: -24,
            width: p.largura,
            height: p.redondo ? p.largura : p.altura,
            borderRadius: p.redondo ? p.largura / 2 : 2,
            backgroundColor: p.cor,
            opacity: p.v.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, height * queda] }) },
              { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.deriva] }) },
              { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.giro}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

/** Estrela que "pula" ao entrar (conquista de fase). */
export function EstrelaPulo({ ativa, tamanho = 16 }) {
  const v = useRef(new Animated.Value(ativa ? 1 : 0)).current;
  const antes = useRef(ativa);
  useEffect(() => {
    if (ativa && !antes.current) {
      v.setValue(0);
      Animated.spring(v, { toValue: 1, friction: 4, tension: 120, useNativeDriver: NATIVO }).start();
    } else if (!ativa) v.setValue(0);
    antes.current = ativa;
  }, [ativa, v]);
  return (
    <View style={{ width: tamanho + 2, height: tamanho + 2, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[styles.estrelaVazia, { width: tamanho, height: tamanho, borderRadius: tamanho / 2 }]} />
      <Animated.Text
        style={{
          position: 'absolute',
          fontSize: tamanho,
          lineHeight: tamanho + 2,
          color: '#e3b842',
          opacity: v,
          transform: [{ scale: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.3, 1.35, 1] }) }],
        }}
      >
        ★
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Pilha do preço em fundo claro.
  estrelaVazia: { borderWidth: 1.5, borderColor: '#cfdcd8' },
});
