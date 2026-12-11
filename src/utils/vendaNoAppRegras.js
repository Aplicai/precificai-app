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

/** Regra por plataforma: só o navegador vende (por enquanto). */
export function podeVenderNaPlataforma(os) {
  return os === 'web';
}

/** Chamado uma vez por vendaNoApp.js (e pelos testes). */
export function definirVendaNoApp(valor) {
  _vende = !!valor;
}

/** true = pode mostrar preço, checkout e botões de assinar. */
export function vendeNoApp() {
  return _vende;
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
