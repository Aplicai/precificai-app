/**
 * PreciSvg: a Precí "cabaça" (aprovada em 22/12/2026), de frente, em partes
 * animáveis.
 *
 * Formas, cores e pintas: docs/marketing/mascote/cabaca.py (crista de acento)
 * e os SVGs de cabaca-svg/ (regras em PRECI-CABACA.md). Pose do app → SVG:
 * parada = comadre, acenando = acena, falando = falando, pensando = pensa,
 * comemorando = feliz, fraco = fraco ("Opa, prejuízo!"), pulando = comadre com pulinho.
 * As plaquinhas com texto dos SVGs (R$?, R$ 1,49, "Opa, prejuízo!") ficam de fora:
 * no app a fala vai no balão ao lado (e a Precí pode estar espelhada).
 *
 * Cada parte que mexe é uma camada (Svg do mesmo viewBox) dentro de um
 * Animated.View do reanimated com o `transformOrigin` no ponto de giro do
 * desenho: pupilas (piscar e olhar), bico (falar), asinhas (acenar, comemorar,
 * se agitar), crista (balançar no pulinho) e o corpo inteiro (pulinho,
 * respiração e a inclinadinha quando o passo muda).
 *
 * Decorativa: o leitor de tela não lê a Precí (só o balão ao lado).
 * Com "reduzir movimento" ligado, ela fica parada na pose.
 */
import React, { useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Ellipse, G, Rect } from 'react-native-svg';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, withRepeat, withSequence, withDelay,
  cancelAnimation, Easing, useReducedMotion,
} from 'react-native-reanimated';

// Cores fixas (PRECI-CABACA.md).
export const PRECI_CORES = {
  corpo: '#004d47',
  asa: '#1d716a',
  amarelo: '#e3b842',
  amareloEscuro: '#c99a2a',
  pinta: '#F6F5F1',
  tinta: '#1B2A27',
  bochecha: '#e3704d',
  papo: '#e3704d',
  bocaDentro: '#7a2c1d',
  alerta: '#c74040',
  contornoEscuro: '#39948d',
};
const C = PRECI_CORES;

// Quadrado que enquadra a Precí inteira (crista, asinhas erguidas, sinais em
// volta e os pés com a sombra). Desenho nas coordenadas do cabaca.py.
const VB_X = -40;
const VB_Y = -10;
const VB = 320;
const VIEWBOX = `${VB_X} ${VB_Y} ${VB} ${VB}`;

const CORPO = 'M120 44 C138 44 145 62 145 88 C145 112 150 128 174 146 '
  + 'C199 165 208 186 208 216 C208 266 170 294 120 294 '
  + 'C70 294 32 266 32 216 C32 186 41 165 66 146 '
  + 'C90 128 95 112 95 88 C95 62 102 44 120 44 Z';
const CRISTA = 'M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 '
  + 'C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z';
const ASA = 'M0 0 C14 -6 34 -2 40 14 C42 22 36 26 30 22 C30 30 22 32 18 26 '
  + 'C16 32 8 32 6 26 C-2 24 -4 8 0 0 Z';
// Asinha direita (do desenho): [x, y, giro] da raiz. A esquerda é o espelho em x = 120.
const ASA_POS = {
  baixa: [176, 196, 20],
  acena: [186, 170, -58],
  cima: [182, 166, -80],
  tag: [184, 186, -24],
};
// [x, y, raio, giro] das pintas (cabaca.py, seed 11): as mesmas em todas as
// poses. Fora do pescoço, longe do contorno, do brilho e das asinhas.
const PINTAS = [
  [111.8, 209.2, 4, -15], [142.3, 253.1, 4, -10], [146.5, 219.7, 4.5, -21], [109.8, 262.4, 4, -18],
  [120.0, 228.5, 4, -21], [112.7, 156.3, 4, -24], [165.8, 179.3, 5, 30], [130.2, 188.1, 4, -18],
  [86.3, 270.4, 4.5, 17], [70.2, 178.1, 4, 13], [97.9, 189.2, 4, -11], [75.0, 236.5, 4.5, 27],
  [136.6, 159.2, 5, 7], [160.8, 236.3, 4.5, 24], [94.5, 232.8, 5, -2], [154.1, 197.5, 4.5, 19],
  [162.1, 261.6, 4.5, 9], [90.0, 207.1, 4.5, 18], [89.4, 152.8, 4.5, -13], [59.9, 248.8, 3.5, 25],
  [176.4, 248.3, 3.5, 27], [113.4, 176.7, 4, 19],
];
const OLHOS = [106, 134];
const OLHO_Y = 62;

/**
 * Como cada pose fica parada (o SVG de referência).
 * olho: 'olha' | 'pensa' | 'feliz' | 'susto'; bico: 'fechado' | 'falando' | 'aberto'.
 */
const VISUAL = {
  parada: { olho: 'olha', bico: 'fechado', asaE: 'baixa', asaD: 'baixa' },
  pulando: { olho: 'olha', bico: 'fechado', asaE: 'baixa', asaD: 'baixa' },
  acenando: { olho: 'olha', bico: 'falando', asaE: 'baixa', asaD: 'acena' },
  falando: { olho: 'olha', bico: 'falando', asaE: 'baixa', asaD: 'baixa' },
  pensando: { olho: 'pensa', bico: 'fechado', asaE: 'baixa', asaD: 'baixa' },
  comemorando: { olho: 'feliz', bico: 'fechado', asaE: 'baixa', asaD: 'tag' },
  fraco: { olho: 'susto', bico: 'aberto', asaE: 'cima', asaD: 'cima', peDy: -8 },
};

// Pontos de giro (unidades do viewBox).
const GIRO = {
  tudo: [120, 300],
  crista: [120, 46],
  olhos: [120, OLHO_Y],
};
// transformOrigin em % do quadrado (não é texto de tela).
const pct = (v, o) => Math.round(((v - o) / VB) * 10000) / 100;
const origem = ([x, y]) => `${pct(x, VB_X)}% ${pct(y, VB_Y)}%`;
const raizAsa = (lado, nome) => {
  const [x, y] = ASA_POS[nome];
  return lado === 'e' ? [240 - x, y] : [x, y];
};

function Camada({ tamanho, children }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox={VIEWBOX} style={StyleSheet.absoluteFill}>
      {children}
    </Svg>
  );
}

const pintas = PINTAS.map(([x, y, r, g], i) => (
  <Ellipse key={i} cx={x} cy={y} rx={r} ry={Math.round(r * 0.88 * 100) / 100} transform={`rotate(${g} ${x} ${y})`} fill={C.pinta} />
));

function Pes({ dy = 0 }) {
  return (
    <G>
      {[[92, 0], [148, dy]].map(([x, d]) => (
        <G key={x}>
          <Path d={`M${x - 15} ${296 + d} C${x - 15} ${284 + d} ${x + 15} ${284 + d} ${x + 15} ${296 + d} C${x + 15} ${304 + d} ${x - 15} ${304 + d} ${x - 15} ${296 + d} Z`} fill={C.amarelo} />
          <Path d={`M${x - 5} ${292 + d} v10 M${x + 5} ${292 + d} v10`} stroke={C.amareloEscuro} strokeWidth={2} strokeLinecap="round" />
        </G>
      ))}
    </G>
  );
}

function Corpo({ fundoEscuro }) {
  return (
    <G>
      <Path d={CORPO} fill={C.corpo} stroke={fundoEscuro ? C.contornoEscuro : 'none'} strokeWidth={fundoEscuro ? 4 : 0} />
      <Path d="M160 156 C186 172 198 194 198 214" stroke="#fff" strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.25} />
      <Path d="M136 60 C139 70 140 80 140 92" stroke="#fff" strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.22} />
    </G>
  );
}

function Crista() {
  return <Path transform="translate(120 40) rotate(-62) scale(1.25) translate(-88 -56)" d={CRISTA} fill={C.amarelo} />;
}

function Asa({ lado, nome }) {
  const [x, y, g] = ASA_POS[nome];
  const asa = <Path transform={`translate(${x} ${y}) rotate(${g})`} d={ASA} fill={C.corpo} stroke={C.asa} strokeWidth={3} strokeLinejoin="round" />;
  return lado === 'e' ? <G transform="translate(240 0) scale(-1 1)">{asa}</G> : asa;
}

// Branco dos olhos (e o desenho do olho fechado de feliz).
function OlhosBranco({ olho }) {
  return (
    <G>
      {OLHOS.map((x) => (
        <G key={x}>
          <Circle cx={x} cy={OLHO_Y} r={15} fill="#fff" stroke={C.tinta} strokeWidth={1.5} />
          {olho === 'feliz' ? (
            <Path d={`M${x - 8} ${OLHO_Y + 3} Q${x} ${OLHO_Y - 8} ${x + 8} ${OLHO_Y + 3}`} stroke={C.tinta} strokeWidth={4} fill="none" strokeLinecap="round" />
          ) : null}
        </G>
      ))}
    </G>
  );
}

// Pupilas (com o brilho). 'olha': para o meio; 'pensa': para cima, de lado.
function Pupilas({ olho }) {
  if (olho === 'feliz') return null;
  if (olho === 'susto') return <G>{OLHOS.map((x) => <Circle key={x} cx={x} cy={OLHO_Y} r={3.6} fill={C.tinta} />)}</G>;
  const dx = olho === 'pensa' ? [6, 6] : [3, -3];
  const py = olho === 'pensa' ? -4 : 2;
  return (
    <G>
      {OLHOS.map((x, i) => (
        <G key={x}>
          <Circle cx={x + dx[i]} cy={OLHO_Y + py} r={7} fill={C.tinta} />
          <Circle cx={x + dx[i] + 2} cy={OLHO_Y + py - 3} r={2.2} fill="#fff" />
        </G>
      ))}
    </G>
  );
}

// Pálpebra meio baixada de quem pensa.
function Palpebras() {
  return (
    <G>
      {OLHOS.map((x) => <Path key={x} d={`M${x - 15} ${OLHO_Y - 2} Q${x} ${OLHO_Y - 17} ${x + 15} ${OLHO_Y - 2} Z`} fill={C.corpo} />)}
    </G>
  );
}

function Papo({ y }) {
  const x = 120;
  return <Path d={`M${x} ${y} C${x - 8} ${y + 4} ${x - 10} ${y + 16} ${x - 6} ${y + 20} C${x - 3} ${y + 16} ${x - 2} ${y + 12} ${x} ${y + 10} C${x + 2} ${y + 12} ${x + 3} ${y + 16} ${x + 6} ${y + 20} C${x + 10} ${y + 16} ${x + 8} ${y + 4} ${x} ${y} Z`} fill={C.papo} />;
}

// Bico + papo (o papo desce quando o bico abre).
function Bico({ tipo }) {
  const x = 120;
  const y = 82;
  if (tipo === 'aberto') {
    return (
      <G>
        <Path d={`M${x - 11} ${y - 1} C${x - 11} ${y - 7} ${x + 11} ${y - 7} ${x + 11} ${y - 1} L${x} ${y + 6} Z`} fill={C.amarelo} />
        <Ellipse cx={x} cy={y + 10} rx={7} ry={6} fill={C.bocaDentro} />
        <Path d={`M${x - 8} ${y + 12} Q${x} ${y + 24} ${x + 8} ${y + 12} Z`} fill={C.amarelo} />
        <Papo y={116} />
      </G>
    );
  }
  if (tipo === 'falando') {
    return (
      <G>
        <Path d={`M${x - 10} ${y} C${x - 10} ${y - 6} ${x + 10} ${y - 6} ${x + 10} ${y} L${x} ${y + 9} Z`} fill={C.amarelo} />
        <Path d={`M${x - 6} ${y + 9} Q${x} ${y + 17} ${x + 6} ${y + 9} Z`} fill={C.bocaDentro} />
        <Path d={`M${x - 6} ${y + 11} Q${x} ${y + 18} ${x + 6} ${y + 11}`} stroke={C.amarelo} strokeWidth={3} fill="none" />
        <Papo y={116} />
      </G>
    );
  }
  return (
    <G>
      <Path d={`M${x - 10} ${y} C${x - 10} ${y - 6} ${x + 10} ${y - 6} ${x + 10} ${y} C${x + 10} ${y + 6} ${x + 4} ${y + 14} ${x} ${y + 16} C${x - 4} ${y + 14} ${x - 10} ${y + 6} ${x - 10} ${y} Z`} fill={C.amarelo} />
      <Papo y={100} />
    </G>
  );
}

// Sinais em volta que não são texto (as plaquinhas ficam no balão do app).
function Sinais({ pose, fundoEscuro }) {
  if (pose === 'fraco') {
    return <Path d="M96 16 l-8 -10 M120 4 v-12 M146 16 l8 -10" stroke={C.alerta} strokeWidth={3.5} strokeLinecap="round" />;
  }
  if (pose === 'comemorando') {
    return (
      <G>
        <Ellipse cx={98} cy={84} rx={7} ry={4} fill={C.bochecha} opacity={0.4} />
        <Ellipse cx={142} cy={84} rx={7} ry={4} fill={C.bochecha} opacity={0.4} />
        <Path d="M72 30 l-8 -8 M62 52 l-12 -2 M168 26 l8 -8" stroke={C.amarelo} strokeWidth={3} strokeLinecap="round" />
      </G>
    );
  }
  if (pose === 'acenando') {
    return <Path d="M236 118 q8 8 4 18 M248 110 q12 12 6 28" stroke={fundoEscuro ? C.contornoEscuro : C.asa} strokeWidth={3} fill="none" strokeLinecap="round" />;
  }
  if (pose === 'pensando') {
    // Bolinhas de pensamento subindo para um balãozinho vazio.
    return (
      <G>
        <G fill={fundoEscuro ? C.pinta : C.corpo}>
          <Circle cx={176} cy={34} r={5} />
          <Circle cx={194} cy={14} r={7} />
        </G>
        <Rect x={206} y={-8} width={36} height={22} rx={11} fill="#fff" stroke={fundoEscuro ? C.contornoEscuro : C.corpo} strokeWidth={3} />
      </G>
    );
  }
  return null;
}

/**
 * @param {object} props
 * @param {number} [props.tamanho=72] lado do quadrado (px)
 * @param {'parada'|'acenando'|'pulando'|'comemorando'|'falando'|'pensando'|'fraco'} [props.pose='parada']
 * @param {any} [props.gatilho] mudou → repete o gesto da pose (inclina antes)
 * @param {boolean} [props.fundoEscuro] contorno #39948d na silhueta
 * @param {boolean} [props.animar=true] false = parada (ex.: listas, prints)
 * @param {boolean} [props.sombra=true]
 * @param {'completo'|'pequeno'|'nenhum'|null} [props.gesto='completo'] rodada UX 1.0.1
 *   (useNivelDeAnimacao de quem chama): 'pequeno' = só um pulinho curto, sem
 *   inclinar, bater asas ou agitar (já viu muitas vezes); 'nenhum' = sem gesto;
 *   null = ainda decidindo (espera, sem gastar o gesto).
 */
export default function PreciSvg({ tamanho = 72, pose = 'parada', gatilho, fundoEscuro = false, animar = true, sombra = true, gesto = 'completo', style }) {
  const reduzir = useReducedMotion();
  const mexe = animar && !reduzir;
  const k = tamanho / VB;
  const v = VISUAL[pose] || VISUAL.parada;
  const falaParada = v.bico === 'falando' ? 1 : 0;
  const pisca = v.olho !== 'feliz';
  const olhaDeLado = v.olho === 'olha';

  const tudoY = useSharedValue(0);
  const tudoEsc = useSharedValue(1);
  const tudoGiro = useSharedValue(0);
  const asaE = useSharedValue(0);
  const asaD = useSharedValue(0);
  const cristaGiro = useSharedValue(0);
  const olhoEsc = useSharedValue(1);
  const pupilaX = useSharedValue(0);
  const boca = useSharedValue(falaParada);

  const primeiraRef = useRef(true);
  // Cada Precí pisca no seu ritmo (juntas pareciam robô).
  const ritmoRef = useRef(2600 + Math.floor(Math.random() * 1800));

  // Loops leves: respiração, piscada e uma olhadinha de lado de vez em quando.
  useEffect(() => {
    cancelAnimation(olhoEsc);
    cancelAnimation(pupilaX);
    olhoEsc.value = 1;
    pupilaX.value = 0;
    if (!mexe) {
      tudoEsc.value = 1;
      return undefined;
    }
    tudoEsc.value = withRepeat(withTiming(1.014, { duration: 1500, easing: Easing.inOut(Easing.sin) }), -1, true);
    if (pisca) {
      olhoEsc.value = withRepeat(withSequence(
        withDelay(ritmoRef.current, withTiming(0.1, { duration: 60 })),
        withTiming(1, { duration: 80 }),
      ), -1, false);
    }
    if (olhaDeLado) {
      const lento = { duration: 220, easing: Easing.inOut(Easing.quad) };
      pupilaX.value = withRepeat(withSequence(
        withDelay(ritmoRef.current + 1700, withTiming(-4, lento)),
        withDelay(900, withTiming(4, lento)),
        withDelay(700, withTiming(0, lento)),
      ), -1, false);
    }
    return () => { cancelAnimation(tudoEsc); cancelAnimation(olhoEsc); cancelAnimation(pupilaX); };
  }, [mexe, pisca, olhaDeLado]); // eslint-disable-line react-hooks/exhaustive-deps

  // Gesto da pose (na montagem e a cada gatilho).
  useEffect(() => {
    if (gesto === null) return undefined; // quem chama ainda está lendo o contador
    const virou = !primeiraRef.current;
    primeiraRef.current = false;
    tudoY.value = 0;
    tudoGiro.value = 0;
    asaE.value = 0;
    asaD.value = 0;
    cristaGiro.value = 0;
    boca.value = falaParada;
    if (!mexe || gesto === 'nenhum') return undefined;
    if (gesto === 'pequeno') {
      // Repetido: um pulinho curto na comemoração; nas outras poses, nada.
      if (pose === 'comemorando' || pose === 'pulando') {
        tudoY.value = withSequence(
          withTiming(-10, { duration: 140, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 140, easing: Easing.in(Easing.quad) }),
        );
      }
      return undefined;
    }

    // Trocou o passo: inclina o corpo antes do gesto.
    if (virou) {
      tudoGiro.value = withSequence(withTiming(-5, { duration: 160 }), withTiming(0, { duration: 220 }));
    }
    const atraso = virou ? 200 : 0;
    const pulo = (h) => withSequence(
      withTiming(-h, { duration: 220, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) }),
    );
    // A crista balança no ar e assenta no pouso.
    const balancaCrista = () => withRepeat(withSequence(
      withTiming(-12, { duration: 140 }), withTiming(9, { duration: 160 }), withTiming(0, { duration: 120 }),
    ), 2, false);
    // Asinhas agitadas, rapidinho ("Opa, prejuízo!").
    const agita = () => withSequence(
      withRepeat(withSequence(withTiming(-12, { duration: 80 }), withTiming(6, { duration: 80 })), 5, false),
      withTiming(0, { duration: 100 }),
    );
    // Sobe no pulo e desce no pouso (comemorando).
    const bate = (a) => withSequence(
      withTiming(-a, { duration: 220 }), withTiming(-a * 0.2, { duration: 200 }),
      withTiming(-a * 0.85, { duration: 220 }), withTiming(0, { duration: 220 }),
    );
    const suave = { duration: 180, easing: Easing.inOut(Easing.sin) };

    if (pose === 'acenando') {
      // Abana a asinha erguida (gira em volta da raiz) e volta à pose.
      asaD.value = withDelay(atraso, withSequence(
        withRepeat(withSequence(withTiming(-22, suave), withTiming(8, suave)), 3, false),
        withTiming(0, suave),
      ));
    } else if (pose === 'comemorando') {
      tudoY.value = withDelay(atraso, withSequence(pulo(26), pulo(18)));
      cristaGiro.value = withDelay(atraso, balancaCrista());
      asaD.value = withDelay(atraso, bate(46));
      asaE.value = withDelay(atraso, bate(60));
    } else if (pose === 'pulando') {
      tudoY.value = withDelay(atraso, withSequence(pulo(22), pulo(14)));
      cristaGiro.value = withDelay(atraso, balancaCrista());
    } else if (pose === 'fraco') {
      asaD.value = withDelay(atraso, agita());
      asaE.value = withDelay(atraso, agita());
    }
    if (pose === 'falando' || pose === 'acenando' || pose === 'comemorando') {
      // Sem som no app: o bico abre e fecha, como quem fala a frase, e
      // termina na boca da pose.
      const outra = 1 - falaParada;
      boca.value = withDelay(atraso, withRepeat(withSequence(
        withTiming(outra, { duration: 50 }), withDelay(70, withTiming(falaParada, { duration: 50 })), withDelay(70, withTiming(falaParada, { duration: 0 })),
      ), 5, false));
    }
    return undefined;
  }, [pose, gatilho, mexe, gesto]); // eslint-disable-line react-hooks/exhaustive-deps

  const sTudo = useAnimatedStyle(() => ({ transform: [{ translateY: tudoY.value * k }, { rotate: `${tudoGiro.value}deg` }, { scaleY: tudoEsc.value }] }));
  const sAsaE = useAnimatedStyle(() => ({ transform: [{ rotate: `${-asaE.value}deg` }] }));
  const sAsaD = useAnimatedStyle(() => ({ transform: [{ rotate: `${asaD.value}deg` }] }));
  const sCrista = useAnimatedStyle(() => ({ transform: [{ rotate: `${cristaGiro.value}deg` }] }));
  const sOlhos = useAnimatedStyle(() => ({ transform: [{ scaleY: olhoEsc.value }] }));
  const sPupilas = useAnimatedStyle(() => ({ transform: [{ translateX: pupilaX.value * k }] }));
  const sBicoParado = useAnimatedStyle(() => ({ opacity: 1 - boca.value }));
  const sBicoFala = useAnimatedStyle(() => ({ opacity: boca.value }));

  const camada = (giro) => [StyleSheet.absoluteFill, { transformOrigin: origem(giro) }];

  return (
    <View
      style={[{ width: tamanho, height: tamanho }, style]}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {sombra ? (
        <Camada tamanho={tamanho}><Ellipse cx={120} cy={304} rx={78} ry={6} fill={fundoEscuro ? '#000' : C.corpo} opacity={fundoEscuro ? 0.35 : 0.12} /></Camada>
      ) : null}
      <Animated.View style={[camada(GIRO.tudo), sTudo]}>
        <Camada tamanho={tamanho}>
          <Pes dy={v.peDy || 0} />
          <Corpo fundoEscuro={fundoEscuro} />
          {pintas}
          <Sinais pose={pose} fundoEscuro={fundoEscuro} />
        </Camada>
        <Animated.View style={[camada(raizAsa('e', v.asaE)), sAsaE]}>
          <Camada tamanho={tamanho}><Asa lado="e" nome={v.asaE} /></Camada>
        </Animated.View>
        <Animated.View style={[camada(raizAsa('d', v.asaD)), sAsaD]}>
          <Camada tamanho={tamanho}><Asa lado="d" nome={v.asaD} /></Camada>
        </Animated.View>
        <Animated.View style={[camada(GIRO.crista), sCrista]}>
          <Camada tamanho={tamanho}><Crista /></Camada>
        </Animated.View>
        <Animated.View style={[camada(GIRO.olhos), sOlhos]}>
          <Camada tamanho={tamanho}><OlhosBranco olho={v.olho} /></Camada>
          <Animated.View style={[StyleSheet.absoluteFill, sPupilas]}>
            <Camada tamanho={tamanho}><Pupilas olho={v.olho} /></Camada>
          </Animated.View>
          {v.olho === 'pensa' ? <Camada tamanho={tamanho}><Palpebras /></Camada> : null}
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, sBicoParado]}>
          <Camada tamanho={tamanho}><Bico tipo={v.bico === 'falando' ? 'fechado' : v.bico} /></Camada>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, sBicoFala]}>
          <Camada tamanho={tamanho}><Bico tipo="falando" /></Camada>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * Rostinho (companheira minimizada, teclado aberto): só a cabeça (olhos,
 * crista, bico e papo), num círculo creme. Estático de propósito (é pequeno e
 * fica perto do campo).
 */
export function PreciRosto({ tamanho = 36, fundoEscuro = false }) {
  return (
    <View
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: fundoEscuro ? '#0f1f1d' : '#fdf6e3', borderWidth: 1.5, borderColor: fundoEscuro ? C.contornoEscuro : '#ecdcb0', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={tamanho} height={tamanho} viewBox="60 4 120 120">
        <Path d={CORPO} fill={C.corpo} stroke={fundoEscuro ? C.contornoEscuro : 'none'} strokeWidth={fundoEscuro ? 4 : 0} />
        <Crista />
        <OlhosBranco olho="olha" />
        <Pupilas olho="olha" />
        <Bico tipo="fechado" />
      </Svg>
    </View>
  );
}

/**
 * Falha no desenho (SVG, animação) nunca derruba a tela: some só a Precí e o
 * texto ao lado continua.
 */
export class PreciSegura extends React.Component {
  constructor(props) {
    super(props);
    this.state = { erro: false };
  }

  static getDerivedStateFromError() {
    return { erro: true };
  }

  componentDidCatch() { /* decorativa: sem aviso */ }

  render() {
    return this.state.erro ? (this.props.reserva ?? null) : this.props.children;
  }
}
