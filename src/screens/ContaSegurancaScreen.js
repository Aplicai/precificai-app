import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, TextInput, ActivityIndicator, Modal, Platform } from 'react-native';
import Icon from '../components/Icon';
import { supabase } from '../config/supabase';
import { useAuth } from '../contexts/AuthContext';
import { getDatabase } from '../database/database';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import useResponsiveLayout from '../hooks/useResponsiveLayout';
import { LARGURA_DESKTOP } from '../utils/layoutDesktop';
import { t } from '../i18n/pt-BR';
import useListDensity from '../hooks/useListDensity';
// Sprint 1 Q9 — helper para Alert pós-sucesso confiável no web (Alert.alert com onPress não dispara no RN Web).
import { notifySuccess } from '../utils/notify';
import BackToSettings from '../components/BackToSettings';
import usePlan, { syncPlanFromServer } from '../hooks/usePlan';
import { cancelSubscription } from '../services/checkout';
import { PLAN_LABELS } from '../config/plans';
import UpgradeModal from '../components/UpgradeModal';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import PreciReacao from '../components/preci/PreciReacao';
import PreciDica from '../components/preci/PreciDica';
import { reacaoDe } from '../components/preci/reacoes';
import { validatePassword } from '../utils/passwordPolicy';
import { captureException } from '../utils/errorReporter';
import { textoValidadePlano } from '../utils/avisoVencimento';
import { assinaturaDaLoja } from '../utils/lojaRegras';
import { abrirAssinaturasDaLoja } from '../services/assinaturaLoja';
import { podeVenderNoApp } from '../utils/vendaNoApp';
import TecladoNoModal, { TelaComTeclado, TOQUES_COM_TECLADO } from '../components/TecladoNoModal';
import {
  pedeSenhaAtual, contaSoGoogle, payloadDoJwt, loginRecenteDaSessao, ehErroReautenticacao, textoEntrarDeNovo,
} from '../utils/contaProvedor';

// Mapeia mensagens cruas do Supabase auth para textos amigáveis (sem expor stack/tokens)
function mapAuthError(rawMsg) {
  const m = String(rawMsg || '').toLowerCase();
  if (!m) return t.feedback.genericError;
  if (m.includes('rate') || m.includes('too many')) return 'Muitas tentativas. Aguarde alguns minutos antes de tentar de novo.';
  if (m.includes('email') && (m.includes('invalid') || m.includes('format'))) return 'E-mail em formato inválido.';
  if (m.includes('email') && m.includes('use')) return 'Este e-mail já está em uso por outra conta.';
  if (m.includes('password') && m.includes('weak')) return 'Senha muito fraca. Use no mínimo 8 caracteres, com letras e números.';
  if (m.includes('network') || m.includes('fetch')) return 'Sem conexão. Verifique sua internet e tente novamente.';
  if (m.includes('invalid') && m.includes('credential')) return 'Senha incorreta.';
  if (m.includes('user') && m.includes('not')) return 'Usuário não encontrado.';
  return 'Não foi possível concluir a operação. Tente novamente em alguns instantes.';
}

// Validação de e-mail mais robusta
function isValidEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());
}

// Formata uma data ISO (expires_at) em DD/MM/AAAA pt-BR; null/ inválida → null.
function formatDateBR(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('pt-BR');
}

// Data do fim do teste em DD/MM; null/ inválida → null.
function formatDiaMes(d) {
  const dt = d instanceof Date ? d : (d ? new Date(d) : null);
  if (!dt || isNaN(dt.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}`;
}

// Rótulo do ciclo de cobrança.
const CICLO_LABELS = { mensal: 'Mensal', anual: 'Anual' };

export default function ContaSegurancaScreen({ navigation }) {
  // Revisão desktop (23/12/2026): telas de configuração na coluna padrão de 760.
  const { isDesktop: larguraDesktop } = useResponsiveLayout();
  const { user, session, signOut } = useAuth();
  // Conta criada só com o Google não tem senha: a exclusão confirma com
  // EXCLUIR + login recente (exigência da Play: excluir a conta tem que ser
  // possível dentro do app).
  // Tour v5 (print 296): quem entrou pelo link do e-mail também não tem senha
  // (a identidade é "email", igual a quem tem). Vale o jeito do login DESTA
  // sessão (amr do token): só quem entrou com senha digita a "Senha atual";
  // os outros veem "Criar senha" e definem direto (supabase.auth.updateUser).
  const temSenha = pedeSenhaAtual(user, session?.access_token);
  const soGoogle = contaSoGoogle(user);
  const { plano, pago, planStatus, planExpiresAt, planCiclo, planOrigem, acesso } = usePlan();
  // Relê o plano ao abrir a tela (a internet pode ter voltado desde a última leitura).
  useEffect(() => { syncPlanFromServer().catch(() => {}); }, []);
  // Assinatura feita pela Google Play: ver/cancelar é na Play Store (o app não cancela).
  const daLoja = assinaturaDaLoja(planOrigem);
  // Teste grátis (10/12/2026): no teste o plano efetivo é 'pro', mas a pessoa
  // NÃO paga. Card pago, "Acesso vitalício" e "Cancelar plano" só para quem paga.
  // Tour 13 (H36): pagante é SÓ quem o servidor (ou o último estado conhecido
  // desta conta, no cache por usuário) diz que paga. Antes, no modo 'legado'
  // (leitura do teste falhou) bastava plano !== 'free' — e o 'pro' do teste
  // grátis virava "Plano Pro — Acesso vitalício" com "Cancelar plano".
  const modoAcesso = acesso?.modo;
  const ehPagante = modoAcesso === 'pago' && !!pago;
  const { isCompact, buttonHeight } = useListDensity();
  // App instalado (Google Play / App Store): sem "Ver planos"/"Assinar". Cancelar
  // uma assinatura que já existe continua disponível (não envolve compra).
  const vende = podeVenderNoApp();
  const [section, setSection] = useState(null); // 'email' | 'senha' | null
  const [cancelling, setCancelling] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [loading, setLoading] = useState(false);
  // Tour v6 (303): aviso de validação era o Alert nativo do Android ("Atenção").
  // Agora é um diálogo do app, com a Precí falando.
  const [avisoForm, setAvisoForm] = useState(null);
  const avisar = (texto) => setAvisoForm(String(texto || ''));
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  // Sprint 2 S13 — reautenticação obrigatória antes de exclusão definitiva da conta.
  const [deleteReauthPass, setDeleteReauthPass] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Limpa senhas em RAM ao desmontar a tela (security)
  useEffect(() => {
    return () => {
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
    };
  }, []);

  // Limpa senhas ao trocar de seção (security)
  useEffect(() => {
    if (section !== 'senha') {
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
    }
  }, [section]);

  async function handleUpdateEmail() {
    if (!isValidEmail(newEmail)) {
      avisar(t.validation.invalidEmail);
      return;
    }
    if (newEmail.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()) {
      avisar(t.validation.emailMismatch);
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ email: newEmail.trim() });
      if (error) throw error;
      // Sprint 1 Q9 — notifySuccess garante que o reset/section=null rode após o OK no web.
      // APP-13: após salvar, voltar pra Configurações pra usuário não ficar perdido.
      notifySuccess(t.alertSuccess, t.auth.emailChanged + ' Confira também a caixa do e-mail atual.', () => {
        setNewEmail('');
        setConfirmEmail('');
        setSection(null);
        try { if (navigation && navigation.canGoBack && navigation.canGoBack()) navigation.goBack(); } catch (_) {}
      });
    } catch (err) {
      console.error('[ContaSegurancaScreen.handleUpdateEmail]', err);
      // Tour v6 (303): erro do servidor na mesma janela da Precí (não o Alert nativo).
      avisar(mapAuthError(err?.message));
    } finally {
      setLoading(false);
    }
  }

  // Auditoria diff v5 (B1/B2): sem senha, a prova é ESTA sessão ter entrado há
  // poucos minutos (amr do token), não o último login da conta em qualquer
  // aparelho. Token fresco do cliente; sem token legível → pede para entrar de novo.
  async function sessaoEntrouAgora() {
    let token = session?.access_token;
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) token = data.session.access_token;
    } catch (_) {}
    return loginRecenteDaSessao(payloadDoJwt(token));
  }

  function avisarEntrarDeNovo(acao) {
    Alert.alert(
      'Entre de novo para confirmar',
      textoEntrarDeNovo(acao, soGoogle),
      [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Sair agora', onPress: () => { Promise.resolve(signOut && signOut()).catch(() => {}); } },
      ],
    );
  }

  async function handleUpdatePassword() {
    // Audit M3: mesma política do cadastro (passwordPolicy.js), não uma cópia divergente.
    const policy = validatePassword(newPass);
    if (!policy.ok) {
      avisar(policy.error || t.validation.passwordWeak);
      return;
    }
    if (newPass !== confirmPass) {
      avisar(t.validation.passwordMismatch);
      return;
    }
    if (temSenha && !currentPass) {
      avisar('Digite a sua senha atual.');
      return;
    }
    setLoading(true);
    try {
      // Verify current password first (só quem entrou com senha nesta sessão;
      // link do e-mail/Google já provou que a pessoa é dona do e-mail).
      if (temSenha) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPass,
        });
        if (signInError) {
          avisar('Senha atual incorreta.');
          setLoading(false);
          return;
        }
      } else if (!(await sessaoEntrouAgora())) {
        setLoading(false);
        avisarEntrarDeNovo('senha');
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: newPass });
      if (error) throw error;
      // Sprint 1 Q9 — notifySuccess garante reset dos campos no web.
      // APP-13: após salvar, voltar pra Configurações pra usuário não ficar perdido.
      notifySuccess(t.alertSuccess, temSenha ? t.auth.passwordChanged : 'Senha criada. Agora você também pode entrar com o seu e-mail e essa senha.', () => {
        setCurrentPass('');
        setNewPass('');
        setConfirmPass('');
        setSection(null);
        try { if (navigation && navigation.canGoBack && navigation.canGoBack()) navigation.goBack(); } catch (_) {}
      });
    } catch (err) {
      console.error('[ContaSegurancaScreen.handleUpdatePassword]', err);
      // Supabase pede reautenticação (sessão antiga): explica o que fazer.
      if (ehErroReautenticacao(err)) avisarEntrarDeNovo(temSenha ? 'trocar' : 'senha');
      else avisar(mapAuthError(err?.message));
    } finally {
      setLoading(false);
    }
  }

  // Tour v5 (299): a 1ª confirmação era o diálogo nativo (Alert/window.confirm,
  // duas vezes). Agora é o padrão único com a Precí triste; a 2ª etapa segue a
  // janela de segurança abaixo (digitar EXCLUIR + senha ou login recente).
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  function handleDeleteAccount() {
    setConfirmarExclusao(true);
  }
  function seguirParaExclusao() {
    setConfirmarExclusao(false);
    setDeleteConfirmText('');
    setShowDeleteModal(true);
  }

  async function excluirConta() {
    if (deleteConfirmText !== 'EXCLUIR') {
      Alert.alert(t.alertAttention, t.validation.confirmDeleteToken);
      return;
    }
    // Sprint 2 S13 — reauth obrigatório (requer a senha atual antes de qualquer DELETE).
    // Defesa contra: sessão sequestrada (token vazado em log/cookie), descuido em
    // máquina compartilhada, e cumprimento de "session age" recomendado para ações destrutivas.
    // Conta só Google (sem senha): a prova é o login recente com o Google.
    if (temSenha && (!deleteReauthPass || deleteReauthPass.length < 6)) {
      Alert.alert(t.alertAttention, 'Para excluir a conta, digite sua senha atual.');
      return;
    }
    setDeleting(true);
    try {
      if (temSenha) {
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: deleteReauthPass,
        });
        if (reauthError) {
          Alert.alert(t.alertError, 'Senha incorreta. Tente novamente.');
          setDeleting(false);
          return;
        }
      } else if (!(await sessaoEntrouAgora())) {
        // Login desta sessão (amr do token), não o last_sign_in_at da conta.
        setDeleting(false);
        setShowDeleteModal(false);
        setDeleteConfirmText('');
        avisarEntrarDeNovo('excluir');
        return;
      }
      // Sprint 2 S14 — LGPD-compliant: marca a SOLICITAÇÃO de exclusão (não deleta agora).
      // O hard-delete real deve rodar em job server-side após 30 dias (TODO: criar Edge Function
      // `purge-deleted-accounts.ts` em supabase/functions com schedule diário; ler `deletion_requested_at`
      // de auth.users.user_metadata e DELETE em todas as tabelas FK→user_id quando >= 30 dias).
      //
      // Antes (bug): este bloco fazia DELETE imediato em 25 tabelas e MOSTRAVA mensagem
      // "Seus dados serão retidos por 30 dias" — mentindo para o usuário e violando LGPD
      // (a retenção é justamente para permitir REVERTER a exclusão dentro do prazo).
      const deletionRequestedAt = new Date().toISOString();
      const purgeAfter = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      // Persiste a solicitação no metadata do usuário (fica visível no admin Supabase + no JWT do user).
      const { error: metaError } = await supabase.auth.updateUser({
        data: {
          deletion_requested_at: deletionRequestedAt,
          purge_scheduled_for: purgeAfter,
        },
      });
      if (metaError) {
        console.error('[ContaSegurancaScreen.excluirConta] failed to mark deletion in user metadata', metaError);
        throw new Error('Não foi possível registrar sua solicitação. Tente novamente em instantes.');
      }

      // Best-effort: registra também numa tabela auditável (se existir). Não bloqueia se faltar.
      // Audit A5: colunas alinhadas ao schema real (`scheduled_for`, `status`,
      // `reason`) — antes o INSERT falhava sempre (42703) e era engolido.
      try {
        const { error: auditErr } = await supabase.from('account_deletion_requests').insert({
          user_id: user.id,
          requested_at: deletionRequestedAt,
          scheduled_for: purgeAfter,
          status: 'pending',
          reason: `user_request:${Platform.OS}`,
        });
        if (auditErr) {
          captureException(auditErr, { where: 'ContaSegurancaScreen.excluirConta.audit' });
          throw new Error('Não foi possível registrar sua solicitação. Tente novamente em instantes.');
        }
      } catch (auditErr) {
        if (auditErr?.message?.startsWith('Não foi possível')) throw auditErr;
        captureException(auditErr, { where: 'ContaSegurancaScreen.excluirConta.audit' });
        throw new Error('Não foi possível registrar sua solicitação. Tente novamente em instantes.');
      }

      await supabase.auth.signOut();
      const msg = 'Solicitação registrada. Seus dados serão MANTIDOS por 30 dias para permitir reversão (LGPD art. 18). Após esse prazo, todos serão excluídos definitivamente. Para cancelar a exclusão, faça login novamente nesse período e contate o suporte.';
      if (Platform.OS === 'web') {
        window.alert('Exclusão solicitada\n\n' + msg);
      } else {
        Alert.alert('Exclusão solicitada', msg);
      }
    } catch(e) {
      console.error('[ContaSegurancaScreen.excluirConta]', e);
      Alert.alert(t.alertError, mapAuthError(e?.message));
    } finally {
      setDeleting(false);
      setShowDeleteModal(false);
      setDeleteReauthPass('');
    }
  }

  async function handleCancelPlan() {
    if (daLoja) {
      // Google Play: cancelar só pela loja (o RevenueCat avisa o servidor).
      const abriu = await abrirAssinaturasDaLoja();
      if (!abriu) Alert.alert('Assinatura', 'Abra a Play Store › Pagamentos e assinaturas › Assinaturas para ver ou cancelar.');
      return;
    }
    const planLabel = PLAN_LABELS[plano] || 'pago';
    const aviso = `Você continua com acesso até o fim do período já pago. Não haverá novas cobranças.`;
    let proceed;
    if (Platform.OS === 'web') {
      proceed = window.confirm(`Cancelar o plano ${planLabel}?\n\n${aviso}`);
    } else {
      proceed = await new Promise((resolve) => {
        Alert.alert('Cancelar plano?', aviso, [
          { text: 'Voltar', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Cancelar plano', style: 'destructive', onPress: () => resolve(true) },
        ]);
      });
    }
    if (!proceed) return;
    setCancelling(true);
    try {
      const r = await cancelSubscription();
      if (!r.ok) {
        Alert.alert(t.alertError, r.error || 'Não foi possível cancelar agora.');
        return;
      }
      await syncPlanFromServer().catch(() => {});
      const ate = r.expires_at ? new Date(r.expires_at).toLocaleDateString('pt-BR') : null;
      const msg = ate
        ? `Plano cancelado. Você mantém o acesso até ${ate}.`
        : 'Plano cancelado.';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Plano cancelado', msg);
    } catch (e) {
      console.error('[ContaSegurancaScreen.handleCancelPlan]', e);
      Alert.alert(t.alertError, 'Não foi possível cancelar agora. Tente novamente.');
    } finally {
      setCancelling(false);
    }
  }

  const podeConfirmarExclusao = deleteConfirmText === 'EXCLUIR' && (!temSenha || deleteReauthPass.length >= 6);

  return (
    <TelaComTeclado>
    {/* Tour desktop v6 (099): sulco da barra sempre reservado no computador
        (abrir "Alterar senha" fazia o conteúdo pular para a esquerda). */}
    <ScrollView style={[styles.container, larguraDesktop && Platform.OS === 'web' && { scrollbarGutter: 'stable' }]} contentContainerStyle={[styles.content, larguraDesktop && larguraFormDesktop]} keyboardShouldPersistTaps={TOQUES_COM_TECLADO}>
      {/* APP-13: Botão voltar pra Configurações sempre visível no topo */}
      <BackToSettings navigation={navigation} />
      {/* Tour v6 (301): a Precí também nesta tela (uma só; os diálogos daqui usam naJanela). */}
      <PreciDica reacao="seguro" texto="Aqui você cuida do plano, do e-mail e da senha, e seus dados ficam bem guardados comigo." style={{ marginBottom: spacing.sm }} />

      {/* Fase 2 — "Meu Plano": status da assinatura no topo da tela.
          Teste / só leitura / grátis → CTA (abre UpgradeModal). Pago → ciclo + renovação.
          Cancelado-mas-válido → aviso de acesso até a data.
          Cancelamento continua DISCRETO (link no rodapé) — sem botão aqui. */}
      {(() => {
        const venc = formatDateBR(planExpiresAt);
        const cicloLabel = CICLO_LABELS[planCiclo] || null;
        const isCanceledValid = ehPagante && planStatus === 'canceled';

        // Teste grátis de 7 dias: tudo liberado até a data do fim.
        if (modoAcesso === 'teste') {
          const ate = formatDiaMes(acesso?.testeAte);
          return (
            <View style={[styles.planCard, { borderColor: colors.border }]}>
              <View style={styles.planHeader}>
                <View style={[styles.iconBox, { backgroundColor: colors.primary + '12' }]}>
                  <Icon name="clock" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planTitle}>Teste grátis</Text>
                  <Text style={styles.planSubtitle}>{ate ? `Tudo liberado até ${ate}; depois, é só assinar para continuar` : 'Tudo liberado durante o teste'}</Text>
                </View>
              </View>
{vende && (
              <TouchableOpacity
                style={styles.planCtaBtn}
                onPress={() => setShowUpgrade(true)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Assinar agora"
              >
                <Icon name="arrow-up-circle" size={16} color="#fff" />
                <Text style={styles.planCtaText}>Assinar agora</Text>
              </TouchableOpacity>
              )}
            </View>
          );
        }

        // Só leitura: o teste acabou ou o pagamento não passou.
        if (modoAcesso === 'leitura') {
          return (
            <View style={[styles.planCard, { borderColor: '#FDA29B' }]}>
              <View style={styles.planHeader}>
                <View style={[styles.iconBox, { backgroundColor: '#FEE4E2' }]}>
                  <Icon name="lock" size={18} color="#B42318" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planTitle}>Só leitura</Text>
                  <Text style={styles.planSubtitle}>
                    {acesso?.motivo === 'pagamento_falhou'
                      ? (vende ? 'Seu pagamento não passou. Assine para voltar a editar.' : 'Seu pagamento não passou. A conta está só para leitura.')
                      : (vende ? 'Seu teste acabou. Assine para voltar a editar.' : 'Seu teste acabou. A conta está só para leitura.')}
                  </Text>
                </View>
              </View>
{vende && (
              <TouchableOpacity
                style={styles.planCtaBtn}
                onPress={() => setShowUpgrade(true)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Assinar o Pro"
              >
                <Icon name="arrow-up-circle" size={16} color="#fff" />
                <Text style={styles.planCtaText}>Assinar</Text>
              </TouchableOpacity>
              )}
            </View>
          );
        }

        // Conta antiga no grátis (modo legado) → CTA de upgrade.
        if (!ehPagante) {
          return (
            <View style={[styles.planCard, { borderColor: colors.border }]}>
              <View style={styles.planHeader}>
                <View style={[styles.iconBox, { backgroundColor: colors.primary + '12' }]}>
                  <Icon name="zap" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planTitle}>Plano grátis</Text>
                </View>
              </View>
{vende && (
              <TouchableOpacity
                style={styles.planCtaBtn}
                onPress={() => setShowUpgrade(true)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Assinar agora"
              >
                <Icon name="arrow-up-circle" size={16} color="#fff" />
                <Text style={styles.planCtaText}>Assinar agora</Text>
              </TouchableOpacity>
              )}
            </View>
          );
        }

        // Plano pago (ativo / past_due / cancelado-mas-válido).
        const planLabel = PLAN_LABELS[plano] || 'Pago';
        return (
          <View style={[styles.planCard, { borderColor: colors.primary + '33' }]}>
            <View style={styles.planHeader}>
              <View style={[styles.iconBox, { backgroundColor: colors.primary + '12' }]}>
                <Icon name="award" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.planTitle}>Plano {planLabel}</Text>
                {cicloLabel && <Text style={styles.planSubtitle}>{cicloLabel}</Text>}
              </View>
            </View>

            {isCanceledValid ? (
              <View style={styles.planNoticeRow}>
                <Icon name="info" size={14} color={colors.textSecondary} />
                <Text style={styles.planNoticeText}>
                  {venc ? `Plano cancelado · acesso até ${venc}` : 'Plano cancelado'}
                </Text>
              </View>
            ) : (
              <View style={styles.planNoticeRow}>
                <Icon name="calendar" size={14} color={colors.textSecondary} />
                <Text style={styles.planNoticeText}>
                  {textoValidadePlano({ ciclo: planCiclo, venc, origem: planOrigem })}
                </Text>
              </View>
            )}

            {planStatus === 'past_due' && (
              <View style={styles.planWarnRow}>
                <Icon name="alert-circle" size={14} color={colors.coral} />
                <Text style={styles.planWarnText}>Pagamento pendente</Text>
              </View>
            )}
          </View>
        );
      })()}

      {/* Current email info */}
      <View style={styles.infoCard}>
        <Icon name="mail" size={18} color={colors.primary} />
        <View style={{ marginLeft: spacing.sm, flex: 1 }}>
          <Text style={styles.infoLabel}>E-mail atual</Text>
          <Text style={styles.infoValue}>{user?.email || '—'}</Text>
        </View>
      </View>

      {/* Sessão 28.50: "Alterar E-mail" REMOVIDO a pedido do user.
          Somente "E-mail atual" (read-only acima) + "Alterar senha" abaixo. */}

      {/* Change Password — Tour v5: quem entrou sem senha (link do e-mail ou
          Google) vê "Criar senha", sem o campo "Senha atual". */}
      <TouchableOpacity
        style={[styles.optionCard, section === 'senha' && styles.optionCardActive]}
        activeOpacity={0.7}
        onPress={() => setSection(section === 'senha' ? null : 'senha')}
        accessibilityRole="button"
        accessibilityLabel={temSenha ? 'Alterar senha' : 'Criar senha'}
      >
        <View style={styles.optionHeader}>
          <View style={[styles.iconBox, { width: 24, height: 24 }]}>
            <Icon name="key" size={18} color={colors.primary} />
          </View>
          <Text style={styles.optionTitle}>{temSenha ? 'Alterar senha' : 'Criar senha'}</Text>
          <Icon name={section === 'senha' ? 'chevron-up' : 'chevron-down'} size={18} color={colors.disabled} />
        </View>
      </TouchableOpacity>
      {section === 'senha' && (
        <View style={styles.formCard}>
          {temSenha ? (
          <>
          <Text style={styles.fieldLabel}>Senha atual</Text>
          <View style={styles.passRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={currentPass}
              onChangeText={setCurrentPass}
              placeholder="••••••••"
              secureTextEntry={!showCurrentPass}
              placeholderTextColor={colors.placeholder}
            />
            <TouchableOpacity
              onPress={() => setShowCurrentPass(!showCurrentPass)}
              style={styles.eyeBtn}
              accessibilityRole="button"
              accessibilityLabel={showCurrentPass ? 'Ocultar senha atual' : 'Mostrar senha atual'}
              accessibilityState={{ checked: showCurrentPass }}
            >
              <Icon name={showCurrentPass ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          </>
          ) : (
            <Text style={[styles.hint, { marginTop: 0, marginBottom: spacing.sm, fontSize: 13, lineHeight: 18 }]}>
              {soGoogle
                ? 'Você entra com o Google. Crie uma senha para entrar também com o seu e-mail e senha.'
                : 'Você entrou pelo link do e-mail, então não precisa da senha atual. Crie uma senha para entrar também com o seu e-mail e senha.'}
              {' Se você entrou há mais de 10 minutos, vamos pedir para sair e entrar de novo antes.'}
            </Text>
          )}

          <Text style={styles.fieldLabel}>Nova senha</Text>
          <View style={styles.passRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={newPass}
              onChangeText={setNewPass}
              placeholder="Mín. 8 caracteres"
              secureTextEntry={!showNewPass}
              placeholderTextColor={colors.placeholder}
            />
            <TouchableOpacity
              onPress={() => setShowNewPass(!showNewPass)}
              style={styles.eyeBtn}
              accessibilityRole="button"
              accessibilityLabel={showNewPass ? 'Ocultar nova senha' : 'Mostrar nova senha'}
              accessibilityState={{ checked: showNewPass }}
            >
              <Icon name={showNewPass ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Confirmar nova senha</Text>
          <View style={styles.passRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={confirmPass}
              onChangeText={setConfirmPass}
              placeholder="Repita a nova senha"
              secureTextEntry={!showConfirmPass}
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Confirmar nova senha"
            />
            <TouchableOpacity
              onPress={() => setShowConfirmPass(!showConfirmPass)}
              style={styles.eyeBtn}
              accessibilityRole="button"
              accessibilityLabel={showConfirmPass ? 'Ocultar confirmação' : 'Mostrar confirmação'}
              accessibilityState={{ checked: showConfirmPass }}
            >
              <Icon name={showConfirmPass ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.hint}>A senha deve ter no mínimo 8 caracteres, com pelo menos 1 letra e 1 número.</Text>

          <TouchableOpacity
            style={[styles.saveBtn, { minHeight: buttonHeight, paddingVertical: isCompact ? 8 : 12 }, loading && { opacity: 0.6 }]}
            onPress={handleUpdatePassword}
            disabled={loading}
          >
            {loading ? <ActivityIndicator size="small" color="#fff" /> : (
              <>
                <Icon name="check" size={16} color="#fff" />
                <Text style={styles.saveBtnText}>{temSenha ? 'Alterar senha' : 'Criar senha'}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Cancelar plano — discreto, só pra quem tem plano pago.
          Acesso continua até o fim do período já pago (sem novas cobranças). */}
      {ehPagante && (
        <TouchableOpacity
          style={{ marginTop: 32, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', minHeight: 44, minWidth: 44, paddingHorizontal: 16, paddingVertical: 12 }}
          onPress={handleCancelPlan}
          disabled={cancelling}
          accessibilityRole="button"
          accessibilityLabel={`Cancelar plano ${PLAN_LABELS[plano] || ''}`}
          accessibilityHint="Você mantém o acesso até o fim do período já pago"
        >
          <Text style={{ fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.regular, textDecorationLine: 'underline' }}>
            {cancelling ? 'Cancelando…' : (daLoja ? 'Ver ou cancelar na Google Play' : 'Cancelar plano')}
          </Text>
        </TouchableOpacity>
      )}

      {/* Excluir conta */}
      <TouchableOpacity
        style={{ marginTop: 24, alignItems: 'center', padding: 12 }}
        onPress={handleDeleteAccount}
        accessibilityRole="button"
        accessibilityLabel="Excluir minha conta. Ação irreversível."
        accessibilityHint="Abre confirmação dupla antes de iniciar a exclusão"
      >
        <Text style={{ fontSize: 13, color: colors.error, fontFamily: fontFamily.medium }}>Excluir minha conta</Text>
        <Text style={{ fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 2, textAlign: 'center' }}>Seus dados serão retidos por 30 dias e depois excluídos permanentemente (LGPD)</Text>
      </TouchableOpacity>

      {/* Fase 2 — popup de upgrade (acionado pelo card do teste, só leitura ou grátis).
          O próprio modal cuida do checkout (Asaas). */}
      <UpgradeModal
        visible={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        requiredPlan="pro"
        title="Precificaí Pro"
        message={modoAcesso === 'teste'
          ? 'Nos 7 dias de teste fica tudo liberado e, assinando, o app continua do jeitinho que você já usa'
          : 'Assinando, você volta a editar produtos, ingredientes e preços com tudo o que já cadastrou'}
        highlights={[
          'Produtos, receitas e combos sem limite',
          'Delivery, lista de compras e fichas em PDF',
          'Relatórios e ranking dos produtos',
        ]}
      />

      <Modal visible={!!avisoForm} animationType="fade" transparent onRequestClose={() => setAvisoForm(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.deleteModalContent}>
            <PreciDica naJanela layout="cima" reacao="ops" texto={avisoForm} />
            <TouchableOpacity
              style={styles.avisoOkBtn}
              onPress={() => setAvisoForm(null)}
              accessibilityRole="button"
              accessibilityLabel="Entendi"
            >
              <Text style={styles.avisoOkBtnText}>Entendi</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ConfirmDeleteModal
        visible={confirmarExclusao}
        titulo="Excluir a sua conta?"
        mensagem="Vou sentir muita falta, todos os seus produtos, receitas e preços vão embora com a conta."
        aviso="A conta não volta depois, e os dados ficam guardados 30 dias pela LGPD antes de serem apagados."
        confirmLabel="Continuar"
        reacao="excluirConta"
        onConfirm={seguirParaExclusao}
        onCancel={() => setConfirmarExclusao(false)}
      />

      {/* Delete Confirmation Modal */}
      <Modal visible={showDeleteModal} animationType="fade" transparent onRequestClose={() => { setShowDeleteModal(false); setDeleteConfirmText(''); setDeleteReauthPass(''); }}>
        <TecladoNoModal>
        <View style={styles.modalOverlay}>
          <View style={styles.deleteModalContent}>
            <PreciReacao naJanela reacao={reacaoDe('excluirConta')} tamanho={104} style={{ alignSelf: 'center', marginBottom: 8 }} />
            <Text style={styles.deleteModalTitle}>Confirmar exclusão</Text>
            <Text style={styles.deleteModalDesc}>
              Conforme a LGPD (Lei 13.709/2018), seus dados serão retidos por <Text style={{ fontWeight: '700' }}>30 dias</Text> após a exclusão para fins de auditoria e cumprimento de obrigações legais. Após esse período, todos os dados serão eliminados definitivamente.
            </Text>
            <Text style={[styles.deleteModalDesc, { marginTop: 8 }]}>
              Digite <Text style={{ fontWeight: '700', color: '#dc2626' }}>EXCLUIR</Text> abaixo para confirmar.
            </Text>
            <TextInput
              style={styles.deleteModalInput}
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              placeholder="Digite EXCLUIR"
              autoCapitalize="characters"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Campo de confirmação de exclusão. Digite a palavra EXCLUIR em maiúsculas."
            />
            {/* Sprint 2 S13 — reautenticação obrigatória antes do DELETE definitivo.
                Conta só Google: sem senha; a confirmação usa o login recente. */}
            {!temSenha && (
              <Text style={[styles.deleteModalDesc, { marginTop: -4 }]}>
                {soGoogle ? 'Você entra com o Google' : 'Você entrou sem senha'}, então não pedimos senha. Se você entrou há mais de 10 minutos, vamos pedir para sair e entrar de novo antes de excluir.
              </Text>
            )}
            {temSenha && (
            <TextInput
              style={styles.deleteModalInput}
              value={deleteReauthPass}
              onChangeText={setDeleteReauthPass}
              placeholder="Sua senha atual"
              secureTextEntry
              autoCapitalize="none"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Confirme sua senha atual para autorizar a exclusão"
            />
            )}
            {deleteConfirmText.length > 0 && deleteConfirmText !== 'EXCLUIR' && (
              <Text style={styles.deleteModalHintError} accessibilityLiveRegion="polite">
                Digite exatamente "EXCLUIR" em letras maiúsculas para liberar o botão.
              </Text>
            )}
            <View style={styles.deleteModalBtnRow}>
              <TouchableOpacity
                style={styles.deleteModalCancelBtn}
                onPress={() => { setShowDeleteModal(false); setDeleteConfirmText(''); setDeleteReauthPass(''); }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Cancelar exclusão da conta"
              >
                <Text style={styles.deleteModalCancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              {/* Sprint 2 S13 — habilita só com EXCLUIR + senha (≥6) preenchida. */}
              <TouchableOpacity
                style={[styles.deleteModalDeleteBtn, { opacity: podeConfirmarExclusao ? 1 : 0.5 }]}
                onPress={excluirConta}
                disabled={!podeConfirmarExclusao || deleting}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Confirmar exclusão definitiva da conta"
                accessibilityState={{ disabled: !podeConfirmarExclusao || deleting, busy: deleting }}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.deleteModalDeleteBtnText}>Excluir conta</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </TecladoNoModal>
      </Modal>
    </ScrollView>
    </TelaComTeclado>
  );
}

// Computador: coluna padrão de configuração/formulário (utils/layoutDesktop).
const larguraFormDesktop = { maxWidth: LARGURA_DESKTOP.formulario };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: 100, maxWidth: 600, alignSelf: 'center', width: '100%' },
  // APP-13: link visível para voltar à tela de Configurações
  backToSettings: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 8, paddingHorizontal: 4, marginBottom: spacing.sm,
    alignSelf: 'flex-start',
  },
  backToSettingsText: {
    fontSize: fonts.small, color: colors.primary, fontFamily: fontFamily.semiBold, marginLeft: 4,
  },
  infoCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    padding: spacing.md, marginBottom: spacing.md,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 1,
  },
  infoLabel: { fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.medium },
  infoValue: { fontSize: 14, color: colors.text, fontFamily: fontFamily.medium, marginTop: 2 },
  infoText: { fontSize: 13, color: colors.text, fontFamily: fontFamily.regular, marginTop: 2, lineHeight: 18 },
  // Fase 2 — card "Meu Plano"
  planCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    padding: spacing.md, marginBottom: spacing.md,
    borderWidth: 1,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 1,
  },
  planHeader: { flexDirection: 'row', alignItems: 'center' },
  planTitle: { fontSize: fonts.body, color: colors.text, fontFamily: fontFamily.semiBold },
  planSubtitle: { fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.medium, marginTop: 2 },
  planNoticeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  planNoticeText: { fontSize: 13, color: colors.textSecondary, fontFamily: fontFamily.regular },
  planWarnRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  planWarnText: { fontSize: 12, color: colors.coral, fontFamily: fontFamily.medium },
  planCtaBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: colors.primary, borderRadius: borderRadius.sm,
    paddingVertical: 10, marginTop: spacing.md,
  },
  planCtaText: { color: '#fff', fontSize: fonts.body, fontFamily: fontFamily.semiBold },
  optionCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    padding: spacing.md, marginBottom: 2,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 1,
  },
  optionCardActive: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  optionHeader: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 36, height: 36, borderRadius: borderRadius.sm, justifyContent: 'center', alignItems: 'center', marginRight: spacing.sm },
  optionTitle: { flex: 1, fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.text },
  formCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    borderTopLeftRadius: 0, borderTopRightRadius: 0,
    padding: spacing.md, marginBottom: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  fieldLabel: { fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.medium, marginBottom: 4, marginTop: spacing.sm },
  input: {
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm,
    padding: 12, fontSize: fonts.body, fontFamily: fontFamily.regular, color: colors.text,
    borderWidth: 1, borderColor: colors.border,
  },
  passRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyeBtn: { padding: 8 },
  hint: { fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 6, lineHeight: 16 },
  saveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: colors.primary, borderRadius: borderRadius.sm,
    paddingVertical: 12, marginTop: spacing.md,
  },
  saveBtnText: { color: '#fff', fontSize: fonts.body, fontFamily: fontFamily.semiBold },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  deleteModalContent: { backgroundColor: '#fff', borderRadius: borderRadius.xl, padding: spacing.lg, maxWidth: 400, width: '100%' },
  deleteModalTitle: { fontSize: 18, fontWeight: '700', color: '#dc2626', textAlign: 'center', marginBottom: 8 },
  deleteModalDesc: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 16 },
  deleteModalInput: {
    backgroundColor: colors.surface, borderRadius: borderRadius.md, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, color: colors.text, borderWidth: 1.5, borderColor: '#fca5a5', textAlign: 'center',
    fontWeight: '700', letterSpacing: 2, marginBottom: 16,
  },
  deleteModalBtnRow: { flexDirection: 'row', gap: 10 },
  deleteModalCancelBtn: {
    flex: 1, borderRadius: borderRadius.md, paddingVertical: 12,
    alignItems: 'center', borderWidth: 1.5, borderColor: colors.border,
  },
  deleteModalCancelBtnText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  deleteModalDeleteBtn: {
    flex: 1, borderRadius: borderRadius.md, paddingVertical: 12,
    alignItems: 'center', backgroundColor: '#dc2626',
  },
  deleteModalDeleteBtnText: { fontSize: 14, fontWeight: '600', color: '#fff' },
  avisoOkBtn: {
    marginTop: spacing.md, borderRadius: borderRadius.md, paddingVertical: 12,
    alignItems: 'center', backgroundColor: colors.primary,
  },
  avisoOkBtnText: { fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600', color: '#fff' },
  deleteModalHintError: {
    fontSize: 12, color: '#dc2626', textAlign: 'center',
    fontFamily: fontFamily.medium, marginTop: -8, marginBottom: 12,
  },
});
