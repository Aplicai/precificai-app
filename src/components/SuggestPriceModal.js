/**
 * SuggestPriceModal (M1-23)
 *
 * Modal que mostra a sugestão de preço gerada pela IA. Estados:
 *  - loading  → spinner + texto reassuring
 *  - error    → mensagem + botão "Tentar de novo"
 *  - result   → cards com preço sugerido, psicológico, faixa, margem,
 *               racional, alertas, e CTA "Aplicar este preço"
 *
 * Props:
 *   visible: bool
 *   loading: bool
 *   error: string | null
 *   result: SuggestResponse | null
 *   onClose: () => void
 *   onRetry: () => void
 *   onApply: (preco: number) => void
 */
import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Platform,
  Pressable,
} from 'react-native';
import Icon from './Icon';
import PreciDica from './preci/PreciDica';
import PreciReacao from './preci/PreciReacao';
import { falaSugestaoPreco } from './preci/formularios';
import { formatPercentBR } from '../utils/calculations';
import { mostrarBotaoPsicologico } from '../services/aiPricing';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { hitSlopPara } from '../utils/alvoToque';

function formatBRL(v) {
  const n = Number(v) || 0;
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function SuggestPriceModal({
  visible,
  loading,
  error,
  result,
  onClose,
  onRetry,
  onApply,
}) {
  // Tour v5 (190): "super busy". A Precí explica curto; composição, conta e
  // avisos ficam em "Ver detalhes" (fechado ao abrir de novo).
  const [detalhes, setDetalhes] = useState(false);
  useEffect(() => { if (!visible) setDetalhes(false); }, [visible]);
  const fala = result ? falaSugestaoPreco(result) : null;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        {/* Rodada 2 Android: tocar fora do cartão fecha. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fechar" />
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Icon name="zap" size={20} color={colors.primary} />
              <Text style={styles.title}>Sugestão de preço</Text>
            </View>
            <TouchableOpacity hitSlop={hitSlopPara(22)} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fechar">
              <Icon name="x" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading && (
            <View style={styles.loadingBox}>
              {/* Tour v5: espera mais longa = a Precí 'espera'. */}
              <PreciReacao naJanela reacao="espera" tamanho={80} />
              <ActivityIndicator color={colors.primary} size="small" />
              <Text style={styles.loadingText}>
                Calculando sugestão...
              </Text>
              <Text style={styles.loadingHint}>
                Cruzando custo, despesas e margem alvo.
              </Text>
            </View>
          )}

          {!loading && error && (
            <View style={styles.errorBox}>
              <Icon name="alert-triangle" size={32} color={colors.warning} />
              <Text style={styles.errorTitle}>Não foi possível gerar a sugestão</Text>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={onRetry} activeOpacity={0.8}>
                <Icon name="refresh-cw" size={16} color="#fff" />
                <Text style={styles.retryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Tentar de novo</Text>
              </TouchableOpacity>
            </View>
          )}

          {!loading && !error && result && !isResultValid(result) && (
            <View style={styles.errorBox}>
              <PreciReacao naJanela reacao="atencao" tamanho={80} />
              <Text style={styles.errorTitle}>Não foi possível calcular um preço válido</Text>
              <Text style={styles.errorText}>
                Verifique se: o produto tem ingredientes ou receitas base, se imposto e taxas da venda, contas do mês e o seu lucro somam menos de 100% do preço, e se o Financeiro está completo.
              </Text>
              <TouchableOpacity style={styles.retryBtn} onPress={onClose} activeOpacity={0.8}>
                <Icon name="settings" size={16} color="#fff" />
                <Text style={styles.retryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Revisar configuração</Text>
              </TouchableOpacity>
            </View>
          )}

          {!loading && !error && result && isResultValid(result) && (
            <ScrollView contentContainerStyle={{ paddingBottom: spacing.md }}>
              <View style={styles.precoCard}>
                <Text style={styles.precoLabel}>Preço sugerido</Text>
                <Text style={styles.precoValor}>{formatBRL(result.preco_sugerido)}</Text>
                {mostrarBotaoPsicologico(result) && (
                  <Text style={styles.precoPsico}>
                    Ou arredondado: <Text style={{ fontFamily: fontFamily.bold, fontWeight: '700', color: colors.primary }}>
                      {formatBRL(result.preco_psicologico)}
                    </Text>
                  </Text>
                )}
                {/* Comparação com preço atual (P1) */}
                {Number(result.preco_atual) > 0 && Number(result.preco_sugerido) > 0 && (
                  <PriceDelta atual={result.preco_atual} sugerido={result.preco_sugerido} />
                )}
              </View>

              {fala ? (
                <PreciDica
                  naJanela
                  texto={fala.texto}
                  reacao={fala.reacao}
                  botao={{ texto: detalhes ? 'Esconder detalhes' : 'Ver detalhes', onPress: () => setDetalhes((v) => !v) }}
                  style={{ marginBottom: spacing.md }}
                />
              ) : null}

              {detalhes ? (<>
              {/* Breakdown da composição (P1) — só renderiza se houver pelo menos custo unitário */}
              {Number(result.custo_unitario) > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Composição</Text>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>Custo</Text>
                    <Text style={styles.breakdownValue}>{formatBRL(result.custo_unitario)}</Text>
                  </View>
                  {Number(result.despesas_variaveis_pct) > 0 && (
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Imposto e taxas da venda</Text>
                      <Text style={styles.breakdownValue}>{formatPercentBR(Number(result.despesas_variaveis_pct) * 100, 1)}</Text>
                    </View>
                  )}
                  {Number(result.despesas_fixas_pct) > 0 && (
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Contas do mês e seu salário</Text>
                      <Text style={styles.breakdownValue}>{formatPercentBR(Number(result.despesas_fixas_pct) * 100, 1)}</Text>
                    </View>
                  )}
                  {Number(result.margem_alvo_pct) > 0 && (
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Seu lucro (meta)</Text>
                      <Text style={styles.breakdownValue}>{formatPercentBR(Number(result.margem_alvo_pct) * 100, 1)}</Text>
                    </View>
                  )}
                </View>
              )}

              {/* Tour v6 (212): o parágrafo "A conta" (percentuais em texto corrido)
                  saiu; a Composição acima já mostra cada parte, e a Precí resume. */}

              {Array.isArray(result.alertas) && result.alertas.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Atenção</Text>
                  {result.alertas.map((a, i) => (
                    <View key={i} style={styles.alertaRow}>
                      <Icon name="info" size={14} color={colors.warningDark} />
                      <Text style={styles.alertaText}>{a}</Text>
                    </View>
                  ))}
                </View>
              )}
              </>) : null}

              <View style={styles.actionsRow}>
                {/* Tour v5 (print 190): "Usar psicológico (R$ 1,99)" igual ao
                    "Aplicar R$ 1,99" — só aparece quando é outro preço. */}
                {mostrarBotaoPsicologico(result) && (
                <TouchableOpacity
                  style={styles.applySecondaryBtn}
                  onPress={() => onApply(result.preco_psicologico)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.applySecondaryText}>
                    Usar {formatBRL(result.preco_psicologico)}
                  </Text>
                </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.applyBtn}
                  onPress={() => onApply(result.preco_sugerido)}
                  activeOpacity={0.8}
                >
                  <Icon name="check" size={16} color="#fff" />
                  <Text style={styles.applyText}>
                    Aplicar {formatBRL(result.preco_sugerido)}
                  </Text>
                </TouchableOpacity>
              </View>

            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}


// P0: valida que a sugestão é numericamente útil (evita NaN/Infinity quando despesas+margem >= 100%
// ou quando produto não tem custo). Sem isso o modal mostrava "R$ NaN" sem explicação.
function isResultValid(result) {
  if (!result) return false;
  const p = Number(result.preco_sugerido);
  return isFinite(p) && p > 0;
}

// P1: mostra diferença vs preço atual (delta absoluto + %), dá contexto pro usuário
function PriceDelta({ atual, sugerido }) {
  const a = Number(atual) || 0;
  const s = Number(sugerido) || 0;
  if (a <= 0 || s <= 0) return null;
  const diff = s - a;
  const pct = (diff / a) * 100;
  const up = diff > 0;
  const color = up ? colors.success : (diff < 0 ? colors.error : colors.textSecondary);
  const arrow = up ? '↑' : (diff < 0 ? '↓' : '=');
  const sign = diff > 0 ? '+' : '';
  return (
    <Text style={[styles.precoPsico, { marginTop: 6 }]}>
      vs preço atual: <Text style={{ color, fontFamily: fontFamily.bold, fontWeight: '700' }}>
        {arrow} {sign}{formatPercentBR(pct, 1)} ({sign}{((diff).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))})
      </Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...Platform.select({
      web: { boxShadow: '0 8px 24px rgba(0,0,0,0.18)' },
      default: {
        shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.18, shadowRadius: 12, elevation: 6,
      },
    }),
  },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: {
    fontSize: 15, color: colors.text,
    fontFamily: fontFamily.bold, fontWeight: '700',
  },

  loadingBox: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  loadingText: {
    fontSize: 14, color: colors.text,
    fontFamily: fontFamily.semiBold, fontWeight: '600', marginTop: spacing.sm,
  },
  loadingHint: {
    fontSize: fonts.small, color: colors.textSecondary,
    fontFamily: fontFamily.regular, textAlign: 'center',
  },

  errorBox: { alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.sm },
  errorTitle: {
    fontSize: 14, color: colors.text, fontFamily: fontFamily.bold, fontWeight: '700',
    marginTop: spacing.sm, textAlign: 'center',
  },
  errorText: {
    fontSize: fonts.small, color: colors.textSecondary,
    fontFamily: fontFamily.regular, textAlign: 'center', lineHeight: 18,
  },
  retryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.primary, paddingHorizontal: spacing.md,
    paddingVertical: 10, borderRadius: borderRadius.md, marginTop: spacing.sm,
  },
  retryText: { color: '#fff', fontFamily: fontFamily.semiBold, fontWeight: '600', fontSize: fonts.small },

  precoCard: {
    backgroundColor: colors.primary + '0E',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  precoLabel: {
    fontSize: fonts.tiny, color: colors.primary,
    fontFamily: fontFamily.semiBold, fontWeight: '600',
    textTransform: 'uppercase', letterSpacing: 0.6,
  },
  precoValor: {
    fontSize: 20, color: colors.primary,
    fontFamily: fontFamily.bold, fontWeight: '800',
    marginTop: 4,
  },
  precoPsico: {
    fontSize: fonts.small, color: colors.textSecondary,
    fontFamily: fontFamily.regular, marginTop: 4,
  },

  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  statBox: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: fonts.tiny, color: colors.textSecondary,
    fontFamily: fontFamily.regular, marginBottom: 2,
  },
  statValue: {
    fontSize: 14, color: colors.text,
    fontFamily: fontFamily.bold, fontWeight: '700',
  },

  // Breakdown da composição (P1)
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  breakdownLabel: {
    fontSize: fonts.small,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
  },
  breakdownValue: {
    fontSize: fonts.small,
    color: colors.text,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },

  section: { marginBottom: spacing.md },
  sectionLabel: {
    fontSize: fonts.tiny, color: colors.textSecondary,
    fontFamily: fontFamily.semiBold, fontWeight: '600',
    textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6,
  },
  racional: {
    fontSize: fonts.small, color: colors.text,
    fontFamily: fontFamily.regular, lineHeight: 20,
  },
  alertaRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 6,
    paddingVertical: 4,
  },
  alertaText: {
    flex: 1, fontSize: fonts.small, color: colors.text,
    fontFamily: fontFamily.regular, lineHeight: 18,
  },

  actionsRow: { gap: spacing.sm, marginTop: spacing.sm },
  applyBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: colors.primary, paddingVertical: 9,
    borderRadius: borderRadius.md,
  },
  applyText: { color: '#fff', fontFamily: fontFamily.bold, fontWeight: '700', fontSize: 14 },
  applySecondaryBtn: {
    paddingVertical: 9, borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    borderWidth: 1, borderColor: colors.border,
  },
  applySecondaryText: {
    color: colors.text, fontFamily: fontFamily.semiBold, fontWeight: '600',
    fontSize: fonts.small,
  },

  footnote: {
    fontSize: fonts.tiny, color: colors.textSecondary,
    fontFamily: fontFamily.regular, lineHeight: 16,
    textAlign: 'center', marginTop: spacing.md, paddingHorizontal: spacing.sm,
  },
});
