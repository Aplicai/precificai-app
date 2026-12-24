/**
 * PreciCompanheira: a Precí no canto, só na Entrada (até o 1º preço).
 * .specs/plans/preci-no-app.design.md
 *
 * - Recebe a fase e o passo e escolhe a fala (src/data/preciFalas.js).
 *   Trocou o passo: vira a cabeça e troca o balão; se o preço mudou (uma
 *   camada entrou na pilha), dá um pulinho. No resultado, comemora.
 * - Minimizável: vira o rostinho, que reabre o balão. Fica salvo no aparelho.
 * - Teclado aberto ou tela baixa: encolhe para o rostinho.
 * - Celular: uma faixa no fluxo da tela, logo acima do rodapé (nunca por cima
 *   de botão ou campo). Computador largo: na sobra ao lado do formulário.
 *   A Entrada desenha as duas (`onde`); cada uma só aparece no seu lugar.
 * - Falha no desenho: fica só o balão. A Precí nunca trava a Entrada.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PreciSvg, { PreciRosto, PreciSegura } from './PreciSvg';
import PreciBalao from './PreciBalao';
import PreciReacao from './PreciReacao';
import usePreciVisivel, { ESCONDIDA } from './usePreciVisivel';
import useNivelDeAnimacao from '../../hooks/useNivelDeAnimacao';
import { nivelDaComemoracao } from '../../utils/pulsoSucesso';
import { falaDaEntrada } from '../../data/preciFalas';
import {
  formaDaCompanheira, lugarDaCompanheira, poseDaEntrada, deuPulinho, lerMinimizada, salvarMinimizada,
  LARGURA_LATERAL,
} from './regras';

// Minimizado lido uma vez por sessão (as duas instâncias da Entrada e as
// próximas montagens já começam certas, sem piscar o balão).
let minimizadaCache = null;
const ouvintes = new Set();
function definirMinimizada(v) {
  minimizadaCache = !!v;
  ouvintes.forEach((fn) => fn(minimizadaCache));
  salvarMinimizada(AsyncStorage, minimizadaCache);
}

/** Tour v6 (337): conta saiu/trocou — a próxima começa com a Precí aberta. */
export function esquecerCompanheiraMinimizada() {
  minimizadaCache = null;
  ouvintes.forEach((fn) => { try { fn(false); } catch (_) {} });
}

function useMinimizada() {
  const [v, setV] = useState(minimizadaCache);
  useEffect(() => {
    ouvintes.add(setV);
    if (minimizadaCache == null) {
      lerMinimizada(AsyncStorage).then((lido) => {
        if (minimizadaCache == null) minimizadaCache = lido;
        ouvintes.forEach((fn) => fn(minimizadaCache));
      });
    }
    return () => { ouvintes.delete(setV); };
  }, []);
  return v;
}

/**
 * @param {object} props
 * @param {'base'|'lado'} props.onde
 * @param {string} props.fase  receita | custos | vendas
 * @param {string} props.passo
 * @param {number} [props.preco] preço da pilha agora (pulinho quando muda de um passo para outro)
 * @param {boolean} [props.tecladoAberto]
 * @param {number} [props.larguraColuna=520] largura da coluna do formulário (760 no computador)
 * @param {number} [props.larguraArea] largura da área da tela (sem a sidebar); padrão: a janela
 * @param {number} [props.topo=150] distância do topo no modo 'lado'
 * @param {number} [props.margemBaixo=0] espaço extra embaixo no modo 'base' (tela sem rodapé:
 *   a barra de gestos do Android/iPhone não pode ficar por cima do balão)
 * @param {'completo'|'proximo'} [props.modo] próximo produto: falas sem "contas do mês"
 * @param {'ganha'|'apertado'|'perde'|null} [props.comparacao] resultado comparado com o
 *   preço de hoje (tour v6, 086): festa / preocupada / "Opa, prejuízo!" (fraco)
 */
export default function PreciCompanheira({ onde, fase, passo, preco = 0, tecladoAberto = false, larguraColuna = 520, larguraArea, topo = 150, margemBaixo = 0, modo, comparacao = null }) {
  const { width: larguraJanela, height } = useWindowDimensions();
  // Tour desktop final (109–111): no computador a tela fica dentro da
  // sidebar; a área real (medida pela Entrada) decide, não a janela.
  const width = Number(larguraArea) > 0 ? Number(larguraArea) : larguraJanela;
  const lugar = lugarDaCompanheira(width, larguraColuna);
  const minimizada = useMinimizada();
  // Rodada UX 1.0.1: nas 3 primeiras visitas à Entrada ela gesticula inteira;
  // depois só o pulinho curto (só a instância que aparece conta a visita).
  const nivel = useNivelDeAnimacao('preci:entrada', onde === lugar);
  const gesto = nivel === null ? null : nivelDaComemoracao(nivel).gesto;
  // Uma variação de fala por visita à Entrada.
  const semente = useMemo(() => Math.floor(Math.random() * 1000), []);
  // Uma Precí por vez (./palco.js): com diálogo de Precí aberto, ela some.
  const aparece = usePreciVisivel('pagina');

  // Pulinho: o preço de quando o passo anterior abriu × o de agora (a
  // resposta do passo anterior mexe no preço enquanto a pessoa digita).
  const precoEntradaRef = useRef(null);
  const passoRef = useRef(null);
  const [pulou, setPulou] = useState(false);
  useEffect(() => {
    if (passoRef.current === passo) return;
    const antes = precoEntradaRef.current;
    passoRef.current = passo;
    setPulou(antes != null && deuPulinho(antes, preco));
    precoEntradaRef.current = Number(preco) || 0;
  }, [passo]); // eslint-disable-line react-hooks/exhaustive-deps

  if (onde !== lugar) return null;
  // Área ainda não medida (larguraArea = 0): espera 1 quadro em vez de
  // aparecer no lugar errado (por cima da coluna) e pular.
  if (larguraArea !== undefined && !(Number(larguraArea) > 0)) return null;
  if (minimizada == null) return null; // ainda lendo do aparelho
  const aoLado = lugar === 'lado';
  const forma = formaDaCompanheira({ minimizada, tecladoAberto, alturaTela: height, aoLado });
  const comp = passo === 'resultado' ? comparacao : null;
  const texto = falaDaEntrada(fase, passo, semente, { modo, comparacao: comp });
  let pose = poseDaEntrada(passo);
  if (pulou && pose === 'falando') pose = 'pulando';
  // 086: prejuízo de verdade é só 'fraco' (pose animada); o resto é reação estática.
  if (comp === 'perde') pose = 'fraco';
  const reacaoComp = comp === 'ganha' ? 'festa' : comp === 'apertado' ? 'preocupa' : null;
  const figura = (tam, estilo) => (reacaoComp
    ? <PreciReacao reacao={reacaoComp} tamanho={tam} mostrar espelhar />
    : <PreciSvg tamanho={tam} pose={pose} gatilho={`${passo}-${comp || ''}`} gesto={gesto} style={estilo} />);

  if (aoLado) {
    if (!aparece) return null;
    const sobra = (width - larguraColuna) / 2;
    const left = Math.max(12, sobra - LARGURA_LATERAL - 24);
    return (
      <View style={[s.lado, { left, top: topo, width: LARGURA_LATERAL }]} pointerEvents="box-none">
        {forma === 'balao' ? (
          <>
            <PreciBalao texto={texto} rabo="baixo" anunciar onMinimizar={() => definirMinimizada(true)} />
            <View style={s.ladoPreci}>
              <PreciSegura>
                {figura(104, s.espelho)}
              </PreciSegura>
            </View>
          </>
        ) : (
          <Rostinho onPress={() => definirMinimizada(false)} tamanho={48} style={{ alignSelf: 'flex-end' }} />
        )}
      </View>
    );
  }

  if (forma === 'rostinho') {
    // Teclado aberto: só o rosto, sem toque (reabrir com o teclado cobriria o campo).
    const podeAbrir = minimizada && !tecladoAberto;
    return (
      <View style={[s.base, s.baseRostinho, margemBaixo ? { paddingBottom: 4 + margemBaixo } : null, !aparece && ESCONDIDA]} pointerEvents={aparece ? 'auto' : 'none'}>
        <View style={[s.coluna, { maxWidth: larguraColuna }]}>
          <Rostinho tamanho={tecladoAberto ? 28 : 34} onPress={podeAbrir ? () => definirMinimizada(false) : null} />
        </View>
      </View>
    );
  }

  return (
    <View style={[s.base, margemBaixo ? { paddingBottom: 6 + margemBaixo } : null, !aparece && ESCONDIDA]} pointerEvents={aparece ? 'auto' : 'none'}>
      <View style={[s.coluna, { maxWidth: larguraColuna }, s.baseLinha]}>
        <PreciSegura>
          {figura(60, s.espelho)}
        </PreciSegura>
        <PreciBalao texto={texto} anunciar onMinimizar={() => definirMinimizada(true)} compacto style={{ flex: 1 }} />
      </View>
    </View>
  );
}

function Rostinho({ tamanho, onPress, style }) {
  const rosto = (
    <PreciSegura>
      <PreciRosto tamanho={tamanho} />
    </PreciSegura>
  );
  if (!onPress) return <View style={style} accessible={false}>{rosto}</View>;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel="Abrir a dica da Precí"
    >
      {rosto}
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 6 },
  baseRostinho: { paddingTop: 2, paddingBottom: 4 },
  coluna: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  baseLinha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  espelho: { transform: [{ scaleX: -1 }] },
  lado: { position: 'absolute', alignItems: 'stretch' },
  ladoPreci: { alignItems: 'flex-end', marginTop: 4, marginRight: 8 },
});
