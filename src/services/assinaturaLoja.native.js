/**
 * assinaturaLoja (app instalado) — compra do Pro pela Google Play via RevenueCat.
 *
 * Só liga no Android com a chave pública do RevenueCat no build
 * (EXPO_PUBLIC_REVENUECAT_ANDROID_KEY, começa com "goog_"). Sem a chave — ou no
 * iOS, por enquanto — lojaConfigurada() é false e o app segue sem venda.
 *
 * Identidade: o app_user_id do RevenueCat é o id do usuário no Supabase. A
 * compra nunca é feita sem login (nada de usuário anônimo), assim o webhook
 * (supabase/functions/revenuecat-webhook) sabe de quem é a assinatura.
 *
 * Depois de comprar ou restaurar, pedimos ao servidor para conferir no
 * RevenueCat e gravar em `subscriptions` (o webhook também faz isso, mas pode
 * levar alguns segundos). O acesso continua vindo SÓ da tabela, nunca do
 * aparelho.
 */
import { Linking, Platform } from 'react-native';
import { supabase } from '../config/supabase';
import { planosDaOferta, lerErroDaLoja, urlAssinaturasPlay, erroAoCarregarPlanos } from '../utils/lojaRegras';

export const ENTITLEMENT_PRO = 'pro';

const CHAVE_ANDROID = String(process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY || '').trim();
const PACOTE_APP = 'com.precificaiapp.app';

// Abertura do app (22/12/2026): o SDK do RevenueCat (~1 MB) era carregado em
// toda abertura, mesmo sem ninguém abrir a tela de planos. Agora só entra na
// 1ª chamada que precisa dele.
let _purchases = null;
function purchases() {
  if (!_purchases) {
    const mod = require('react-native-purchases');
    _purchases = (mod && mod.default) || mod;
  }
  return _purchases;
}

let _configurada = false;
let _usuario = null;

/** Há compra pela loja nesta plataforma? */
export function lojaConfigurada() {
  return Platform.OS === 'android' && CHAVE_ANDROID.startsWith('goog_');
}

/** Configura (1x) e garante que o RevenueCat está no usuário logado. */
async function prepararLoja() {
  if (!lojaConfigurada()) return { ok: false, erro: 'A assinatura funciona no app baixado da Play Store.' };
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id || null;
  if (!uid) return { ok: false, erro: 'Entre na sua conta para assinar.' };
  try {
    if (!_configurada) {
      purchases().configure({ apiKey: CHAVE_ANDROID, appUserID: uid });
      _configurada = true;
      _usuario = uid;
    } else if (_usuario !== uid) {
      await purchases().logIn(uid);
      _usuario = uid;
    }
    return { ok: true, uid };
  } catch (e) {
    return { ok: false, erro: erroAoCarregarPlanos(e) };
  }
}

/** Planos à venda, com o preço que a Google Play mostra para esta pessoa. */
export async function buscarPlanosDaLoja() {
  const pronto = await prepararLoja();
  if (!pronto.ok) return pronto;
  try {
    const ofertas = await purchases().getOfferings();
    const planos = planosDaOferta(ofertas?.current?.availablePackages);
    if (!planos.mensal && !planos.anual) {
      return { ok: false, erro: erroAoCarregarPlanos(null) };
    }
    return { ok: true, ...planos };
  } catch (e) {
    return { ok: false, erro: erroAoCarregarPlanos(e) };
  }
}

/** Pede ao servidor para conferir a assinatura no RevenueCat e gravar. */
export async function sincronizarAssinaturaDaLoja() {
  try {
    const { data, error } = await supabase.functions.invoke('revenuecat-webhook', { body: { origem: 'app' } });
    if (error) return { ok: false };
    return { ok: !!data?.ok, ...data };
  } catch {
    return { ok: false };
  }
}

/**
 * Compra o pacote escolhido. Retorna:
 *   { ok: true, ativo }            — comprou (ativo = a loja já liberou o Pro)
 *   { ok: false, cancelado: true } — a pessoa fechou a tela da Google
 *   { ok: false, pendente: true, erro } — pagamento em análise
 *   { ok: false, erro }            — outro erro, com texto para a tela
 */
export async function comprarNaLoja(pacote) {
  const pronto = await prepararLoja();
  if (!pronto.ok) return pronto;
  if (!pacote) return { ok: false, erro: 'Escolha um plano.' };
  try {
    const { customerInfo } = await purchases().purchasePackage(pacote);
    const ativo = !!customerInfo?.entitlements?.active?.[ENTITLEMENT_PRO];
    await sincronizarAssinaturaDaLoja();
    return { ok: true, ativo };
  } catch (e) {
    const r = lerErroDaLoja(e);
    return { ok: false, cancelado: r.cancelado, pendente: r.pendente, erro: r.mensagem };
  }
}

/** Traz de volta uma assinatura já paga nesta conta da Google Play. */
export async function restaurarCompras() {
  const pronto = await prepararLoja();
  if (!pronto.ok) return pronto;
  try {
    const info = await purchases().restorePurchases();
    const ativo = !!info?.entitlements?.active?.[ENTITLEMENT_PRO];
    await sincronizarAssinaturaDaLoja();
    return { ok: true, ativo };
  } catch (e) {
    return { ok: false, erro: lerErroDaLoja(e).mensagem };
  }
}

/** Abre a tela de assinaturas da Play Store (ver, trocar ou cancelar). */
export async function abrirAssinaturasDaLoja() {
  try {
    await Linking.openURL(urlAssinaturasPlay(PACOTE_APP, ENTITLEMENT_PRO));
    return true;
  } catch {
    return false;
  }
}

// Saiu da conta: o RevenueCat volta a um usuário anônimo (e a próxima compra
// exige login de novo, em prepararLoja).
try {
  supabase.auth.onAuthStateChange((event) => {
    if (event !== 'SIGNED_OUT' || !_configurada || !_usuario) return;
    _usuario = null;
    purchases().logOut().catch(() => {});
  });
} catch {
  // sem auth (testes): nada a fazer
}
