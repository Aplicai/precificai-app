/**
 * SomenteLeituraFaixa — aviso compacto no topo dos formulários (10/12/2026).
 *
 * No modo só leitura os formulários abrem normalmente (dá pra consultar tudo),
 * mas nada é gravado: o autosave fica desligado e o banco recusa a gravação.
 * Esta faixa explica isso e o botão abre a janela de assinatura.
 * Fora do só leitura não renderiza nada.
 */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from './Icon';
import usePlan from '../hooks/usePlan';
import { exigirEscrita } from '../utils/somenteLeitura';
import { podeVenderNoApp } from '../utils/vendaNoApp';
import { spacing, fonts, fontFamily, borderRadius } from '../utils/theme';

export default function SomenteLeituraFaixa() {
  const { acesso } = usePlan();
  if (acesso?.modo !== 'leitura') return null;

  return (
    <View style={styles.faixa} accessibilityRole="alert">
      <Icon name="lock" size={14} color="#B42318" />
      <Text style={styles.texto}>Modo só leitura: suas alterações não são salvas.</Text>
      {/* App instalado: sem botão de assinar (política das lojas). */}
      {podeVenderNoApp() && (
      <TouchableOpacity
        style={styles.btn}
        onPress={() => exigirEscrita()}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Assinar o Pro"
      >
        <Text style={styles.btnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Assinar</Text>
      </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  faixa: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap',
    gap: spacing.sm,
    backgroundColor: '#FEE4E2',
    borderWidth: 1, borderColor: '#FDA29B',
    borderRadius: borderRadius.sm,
    paddingVertical: 6, paddingHorizontal: spacing.sm,
    marginBottom: spacing.sm,
  },
  texto: { flex: 1, minWidth: 180, fontSize: fonts.tiny, fontFamily: fontFamily.bold, fontWeight: '700', color: '#912018' },
  btn: {
    backgroundColor: '#B42318',
    borderRadius: borderRadius.sm,
    paddingVertical: 6, paddingHorizontal: spacing.md,
    minHeight: 32, alignItems: 'center', justifyContent: 'center',
  },
  btnText: { color: '#fff', fontSize: fonts.tiny, fontFamily: fontFamily.bold, fontWeight: '700' },
});
