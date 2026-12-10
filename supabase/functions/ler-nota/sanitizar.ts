// Limpeza da resposta da IA (e do XML) do `ler-nota` (10/12/2026). Módulo
// puro (sem Deno), testado em Node: __tests__/iaSanitizar.test.mjs.
//
// A parte "genérica" (limparPII, limparTexto, numeroBR, validarArquivo) é
// IGUAL à de supabase/functions/ler-cardapio/sanitizar.ts: cada função publica
// só a própria pasta. Mudou aqui, mude lá (o teste confere as duas).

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


/** Base64 → texto. Respeita encoding="ISO-8859-1" declarado no XML. */
export function base64ParaTexto(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const cabeca = bin.slice(0, 200);
  const latin = /encoding\s*=\s*["'](?:iso-8859-1|latin-?1|windows-1252)["']/i.test(cabeca);
  return new TextDecoder(latin ? 'windows-1252' : 'utf-8').decode(bytes);
}

// ---------------------------------------------------------------- nota

export const MAX_ITENS_NOTA = 150;

export type ItemNota = { descricao: string; quantidade: number; unidade: string; valor_total: number; valor_unitario: number };

/** "2026-12-09", "2026-12-09T10:00:00-03:00", "09/12/2026" ou "09/12/26" → "2026-12-09". */
export function normalizarData(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  let a: number, m: number, d: number;
  let x = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (x) { a = +x[1]; m = +x[2]; d = +x[3]; } else {
    x = t.match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})\b/);
    if (!x) return null;
    d = +x[1]; m = +x[2]; a = x[3].length === 2 ? 2000 + +x[3] : +x[3];
  }
  if (a < 2000 || a > 2100) return null;
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Resposta da IA (ou do leitor de XML) → formato do contrato. Tira dado
 * pessoal de todo texto, converte números PT-BR, completa quantidade/valor
 * que dá para deduzir, descarta linha sem descrição ou sem valor e corta em
 * 150 itens.
 */
export function posNota(raw: unknown): { itens: ItemNota[]; fornecedor: string | null; data: string | null } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const lista = Array.isArray(r.itens) ? r.itens : [];
  const itens: ItemNota[] = [];
  for (const bruto of lista) {
    if (itens.length >= MAX_ITENS_NOTA) break;
    if (!bruto || typeof bruto !== 'object') continue;
    const it = bruto as Record<string, unknown>;
    const descricao = limparTexto(it.descricao, 120);
    if (descricao.length < 2 || !/\p{L}/u.test(descricao)) continue;
    const ok = (n: number | null, max: number) => (n !== null && n > 0 && n < max ? n : null);
    let q = ok(numeroBR(it.quantidade), 1e6);
    let vt = ok(numeroBR(it.valor_total), 1e7);
    let vu = ok(numeroBR(it.valor_unitario), 1e7);
    if (vt === null && vu === null) continue; // sem valor não atualiza preço
    if (q === null) q = vt !== null && vu !== null ? vt / vu : 1;
    if (vt === null) vt = (vu as number) * q;
    if (vu === null) vu = vt / q;
    const unidade = limparTexto(it.unidade, 12).toUpperCase() || 'UN';
    itens.push({
      descricao,
      quantidade: arredondar(q, 4),
      unidade,
      valor_total: arredondar(vt, 2),
      valor_unitario: arredondar(vu, 4),
    });
  }
  const fornecedor = limparTexto(r.fornecedor, 80);
  return {
    itens,
    fornecedor: fornecedor.length >= 2 && /\p{L}/u.test(fornecedor) ? fornecedor : null,
    data: normalizarData(r.data),
  };
}
