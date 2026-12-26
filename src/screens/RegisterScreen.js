import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Platform, ActivityIndicator, ScrollView, Modal, BackHandler } from 'react-native';
import { AuthTela, LinkAbaixo, authStyles } from '../components/AuthLayout';
import { useTopoSeguro } from '../components/TelaSemCabecalho';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Icon from '../components/Icon';
import { colors, spacing, fontFamily, borderRadius } from '../utils/theme';
import { useAuth } from '../contexts/AuthContext';
import useListDensity from '../hooks/useListDensity';
import useRateLimit from '../hooks/useRateLimit';
import { mapAuthError, mapGoogleAuthError } from '../utils/authErrors';
import ResumoLegal, { BotaoVersaoCompleta } from '../components/ResumoLegal';
import PreciDica from '../components/preci/PreciDica';
import { RESUMO_TERMOS, RESUMO_PRIVACIDADE, abrirTermosCompletos, abrirPoliticaCompleta } from '../config/textosLegais';
import { parseRateLimitSeconds } from '../utils/parseRateLimit';
import { MIN_PASSWORD_LENGTH, validatePassword, passwordCriteria } from '../utils/passwordPolicy';
import { askConsent } from '../utils/marketing';
import { ehContaGoogle } from '../utils/emailGoogle';
import { hitSlopPara } from '../utils/alvoToque';

// Política de senha: `utils/passwordPolicy.js` (compartilhada com
// ResetPasswordScreen e ContaSegurancaScreen). 8+ caracteres, 1 letra, 1 número.
// Decisão do dono (2026-10): sem símbolo, sem maiúscula/minúscula e sem barreira
// de força (zxcvbn removido — ~400 KB de dicionário só pra frustrar cadastro).

// Polling de fallback da tela "Verifique seu email" (ver useEffect abaixo).
const CONFIRM_POLL_INTERVAL_MS = 5000;
const CONFIRM_POLL_MAX_TICKS = (10 * 60 * 1000) / CONFIRM_POLL_INTERVAL_MS; // 10 min

export default function RegisterScreen({ navigation }) {
  const { signUp, signInWithGoogle, reloadSession } = useAuth();
  const topoSeguro = useTopoSeguro();
  const rateLimit = useRateLimit();
  const { isCompact, inputHeight, buttonHeight } = useListDensity();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Google primeiro: quem entra pelo Google não depende do e-mail de
  // confirmação (14–15/10: 10 de 10 entraram; por e-mail e senha, 8 de 17).
  // O formulário fica atrás de um link.
  const [formEmail, setFormEmail] = useState(false);
  // Countdown (segundos) para rate-limit retornado pelo Supabase.
  // Quando > 0, desabilita o botão e exibe "Aguarde Xs para tentar novamente".
  const [retryIn, setRetryIn] = useState(0);
  const passwordRef = useRef(null);

  // A00e (tour 9): voltar do Android aqui fechava o app (a tela entrava por
  // `replace`). Agora: no formulário de e-mail volta para "Comece grátis";
  // senão volta ao login (pilha ou, se o cadastro abriu direto, troca por ele).
  const irParaLogin = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('Login');
  };
  const voltarRef = useRef(null);
  voltarRef.current = () => {
    if (formEmail) { setError(''); setFormEmail(false); return true; }
    irParaLogin();
    return true;
  };
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      return voltarRef.current();
    });
    return () => sub.remove();
  }, [navigation]);

  // Tela de chegada dos anúncios: pergunta sobre cookies de medição uma vez.
  useEffect(() => { askConsent(); }, []);

  // Decrementa retryIn a cada segundo até zerar; cleanup garante que o timer
  // seja descartado ao desmontar OU assim que o countdown termina.
  useEffect(() => {
    if (retryIn <= 0) return undefined;
    const id = setInterval(() => {
      setRetryIn((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [retryIn]);

  // P2 quick-win: limpa erro ao digitar (evita feedback "preso" depois de corrigir)
  const onChangeEmail = (v) => { if (error) setError(''); setEmail(v); };
  const onChangePassword = (v) => { if (error) setError(''); setPassword(v); };

  const handleRegister = async () => {
    const limitMsg = rateLimit.checkLimit();
    if (limitMsg) { setError(limitMsg); return; }
    // P1/P2 audit: validação por campo (não "preencha tudo" genérico)
    const emailTrim = email.trim();
    if (!emailTrim && !password.trim()) {
      setError('Preencha e-mail e senha para continuar.');
      return;
    }
    if (!emailTrim) {
      setError('Informe seu e-mail.');
      return;
    }
    if (!password.trim()) {
      setError('Informe sua senha.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(emailTrim)) {
      setError('E-mail inválido. Verifique se está no formato nome@dominio.com');
      return;
    }
    // Política única em passwordPolicy.js (compartilhada com ResetPasswordScreen).
    const pol = validatePassword(password);
    if (!pol.ok) {
      setError(pol.error);
      return;
    }
    setError('');
    setLoading(true);
    try {
      await signUp(emailTrim.toLowerCase(), password);
      rateLimit.reset();
      setSuccess(true);
    } catch (err) {
      console.error('[RegisterScreen.handleRegister]', err);
      rateLimit.recordAttempt();
      // Se o backend devolveu rate-limit explícito, exibe countdown ao invés
      // do erro genérico — feedback mais preciso que mensagem mapeada.
      const seconds = parseRateLimitSeconds(err);
      if (seconds) {
        setRetryIn(seconds);
        setError('');
      } else {
        setError(mapAuthError(err, { context: 'signUp' }));
      }
    } finally {
      setLoading(false);
    }
  };

  // P1: botão fica desabilitado durante loading, rate-limit local OU countdown
  // de rate-limit retornado pelo backend (Supabase 429).
  const btnDisabled = loading || !!rateLimit.isLocked || retryIn > 0;

  // Continuar com Google — Supabase OAuth.
  // Em primeira vez, o Supabase cria a conta automaticamente (não precisa de
  // signUp separado). Em logins subsequentes, só autentica. Sempre o mesmo método.
  const handleGoogleSignup = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('[RegisterScreen.handleGoogleSignup]', err);
      setError(mapGoogleAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };
  const googleDisabled = googleLoading || loading;

  // Tela "Verifique seu email": a confirmação acontece em OUTRA aba (a que o
  // link do e-mail abre, já logada via detectSessionInUrl). O auth-js avisa
  // esta aba por BroadcastChannel → AuthContext seta `user` → o navigator troca
  // pro app sozinho. Fallback pra quando o aviso não chega (browser sem
  // BroadcastChannel, aba suspensa): relê a sessão do storage compartilhado a
  // cada 5 s, por no máximo 10 min. Quando aparecer, o AuthContext adota e a
  // navegação normal assume — esta tela desmonta.
  //
  // App instalado: o link do e-mail abre o SITE, cujo armazenamento não é o
  // deste app — a sessão nunca aparece aqui. Sem polling: a pessoa confirma
  // pelo link e volta para entrar.
  const confirmaForaDoApp = Platform.OS !== 'web';
  const [checkingSession, setCheckingSession] = useState(false);
  useEffect(() => {
    if (!success || confirmaForaDoApp) return undefined;
    let ticks = 0;
    let cancelled = false;
    const id = setInterval(async () => {
      ticks += 1;
      if (ticks > CONFIRM_POLL_MAX_TICKS) { clearInterval(id); return; }
      const s = await reloadSession();
      if (cancelled) return;
      if (s?.user) clearInterval(id);
    }, CONFIRM_POLL_INTERVAL_MS);
    return () => { cancelled = true; clearInterval(id); };
  }, [success, reloadSession, confirmaForaDoApp]);

  // "Já confirmei, entrar": mesma checagem, na hora. Com sessão, o navigator
  // assume; sem sessão (ainda não clicou no link), vai pro Login.
  const handleAlreadyConfirmed = async () => {
    if (confirmaForaDoApp) { irParaLogin(); return; }
    setCheckingSession(true);
    try {
      const s = await reloadSession();
      if (!s?.user) irParaLogin();
    } finally {
      setCheckingSession(false);
    }
  };

  if (success) {
    return (
      <View style={[styles.container, { paddingTop: topoSeguro }]}>
        <View style={styles.innerCenter}>
          <View style={styles.card}>
            <View style={styles.successIconCircle}>
              <Icon name="mail" size={28} color={colors.primary} />
            </View>
            <Text style={styles.cardTitle}>Verifique seu e-mail</Text>
            <Text style={styles.successText}>
              Enviamos um link para{' '}
              <Text style={{ fontFamily: fontFamily.semiBold, color: colors.text }}>{email}</Text>.
              {confirmaForaDoApp
                ? ' Confirme pelo link do e-mail e depois entre aqui.'
                : ' Clique nele e esta tela avança sozinha.'}
            </Text>
            <Text style={styles.successHint}>
              Não encontrou? Veja no spam e na aba Promoções. O link vale por 1 hora; se vencer, peça outro na tela de entrar.
            </Text>
            <TouchableOpacity
              style={[styles.primaryBtn, checkingSession && styles.primaryBtnDisabled]}
              onPress={handleAlreadyConfirmed}
              disabled={checkingSession}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityState={{ disabled: checkingSession }}
            >
              {checkingSession ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Text style={styles.primaryBtnText}>{confirmaForaDoApp ? 'Já confirmei, ir para entrar' : 'Já confirmei, entrar'}</Text>
                  <Icon name="arrow-right" size={18} color="#fff" style={{ marginLeft: 8 }} />
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  const termos = (
    <Text style={authStyles.termos}>
      Ao continuar, você aceita os{' '}
      <Text style={authStyles.termosLink} onPress={() => setShowTerms(true)} accessibilityRole="link">Termos de uso</Text>
      {' '}e a{' '}
      <Text style={authStyles.termosLink} onPress={() => setShowPrivacy(true)} accessibilityRole="link">Política de privacidade</Text>.
    </Text>
  );

  const erroBox = error ? (
    <View style={styles.errorBox}>
      <Icon name="alert-circle" size={14} color="#dc2626" style={{ marginRight: 6 }} />
      <Text style={styles.errorText}>{error}</Text>
    </View>
  ) : null;

  const botaoGoogle = (
    <TouchableOpacity
      style={[styles.googleBtn, googleDisabled && styles.googleBtnDisabled]}
      onPress={handleGoogleSignup}
      disabled={googleDisabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel="Continuar com Google"
      accessibilityState={{ disabled: googleDisabled }}
    >
      {googleLoading ? (
        <ActivityIndicator color="#3c4043" size="small" />
      ) : (
        <>
          <MaterialCommunityIcons name="google" size={18} color="#4285F4" style={{ marginRight: 10 }} />
          <Text style={styles.googleBtnText}>Continuar com Google</Text>
        </>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1 }}>
    <AuthTela rodape={<LinkAbaixo texto="Já tem conta?" link="Entrar" onPress={irParaLogin} />}>
      {!formEmail ? (
        // Criar conta limpa (17/12/2026): Google, "Criar com e-mail" e os termos.
        <View style={authStyles.card}>
          <Text style={authStyles.titulo}>Comece grátis</Text>
          <Text style={authStyles.subtitulo}>7 dias para testar tudo, sem compromisso.</Text>
          {erroBox}
          <View style={{ height: 24 }} />
          {botaoGoogle}
          <TouchableOpacity
            style={styles.emailBtn}
            onPress={() => { setError(''); setFormEmail(true); }}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Criar com e-mail"
          >
            <Icon name="mail" size={18} color={colors.primary} style={{ marginRight: 10 }} />
            <Text style={styles.emailBtnText}>Criar com e-mail</Text>
          </TouchableOpacity>
          {termos}
        </View>
      ) : (
        <View style={authStyles.card}>
          <View style={styles.tituloLinha}>
            <TouchableOpacity
              onPress={() => { setError(''); setFormEmail(false); }}
              style={styles.voltarBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Voltar"
            >
              <Icon name="arrow-left" size={22} color={colors.text} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={[authStyles.titulo, { textAlign: 'left' }]}>Crie sua conta</Text>
              <Text style={[authStyles.subtitulo, { textAlign: 'left', marginTop: 2 }]}>Leva 30 segundos.</Text>
            </View>
          </View>
          {erroBox}

          <Text style={authStyles.label}>E-mail</Text>
          <TextInput
            style={[styles.input, { minHeight: inputHeight, paddingVertical: isCompact ? 8 : 12 }]}
            value={email}
            onChangeText={onChangeEmail}
            placeholder="seu@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            placeholderTextColor={colors.placeholder}
          />

          {/* Gmail: uma linha dentro do quadro (antes uma caixa grande que
              empurrava os termos para fora do quadro). */}
          {ehContaGoogle(email) ? (
            <Text style={styles.gmailHintText}>
              Usa Gmail?{' '}
              <Text style={styles.gmailHintLink} onPress={googleDisabled ? undefined : handleGoogleSignup} accessibilityRole="link">Entre com o Google</Text>
              {' '}e pule a confirmação de e-mail.
            </Text>
          ) : null}

          <Text style={authStyles.label}>Senha</Text>
          <View style={[styles.passwordContainer, { minHeight: inputHeight }]}>
            <TextInput
              ref={passwordRef}
              style={[styles.passwordInput, { paddingVertical: isCompact ? 8 : 12 }]}
              value={password}
              onChangeText={onChangePassword}
              placeholder="Crie uma senha"
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="done"
              onSubmitEditing={handleRegister}
              placeholderTextColor={colors.placeholder}
            />
            <TouchableOpacity
              style={styles.eyeBtn}
              onPress={() => setShowPassword(!showPassword)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Esconder senha' : 'Mostrar senha'}
            >
              <Icon name={showPassword ? 'eye-off' : 'eye'} size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Checklist em tempo real — exatamente as regras que `validatePassword`
              exige, vindas da mesma fonte (passwordCriteria). */}
          {/* Passada final web 1.0.1 (print 082): a dica ficava no placeholder e
              cortava no celular ("8 ou mais, com letra e núm..."). Agora fica
              embaixo do campo, onde pode quebrar a linha. */}
          {!password ? (
            <Text style={[styles.criteriaText, styles.criteriaWrap, { color: colors.textSecondary }]}>
              {`Use ${MIN_PASSWORD_LENGTH} ou mais caracteres, com letra e número`}
            </Text>
          ) : null}
          {password ? (
            <View style={styles.criteriaWrap}>
              {passwordCriteria(password).map((c, i) => (
                <View key={i} style={styles.criteriaRow}>
                  <Icon name={c.ok ? 'check-circle' : 'circle'} size={12} color={c.ok ? colors.success : colors.disabled} />
                  <Text style={[styles.criteriaText, { color: c.ok ? colors.success : colors.textSecondary }]}>{c.label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.primaryBtn, { marginTop: 24, minHeight: Math.max(52, buttonHeight || 0), paddingVertical: isCompact ? spacing.sm : spacing.md }, btnDisabled && styles.primaryBtnDisabled]}
            onPress={handleRegister}
            disabled={btnDisabled}
            activeOpacity={0.8}
            accessibilityState={{ disabled: btnDisabled }}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.primaryBtnText}>Criar conta</Text>
                <Icon name="arrow-right" size={18} color="#fff" style={{ marginLeft: 8 }} />
              </View>
            )}
          </TouchableOpacity>

          {retryIn > 0 ? (
            <Text
              style={styles.retryHint}
              accessibilityLiveRegion="polite"
              accessibilityRole="text"
            >
              Aguarde {retryIn}s para tentar novamente
            </Text>
          ) : null}

          {termos}
        </View>
      )}
    </AuthTela>

      {/* Terms of Use Modal */}
      <Modal visible={showTerms} animationType="slide" transparent onRequestClose={() => setShowTerms(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Termos de uso</Text>
              <TouchableOpacity hitSlop={hitSlopPara(22)} onPress={() => setShowTerms(false)}>
                <Icon name="x" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {/* Tour v6 (017): a mesma Precí da tela Termos, na janela do cadastro. */}
              <PreciDica naJanela reacao="estudiosa" texto="Separei aqui o principal dos termos em poucas linhas, e a versão completa fica no botão." style={{ marginBottom: spacing.sm }} />
              {/* Mesmo resumo da tela Termos (fonte única: config/textosLegais). */}
              <ResumoLegal
                itens={RESUMO_TERMOS}
                rotuloBotao="Ler os termos completos"
                semBotao
              />
            </ScrollView>
            {/* Tour v6 (conf-mobile 003): a versão completa fica fixa embaixo,
                visível sem rolar; "Fechar" vira o botão secundário. */}
            <BotaoVersaoCompleta
              rotuloBotao="Ler os termos completos"
              a11yBotao="Ler os termos de uso completos"
              onAbrirCompleto={abrirTermosCompletos}
              rodape="A versão completa é a que vale."
              style={{ marginBottom: spacing.sm }}
            />
            <TouchableOpacity style={styles.modalCloseBtnSec} onPress={() => setShowTerms(false)} activeOpacity={0.8} accessibilityRole="button">
              <Text style={styles.modalCloseBtnSecText}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Privacy Policy Modal */}
      <Modal visible={showPrivacy} animationType="slide" transparent onRequestClose={() => setShowPrivacy(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Política de privacidade</Text>
              <TouchableOpacity hitSlop={hitSlopPara(22)} onPress={() => setShowPrivacy(false)}>
                <Icon name="x" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {/* Tour v6 (019): a mesma Precí da tela Privacidade. */}
              <PreciDica naJanela reacao="seguro" texto="Seus dados são seus, e aqui está o resumo de como eu cuido deles com carinho." style={{ marginBottom: spacing.sm }} />
              {/* Mesmo resumo da tela Privacidade (fonte única: config/textosLegais). */}
              <ResumoLegal
                itens={RESUMO_PRIVACIDADE}
                rotuloBotao="Ler a política completa"
                semBotao
              />
            </ScrollView>
            {/* Tour v6 (conf-mobile 003): a versão completa fica fixa embaixo,
                visível sem rolar; "Fechar" vira o botão secundário. */}
            <BotaoVersaoCompleta
              rotuloBotao="Ler a política completa"
              a11yBotao="Ler a política de privacidade completa"
              onAbrirCompleto={abrirPoliticaCompleta}
              rodape="A versão completa, com bases legais (LGPD), prazos e seus direitos, é a que vale."
              style={{ marginBottom: spacing.sm }}
            />
            <TouchableOpacity style={styles.modalCloseBtnSec} onPress={() => setShowPrivacy(false)} activeOpacity={0.8} accessibilityRole="button">
              <Text style={styles.modalCloseBtnSecText}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary },
  inner: {
    flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 32, maxWidth: 420, alignSelf: 'center', width: '100%',
  },
  innerCenter: {
    flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg,
    maxWidth: 420, alignSelf: 'center', width: '100%',
  },

  // Branding
  logoArea: { alignItems: 'center', marginBottom: 24 },
  logo: { width: 160, height: 36 },

  // Card
  card: { backgroundColor: '#fff', borderRadius: borderRadius.xl, padding: spacing.lg, paddingTop: 24 },
  // "Criar com e-mail" (mesmo tamanho do botão do Google)
  emailBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#dadce0', borderRadius: 8,
    paddingVertical: 12, paddingHorizontal: 16, minHeight: 52, marginTop: 12,
  },
  emailBtnText: { color: colors.primary, fontSize: 15, fontFamily: fontFamily.semiBold, fontWeight: '600' },
  tituloLinha: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  voltarBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 0 },
  gmailHintLink: { color: colors.primary, fontFamily: fontFamily.semiBold, textDecorationLine: 'underline' },
  cardTitle: { fontSize: 22, fontWeight: '700', fontFamily: fontFamily.bold, color: colors.text, textAlign: 'center' },
  cardSubtitle: {
    fontSize: 13, color: colors.textSecondary, textAlign: 'center',
    marginTop: 4, marginBottom: 16, fontFamily: fontFamily.regular,
  },

  // Labels & inputs
  label: { fontSize: 13, fontFamily: fontFamily.medium, color: colors.textSecondary, marginBottom: 6, marginTop: 14 },
  input: {
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, fontFamily: fontFamily.regular, color: colors.text, borderWidth: 1, borderColor: colors.border,
  },
  passwordContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.inputBg, borderRadius: borderRadius.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  passwordInput: {
    flex: 1, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, fontFamily: fontFamily.regular, color: colors.text,
  },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 12, justifyContent: 'center', alignItems: 'center' },

  // Dica de política de senha (visível antes de digitar)
  passwordHint: {
    fontSize: 12, color: colors.textSecondary, marginTop: 6,
    fontFamily: fontFamily.regular, lineHeight: 16,
  },
  // APP-03: checklist de critérios de senha
  criteriaWrap: { marginTop: 8, marginBottom: 4, gap: 4 },
  criteriaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  criteriaText: { fontSize: 12, fontFamily: fontFamily.medium },

  // Terms (now as notice text below button)
  termsNotice: {
    fontSize: 12, color: colors.disabled, textAlign: 'center',
    marginTop: 12, lineHeight: 16, fontFamily: fontFamily.regular,
  },
  termsLink: { color: colors.primaryMid, textDecorationLine: 'underline' },

  // Trust signals
  trustRow: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    marginTop: 16, gap: 16, flexWrap: 'wrap',
  },
  trustItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  trustText: { fontSize: 12, color: colors.textSecondary, fontFamily: fontFamily.regular },

  // Buttons
  primaryBtn: {
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: 14,
    alignItems: 'center', justifyContent: 'center', minHeight: 48,
    flexDirection: 'row',
  },
  // Audit P1: feedback visual de bot\u00e3o desabilitado durante rate-limit/loading
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '600', fontFamily: fontFamily.semiBold },
  // Texto do countdown durante rate-limit do backend (live region p/ a11y).
  retryHint: {
    fontSize: 13, color: colors.textSecondary, fontFamily: fontFamily.medium,
    textAlign: 'center', marginTop: 12,
  },
  registerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  registerText: { fontSize: 14, color: colors.textSecondary, fontFamily: fontFamily.regular },
  // Alvo de toque ≥ 44 dp (o texto sozinho tinha ~20 dp).
  registerLinkBtn: { paddingVertical: 12, paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' },
  registerLink: { fontSize: 14, color: colors.primary, fontWeight: '600', fontFamily: fontFamily.semiBold },

  // Error (audit P2: borda esquerda vermelha para acessibilidade daltonismo)
  errorBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fef2f2', padding: 10, borderRadius: borderRadius.sm,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
    marginBottom: 4, marginTop: 8,
  },
  errorText: { color: '#dc2626', fontSize: 13, fontFamily: fontFamily.regular, flex: 1 },

  // Success
  successIconCircle: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: '#f0fdf4',
    alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 16,
  },
  successText: {
    fontSize: 14, color: colors.textSecondary, textAlign: 'center',
    lineHeight: 21, marginBottom: 8, fontFamily: fontFamily.regular,
  },
  successHint: {
    fontSize: 12, color: colors.disabled, textAlign: 'center',
    marginBottom: 24, fontFamily: fontFamily.regular,
  },

  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: '#fff', borderRadius: borderRadius.xl, padding: spacing.lg, maxWidth: 500, width: '100%', maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700', fontFamily: fontFamily.bold, color: colors.text },
  modalScroll: { marginBottom: 12 },
  modalCloseBtn: { backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: 12, alignItems: 'center' },
  modalCloseBtnText: { color: '#fff', fontSize: 15, fontWeight: '600', fontFamily: fontFamily.semiBold },
  modalCloseBtnSec: { borderRadius: borderRadius.md, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  modalCloseBtnSecText: { color: colors.primary, fontSize: 15, fontWeight: '600', fontFamily: fontFamily.semiBold },

  // Botão "Continuar com Google" — pattern visual recomendado pelo Google
  // (fundo branco, borda cinza clara, texto cor #3c4043, ícone à esquerda).
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#dadce0',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 52,
  },
  googleBtnDisabled: { opacity: 0.5 },
  googleBtnText: {
    color: '#3c4043',
    fontSize: 15,
    fontWeight: '500',
    fontFamily: fontFamily.medium,
  },
  googleHelperText: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    fontFamily: fontFamily.regular,
    lineHeight: 16,
  },
  // "Prefiro cadastrar com e-mail e senha" (abre o formulário)
  formEmailLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    paddingVertical: 10,
  },
  formEmailLinkText: {
    fontSize: 14,
    color: colors.primary,
    fontFamily: fontFamily.semiBold,
    textDecorationLine: 'underline',
  },
  // Sugestão do Google quando o e-mail digitado é @gmail.com
  gmailHint: {
    marginTop: 10,
    padding: 12,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surfaceTint,
    borderWidth: 1,
    borderColor: colors.border,
  },
  gmailHintText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    marginTop: 8,
  },
  gmailHintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#dadce0',
    borderRadius: 8,
    paddingVertical: 10,
    marginTop: 10,
  },
  // Separador "ou" entre Google e form de email/senha
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 4,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
