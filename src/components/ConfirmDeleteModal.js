import React, { useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, useWindowDimensions } from 'react-native';
import { colors, spacing, fonts, borderRadius } from '../utils/theme';
import useListDensity from '../hooks/useListDensity';
import PreciReacao from './preci/PreciReacao';
import { reacaoDe } from './preci/reacoes';
import { avisoDeExclusao } from '../utils/desfazerExclusao';

// Despedidas pedem a Precí maior (o rosto triste se lê melhor).
const TAMANHO_PRECI = { descartar: 112, excluirConta: 128 };

export default function ConfirmDeleteModal({ visible, isFocused = true, titulo, nome, onConfirm, onCancel, confirmLabel = 'Excluir', aviso = null, reacao = 'excluir', mensagem = null, tom = 'perigo', semAviso = false, comDesfazer = false }) {
  // tom='primario': botão verde, para o que não apaga nada (sair da conta).
  // semAviso: esconde o "Esta ação não pode ser desfeita." (sair não perde nada).
  const corConfirmar = tom === 'primario' ? { backgroundColor: colors.primary } : null;
  // Padrão único de confirmação (Erick, 23/12/2026): limpo e com a Precí.
  const shouldShow = visible && isFocused;
  // Audit UX: ao confirmar, a tela zera o estado (`setConfirmDelete(null)`) e
  // `titulo`/`nome` viram undefined ANTES do fade-out terminar — o modal
  // piscava com os textos genéricos ("Confirmar Exclusão / Deseja realmente
  // excluir?"), parecendo uma segunda confirmação fantasma depois da exclusão
  // já aplicada. Guardamos o último conteúdo visível para a saída.
  const lastContent = useRef({ titulo, nome, aviso, confirmLabel, mensagem });
  if (shouldShow) lastContent.current = { titulo, nome, aviso, confirmLabel, mensagem };
  const shown = shouldShow ? { titulo, nome, aviso, confirmLabel, mensagem } : lastContent.current;
  // Sessão UX — em mobile (<= 480pt) os botões ficam stacked com a ação destrutiva
  // em destaque acima e Cancelar como link abaixo. Em desktop continuam side-by-side.
  const { width } = useWindowDimensions();
  const isMobile = width <= 480;
  // Sessão 28.6 — tokens de densidade aplicados aos botões e padding interno.
  const { buttonHeight, cardPadding } = useListDensity();
  return (
    <Modal visible={shouldShow} transparent animationType="fade" onRequestClose={onCancel}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onCancel}>
        <TouchableOpacity activeOpacity={1} style={[styles.content, isMobile && styles.contentMobile, { padding: cardPadding }]} onPress={() => {}}>
          {/* naJanela: a Precí da tela atrás some enquanto o diálogo está aberto (uma por vez). */}
          {/* Tour v6 (238/305): descartar e excluir a conta pediam a Precí bem triste;
              maior, a lágrima e o olhar caído aparecem (a 88 px ela parecia neutra). */}
          {reacao ? <PreciReacao naJanela reacao={reacaoDe(reacao)} tamanho={TAMANHO_PRECI[reacao] || 88} style={styles.preci} /> : null}
          <Text style={styles.title}>{shown.titulo || 'Excluir?'}</Text>
          {shown.mensagem ? (
            <Text style={styles.message}>{shown.mensagem}</Text>
          ) : shown.nome && /^\d+ itens selecionados$/.test(String(shown.nome)) ? (
            // Tour v6 (193): exclusão em massa sem aspas ("“2 itens selecionados”" parecia um nome).
            <Text style={styles.message}>Deseja realmente excluir os {shown.nome}?</Text>
          ) : shown.nome ? (
            <Text style={styles.message}>
              Deseja realmente excluir{'\n'}
              <Text style={styles.nome}>“{shown.nome}”</Text>?
            </Text>
          ) : (
            <Text style={styles.message}>Deseja realmente excluir?</Text>
          )}
          {/* comDesfazer: a exclusão tem DESFAZER logo depois — o aviso diz isso. */}
          {shown.aviso ? (
            <>
              <Text style={styles.avisoCustom}>{shown.aviso}</Text>
              {comDesfazer ? <Text style={styles.aviso}>{avisoDeExclusao({ comDesfazer })}</Text> : null}
            </>
          ) : semAviso ? <View style={styles.semAviso} /> : (
            <Text style={styles.aviso}>{avisoDeExclusao({ comDesfazer })}</Text>
          )}
          {isMobile ? (
            <View style={styles.actionsStacked}>
              <TouchableOpacity style={[styles.confirmBtnFull, corConfirmar, { height: buttonHeight, minHeight: buttonHeight }]} onPress={onConfirm} accessibilityRole="button" accessibilityLabel={shown.confirmLabel}>
                <Text style={styles.confirmText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{shown.confirmLabel}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.cancelLink, { height: buttonHeight, minHeight: buttonHeight }]} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancelar">
                <Text style={styles.cancelLinkText}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.cancelBtn, { height: buttonHeight }]} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancelar">
                <Text style={styles.cancelText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.confirmBtn, corConfirmar, { height: buttonHeight }]} onPress={onConfirm} accessibilityRole="button" accessibilityLabel={shown.confirmLabel}>
                <Text style={styles.confirmText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{shown.confirmLabel}</Text>
              </TouchableOpacity>
            </View>
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  preci: { alignSelf: 'center', marginBottom: 4 },
  semAviso: { height: spacing.md },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  content: {
    backgroundColor: '#fff',
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  contentMobile: {
    width: '90%',
    maxWidth: '90%',
    padding: spacing.md,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.md,
  },
  message: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: spacing.xs,
  },
  nome: {
    fontWeight: '700',
    color: colors.text,
  },
  aviso: {
    fontSize: fonts.tiny,
    color: colors.error,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  // Tour v5 (167): o aviso "em uso" saiu da caixa vermelha (visual limpo);
  // a Precí triste já diz que é sério.
  avisoCustom: {
    fontSize: fonts.small,
    color: colors.text,
    textAlign: 'left',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    lineHeight: 20,
    backgroundColor: colors.surfaceTint,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    width: '100%',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
  },
  cancelBtn: {
    flex: 1,
    padding: spacing.sm + 2,
    // Tour v7 desktop (021/040/070): com altura fixa o texto ficava colado em cima no web.
    justifyContent: 'center',
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  cancelText: {
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: 14,
  },
  confirmBtn: {
    flex: 1,
    padding: spacing.sm + 2,
    // Tour v7 desktop (021/040/070): com altura fixa o texto ficava colado em cima no web.
    justifyContent: 'center',
    borderRadius: borderRadius.sm,
    backgroundColor: colors.error,
    alignItems: 'center',
  },
  confirmText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  actionsStacked: {
    width: '100%',
    flexDirection: 'column',
    gap: spacing.xs,
  },
  confirmBtnFull: {
    width: '100%',
    paddingVertical: spacing.sm + 4,
    minHeight: 40,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLink: {
    width: '100%',
    paddingVertical: spacing.sm + 2,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLinkText: {
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: 14,
    textDecorationLine: 'underline',
  },
});
