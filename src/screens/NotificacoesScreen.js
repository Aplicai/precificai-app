/**
 * NotificacoesScreen (M1-33)
 *
 * Tela em /Mais para o usuário gerenciar quais notifs quer receber:
 *  - Estoque baixo (diário 8h)
 *  - Margem crítica (após reajuste, imediato)
 *  - Resumo diário (20h)
 */
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, Switch, ScrollView, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import Icon from '../components/Icon';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { useAuth } from '../contexts/AuthContext';
import { getNotifPrefs, saveNotifPrefs, requestAndRegisterPush, isPushSupported } from '../services/push';
import useListDensity from '../hooks/useListDensity';
import { useNavigation } from '@react-navigation/native';
import BackToSettings from '../components/BackToSettings';

/**
 * Liga a tela de verdade quando o push estiver pronto (Firebase/FCM no Android,
 * APNs no iOS e o envio no servidor). Desligado: aviso "em desenvolvimento" em
 * todas as plataformas, sem botão "Ativar notificações" e sem interruptores —
 * antes, no Android, os interruptores prometiam avisos que não chegavam e
 * "Ativar notificações" terminava em erro.
 */
export { NOTIFICACOES_PUSH_PRONTAS } from '../utils/pushConvite';
import { NOTIFICACOES_PUSH_PRONTAS } from '../utils/pushConvite';

export default function NotificacoesScreen() {
  const { user } = useAuth();
  const navigation = useNavigation();
  // Sessão 28.6 — densidade aplicada
  const { isCompact, cardPadding, titleFontSize, listItemSubtitleFontSize, bodyLineHeight, iconSize } = useListDensity();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [activating, setActivating] = useState(false);
  const [prefs, setPrefs] = useState({
    estoque_baixo: true,
    margem_critica: true,
    resumo_diario: false,
  });
  const [pushAtivo, setPushAtivo] = useState(false);
  const isLoadingRef = useRef(false);

  const carregar = useCallback(async () => {
    if (!user?.id) { setLoading(false); return; }
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    setLoadError(null);
    try {
      const p = await getNotifPrefs(user.id);
      if (p) setPrefs({
        estoque_baixo: !!p.estoque_baixo,
        margem_critica: !!p.margem_critica,
        resumo_diario: !!p.resumo_diario,
      });
    } catch (e) {
      console.error('[NotificacoesScreen.carregar]', e);
      setLoadError('Não foi possível carregar suas preferências. Toque para tentar novamente.');
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
    }
  }, [user?.id]);

  useEffect(() => { carregar(); }, [carregar]);

  async function toggle(k) {
    const prev = prefs;
    const next = { ...prefs, [k]: !prefs[k] };
    setPrefs(next);
    setSaveError(null);
    try {
      await saveNotifPrefs(user.id, next);
    } catch (e) {
      console.error('[NotificacoesScreen.toggle]', e);
      setPrefs(prev); // rollback otimista
      setSaveError('Não conseguimos salvar essa mudança. Verifique sua conexão.');
      setTimeout(() => setSaveError(null), 4000);
    }
  }

  async function ativarPush() {
    if (activating) return;
    setActivating(true);
    setSaveError(null);
    try {
      const r = await requestAndRegisterPush(user.id);
      if (r.granted && r.token) {
        setPushAtivo(true);
        Alert.alert('Notificações ativadas', 'Você passará a receber alertas configurados abaixo.');
      } else {
        Alert.alert('Permissão negada', 'Habilite notificações nas configurações do sistema para receber alertas.');
      }
    } catch (e) {
      console.error('[NotificacoesScreen.ativarPush]', e);
      setSaveError('Não foi possível ativar notificações. Tente novamente em alguns instantes.');
      setTimeout(() => setSaveError(null), 4000);
    } finally {
      setActivating(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.md }}>
      {/* APP-12: voltar. A tela abre pela aba Mais, não por Configurações. */}
      <BackToSettings navigation={navigation} label="Voltar" />
      {loadError && (
        <TouchableOpacity
          style={styles.errorBanner}
          onPress={carregar}
          accessibilityRole="button"
          accessibilityLabel="Tentar carregar preferências novamente"
        >
          <Icon name="alert-circle" size={16} color="#dc2626" />
          <Text style={styles.errorBannerText}>{loadError}</Text>
        </TouchableOpacity>
      )}

      {saveError && (
        <View style={styles.errorBanner} accessibilityLiveRegion="polite">
          <Icon name="alert-circle" size={16} color="#dc2626" />
          <Text style={styles.errorBannerText}>{saveError}</Text>
        </View>
      )}

      {!NOTIFICACOES_PUSH_PRONTAS && (
        <View style={styles.notice}>
          <Icon name="info" size={16} color={colors.info} />
          <Text style={styles.noticeText}>
            As notificações ainda estão em desenvolvimento. Por enquanto, os avisos aparecem dentro do app, nas próprias telas. Quando as notificações chegarem, você poderá escolher aqui quais quer receber.
          </Text>
        </View>
      )}

      {NOTIFICACOES_PUSH_PRONTAS && isPushSupported() && !pushAtivo && (
        <TouchableOpacity
          style={[styles.activateBtn, activating && { opacity: 0.7 }]}
          onPress={ativarPush}
          activeOpacity={0.8}
          disabled={activating}
          accessibilityRole="button"
          accessibilityLabel={activating ? 'Ativando notificações, aguarde' : 'Ativar notificações push'}
          accessibilityState={{ disabled: activating, busy: activating }}
        >
          {activating ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Icon name="bell" size={18} color="#fff" />
          )}
          <Text style={styles.activateText}>
            {activating ? 'Ativando...' : 'Ativar notificações'}
          </Text>
        </TouchableOpacity>
      )}

      <Text style={[styles.sectionTitle, { fontSize: titleFontSize, marginBottom: isCompact ? 8 : 12 }]} accessibilityRole="header">
        {NOTIFICACOES_PUSH_PRONTAS ? 'Tipos de notificação' : 'O que vem por aí'}
      </Text>

      <Item
        icon="package"
        title="Estoque baixo"
        desc="Avisamos quando algum ingrediente ou embalagem ficar abaixo do mínimo definido."
        value={prefs.estoque_baixo}
        onChange={() => toggle('estoque_baixo')}
        isCompact={isCompact}
        cardPadding={cardPadding}
        descFontSize={listItemSubtitleFontSize}
        descLineHeight={bodyLineHeight}
        iconSize={iconSize}
        emBreve={!NOTIFICACOES_PUSH_PRONTAS}
      />
      <Item
        icon="alert-triangle"
        title="Margem crítica"
        desc="Quando um produto ficar com margem abaixo de 5%, te avisamos imediatamente."
        value={prefs.margem_critica}
        onChange={() => toggle('margem_critica')}
        isCompact={isCompact}
        cardPadding={cardPadding}
        descFontSize={listItemSubtitleFontSize}
        descLineHeight={bodyLineHeight}
        iconSize={iconSize}
        emBreve={!NOTIFICACOES_PUSH_PRONTAS}
      />
      <Item
        icon="bar-chart-2"
        title="Resumo diário"
        desc="Toda noite, um pequeno resumo de vendas e lucro do dia."
        value={prefs.resumo_diario}
        onChange={() => toggle('resumo_diario')}
        isCompact={isCompact}
        cardPadding={cardPadding}
        descFontSize={listItemSubtitleFontSize}
        descLineHeight={bodyLineHeight}
        iconSize={iconSize}
        emBreve={!NOTIFICACOES_PUSH_PRONTAS}
      />

      {NOTIFICACOES_PUSH_PRONTAS && (
        <Text style={styles.help}>
          Você pode mudar essas preferências a qualquer momento. As mudanças entram em vigor na próxima notificação programada.
        </Text>
      )}
    </ScrollView>
  );
}

function Item({ icon, title, desc, value, onChange, isCompact, cardPadding, descFontSize, descLineHeight, iconSize, emBreve }) {
  return (
    <View
      style={[styles.item, cardPadding ? { padding: cardPadding, marginBottom: isCompact ? 6 : 10 } : null]}
      accessible
      accessibilityRole={emBreve ? 'text' : 'switch'}
      accessibilityLabel={emBreve ? `${title}, em breve. ${desc}` : `${title}. ${desc}`}
      accessibilityState={emBreve ? undefined : { checked: value }}
    >
      <View style={[styles.itemIcon, isCompact ? { width: 32, height: 32, borderRadius: 16, marginRight: 10 } : null]}>
        <Icon name={icon} size={iconSize || 18} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.itemTitle}>{title}</Text>
        <Text style={[styles.itemDesc, descFontSize ? { fontSize: descFontSize, lineHeight: descLineHeight } : null]}>{desc}</Text>
      </View>
      {emBreve ? (
        <Text style={styles.emBreve}>Em breve</Text>
      ) : (
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.primary + '60' }}
        thumbColor={value ? colors.primary : '#fff'}
        accessibilityLabel={`Alternar ${title}`}
        accessibilityState={{ checked: value }}
      />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#fef2f2', padding: spacing.md,
    borderRadius: borderRadius.md, marginBottom: spacing.md,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
  },
  errorBannerText: {
    flex: 1, fontSize: fonts.small, color: '#991b1b',
    fontFamily: fontFamily.regular, lineHeight: 18,
  },
  notice: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: colors.info + '12', padding: spacing.md,
    borderRadius: borderRadius.md, marginBottom: spacing.md,
  },
  noticeText: {
    flex: 1, fontSize: fonts.small, color: colors.text,
    fontFamily: fontFamily.regular, lineHeight: 18,
  },
  activateBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, paddingVertical: spacing.md,
    borderRadius: borderRadius.md, marginBottom: spacing.md,
  },
  activateText: {
    color: '#fff', fontSize: fonts.regular,
    fontFamily: fontFamily.bold, fontWeight: '700',
  },
  sectionTitle: {
    fontSize: fonts.regular, color: colors.text,
    fontFamily: fontFamily.bold, fontWeight: '700',
    marginVertical: spacing.sm, marginLeft: spacing.xs,
  },
  item: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, padding: spacing.md,
    borderRadius: borderRadius.md, marginBottom: spacing.sm,
  },
  itemIcon: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primary + '14',
    alignItems: 'center', justifyContent: 'center',
    marginRight: spacing.md,
  },
  itemTitle: {
    fontSize: fonts.regular, color: colors.text,
    fontFamily: fontFamily.semiBold, fontWeight: '600',
  },
  itemDesc: {
    fontSize: fonts.tiny, color: colors.textSecondary,
    fontFamily: fontFamily.regular, marginTop: 2, lineHeight: 16,
  },
  emBreve: {
    fontSize: fonts.tiny, color: colors.textSecondary,
    fontFamily: fontFamily.semiBold, marginLeft: spacing.sm,
  },
  help: {
    fontSize: fonts.tiny, color: colors.textSecondary,
    fontFamily: fontFamily.regular, lineHeight: 16,
    marginTop: spacing.lg, paddingHorizontal: spacing.sm, textAlign: 'center',
  },
});
