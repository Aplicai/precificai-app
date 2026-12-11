/**
 * Ajudas para telas sem cabeçalho no app instalado (Android edge-to-edge,
 * entalhe do iPhone): sem isso o conteúdo fica embaixo da barra de status, e
 * o StatusBar global "light" (ícones brancos) some em fundo claro.
 *
 *   const topo = useTopoSeguro();          // 0 no web (comportamento igual)
 *   <View style={[styles.tela, { paddingTop: topo }]}>
 *     <StatusBarDaTela />                  // ícones escuros só com a tela em foco
 *
 * No web nada muda: o topo é 0 e o StatusBar não é renderizado.
 */
import React from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';

export function useTopoSeguro() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'web' ? 0 : (insets?.top || 0);
}

/**
 * Ícones da barra de status para esta tela. Só vale com a tela em foco: numa
 * pilha a tela de baixo continua montada, e o estilo dela não pode vazar para
 * a tela de cima (cabeçalho verde precisa dos ícones claros do App.js).
 */
export function StatusBarDaTela({ style = 'dark' }) {
  const focada = useIsFocused();
  if (Platform.OS === 'web' || !focada) return null;
  return <StatusBar style={style} />;
}
