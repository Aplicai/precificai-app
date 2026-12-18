/**
 * AuthLayout — moldura das telas de entrar / criar conta / esqueci a senha.
 *
 * Opção A do login (18/12/2026): topo verde-escuro com o P, a marca e a frase,
 * 3 bolinhas pastel com ícones do app + 1 estrelinha, e uma onda suave que
 * desce para o fundo creme. O quadro branco sobrepõe a onda.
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
import { View, Text, Image, ScrollView, KeyboardAvoidingView, StyleSheet, TouchableOpacity, Keyboard, Platform, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Icon from './Icon';
import { COMPORTAMENTO_TECLADO } from './TecladoNoModal';
import { useTopoSeguro } from './TelaSemCabecalho';
import useKeyboardInset from '../hooks/useKeyboardInset';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, fontFamily } from '../utils/theme';

export const FRASE_MARCA = 'Precificação inteligente\npara o seu negócio de alimentação';

/** Fundo creme abaixo do topo verde (não há token creme no tema). */
export const CREME_AUTH = '#fbf6ee';

const ALTURA_MARCA = 176;
const ALTURA_MARCA_TECLADO = 44;
// Quanto o verde desce por trás do quadro (a onda fica atrás do título).
const VERDE_ATRAS_DO_QUADRO = 96;
const ALTURA_ONDA = 34;
const ALTURA_ONDA_TECLADO = 22;
// A onda é desenhada em VERDE (a parte de cima da curva) sobre o fundo creme do
// container, e não em creme sobre o verde: assim o pé da onda não tem nenhuma
// borda verde por baixo. Antes, o creme por cima do verde deixava uma linha
// cinza de 1px atravessando a tela (antialiasing/arredondamento da borda do
// verde, mais visível no web). O verde reto sobrepõe o topo da onda em
// SOBREPOR_ONDA px para a emenda de cima ficar verde sobre verde.
const ONDA = 'M0 0H1440V24C1180 4 1020 14 720 30C420 46 220 8 0 30Z';
const SOBREPOR_ONDA = 2;
const ESTRELA = 'M12 2.6c.5 4.7 2.1 7 7.4 9.2-5.2 1.7-6.9 3.9-7.5 9.6-.7-5.7-2.6-7.9-7.8-9.5 5.4-2.3 7.3-4.6 7.9-9.3z';

// Bolinhas em volta do P: deslocamento a partir do centro da marca (não das
// bordas), para ficarem no mesmo lugar no celular e no computador.
const BOLINHAS = [
  { icone: 'cake', fundo: '#cde7da', dx: -125, top: 8, tam: 38, giro: '-10deg', cantos: [16, 22, 15, 21] },
  { icone: 'calculator', fundo: '#f7e1a0', dx: 89, top: -6, tam: 38, giro: '8deg', cantos: [22, 15, 20, 17] },
  { icone: 'tag', fundo: '#f8cfbb', dx: 115, top: 70, tam: 32, giro: '-4deg', cantos: [17, 13, 19, 12] },
];
const ESTRELA_POS = { dx: -137, top: 78, tam: 16 };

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

function Enfeites() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {BOLINHAS.map((b) => (
        <View
          key={b.icone}
          style={[styles.bolinha, {
            width: b.tam, height: b.tam, top: b.top, marginLeft: b.dx, backgroundColor: b.fundo,
            borderTopLeftRadius: b.cantos[0], borderTopRightRadius: b.cantos[1],
            borderBottomRightRadius: b.cantos[2], borderBottomLeftRadius: b.cantos[3],
            transform: [{ rotate: b.giro }],
          }]}
        >
          <Icon name={b.icone} size={b.tam > 34 ? 23 : 19} color={colors.primary} />
        </View>
      ))}
      <Svg
        width={ESTRELA_POS.tam} height={ESTRELA_POS.tam} viewBox="0 0 24 24"
        style={[styles.estrela, { top: ESTRELA_POS.top, marginLeft: ESTRELA_POS.dx }]}
      >
        <Path d={ESTRELA} fill={colors.yellow} stroke="#a8421f" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

export function AuthMarca({ compacta = false }) {
  const rotulo = `Precificaí. ${FRASE_MARCA.replace('\n', ' ')}`;
  if (compacta) {
    return (
      <View style={styles.marcaCompacta} accessibilityRole="header" accessibilityLabel={rotulo}>
        <Image source={require('../../assets/images/logo-p-white.png')} style={styles.simboloPequeno} resizeMode="contain" />
        <Image source={require('../../assets/images/logo-header-white.png')} style={styles.logotipoPequeno} resizeMode="contain" />
      </View>
    );
  }
  return (
    <View style={styles.marca} accessibilityRole="header" accessibilityLabel={rotulo}>
      <Enfeites />
      <Image source={require('../../assets/images/logo-p-white.png')} style={styles.simbolo} resizeMode="contain" />
      <Image source={require('../../assets/images/logo-header-white.png')} style={styles.logotipo} resizeMode="contain" />
      <Text style={styles.frase}>{FRASE_MARCA}</Text>
    </View>
  );
}

/** Link abaixo do quadro, sobre o fundo creme ("Já tem conta? Entrar"). */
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
      <ScrollView contentContainerStyle={styles.rolagem} keyboardShouldPersistTaps="handled">
        {/* Topo verde de ponta a ponta (também no computador), com a onda no pé. */}
        <View style={[styles.topoVerde, { height: alturaVerde - alturaOnda + SOBREPOR_ONDA }]} pointerEvents="none" />
        <Svg
          width="100%" height={alturaOnda} viewBox="0 0 1440 48" preserveAspectRatio="none"
          style={[styles.onda, { top: alturaVerde - alturaOnda }]} pointerEvents="none"
        >
          <Path d={ONDA} fill={colors.primary} />
        </Svg>
        <View style={[styles.inner, { paddingTop: topo + recuo, paddingBottom: teclado ? 16 : (fonteGrande ? 16 : 40) }]}>
          <AuthMarca compacta={teclado} />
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
  container: { flex: 1, backgroundColor: CREME_AUTH },
  rolagem: { flexGrow: 1 },
  topoVerde: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.primary },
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
    color: 'rgba(255,255,255,0.86)', fontSize: 15, lineHeight: 21,
    fontFamily: fontFamily.regular, textAlign: 'center', marginTop: 12,
  },
  bolinha: { position: 'absolute', left: '50%', alignItems: 'center', justifyContent: 'center' },
  estrela: { position: 'absolute', left: '50%' },
  abaixo: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: spacing.lg },
  abaixoTexto: { color: colors.text, fontSize: 15, fontFamily: fontFamily.regular },
  abaixoBtn: { minHeight: 44, justifyContent: 'center' },
  abaixoLink: { color: colors.primary, fontSize: 15, fontFamily: fontFamily.bold, fontWeight: '700', textDecorationLine: 'underline' },
});
