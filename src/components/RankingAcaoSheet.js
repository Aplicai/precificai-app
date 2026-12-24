/**
 * Ranking de produtos (Tour v5, print 285): tocar num produto abre esta folha
 * com a Precí dizendo a ação sugerida, os números do produto e o atalho para
 * abrir o produto. Antes cada cartão trazia o texto inteiro, com caixa e "i".
 */
import React from 'react';
import { View, Text, Modal, Pressable, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import Icon from './Icon';
import PreciDica from './preci/PreciDica';
import { RodapeSeguro } from './TecladoNoModal';
import { colors, fontFamily, compact, spacing } from '../utils/theme';
import { falaAcaoRanking, fatosRanking } from '../utils/rankingPreci';
import { hitSlopPara } from '../utils/alvoToque';

/**
 * @param {object} props
 * @param {object|null} props.item   produto do ranking (null = fechada)
 * @param {object} props.cfg         config do grupo exibido (label, icon, color, border, acao)
 * @param {number} props.medianaMargem
 * @param {string} props.mesCurto    "novembro"
 * @param {() => void} props.onClose
 * @param {(item) => void} props.onAbrir  abre o produto (ou os combos)
 */
export default function RankingAcaoSheet({ item, cfg, medianaMargem, mesCurto, onClose, onAbrir }) {
  const visivel = !!item && !!cfg;
  const fala = visivel ? falaAcaoRanking(item) : null;
  const fatos = visivel ? fatosRanking(item, medianaMargem, mesCurto) : [];
  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.overlay} onPress={onClose} accessibilityLabel="Fechar">
        {visivel ? (
          <Pressable onPress={() => {}} style={s.folhaWrap}>
            <RodapeSeguro style={s.folha}>
              <View style={s.cabecalho}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.nome} numberOfLines={2}>{item.nome}</Text>
                  <View style={[s.badge, { borderColor: cfg.border }]}>
                    <Icon name={cfg.icon} size={12} color={cfg.color} />
                    <Text style={[s.badgeTexto, { color: cfg.color }]} numberOfLines={1}>{cfg.label}</Text>
                  </View>
                </View>
                <TouchableOpacity hitSlop={hitSlopPara(30)} onPress={onClose} style={s.fechar} accessibilityRole="button" accessibilityLabel="Fechar">
                  <Icon name="x" size={16} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <PreciDica naJanela texto={fala.texto} reacao={fala.reacao} titulo={cfg.acao} style={s.preci} />

              <View style={s.fatos}>
                {fatos.map((f) => (
                  <View key={f.rotulo} style={s.fato}>
                    <Text style={s.fatoRotulo} numberOfLines={1}>{f.rotulo}</Text>
                    <Text style={s.fatoValor} numberOfLines={1}>{f.valor}</Text>
                  </View>
                ))}
              </View>

              <TouchableOpacity style={s.btnPri} onPress={() => onAbrir && onAbrir(item)} activeOpacity={0.8} accessibilityRole="button">
                <Text style={s.btnPriTexto} numberOfLines={1}>{item.isCombo ? 'Abrir combos' : 'Abrir produto'}</Text>
              </TouchableOpacity>
            </RodapeSeguro>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end',
    ...Platform.select({ web: { alignItems: 'center', justifyContent: 'center' }, default: {} }),
  },
  folhaWrap: { width: '100%', ...Platform.select({ web: { maxWidth: 480 }, default: {} }) },
  folha: {
    backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16,
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12,
    ...Platform.select({ web: { borderRadius: 16 }, default: {} }),
  },
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: spacing.xs },
  nome: { fontSize: compact.sectionTitle, fontFamily: fontFamily.bold, fontWeight: '700', color: colors.text },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 4,
  },
  badgeTexto: { fontSize: 12, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  fechar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  preci: { marginVertical: spacing.sm },
  fatos: { marginBottom: spacing.sm },
  fato: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 32,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  fatoRotulo: { flexShrink: 1, fontSize: 13, fontFamily: fontFamily.regular, color: colors.textSecondary },
  fatoValor: { fontSize: 13, fontFamily: fontFamily.semiBold, fontWeight: '600', color: colors.text },
  btnPri: {
    minHeight: compact.buttonHeight, borderRadius: compact.radius, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, marginTop: spacing.xs,
  },
  btnPriTexto: { fontSize: compact.buttonFont, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff' },
});
