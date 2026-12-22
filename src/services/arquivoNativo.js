/**
 * arquivoNativo — PDF e CSV no app instalado (Android/iOS).
 *
 * No navegador o PDF sai pelo diálogo de impressão (openPrintableHTML) e o CSV
 * por download (exportCsv). No app não existe nenhum dos dois: o HTML vira PDF
 * com o expo-print e o arquivo vai para a folha de compartilhar do sistema
 * (WhatsApp, e-mail, Drive, salvar em Arquivos...).
 *
 * Só chame com Platform.OS !== 'web'.
 */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { nomeArquivoSeguro } from '../utils/nomeArquivo';
import { comPrazoPdf, prepararHtmlPdfNativo } from '../utils/pdfNativo';

// A4 em pontos (72 por polegada).
const A4 = { width: 595, height: 842 };

/** Copia o arquivo temporário para um nome legível; se falhar, fica o original. */
function comNome(uriOrigem, nome) {
  try {
    const destino = new File(Paths.cache, nome);
    if (destino.exists) destino.delete();
    new File(uriOrigem).copy(destino);
    return destino.uri;
  } catch (_) {
    return uriOrigem;
  }
}

/**
 * Gera o PDF a partir do HTML e abre o compartilhar.
 * @returns {Promise<boolean>} true se o PDF foi gerado
 */
export async function compartilharPDF(html, nome = 'documento') {
  // Tour v5: o WebView do expo-print pode cair e a promessa não termina nunca.
  // Com prazo, quem chama recebe erro (code PDF_DEMOROU) e libera o botão. Se o
  // PDF ficar pronto depois do prazo, o resultado é descartado (nada de
  // compartilhar aparecendo do nada mais tarde).
  const { uri } = await comPrazoPdf(
    Print.printToFileAsync({ html: prepararHtmlPdfNativo(html), ...A4 }),
  );
  const arquivo = nomeArquivoSeguro(nome, 'pdf');
  const final = comNome(uri, arquivo);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(final, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: arquivo });
  } else {
    await Print.printAsync({ uri: final });
  }
  return true;
}

/**
 * Grava o texto do CSV num arquivo e abre o compartilhar.
 * @returns {Promise<boolean>}
 */
export async function compartilharCSV(nome, conteudo) {
  const arquivo = nomeArquivoSeguro(nome, 'csv');
  const file = new File(Paths.cache, arquivo);
  if (file.exists) file.delete();
  file.create();
  file.write(String(conteudo || ''));
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: arquivo });
  return true;
}
