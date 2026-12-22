/**
 * lojaRegras — regras puras da compra pela Google Play (RevenueCat), testáveis
 * em Node. Quem usa: services/assinaturaLoja.native.js e o UpgradeModal.
 */

// Códigos de PURCHASES_ERROR_CODE (react-native-purchases 11.x).
const ERRO = {
  CANCELADO: '1',
  LOJA: '2',
  NAO_PERMITIDO: '3',
  JA_COMPRADO: '6',
  REDE: '10',
  PENDENTE: '20',
};

/** Escolhe o pacote mensal e o anual da oferta atual (tipo do pacote ou id do produto). */
export function planosDaOferta(pacotes) {
  const lista = Array.isArray(pacotes) ? pacotes : [];
  const idProduto = (p) => String(p?.product?.identifier || p?.identifier || '').toLowerCase();
  const achar = (tipo, palavras) =>
    lista.find((p) => p?.packageType === tipo)
    || lista.find((p) => palavras.some((w) => idProduto(p).includes(w)))
    || null;
  const anualPac = achar('ANNUAL', ['anual', 'annual', 'year', 'ano']);
  const mensalPac = achar('MONTHLY', ['mensal', 'monthly', 'month', 'mes']);
  const info = (p) => (p && p.product ? {
    pacote: p,
    preco: String(p.product.priceString || ''),
    valor: Number(p.product.price) || 0,
    porMes: p.product.pricePerMonthString || null,
  } : null);
  const mensal = info(mensalPac);
  const anual = info(anualPac === mensalPac ? null : anualPac);
  return { mensal, anual, economiaPct: economiaDoAnual(mensal?.valor, anual?.valor) };
}

/**
 * Rodada 6 (H38): o preço como vantagem, com o valor REAL do plano por mês.
 * R$ 29,90 / 30 dias = R$ 1,00 → "Menos de R$ 1 por dia..." só se for < R$ 1
 * de verdade; senão diz o valor ("Cerca de R$ 1,50 por dia...").
 * @param {number} valorMensal - preço mensal em R$
 * @returns {string|null}
 */
export function fraseValorPorDia(valorMensal) {
  const m = Number(valorMensal);
  if (!(m > 0)) return null;
  const porDia = m / 30;
  if (porDia < 1) return 'Menos de R$ 1 por dia para nunca mais vender no prejuízo';
  const txt = (Math.round(porDia * 100) / 100).toFixed(2).replace('.', ',');
  return `Cerca de R$ ${txt} por dia para nunca mais vender no prejuízo`;
}

/** % que o anual economiza frente a 12 mensalidades (inteiro; null se não fizer sentido). */
export function economiaDoAnual(mensal, anual) {
  const m = Number(mensal);
  const a = Number(anual);
  if (!(m > 0) || !(a > 0)) return null;
  const pct = Math.round((1 - a / (m * 12)) * 100);
  return pct >= 1 && pct < 100 ? pct : null;
}

/** Traduz o erro da compra para a tela. */
export function lerErroDaLoja(e) {
  const code = e && e.code != null ? String(e.code) : '';
  if (e?.userCancelled || code === ERRO.CANCELADO) {
    return { cancelado: true, pendente: false, mensagem: '' };
  }
  if (code === ERRO.PENDENTE) {
    return {
      cancelado: false,
      pendente: true,
      mensagem: 'Pagamento em análise pela Google Play. Assim que ele for aprovado, o Pro é liberado sozinho.',
    };
  }
  const textos = {
    [ERRO.JA_COMPRADO]: 'Esta conta da Google Play já tem a assinatura. Toque em "Restaurar compras".',
    [ERRO.REDE]: 'Sem conexão com a Google Play. Confira a internet e tente de novo.',
    [ERRO.NAO_PERMITIDO]: 'A Google Play não permitiu a compra neste aparelho. Confira a conta e a forma de pagamento na Play Store.',
    [ERRO.LOJA]: 'A Google Play não respondeu. Tente de novo em instantes.',
  };
  return {
    cancelado: false,
    pendente: false,
    mensagem: textos[code] || 'Não foi possível concluir a assinatura. Tente de novo.',
  };
}

/**
 * Texto para quando os planos não carregam. Fora do app baixado da Play Store
 * (APK de teste, emulador sem conta Google) a Google Play não devolve oferta e o
 * erro vinha como "Não foi possível concluir a assinatura", sem a pessoa ter
 * tentado assinar.
 */
export function erroAoCarregarPlanos(e) {
  const code = e && e.code != null ? String(e.code) : '';
  if (code === ERRO.REDE) return 'Sem conexão com a Google Play. Confira a internet e tente de novo.';
  return 'A assinatura funciona no app baixado da Play Store. Se você instalou por lá, confira a internet e tente de novo.';
}

/** Página do app no Google Play (Android). iPhone: ainda não tem app. */
export const URL_APP_GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.precificaiapp.app';

/** Link da Play Store para a pessoa ver ou cancelar a assinatura. */
export function urlAssinaturasPlay(pacoteApp, produto = 'pro') {
  const base = 'https://play.google.com/store/account/subscriptions';
  if (!pacoteApp) return base;
  const sku = String(produto || '').split(':')[0];
  return `${base}?sku=${encodeURIComponent(sku)}&package=${encodeURIComponent(pacoteApp)}`;
}

/** A assinatura gravada no servidor veio de uma loja (Google Play / App Store)? */
export function assinaturaDaLoja(origem) {
  return origem === 'google_play' || origem === 'app_store';
}
