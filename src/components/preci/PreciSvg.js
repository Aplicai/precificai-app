/**
 * PreciSvg: a Precí 2D aprovada (21-22/12/2026), em partes animáveis.
 *
 * Formas e cores: docs/marketing/mascote/gen.py (pose comadre) e asa "3 + 5"
 * (asa.py / asas_opcoes.py), no recorte em partes de
 * video/anuncio-22-preci/preci_svg.py (viewBox 0 0 270 270). Animações como os
 * helpers PR.* de video/anuncio-22-preci/cena.js: piscada, respiração, aceno,
 * pulinho, bico falando, cabeça que vira.
 *
 * Cada parte que mexe é uma camada (Svg do mesmo viewBox) dentro de um
 * Animated.View do reanimated com o `transformOrigin` no ponto de giro do
 * desenho. Assim a mesma animação roda no app e no navegador.
 *
 * Decorativa: o leitor de tela não lê a Precí (só o balão ao lado).
 * Com "reduzir movimento" ligado, ela fica parada na pose.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Ellipse, G } from 'react-native-svg';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, withRepeat, withSequence, withDelay,
  cancelAnimation, Easing, useReducedMotion,
} from 'react-native-reanimated';

// Cores aprovadas (mascote-preci.design.md).
export const PRECI_CORES = {
  corpo: '#004d47',
  asa: '#1d716a',
  amarelo: '#e3b842',
  amareloEscuro: '#c99a2a',
  pinta: '#F6F5F1',
  rosto: '#bfeee9',
  tinta: '#1B2A27',
  bochecha: '#e3704d',
  contornoEscuro: '#39948d',
};
const C = PRECI_CORES;
const VB = 270;

const CORPO = 'M76 160 C74 140 67 120 69 100 L99 97 C101 108 109 108 124 99 C138 92 150 91 164 92 C212 94 248 126 254 166 C258 198 236 226 192 232 C146 238 100 230 86 204 C79 190 76 174 76 160 Z';
const CRISTA = 'M70 62 C68 55 71 50 78 48 L104 40 C107 39 109 42 107 45 L100 56 C97 60 93 62 88 63 L75 66 C72 66 71 65 70 62 Z';
const LEQUE = 'M130 148 C140 128 180 120 214 136 C226 142 233 152 233 160 C227 166 221 166 217 162 C215 172 207 176 201 172 C197 182 187 184 181 178 C171 184 151 180 141 170 C133 164 128 156 130 148 Z';
const PES = 'M136 226 L134 248 M170 226 L172 248 M128 248 h14 M166 248 h14';
// [x, y, raio] das pintas (preci_parts.json).
const PINTAS = [[118, 112, 4.5], [142, 101, 5], [168, 99, 4], [194, 108, 5], [214, 126, 4], [104, 136, 4], [128, 132, 3.5], [100, 162, 5], [124, 176, 4.5], [92, 190, 3.5], [118, 204, 5], [146, 212, 4], [176, 214, 4.5], [204, 204, 4], [226, 170, 4.5], [156, 118, 3], [152, 146, 3.5], [174, 140, 4], [198, 148, 3.5], [164, 162, 3], [188, 166, 3.5], [208, 160, 3], [242, 178, 4], [230, 204, 4], [236, 146, 3.5]];

// Pontos de giro (unidades do viewBox), os mesmos svgOrigin do cena.js.
const GIRO = {
  tudo: [160, 250],
  asa: [140, 150],
  cabeca: [92, 112],
  olho: [88, 80],
  bico: [60, 90],
};
// transformOrigin em % do quadrado (não é texto de tela).
const pct = (v) => Math.round((v / VB) * 10000) / 100;
const origem = ([x, y]) => `${pct(x)}% ${pct(y)}%`;

function Camada({ tamanho, children }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox={`0 0 ${VB} ${VB}`} style={StyleSheet.absoluteFill}>
      {children}
    </Svg>
  );
}

const pintas = PINTAS.map(([x, y, r], i) => (
  <Ellipse key={i} cx={x} cy={y} rx={r} ry={Math.round(r * 0.88 * 100) / 100} rotation={(i * 37) % 60 - 30} origin={`${x}, ${y}`} fill={C.pinta} />
));

/**
 * @param {object} props
 * @param {number} [props.tamanho=72] lado do quadrado (px)
 * @param {'parada'|'acenando'|'pulando'|'comemorando'|'falando'} [props.pose='parada']
 * @param {any} [props.gatilho] mudou → repete o gesto da pose (vira a cabeça antes)
 * @param {boolean} [props.fundoEscuro] contorno #39948d na silhueta de fora
 * @param {boolean} [props.animar=true] false = parada (ex.: listas, prints)
 * @param {boolean} [props.sombra=true]
 */
export default function PreciSvg({ tamanho = 72, pose = 'parada', gatilho, fundoEscuro = false, animar = true, sombra = true, style }) {
  const reduzir = useReducedMotion();
  const mexe = animar && !reduzir;
  const k = tamanho / VB;

  const tudoY = useSharedValue(0);
  const tudoEsc = useSharedValue(1);
  const asaGiro = useSharedValue(0);
  const cabecaGiro = useSharedValue(0);
  const olhoEsc = useSharedValue(1);
  const bicoGiro = useSharedValue(0);

  // Asa erguida (preenchida) nas poses com gesto; parada, só o contorno.
  const ergueParado = pose === 'acenando' || pose === 'comemorando';
  const [asaErguida, setAsaErguida] = useState(ergueParado);
  const timerRef = useRef(null);
  const primeiraRef = useRef(true);
  // Cada Precí pisca no seu ritmo (juntas pareciam robô).
  const ritmoRef = useRef(2600 + Math.floor(Math.random() * 1800));

  // Loops leves: piscada e respiração.
  useEffect(() => {
    if (!mexe) {
      tudoEsc.value = 1;
      olhoEsc.value = 1;
      return undefined;
    }
    tudoEsc.value = withRepeat(withTiming(1.014, { duration: 1500, easing: Easing.inOut(Easing.sin) }), -1, true);
    olhoEsc.value = withRepeat(withSequence(
      withDelay(ritmoRef.current, withTiming(0.12, { duration: 60 })),
      withTiming(1, { duration: 80 }),
    ), -1, false);
    return () => { cancelAnimation(tudoEsc); cancelAnimation(olhoEsc); };
  }, [mexe]); // eslint-disable-line react-hooks/exhaustive-deps

  // Gesto da pose (na montagem e a cada gatilho).
  useEffect(() => {
    clearTimeout(timerRef.current);
    const virou = !primeiraRef.current;
    primeiraRef.current = false;
    if (!mexe) {
      tudoY.value = 0;
      cabecaGiro.value = 0;
      bicoGiro.value = 0;
      asaGiro.value = pose === 'comemorando' ? -32 : pose === 'acenando' ? -40 : 0;
      setAsaErguida(ergueParado);
      return undefined;
    }
    // Trocou o passo: vira a cabeça antes do gesto.
    if (virou) {
      cabecaGiro.value = withSequence(withTiming(-9, { duration: 160 }), withTiming(0, { duration: 220 }));
    }
    const pulo = (h) => withSequence(
      withTiming(-h, { duration: 220, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) }),
    );
    if (pose === 'acenando') {
      setAsaErguida(true);
      asaGiro.value = withSequence(
        withRepeat(withSequence(withTiming(-48, { duration: 180, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 180, easing: Easing.inOut(Easing.sin) })), 3, false),
      );
      timerRef.current = setTimeout(() => setAsaErguida(false), 3 * 360 + 40);
    } else if (pose === 'comemorando') {
      setAsaErguida(true);
      asaGiro.value = withTiming(-32, { duration: 250, easing: Easing.out(Easing.back(2)) });
      tudoY.value = withSequence(pulo(26), pulo(18));
    } else if (pose === 'pulando') {
      setAsaErguida(false);
      asaGiro.value = 0;
      tudoY.value = withSequence(pulo(22), pulo(14));
    } else {
      setAsaErguida(false);
      asaGiro.value = 0;
    }
    if (pose === 'falando' || pose === 'acenando' || pose === 'comemorando') {
      // Sem som no app: o bico abre e fecha um pouco, como quem fala a frase.
      bicoGiro.value = withDelay(virou ? 200 : 0, withRepeat(withSequence(
        withTiming(-16, { duration: 95 }), withTiming(0, { duration: 95 }),
      ), 5, false));
    }
    return () => clearTimeout(timerRef.current);
  }, [pose, gatilho, mexe]); // eslint-disable-line react-hooks/exhaustive-deps

  const sTudo = useAnimatedStyle(() => ({ transform: [{ translateY: tudoY.value * k }, { scaleY: tudoEsc.value }] }));
  const sAsa = useAnimatedStyle(() => ({ transform: [{ rotate: `${asaGiro.value}deg` }] }));
  const sCabeca = useAnimatedStyle(() => ({ transform: [{ rotate: `${cabecaGiro.value}deg` }] }));
  const sOlho = useAnimatedStyle(() => ({ transform: [{ scaleY: olhoEsc.value }] }));
  const sBico = useAnimatedStyle(() => ({ transform: [{ rotate: `${bicoGiro.value}deg` }] }));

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
        <Camada tamanho={tamanho}><Ellipse cx={160} cy={252} rx={70} ry={6} fill={fundoEscuro ? '#000' : C.corpo} opacity={fundoEscuro ? 0.3 : 0.14} /></Camada>
      ) : null}
      <Animated.View style={[camada(GIRO.tudo), sTudo]}>
        <Camada tamanho={tamanho}>
          <Path d={PES} stroke={C.amarelo} strokeWidth={5} strokeLinecap="round" fill="none" />
          {fundoEscuro ? (
            <G>
              <Path d={CORPO} fill="none" stroke={C.contornoEscuro} strokeWidth={6} strokeLinejoin="round" />
              <Circle cx={84} cy={84} r={27} fill="none" stroke={C.contornoEscuro} strokeWidth={6} />
              <Path d={CRISTA} fill="none" stroke={C.contornoEscuro} strokeWidth={5} strokeLinejoin="round" />
            </G>
          ) : null}
          <Path d={CORPO} fill={C.corpo} />
          <Path d="M156 102 C184 100 210 112 224 132" stroke="#fff" strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.35} />
          <Circle cx={230} cy={146} r={3} fill="#fff" opacity={0.35} />
          {pintas}
          {!asaErguida ? <Path d={LEQUE} fill="none" stroke={C.asa} strokeWidth={3.5} strokeLinejoin="round" /> : null}
        </Camada>
        {asaErguida ? (
          <Animated.View style={[camada(GIRO.asa), sAsa]}>
            <Camada tamanho={tamanho}>
              <Path d={LEQUE} fill={C.corpo} stroke={C.asa} strokeWidth={3.5} strokeLinejoin="round" />
            </Camada>
          </Animated.View>
        ) : null}
        <Animated.View style={[camada(GIRO.cabeca), sCabeca]}>
          <Camada tamanho={tamanho}>
            <Path d={CRISTA} fill={C.amarelo} />
            <Circle cx={84} cy={84} r={27} fill={C.rosto} />
            <Ellipse cx={74} cy={96} rx={6} ry={3.5} fill={C.bochecha} opacity={0.35} />
            <Path d="M60 89 L47 90 L60 92 Z" fill="#6e2a1e" />
            <Path d="M62 102 C58 110 60 116 66 116 C70 112 68 106 62 102 Z" fill={C.amarelo} opacity={0.85} />
          </Camada>
          <Animated.View style={[camada(GIRO.olho), sOlho]}>
            <Camada tamanho={tamanho}>
              <Circle cx={88} cy={80} r={9.5} fill="#fff" />
              <Circle cx={90} cy={81} r={5.2} fill={C.tinta} />
              <Circle cx={92} cy={78.5} r={1.8} fill="#fff" />
            </Camada>
          </Animated.View>
          <Animated.View style={[camada(GIRO.bico), sBico]}>
            <Camada tamanho={tamanho}>
              <Path d="M60 90 L44 91 L60 96 Z" fill={C.amareloEscuro} stroke={C.amareloEscuro} strokeWidth={2.5} strokeLinejoin="round" />
            </Camada>
          </Animated.View>
          <Camada tamanho={tamanho}>
            <Path d="M60 84 L42 90 L60 90.5 Z" fill={C.amarelo} stroke={C.amarelo} strokeWidth={3} strokeLinejoin="round" />
          </Camada>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * Rostinho (companheira minimizada, teclado aberto): só a cabeça, num
 * círculo creme. Estático de propósito (é pequeno e fica perto do campo).
 */
export function PreciRosto({ tamanho = 36, fundoEscuro = false }) {
  return (
    <View
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: fundoEscuro ? C.corpo : '#fdf6e3', borderWidth: 1.5, borderColor: fundoEscuro ? C.contornoEscuro : '#ecdcb0', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={tamanho * 0.92} height={tamanho * 0.92} viewBox="36 34 84 84">
        <Path d={CRISTA} fill={C.amarelo} />
        <Circle cx={84} cy={84} r={27} fill={C.rosto} />
        <Ellipse cx={74} cy={96} rx={6} ry={3.5} fill={C.bochecha} opacity={0.35} />
        <Circle cx={88} cy={80} r={9.5} fill="#fff" />
        <Circle cx={90} cy={81} r={5.2} fill={C.tinta} />
        <Circle cx={92} cy={78.5} r={1.8} fill="#fff" />
        <Path d="M62 102 C58 110 60 116 66 116 C70 112 68 106 62 102 Z" fill={C.amarelo} opacity={0.85} />
        <Path d="M60 90 L44 91 L60 96 Z" fill={C.amareloEscuro} stroke={C.amareloEscuro} strokeWidth={2.5} strokeLinejoin="round" />
        <Path d="M60 84 L42 90 L60 90.5 Z" fill={C.amarelo} stroke={C.amarelo} strokeWidth={3} strokeLinejoin="round" />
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
