// Limpeza da resposta da IA do `ler-vendas` e leitura da planilha XLSX
// (18/12/2026). Módulo puro (sem Deno), testado em Node:
// __tests__/iaSanitizar.test.mjs e __tests__/lerVendas.test.mjs.
//
// A parte "genérica" (limparPII, limparTexto, numeroBR, validarArquivo) é
// IGUAL à de supabase/functions/ler-cardapio/sanitizar.ts: cada função publica
// só a própria pasta. Mudou aqui, mude lá (o teste confere as três).

// ---------------------------------------------------------------- genérico

/** Tamanho máximo do arquivo em base64 (~4 MB de arquivo). */
export const MAX_BASE64 = 5_500_000;

const PADROES_PII: RegExp[] = [
  /\bhttps?:\/\/\S+|\bwww\.\S+/gi, // sites
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // e-mail
  /(^|[^\w@])@[\w.]{2,30}/g, // @perfil de rede social (mantém o caractere antes)
  /\b\d{2}[.\s]?\d{3}[.\s]?\d{3}[/\s]?\d{4}[-\s]?\d{2}\b/g, // CNPJ
  /\b\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}\b/g, // CPF
  /\b\d{5}-\d{3}\b/g, // CEP
  /(?:\+\s?55[\s.-]?)?(?:\(\s?\d{2}\s?\)[\s.-]?|\b\d{2}[\s.-])?\b9?\d{4}[\s.-]?\d{4}\b/g, // telefone
  /\d{8,}/g, // qualquer sequência longa de dígitos (código de barras, documento)
  /\b(?:CPF|CNPJ|CEP|TEL|TELEFONE|FONE|CEL|CELULAR|WHATSAPP|WHATS|ZAP|E-?MAIL|INSTAGRAM|INSTA)\b\s*[:.-]?\s*/gi, // rótulos que sobram
];

/** Tira CPF, CNPJ, telefone, e-mail, CEP, sites e @perfis de um texto. */
export function limparPII(texto: string): string {
  let t = String(texto ?? '');
  for (const re of PADROES_PII) {
    t = t.replace(re, (_m: string, antes?: unknown) => (typeof antes === 'string' ? antes : ' '));
  }
  return t
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:;,|/]+|[\s\-–—:;,|/]+$/g, '')
    .trim();
}

/** Texto seguro: sem caractere de controle, sem dado pessoal, até `max`. */
export function limparTexto(v: unknown, max: number): string {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  const t = limparPII(String(v).replace(/[\u0000-\u001f\u007f]+/g, ' '));
  return t.slice(0, max).trim();
}

/** Número em PT-BR ("1.234,56", "R$ 12,90", "0,5") ou número JS. Senão null. */
export function numeroBR(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const m = v.replace(/\s+/g, '').match(/-?\d[\d.,]*/);
  if (!m) return null;
  let s = m[0].replace(/[.,]+$/, '');
  const neg = s.startsWith('-');
  s = s.replace(/-/g, '');
  const virg = s.lastIndexOf(',');
  const ponto = s.lastIndexOf('.');
  if (virg >= 0 && ponto >= 0) {
    s = virg > ponto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (virg >= 0) {
    s = /^\d{1,3}(,\d{3}){2,}$/.test(s) ? s.replace(/,/g, '') : s.replace(/,/g, '.');
  } else if (ponto >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ''); // "1.234" = mil duzentos e trinta e quatro
  }
  if ((s.match(/\./g) || []).length > 1) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

export function arredondar(n: number, casas: number): number {
  const f = 10 ** casas;
  return Math.round(n * f) / f;
}

function bytesIniciais(b64: string, qtd: number): number[] {
  const pedaco = b64.slice(0, Math.ceil(qtd / 3) * 4);
  try {
    const bin = atob(pedaco);
    const out: number[] = [];
    for (let i = 0; i < bin.length; i++) out.push(bin.charCodeAt(i));
    return out;
  } catch (_) {
    return [];
  }
}

function assinaturaOk(mime: string, b64: string): boolean {
  const b = bytesIniciais(b64, 1026);
  const txt = String.fromCharCode(...b);
  switch (mime) {
    case 'image/jpeg': return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png': return b[0] === 0x89 && txt.slice(1, 4) === 'PNG';
    case 'image/webp': return txt.slice(0, 4) === 'RIFF' && txt.slice(8, 12) === 'WEBP';
    case 'application/pdf': return txt.includes('%PDF');
    case 'application/xml':
    case 'text/xml': return /^(\xef\xbb\xbf)?\s*</.test(txt);
    default: return false;
  }
}

/**
 * Confere o arquivo recebido: mime permitido, base64 válido, até MAX_BASE64
 * e o começo do arquivo batendo com o tipo. Devolve null se não servir.
 */
export function validarArquivo(arquivo: unknown, mime: unknown, permitidos: readonly string[]): { base64: string; mime: string } | null {
  if (typeof arquivo !== 'string' || typeof mime !== 'string') return null;
  let m = mime.trim().toLowerCase();
  if (m === 'image/jpg') m = 'image/jpeg';
  if (!permitidos.includes(m)) return null;
  if (arquivo.length > MAX_BASE64 + 200) return null;
  const b64 = arquivo.replace(/^data:[^,]{0,100},/, '').replace(/\s+/g, '');
  if (b64.length < 8 || b64.length > MAX_BASE64) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 === 1) return null;
  if (!assinaturaOk(m, b64)) return null;
  return { base64: b64, mime: m };
}

/**
 * Lê o corpo JSON com teto de bytes, mesmo sem Content-Length (lê o stream e
 * para ao passar de `max`). Devolve o objeto ou null (grande demais, vazio,
 * JSON inválido ou não-objeto).
 */
export async function lerCorpoLimitado(req: Request, max: number): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get('Content-Length') || 0) > max) return null;
  if (!req.body) return null;
  const leitor = req.body.getReader();
  const pedacos: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      try { await leitor.cancel(); } catch (_) { /* já fechado */ }
      return null;
    }
    pedacos.push(value);
  }
  const bytes = new Uint8Array(total);
  let pos = 0;
  for (const p of pedacos) { bytes.set(p, pos); pos += p.byteLength; }
  try {
    const v = JSON.parse(new TextDecoder().decode(bytes));
    return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch (_) {
    return null;
  }
}

// ---------------------------------------------------------------- vendas

export const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const MAX_ITENS_VENDAS = 300;
/** Teto do XML descompactado da planilha (protege de zip-bomba). */
export const MAX_XLSX_DESCOMPACTADO = 20_000_000;
/** Teto do texto da planilha que vai para a IA (linhas além disso ficam de fora). */
export const MAX_TEXTO_PLANILHA = 60_000;

/**
 * Como validarArquivo, aceitando também a planilha XLSX (zip: começa com "PK\x03\x04").
 */
export function validarArquivoVendas(arquivo: unknown, mime: unknown, permitidos: readonly string[]): { base64: string; mime: string } | null {
  if (typeof mime === 'string' && mime.trim().toLowerCase() === MIME_XLSX) {
    if (!permitidos.includes(MIME_XLSX) || typeof arquivo !== 'string') return null;
    if (arquivo.length > MAX_BASE64 + 200) return null;
    const b64 = arquivo.replace(/^data:[^,]{0,100},/, '').replace(/\s+/g, '');
    if (b64.length < 8 || b64.length > MAX_BASE64) return null;
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 === 1) return null;
    const ini = bytesIniciais(b64, 4);
    if (!(ini[0] === 0x50 && ini[1] === 0x4b && ini[2] === 0x03 && ini[3] === 0x04)) return null;
    return { base64: b64, mime: MIME_XLSX };
  }
  return validarArquivo(arquivo, mime, permitidos);
}

function base64ParaBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function inflarRaw(dados: Uint8Array, teto: number): Promise<Uint8Array | null> {
  const ds = new DecompressionStream('deflate-raw');
  const escritor = ds.writable.getWriter();
  escritor.write(new Uint8Array(dados)).catch(() => {});
  escritor.close().catch(() => {});
  const leitor = ds.readable.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > teto) { try { await leitor.cancel(); } catch (_) { /* nada */ } return null; }
      partes.push(value);
    }
  } catch (_) {
    return null;
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { out.set(p, pos); pos += p.byteLength; }
  return out;
}

/** Arquivos do zip pelo diretório central: nome → { metodo, inicio, tamanho, tamanhoReal }. */
function indiceZip(b: Uint8Array): Map<string, { metodo: number; inicio: number; tamanho: number; tamanhoReal: number }> | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const qtd = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const mapa = new Map();
  const dec = new TextDecoder();
  for (let k = 0; k < qtd; k++) {
    if (p + 46 > b.length || dv.getUint32(p, true) !== 0x02014b50) return null;
    const metodo = dv.getUint16(p + 10, true);
    const tamanho = dv.getUint32(p + 20, true);
    const tamanhoReal = dv.getUint32(p + 24, true);
    const nLen = dv.getUint16(p + 28, true);
    const eLen = dv.getUint16(p + 30, true);
    const cLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nome = dec.decode(b.subarray(p + 46, p + 46 + nLen));
    if (local + 30 > b.length || dv.getUint32(local, true) !== 0x04034b50) return null;
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    if (inicio + tamanho > b.length) return null;
    mapa.set(nome, { metodo, inicio, tamanho, tamanhoReal });
    p += 46 + nLen + eLen + cLen;
  }
  return mapa;
}

async function lerDoZip(b: Uint8Array, idx: Map<string, { metodo: number; inicio: number; tamanho: number; tamanhoReal: number }>, nome: string, teto: number): Promise<string | null> {
  const e = idx.get(nome);
  if (!e) return null;
  if (e.tamanhoReal > teto) return null;
  const dados = b.subarray(e.inicio, e.inicio + e.tamanho);
  let bytes: Uint8Array | null = null;
  if (e.metodo === 0) bytes = dados;
  else if (e.metodo === 8) bytes = await inflarRaw(dados, teto);
  if (!bytes) return null;
  return new TextDecoder().decode(bytes);
}

function desescaparXml(s: string): string {
  return s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

function textosDe(xml: string): string {
  const partes: string[] = [];
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  let m;
  while ((m = re.exec(xml))) partes.push(desescaparXml(m[1]));
  return partes.join('');
}

function colunaIdx(ref: string): number {
  const letras = (ref.match(/^[A-Z]+/i) || [''])[0].toUpperCase();
  let n = 0;
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function celulaCsv(v: string): string {
  const t = v.replace(/[\r\n\t]+/g, ' ').trim();
  return /[;"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/**
 * Planilha XLSX (base64) → texto CSV com ";" da PRIMEIRA aba, até
 * MAX_TEXTO_PLANILHA caracteres. null se não for uma planilha legível.
 * Sem biblioteca: lê o zip (DecompressionStream 'deflate-raw') e o XML da aba.
 */
export async function xlsxParaTexto(b64: string): Promise<string | null> {
  let b: Uint8Array;
  try { b = base64ParaBytes(b64); } catch (_) { return null; }
  const idx = indiceZip(b);
  if (!idx) return null;
  const abas = [...idx.keys()].filter((n) => /^xl\/worksheets\/sheet\d*\.xml$/.test(n))
    .sort((a, c) => Number(a.replace(/\D/g, '') || 0) - Number(c.replace(/\D/g, '') || 0));
  if (!abas.length) return null;
  const sheet = await lerDoZip(b, idx, abas[0], MAX_XLSX_DESCOMPACTADO);
  if (!sheet) return null;
  const sstXml = await lerDoZip(b, idx, 'xl/sharedStrings.xml', MAX_XLSX_DESCOMPACTADO);
  const compartilhadas: string[] = [];
  if (sstXml) {
    const reSi = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let m;
    while ((m = reSi.exec(sstXml))) compartilhadas.push(textosDe(m[1]));
  }
  const linhas: string[] = [];
  let total = 0;
  const reLinha = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let ml;
  while ((ml = reLinha.exec(sheet))) {
    const cel: string[] = [];
    const reCel = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let mc;
    let auto = 0;
    while ((mc = reCel.exec(ml[1]))) {
      const attrs = mc[1] || '';
      const corpo = mc[2] || '';
      const ref = (attrs.match(/\br="([A-Z]+)\d+"/i) || [])[1];
      const col = ref ? colunaIdx(ref) : auto;
      auto = col + 1;
      const tipo = (attrs.match(/\bt="(\w+)"/) || [])[1] || 'n';
      const v = (corpo.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let valor = '';
      if (tipo === 's') valor = compartilhadas[Number(v)] ?? '';
      else if (tipo === 'inlineStr') valor = textosDe(corpo);
      else if (v !== undefined) valor = desescaparXml(v);
      if (col >= 0 && col < 50) cel[col] = valor;
    }
    const linha = Array.from({ length: cel.length }, (_x, i) => celulaCsv(cel[i] ?? '')).join(';');
    if (!linha.replace(/;/g, '').trim()) continue;
    if (total + linha.length + 1 > MAX_TEXTO_PLANILHA) break;
    linhas.push(linha);
    total += linha.length + 1;
  }
  return linhas.length ? linhas.join('\n') : null;
}

export type ItemVenda = { nome: string; quantidade: number };

/**
 * Resposta da IA → { itens: [{ nome, quantidade }] }: tira dado pessoal do
 * nome, quantidade > 0 (até 1 milhão), soma o mesmo nome, corta em 300.
 */
export function posVendas(raw: unknown): { itens: ItemVenda[] } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const lista = Array.isArray(r.itens) ? r.itens : [];
  const porNome = new Map<string, ItemVenda>();
  for (const bruto of lista) {
    if (!bruto || typeof bruto !== 'object') continue;
    const it = bruto as Record<string, unknown>;
    const nome = limparTexto(it.nome, 80);
    if (nome.length < 2 || !/\p{L}/u.test(nome)) continue;
    const q = numeroBR(it.quantidade);
    if (q === null || !(q > 0) || q > 1_000_000) continue;
    const chave = nome.toLowerCase();
    const atual = porNome.get(chave);
    if (atual) { atual.quantidade = arredondar(atual.quantidade + q, 2); continue; }
    if (porNome.size >= MAX_ITENS_VENDAS) continue;
    porNome.set(chave, { nome, quantidade: arredondar(q, 2) });
  }
  return { itens: [...porNome.values()] };
}
