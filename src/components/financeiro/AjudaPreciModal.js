/**
 * Folha de ajuda do Financeiro com a Precí falando (Tour v5, comentários
 * 236/237): no lugar do texto longo do "?", uma fala curta dela e, se
 * precisar, "Ver detalhes" com o resto. Centralizada e com largura máxima,
 * para não esticar no computador.
 *
 * @param {object} props
 * @param {{titulo:string, fala:string, detalhes?:string[]|null, reacao?:string}|null} props.ajuda
 * @param {() => void} props.onFechar
 */
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, Modal, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from '../Icon';
import PreciDica from '../preci/PreciDica';
import { colors, spacing, fontFamily, borderRadius } from '../../utils/theme';

export default function AjudaPreciModal({ ajuda, onFechar }) {
  const [detalhes, setDetalhes] = useState(false);
  useEffect(() => { if (!ajuda) setDetalhes(false); }, [ajuda]);
  const temDetalhes = !!(ajuda?.detalhes && ajuda.detalhes.length);
  return (
    <Modal visible={!!ajuda} transparent animationType="fade" onRequestClose={onFechar}>
      {/* Tour v6 (B3/041): o fundo não escurecia no computador (o Pressable de
          fora não esticava) e o "Seu resumo" ficava claro por cima. Mesmo
          padrão das folhas do Financeiro: View escura + toque fora fecha. */}
      <View style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onFechar} accessibilityLabel="Fechar" />
        <View style={s.caixa}>
          <View style={s.topo}>
            <Text style={s.titulo} numberOfLines={2}>{ajuda?.titulo}</Text>
            <TouchableOpacity
              onPress={onFechar}
              style={s.fechar}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
            >
              <Icon name="x" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          {ajuda ? <PreciDica naJanela layout="cima" reacao={ajuda.reacao || 'ensina'} texto={ajuda.fala} tamanho={88} /> : null}
          {temDetalhes && !detalhes ? (
            <TouchableOpacity
              onPress={() => setDetalhes(true)}
              style={s.verDetalhes}
              accessibilityRole="button"
              accessibilityLabel="Ver detalhes"
            >
              <Text style={s.verDetalhesTexto}>Ver detalhes</Text>
              <Icon name="chevron-down" size={14} color={colors.primary} />
            </TouchableOpacity>
          ) : null}
          {temDetalhes && detalhes ? (
            <View style={s.detalhes}>
              {ajuda.detalhes.map((d, i) => (
                <View key={i} style={s.detalheLinha}>
                  <View style={s.ponto} />
                  <Text style={s.detalheTexto}>{d}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  caixa: {
    backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.lg,
    width: '100%', maxWidth: 440,
  },
  topo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  titulo: { flex: 1, fontSize: 17, fontFamily: fontFamily.bold, color: colors.text },
  fechar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceTint, alignItems: 'center', justifyContent: 'center' },
  verDetalhes: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 4, paddingVertical: spacing.xs, minHeight: 40 },
  verDetalhesTexto: { fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.primary },
  detalhes: { gap: spacing.xs, marginTop: spacing.xs },
  detalheLinha: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  ponto: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.textSecondary, marginTop: 8 },
  detalheTexto: { flex: 1, fontSize: 13, lineHeight: 19, fontFamily: fontFamily.regular, color: colors.textSecondary },
});
