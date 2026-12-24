/**
 * TrilhaMapa: o mapa da trilha da Home (mock aprovado em 22/12/2026,
 * .specs/plans/trilha-home-mock.png).
 *
 * - Estrada em react-native-svg serpenteando numa faixa à esquerda; o trecho
 *   percorrido pintado de verde, o resto com a faixa tracejada.
 * - Fundo verde-claro com as pintas da Precí, sutis.
 * - Marco de etapa: quadradinho inclinado (−6°) com o número; nome da etapa ao
 *   lado em DM Sans ExtraBold.
 * - Paradas: discos com "lábio" embaixo (feita, atual com halo, futura).
 * - Texto à direita (título e resumo), sem caixas e sem caixa-alta. As linhas
 *   crescem com a fonte grande (nada cortado): a estrada é desenhada pelos
 *   centros medidos de cada linha.
 * - A Precí de pé ao lado da parada da vez: acena quando a Home volta, pula
 *   quando uma parada é concluída (e a estrada pinta até a próxima) e comemora
 *   ao fechar uma etapa. "Reduzir movimento": tudo parado.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Path, Ellipse } from 'react-native-svg';
import { useReducedMotion } from 'react-native-reanimated';
import Icon from '../Icon';
import PreciSvg, { PreciSegura } from '../preci/PreciSvg';
import { SomeComJanela } from '../preci/usePreciVisivel';
import PreciReacao from '../preci/PreciReacao';
import PreciBalao from '../preci/PreciBalao';
import { fontFamily } from '../../utils/theme';
import { linhasDoMapa } from '../../utils/trilha';

const DISCO = { w: 48, h: 44, lab: 4 };
const DISCO_ATUAL = { w: 56, h: 52, lab: 5, halo: 7 };
const MARCO = 40;
const TOPO_COLUNA = 14;

// ── Geometria da estrada ─────────────────────────────────────────────────

/** Curva suave pelos pontos (tangentes verticais em cada ponto). */
export function caminhoDaEstrada(pontos) {
  if (!pontos.length) return '';
  let d = `M${r1(pontos[0].x)},${r1(pontos[0].y)}`;
  for (let i = 1; i < pontos.length; i++) {
    const a = pontos[i - 1];
    const b = pontos[i];
    const dy = (b.y - a.y) * 0.5;
    d += ` C${r1(a.x)},${r1(a.y + dy)} ${r1(b.x)},${r1(b.y - dy)} ${r1(b.x)},${r1(b.y)}`;
  }
  return d;
}
function r1(n) { return Math.round(n * 10) / 10; }

function bezier(a, b, t) {
  const dy = (b.y - a.y) * 0.5;
  const p1 = { x: a.x, y: a.y + dy };
  const p2 = { x: b.x, y: b.y - dy };
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * b.y,
  };
}

/** Comprimento aproximado de cada trecho (amostrado). */
function comprimentos(pontos) {
  const out = [];
  for (let i = 1; i < pontos.length; i++) {
    let s = 0;
    let ant = pontos[i - 1];
    for (let k = 1; k <= 16; k++) {
      const p = bezier(pontos[i - 1], pontos[i], k / 16);
      s += Math.hypot(p.x - ant.x, p.y - ant.y);
      ant = p;
    }
    out.push(s);
  }
  return out;
}

// Pintas da Precí no fundo: posições fixas (semente), só na área do texto.
function pintasDoFundo(largura, altura, xMin) {
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const n = Math.min(140, Math.round(((largura - xMin) * altura) / 1500));
  const out = [];
  for (let i = 0; i < n; i++) {
    const rx = 1.6 + rnd() * 1.6;
    out.push({ x: xMin + rnd() * (largura - xMin - 4), y: rnd() * altura, rx, ry: rx * 0.88 });
  }
  return out;
}

// ── Peças ────────────────────────────────────────────────────────────────

function Marco({ etapa, cores }) {
  const futuro = etapa.estado === 'lock';
  return (
    <View style={[s.marco, { backgroundColor: futuro ? cores.marcoFuturo : cores.marco }]}>
      <Text style={[s.marcoNumero, { color: futuro ? cores.marcoFuturoNumero : cores.marcoNumero }]} maxFontSizeMultiplier={1.2}>{etapa.n}</Text>
    </View>
  );
}

function Disco({ parada, cores }) {
  const { estado } = parada;
  if (estado === 'cur') {
    const d = DISCO_ATUAL;
    return (
      <View style={{ width: d.w + d.halo * 2, height: d.h + d.halo * 2 + d.lab, alignItems: 'center' }}>
        <View style={[s.halo, { width: d.w + d.halo * 2, height: d.h + d.halo * 2, borderRadius: (d.h + d.halo * 2) / 2, backgroundColor: cores.atualHalo }]} />
        <View style={[s.lab, { top: d.halo + d.lab, left: d.halo, width: d.w, height: d.h, borderRadius: d.h / 2, backgroundColor: cores.atualLabio }]} />
        <View style={[s.disco, { top: d.halo, left: d.halo, width: d.w, height: d.h, borderRadius: d.h / 2, backgroundColor: cores.atual }]}>
          <Icon name={parada.icon} size={24} color={cores.atualIcone} duotone={false} />
        </View>
      </View>
    );
  }
  const d = DISCO;
  let fundo = cores.futura; let labio = cores.futuraLabio; let icone = parada.icon; let cor = cores.futuraIcone;
  if (estado === 'done') { fundo = cores.feita; labio = cores.feitaLabio; icone = 'check'; cor = cores.feitaIcone; }
  if (estado === 'pulada') { fundo = cores.pulada; labio = cores.puladaLabio; icone = 'chevrons-right'; cor = cores.puladaIcone; }
  return (
    <View style={{ width: d.w, height: d.h + d.lab }}>
      <View style={[s.lab, { top: d.lab, left: 0, width: d.w, height: d.h, borderRadius: d.h / 2, backgroundColor: labio }]} />
      <View style={[s.disco, { top: 0, left: 0, width: d.w, height: d.h, borderRadius: d.h / 2, backgroundColor: fundo }]}>
        <Icon name={icone} size={22} color={cor} duotone={false} />
      </View>
    </View>
  );
}

const ROTULO_ESTADO = { done: 'feita', pulada: 'você não usa', cur: 'parada da vez', lock: 'ainda não' };

// ── Mapa ─────────────────────────────────────────────────────────────────

/**
 * @param {object} props
 * @param {object} props.trilha          montarTrilha(...)
 * @param {boolean} props.aberta         trilha inteira (true) ou o trecho atual
 * @param {object} props.cores           trilhaCores.claro | .escuro
 * @param {number} props.visita          muda a cada volta à Home (Precí acena)
 * @param {{ seq, concluiu, fechouEtapa }} [props.anim] parada concluída agora
 * @param {boolean} [props.comPreci=true] a Precí fica no mapa (no fechamento ela vai para o cartão)
 * @param {(parada) => void} props.onParada
 * @param {object} [props.paradaAtualRef] ref da parada da vez (o navegador rola até ela)
 * @param {{ texto, reacao }} [props.fala] Tour v5 (117, 316): a Precí no topo
 *   explicando a trilha. Com ela, a Precí de pé ao lado da parada some (uma só).
 */
/** O resumo da parada diz algo além do título? */
export function resumoDiferente(p) {
  const n = (t) => String(t || '').trim().toLowerCase();
  return !!p && n(p.resumo) !== '' && n(p.resumo) !== n(p.titulo);
}

export default function TrilhaMapa({ trilha, aberta = false, cores, visita = 0, anim, comPreci: comPreciProp = true, fala = null, onParada, paradaAtualRef = null }) {
  const comPreci = comPreciProp && !fala;
  const reduzir = useReducedMotion();
  const [largura, setLargura] = useState(0);
  const [altura, setAltura] = useState(0);
  // chave da linha → altura. Por chave (não por índice): abrir/fechar a
  // trilha não mistura medidas. O y sai da soma das alturas (no navegador o
  // onLayout só avisa mudança de TAMANHO, não de posição).
  const [medidas, setMedidas] = useState({});
  const linhas = useMemo(() => linhasDoMapa(trilha, { aberta }), [trilha, aberta]);
  const chaves = linhas.map((l) => (l.parada ? l.parada.key : `e${l.etapa.n}`));

  const faixa = Math.max(112, Math.min(150, Math.round((largura || 324) * 0.43)));
  const preciTam = (largura || 324) < 300 ? 72 : 86;
  // Coluna do texto estreita (tela pequena ou fonte grande): o nome da etapa
  // desce um pouco para "ingredientes" não partir no meio.
  const colunaTexto = (largura || 324) - faixa - 20;
  const marcoFonte = colunaTexto < 150 ? { fontSize: 18, lineHeight: 21 } : null;

  // x de cada linha: marco no meio da faixa; paradas alternando esquerda/direita.
  const xs = useMemo(() => {
    let lado = 0;
    return linhas.map((l) => {
      if (l.tipo === 'marco') { lado = 0; return faixa * 0.614; }
      const x = lado % 2 === 0 ? faixa * 0.443 : faixa * 0.8;
      lado += 1;
      return x;
    });
  }, [linhas, faixa]);

  let acumulado = TOPO_COLUNA;
  const pontos = chaves.map((k, i) => {
    const h = medidas[k];
    if (!(h > 0)) return null;
    const p = { x: xs[i], y: acumulado + h / 2 };
    acumulado += h;
    return p;
  });
  const medido = linhas.length > 0 && pontos.every(Boolean) && altura > 0;

  const idxAtual = linhas.findIndex((l) => l.tipo === 'parada' && l.parada.estado === 'cur');
  // Até onde a estrada fica pintada: a parada da vez; sem ela no trecho, a
  // última linha feita (ou tudo, se a trilha do mês está em dia).
  let idxPintado = idxAtual;
  if (idxPintado < 0) {
    idxPintado = -1;
    linhas.forEach((l, i) => {
      const feito = l.tipo === 'marco' ? l.etapa.estado === 'done' : (l.parada.estado === 'done' || l.parada.estado === 'pulada');
      if (feito) idxPintado = i;
    });
    if (trilha?.foco === 'em_dia') idxPintado = linhas.length - 1;
  }

  // Estrada pintando: ao concluir uma parada, o último trecho (até a nova
  // parada da vez) aparece aos poucos (~0,7 s).
  const [pintura, setPintura] = useState(1);
  const ultimaAnimRef = useRef(null);
  useEffect(() => {
    if (!anim?.seq || anim.seq === ultimaAnimRef.current) return undefined;
    ultimaAnimRef.current = anim.seq;
    if (reduzir || !anim.concluiu) { setPintura(1); return undefined; }
    let vivo = true;
    const ini = Date.now();
    setPintura(0);
    const passo = () => {
      if (!vivo) return;
      const t = Math.min(1, (Date.now() - ini) / 700);
      setPintura(1 - (1 - t) * (1 - t));
      if (t < 1) requestAnimationFrame(passo);
    };
    const id = setTimeout(() => requestAnimationFrame(passo), 250);
    return () => { vivo = false; clearTimeout(id); };
  }, [anim?.seq, anim?.concluiu, reduzir]);

  let estrada = null;
  if (medido) {
    const todos = [{ x: pontos[0].x, y: -40 }, ...pontos, { x: pontos[pontos.length - 1].x, y: altura + 60 }];
    const d = caminhoDaEstrada(todos);
    let dPintado = null;
    let traco = null;
    if (idxPintado >= 0) {
      const ate = todos.slice(0, idxPintado + 2);
      if (trilha?.foco === 'em_dia' && idxPintado === linhas.length - 1) ate.push(todos[todos.length - 1]);
      dPintado = caminhoDaEstrada(ate);
      if (pintura < 1) {
        const lens = comprimentos(ate);
        const total = lens.reduce((a, b) => a + b, 0);
        const ultimo = lens[lens.length - 1] || 0;
        const visivel = total - ultimo * (1 - pintura);
        traco = { dash: `${r1(total + 2)} ${r1(total + 2)}`, offset: r1(total + 2 - visivel) };
      }
    }
    const pintas = pintasDoFundo(largura, altura, faixa + 10);
    estrada = (
      <Svg width={largura} height={altura} style={StyleSheet.absoluteFill} pointerEvents="none">
        {pintas.map((p, i) => (
          <Ellipse key={i} cx={r1(p.x)} cy={r1(p.y)} rx={r1(p.rx)} ry={r1(p.ry)} fill={cores.pinta} opacity={cores.pintaOpacidade} />
        ))}
        <Path d={d} fill="none" stroke={cores.estradaBorda} strokeWidth={50} strokeLinecap="round" />
        <Path d={d} fill="none" stroke={cores.estrada} strokeWidth={40} strokeLinecap="round" />
        <Path d={d} fill="none" stroke={cores.faixa} strokeWidth={3} strokeDasharray="8 10" />
        {dPintado ? (
          <Path
            d={dPintado}
            fill="none"
            stroke={cores.percorrido}
            strokeWidth={6}
            strokeLinecap="round"
            {...(traco ? { strokeDasharray: traco.dash, strokeDashoffset: traco.offset } : null)}
          />
        ) : null}
      </Svg>
    );
  }

  const poseDaPreci = anim?.fechouEtapa ? 'comemorando' : anim?.concluiu ? 'pulando' : trilha?.foco === 'em_dia' ? 'parada' : 'acenando';
  const gatilho = anim?.seq ? `a${anim.seq}` : `v${visita}`;
  const idxPreci = idxAtual >= 0 ? idxAtual : (trilha?.foco === 'em_dia' ? linhas.length - 1 : -1);
  const ptPreci = idxPreci >= 0 ? pontos[idxPreci] : null;

  const topo = fala && fala.texto ? (
    <View style={s.topoFala}>
      <PreciReacao reacao={fala.reacao || 'bora'} tamanho={76} fundoEscuro={!!cores.escuro} espelhar />
      <PreciBalao texto={fala.texto} compacto style={{ flex: 1 }} />
    </View>
  ) : null;

  return (
    <View>
    {topo}
    <View
      style={[s.mapa, { backgroundColor: cores.mapa }]}
      onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}
    >
      {estrada}
      <View style={s.coluna} onLayout={(e) => setAltura(Math.round(e.nativeEvent.layout.height))}>
        {linhas.map((l, i) => {
          const chave = chaves[i];
          const aoMedir = (e) => {
            const { height } = e.nativeEvent.layout;
            setMedidas((m) => (m[chave] === height ? m : { ...m, [chave]: height }));
          };
          const x = xs[i];
          if (l.tipo === 'marco') {
            const futuro = l.etapa.estado === 'lock';
            return (
              <View key={`e${l.etapa.n}`} style={[s.linha, s.linhaMarco]} onLayout={aoMedir} accessible accessibilityRole="header"
                accessibilityLabel={`Etapa ${l.etapa.n}, ${l.etapa.titulo}. ${l.etapa.resumo}`}>
                <View style={{ width: faixa }}>
                  <View style={{ marginLeft: x - MARCO / 2 }}><Marco etapa={l.etapa} cores={cores} /></View>
                </View>
                <View style={s.texto}>
                  <Text style={[s.marcoTitulo, marcoFonte, { color: futuro ? cores.textoFuturo : cores.texto }]} maxFontSizeMultiplier={1.4}>{l.etapa.titulo}</Text>
                  {/* Tour v5 (316): o que se faz nesta etapa, em uma linha. */}
                  {l.etapa.oQue && l.etapa.estado !== 'done' ? <Text style={[s.marcoOque, { color: cores.texto }]}>{l.etapa.oQue}</Text> : null}
                  <Text style={[s.marcoResumo, { color: cores.textoSecundario }]}>{l.etapa.resumo}</Text>
                </View>
              </View>
            );
          }
          const p = l.parada;
          const atual = p.estado === 'cur';
          const toca = p.estado !== 'lock';
          const largDisco = atual ? DISCO_ATUAL.w + DISCO_ATUAL.halo * 2 : DISCO.w;
          return (
            <Pressable
              key={p.key}
              ref={atual ? paradaAtualRef : undefined}
              onLayout={aoMedir}
              onPress={toca ? () => onParada && onParada(p) : undefined}
              disabled={!toca}
              style={({ pressed }) => [s.linha, atual ? s.linhaAtual : s.linhaParada, pressed && { opacity: 0.7 }]}
              accessibilityRole={toca ? 'button' : 'text'}
              accessibilityState={{ disabled: !toca }}
              accessibilityLabel={`${p.titulo}, ${ROTULO_ESTADO[p.estado]}${p.resumo && resumoDiferente(p) ? `. ${p.resumo}` : ''}`}
            >
              <View style={{ width: faixa }}>
                <View style={{ marginLeft: x - largDisco / 2 }}><Disco parada={p} cores={cores} /></View>
              </View>
              <View style={[s.texto, atual && comPreci ? { paddingRight: preciTam + 6 } : null]}>
                <Text style={[atual ? s.paradaTituloAtual : s.paradaTitulo, { color: p.estado === 'lock' ? cores.textoFuturo : cores.texto }]}>{p.titulo}</Text>
                {/* Tour v8 (d-light-41): resumo igual ao título ("3 produtos com preço") não repete. */}
                {p.resumo && !atual && resumoDiferente(p) ? <Text style={[s.paradaResumo, { color: cores.textoSecundario }]}>{p.resumo}</Text> : null}
                {/* Tour v5 (110): o que dá para pular fica claro antes de chegar lá. */}
                {p.podePular && (p.estado === 'lock' || atual) ? <Text style={[s.paradaResumo, { color: cores.textoSecundario }]}>Se não usar, dá para pular</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {comPreci && ptPreci ? (
        <View pointerEvents="none" style={[s.preci, { top: ptPreci.y - preciTam * 0.38, width: preciTam, height: preciTam }]}>
          <SomeComJanela>
            <PreciSegura>
              <PreciSvg tamanho={preciTam} pose={poseDaPreci} gatilho={gatilho} fundoEscuro={!!cores.escuro} />
            </PreciSegura>
          </SomeComJanela>
        </View>
      ) : null}
    </View>
    </View>
  );
}

const s = StyleSheet.create({
  mapa: { borderRadius: 22, overflow: 'hidden', width: '100%' },
  coluna: { paddingTop: TOPO_COLUNA, paddingBottom: 26 },
  linha: { flexDirection: 'row', alignItems: 'center' },
  linhaMarco: { minHeight: 96, paddingVertical: 10 },
  linhaParada: { minHeight: 76, paddingVertical: 8 },
  linhaAtual: { minHeight: 86, paddingVertical: 8 },
  texto: { flex: 1, paddingLeft: 10, paddingRight: 10, minWidth: 0 },
  marco: {
    width: MARCO, height: MARCO, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    transform: [{ rotate: '-6deg' }],
  },
  marcoNumero: { fontFamily: fontFamily.extraBold, fontSize: 20, lineHeight: 24 },
  marcoTitulo: { fontFamily: fontFamily.extraBold, fontSize: 21, lineHeight: 24 },
  marcoResumo: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 17, marginTop: 3 },
  marcoOque: { fontFamily: fontFamily.medium, fontSize: 13.5, lineHeight: 18, marginTop: 3 },
  topoFala: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  paradaTitulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 19 },
  paradaTituloAtual: { fontFamily: fontFamily.extraBold, fontSize: 17, lineHeight: 21 },
  paradaResumo: { fontFamily: fontFamily.medium, fontSize: 12.5, lineHeight: 16, marginTop: 2 },
  halo: { position: 'absolute', top: 0, left: 0 },
  lab: { position: 'absolute' },
  disco: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  preci: { position: 'absolute', right: 4 },
});
