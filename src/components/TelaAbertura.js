/**
 * Tela de abertura em JS (22/12/2026): igual à abertura nativa (app.json →
 * expo-splash-screen: fundo branco, o "p" da marca com 200 de largura), para
 * as esperas da abertura (fontes, sessão, rota inicial) parecerem uma tela só.
 * No caminho normal ela fica por baixo da abertura nativa, que só some quando
 * a 1ª tela de verdade desenha (src/utils/splashApp.js).
 */
import React from 'react';
import { View, Image, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';

export const COR_ABERTURA = '#ffffff';

export default function TelaAbertura() {
  return (
    <View
      style={{ flex: 1, backgroundColor: COR_ABERTURA, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel="Carregando"
    >
      {Platform.OS !== 'web' ? <StatusBar style="dark" /> : null}
      <Image source={require('../../assets/splash-icon.png')} style={{ width: 200, height: 200 }} resizeMode="contain" />
    </View>
  );
}
