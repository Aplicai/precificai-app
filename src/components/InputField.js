import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { colors, spacing, fonts, borderRadius, compact } from '../utils/theme';
import useListDensity from '../hooks/useListDensity';

/**
 * Sessão 28 — InputField agora aceita props extra para web mobile:
 * - inputMode: hint para teclado virtual no web (`numeric`, `decimal`, `email`, etc.)
 * - autoFocus: foco automático ao montar (ex.: 1º campo de modal)
 * - onSubmitEditing / returnKeyType / blurOnSubmit: navegação por "next/done"
 * - autoCapitalize / autoCorrect / autoComplete: defaults sensatos para mobile
 * - secureTextEntry: senhas
 * - maxLength: limita digitação
 * Tudo é passthrough — quem não usa, não paga.
 */
export default function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  inputMode,
  prefix,
  suffix,
  editable = true,
  multiline = false,
  numberOfLines = 1,
  style,
  inputStyle,
  rightLabel,
  error,
  errorText,
  autoFocus,
  autoCapitalize,
  autoCorrect,
  autoComplete,
  secureTextEntry,
  maxLength,
  onSubmitEditing,
  returnKeyType,
  blurOnSubmit,
  onBlur,
  onFocus,
  testID,
}) {
  const { isCompact } = useListDensity();
  const labelMarginBottom = isCompact ? 6 : 8;
  // Rodada 4 (18/12): campo com 44 de altura e fonte 15 em qualquer densidade.
  const inputHeight = compact.inputHeight;
  const inputPaddingVertical = 8;
  return (
    <View style={[styles.container, style]}>
      {label && (
        <View style={[styles.labelRow, { marginBottom: labelMarginBottom }]}>
          <Text style={[styles.label, error && { color: colors.error }]} numberOfLines={2}>{label}</Text>
          {rightLabel}
        </View>
      )}
      <View style={styles.inputContainer}>
        {prefix && <Text style={styles.prefix}>{prefix}</Text>}
        <TextInput
          style={[
            styles.input,
            { minHeight: inputHeight, paddingVertical: inputPaddingVertical },
            !editable && styles.inputDisabled,
            multiline && { height: numberOfLines * 40, textAlignVertical: 'top' },
            prefix && { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftWidth: 0 },
            error && { borderColor: colors.error, borderWidth: 1.5 },
            inputStyle,
          ]}
          value={String(value ?? '')}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.placeholder}
          keyboardType={keyboardType}
          inputMode={inputMode}
          editable={editable}
          multiline={multiline}
          numberOfLines={numberOfLines}
          autoFocus={autoFocus}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          autoComplete={autoComplete}
          secureTextEntry={secureTextEntry}
          maxLength={maxLength}
          onSubmitEditing={onSubmitEditing}
          returnKeyType={returnKeyType}
          blurOnSubmit={blurOnSubmit}
          onBlur={onBlur}
          onFocus={onFocus}
          testID={testID}
        />
        {suffix && <Text style={styles.suffix} numberOfLines={1}>{suffix}</Text>}
      </View>
      {error && errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  label: {
    flexShrink: 1,
    fontSize: fonts.small,
    lineHeight: 20,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44, // Sessão 28 — WCAG touch target 44pt mínimo
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm, // mantém vertical mais compacto, minHeight garante 44pt
    fontSize: compact.inputFont,
    color: colors.text,
  },
  inputDisabled: {
    backgroundColor: '#EEEEEE',
    color: colors.textSecondary,
  },
  prefix: {
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopLeftRadius: borderRadius.sm,
    borderBottomLeftRadius: borderRadius.sm,
    borderRightWidth: 0,
    minHeight: compact.inputHeight,
    lineHeight: compact.inputHeight - 2,
    paddingHorizontal: spacing.sm,
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  suffix: {
    marginLeft: spacing.sm,
    fontSize: fonts.small,
    color: colors.textSecondary,
    flexShrink: 0,
  },
  errorText: {
    fontSize: fonts.tiny || 11,
    color: colors.error,
    marginTop: 2,
    fontWeight: '500',
  },
});
