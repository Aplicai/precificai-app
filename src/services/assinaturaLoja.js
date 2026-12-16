/**
 * assinaturaLoja — compra do Pro pela Google Play (RevenueCat).
 *
 * Esta é a versão do navegador (e dos testes em Node): no site a venda é pelo
 * Asaas (services/checkout.js), então aqui nada funciona. A versão de verdade
 * está em assinaturaLoja.native.js (o Metro escolhe pelo sufixo).
 */

export const ENTITLEMENT_PRO = 'pro';

/** Há compra pela loja nesta plataforma? (nunca no navegador) */
export function lojaConfigurada() {
  return false;
}

const SEM_LOJA = { ok: false, erro: 'A assinatura pela loja só existe no app instalado.' };

export async function buscarPlanosDaLoja() { return SEM_LOJA; }
export async function comprarNaLoja() { return SEM_LOJA; }
export async function restaurarCompras() { return SEM_LOJA; }
export async function abrirAssinaturasDaLoja() { return false; }
export async function sincronizarAssinaturaDaLoja() { return { ok: false }; }
