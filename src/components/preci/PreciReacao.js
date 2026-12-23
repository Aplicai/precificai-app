/**
 * PreciReacao: desenha uma das 80 reações aprovadas da Precí
 * (docs/marketing/mascote/PRECI-REACOES.md) a partir do SVG gerado em
 * ./reacoesSvg.js. Estática (o movimento fica nas 7 poses do PreciSvg).
 * Decorativa: o leitor de tela lê o balão, não ela.
 *
 * Reação desconhecida cai em 'dica'. Não espelhar as de SEM_ESPELHO (cifrão,
 * visto, Z, gráfico ficariam ao contrário).
 *
 * Uma Precí por vez (./palco.js): `naJanela` = está num diálogo/folha/modal
 * (registra e só aparece se for a janela de cima); sem ela, é da página e some
 * enquanto houver janela com Precí. `mostrar` (boolean) = quem chama já
 * decidiu (PreciDica, PreciFaixa), sem ouvir o palco de novo.
 * `recolher` = ao esconder, zera também a largura (passe o gap da linha).
 */
import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { REACOES_SVG } from './reacoesSvg';
import { PreciSegura } from './PreciSvg';
import { reacaoNoTamanho, podeEspelhar } from './reacoes';
import usePreciVisivel, { ESCONDIDA } from './usePreciVisivel';

export default function PreciReacao({ reacao = 'dica', tamanho = 72, fundoEscuro = false, espelhar = false, naJanela = false, mostrar, recolher, style }) {
  const decidida = typeof mostrar === 'boolean';
  const doPalco = usePreciVisivel(decidida ? 'livre' : (naJanela ? 'janela' : 'pagina'));
  const aparece = decidida ? mostrar : doPalco;
  // Pequena demais para a plaquinha/objeto: o rosto mais parecido (reacoes.js).
  const k = reacaoNoTamanho(reacao, tamanho);
  const xml = REACOES_SVG[k][fundoEscuro ? 1 : 0];
  const vira = espelhar && podeEspelhar(k);
  // `recolher` (número = o gap da linha): escondida, ela também perde a
  // largura e o balão ocupa a linha toda, sem vão à esquerda (tour desktop v6:
  // 016, 033, 041). A altura fica, então a linha não encolhe na vertical.
  const recolhida = !aparece && recolher != null && recolher !== false
    ? { width: 0, overflow: 'hidden', marginRight: -(Number(recolher) || 0) }
    : null;
  return (
    <PreciSegura>
      <View
        style={[{ width: tamanho, height: tamanho }, vira && { transform: [{ scaleX: -1 }] }, style, !aparece && ESCONDIDA, recolhida]}
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <SvgXml xml={xml} width={tamanho} height={tamanho} />
      </View>
    </PreciSegura>
  );
}
