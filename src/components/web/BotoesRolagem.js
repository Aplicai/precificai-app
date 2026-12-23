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
import React, { useCallback, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, Platform } from 'react-native';
import Icon from '../Icon';
import { colors } from '../../utils/theme';
import { estadoRolagem, proximoOffset } from '../../utils/rolagemWeb';

const NO_WEB = Platform.OS === 'web';
const PARADO = { transborda: false, podeSubir: false, podeDescer: false, maximo: 0 };

function igual(a, b) {
  return a.transborda === b.transborda && a.podeSubir === b.podeSubir && a.podeDescer === b.podeDescer;
}

export function useRolagemWeb(refExterno) {
  const refInterno = useRef(null);
  const ref = refExterno || refInterno;
  const medidas = useRef({ altura: 0, conteudo: 0, offset: 0 });
  const [estado, setEstado] = useState(PARADO);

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
  }, [atualizar]);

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
  if (Platform.OS !== 'web' || !rolagem?.estado?.transborda) return null;
  const { podeSubir, podeDescer } = rolagem.estado;
  return (
    <View style={[s.caixa, { bottom: baixo }, style]} pointerEvents="box-none">
      <Botao icone="chevron-up" rotulo="Rolar a lista para cima" ativo={podeSubir} onPress={() => rolagem.rolar('subir')} />
      <Botao icone="chevron-down" rotulo="Rolar a lista para baixo" ativo={podeDescer} onPress={() => rolagem.rolar('descer')} />
    </View>
  );
}

function Botao({ icone, rotulo, ativo, onPress }) {
  return (
    <Pressable
      onPress={ativo ? onPress : undefined}
      disabled={!ativo}
      style={({ pressed, hovered }) => [s.botao, hovered && ativo && s.botaoHover, pressed && { opacity: 0.8 }, !ativo && s.botaoParado]}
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
