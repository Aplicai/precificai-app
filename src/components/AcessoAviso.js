/**
 * AcessoAviso — avisos do teste grátis, do só leitura e do pagamento que não
 * passou (10/12/2026). Regras em src/utils/acesso.js e pagamentoFalhou.js.
 *
 *   modo="faixa" → topo de todas as telas (StackWithBanner):
 *       só leitura                 → faixa vermelha, sem fechar
 *       teste nos 2 últimos dias   → faixa amarela
 *       pagamento vencido, ainda no período pago → faixa vermelha
 *   modo="chip"  → Home, teste com mais de 2 dias: "Teste grátis: faltam N dias"
 *   modo="popup" → montado UMA vez (MainTabs): abre 1x por dia no só leitura /
 *       pagamento vencido, e sempre que alguém tenta gravar no só leitura
 *       (onPedirAssinatura, disparado pelo supabaseDb e pelos botões "Novo").
 * Todos abrem o UpgradeModal: o pagamento cria uma assinatura nova no Asaas e o
 * asaas-webhook remove a antiga (sem cobrança em dobro).
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import usePlan from '../hooks/usePlan';
import UpgradeModal from './UpgradeModal';
import { UPGRADE_HIGHLIGHTS } from '../config/plans';
import { DIAS_AVISO_FORTE, textoDiasRestantes } from '../utils/acesso';
import { calcPagamentoFalhou, devePopup, diaLocal, textosPagamentoFalhou } from '../utils/pagamentoFalhou';
import { onPedirAssinatura } from '../utils/somenteLeitura';
import { spacing, fonts, fontFamily, borderRadius } from '../utils/theme';

const CHAVE_POPUP = 'aviso_acesso_dia';

/** Textos e cor do aviso para a situação atual; null = nada a avisar. */
function montarAviso(acesso, planStatus, planExpiresAt) {
  if (acesso.modo === 'leitura') {
    if (acesso.motivo === 'pagamento_falhou') {
      const t = textosPagamentoFalhou({ expirou: true, venc: '' });
      return { tom: 'erro', faixa: 'Seu pagamento não passou. A conta está só para leitura.', titulo: t.titulo, mensagem: t.mensagem, popupDiario: true };
    }
    return {
      tom: 'erro',
      faixa: 'Seu teste grátis acabou. Você pode ver tudo, mas para editar precisa assinar.',
      titulo: 'Seu teste grátis acabou',
      mensagem: 'Seus ingredientes, produtos e preços continuam salvos e você pode consultá-los. Para criar e editar de novo, assine o Pro.',
      popupDiario: true,
    };
  }
  if (acesso.modo === 'teste') {
    const prazo = textoDiasRestantes(acesso.diasRestantes);
    return {
      tom: acesso.diasRestantes <= DIAS_AVISO_FORTE ? 'alerta' : 'leve',
      faixa: `Teste grátis: ${prazo}. Depois, a conta fica só para leitura até você assinar.`,
      chip: `Teste grátis: ${prazo}`,
      titulo: 'Continue com tudo liberado',
      mensagem: `Seu teste grátis termina em breve (${prazo}). Assine o Pro para continuar criando e editando sem interrupção.`,
      popupDiario: false,
    };
  }
  // Pago, mas a cobrança venceu e ainda está no período pago.
  const pf = calcPagamentoFalhou({ status: planStatus, expiresAt: planExpiresAt });
  if (pf && !pf.expirou) {
    const venc = pf.venceEm ? pf.venceEm.toLocaleDateString('pt-BR') : '';
    const t = textosPagamentoFalhou({ expirou: false, venc });
    return { tom: 'erro', faixa: t.faixa, titulo: t.titulo, mensagem: t.mensagem, popupDiario: true };
  }
  return null;
}

export default function AcessoAviso({ modo = 'faixa' }) {
  const { acesso, planStatus, planExpiresAt, planCiclo } = usePlan();
  const [aberto, setAberto] = useState(false);
  const aviso = montarAviso(acesso, planStatus, planExpiresAt);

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
    />
  );

  if (modo === 'popup') return modal;
  if (!aviso) return null;

  if (modo === 'chip') {
    if (acesso.modo !== 'teste' || aviso.tom !== 'leve') return null;
    return (
      <View>
        <TouchableOpacity style={styles.chip} onPress={() => setAberto(true)} activeOpacity={0.8}
          accessibilityRole="button" accessibilityLabel={`${aviso.chip}. Ver planos`}>
          <Feather name="clock" size={14} color="#004D47" />
          <Text style={styles.chipTexto}>{aviso.chip}</Text>
          <Text style={styles.chipLink}>Ver planos</Text>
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
      <Feather name={erro ? 'alert-circle' : 'clock'} size={18} color={erro ? '#B42318' : '#B45309'} style={{ marginRight: spacing.sm }} />
      <Text style={[styles.texto, { color: erro ? '#912018' : '#92400E' }]}>{aviso.faixa}</Text>
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: erro ? '#B42318' : '#B45309' }]}
        onPress={() => setAberto(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Assinar o Pro"
      >
        <Text style={styles.btnText}>Assinar</Text>
      </TouchableOpacity>
      {modal}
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
  chip: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6,
    backgroundColor: '#E8F3F2', borderRadius: 999,
    paddingVertical: 6, paddingHorizontal: spacing.md,
    marginHorizontal: spacing.md, marginTop: spacing.sm,
  },
  chipTexto: { fontSize: fonts.small, fontFamily: fontFamily.bold, fontWeight: '700', color: '#004D47' },
  chipLink: { fontSize: fonts.small, color: '#004D47', textDecorationLine: 'underline' },
});
