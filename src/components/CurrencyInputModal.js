import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, StyleSheet, Modal, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import Icon from './Icon';
import { colors, spacing, fonts, borderRadius, fontFamily } from '../utils/theme';
import { aceitarDigitacaoDinheiro, aceitarDigitacaoPercentual } from '../utils/calculations';

// Bug-fix (Agent 4): default era 'numeric', que no Android só mostra dígitos
// (sem vírgula/ponto). Para campos de moeda/percentual usamos 'decimal-pad'
// — Android exibe vírgula, iOS exibe ponto decimal. Caller pode sobrescrever.
export default function CurrencyInputModal({ visible, title, value, prefix, suffix, placeholder, onConfirm, onCancel, keyboardType = 'decimal-pad', percentual }) {
  const [inputValue, setInputValue] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (visible) {
      setInputValue(value || '');
      setSaving(false);
      // Tour v5: se a pessoa já tocou no campo (e talvez já digitou), não foca
      // de novo: com "selecionar tudo ao focar", o foco atrasado selecionava o
      // que já estava digitado e a tecla seguinte trocava tudo ("3,79" → ",79").
      setTimeout(() => { const el = inputRef.current; if (el && !(el.isFocused && el.isFocused())) el.focus(); }, 200);
    }
  }, [visible, value]);

  // Normaliza o que o usuário digita. R$: dígitos, ponto de milhar e UMA
  // vírgula com até 2 casas. NÃO troca ponto por vírgula — "1.200" virava
  // "1,200" (= R$ 1,20). 2ª rodada web 26/12: antes as vírgulas anteriores
  // eram apagadas (4000 + ",555,9" virava 4000555,9) e o % aceitava 3 casas
  // (15,0999%). Agora o que quebra o formato mantém o valor anterior.
  // Quem chama lê com parseMoneyBR (R$) ou parseDecimalBR (%).
  const ehPercentual = percentual ?? String(suffix || '').includes('%');
  function handleChange(raw) {
    setInputValue((anterior) => (ehPercentual
      ? aceitarDigitacaoPercentual(anterior, raw)
      : aceitarDigitacaoDinheiro(anterior, raw)));
  }

  async function handleConfirm() {
    if (saving) return;
    setSaving(true);
    try {
      // Mantém formato com vírgula (PT-BR) — parseNum dos callers já
      // converte ',' → '.' antes de parseFloat. Não arredonda aqui.
      await onConfirm(inputValue);
    } catch (e) {
      if (__DEV__) console.warn('CurrencyInputModal save error:', e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <TouchableOpacity style={styles.overlayBg} activeOpacity={1} onPress={onCancel} />
        <View style={styles.card}>
          {title && <Text style={styles.title}>{title}</Text>}
          <View style={styles.inputRow}>
            {prefix && (
              <View style={styles.prefixBox}>
                <Text style={styles.prefixText}>{prefix}</Text>
              </View>
            )}
            <TextInput
              ref={inputRef}
              style={[
                styles.input,
              ]}
              value={inputValue}
              onChangeText={handleChange}
              placeholder={placeholder || '0,00'}
              placeholderTextColor={colors.placeholder}
              keyboardType={keyboardType}
              {...selecionarTudoAoFocarProps(Platform.OS)}
              onSubmitEditing={handleConfirm}
              returnKeyType="done"
            />
            {suffix && (
              <View style={styles.suffixBox}>
                <Text style={styles.suffixText}>{suffix}</Text>
              </View>
            )}
          </View>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel} activeOpacity={0.7}>
              <Text style={styles.cancelText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.confirmBtn, saving && { opacity: 0.6 }]} onPress={handleConfirm} activeOpacity={0.7} disabled={saving}>
              {saving ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Icon name="check" size={18} color="#fff" />
                  <Text style={styles.confirmText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>OK</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
  },
  overlayBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    width: '85%', maxWidth: 340,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15, shadowRadius: 24, elevation: 12,
  },
  title: {
    fontSize: 14, fontWeight: '700', fontFamily: fontFamily.bold,
    color: colors.text, marginBottom: spacing.md, textAlign: 'center',
  },
  // Erick 26/12: uma moldura só envolvendo R$ + campo (+ sufixo). Antes cada
  // peça tinha a própria borda e, no Android, as linhas não se encontravam.
  inputRow: {
    flexDirection: 'row', alignItems: 'stretch', marginBottom: spacing.md,
    height: 48,
    borderWidth: 1.5, borderColor: colors.primary + '40',
    borderRadius: borderRadius.sm, overflow: 'hidden',
    backgroundColor: colors.inputBg,
  },
  prefixBox: {
    backgroundColor: colors.primary + '12',
    borderRightWidth: 1, borderRightColor: colors.primary + '30',
    paddingHorizontal: spacing.sm + 2,
    justifyContent: 'center', alignItems: 'center',
  },
  prefixText: {
    fontSize: 14, fontWeight: '700', color: colors.primary,
  },
  suffixBox: {
    backgroundColor: colors.primary + '12',
    borderLeftWidth: 1, borderLeftColor: colors.primary + '30',
    paddingHorizontal: spacing.sm + 2,
    justifyContent: 'center', alignItems: 'center',
  },
  suffixText: {
    fontSize: 14, fontWeight: '700', color: colors.primary,
  },
  input: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 0,
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row', gap: spacing.sm,
  },
  cancelBtn: {
    flex: 1, paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.sm, borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14, fontWeight: '600', color: colors.textSecondary,
  },
  confirmBtn: {
    flex: 1, flexDirection: 'row',
    paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.sm, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  confirmText: {
    fontSize: 14, fontWeight: '700', color: '#fff',
  },
});
