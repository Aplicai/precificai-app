import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Platform, ActivityIndicator, useWindowDimensions } from 'react-native';
import { AuthTela, AuthLogo, LinkAbaixo, authStyles } from '../components/AuthLayout';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Icon from '../components/Icon';
import { colors, spacing, fontFamily, borderRadius } from '../utils/theme';
import { useAuth } from '../contexts/AuthContext';
import useListDensity from '../hooks/useListDensity';
import useRateLimit from '../hooks/useRateLimit';
import { mapAuthError, mapGoogleAuthError, classifyAuthError, AUTH_ERROR_KIND } from '../utils/authErrors';
import { parseRateLimitSeconds } from '../utils/parseRateLimit';
import { ehCelular } from '../utils/sessaoTimeout';
import PreciReacao from '../components/preci/PreciReacao';
import { reacaoDe } from '../components/preci/reacoes';

// Validação simples: nome@dominio.tld (subset de RFC 5322 suficiente para UX antes do backend).
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Timeout para sair de spinner infinito quando o backend trava (audit P2).
const LOGIN_TIMEOUT_MS = 30000;
// Opção A do login (18/12/2026): campos com 44 de altura (alvo de toque mínimo).
const ALTURA_CAMPO = 44;

export default function LoginScreen({ navigation }) {
  const { signIn, signInWithGoogle, setRememberMe, resendConfirmation } = useAuth();
  // E-mail ainda não confirmado: guarda o endereço pra oferecer "Reenviar".
  const [naoConfirmado, setNaoConfirmado] = useState(null); // email | null
  const [reenvio, setReenvio] = useState({ estado: 'idle', espera: 0, erro: '' }); // idle | enviando | enviado

  const { isCompact, buttonHeight } = useListDensity();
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
      setError('Informe e-mail e senha para continuar.');
      return;
    }
    if (!emailTrim) {
      setError('Informe seu e-mail.');
      return;
    }
    if (!passwordTrim) {
      setError('Informe sua senha.');
      return;
    }
    if (!EMAIL_RE.test(emailTrim)) {
      setError('E-mail inválido. Verifique se está no formato nome@dominio.com');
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
  // Pedido do Erick (23/12/2026): a Precí sobe para o topo verde, no lugar da
  // logo, e a logo desce para o quadro, no lugar da Precí. Uma Precí só.
  const { width: larguraTela } = useWindowDimensions();
  const tamanhoPreciLogin = larguraTela >= 1024 ? 108 : 100;

  return (
    <AuthTela
      rodape={<LinkAbaixo texto="Ainda não tem conta?" link="Criar conta grátis" onPress={() => navigation.navigate('Register')} />}
      preci={<PreciReacao reacao={reacaoDe('login')} tamanho={tamanhoPreciLogin} fundoEscuro />}
      preciCompacta={<PreciReacao reacao={reacaoDe('login')} tamanho={40} fundoEscuro />}
    >
        {/* Tour v5 (#001): quadro mais enxuto; a logo em cima do título. */}
        <View style={[authStyles.card, styles.cardEnxuto]}>
          <AuthLogo />
          <Text style={[authStyles.titulo, styles.tituloEnxuto, { marginTop: 10 }]}>Que bom te ver!</Text>

          {error ? (
            <View style={styles.errorBox}>
              <Icon name="alert-circle" size={14} color="#dc2626" style={{ marginRight: 6 }} />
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
                    <Icon name="mail" size={15} color={colors.primary} />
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

          <Text style={[authStyles.label, styles.labelEnxuto]}>E-mail</Text>
          <TextInput
            style={[styles.input, { minHeight: ALTURA_CAMPO, paddingVertical: 9, fontSize: 14 }]}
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

          <Text style={[authStyles.label, styles.labelEnxuto]}>Senha</Text>
          <View style={[styles.passwordContainer, { minHeight: ALTURA_CAMPO }]}>
            <TextInput
              ref={passwordRef}
              style={[styles.passwordInput, { paddingVertical: 9, fontSize: 14 }]}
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
              <Icon name={showPassword ? 'eye-off' : 'eye'} size={20} color={colors.textSecondary} />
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
              {rememberMe ? <Icon name="check" size={14} color="#fff" /> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rememberLabel}>Lembrar de mim por 30 dias</Text>
              <Text style={styles.rememberHint}>Só em computador que é seu</Text>
            </View>
          </TouchableOpacity>}

          <TouchableOpacity onPress={() => { setError(''); navigation.navigate('ForgotPassword'); }} style={styles.forgotBtn}>
            <Text style={styles.forgotText}>Esqueci a senha</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.primaryBtn, { minHeight: Math.min(buttonHeight || 44, 46), paddingVertical: isCompact ? spacing.sm : 10 }, btnDisabled && styles.primaryBtnDisabled]}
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

        </View>
    </AuthTela>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary, alignItems: 'center' },
  // Tour v5 (#001): elementos um pouco menores (o quadro inteiro sobe).
  cardEnxuto: { paddingTop: 16, paddingBottom: 18 },
  tituloLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tituloEnxuto: { fontSize: 20, lineHeight: 26 },
  labelEnxuto: { fontSize: 13, marginTop: 12, marginBottom: 6 },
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
  forgotBtn: { alignSelf: 'flex-end', marginTop: 0, marginBottom: 6, paddingVertical: 10, paddingLeft: 10, minHeight: 44, justifyContent: 'center' },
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
    fontSize: 13, color: colors.primary, fontFamily: fontFamily.semiBold,
    fontWeight: '700', textDecorationLine: 'underline',
  },
  primaryBtn: {
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: 14,
    alignItems: 'center', justifyContent: 'center', minHeight: 48,
  },
  // Audit P1: feedback visual de bot\u00e3o desabilitado durante rate-limit/loading
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '600', fontFamily: fontFamily.semiBold },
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
    minHeight: 44,
    marginTop: 14,
  },
  googleBtnDisabled: { opacity: 0.5 },
  googleBtnText: {
    color: '#3c4043',
    fontSize: 14,
    fontWeight: '500',
    fontFamily: fontFamily.medium,
  },
  // Separador "ou" entre Google e form de email/senha
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 0,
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
