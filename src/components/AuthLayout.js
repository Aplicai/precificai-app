/**
 * AuthLayout — moldura das telas de entrar / criar conta / esqueci a senha.
 *
 * Opção A do login (18/12/2026), com as cores trocadas a pedido do Erick
 * (26/12/2026: a Precí verde no fundo verde sumia): topo CREME com o P, a marca
 * e a frase (ou, no Login, a Precí e a frase), e uma onda suave que desce para
 * o fundo VERDE. Sem desenhos de fundo desde 23/12/2026. O quadro branco
 * sobrepõe a onda.
 *
 * A marca tem ALTURA FIXA e o quadro vem logo abaixo, sempre a partir do topo:
 * o quadro fica na mesma posição nas telas e não sobe/desce quando o conteúdo
 * muda. Com o teclado aberto o topo encolhe para uma linha (P + marca pequena)
 * para o campo ativo e o botão principal continuarem à vista.
 *
 *   <AuthTela rodape={<LinkAbaixo ... />}>
 *     <View style={authStyles.card}>...</View>
 *   </AuthTela>
 */
import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View, Text, Image, ScrollView, KeyboardAvoidingView, StyleSheet, TouchableOpacity, Keyboard, Platform, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { COMPORTAMENTO_TECLADO } from './TecladoNoModal';
import { useTopoSeguro } from './TelaSemCabecalho';
import useKeyboardInset from '../hooks/useKeyboardInset';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, fontFamily } from '../utils/theme';

export const FRASE_MARCA = 'Precificação inteligente\npara o seu negócio de alimentação';

/** Creme do topo (não há token creme no tema). Embaixo da onda o fundo é verde. */
export const CREME_AUTH = '#fbf6ee';
const FUNDO_TOPO = CREME_AUTH;
const FUNDO_BAIXO = colors.primary;

const ALTURA_MARCA = 176;
const ALTURA_MARCA_TECLADO = 44;
// Quanto o verde desce por trás do quadro (a onda fica atrás do título).
const VERDE_ATRAS_DO_QUADRO = 96;
const ALTURA_ONDA = 34;
const ALTURA_ONDA_TECLADO = 22;
// A onda é desenhada na cor do TOPO (a parte de cima da curva) sobre o fundo do
// container (cor de baixo), e não o contrário: assim o pé da onda não tem
// nenhuma borda por baixo. Antes, o creme por cima do verde deixava uma linha
// cinza de 1px atravessando a tela (antialiasing/arredondamento da borda do
// verde, mais visível no web). O verde reto sobrepõe o topo da onda em
// SOBREPOR_ONDA px para a emenda de cima ficar verde sobre verde.
const ONDA = 'M0 0H1440V24C1180 4 1020 14 720 30C420 46 220 8 0 30Z';
const SOBREPOR_ONDA = 2;
/** Teclado aberto? App: eventos do Keyboard. Navegador do celular: visual viewport. */
function useTecladoAberto() {
  const [nativo, setNativo] = useState(false);
  const insetWeb = useKeyboardInset();
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const abre = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const fecha = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(abre, () => setNativo(true));
    const s2 = Keyboard.addListener(fecha, () => setNativo(false));
    return () => { s1.remove(); s2.remove(); };
  }, []);
  return nativo || insetWeb > 0;
}

// Pedido do Erick (23/12/2026): sem os desenhos de fundo (bolinhas e
// estrelinha). No Login a Precí fica no topo verde, no lugar da logo, e a logo
// vai para o quadro branco (AuthLogo), no lugar onde a Precí ficava.
// `preci` = elemento da Precí (já com fundoEscuro) para o topo.
export function AuthMarca({ compacta = false, preci = null, preciCompacta = null }) {
  const rotulo = `Precificaí. ${FRASE_MARCA.replace('\n', ' ')}`;
  if (compacta) {
    if (preciCompacta) {
      return <View style={styles.marcaCompacta} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{preciCompacta}</View>;
    }
    return (
      <View style={styles.marcaCompacta} accessibilityRole="header" accessibilityLabel={rotulo}>
        <Image source={require('../../assets/images/logo-p-green.png')} style={styles.simboloPequeno} resizeMode="contain" />
        <Image source={require('../../assets/images/logo-header-green.png')} style={styles.logotipoPequeno} resizeMode="contain" />
      </View>
    );
  }
  if (preci) {
    return (
      <View style={styles.marca}>
        <View style={styles.preciTopo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{preci}</View>
        <Text style={styles.frase}>{FRASE_MARCA}</Text>
      </View>
    );
  }
  return (
    <View style={styles.marca} accessibilityRole="header" accessibilityLabel={rotulo}>
      <Image source={require('../../assets/images/logo-p-green.png')} style={styles.simbolo} resizeMode="contain" />
      <Image source={require('../../assets/images/logo-header-green.png')} style={styles.logotipo} resizeMode="contain" />
      <Text style={styles.frase}>{FRASE_MARCA}</Text>
    </View>
  );
}

/** Logo verde (P + nome) para o quadro branco, quando a Precí está no topo. */
export function AuthLogo({ style }) {
  return (
    <View style={[styles.logoQuadro, style]} accessibilityRole="header" accessibilityLabel="Precificaí">
      <Image source={require('../../assets/images/logo-p-green.png')} style={styles.logoQuadroP} resizeMode="contain" />
      <Image source={require('../../assets/images/logo-header-green.png')} style={styles.logoQuadroNome} resizeMode="contain" />
    </View>
  );
}

/** Link abaixo do quadro, sobre o fundo verde ("Já tem conta? Entrar"). */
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

export function AuthTela({ children, rodape, preci = null, preciCompacta = null }) {
  const topo = useTopoSeguro();
  // Tour 8 (H54): no app o rodapé ("Criar conta grátis") ficava atrás da
  // barrinha de gestos do Android — soma o recuo de baixo da área segura.
  const insetsSeguros = useSafeAreaInsets();
  const baixo = Platform.OS === 'web' ? 0 : (insetsSeguros?.bottom || 0);
  const { height, fontScale } = useWindowDimensions();
  const teclado = useTecladoAberto();
  // Mesmo recuo nas telas: depende só da altura da janela, nunca do conteúdo.
  // O recuo de cima cede o espaço da barrinha de gestos para o rodapé caber.
  // Tour 9 (L08): com a fonte do sistema maior o conteúdo cresce; o recuo de
  // cima cede espaço para o rodapé caber sem rolar.
  const fonteGrande = (fontScale || 1) > 1.05;
  const recuo = teclado ? 8 : fonteGrande ? 12 : Math.round(Math.max(24, Math.min(88 - baixo, (height - 720) / 2 + 24)));
  const alturaMarca = teclado ? ALTURA_MARCA_TECLADO : ALTURA_MARCA;
  const alturaVerde = topo + recuo + alturaMarca + (teclado ? 40 : VERDE_ATRAS_DO_QUADRO);
  const alturaOnda = teclado ? ALTURA_ONDA_TECLADO : ALTURA_ONDA;
  return (
    // Tour 9 (L08): a área de rolagem termina ACIMA da barrinha de gestos
    // (paddingBottom no container, fundo creme); se não couber, a tela rola e
    // o rodapé nunca fica embaixo da barra.
    <KeyboardAvoidingView style={[styles.container, !teclado && baixo > 0 && { paddingBottom: baixo }]} behavior={COMPORTAMENTO_TECLADO}>
      {/* Topo creme: ícones da barra de status escuros. */}
      {Platform.OS !== 'web' ? <StatusBar style="dark" /> : null}
      <ScrollView contentContainerStyle={styles.rolagem} keyboardShouldPersistTaps="handled">
        {/* Topo creme de ponta a ponta (também no computador), com a onda no pé. */}
        <View style={[styles.topoVerde, { height: alturaVerde - alturaOnda + SOBREPOR_ONDA }]} pointerEvents="none" />
        <Svg
          width="100%" height={alturaOnda} viewBox="0 0 1440 48" preserveAspectRatio="none"
          style={[styles.onda, { top: alturaVerde - alturaOnda }]} pointerEvents="none"
        >
          <Path d={ONDA} fill={FUNDO_TOPO} />
        </Svg>
        <View style={[styles.inner, { paddingTop: topo + recuo, paddingBottom: teclado ? 16 : (fonteGrande ? 16 : 40) }]}>
          <AuthMarca compacta={teclado} preci={preci} preciCompacta={preciCompacta} />
          {children}
          {teclado ? null : rodape}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export const authStyles = StyleSheet.create({
  card: {
    backgroundColor: '#fff', borderRadius: 28,
    paddingHorizontal: spacing.lg, paddingTop: 28, paddingBottom: spacing.lg,
    borderWidth: 1.5, borderColor: 'rgba(0,77,71,0.09)',
    shadowColor: '#003733', shadowOpacity: 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
  titulo: { fontSize: 22, lineHeight: 28, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text, textAlign: 'center' },
  subtitulo: { fontSize: 15, lineHeight: 22, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: 6 },
  label: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text, marginBottom: 8, marginTop: 18 },
  // Termos dentro do quadro, sempre legíveis (antes cinza-claro #B0BEC5).
  termos: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, textAlign: 'center', marginTop: 16, fontFamily: fontFamily.regular },
  termosLink: { color: colors.text, textDecorationLine: 'underline', fontFamily: fontFamily.medium },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: FUNDO_BAIXO },
  rolagem: { flexGrow: 1 },
  topoVerde: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: FUNDO_TOPO },
  onda: { position: 'absolute', left: 0, right: 0 },
  inner: {
    flexGrow: 1, justifyContent: 'flex-start', paddingHorizontal: spacing.lg,
    paddingBottom: 40, maxWidth: 440, width: '100%', alignSelf: 'center',
  },
  marca: { height: ALTURA_MARCA, alignItems: 'center', justifyContent: 'flex-start' },
  marcaCompacta: {
    height: ALTURA_MARCA_TECLADO, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginBottom: 12,
  },
  simbolo: { width: 44, height: 58 },
  logotipo: { width: 148, height: 36, marginTop: 10 },
  simboloPequeno: { width: 24, height: 32, marginRight: 8 },
  logotipoPequeno: { width: 104, height: 26, marginTop: 4 },
  frase: {
    color: colors.textSecondary, fontSize: 15, lineHeight: 21,
    fontFamily: fontFamily.regular, textAlign: 'center', marginTop: 12,
  },
  preciTopo: { alignItems: 'center', justifyContent: 'flex-end', height: 108 },
  logoQuadro: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  logoQuadroP: { width: 24, height: 32, marginRight: 8 },
  logoQuadroNome: { width: 112, height: 27, marginTop: 4 },
  abaixo: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: spacing.lg },
  abaixoTexto: { color: 'rgba(255,255,255,0.9)', fontSize: 15, fontFamily: fontFamily.regular },
  abaixoBtn: { minHeight: 44, justifyContent: 'center' },
  abaixoLink: { color: '#fff', fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700', textDecorationLine: 'underline' },
});
