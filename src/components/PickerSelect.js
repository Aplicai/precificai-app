import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, FlatList, StyleSheet, TextInput, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import { COMPORTAMENTO_TECLADO, TOQUES_COM_TECLADO } from './TecladoNoModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from './Icon';
import { colors, spacing, fonts, borderRadius, compact } from '../utils/theme';
import useListDensity from '../hooks/useListDensity';

export default function PickerSelect({ label, value, options, onValueChange, placeholder, style, displayValue, onCreateNew, createLabel }) {
  const [visible, setVisible] = useState(false);
  const [searchText, setSearchText] = useState('');
  // Sessão UX — em telas estreitas (<= 480pt) o modal vira bottom-sheet full-width
  // para aproveitar melhor a área e ficar mais perto do dedo.
  const { width } = useWindowDimensions();
  const isMobile = width <= 480;
  const { isCompact, cardPadding } = useListDensity();
  const selectorMinHeight = compact.inputHeight; // rodada 5: igual aos campos (40)
  const optionPadding = isCompact ? 8 : 14;
  const optionMinHeight = 44; // alvo de toque das opções da folha
  const labelMarginBottom = isCompact ? 4 : 6;
  // Sessão 28.6 — header do sheet usa cardPadding token.
  const modalHeaderPad = cardPadding;
  // Tour 10 (F12): a última opção ficava colada na barrinha de gestos.
  const insets = useSafeAreaInsets();
  // Bug fix (P0-04): Antes, quando `value` estava setado mas as `options` ainda não
  // tinham carregado (timing/async) ou quando havia mismatch de tipo (string vs number),
  // o componente caía no fallback "Selecione..." mesmo com valor preenchido — o que
  // confundia o usuário em telas como Editar Preparo (campo unidade_medida).
  // Agora, se houver valor mas nenhuma option correspondente, renderizamos o próprio
  // valor como label provisório em vez do placeholder.
  const matchedOption = options?.find(o => o.value === value);
  const hasValue = value !== null && value !== undefined && value !== '';
  const selectedLabel =
    displayValue
    || matchedOption?.label
    || (hasValue ? String(value) : null)
    || placeholder
    || 'Selecione...';
  // Considera "preenchido" qualquer caso em que o usuário tenha escolhido algo —
  // mesmo que a label ainda não tenha sido resolvida pelas options.
  const isFilled = hasValue || !!displayValue;

  const filteredOptions = searchText.trim()
    ? options.filter(o => o.label.toLowerCase().includes(searchText.trim().toLowerCase()))
    : options;

  const closeModal = () => { setVisible(false); setSearchText(''); };

  return (
    <View style={[styles.container, style]}>
      {label && <Text style={[styles.label, { marginBottom: labelMarginBottom }]}>{label}</Text>}
      <TouchableOpacity style={[styles.selector, { minHeight: selectorMinHeight }]} onPress={() => setVisible(true)}>
        <Text style={[styles.selectorText, !isFilled && styles.placeholder]} numberOfLines={1}>{selectedLabel}</Text>
        <Text style={styles.arrow}>▼</Text>
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType={isMobile ? 'slide' : 'fade'} onRequestClose={closeModal}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={COMPORTAMENTO_TECLADO}
        >
        <TouchableOpacity style={[styles.overlay, isMobile && styles.overlayMobile]} onPress={closeModal} activeOpacity={1}>
          <TouchableOpacity activeOpacity={1} style={[styles.modal, isMobile && styles.modalMobile, { padding: modalHeaderPad }, isMobile && { paddingBottom: modalHeaderPad + (insets?.bottom || 0) }]} onPress={() => {}}>
            <Text style={[styles.modalTitle, { marginBottom: modalHeaderPad }]}>{label || 'Selecione'}</Text>
            {options.length > 6 && (
              <TextInput
                style={styles.searchInput}
                placeholder="Buscar..."
                value={searchText}
                onChangeText={setSearchText}
                autoCorrect={false}
              />
            )}
            <FlatList
              keyboardShouldPersistTaps={TOQUES_COM_TECLADO}
              data={filteredOptions}
              keyExtractor={(item) => String(item.value)}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.option, { padding: optionPadding, minHeight: optionMinHeight }, item.value === value && styles.optionSelected]}
                  onPress={() => { onValueChange(item.value); closeModal(); }}
                >
                  <Text style={[styles.optionText, item.value === value && styles.optionTextSelected]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              )}
            />
            {onCreateNew && (
              <TouchableOpacity
                style={styles.createNewBtn}
                onPress={() => { closeModal(); onCreateNew(); }}
                activeOpacity={0.7}
              >
                <Icon name="plus-circle" size={16} color={colors.primary} style={{ marginRight: 6 }} />
                <Text style={styles.createNewText}>{createLabel || 'Criar novo'}</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.md },
  label: { fontSize: 13, color: colors.textSecondary, marginBottom: spacing.xs, fontWeight: '600' },
  selector: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, paddingHorizontal: spacing.sm + 4, paddingVertical: 6,
    minHeight: compact.inputHeight,
  },
  selectorText: { flex: 1, fontSize: compact.inputFont, color: colors.text, marginRight: spacing.sm },
  placeholder: { color: colors.placeholder },
  arrow: { fontSize: 11, color: colors.textSecondary },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  overlayMobile: { padding: 0, justifyContent: 'flex-end', alignItems: 'stretch' },
  modal: { backgroundColor: colors.surface, borderRadius: borderRadius.md, maxHeight: '60%', padding: spacing.md, width: '100%', maxWidth: 400 },
  modalMobile: {
    width: '100%',
    maxWidth: '100%',
    maxHeight: '85%',
    borderTopLeftRadius: borderRadius.lg,
    borderTopRightRadius: borderRadius.lg,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    padding: spacing.md,
  },
  modalTitle: { fontSize: compact.sectionTitle, fontWeight: '700', color: colors.primary, marginBottom: spacing.md, textAlign: 'center' },
  searchInput: {
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border,
    borderRadius: borderRadius.sm, padding: spacing.sm, fontSize: compact.inputFont,
    marginBottom: spacing.sm, color: colors.text,
  },
  option: { padding: spacing.md, minHeight: 44, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.border },
  optionSelected: { backgroundColor: colors.primaryLight + '20' },
  optionText: { fontSize: compact.inputFont, color: colors.text },
  optionTextSelected: { color: colors.primary, fontWeight: '600' },
  createNewBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: spacing.sm + 4, marginTop: spacing.sm,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  createNewText: { fontSize: compact.buttonSecondaryFont, fontWeight: '600', color: colors.primary },
});
