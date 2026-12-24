/**
 * PreciToFraco: o alerta "Opa, prejuízo!" da fase B (comadre que reage).
 * .specs/plans/preci-interacoes.md e .specs/plans/mascote-preci.design.md
 *
 * Um produto no prejuízo: a Precí na pose 'fraco' e o balão com borda e
 * título em vermelho (o único lugar com vermelho fora do corpo dela), uma
 * fala contra o preço (nunca contra a pessoa) e UM botão que abre o produto.
 * Quando e onde aparece: regras.toFracoAgora (1 vez por sessão, lista de
 * Produtos). Fica no conteúdo (cabeçalho da lista): nunca cobre botão nem campo.
 */
import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import PreciSvg, { PreciSegura } from './PreciSvg';
import PreciBalao from './PreciBalao';
import { SomeComJanela } from './usePreciVisivel';
import { falaCom, nomeCurto, TITULO_FRACO } from '../../data/preciFalas';
import useNivelDeAnimacao from '../../hooks/useNivelDeAnimacao';
import { nivelDaComemoracao } from '../../utils/pulsoSucesso';

/**
 * @param {object} props
 * @param {{ id: any, nome: string }} props.produto
 * @param {() => void} props.onAcertar abre o produto para acertar o preço
 * @param {() => void} [props.onFechar]
 */
export default function PreciToFraco({ produto, onAcertar, onFechar, style }) {
  const semente = useMemo(() => Math.floor(Math.random() * 1000), []);
  // Rodada UX 1.0.1: agita as asinhas nas 3 primeiras vezes; depois fica só na pose.
  const nivel = useNivelDeAnimacao('preci:fraco', !!produto);
  const gesto = nivel === null ? null : nivelDaComemoracao(nivel).gesto;
  if (!produto) return null;
  const texto = falaCom('fraco.produto', semente, { produto: nomeCurto(produto.nome) });
  if (!texto) return null;
  return (
    <View style={[s.linha, style]}>
      <SomeComJanela>
        <PreciSegura>
          {/* Espelhada: olha para o balão. */}
          <PreciSvg tamanho={64} pose="fraco" gatilho={produto.id} gesto={gesto} style={s.espelho} />
        </PreciSegura>
      </SomeComJanela>
      <PreciBalao
        titulo={TITULO_FRACO}
        tom="alerta"
        texto={texto}
        anunciar
        botao={{ texto: 'Acertar o preço', onPress: onAcertar }}
        onFechar={onFechar}
        style={s.balao}
      />
    </View>
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  espelho: { transform: [{ scaleX: -1 }], marginLeft: -4 },
  balao: { flex: 1 },
});
