import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Pressable, Platform, useWindowDimensions } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';

/**
 * SortMenu — botão "Ordenar" + popover de opções (audit P1-22).
 *
 * Compacto, encaixa ao lado de filtros/busca.
 *
 * Props:
 *  - value: chave da opção atual
 *  - options: [{ key, label, icon? }]
 *  - onChange: (key) => void
 *  - label?: rótulo curto a exibir no botão (default: 'Ordenar')
 *  - compact?: true → mostra só ícone + chevron
 */
export default function SortMenu({ value, options = [], onChange, label = 'Ordenar', compact = false }) {
  const [open, setOpen] = useState(false);
  // Tour desktop v6 (#019/#039): no computador o menu abre ancorado embaixo do
  // botão (dropdown), não como janela no meio da tela. No celular, igual.
  const { width: larguraJanela, height: alturaJanela } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && larguraJanela >= 1024;
  const botaoRef = useRef(null);
  const [ancora, setAncora] = useState(null);
  const current = options.find((o) => o.key === value);

  const abrir = () => {
    if (!desktop || !botaoRef.current?.measureInWindow) { setAncora(null); setOpen(true); return; }
    try {
      botaoRef.current.measureInWindow((x, y, w, h) => {
        setAncora(Number.isFinite(x) && Number.isFinite(y) ? { x, y, w, h } : null);
        setOpen(true);
      });
    } catch (_) { setAncora(null); setOpen(true); }
  };

  // Posição do dropdown: alinhado à direita do botão se não couber à esquerda.
  const LARG_MENU = 260;
  const posMenu = desktop && ancora ? (() => {
    const esquerda = ancora.x + LARG_MENU > larguraJanela - 8
      ? Math.max(8, ancora.x + ancora.w - LARG_MENU)
      : ancora.x;
    const topo = ancora.y + ancora.h + 4;
    return { position: 'absolute', left: esquerda, top: topo, width: LARG_MENU, maxHeight: Math.max(200, alturaJanela - topo - 16) };
  })() : null;

  // Tour desktop v6 (019/020): o menu não fechava com Esc (o Esc do Modal do
  // react-native-web só vale depois da animação de abertura) e um clique em
  // outro controle aplicava o filtro com o menu aberto por cima. No navegador:
  // Esc fecha, e qualquer clique fora do menu fecha SEM engolir o clique (o
  // filtro clicado continua valendo).
  const menuRef = useRef(null);
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const fechar = () => setOpen(false);
    const aoTeclar = (e) => { if (e.key === 'Escape' || e.key === 'Esc') fechar(); };
    const aoClicar = (e) => {
      const menu = menuRef.current;
      try { if (menu && typeof menu.contains === 'function' && menu.contains(e.target)) return; } catch (_) { /* sem DOM */ }
      fechar();
    };
    document.addEventListener('keydown', aoTeclar, true);
    // Espera o clique que abriu o menu terminar antes de ouvir os de fora.
    const t = setTimeout(() => {
      document.addEventListener('pointerdown', aoClicar, true);
      document.addEventListener('click', aoClicar, true);
    }, 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', aoTeclar, true);
      document.removeEventListener('pointerdown', aoClicar, true);
      document.removeEventListener('click', aoClicar, true);
    };
  }, [open]);

  const handleSelect = (key) => {
    onChange?.(key);
    setOpen(false);
  };

  return (
    <>
      <TouchableOpacity
        ref={botaoRef}
        style={[styles.btn, compact && styles.btnCompact]}
        onPress={abrir}
        activeOpacity={0.7}
        // Rodada 2 Android: no modo compacto (só ícone) o leitor de tela não dizia nada.
        accessibilityRole="button"
        accessibilityLabel={current?.label ? `${label}: ${current.label}` : label}
      >
        <Icon name="bar-chart-2" size={13} color={colors.textPrimary} style={{ transform: [{ rotate: '90deg' }] }} />
        {!compact && (
          <Text style={styles.btnText} numberOfLines={1}>
            {current?.label || label}
          </Text>
        )}
        <Icon name="chevron-down" size={14} color={colors.textSecondary} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={[styles.overlay, posMenu && styles.overlayAncorado]} onPress={() => setOpen(false)}>
          <Pressable ref={menuRef} style={[styles.menu, posMenu]} onPress={() => {}}>
            <Text style={styles.menuTitle}>Ordenar por</Text>
            {options.map((opt) => {
              const isActive = opt.key === value;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.menuItem, isActive && styles.menuItemActive]}
                  onPress={() => handleSelect(opt.key)}
                  activeOpacity={0.7}
                >
                  {opt.icon && (
                    <Icon
                      name={opt.icon}
                      size={14}
                      color={isActive ? colors.primary : colors.textSecondary}
                      style={{ marginRight: 8 }}
                    />
                  )}
                  <Text style={[styles.menuItemText, isActive && styles.menuItemTextActive]}>
                    {opt.label}
                  </Text>
                  {isActive && (
                    <Icon name="check" size={14} color={colors.primary} style={{ marginLeft: 'auto' }} />
                  )}
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.surface,
    height: 34,
  },
  btnCompact: {
    paddingHorizontal: spacing.sm,
    gap: 4,
  },
  btnText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.medium,
    color: colors.textPrimary,
    maxWidth: 120,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  overlayAncorado: { backgroundColor: 'transparent', padding: 0 },
  menu: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    minWidth: 240,
    maxWidth: 320,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 10,
  },
  menuTitle: {
    fontSize: fonts.tiny,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  menuItemActive: {
    backgroundColor: colors.primary + '12',
  },
  menuItemText: {
    fontSize: fonts.small,
    fontFamily: fontFamily.medium,
    color: colors.textPrimary,
  },
  menuItemTextActive: {
    color: colors.primary,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
  },
});
