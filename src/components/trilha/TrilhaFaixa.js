/**
 * TrilhaFaixa: a faixa baixa da trilha no topo da Home (decisão de 22/12/2026:
 * o mapa inteiro tomava a tela e ninguém via que precisava rolar).
 *
 * Só a etapa atual, com a cara da estrada:
 * - linha de cima: o marco da etapa (quadradinho inclinado com o número), o
 *   nome da etapa em DM Sans ExtraBold e "Etapa 1 de 6 · 2 de 5 paradas";
 * - embaixo: uma estradinha na horizontal com um disco por parada da etapa
 *   (feita com ✓, a da vez em amarelo com halo, futura em cinza) e o trecho
 *   percorrido pintado de verde até a parada da vez;
 * - a Precí de pé no fim da estradinha, à direita (acena a cada volta à Home,
 *   pula quando uma parada é concluída, comemora ao fechar uma etapa).
 *
 * ~116dp de altura. O cartão da parada da vez (TrilhaCartao) vem logo embaixo,
 * igual ao de antes. "Ver a trilha inteira" abre o mapa completo (TrilhaMapa).
 * Cores do theme.js (trilhaCores), ícones Streamline (Icon), sem caixa-alta.
 */
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Path, Ellipse } from 'react-native-svg';
import Icon from '../Icon';
import PreciSvg, { PreciSegura } from '../preci/PreciSvg';
import { SomeComJanela } from '../preci/usePreciVisivel';
import { fontFamily } from '../../utils/theme';

const MARCO = 34;
const DISCO = { w: 30, h: 28, lab: 3 };
const DISCO_ATUAL = { w: 38, h: 35, lab: 4, halo: 5 };
const ESTRADA_H = 46;
const PRECI = 70;
const PAD = 14;

function Marco({ n, cores }) {
  return (
    <View style={[s.marco, { backgroundColor: cores.marco }]}>
      <Text style={[s.marcoNumero, { color: cores.marcoNumero }]} maxFontSizeMultiplier={1.2}>{n}</Text>
    </View>
  );
}

function Disco({ parada, cores }) {
  if (parada.estado === 'cur') {
    const d = DISCO_ATUAL;
    const W = d.w + d.halo * 2;
    const H = d.h + d.halo * 2;
    return (
      <View style={{ width: W, height: H + d.lab }}>
        <View style={[s.abs, { top: 0, left: 0, width: W, height: H, borderRadius: H / 2, backgroundColor: cores.atualHalo }]} />
        <View style={[s.abs, { top: d.halo + d.lab, left: d.halo, width: d.w, height: d.h, borderRadius: d.h / 2, backgroundColor: cores.atualLabio }]} />
        <View style={[s.abs, s.centro, { top: d.halo, left: d.halo, width: d.w, height: d.h, borderRadius: d.h / 2, backgroundColor: cores.atual }]}>
          <Icon name={parada.icon} size={18} color={cores.atualIcone} duotone={false} />
        </View>
      </View>
    );
  }
  const d = DISCO;
  let fundo = cores.futura; let labio = cores.futuraLabio; let icone = parada.icon; let cor = cores.futuraIcone;
  if (parada.estado === 'done') { fundo = cores.feita; labio = cores.feitaLabio; icone = 'check'; cor = cores.feitaIcone; }
  if (parada.estado === 'pulada') { fundo = cores.pulada; labio = cores.puladaLabio; icone = 'chevrons-right'; cor = cores.puladaIcone; }
  return (
    <View style={{ width: d.w, height: d.h + d.lab }}>
      <View style={[s.abs, { top: d.lab, left: 0, width: d.w, height: d.h, borderRadius: d.h / 2, backgroundColor: labio }]} />
      <View style={[s.abs, s.centro, { top: 0, left: 0, width: d.w, height: d.h, borderRadius: d.h / 2, backgroundColor: fundo }]}>
        <Icon name={icone} size={15} color={cor} duotone={false} />
      </View>
    </View>
  );
}

const ROTULO_ESTADO = { done: 'feita', pulada: 'você não usa', cur: 'parada da vez', lock: 'ainda não' };

/**
 * @param {object} props
 * @param {object} props.faixa      faixaDaTrilha(trilha)
 * @param {object} props.cores      trilhaCores.claro | .escuro
 * @param {string} props.pose       pose da Precí
 * @param {any} props.gatilho       muda → a Precí repete o gesto
 * @param {(key) => void} [props.onParada]  toque num disco feito/da vez
 * @param {() => void} [props.onAbrir]  Tour v5 (110): toque na faixa abre a trilha inteira
 * @param {boolean} [props.semPreci]  computador: a Precí grande fica ao lado da trilha (Trilha.js)
 */
export default function TrilhaFaixa({ faixa, cores, pose = 'acenando', gatilho, onParada, onAbrir, semPreci = false }) {
  const [largura, setLargura] = useState(0);
  if (!faixa) return null;
  const n = faixa.paradas.length;
  // Estradinha: do canto esquerdo até a Precí; um "lugar" por parada.
  const slot = largura > 0 ? largura / Math.max(1, n) : 0;
  const xs = faixa.paradas.map((_, i) => slot * (i + 0.5));
  const idxAtual = faixa.paradas.findIndex((p) => p.estado === 'cur');
  let idxPintado = idxAtual;
  if (idxPintado < 0) faixa.paradas.forEach((p, i) => { if (p.estado === 'done' || p.estado === 'pulada') idxPintado = i; });
  const cy = ESTRADA_H / 2;
  // Vai até a borda da direita: a Precí fica de pé no fim da estradinha.
  // Sem a Precí (computador), a estradinha termina na borda com o mesmo respiro.
  const fimDireita = semPreci ? PAD : PRECI + 8;
  const estrada = `M0,${cy} H${largura + PAD + fimDireita}`;

  return (
    <Pressable
      onPress={onAbrir}
      disabled={!onAbrir}
      style={({ pressed }) => [s.faixa, semPreci && { paddingRight: PAD }, { backgroundColor: cores.mapa }, pressed && onAbrir ? { opacity: 0.92 } : null]}
      accessibilityHint={onAbrir ? 'Abre a trilha inteira' : undefined}
    >
      <View style={s.topo} accessible accessibilityRole={onAbrir ? 'button' : 'header'}
        accessibilityLabel={`${faixa.rotulo}, ${faixa.etapa.titulo}${faixa.progresso ? `. ${faixa.progresso}` : ''}${onAbrir ? '. Ver a trilha inteira' : ''}`}>
        <Marco n={faixa.etapa.n} cores={cores} />
        <View style={s.topoTexto}>
          {/* Passada final web 1.0.1 (print 002): "Seus ingredie..." cortava; até 2 linhas. */}
          <Text style={[s.titulo, { color: cores.texto }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>{faixa.etapa.titulo}</Text>
          <Text style={[s.sub, { color: cores.textoSecundario }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>{faixa.progresso ? `${faixa.rotulo} · ${faixa.progresso}` : faixa.rotulo}</Text>
        </View>
        {onAbrir ? <Icon name="chevron-right" size={18} color={cores.textoSecundario} duotone={false} /> : null}
      </View>
      <View style={s.estrada} onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
        {largura > 0 ? (
          <>
            <Svg width={largura + PAD + fimDireita} height={ESTRADA_H} style={[StyleSheet.absoluteFill, { left: -PAD }]} pointerEvents="none">
              <Ellipse cx={PAD + 2} cy={cy - 14} rx={2.4} ry={2.1} fill={cores.pinta} opacity={cores.pintaOpacidade} />
              <Path d={estrada} stroke={cores.estradaBorda} strokeWidth={30} />
              <Path d={estrada} stroke={cores.estrada} strokeWidth={22} />
              <Path d={estrada} stroke={cores.faixa} strokeWidth={2.5} strokeDasharray="7 8" />
              {idxPintado >= 0 ? (
                <Path d={`M0,${cy} H${Math.round(PAD + xs[idxPintado])}`} stroke={cores.percorrido} strokeWidth={5} strokeLinecap="round" />
              ) : null}
            </Svg>
            {faixa.paradas.map((p, i) => {
              const atual = p.estado === 'cur';
              const w = atual ? DISCO_ATUAL.w + DISCO_ATUAL.halo * 2 : DISCO.w;
              const h = atual ? DISCO_ATUAL.h + DISCO_ATUAL.halo * 2 + DISCO_ATUAL.lab : DISCO.h + DISCO.lab;
              const toca = p.estado !== 'lock' && !!onParada;
              return (
                <Pressable
                  key={p.key}
                  onPress={toca ? () => onParada(p.key) : undefined}
                  disabled={!toca}
                  hitSlop={6}
                  style={[s.abs, { left: Math.round(xs[i] - w / 2), top: Math.round(cy - (h - (atual ? DISCO_ATUAL.lab : DISCO.lab)) / 2) }]}
                  accessibilityRole={toca ? 'button' : 'text'}
                  accessibilityLabel={`${p.titulo}, ${ROTULO_ESTADO[p.estado] || ''}`}
                >
                  <Disco parada={p} cores={cores} />
                </Pressable>
              );
            })}
          </>
        ) : null}
      </View>
      {semPreci ? null : (
        <View pointerEvents="none" style={s.preci}>
          <SomeComJanela>
            <PreciSegura>
              <PreciSvg tamanho={PRECI} pose={pose} gatilho={gatilho} fundoEscuro={!!cores.escuro} />
            </PreciSegura>
          </SomeComJanela>
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  faixa: { borderRadius: 22, overflow: 'hidden', width: '100%', paddingTop: 12, paddingBottom: 10, paddingLeft: PAD, paddingRight: PRECI + 8 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42 },
  topoTexto: { flex: 1, minWidth: 0 },
  marco: {
    width: MARCO, height: MARCO, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    transform: [{ rotate: '-6deg' }],
  },
  marcoNumero: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 22 },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 22 },
  sub: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 17, marginTop: 1 },
  estrada: { height: ESTRADA_H, marginTop: 8 },
  abs: { position: 'absolute' },
  centro: { alignItems: 'center', justifyContent: 'center' },
  preci: { position: 'absolute', right: 6, bottom: 10, width: PRECI, height: PRECI },
});
