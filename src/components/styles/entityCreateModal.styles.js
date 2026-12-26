/**
 * Sessão 28.29: styles extraídos de EntityCreateModal.
 * Original 1933 linhas; 611 eram styles. Reduz noise no componente.
 */
import { StyleSheet, Platform } from 'react-native';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../../utils/theme';

// Mesmo amarelo do aviso de preço da ficha (ProdutoFormScreen).
export const COR_AVISO_PRECO = '#6b5208';

export const entityCreateModalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    // Sessão 28.51 — zIndex defensivo pra garantir empilhamento correto no web.
    ...Platform.select({ web: { zIndex: 1000 }, default: {} }),
  },
  overlayMobile: {
    justifyContent: 'flex-end',
    alignItems: 'stretch',
  },
  content: {
    backgroundColor: colors.surface,
    overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 20px 60px rgba(0,0,0,0.18)' },
      default: { elevation: 12 },
    }),
  },
  contentDesktop: {
    width: '92%',
    maxWidth: 920,
    maxHeight: '88%',
    borderRadius: borderRadius.lg,
  },
  contentMobile: {
    width: '100%',
    maxHeight: '92%',
    borderTopLeftRadius: borderRadius.lg,
    borderTopRightRadius: borderRadius.lg,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  headerIcon: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.primary + '12',
    alignItems: 'center', justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  subtitleHeader: {
    fontSize: fonts.tiny,
    color: colors.textSecondary,
    fontFamily: fontFamily.medium,
  },
  closeBtn: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.background,
  },

  body: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  bodyTwoCol: {
    flexDirection: 'row',
    gap: spacing.lg,
    alignItems: 'flex-start',
  },
  colLeft: { flex: 1, minWidth: 0 },
  // Aviso "Preço trocado para R$ X" acima do rodapé (Excluir/Cancelar/Salvar).
  trocaPrecoToast: { bottom: 84 },
  colRight: { flex: 1, minWidth: 0 },

  // Rodada 5: mesmo rótulo do InputField (13/600) para alinhar campos lado a lado.
  fieldLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 4,
    marginTop: spacing.xs,
  },

  // Categoria selector
  catSelect: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    minHeight: 40,
    backgroundColor: colors.surface,
    marginBottom: spacing.sm,
  },
  catSelectText: {
    fontSize: 14,
    color: colors.text,
    fontFamily: fontFamily.regular,
  },

  // Como você vende
  vendaChipsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: spacing.sm,
    flexWrap: 'wrap',
  },
  vendaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  vendaChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  vendaChipText: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
  },
  vendaChipTextActive: { color: '#fff' },

  // Unidade preparo
  unidadeChipsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  unidadeChip: {
    flex: 1,
    minHeight: 40, // rodada 5: mesma altura do campo ao lado
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  unidadeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  unidadeChipText: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
  },
  unidadeChipTextActive: { color: '#fff' },

  // Resumo
  resumo: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  resumoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
  },
  // Tour v6: sem caixa alta decorativa ("PARA ONDE VAI O PREÇO").
  resumoTitle: {
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    color: colors.text,
  },
  // Fix walkthrough #2 — destaque da "Sobra líquida" (lucro real, após
  // despesas fixas/variáveis), pra não competir/confundir com o lucro bruto
  // do grid abaixo.
  resumoDestaque: {
    marginBottom: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  resumoDestaqueLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: fontFamily.medium,
  },
  resumoDestaqueValue: {
    fontSize: 18,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
    marginTop: 2,
  },
  resumoDestaquePerc: {
    fontSize: 14,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
  },
  resumoGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  resumoCell: { flex: 1 },
  resumoLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: fontFamily.medium,
  },
  resumoValue: {
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
    color: colors.text,
    marginTop: 1,
  },
  resumoBreakdown: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  resumoBreakdownItem: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: fontFamily.medium,
  },
  resumoBreakdownSep: {
    fontSize: 11,
    color: colors.textSecondary + '60',
  },
  resumoComparacao: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.semiBold,
    marginTop: 6,
  },

  // Análise composição do preço
  analiseBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  analiseTitulo: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
    marginBottom: 6,
  },
  analiseLinha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  analiseLinhaTotal: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  analiseLabel: {
    fontSize: fonts.tiny,
    color: colors.textSecondary,
    fontFamily: fontFamily.medium,
  },
  analiseLabelTotal: {
    color: colors.text,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
  analiseValor: {
    fontSize: fonts.tiny,
    color: colors.text,
    fontFamily: fontFamily.semiBold,
  },
  analisePerc: {
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
  },
  analiseHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  analiseHintText: {
    flex: 1,
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    fontStyle: 'italic',
  },

  subtitle: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  itensHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
  },
  // G04/G06: itálico cortava a última letra no Android e o texto passava da
  // borda direita; agora encolhe dentro da linha e quebra se precisar.
  itensHint: {
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    marginTop: spacing.md,
    flexShrink: 1,
    paddingRight: 2,
  },

  // Item já adicionado
  // Rodada 5: linha única (~52 px), quantidade à direita do nome.
  itemRow: {
    backgroundColor: colors.background,
    borderRadius: 10,
    paddingVertical: 6,
    paddingLeft: 10,
    paddingRight: 4,
    marginBottom: 6,
  },
  // Verificação final web: em 360 px o stepper + unidade + lixeira tomavam a
  // linha toda e o nome do item ficava com largura 0. Com wrap, quando o nome
  // não cabe em 120 px os controles descem para a linha de baixo.
  itemRowHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  itemSubLinha: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.textSecondary,
    marginTop: 1,
  },
  itemTipoBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  itemTipoBadgeText: {
    fontSize: 10,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
  },
  itemNome: {
    fontSize: 13,
    fontFamily: fontFamily.medium,
    color: colors.text,
  },
  itemDeleteBtn: { padding: 4 },
  itemEditBtn: { padding: 4, marginRight: 2 },
  itemRowFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  // Android: TextInput tem padding vertical padrão (~10 dp); com altura 28 o
  // texto era cortado e a quantidade aparecia como um pontinho. Zera o padding
  // vertical e sobe a altura para 36 (alvo de toque melhor nos botões também).
  stepperBtn: {
    width: 28, height: 32,
    alignItems: 'center', justifyContent: 'center',
  },
  stepperInput: {
    minWidth: 40,
    paddingHorizontal: 4,
    paddingVertical: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
    textAlign: 'center',
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    color: colors.text,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
    height: 32,
  },
  // Tour desktop v6 (#032/#046/#047/#053): no navegador o <input> tem largura
  // própria (~20 caracteres) e a quantidade ocupava metade da linha, cortando
  // nome e custo. No computador a quantidade fica fixa e o nome leva o resto.
  stepperInputDesktop: { width: 72, minWidth: 72, flexGrow: 0, flexShrink: 0, fontSize: 14 },
  itemNomeDesktop: { fontSize: 14 },
  // Sessão 28.9 — Badge da unidade, separada do stepper para legibilidade
  unidadeBadge: {
    paddingHorizontal: 4,
    height: 32,
    borderRadius: 6,
    backgroundColor: colors.primary + '12',
    minWidth: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Tour v7 desktop (016): chip que alterna g ↔ kg — borda e setinhas mostram que toca.
  unidadeBadgeTroca: {
    flexDirection: 'row',
    gap: 2,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.primary + '40',
  },
  unidadeBadgeText: {
    fontSize: 12,
    color: colors.primary,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
  },
  itemCustoTotal: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
    color: colors.primary,
  },

  // Picker
  // Tour 7 (E10): chips numa linha com rolagem lateral.
  tipoFilterScroll: { flexGrow: 0, marginTop: 6, marginBottom: 6 },
  tipoFilterRowScroll: { flexDirection: 'row', gap: 4, paddingRight: 8 },
  tipoFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 6,
    marginBottom: 6,
  },
  tipoFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    minHeight: 30,
  },
  tipoFilterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tipoFilterChipText: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
  },
  tipoFilterChipTextActive: { color: '#fff' },

  catBlock: { marginTop: spacing.sm },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: colors.background,
    gap: 6,
    minHeight: 36,
  },
  catHeaderLabel: {
    flex: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
  },
  catHeaderCount: {
    minWidth: 22, height: 18,
    paddingHorizontal: 6,
    borderRadius: 9,
    backgroundColor: colors.primary + '15',
    alignItems: 'center', justifyContent: 'center',
  },
  catHeaderCountText: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
    color: colors.primary,
  },

  addItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 6,
    minHeight: 40,
  },
  addItemBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  addItemBadgeText: {
    fontSize: 10,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
  },
  addItemName: {
    flex: 1,
    fontSize: 13,
    color: colors.text,
    fontFamily: fontFamily.medium,
  },
  addItemCusto: {
    fontSize: fonts.tiny,
    color: colors.textSecondary,
    fontFamily: fontFamily.semiBold,
  },
  addItemPlusBtn: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.primary + '15',
    alignItems: 'center', justifyContent: 'center',
  },
  emptyResults: {
    fontSize: fonts.small,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.md,
    fontStyle: 'italic',
  },

  // Footer
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fef2f2',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#fecaca',
  },
  errorText: {
    flex: 1,
    fontSize: fonts.tiny,
    color: '#991b1b',
    fontFamily: fontFamily.medium,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  btnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 36, // rodada 5: secundário 36
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  btnSecondaryText: {
    flexShrink: 1,
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
  },
  btnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40, // rodada 5: primário 40
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
  },
  btnPrimaryText: {
    flexShrink: 1,
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '700',
    color: '#fff',
  },

  // Categoria modal
  catModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  catModalContent: {
    width: '90%',
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    ...Platform.select({
      web: { boxShadow: '0 20px 60px rgba(0,0,0,0.18)' },
      default: { elevation: 12 },
    }),
  },
  catModalTitle: {
    fontSize: 14,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  catRowActive: {
    backgroundColor: colors.primary + '15',
  },
  catRowText: {
    fontSize: 14,
    color: colors.text,
    fontFamily: fontFamily.medium,
  },
  catNovaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.primary + '40',
    borderStyle: 'dashed',
  },
  catNovaBtnText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.semiBold,
    color: colors.primary,
  },
  catNovaInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
  },
  // Web re-check v3 (01): "R$ X mesmo?" com Corrigir / É isso mesmo.
  precoConferir: { backgroundColor: '#FFF6D6', borderRadius: borderRadius.sm, borderWidth: 1, borderColor: '#E9C46A', padding: spacing.sm, marginTop: 4, marginBottom: spacing.sm },
  precoConferirT: { flex: 1, fontSize: fonts.small, lineHeight: 19, color: COR_AVISO_PRECO, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  precoConferirBtn: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: borderRadius.sm, backgroundColor: COR_AVISO_PRECO, alignItems: 'center', justifyContent: 'center' },
  precoConferirBtnSec: { backgroundColor: '#fff', borderWidth: 1, borderColor: COR_AVISO_PRECO },
  precoConferirBtnT: { color: '#fff', fontFamily: fontFamily.bold, fontWeight: '700', fontSize: fonts.small },
});

export default entityCreateModalStyles;
