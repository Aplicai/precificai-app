/**
 * ResetPasswordScreen — Sessão 28.9 (APP-01)
 *
 * Destino do link de reset enviado por email pelo Supabase:
 * `app.precificaiapp.com/reset-password?token_hash=…&type=recovery`.
 * src/services/authLinkHandler.js troca o token_hash por uma sessão de
 * recuperação (verifyOtp) — funciona em qualquer aparelho/navegador, sem
 * depender do verificador PKCE de quem pediu o e-mail. Links antigos
 * (`#access_token=…&type=recovery`) ainda são aceitos nesta rota até 2027-01.
 *
 * Esta tela verifica se há sessão ativa de recuperação e oferece o form
 * pra user definir a nova senha. Após sucesso, redireciona pra Login.
 */

import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Platform, ScrollView, KeyboardAvoidingView } from 'react-native';
import { COMPORTAMENTO_TECLADO } from '../components/TecladoNoModal';
import { useTopoSeguro, StatusBarDaTela } from '../components/TelaSemCabecalho';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../config/supabase';
import { useAuth } from '../contexts/AuthContext';
import { colors, spacing, fonts, fontFamily, borderRadius } from '../utils/theme';
import { MIN_PASSWORD_LENGTH, validatePassword, passwordCriteria } from '../utils/passwordPolicy';
import { mapAuthError } from '../utils/authErrors';
import { authLinkReady, getAuthLinkResult } from '../services/authLinkHandler';

// Sessão 28.68 (L-3): política unificada com RegisterScreen via
// `utils/passwordPolicy.js` — 8 chars + 1 letra + 1 número. Antes aceitava 6 chars.

export default function ResetPasswordScreen({ navigation }) {
  const { clearPasswordRecovery } = useAuth();
  const topoSeguro = useTopoSeguro();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [hasRecoverySession, setHasRecoverySession] = useState(null); // null = checking, true/false
  const [linkError, setLinkError] = useState('');

  useEffect(() => {
    // Espera o link da URL ser tratado (verifyOtp do token_hash) e só então
    // confere a sessão de recuperação.
    let cancelled = false;
    (async () => {
      try {
        try { await authLinkReady(); } catch {}
        const link = getAuthLinkResult();
        if (link && link.isRecovery && !link.ok) {
          if (!cancelled) { setLinkError(link.message || ''); setHasRecoverySession(false); }
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (!cancelled) setHasRecoverySession(!!data?.session);
      } catch {
        if (!cancelled) setHasRecoverySession(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function handleSubmit() {
    setError('');
    // Sessão 28.68 (L-3): política única — alinhada com RegisterScreen.
    const pol = validatePassword(password);
    if (!pol.ok) {
      setError(pol.error);
      return;
    }
    if (password !== confirm) {
      setError('As senhas não conferem. Digite a mesma senha nos dois campos.');
      return;
    }
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      setDone(true);
      setLoading(false);
      // Sai da sessão de recovery e volta pro login.
      //
      // A ordem antiga travava a tela: `clearPasswordRecovery()` rodava com o
      // `user` ainda preenchido (signOut lento ou pendurado), o guard
      // `isAuthRoutes = !user || passwordRecovery` virava falso, o AuthStack
      // desmontava e o `navigation.replace('Login')` não tinha mais pra onde
      // ir — o usuário ficava no "Senha redefinida!" para sempre.
      //
      // Agora: o signOut tem teto de tempo (não pode travar o fluxo) e, no web,
      // a saída é navegação dura, que independe do estado do navigator e ainda
      // garante bundle novo.
      setTimeout(async () => {
        try {
          await Promise.race([
            supabase.auth.signOut(),
            new Promise((r) => setTimeout(r, 2000)),
          ]);
        } catch {}
        try { clearPasswordRecovery && clearPasswordRecovery(); } catch {}
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
          window.location.replace('/login');
          return;
        }
        navigation.replace('Login');
      }, 1500);
    } catch (e) {
      setLoading(false);
      setError(mapAuthError(e, { context: 'reset' }));
    }
  }

  if (hasRecoverySession === null) {
    return (
      <View style={styles.center}>
        <StatusBarDaTela />
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.checkingText}>Verificando link de recuperação...</Text>
      </View>
    );
  }

  if (!hasRecoverySession) {
    return (
      <View style={styles.center}>
        <StatusBarDaTela />
        <View style={styles.errorIconCircle}>
          <Feather name="alert-circle" size={32} color={colors.error} />
        </View>
        <Text style={styles.errorTitle}>Link inválido ou expirado</Text>
        <Text style={styles.errorDesc}>
          {linkError || 'Este link de recuperação não é mais válido. Pode ter expirado ou já ter sido usado.'}
        </Text>
        <TouchableOpacity
          style={styles.btnPrimary}
          onPress={async () => {
            try { await supabase.auth.signOut(); } catch {}
            try { clearPasswordRecovery && clearPasswordRecovery(); } catch {}
            navigation.replace('ForgotPassword');
          }}
          activeOpacity={0.7}
        >
          <Text style={styles.btnPrimaryText}>Pedir novo link</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={async () => {
          try { await supabase.auth.signOut(); } catch {}
          try { clearPasswordRecovery && clearPasswordRecovery(); } catch {}
          navigation.replace('Login');
        }} style={{ marginTop: 12 }}>
          <Text style={styles.linkText}>Voltar para login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (done) {
    return (
      <View style={styles.center}>
        <StatusBarDaTela />
        <View style={styles.successIconCircle}>
          <Feather name="check" size={32} color="#fff" />
        </View>
        <Text style={styles.successTitle}>Senha redefinida!</Text>
        <Text style={styles.successDesc}>Levando você de volta pro login...</Text>
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={COMPORTAMENTO_TECLADO}>
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: spacing.md + topoSeguro }]} keyboardShouldPersistTaps="handled">
      <StatusBarDaTela />
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Feather name="lock" size={24} color={colors.primary} />
        </View>
        <Text style={styles.title}>Redefinir senha</Text>
        <Text style={styles.desc}>Crie uma nova senha pra sua conta. Use no mínimo {MIN_PASSWORD_LENGTH} caracteres, com pelo menos 1 letra e 1 número.</Text>

        <Text style={styles.label}>Nova senha</Text>
        <View style={styles.inputWrap}>
          <TextInput
            value={password}
            onChangeText={(v) => { setPassword(v); if (error) setError(''); }}
            secureTextEntry={!showPassword}
            style={styles.input}
            placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`}
            autoCapitalize="none"
          />
          <TouchableOpacity
            onPress={() => setShowPassword(!showPassword)}
            style={styles.eyeBtn}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
          >
            <Feather name={showPassword ? 'eye-off' : 'eye'} size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Sessão 28.68 (L-3): checklist de critérios em tempo real,
            consistente com o RegisterScreen. */}
        {password ? (
          <View style={styles.criteriaWrap}>
            {passwordCriteria(password).map((c, i) => (
              <View key={i} style={styles.criteriaRow}>
                <Feather name={c.ok ? 'check-circle' : 'circle'} size={12} color={c.ok ? colors.success : colors.disabled} />
                <Text style={[styles.criteriaText, { color: c.ok ? colors.success : colors.textSecondary, marginLeft: 6 }]}>{c.label}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.label}>Confirme a nova senha</Text>
        <TextInput
          value={confirm}
          onChangeText={(v) => { setConfirm(v); if (error) setError(''); }}
          secureTextEntry={!showPassword}
          style={styles.input}
          placeholder="Digite a senha novamente"
          autoCapitalize="none"
        />

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.btnPrimary, loading && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnPrimaryText}>Redefinir senha</Text>}
        </TouchableOpacity>

        <TouchableOpacity onPress={async () => {
          try { await supabase.auth.signOut(); } catch {}
          try { clearPasswordRecovery && clearPasswordRecovery(); } catch {}
          navigation.replace('Login');
        }} style={{ marginTop: 8, alignSelf: 'center', minHeight: 44, paddingVertical: 12, paddingHorizontal: 16, justifyContent: 'center' }} accessibilityRole="button">
          <Text style={styles.linkText}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: spacing.md, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: colors.background },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.lg, maxWidth: 420, width: '100%', alignSelf: 'center' },
  iconCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary + '12', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md, alignSelf: 'center' },
  title: { fontSize: fonts.title, fontFamily: fontFamily.bold, color: colors.text, textAlign: 'center', marginBottom: 6 },
  desc: { fontSize: fonts.small, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.lg, lineHeight: 18 },
  label: { fontSize: fonts.small, color: colors.textSecondary, fontFamily: fontFamily.semiBold, marginBottom: 6, marginTop: spacing.sm },
  inputWrap: { position: 'relative' },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.sm + 2, paddingVertical: 12, fontSize: fonts.regular, color: colors.text, backgroundColor: colors.surface, minHeight: 48 },
  eyeBtn: { position: 'absolute', right: 8, top: 12, padding: 6 },
  errorText: { fontSize: fonts.small, color: colors.error, marginTop: spacing.sm, textAlign: 'center' },
  btnPrimary: { backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md, minHeight: 48 },
  btnPrimaryText: { color: '#fff', fontFamily: fontFamily.bold, fontSize: fonts.regular },
  linkText: { color: colors.primary, fontSize: fonts.small, fontFamily: fontFamily.semiBold, textAlign: 'center' },
  errorIconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.error + '12', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  errorTitle: { fontSize: fonts.title, fontFamily: fontFamily.bold, color: colors.text, marginBottom: 6, textAlign: 'center' },
  errorDesc: { fontSize: fonts.small, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.lg, lineHeight: 18, maxWidth: 320 },
  successIconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  successTitle: { fontSize: fonts.title, fontFamily: fontFamily.bold, color: colors.text, marginBottom: 6 },
  successDesc: { fontSize: fonts.small, color: colors.textSecondary, textAlign: 'center' },
  checkingText: { marginTop: spacing.sm, color: colors.textSecondary, fontSize: fonts.small },
  // Sessão 28.68 (L-3): checklist de critérios de senha — match com RegisterScreen.
  criteriaWrap: { marginTop: 8, marginBottom: 4 },
  criteriaRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  criteriaText: { fontSize: fonts.small, fontFamily: fontFamily.semiBold },
});
