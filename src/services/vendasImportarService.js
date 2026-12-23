/**
 * Importar vendas do mês no Ranking (rodada 6, H33): escolher o arquivo e ler.
 *
 *   escolherArquivoVendas() → { tipo, base64, mime, nome } | null (cancelou)
 *     Planilha CSV/XLSX, PDF ou imagem. Web: <input type=file>; celular:
 *     expo-document-picker + expo-file-system (já instalados).
 *     Lança Error com `codigo` 'arquivo' (formato/tamanho) ou 'xls' (Excel antigo).
 *   tirarFotoVendas(fonte) → foto das anotações (câmera ou galeria), via arquivoIA.
 *   lerVendas(arquivo) → { ok: true, linhas: [{ nome, quantidade }] } | { ok: false, error }
 *     CSV: lido aqui (sem IA). XLSX, PDF e foto: edge function `ler-vendas`.
 *
 * Nada é guardado: o arquivo só passa pela função e a pessoa revisa antes de
 * preencher as quantidades.
 */
import { escolherArquivo, chamarFuncaoIA, erroArquivo, LIMITE_BASE64, semPrefixoDataUrl, mimePelaAssinatura } from './arquivoIA';
import { lerCsvVendas, linhasDaIA, tipoArquivoVendas, base64ParaBytes, bytesParaTexto, MIME_XLSX } from '../utils/vendasImportar';

const ACCEPT_WEB = '.csv,.xlsx,.xls,.pdf,text/csv,application/pdf,image/*,' + MIME_XLSX;
const TIPOS_NATIVO = [
  'text/csv', 'text/comma-separated-values', 'text/plain', 'application/csv',
  MIME_XLSX, 'application/vnd.ms-excel', 'application/pdf', 'image/*', 'application/octet-stream',
];
// Excel BR às vezes manda CSV como application/vnd.ms-excel: a extensão decide.

function ehWeb() {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

/** { base64, nome, mime } → arquivo pronto para ler, ou erro claro. Puro. */
export function prepararArquivoVendas({ base64, nome, mime } = {}) {
  const b64 = semPrefixoDataUrl(base64 || '').replace(/\s+/g, '');
  if (!b64) throw erroArquivo('arquivo', 'Arquivo vazio');
  if (b64.length > LIMITE_BASE64) throw erroArquivo('arquivo', 'Arquivo grande demais');
  let tipo = tipoArquivoVendas(nome, mime);
  // Pela assinatura: PDF/imagem com extensão estranha; "PK" = xlsx.
  const ass = mimePelaAssinatura(b64);
  if (ass === 'application/pdf') tipo = 'pdf';
  else if (ass && ass.startsWith('image/')) tipo = 'imagem';
  else if (b64.startsWith('UEsDB')) tipo = 'xlsx';
  if (tipo === 'xls') throw erroArquivo('xls', 'Excel antigo');
  if (!tipo) throw erroArquivo('arquivo', 'Formato não aceito');
  const mimeFinal = tipo === 'pdf' ? 'application/pdf' : tipo === 'xlsx' ? MIME_XLSX : tipo === 'imagem' ? (ass || 'image/jpeg') : 'text/csv';
  return { tipo, base64: b64, mime: mimeFinal, nome: String(nome || '') };
}

function escolherNaWeb() {
  return new Promise((resolver, rejeitar) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ACCEPT_WEB;
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';
    let feito = false;
    const fim = (fn, v) => {
      if (feito) return;
      feito = true;
      try { input.remove(); } catch (_) { /* nada */ }
      fn(v);
    };
    input.addEventListener('cancel', () => fim(resolver, null));
    input.addEventListener('change', () => {
      const arq = input.files && input.files[0];
      if (!arq) { fim(resolver, null); return; }
      if (Number(arq.size) * 1.37 > LIMITE_BASE64) { fim(rejeitar, erroArquivo('arquivo', 'Arquivo grande demais')); return; }
      const leitor = new FileReader();
      leitor.onload = () => {
        try {
          fim(resolver, prepararArquivoVendas({ base64: String(leitor.result || ''), nome: arq.name, mime: arq.type }));
        } catch (e) { fim(rejeitar, e); }
      };
      leitor.onerror = () => fim(rejeitar, erroArquivo('arquivo', 'Não consegui ler o arquivo'));
      leitor.readAsDataURL(arq);
    });
    document.body.appendChild(input);
    input.click();
  });
}

async function escolherNoCelular() {
  const DocumentPicker = require('expo-document-picker'); // eslint-disable-line global-require
  const r = await DocumentPicker.getDocumentAsync({ type: TIPOS_NATIVO, copyToCacheDirectory: true, multiple: false });
  if (!r || r.canceled || !Array.isArray(r.assets) || !r.assets[0]) return null;
  const a = r.assets[0];
  if (Number(a.size) * 1.37 > LIMITE_BASE64) throw erroArquivo('arquivo', 'Arquivo grande demais');
  const { File } = require('expo-file-system'); // eslint-disable-line global-require
  let b64 = '';
  try {
    b64 = await new File(a.uri).base64();
  } catch (_) {
    throw erroArquivo('arquivo', 'Não consegui ler o arquivo');
  }
  return prepararArquivoVendas({ base64: b64, nome: a.name, mime: a.mimeType });
}

/** Planilha, PDF ou imagem. Na web, chame direto no toque do botão. */
export function escolherArquivoVendas() {
  return ehWeb() ? escolherNaWeb() : escolherNoCelular();
}

/** Foto das anotações (câmera ou galeria). */
export async function tirarFotoVendas(fonte = 'camera') {
  const r = await escolherArquivo({ aceitar: ['imagem'], fonte });
  return r ? { tipo: 'imagem', base64: r.base64, mime: r.mime, nome: r.nome } : null;
}

/**
 * Lê o arquivo escolhido. CSV no próprio app; o resto pela IA.
 * @returns {Promise<{ ok: true, linhas: Array<{nome, quantidade}>, pelaIA: boolean } | { ok: false, error: string, motivo?: string }>}
 */
export async function lerVendas(arquivo, deps = {}) {
  if (!arquivo) return { ok: false, error: 'arquivo' };
  if (arquivo.tipo === 'csv') {
    const { linhas, erro } = lerCsvVendas(bytesParaTexto(base64ParaBytes(arquivo.base64)));
    if (erro) return { ok: false, error: erro === 'vazio' ? 'vazio' : 'colunas' };
    return { ok: true, linhas, pelaIA: false };
  }
  const chamar = deps.chamarFuncaoIA || chamarFuncaoIA;
  const r = await chamar('ler-vendas', { arquivo: arquivo.base64, mime: arquivo.mime });
  if (!r || r.ok !== true) return { ok: false, error: (r && r.error) || 'erro', motivo: r && r.motivo };
  const linhas = linhasDaIA(r);
  if (!linhas.length) return { ok: false, error: 'vazio' };
  return { ok: true, linhas, pelaIA: true };
}

/** Mensagem curta para cada erro (mesma linguagem do cardápio e da nota). */
export function mensagemErroVendas(error, motivo) {
  if (error === 'xls') return 'Essa planilha está num formato antigo do Excel. Abra, salve de novo como “Pasta de Trabalho do Excel” e tente outra vez.';
  if (error === 'colunas') return 'Não achei as colunas de produto e quantidade nessa planilha. Confira se tem uma coluna com o nome do produto e outra com a quantidade vendida.';
  if (error === 'vazio') return 'Não encontrei vendas nesse arquivo. Confira se é o relatório do mês certo.';
  if (error === 'arquivo') return 'Não consegui abrir esse arquivo. Mande uma planilha do Excel, um PDF ou uma foto de até 4 MB.';
  if (error === 'limite') return 'Você já usou todas as leituras com IA de hoje. Amanhã libera de novo, ou digite as quantidades.';
  if (error === 'unauthorized') return motivo === 'confirmar_email'
    ? 'Confirme seu e-mail para usar a leitura com IA.'
    : 'Sua sessão expirou. Entre de novo para usar a leitura com IA.';
  if (error === 'permissao') return 'Sem acesso à câmera ou às fotos. Libere nas configurações do celular.';
  if (error === 'rede') return 'A leitura demorou demais. Confira a internet e tente de novo.';
  return 'Não consegui ler as vendas agora. Tente de novo em instantes.';
}
