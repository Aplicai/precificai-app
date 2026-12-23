/**
 * PreciSemConexao: o aviso único de "sem internet" (Tour v6, 316/318): a Precí
 * esperando + "Tentar de novo", no lugar da faixa vermelha. A faixa vermelha
 * continua só para erro que não é de rede (ver ehErroDeConexao em
 * src/utils/cargaSegura.js). Usado no Início, Ingredientes, Receitas base,
 * Produtos, Embalagens e Atualizar preços.
 *
 * @param {object} props
 * @param {boolean} [props.temDados] há algo na tela (cache ou carga boa anterior)
 * @param {() => void} props.onRetry
 * @param {boolean} [props.tentando] mostra "Tentando…" no botão
 * @param {string} [props.texto] fala própria da tela (senão, a padrão)
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import PreciDica from './PreciDica';
import { falaSemConexao } from '../../utils/cargaSegura';
import { fala } from '../../data/preciFalas';
import { spacing } from '../../utils/theme';

export default function PreciSemConexao({ temDados = false, onRetry, tentando = false, texto, style }) {
  // Sem nada na tela, a mesma fala do vazio "sem conexão" (preciFalas: vazio.sem_conexao).
  const padrao = temDados ? falaSemConexao({ temDados }) : (fala('vazio.sem_conexao', 0) || falaSemConexao({ temDados }));
  return (
    <View style={[s.wrap, style]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <PreciDica
        reacao="espera"
        texto={texto || padrao}
        botao={onRetry ? { texto: tentando ? 'Tentando…' : 'Tentar de novo', onPress: () => { if (!tentando) onRetry(); } } : undefined}
      />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginBottom: spacing.sm },
});
