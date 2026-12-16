/**
 * vendaNoAppRegras — onde o app pode vender a assinatura (puro, testável).
 *
 * A Google Play (e a App Store) proíbem levar a pessoa para um pagamento fora
 * da loja. No navegador o checkout é o do Asaas; no app instalado (Android/iOS)
 * não pode haver preço, botão de assinar, link nem menção a pagar no site.
 * Até a compra pela loja existir (RevenueCat), o app nativo só informa.
 *
 * O valor vale para o processo inteiro: `vendaNoApp.js` define a partir do
 * Platform.OS ao carregar. Padrão = vende (web), para os testes e o navegador
 * continuarem exatamente como antes.
 */

let _vende = true;
let _canal = 'site';

/**
 * Canal de venda por plataforma (12/12/2026):
 *   'site' → navegador: checkout do Asaas, preços do plans.js, links do site.
 *   'loja' → Android com o RevenueCat configurado: compra pela Google Play,
 *            preço vindo da loja. Nada de Asaas, preço fixo ou link do site.
 *   null   → app instalado sem compra pela loja (iOS hoje): só informa.
 */
export function canalDaPlataforma(os, lojaPronta = false) {
  if (os === 'web') return 'site';
  if (os === 'android' && lojaPronta) return 'loja';
  return null;
}

/** Regra antiga (só o navegador vende pelo site). Mantida para os testes. */
export function podeVenderNaPlataforma(os) {
  return canalDaPlataforma(os) === 'site';
}

/** Chamado uma vez por vendaNoApp.js (e pelos testes). Aceita o canal ou um booleano (true = site). */
export function definirVendaNoApp(valor) {
  const canal = valor === 'site' || valor === 'loja' ? valor : (valor ? 'site' : null);
  _canal = canal;
  _vende = canal !== null;
}

/** true = há como assinar de dentro do app (site ou loja): botões "Assinar" abrem o UpgradeModal. */
export function vendeNoApp() {
  return _vende;
}

/** 'site' | 'loja' | null */
export function canalDeVenda() {
  return _canal;
}

/** true só no navegador: preço fixo, checkout do Asaas e links para o site. */
export function vendePeloSite() {
  return _canal === 'site';
}

/** true no Android com a compra pela Google Play ligada. */
export function vendePelaLoja() {
  return _canal === 'loja';
}

/** Escolhe o texto do navegador ou o texto neutro do app instalado. */
export function semVenda(textoWeb, textoApp) {
  return _vende ? textoWeb : textoApp;
}

export const AVISO_EM_BREVE = 'A assinatura pelo app chega em breve.';

/** Mensagem neutra do popup de recurso Pro no app instalado. */
export function mensagemRecursoSemVenda(planLabel = 'Pro') {
  return `Este recurso faz parte do plano ${planLabel}. ${AVISO_EM_BREVE}`;
}

export const MSG_SOMENTE_LEITURA_APP =
  'Sua conta está só para leitura. Você pode consultar tudo, mas não criar nem editar.';

/** "salvar plataformas" → "Salvar plataformas faz parte do plano Pro." (faixa de prévia no app). */
export function frasePrevia(acao, planLabel = 'Pro') {
  const a = String(acao || '').trim();
  if (!a) return `Editar faz parte do plano ${planLabel}.`;
  return `${a.charAt(0).toUpperCase()}${a.slice(1)} faz parte do plano ${planLabel}.`;
}
