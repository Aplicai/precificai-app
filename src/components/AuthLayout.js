/**
 * AuthLayout — moldura das telas de entrar / criar conta (17/12/2026).
 *
 * Marca (símbolo P + "precificaí" + frase) com ALTURA FIXA e o quadro branco
 * logo abaixo, sempre a partir do topo: o quadro fica na mesma posição nas 3
 * telas (Entrar, Criar conta, Cadastro com e-mail) e não sobe/desce quando o
 * conteúdo muda (antes o `justifyContent: 'center'` mexia o quadro a cada tela).
 *
 *   <AuthTela rodape={<LinkAbaixo ... />}>
 *     <View style={authStyles.card}>...</View>
 *   </AuthTela>
 */
import React from 'react';
import { View, Text, Image, ScrollView, KeyboardAvoidingView, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { COMPORTAMENTO_TECLADO } from './TecladoNoModal';
import { useTopoSeguro } from './TelaSemCabecalho';
import { colors, spacing, fontFamily, borderRadius } from '../utils/theme';

export const FRASE_MARCA = 'Precificação inteligente\npara o seu negócio de alimentação';

const ALTURA_MARCA = 176;

export function AuthMarca() {
  return (
    <View style={styles.marca} accessibilityRole="header" accessibilityLabel={`Precificaí. ${FRASE_MARCA.replace('\n', ' ')}`}>
      <Image source={require('../../assets/images/logo-p-white.png')} style={styles.simbolo} resizeMode="contain" />
      <Image source={require('../../assets/images/logo-header-white.png')} style={styles.logotipo} resizeMode="contain" />
      <Text style={styles.frase}>{FRASE_MARCA}</Text>
    </View>
  );
}

/** Link branco abaixo do quadro ("Já tem conta? Entrar"). */
export function LinkAbaixo({ texto, link, onPress }) {
  return (
    <View style={styles.abaixo}>
      <Text style={styles.abaixoTexto}>{texto} </Text>
      <TouchableOpacity onPress={onPress} accessibilityRole="link" style={styles.abaixoBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Text style={styles.abaixoLink}>{link}</Text>
      </TouchableOpacity>
    </View>
  );
}

export function AuthTela({ children, rodape }) {
  const topo = useTopoSeguro();
  const { height } = useWindowDimensions();
  // Mesmo recuo nas 3 telas: depende só da altura da janela, nunca do conteúdo.
  const recuo = Math.round(Math.max(24, Math.min(88, (height - 720) / 2 + 24)));
  return (
    <KeyboardAvoidingView style={[styles.container, { paddingTop: topo }]} behavior={COMPORTAMENTO_TECLADO}>
      <ScrollView contentContainerStyle={[styles.inner, { paddingTop: recuo }]} keyboardShouldPersistTaps="handled">
        <AuthMarca />
        {children}
        {rodape}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export const authStyles = StyleSheet.create({
  card: {
    backgroundColor: '#fff', borderRadius: borderRadius.xl,
    paddingHorizontal: spacing.lg, paddingTop: 28, paddingBottom: spacing.lg,
  },
  titulo: { fontSize: 22, lineHeight: 28, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text, textAlign: 'center' },
  subtitulo: { fontSize: 15, lineHeight: 22, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: 6 },
  label: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 8, marginTop: 18 },
  // Termos dentro do quadro, sempre legíveis (antes cinza-claro #B0BEC5).
  termos: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, textAlign: 'center', marginTop: 16, fontFamily: fontFamily.regular },
  termosLink: { color: colors.text, textDecorationLine: 'underline', fontFamily: fontFamily.medium },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary },
  inner: {
    flexGrow: 1, justifyContent: 'flex-start', paddingHorizontal: spacing.lg,
    paddingBottom: 40, maxWidth: 440, width: '100%', alignSelf: 'center',
  },
  marca: { height: ALTURA_MARCA, alignItems: 'center', justifyContent: 'flex-start' },
  simbolo: { width: 44, height: 58 },
  logotipo: { width: 148, height: 36, marginTop: 10 },
  frase: {
    color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 21,
    fontFamily: fontFamily.regular, textAlign: 'center', marginTop: 12,
  },
  abaixo: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: spacing.lg },
  abaixoTexto: { color: 'rgba(255,255,255,0.88)', fontSize: 15, fontFamily: fontFamily.regular },
  abaixoBtn: { minHeight: 44, justifyContent: 'center' },
  abaixoLink: { color: '#fff', fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700', textDecorationLine: 'underline' },
});
