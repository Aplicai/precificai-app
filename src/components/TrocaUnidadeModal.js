import React from 'react';
import { Modal, Pressable, View, Text } from 'react-native';
import Icon from './Icon';
import { colors, spacing, fontFamily } from '../utils/theme';

/**
 * "Trocar a unidade?" — troca entre famílias (peso ↔ volume ↔ unidade) de um
 * ingrediente ou receita base que já está em receitas: as quantidades não têm
 * conversão. Mesmo desenho do "Sair da conta" (ConfiguracoesScreen).
 */
export default function TrocaUnidadeModal({ mensagem, onConfirmar, onCancelar }) {
  return (
    <Modal visible={!!mensagem} transparent animationType="fade" onRequestClose={onCancelar}>
      <Pressable style={s.fundo} onPress={onCancelar} accessibilityLabel="Fechar">
        <Pressable style={s.caixa} onPress={() => {}}>
          <View style={s.icone}>
            <Icon name="alert-triangle" size={20} color={colors.warningDark} duotone={false} />
          </View>
          <Text style={s.titulo} accessibilityRole="header">Trocar a unidade?</Text>
          <Text style={s.texto}>{mensagem}</Text>
          <Pressable
            style={({ pressed }) => [s.botao, pressed && { opacity: 0.85 }]}
            onPress={onConfirmar}
            accessibilityRole="button"
            accessibilityLabel="Trocar mesmo assim"
          >
            <Text style={s.botaoTexto}>Trocar mesmo assim</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [s.cancelar, pressed && { opacity: 0.7 }]}
            onPress={onCancelar}
            accessibilityRole="button"
            accessibilityLabel="Cancelar"
          >
            <Text style={s.cancelarTexto}>Cancelar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = {
  fundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  caixa: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderRadius: 16, padding: 20, alignItems: 'center' },
  icone: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.warning + '20', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  titulo: { fontSize: 18, lineHeight: 24, fontFamily: fontFamily.bold, color: colors.text, textAlign: 'center' },
  texto: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: colors.textSecondary, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  botao: { alignSelf: 'stretch', minHeight: 48, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  botaoTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: '#fff' },
  cancelar: { alignSelf: 'stretch', minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  cancelarTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.textSecondary },
};
