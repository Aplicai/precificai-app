/**
 * BotoesRolagem: setas de subir/descer que flutuam no canto da lista, só no
 * web e só quando a lista passa da tela (tour v5, comentário 278: "nem todo
 * mundo tem mouse com bolinha"). Cada toque anda uma "página" (85% da parte
 * visível). Regras puras em src/utils/rolagemWeb.js.
 *
 * Uso (ScrollView, FlatList ou SectionList):
 *
 *   const rolagem = useRolagemWeb();            // ou useRolagemWeb(refQueJaExiste)
 *   <View style={{ flex: 1 }}>
 *     <FlatList ref={rolagem.ref} {...rolagem.props({ onScroll: oQueJaTinha })} ... />
 *     <BotoesRolagem rolagem={rolagem} />
 *   </View>
 *
 * `props(extra)` junta os onLayout/onContentSizeChange/onScroll que a lista já
 * tinha. No celular devolve `extra` intacto (nada muda fora do web).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import Icon from '../Icon';
import { colors } from '../../utils/theme';
import { estadoRolagem, proximoOffset, mostrarSetasDeRolagem, RECUO_SETAS_CELULAR } from '../../utils/rolagemWeb';

/** Aparelho de toque (dedo rola a lista sozinho). */
function temToque() {
  if (!NO_WEB || typeof window === 'undefined') return false;
  try {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
    return typeof navigator !== 'undefined' && Number(navigator.maxTouchPoints) > 0;
  } catch (_) { return false; }
}

const NO_WEB = Platform.OS === 'web';

// Tour desktop v6 (#071/#072/#076/#080): no computador as setas cobriam o "+"
// do Delivery, os campos de preço, a coluna "O que fazer" e a contagem do
// Repensar. Agora elas ficam menores e numa CALHA reservada à direita: a área
// rolável ganha um recuo à direita (só enquanto a lista transborda), e o
// conteúdo nunca passa por baixo delas. No celular nada muda.
const DESKTOP_MIN = 1024;
const BOTAO_DESKTOP = 34;
const MARGEM_DESKTOP = 10;
export const CALHA_DESKTOP = BOTAO_DESKTOP + MARGEM_DESKTOP + 8;

/**
 * Largura do sulco da barra de rolagem do navegador (0 com barras sobrepostas
 * do macOS, ~10–17 px no Windows). Para alinhar o que fica FORA da lista
 * (abas do Relatórios) com o conteúdo de dentro, que perde a calha + o sulco.
 */
let barraCache = null;
export function larguraBarraRolagem() {
  if (!NO_WEB || typeof document === 'undefined' || !document.body) return 0;
  if (barraCache != null) return barraCache;
  try {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll;';
    document.body.appendChild(d);
    barraCache = Math.max(0, d.offsetWidth - d.clientWidth);
    document.body.removeChild(d);
  } catch (_) { barraCache = 0; }
  return barraCache;
}

/** Recuo à direita que a lista com calha ganha no computador (calha + sulco). */
export function recuoDaCalha(width) {
  return NO_WEB && width >= DESKTOP_MIN ? CALHA_DESKTOP + larguraBarraRolagem() : 0;
}

function noScrollavel(lista) {
  if (!lista) return null;
  try {
    if (typeof lista.getScrollableNode === 'function') return lista.getScrollableNode();
    const resp = lista.getScrollResponder?.();
    if (resp && typeof resp.getScrollableNode === 'function') return resp.getScrollableNode();
  } catch (_) { /* sem nó */ }
  return null;
}
const PARADO = { transborda: false, podeSubir: false, podeDescer: false, maximo: 0 };

function igual(a, b) {
  return a.transborda === b.transborda && a.podeSubir === b.podeSubir && a.podeDescer === b.podeDescer;
}

export function useRolagemWeb(refExterno) {
  const refInterno = useRef(null);
  const ref = refExterno || refInterno;
  const medidas = useRef({ altura: 0, conteudo: 0, offset: 0 });
  const [estado, setEstado] = useState(PARADO);
  const { width } = useWindowDimensions();
  const desktop = NO_WEB && width >= DESKTOP_MIN;

  // Calha das setas no computador (ver CALHA_DESKTOP). Tour desktop v6 (084,
  // 089, 099): ligar a calha (e a barra de rolagem) só quando a lista passava
  // da tela fazia o conteúdo pular ~25 px para a esquerda ao abrir uma seção.
  // No computador a calha e o sulco da barra ficam SEMPRE reservados.
  // Tour desktop v6 (052): telas que mostram "carregando" antes da lista
  // (Relatórios) montam o ScrollView depois do efeito: a calha só entrava
  // quando a lista passava da tela e o conteúdo pulava ~25 px. Agora ela é
  // aplicada também no onLayout da lista (idempotente).
  const desktopRef = useRef(desktop);
  desktopRef.current = desktop;
  const larguraRef = useRef(width);
  larguraRef.current = width;
  const aplicarCalha = useCallback(() => {
    if (!NO_WEB) return null;
    const no = noScrollavel(ref.current);
    if (!no || !no.style) return null;
    const d = desktopRef.current;
    const pr = d ? `${CALHA_DESKTOP}px` : '';
    if (no.style.paddingRight !== pr) no.style.paddingRight = pr;
    // Tour v8: tela estreita com mouse — o fim da lista sobe acima das setas.
    const pb = !d && mostrarSetasDeRolagem({ largura: larguraRef.current, toque: temToque() }) ? `${RECUO_SETAS_CELULAR}px` : '';
    if (no.style.paddingBottom !== pb) no.style.paddingBottom = pb;
    if (no.style.boxSizing !== (d ? 'border-box' : '')) no.style.boxSizing = d ? 'border-box' : '';
    if (no.style.scrollbarGutter !== (d ? 'stable' : '')) no.style.scrollbarGutter = d ? 'stable' : '';
    return no;
  }, [ref]);
  useEffect(() => {
    const no = aplicarCalha();
    if (!no) return undefined;
    return () => { try { no.style.paddingRight = ''; no.style.paddingBottom = ''; no.style.scrollbarGutter = ''; } catch (_) { /* desmontou */ } };
    // transborda: reaplica quando a lista aparece depois (carregando → lista).
  }, [aplicarCalha, desktop, estado.transborda]);

  const atualizar = useCallback(() => {
    const novo = estadoRolagem(medidas.current);
    setEstado((antes) => (igual(antes, novo) ? antes : novo));
  }, []);

  const props = useCallback((extra = {}) => {
    if (!NO_WEB) return extra;
    return {
      ...extra,
      scrollEventThrottle: extra.scrollEventThrottle || 32,
      onLayout: (e) => {
        aplicarCalha();
        medidas.current.altura = e?.nativeEvent?.layout?.height || 0;
        atualizar();
        extra.onLayout?.(e);
      },
      onContentSizeChange: (w, h) => {
        medidas.current.conteudo = h || 0;
        atualizar();
        extra.onContentSizeChange?.(w, h);
      },
      onScroll: (e) => {
        const n = e?.nativeEvent || {};
        medidas.current.offset = n.contentOffset?.y || 0;
        if (n.layoutMeasurement?.height) medidas.current.altura = n.layoutMeasurement.height;
        if (n.contentSize?.height) medidas.current.conteudo = n.contentSize.height;
        atualizar();
        extra.onScroll?.(e);
      },
    };
  }, [atualizar, aplicarCalha]);

  const rolar = useCallback((direcao) => {
    const y = proximoOffset({ ...medidas.current, direcao });
    const lista = ref.current;
    if (!lista) return;
    if (typeof lista.scrollToOffset === 'function') lista.scrollToOffset({ offset: y, animated: true });
    else if (typeof lista.scrollTo === 'function') lista.scrollTo({ y, animated: true });
    else lista.getScrollResponder?.()?.scrollTo?.({ y, animated: true });
  }, [ref]);

  return { ref, props, estado, rolar };
}

/**
 * @param {object} props
 * @param {ReturnType<typeof useRolagemWeb>} props.rolagem
 * @param {number} [props.baixo=24] distância do rodapé (suba se houver botão fixo embaixo)
 * @param {object} [props.style]
 */
export default function BotoesRolagem({ rolagem, baixo = 24, style }) {
  const { width } = useWindowDimensions();
  if (Platform.OS !== 'web' || !rolagem?.estado?.transborda) return null;
  // Tour v8: no celular com toque as setas cobriam preços e botões.
  if (!mostrarSetasDeRolagem({ largura: width, toque: temToque() })) return null;
  const desktop = width >= DESKTOP_MIN;
  const { podeSubir, podeDescer } = rolagem.estado;
  return (
    <View style={[s.caixa, desktop && s.caixaDesktop, { bottom: baixo }, style]} pointerEvents="box-none">
      <Botao desktop={desktop} icone="chevron-up" rotulo="Rolar a lista para cima" ativo={podeSubir} onPress={() => rolagem.rolar('subir')} />
      <Botao desktop={desktop} icone="chevron-down" rotulo="Rolar a lista para baixo" ativo={podeDescer} onPress={() => rolagem.rolar('descer')} />
    </View>
  );
}

function Botao({ icone, rotulo, ativo, onPress, desktop = false }) {
  return (
    <Pressable
      onPress={ativo ? onPress : undefined}
      disabled={!ativo}
      style={({ pressed, hovered }) => [s.botao, desktop && s.botaoDesktop, hovered && ativo && s.botaoHover, pressed && { opacity: 0.8 }, !ativo && s.botaoParado]}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: !ativo }}
    >
      <Icon name={icone} size={18} color={colors.primary} duotone={false} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  caixa: { position: 'absolute', right: 16, gap: 8, zIndex: 20 },
  caixaDesktop: { right: MARGEM_DESKTOP, gap: 6 },
  botaoDesktop: { width: BOTAO_DESKTOP, height: BOTAO_DESKTOP, borderRadius: BOTAO_DESKTOP / 2 },
  botao: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6,
    elevation: 3,
    cursor: 'pointer',
  },
  botaoHover: { borderColor: colors.primary },
  botaoParado: { opacity: 0.35, cursor: 'default' },
});
