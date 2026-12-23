/**
 * PreciInline: a Precí ao lado de uma fala, dentro do conteúdo (cartão da
 * Jornada, telas vazias). Nunca flutua por cima de nada: ocupa o próprio lugar.
 * Falha no desenho: fica só o balão.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import PreciSvg, { PreciSegura } from './PreciSvg';
import PreciBalao from './PreciBalao';
import usePreciVisivel, { ESCONDIDA } from './usePreciVisivel';

export default function PreciInline({ texto, pose = 'parada', gatilho, tamanho = 56, animar = true, botao, compacto = false, fundoEscuro = false, style }) {
  // Da página: some (guardando o lugar) com diálogo de Precí por cima.
  const aparece = usePreciVisivel('pagina');
  if (!texto) return null;
  return (
    // Com diálogo de Precí por cima, some só o desenho (guardando o lugar): o
    // balão fica, sem buraco na página.
    <View style={[s.linha, style]}>
      <View style={!aparece && ESCONDIDA} pointerEvents="none">
        <PreciSegura>
          {/* Espelhada: olha para o balão. */}
          <PreciSvg tamanho={tamanho} pose={pose} gatilho={gatilho} animar={animar} fundoEscuro={fundoEscuro} style={s.espelho} />
        </PreciSegura>
      </View>
      <PreciBalao texto={texto} botao={botao} compacto={compacto} style={s.balao} />
    </View>
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  espelho: { transform: [{ scaleX: -1 }], marginLeft: -4 },
  balao: { flex: 1 },
});
