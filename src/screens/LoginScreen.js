import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Image, KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView } from 'react-native';
import { COMPORTAMENTO_TECLADO } from '../components/TecladoNoModal';
import { useTopoSeguro } from '../components/TelaSemCabecalho';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing, fontFamily, borderRadius } from '../utils/theme';
import { useAuth } from '../contexts/AuthContext';
import useListDensity from '../hooks/useListDensity';
import useRateLimit from '../hooks/useRateLimit';
import { mapAuthError, mapGoogleAuthError, classifyAuthError, AUTH_ERROR_KIND } from '../utils/authErrors';
import { parseRateLimitSeconds } from '../utils/parseRateLimit';
import { ehCelular } from '../utils/sessaoTimeout';

// Validação simples: nome@dominio.tld (subset de RFC 5322 suficiente para UX antes do backend).
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Timeout para sair de spinner infinito quando o backend trava (audit P2).
const LOGIN_TIMEOUT_MS = 30000;

export default function LoginScreen({ navigation }) {
  const { signIn, signInWithGoogle, setRememberMe, resendConfirmation } = useAuth();
  const topoSeguro = useTopoSeguro();
  // E-mail ainda não confirmado: guarda o endereço pra oferecer "Reenviar".
  const [naoConfirmado, setNaoConfirmado] = useState(null); // email | null
  const [reenvio, setReenvio] = useState({ estado: 'idle', espera: 0, erro: '' }); // idle | enviando | enviado

  const { isCompact, inputHeight, buttonHeight } = useListDensity();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // "Lembrar de mim": só no computador (24 h sem marcar, 30 dias marcado).
  // No celular a sessão já dura 30 dias (src/utils/sessaoTimeout.js).
  const [rememberMe, setRememberMeLocal] = useState(false);
  // App instalado: sessão já é de 30 dias, a opção não faz sentido.
  const mostrarLembrar = Platform.OS === 'web' && !(typeof window !== 'undefined' && ehCelular(window.navigator?.userAgent));
  // Countdown (segundos) para rate-limit retornado pelo Supabase.
  // Quando > 0, desabilita o botão e mostra "Aguarde Xs para tentar novamente".
  const [retryIn, setRetryIn] = useState(0);
  const rateLimit = useRateLimit();
  const passwordRef = useRef(null);

  // Decrementa retryIn a cada segundo até zerar; cleanup garante que o timer
  // seja descartado ao desmontar OU assim que o countdown termina.
  useEffect(() => {
    if (retryIn <= 0) return undefined;
    const id = setInterval(() => {
      setRetryIn((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [retryIn]);

  // P2 quick-win: limpa erro ao digitar (evita feedback "preso" quando usuário corrige)
  const onChangeEmail = (v) => { if (error) setError(''); setNaoConfirmado(null); setEmail(v); };

  // Espera entre reenvios: o Supabase recusa o mesmo e-mail em menos de 60 s.
  useEffect(() => {
    if (reenvio.espera <= 0) return undefined;
    const t = setTimeout(() => setReenvio((r) => ({ ...r, espera: r.espera - 1 })), 1000);
    return () => clearTimeout(t);
  }, [reenvio.espera]);

  const handleReenviar = async () => {
    if (!naoConfirmado || reenvio.estado === 'enviando' || reenvio.espera > 0) return;
    setReenvio({ estado: 'enviando', espera: 0, erro: '' });
    try {
      await resendConfirmation(naoConfirmado);
      setReenvio({ estado: 'enviado', espera: 60, erro: '' });
    } catch (err) {
      const seconds = parseRateLimitSeconds(err);
      setReenvio({
        estado: 'idle',
        espera: seconds || 0,
        erro: seconds ? '' : mapAuthError(err, { context: 'signIn' }),
      });
    }
  };
  const onChangePassword = (v) => { if (error) setError(''); setPassword(v); };

  const handleLogin = async () => {
    const limitMsg = rateLimit.checkLimit();
    if (limitMsg) { setError(limitMsg); return; }
    // P0: validação por campo + regex de email
    const emailTrim = email.trim();
    const passwordTrim = password.trim();
    if (!emailTrim && !passwordTrim) {
      setError('Informe email e senha para continuar.');
      return;
    }
    if (!emailTrim) {
      setError('Informe seu email.');
      return;
    }
    if (!passwordTrim) {
      setError('Informe sua senha.');
      return;
    }
    if (!EMAIL_RE.test(emailTrim)) {
      setError('Email inválido. Verifique se está no formato nome@dominio.com');
      return;
    }
    setError('');
    setLoading(true);
    // P2: timeout para evitar spinner infinito se backend não responder
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      setLoading(false);
      setError('Servidor demorou para responder. Verifique sua conexão e tente novamente.');
    }, LOGIN_TIMEOUT_MS);
    try {
      // M-2: persiste preferência ANTES do signIn — assim getEffectiveTimeout
      // já tem o valor correto na primeira checagem após o login.
      try { await setRememberMe?.(rememberMe); } catch (_) {}
      await signIn(emailTrim.toLowerCase(), password);
      if (timedOut) return;
      rateLimit.reset();
    } catch (err) {
      if (timedOut) return;
      console.error('[LoginScreen.handleLogin]', err);
      rateLimit.recordAttempt();
      // Se o backend devolveu rate-limit explícito, exibe countdown ao invés
      // do erro genérico — feedback mais preciso que mensagem mapeada.
      const seconds = parseRateLimitSeconds(err);
      if (seconds) {
        setRetryIn(seconds);
        setError('');
      } else {
        const classificado = classifyAuthError(err, { context: 'signIn' });
        setError(classificado.message);
        if (classificado.kind === AUTH_ERROR_KIND.UNCONFIRMED) {
          setNaoConfirmado(emailTrim.toLowerCase());
          setReenvio({ estado: 'idle', espera: 0, erro: '' });
        }
      }
    } finally {
      clearTimeout(timeoutId);
      if (!timedOut) setLoading(false);
    }
  };

  // P1: botão fica desabilitado durante loading, rate-limit local OU countdown
  // de rate-limit retornado pelo backend (Supabase 429).
  const btnDisabled = loading || !!rateLimit.isLocked || retryIn > 0;

  // Continuar com Google — fluxo OAuth via Supabase. Em sucesso, o browser
  // redireciona pra Google e volta pro site, onde onAuthStateChange propaga
  // a nova sessão. Falhas exibem no mesmo errorBox do form de email/senha.
  const handleGoogleLogin = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      // Em web, signInWithOAuth dispara redirect via window.location, então o
      // código abaixo geralmente nem chega a executar. Mantemos o reset por
      // segurança caso o SDK não consiga redirecionar (ex: popup bloqueado).
    } catch (err) {
      console.error('[LoginScreen.handleGoogleLogin]', err);
      setError(mapGoogleAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };
  const googleDisabled = googleLoading || loading;

  return (
    <KeyboardAvoidingView style={[styles.container, { paddingTop: topoSeguro }]} behavior={COMPORTAMENTO_TECLADO}>
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <View style={styles.logoArea}>
          <Image
            source={require('../../assets/images/logo-header-white.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.subtitle}>Precificação inteligente{'\n'}para seu negócio</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Entrar</Text>
          <Text style={styles.cardSubtitle}>Bom te ver de novo!</Text>

          {error ? (
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={14} color="#dc2626" style={{ marginRight: 6 }} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* E-mail não confirmado (link de 1 h expirado ou perdido): reenvia daqui mesmo. */}
          {naoConfirmado ? (
            <View style={styles.resendBox}>
              {reenvio.estado === 'enviado' ? (
                <Text style={styles.resendOk}>
                  Enviamos um novo link para {naoConfirmado}. Confira a caixa de entrada e o spam; ele vale por 1 hora.
                </Text>
              ) : null}
              {reenvio.erro ? <Text style={styles.errorText}>{reenvio.erro}</Text> : null}
              <TouchableOpacity
                style={[styles.resendBtn, (reenvio.estado === 'enviando' || reenvio.espera > 0) && { opacity: 0.6 }]}
                onPress={handleReenviar}
                disabled={reenvio.estado === 'enviando' || reenvio.espera > 0}
                accessibilityRole="button"
                accessibilityLabel="Reenviar e-mail de confirmação"
              >
                {reenvio.estado === 'enviando' ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <>
                    <Feather name="mail" size={15} color={colors.primary} />
                    <Text style={styles.resendBtnText}>
                      {reenvio.espera > 0 ? `Reenviar de novo em ${reenvio.espera}s` : 'Reenviar e-mail de confirmação'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Continuar com Google — fluxo OAuth via Supabase (somente web por enquanto). */}
          <TouchableOpacity
            style={[styles.googleBtn, googleDisabled && styles.googleBtnDisabled]}
            onPress={handleGoogleLogin}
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

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>ou</Text>
            <View style={styles.dividerLine} />
          </View>

          <Text style={styles.label}>Email</Text>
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

          <Text style={styles.label}>Senha</Text>
          <View style={[styles.passwordContainer, { minHeight: inputHeight }]}>
            <TextInput
              ref={passwordRef}
              style={[styles.passwordInput, { paddingVertical: isCompact ? 8 : 12 }]}
              value={password}
              onChangeText={onChangePassword}
              placeholder="Sua senha"
              secureTextEntry={!showPassword}
              autoComplete="password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={handleLogin}
              placeholderTextColor={colors.placeholder}
            />
            <TouchableOpacity
              style={styles.eyeBtn}
              onPress={() => setShowPassword(!showPassword)}
              activeOpacity={0.7}
            >
              <Feather name={showPassword ? 'eye-off' : 'eye'} size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {mostrarLembrar && <TouchableOpacity
            style={styles.rememberRow}
            onPress={() => setRememberMeLocal(v => !v)}
            activeOpacity={0.7}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: rememberMe }}
            accessibilityLabel="Lembrar de mim por 30 dias"
          >
            <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
              {rememberMe ? <Feather name="check" size={14} color="#fff" /> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rememberLabel}>Lembrar de mim por 30 dias</Text>
              <Text style={styles.rememberHint}>Só em computador que é seu</Text>
            </View>
          </TouchableOpacity>}

          <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')} style={styles.forgotBtn}>
            <Text style={styles.forgotText}>Esqueci minha senha</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.primaryBtn, { minHeight: buttonHeight, paddingVertical: isCompact ? spacing.sm : spacing.md }, btnDisabled && styles.primaryBtnDisabled]}
            onPress={handleLogin}
            disabled={btnDisabled}
            activeOpacity={0.7}
            accessibilityState={{ disabled: btnDisabled }}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.primaryBtnText}>Entrar</Text>
                <Feather name="arrow-right" size={18} color="#fff" style={{ marginLeft: 8 }} />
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

          <View style={styles.registerRow}>
            <Text style={styles.registerText}>Ainda não tem conta? </Text>
            <TouchableOpacity style={styles.registerLinkBtn} onPress={() => navigation.replace('Register')} accessibilityRole="link">
              <Text style={styles.registerLink}>Criar conta</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary, alignItems: 'center' },
  inner: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: 32, maxWidth: 420, width: '100%', alignSelf: 'center' },
  logoArea: { alignItems: 'center', marginBottom: 28 },
  logo: { width: 160, height: 36, marginBottom: 8 },
  subtitle: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontFamily: fontFamily.regular, textAlign: 'center', lineHeight: 19 },
  card: { backgroundColor: '#fff', borderRadius: borderRadius.xl, padding: spacing.lg, paddingTop: 24 },
  cardTitle: { fontSize: 22, fontWeight: '700', fontFamily: fontFamily.bold, color: colors.text, marginBottom: 4, textAlign: 'center' },
  cardSubtitle: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginBottom: 16, fontFamily: fontFamily.regular },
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
  eyeBtn: {
    paddingHorizontal: 12, paddingVertical: 12, justifyContent: 'center', alignItems: 'center',
  },
  // P1-15: Esqueci minha senha — alinhado à direita logo abaixo do campo de senha,
  // com mais destaque (semibold + sublinhado) para reduzir bounce de usuários
  // que esquecem a senha e não conseguem encontrar o link.
  // Sessão 28 — paddingVertical 4→12 (touch target 44pt ao invés de 21pt)
  // Sessão 28.9 — APP-02: link aumentado (era 13pt, ficou pequeno demais segundo feedback de teste)
  forgotBtn: { alignSelf: 'flex-end', marginTop: 4, marginBottom: 22, paddingVertical: 14, paddingHorizontal: 10, minHeight: 48, justifyContent: 'center' },
  // M-2: linha de "Lembrar de mim" — checkbox + texto principal + hint secundário
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 6,
  },
  checkbox: {
    width: 20, height: 20, borderRadius: 4,
    borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 10,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  rememberLabel: {
    fontSize: 14, color: colors.text, fontFamily: fontFamily.medium, fontWeight: '600',
  },
  rememberHint: {
    fontSize: 11, color: colors.textSecondary, fontFamily: fontFamily.regular, marginTop: 1,
  },
  forgotText: {
    fontSize: 15, color: colors.primary, fontFamily: fontFamily.semiBold,
    fontWeight: '700', textDecorationLine: 'underline',
  },
  primaryBtn: {
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: 14,
    alignItems: 'center', justifyContent: 'center', minHeight: 48,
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
  // Audit P2: borda esquerda vermelha para acessibilidade daltonismo
  errorBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fef2f2', padding: 10, borderRadius: borderRadius.sm,
    borderLeftWidth: 3, borderLeftColor: '#dc2626',
    marginBottom: 4,
  },
  errorText: { color: '#dc2626', fontSize: 13, fontFamily: fontFamily.regular, flex: 1 },
  resendBox: { marginTop: 6, marginBottom: 4, gap: 8 },
  resendOk: { color: colors.success || '#15803d', fontSize: 13, fontFamily: fontFamily.regular, lineHeight: 18 },
  resendBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.sm,
    paddingVertical: 10,
  },
  resendBtnText: { color: colors.primary, fontSize: 14, fontFamily: fontFamily.semiBold, fontWeight: '600' },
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
    minHeight: 48,
    marginTop: 8,
  },
  googleBtnDisabled: { opacity: 0.5 },
  googleBtnText: {
    color: '#3c4043',
    fontSize: 15,
    fontWeight: '500',
    fontFamily: fontFamily.medium,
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
