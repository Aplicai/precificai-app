/**
 * pdfNativo — proteções do PDF no app instalado (expo-print).
 *
 * Tour v5 (268/269/272): no Android o WebView do expo-print às vezes cai
 * ("chromium: Renderer process crash detected") e a promessa do
 * printToFileAsync NUNCA termina: o botão ficava em "Gerando PDF…" para
 * sempre. Duas defesas:
 *  1. comPrazoPdf: prazo (~25 s) que vira erro PDF_DEMOROU, para a tela liberar
 *     o botão e pedir uma nova tentativa (a 2ª costuma sair em poucos segundos).
 *  2. prepararHtmlPdfNativo: tira a fonte buscada na internet (@import / <link>
 *     do Google Fonts). No WebView ela segura a renderização (espera a rede) e
 *     pesa a memória; sem ela o PDF usa a fonte do sistema.
 * Puro (sem React Native) para rodar no `node --test`.
 */

export const PDF_DEMOROU = 'PDF_DEMOROU';
export const PRAZO_PDF_MS = 25000;

export function comPrazoPdf(promessa, ms = PRAZO_PDF_MS) {
  let timer;
  const prazo = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const e = new Error('O PDF demorou demais para ficar pronto.');
      e.code = PDF_DEMOROU;
      reject(e);
    }, ms);
  });
  return Promise.race([Promise.resolve(promessa), prazo]).finally(() => clearTimeout(timer));
}

export function prepararHtmlPdfNativo(html) {
  return String(html || '')
    .replace(/@import\s+url\(\s*['"]?https?:\/\/[^)]*\)\s*;?/gi, '')
    .replace(/<link\b[^>]*href=["']https?:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi, '');
}

export function mensagemErroPdf(e) {
  if (e && e.code === PDF_DEMOROU) {
    return 'O PDF demorou demais e não ficou pronto. Tente de novo: costuma sair em poucos segundos.';
  }
  return 'Não foi possível gerar o PDF. Tente de novo em instantes.';
}
