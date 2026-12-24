import React, { useCallback, useEffect, useReducer, useRef } from 'react';
import { View, Text, TextInput, StyleSheet, Keyboard, Platform } from 'react-native';
import { colors, spacing, fonts, fontFamily, borderRadius, compact } from '../utils/theme';
import useListDensity from '../hooks/useListDensity';
import { selecaoDoCampo, proximoEstadoDoCampo, ESTADO_INICIAL_DO_CAMPO } from '../utils/cursorDoCampo';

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
  onPressIn,
  testID,
  inputRef, // Tour 13 (G02d): quem chama pode focar o campo (erro de validação)
}) {
  const { isCompact } = useListDensity();
  // Tour 17 (rodada 18): o campo em foco ganha a borda verde (como os campos
  // da Entrada); antes nenhum campo daqui mostrava onde estava o cursor.
  // Re-check v3: `foco` é o foco real (onFocus → onBlur); `borda` some quando o
  // teclado fecha; `tocado` solta o cursor já no toque (utils/cursorDoCampo).
  const [campo, enviar] = useReducer(proximoEstadoDoCampo, ESTADO_INICIAL_DO_CAMPO);
  const { foco, borda, tocado } = campo;
  const campoRef = useRef(null);
  const juntarRef = useCallback((el) => {
    campoRef.current = el;
    if (typeof inputRef === 'function') inputRef(el);
    else if (inputRef) inputRef.current = el;
  }, [inputRef]);
  // Android: o voltar fecha o teclado sem tirar o foco; só a borda sai junto.
  // Re-check v3 (android 27, 30, 31): NÃO chamar blur() aqui — o Android passava
  // o foco para um campo de uma tela escondida atrás (o "Buscar" da lista).
  useEffect(() => {
    if (!borda || Platform.OS === 'web') return undefined;
    const sub = Keyboard.addListener('keyboardDidHide', () => enviar('keyboardHide'));
    return () => { try { sub.remove(); } catch (_) {} };
  }, [borda]);
  let focadoNoNativo = false;
  try { focadoNoNativo = !!campoRef.current?.isFocused?.(); } catch (_) { /* segue */ }
  const labelMarginBottom = isCompact ? 4 : 6;
  // Rodada 5 (18/12 tarde): campo com 40 de altura e fonte 14 em qualquer densidade.
  const inputHeight = compact.inputHeight;
  const inputPaddingVertical = 6;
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
          ref={juntarRef}
          style={[
            styles.input,
            { minHeight: inputHeight, paddingVertical: inputPaddingVertical },
            !editable && styles.inputDisabled,
            multiline && { height: numberOfLines * 36, textAlignVertical: 'top' },
            prefix && { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftWidth: 0 },
            borda && editable && styles.inputFoco,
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
          // Tour v6 (198, 200, 264): no Android o campo de uma linha mostrava o
          // FIM do texto longo ("alda de caramelo…"). Fora do foco, cursor no início.
          // Tour v8 re-check (GRAVE 1): nunca preso enquanto o campo está focado (utils/cursorDoCampo).
          selection={selecaoDoCampo({ os: Platform.OS, foco, multiline, focadoNoNativo, tocado })}
          // O toque solta o cursor antes do onFocus (e reacende a borda se o campo seguia focado).
          onPressIn={(e) => {
            if (editable) enviar('pressIn');
            if (onPressIn) onPressIn(e);
          }}
          onBlur={(e) => {
            enviar('blur');
            // Tour v6 (198, 200, 264): no navegador o campo também ficava rolado
            // no fim do texto longo depois de sair dele; volta para o início.
            if (Platform.OS === 'web' && !multiline) {
              try { const el = e?.target || e?.nativeEvent?.target; if (el && typeof el.scrollLeft === 'number') el.scrollLeft = 0; } catch (_) {}
            }
            if (onBlur) onBlur(e);
          }}
          onFocus={(e) => { enviar('focus'); if (onFocus) onFocus(e); }}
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
    marginBottom: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  label: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
    fontFamily: fontFamily.semiBold,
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
    minHeight: compact.inputHeight, // rodada 5: 40 (era 44)
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6,
    fontSize: compact.inputFont,
    fontFamily: fontFamily.regular,
    color: colors.text,
  },
  inputFoco: { borderColor: colors.primary },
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
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
  suffix: {
    marginLeft: spacing.sm,
    fontSize: 13,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    flexShrink: 0,
  },
  errorText: {
    fontSize: fonts.tiny || 11,
    color: colors.error,
    marginTop: 2,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
  },
});
