/**
 * PreciDica: a Precí (uma das 80 reações) + balão com UMA fala. Para dentro de
 * formulários, folhas de ajuda, avisos de validação e janelas de confirmação,
 * onde a faixa minimizável (PreciFaixa) não cabe.
 *
 * Regra do Erick (23/12/2026): no máximo UMA Precí por tela, sem ficar "too
 * much". Quem usa PreciDica numa tela não usa PreciFaixa na mesma.
 *
 * @param {object} props
 * @param {string} props.texto        a fala (curta: até ~2 linhas no celular)
 * @param {string} [props.reacao]     chave de REACOES ou momento de REACAO_DO_MOMENTO
 * @param {string} [props.titulo]     linha forte acima do texto
 * @param {'lado'|'cima'} [props.layout='lado'] cima = Precí centralizada acima do balão (janelas)
 * @param {number} [props.tamanho]
 * @param {{texto:string,onPress:()=>void}} [props.botao]
 * @param {'normal'|'alerta'} [props.tom]
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import PreciReacao from './PreciReacao';
import PreciBalao from './PreciBalao';
import { reacaoDe } from './reacoes';
import { spacing } from '../../utils/theme';

export default function PreciDica({ texto, reacao = 'dica', titulo, layout = 'lado', tamanho, botao, tom, fundoEscuro = false, style }) {
  if (!texto) return null;
  const k = reacaoDe(reacao);
  if (layout === 'cima') {
    return (
      <View style={[s.cima, style]}>
        <PreciReacao reacao={k} tamanho={tamanho || 96} fundoEscuro={fundoEscuro} />
        <PreciBalao texto={texto} titulo={titulo} rabo="nenhum" botao={botao} tom={tom} compacto style={s.balaoCima} />
      </View>
    );
  }
  return (
    <View style={[s.linha, style]}>
      <PreciReacao reacao={k} tamanho={tamanho || 56} fundoEscuro={fundoEscuro} espelhar />
      <PreciBalao texto={texto} titulo={titulo} botao={botao} tom={tom} compacto style={s.balao} />
    </View>
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: spacing.xs, maxWidth: 720 },
  balao: { flex: 1 },
  cima: { alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
  balaoCima: { alignSelf: 'stretch' },
});
