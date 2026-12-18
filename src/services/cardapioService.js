/**
 * Arquivo do cardápio (onboarding, "Tenho cardápio (foto ou PDF)").
 *
 * escolherCardapio({ fonte }) → { base64, mime, nome } | null
 *   - fonte 'camera' | 'galeria': foto (src/services/arquivoIA.escolherArquivo).
 *   - fonte 'pdf' no celular: expo-document-picker + expo-file-system (base64).
 *   - fonte 'arquivo' na web: a janela do navegador (foto ou PDF).
 *   - null = a pessoa cancelou.
 *   - PDF acima de ~4 MB lança Error com codigo 'pdf_grande' (a função
 *     ler-cardapio recusa corpo maior que 6 MB; base64 = 4/3 do arquivo).
 *   - Outros problemas: Error com codigo 'arquivo' | 'permissao' (igual ao arquivoIA).
 */
import { Platform } from 'react-native';
import { escolherArquivo, erroArquivo, LIMITE_BASE64, mimePelaAssinatura, semPrefixoDataUrl } from './arquivoIA';
import { pdfGrandeDemais } from '../utils/cardapio';

async function escolherPdfNoCelular() {
  // require tardio: só o app nativo carrega o seletor de documentos.
  const DocumentPicker = require('expo-document-picker'); // eslint-disable-line global-require
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (!r || r.canceled || !Array.isArray(r.assets) || !r.assets[0]) return null;
  const a = r.assets[0];
  if (pdfGrandeDemais(a.size)) throw erroArquivo('pdf_grande', 'PDF grande demais');
  const { File } = require('expo-file-system'); // eslint-disable-line global-require
  let b64 = '';
  try {
    b64 = semPrefixoDataUrl(await new File(a.uri).base64());
  } catch (_) {
    throw erroArquivo('arquivo', 'Não consegui ler o PDF');
  }
  if (!b64) throw erroArquivo('arquivo', 'PDF vazio');
  if (b64.length > LIMITE_BASE64) throw erroArquivo('pdf_grande', 'PDF grande demais');
  if (mimePelaAssinatura(b64) !== 'application/pdf') throw erroArquivo('arquivo', 'Não é PDF');
  return { base64: b64, mime: 'application/pdf', nome: a.name || 'cardapio.pdf' };
}

export async function escolherCardapio({ fonte } = {}) {
  if (Platform.OS !== 'web' && fonte === 'pdf') return escolherPdfNoCelular();
  try {
    return await escolherArquivo({ aceitar: Platform.OS === 'web' ? ['imagem', 'pdf'] : ['imagem'], fonte });
  } catch (e) {
    // Web: PDF acima do limite volta como 'arquivo' com a mensagem "grande demais".
    if (e?.codigo === 'arquivo' && /^Arquivo grande demais/.test(String(e?.message || ''))) throw erroArquivo('pdf_grande', e.message);
    throw e;
  }
}
