/**
 * AcessoAviso — avisos do teste grátis, do só leitura e do pagamento que não
 * passou (10/12/2026). Regras em src/utils/acesso.js e pagamentoFalhou.js.
 *
 *   modo="faixa" → topo de todas as telas (StackWithBanner):
 *       só leitura                 → faixa vermelha, sem fechar
 *       teste no último dia        → faixa amarela
 *       pagamento vencido, ainda no período pago → faixa vermelha
 *   modo="chip"  → desligado (17/12/2026): antes do último dia o teste não
 *       aparece em lugar nenhum. Mantido para não quebrar quem ainda monta.
 *   modo="popup" → montado UMA vez (MainTabs): abre 1x por dia no só leitura /
 *       pagamento vencido, e sempre que alguém tenta gravar no só leitura
 *       (onPedirAssinatura, disparado pelo supabaseDb e pelos botões "Novo").
 * Todos abrem o UpgradeModal: o pagamento cria uma assinatura nova no Asaas e o
 * asaas-webhook remove a antiga (sem cobrança em dobro).
 * No app instalado (podeVenderNoApp() === false) não há botão de assinar nem
 * popup diário; o popup só explica o só leitura quando alguém tenta gravar.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from './Icon';
import usePlan from '../hooks/usePlan';
import UpgradeModal from './UpgradeModal';
import { UPGRADE_HIGHLIGHTS } from '../config/plans';
import { devePopup, diaLocal } from '../utils/pagamentoFalhou';
import { montarAviso, urlSuporte, ROTULO_SUPORTE } from '../utils/avisoAcesso';
import { podeVenderNoApp } from '../utils/vendaNoApp';
import { abrirAssinaturasDaLoja } from '../services/assinaturaLoja';
import { onPedirAssinatura } from '../utils/somenteLeitura';
import { spacing, fonts, fontFamily, borderRadius } from '../utils/theme';

const CHAVE_POPUP = 'aviso_acesso_dia';
const CHIP_DESLIGADO = true;

export default function AcessoAviso({ modo = 'faixa' }) {
  const { acesso, planStatus, planExpiresAt, planCiclo, planOrigem } = usePlan();
  const [aberto, setAberto] = useState(false);
  // App instalado (Google Play / App Store): só informa, sem botão de assinar.
  const vende = podeVenderNoApp();
  const aviso = montarAviso(acesso, planStatus, planExpiresAt, vende, planOrigem);

  // Popup: 1x por dia quando há algo sério, e sempre que tentarem gravar no só leitura.
  useEffect(() => {
    if (modo !== 'popup') return undefined;
    return onPedirAssinatura(() => setAberto(true));
  }, [modo]);
  useEffect(() => {
    if (modo !== 'popup' || !aviso?.popupDiario) return undefined;
    let cancelado = false;
    AsyncStorage.getItem(CHAVE_POPUP)
      .catch(() => null)
      .then((ultimo) => {
        if (cancelado || !devePopup(ultimo)) return;
        setAberto(true);
        AsyncStorage.setItem(CHAVE_POPUP, diaLocal()).catch(() => {});
      });
    return () => { cancelado = true; };
  }, [modo, aviso?.popupDiario]); // eslint-disable-line react-hooks/exhaustive-deps

  const modal = (
    <UpgradeModal
      visible={aberto}
      onClose={() => setAberto(false)}
      requiredPlan="pro"
      defaultCiclo={planCiclo === 'anual' ? 'anual' : 'mensal'}
      ctaLabel="Assinar agora"
      title={aviso?.titulo || 'Assine o Pro'}
      message={aviso?.mensagem}
      highlights={UPGRADE_HIGHLIGHTS}
      nativeTitle={aviso?.titulo || 'Sua conta está só para leitura'}
      nativeMessage={aviso?.mensagem}
    />
  );

  if (modo === 'popup') return modal;
  if (!aviso) return null;

  if (modo === 'chip') {
    // Aviso só no último dia (faixa); o chip "faltam N dias" saiu da Home.
    if (CHIP_DESLIGADO || acesso.modo !== 'teste' || aviso.tom !== 'leve') return null;
    if (!vende) {
      return (
        <View style={styles.chip} accessibilityRole="text">
          <Icon name="clock" size={14} color="#004D47" duotone={false} />
          <Text style={styles.chipTexto}>{aviso.chip}</Text>
        </View>
      );
    }
    return (
      <View>
        <TouchableOpacity style={styles.chip} onPress={() => setAberto(true)} activeOpacity={0.8}
          accessibilityRole="button" accessibilityLabel={`${aviso.chip}. Assinar agora`}>
          <Icon name="clock" size={14} color="#004D47" duotone={false} />
          <Text style={styles.chipTexto}>{aviso.chip}</Text>
          <Text style={styles.chipLink}>Assinar agora</Text>
        </TouchableOpacity>
        {modal}
      </View>
    );
  }

  // Faixa: só para o que é sério (os dias finais do teste ou só leitura).
  if (aviso.tom === 'leve') return null;
  const erro = aviso.tom === 'erro';
  return (
    <View style={[styles.faixa, erro ? styles.faixaErro : styles.faixaAlerta]} accessibilityRole="alert">
      <Icon name={erro ? 'alert-circle' : 'clock'} size={18} color={erro ? '#B42318' : '#B45309'} style={{ marginRight: spacing.sm }} />
      <Text style={[styles.texto, { color: erro ? '#912018' : '#92400E' }]}>{aviso.faixa}</Text>
      {/* Google Play com a cobrança recusada: resolver na loja, não assinar de novo. */}
      {aviso.loja && (
      <TouchableOpacity
        style={[styles.btnNeutro, { borderColor: '#B42318' }]}
        onPress={() => { abrirAssinaturasDaLoja(); }}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Abrir a Google Play"
      >
        <Text style={[styles.btnNeutroText, { color: '#912018' }]}>Abrir a Google Play</Text>
      </TouchableOpacity>
      )}
      {vende && !aviso.loja && (
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: erro ? '#B42318' : '#B45309' }]}
        onPress={() => setAberto(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Assinar o Pro"
      >
        <Text style={styles.btnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Assinar</Text>
      </TouchableOpacity>
      )}
      {/* App instalado, pagamento recusado: caminho neutro (sem preço/pagamento). */}
      {!vende && aviso.suporte && (
      <TouchableOpacity
        style={[styles.btnNeutro, { borderColor: erro ? '#B42318' : '#B45309' }]}
        onPress={() => { Linking.openURL(urlSuporte(aviso.assuntoSuporte)).catch(() => {}); }}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={ROTULO_SUPORTE}
      >
        <Text style={[styles.btnNeutroText, { color: erro ? '#912018' : '#92400E' }]}>{ROTULO_SUPORTE}</Text>
      </TouchableOpacity>
      )}
      {vende && modal}
    </View>
  );
}

const styles = StyleSheet.create({
  faixa: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap',
    borderBottomWidth: 1,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  faixaErro: { backgroundColor: '#FEE4E2', borderColor: '#FDA29B' },
  faixaAlerta: { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
  texto: { flex: 1, minWidth: 200, fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700' },
  btn: {
    borderRadius: borderRadius.sm,
    paddingVertical: 8, paddingHorizontal: spacing.md,
    minHeight: 36, alignItems: 'center', justifyContent: 'center',
  },
  btnText: { color: '#fff', fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700' },
  btnNeutro: {
    borderRadius: borderRadius.sm, borderWidth: 1, backgroundColor: '#fff',
    paddingVertical: 8, paddingHorizontal: spacing.md,
    minHeight: 40, alignItems: 'center', justifyContent: 'center',
  },
  btnNeutroText: { fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700' },
  chip: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6,
    backgroundColor: '#E8F3F2', borderRadius: 999,
    paddingVertical: 6, paddingHorizontal: spacing.md,
    marginHorizontal: spacing.md, marginTop: spacing.sm,
  },
  chipTexto: { fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700', color: '#004D47' },
  chipLink: { fontSize: fonts.small, color: '#004D47', textDecorationLine: 'underline' },
});
