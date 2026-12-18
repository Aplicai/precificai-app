/**
 * arquivoIA: escolher um arquivo (foto, PDF, XML) e mandar para uma edge
 * function de IA (contrato docs/ia-importar/contrato.md).
 *
 * Usado pelo cardápio (EntradaScreen, frente B) e pela nota fiscal
 * (ImportarNotaScreen, frente C).
 *
 * escolherArquivo({ aceitar, fonte }) → { base64, mime, nome } | null
 *   - null = a pessoa cancelou.
 *   - Problema com o arquivo LANÇA um Error com `codigo`:
 *       'arquivo'   = formato não aceito, arquivo grande demais ou ilegível;
 *       'permissao' = sem acesso à câmera ou à galeria (celular).
 *   - Web: <input type=file> criado na hora. Imagens passam por um canvas
 *     (lado máx. 2000 px, JPEG 0,8), o que também tira os dados EXIF (GPS).
 *     IMPORTANTE: chame direto no toque do botão (o navegador só abre a janela
 *     de arquivo com um gesto da pessoa). Nada de await antes.
 *   - Celular: expo-image-picker (câmera ou galeria, quality 0,7, base64).
 *     fonte 'arquivo' no celular (F05/F06): expo-document-picker + expo-file-system.
 *     PDF e XML vão com os bytes exatos em base64, igual ao <input> da web
 *     (o servidor decodifica o XML pelo `encoding` declarado).
 *
 * chamarFuncaoIA(nome, { arquivo, mime }) → JSON da função, sempre com `ok`.
 *   Erros normalizados: { ok: false, error: 'unauthorized'|'arquivo'|'limite'|'ia'|'erro'|'rede', motivo? }.
 *   `motivo` vem da função quando ela manda (ex.: 'confirmar_email' no 401 de
 *   e-mail não confirmado).
 *   Nunca lança. Prazo de 45 s (passou disso = 'rede').
 *
 * Sem dependência nova. Sem import de react-native no topo (o módulo roda
 * nos testes em Node).
 */
import { supabase } from '../config/supabase';

/** Tamanho máximo do base64 (igual ao MAX_BASE64 das funções ler-cardapio/ler-nota). */
export const LIMITE_BASE64 = 5500000;
export const PRAZO_FUNCAO_MS = 45000;
const LADO_MAX = 2000;
const QUALIDADE_JPEG = 0.8;
const QUALIDADE_NATIVO = 0.7;
// Arquivo bruto acima disso nem é lido (foto de 40 MB travaria o navegador).
const LIMITE_BRUTO_IMAGEM = 30 * 1024 * 1024;

export const ERROS_IA = ['unauthorized', 'arquivo', 'limite', 'ia', 'erro', 'rede'];

const MIMES = {
  imagem: ['image/jpeg', 'image/png', 'image/webp'],
  pdf: ['application/pdf'],
  xml: ['application/xml', 'text/xml'],
};

const ACCEPT_WEB = {
  imagem: 'image/*',
  pdf: 'application/pdf,.pdf',
  xml: '.xml,application/xml,text/xml',
};

/** Error com `codigo` ('arquivo' | 'permissao'). */
export function erroArquivo(codigo, mensagem) {
  const e = new Error(mensagem || codigo);
  e.codigo = codigo;
  return e;
}

function ehWeb() {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

/** `accept` do <input type=file> para a lista `aceitar`. */
export function acceptWeb(aceitar) {
  const lista = Array.isArray(aceitar) && aceitar.length ? aceitar : ['imagem'];
  return lista.map((t) => ACCEPT_WEB[t]).filter(Boolean).join(',');
}

/** Mime pelo tipo informado e, se vier vazio, pela extensão do nome. */
export function mimeDoArquivo(nome, tipo) {
  let t = String(tipo || '').trim().toLowerCase();
  if (t === 'image/jpg' || t === 'image/pjpeg') t = 'image/jpeg';
  // Tipo vazio ou genérico (Windows/Android às vezes mandam assim): vale a extensão.
  if (t && t !== 'application/octet-stream') return t;
  const ext = String(nome || '').toLowerCase().split('.').pop();
  return {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    heic: 'image/heic', heif: 'image/heif', gif: 'image/gif',
    pdf: 'application/pdf', xml: 'application/xml',
  }[ext] || '';
}

/** 'imagem' | 'pdf' | 'xml' | null, conforme o mime e o que foi aceito. */
export function tipoAceito(mime, aceitar) {
  const m = String(mime || '').toLowerCase();
  const lista = Array.isArray(aceitar) && aceitar.length ? aceitar : ['imagem'];
  if (lista.includes('imagem') && m.startsWith('image/')) return 'imagem';
  if (lista.includes('pdf') && MIMES.pdf.includes(m)) return 'pdf';
  if (lista.includes('xml') && MIMES.xml.includes(m)) return 'xml';
  return null;
}

/** Mime pelo começo do base64 (o servidor confere a assinatura do arquivo). */
export function mimePelaAssinatura(b64) {
  const s = String(b64 || '');
  if (s.startsWith('/9j/')) return 'image/jpeg';
  if (s.startsWith('iVBORw0KGgo')) return 'image/png';
  if (s.startsWith('UklGR')) return 'image/webp';
  if (s.startsWith('JVBER')) return 'application/pdf';
  return null;
}

/** Tira o prefixo "data:...;base64," de um data URL. */
export function semPrefixoDataUrl(s) {
  return String(s || '').replace(/^data:[^,]*,/, '');
}

// ── Web ────────────────────────────────────────────────────────────────

function lerComoDataUrl(arquivo) {
  return new Promise((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result || ''));
    leitor.onerror = () => falha(erroArquivo('arquivo', 'Não consegui ler o arquivo'));
    leitor.readAsDataURL(arquivo);
  });
}

function carregarImagem(url) {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => falha(erroArquivo('arquivo', 'Imagem ilegível'));
    img.src = url;
  });
}

/** Imagem → JPEG pelo canvas (lado máx. 2000 px). → base64 sem prefixo. */
async function comprimirNoCanvas(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await carregarImagem(url);
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!(w0 > 0 && h0 > 0)) throw erroArquivo('arquivo', 'Imagem vazia');
    const escala = Math.min(1, LADO_MAX / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * escala));
    const h = Math.max(1, Math.round(h0 * escala));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw erroArquivo('arquivo', 'Sem canvas');
    // PNG com fundo transparente: fundo branco (senão vira preto no JPEG).
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', QUALIDADE_JPEG);
    const b64 = semPrefixoDataUrl(dataUrl);
    if (!b64 || mimePelaAssinatura(b64) !== 'image/jpeg') throw erroArquivo('arquivo', 'Falha ao comprimir');
    return b64;
  } finally {
    try { URL.revokeObjectURL(url); } catch (_) { /* nada */ }
  }
}

async function prepararArquivoWeb(arquivo, aceitar) {
  const nome = String(arquivo?.name || 'arquivo');
  const mime = mimeDoArquivo(nome, arquivo?.type);
  const tipo = tipoAceito(mime, aceitar);
  if (!tipo) throw erroArquivo('arquivo', 'Formato não aceito');

  if (tipo === 'imagem') {
    if (Number(arquivo.size) > LIMITE_BRUTO_IMAGEM) throw erroArquivo('arquivo', 'Imagem grande demais');
    let b64 = null;
    try {
      b64 = await comprimirNoCanvas(arquivo);
    } catch (_) {
      // Navegador não abre esse formato no canvas: manda como veio, se o servidor aceita.
      if (MIMES.imagem.includes(mime)) b64 = semPrefixoDataUrl(await lerComoDataUrl(arquivo));
    }
    if (!b64) throw erroArquivo('arquivo', 'Imagem ilegível');
    if (b64.length > LIMITE_BASE64) throw erroArquivo('arquivo', 'Arquivo grande demais');
    return { base64: b64, mime: mimePelaAssinatura(b64) || 'image/jpeg', nome };
  }

  // PDF / XML: vai como está.
  if (Number(arquivo.size) * 1.37 > LIMITE_BASE64) throw erroArquivo('arquivo', 'Arquivo grande demais');
  const b64 = semPrefixoDataUrl(await lerComoDataUrl(arquivo));
  if (!b64) throw erroArquivo('arquivo', 'Arquivo vazio');
  if (b64.length > LIMITE_BASE64) throw erroArquivo('arquivo', 'Arquivo grande demais');
  return { base64: b64, mime: tipo === 'pdf' ? 'application/pdf' : (mime === 'text/xml' ? 'text/xml' : 'application/xml'), nome };
}

/**
 * Abre a janela de arquivo do navegador. Cria e clica no <input> de forma
 * síncrona (o navegador exige o gesto da pessoa).
 */
function escolherNaWeb(aceitar) {
  return new Promise((resolver, rejeitar) => {
    let feito = false;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = acceptWeb(aceitar);
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';
    let timerFoco = null;
    const limpar = () => {
      clearTimeout(timerFoco);
      window.removeEventListener('focus', aoVoltarFoco);
      window.removeEventListener('blur', aoSairFoco);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
      input.removeEventListener('cancel', aoCancelar);
      input.removeEventListener('change', aoMudar);
      try { input.remove(); } catch (_) { /* nada */ }
    };
    const terminar = (fn, v) => {
      if (feito) return;
      feito = true;
      limpar();
      fn(v);
    };
    let lendo = false;
    function aoCancelar() { if (!lendo) terminar(resolver, null); }
    function aoVoltarFoco() {
      // Reforço do 'cancel' (navegador sem o evento ou que não dispara): a
      // janela fechou e nenhum arquivo chegou = cancelou.
      // No Chrome do Android a janela recebe foco por um instante entre o
      // pedido de permissão da câmera e o seletor de arquivos. Por isso só
      // conta como cancelado se, passado o prazo, a página ainda estiver
      // visível e com foco (o seletor aberto esconde a página e zera o prazo).
      clearTimeout(timerFoco);
      timerFoco = setTimeout(() => {
        const visivel = typeof document.visibilityState !== 'string' || document.visibilityState === 'visible';
        const comFoco = typeof document.hasFocus !== 'function' || document.hasFocus();
        if (!feito && !lendo && visivel && comFoco && !(input.files && input.files.length)) terminar(resolver, null);
      }, 3000);
    }
    function aoSairFoco() { clearTimeout(timerFoco); }
    function aoMudarVisibilidade() { if (document.visibilityState === 'hidden') clearTimeout(timerFoco); }
    function aoMudar() {
      const arquivo = input.files && input.files[0];
      if (!arquivo) { terminar(resolver, null); return; }
      lendo = true;
      prepararArquivoWeb(arquivo, aceitar)
        .then((r) => terminar(resolver, r))
        .catch((e) => terminar(rejeitar, e && e.codigo ? e : erroArquivo('arquivo', e?.message)));
    }
    input.addEventListener('change', aoMudar);
    input.addEventListener('cancel', aoCancelar);
    window.addEventListener('focus', aoVoltarFoco);
    window.addEventListener('blur', aoSairFoco);
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    document.body.appendChild(input);
    input.click();
  });
}

// ── Celular ────────────────────────────────────────────────────────────

/** Tipos do seletor de documentos do Android/iOS para a lista `aceitar` (sem imagem). */
export function tiposDocumentoNativo(aceitar) {
  const lista = Array.isArray(aceitar) ? aceitar : [];
  const tipos = [];
  if (lista.includes('pdf')) tipos.push('application/pdf');
  // XML baixado no celular às vezes chega como text/plain ou octet-stream (o
  // Android não conhece a extensão): entra também, e a assinatura decide.
  if (lista.includes('xml')) tipos.push('text/xml', 'application/xml', 'text/plain', 'application/octet-stream');
  return tipos;
}

/** Os primeiros bytes de um base64 viram texto (latin1), para conferir a assinatura. */
function inicioDoBase64(b64, bytes = 600) {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const s = String(b64 || '').replace(/[^A-Za-z0-9+/]/g, '').slice(0, Math.ceil(bytes / 3) * 4);
  let out = '';
  for (let i = 0; i + 1 < s.length; i += 4) {
    const c = [0, 1, 2, 3].map((k) => (i + k < s.length ? alfabeto.indexOf(s[i + k]) : -1));
    const n = (c[0] << 18) | (c[1] << 12) | (Math.max(c[2], 0) << 6) | Math.max(c[3], 0);
    out += String.fromCharCode((n >> 16) & 255);
    if (c[2] >= 0) out += String.fromCharCode((n >> 8) & 255);
    if (c[3] >= 0) out += String.fromCharCode(n & 255);
  }
  return out;
}

/** O base64 é de um XML (começa com "<", depois de BOM e espaços)? */
export function pareceXmlBase64(b64) {
  const ini = inicioDoBase64(b64).replace(/^\xEF\xBB\xBF/, '').replace(/^\uFEFF/, '').trimStart();
  return ini.startsWith('<');
}

/**
 * Documento escolhido no celular → { base64, mime, nome }. Puro (testável):
 * decide PDF × XML pela assinatura do conteúdo, não pelo mime do Android.
 * Lança erroArquivo('arquivo') quando não é PDF nem XML aceito, ou é grande demais.
 */
export function prepararDocumentoNativo({ base64, nome, aceitar } = {}) {
  const lista = Array.isArray(aceitar) ? aceitar : [];
  const b64 = semPrefixoDataUrl(base64 || '').replace(/\s+/g, '');
  if (!b64) throw erroArquivo('arquivo', 'Arquivo vazio');
  if (b64.length > LIMITE_BASE64) throw erroArquivo('arquivo', 'Arquivo grande demais');
  const n = String(nome || '').trim();
  if (lista.includes('pdf') && mimePelaAssinatura(b64) === 'application/pdf') {
    return { base64: b64, mime: 'application/pdf', nome: n || 'nota.pdf' };
  }
  if (lista.includes('xml') && pareceXmlBase64(b64)) {
    return { base64: b64, mime: 'application/xml', nome: n || 'nota.xml' };
  }
  throw erroArquivo('arquivo', 'Formato não aceito');
}

/**
 * Seletor de documentos do celular (PDF/XML). `deps` só nos testes.
 * @returns {Promise<{ base64: string, mime: string, nome: string } | null>}
 */
export async function escolherDocumentoNoCelular(aceitar, deps = {}) {
  // require tardio: só o app nativo carrega o seletor e o leitor de arquivos.
  const DocumentPicker = deps.DocumentPicker || require('expo-document-picker'); // eslint-disable-line global-require
  const tipos = tiposDocumentoNativo(aceitar);
  if (!tipos.length) throw erroArquivo('arquivo', 'Formato não aceito no celular');
  const r = await DocumentPicker.getDocumentAsync({ type: tipos, copyToCacheDirectory: true, multiple: false });
  if (!r || r.canceled || !Array.isArray(r.assets) || !r.assets[0]) return null;
  const a = r.assets[0];
  if (Number(a.size) * 1.37 > LIMITE_BASE64) throw erroArquivo('arquivo', 'Arquivo grande demais');
  const File = deps.File || require('expo-file-system').File; // eslint-disable-line global-require
  let b64 = '';
  try {
    b64 = await new File(a.uri).base64();
  } catch (_) {
    throw erroArquivo('arquivo', 'Não consegui ler o arquivo');
  }
  return prepararDocumentoNativo({ base64: b64, nome: a.name, aceitar });
}

async function escolherNoCelular(aceitar, fonte) {
  const lista = Array.isArray(aceitar) && aceitar.length ? aceitar : ['imagem'];
  // F05/F06: "Escolher arquivo (PDF ou XML)" abre o seletor de documentos.
  if (fonte === 'arquivo') return escolherDocumentoNoCelular(lista);
  if (!lista.includes('imagem')) throw erroArquivo('arquivo', 'Formato não aceito no celular');
  // require tardio: o módulo também roda na web e nos testes em Node.
  const ImagePicker = require('expo-image-picker'); // eslint-disable-line global-require
  const camera = fonte === 'camera';
  const perm = camera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm || !perm.granted) throw erroArquivo('permissao', camera ? 'camera' : 'galeria');
  const opcoes = { mediaTypes: ['images'], quality: 1, base64: false, allowsEditing: false, exif: false };
  const r = camera ? await ImagePicker.launchCameraAsync(opcoes) : await ImagePicker.launchImageLibraryAsync(opcoes);
  if (!r || r.canceled || !Array.isArray(r.assets) || !r.assets[0]) return null;
  const a = r.assets[0];
  // Foto de celular (12 MP ou mais) passaria do limite: reduz o lado maior
  // para LADO_MAX e recomprime em JPEG antes de enviar (também tira o EXIF/GPS).
  const ImageManipulator = require('expo-image-manipulator'); // eslint-disable-line global-require
  const largura = Number(a.width) || 0;
  const altura = Number(a.height) || 0;
  const acoes = Math.max(largura, altura) > LADO_MAX
    ? [{ resize: largura >= altura ? { width: LADO_MAX } : { height: LADO_MAX } }]
    : [];
  const reduzida = await ImageManipulator.manipulateAsync(a.uri, acoes, {
    compress: QUALIDADE_NATIVO, format: ImageManipulator.SaveFormat.JPEG, base64: true,
  });
  const b64 = semPrefixoDataUrl((reduzida && reduzida.base64) || '');
  if (!b64) throw erroArquivo('arquivo', 'Imagem sem dados');
  if (b64.length > LIMITE_BASE64) throw erroArquivo('arquivo', 'Imagem grande demais');
  const mime = mimePelaAssinatura(b64) || 'image/jpeg';
  if (!MIMES.imagem.includes(mime)) throw erroArquivo('arquivo', 'Formato não aceito');
  return { base64: b64, mime, nome: a.fileName || (camera ? 'foto.jpg' : 'imagem.jpg') };
}

/**
 * @param {{ aceitar?: Array<'imagem'|'pdf'|'xml'>, fonte?: 'camera'|'galeria'|'arquivo' }} [opts]
 * @returns {Promise<{ base64: string, mime: string, nome: string } | null>}
 */
export function escolherArquivo(opts = {}) {
  const aceitar = Array.isArray(opts.aceitar) && opts.aceitar.length ? opts.aceitar : ['imagem'];
  if (ehWeb()) return escolherNaWeb(aceitar);
  const fonte = opts.fonte === 'camera' || opts.fonte === 'arquivo' ? opts.fonte : 'galeria';
  return escolherNoCelular(aceitar, fonte);
}

/** Formatos que dá para escolher nesta plataforma (web e celular: todos). */
export function formatosDisponiveis(aceitar) {
  return Array.isArray(aceitar) && aceitar.length ? aceitar : ['imagem'];
}

// ── Chamada da função ──────────────────────────────────────────────────

/**
 * Erro HTTP/rede → { ok: false, error }. O corpo `{ ok:false, error }` da
 * função vale mais que o status.
 */
export function normalizarErroFuncao({ status, corpo, tipo } = {}) {
  if (corpo && typeof corpo === 'object' && ERROS_IA.includes(corpo.error)) {
    // `motivo` detalha o erro (ex.: 401 { error:'unauthorized', motivo:'confirmar_email' }).
    const motivo = typeof corpo.motivo === 'string' && corpo.motivo.length <= 40 ? corpo.motivo : null;
    return motivo ? { ok: false, error: corpo.error, motivo } : { ok: false, error: corpo.error };
  }
  if (tipo === 'FunctionsFetchError' || tipo === 'FunctionsRelayError' || !Number(status)) return { ok: false, error: 'rede' };
  const s = Number(status);
  if (s === 401 || s === 403) return { ok: false, error: 'unauthorized' };
  if (s === 400 || s === 413 || s === 415 || s === 422) return { ok: false, error: 'arquivo' };
  if (s === 429) return { ok: false, error: 'limite' };
  if (s === 502 || s === 503 || s === 504 || s === 546) return { ok: false, error: 'ia' };
  return { ok: false, error: 'erro' };
}

/** Resposta 2xx → objeto com `ok`. Formato estranho = 'erro'. */
export function normalizarRespostaFuncao(data) {
  let d = data;
  if (typeof d === 'string') {
    try { d = JSON.parse(d); } catch (_) { return { ok: false, error: 'erro' }; }
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, error: 'erro' };
  if (d.ok === true) return d;
  if (d.ok === false) return { ...d, error: ERROS_IA.includes(d.error) ? d.error : 'erro' };
  return { ok: false, error: 'erro' };
}

async function corpoDoErro(contexto) {
  if (!contexto || typeof contexto !== 'object') return null;
  try {
    const r = typeof contexto.clone === 'function' ? contexto.clone() : contexto;
    if (typeof r.text === 'function') {
      const t = await r.text();
      return t ? JSON.parse(t) : null;
    }
    if (typeof r.json === 'function') return await r.json();
  } catch (_) { /* corpo não é JSON */ }
  return null;
}

/**
 * @param {string} nome 'ler-cardapio' | 'ler-nota'
 * @param {{ arquivo: string, mime: string }} payload
 * @param {{ prazoMs?: number, tentativas?: number }} [opts]
 */
/** Erros que valem 1 nova tentativa automática: rede/prazo e IA fora do ar (5xx). */
export function erroVaiDeNovo(r) {
  return !!r && r.ok === false && (r.error === 'rede' || r.error === 'ia');
}

/**
 * Rodada 5 (C04): a função responde em ~13 s e às vezes cai por rede/prazo.
 * Tenta `tentativas` vezes (padrão 2) enquanto o erro for de rede/IA;
 * login, arquivo e limite não repetem.
 */
export async function comNovaTentativa(fn, { tentativas = 2, esperaMs = 800 } = {}) {
  let r = null;
  for (let i = 0; i < Math.max(1, tentativas); i += 1) {
    if (i > 0 && esperaMs > 0) await new Promise((ok) => setTimeout(ok, esperaMs));
    r = await fn(i);
    if (!erroVaiDeNovo(r)) return r;
  }
  return r;
}

export async function chamarFuncaoIA(nome, payload, opts = {}) {
  return comNovaTentativa(() => chamarFuncaoIAUmaVez(nome, payload, opts), { tentativas: opts.tentativas ?? 2 });
}

async function chamarFuncaoIAUmaVez(nome, payload, opts = {}) {
  const prazoMs = Number(opts.prazoMs) > 0 ? Number(opts.prazoMs) : PRAZO_FUNCAO_MS;
  let timer = null;
  try {
    const invocacao = Promise.resolve().then(() => supabase.functions.invoke(nome, {
      body: { arquivo: payload?.arquivo, mime: payload?.mime },
      timeout: prazoMs,
    }));
    // Garantia extra se o client não respeitar `timeout`.
    const prazo = new Promise((ok) => {
      timer = setTimeout(() => ok({ data: null, error: { name: 'FunctionsFetchError', message: 'prazo' } }), prazoMs + 1000);
    });
    const res = (await Promise.race([invocacao, prazo])) || {};
    if (res.error) {
      const err = res.error;
      const contexto = err.context || res.response || null;
      const status = contexto && typeof contexto === 'object' ? contexto.status : undefined;
      const corpo = err.name === 'FunctionsHttpError' ? await corpoDoErro(contexto) : null;
      return normalizarErroFuncao({ status, corpo, tipo: err.name });
    }
    return normalizarRespostaFuncao(res.data);
  } catch (_) {
    return { ok: false, error: 'rede' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
