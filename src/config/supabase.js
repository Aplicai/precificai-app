import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { captureRecoveryIntent } from '../utils/recoveryFlag';
import { parseAuthLink } from '../utils/authLink';
import { startAuthLinkProcessing, registrarLinkInicialNativo } from '../services/authLinkHandler';
import { linkCriaSessaoNoApp, comPrazo } from '../utils/linkInicial';
import { criarFetchComPrazo } from '../utils/fetchComPrazo';

// ANTES de criar o client: o `detectSessionInUrl` consome e apaga o fragmento
// da URL durante `_initialize()`, e só avisa PASSWORD_RECOVERY num setTimeout
// posterior — que pode cair no vazio se o React ainda não assinou. Lendo aqui,
// a intenção fica registrada de forma síncrona e não depende do evento.
const isWebBrowser = Platform.OS === 'web' && typeof window !== 'undefined';
let authLinkNaUrl = null;
if (isWebBrowser) {
  captureRecoveryIntent(window);
  try { authLinkNaUrl = parseAuthLink(String(window.location.href)); } catch {}
}

const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl || process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = Constants.expoConfig?.extra?.supabaseAnonKey || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase URL and Anon Key must be set in environment variables.');
}

// AuthContext marca quando há alguém logado no app (ver leituraSemSessao).
let usuarioLogadoNoApp = false;
export function marcarUsuarioLogado(v) { usuarioLogadoNoApp = !!v; }

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    // PKCE em todas as plataformas (dez/2026). No fluxo implícito o auth-js
    // aceitava qualquer `#access_token=…&refresh_token=…` na URL e trocava a
    // sessão aberta pela do link (login CSRF); no app instalado os tokens
    // voltavam por um esquema `precificai://` que outro app pode registrar.
    // Com PKCE só volta um `code`, inútil sem o verificador guardado aqui.
    // Links de e-mail (redefinir senha, confirmar cadastro, trocar e-mail)
    // usam `token_hash` + verifyOtp e funcionam em qualquer aparelho — ver
    // src/utils/authLink.js e src/services/authLinkHandler.js.
    flowType: 'pkce',
  },
  // Tour 12 (H10a–H10j): prazo nas leituras (servidor fora não deixa tela
  // "carregando" para sempre) e falha de infra do auth vira erro de rede (o
  // auth-js não apaga a sessão por causa de um 5xx/HTML de proxy).
  global: { fetch: criarFetchComPrazo((...args) => fetch(...args), { anonKey: supabaseAnonKey, usuarioLogado: () => usuarioLogadoNoApp }) },
});

// Link de e-mail na URL (token_hash, legado de recuperação, erro): trata uma
// vez, depois do `_initialize()` do auth-js. No app instalado não há URL.
if (isWebBrowser) {
  startAuthLinkProcessing(supabase, window, authLinkNaUrl);
}

// Login de TESTE por link (só no APK interno "preview": a variável é
// inlinada no build e NÃO existe no perfil de produção/loja). Permite à
// equipe abrir `precificai://auth?token_hash=…&type=magiclink` no emulador
// e entrar numa conta de teste sem digitar senha. Na loja isso não existe,
// para não reabrir o login CSRF pelo esquema `precificai://` (ver acima).
if (Platform.OS !== 'web' && process.env.EXPO_PUBLIC_TEST_LINK_LOGIN === '1') {
  const Linking = require('expo-linking');
  const entrarPeloLink = (url) => {
    const link = parseAuthLink(String(url || ''));
    if (link.kind === 'otp' && link.type === 'magiclink') {
      supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: 'magiclink' }).catch(() => {});
    }
  };
  // Tour 20 (rodada 21): o link com que o app ABRIU é esperado antes de
  // mostrar a sessão guardada (senão a Home da conta anterior piscava).
  registrarLinkInicialNativo(comPrazo(
    Linking.getInitialURL()
      .then((url) => {
        if (!linkCriaSessaoNoApp(url)) return null;
        const link = parseAuthLink(String(url));
        return supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: 'magiclink' }).catch(() => null);
      })
      .catch(() => null),
  ));
  Linking.addEventListener('url', (e) => entrarPeloLink(e?.url));
}
