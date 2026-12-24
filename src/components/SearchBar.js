import React, { useRef, useEffect, useState } from 'react';
import { View, TextInput, StyleSheet, TouchableOpacity, Platform, Text, AccessibilityInfo, useWindowDimensions } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, borderRadius, fontFamily, radius, layout } from '../utils/theme';
import useListDensity from '../hooks/useListDensity';
import { hitSlopPara } from '../utils/alvoToque';

/**
 * SearchBar — caixa de busca padronizada (audit P1-19).
 *
 * Props:
 *  - value, onChangeText, placeholder
 *  - style?: override do container (use para zerar margem em modals/inline)
 *  - autoFocus?: foca ao montar (útil em modais de seleção)
 *  - inset?: 'screen' (default) | 'modal'  — variante visual:
 *      'modal' zera margens horizontais/verticais externas para encaixar
 *      bem dentro de um padding já aplicado pelo modal pai.
 *  - shortcut?: bool (default true para inset 'screen')  — habilita atalho
 *      Cmd+K / Ctrl+K (apenas Web) para focar o input. Mostra hint visual à direita.
 */
export default function SearchBar({
  value,
  onChangeText,
  placeholder = 'Buscar...',
  style,
  autoFocus = false,
  inset = 'screen',
  shortcut,
  debounceMs = 250,
  accessibilityLabel,
}) {
  const isModal = inset === 'modal';
  // Audit A7-perf: a busca disparava loadData (2+ requests REST) a CADA tecla —
  // 9 letras = 11 requests. O input fica responsivo (estado local) e o pai só
  // recebe o valor após `debounceMs` sem digitar. Limpar (✕) é imediato.
  const [local, setLocal] = useState(value ?? '');
  const timerRef = useRef(null);
  useEffect(() => { setLocal(value ?? ''); }, [value]);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  const handleChange = (text) => {
    setLocal(text);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!debounceMs) { onChangeText(text); return; }
    timerRef.current = setTimeout(() => { timerRef.current = null; onChangeText(text); }, debounceMs);
  };
  const handleClear = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    setLocal('');
    onChangeText('');
  };
  const enableShortcut = shortcut === undefined ? !isModal : shortcut;
  const inputRef = useRef(null);
  const isWeb = Platform.OS === 'web';

  // Rodada 5 (G06/H17): no Android, quando um modal/folha fecha (salvar
  // receita base, combo...), o sistema devolve o foco ao primeiro campo da
  // tela e a busca ganhava cursor sozinha. Foco sem toque na busca (e sem
  // leitor de tela, que foca de outro jeito) é desfeito na hora.
  const toqueRecenteRef = useRef(0);
  const leitorDeTelaRef = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    let vivo = true;
    AccessibilityInfo.isScreenReaderEnabled?.().then((on) => { if (vivo) leitorDeTelaRef.current = !!on; }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('screenReaderChanged', (on) => { leitorDeTelaRef.current = !!on; });
    return () => { vivo = false; try { sub && sub.remove && sub.remove(); } catch (_) {} };
  }, []);
  const marcarToque = () => { toqueRecenteRef.current = Date.now(); };
  const handleFocus = () => {
    if (Platform.OS !== 'android' || autoFocus || leitorDeTelaRef.current) return;
    if (Date.now() - toqueRecenteRef.current < 1500) return;
    try { inputRef.current && inputRef.current.blur(); } catch (_) {}
  };
  const { isCompact } = useListDensity();
  // Compact mantém hitSlop suficiente via área visual total + ícones; height 40 / 48.
  const containerHeight = 40; // rodada 5: 40 em qualquer densidade
  const inputInnerHeight = 38;

  // Tour v8 (m-light-76, -90): no celular não há teclado físico; o selo
  // "Ctrl K" só aparece em tela larga sem toque.
  const { width: larguraTela } = useWindowDimensions();
  const mostrarDicaAtalho = larguraTela >= 768 && !(typeof navigator !== 'undefined' && Number(navigator.maxTouchPoints) > 0 && larguraTela < 1024);
  // P3-F: Atalho Cmd+K / Ctrl+K para focar a busca (apenas Web)
  useEffect(() => {
    if (!isWeb || !enableShortcut) return;
    function onKey(e) {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        try { inputRef.current && inputRef.current.focus(); } catch {}
      }
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
  }, [isWeb, enableShortcut]);

  return (
    <View style={[styles.container, { height: containerHeight }, isModal && styles.containerModal, style]}>
      <Icon name="search" size={16} color={colors.textSecondary} duotone={false} style={styles.icon} />
      <TextInput
        ref={inputRef}
        style={[styles.input, { height: inputInnerHeight }]}
        value={local}
        onChangeText={handleChange}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        accessibilityLabel={accessibilityLabel || placeholder}
        autoFocus={autoFocus}
        onPressIn={marcarToque}
        onTouchStart={marcarToque}
        onFocus={handleFocus}
      />
      {local ? (
        <TouchableOpacity hitSlop={hitSlopPara(22)} onPress={handleClear} style={styles.clearBtn}>
          <Icon name="x" size={14} color={colors.textSecondary} />
        </TouchableOpacity>
      ) : isWeb && enableShortcut && mostrarDicaAtalho ? (
        <View style={styles.kbdHint} pointerEvents="none">
          <Text style={styles.kbdHintText}>Ctrl K</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: spacing.sm + 2,
    marginHorizontal: layout.screenX,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    height: 40,
  },
  containerModal: {
    marginHorizontal: 0,
    marginTop: 0,
    marginBottom: spacing.sm,
  },
  icon: {
    marginRight: spacing.xs + 2,
  },
  input: {
    flex: 1,
    fontSize: fonts.small,
    color: colors.text,
    paddingVertical: 0,
    height: 38,
    // Audit A4 (WCAG 2.4.7): sem `outlineStyle: 'none'` — o container já
    // desenha o foco; o input mantém o outline padrão do navegador (visível).
  },
  clearBtn: {
    padding: spacing.xs,
  },
  kbdHint: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  kbdHintText: {
    fontSize: 10,
    fontFamily: fontFamily.semiBold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
});
