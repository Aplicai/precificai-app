// Limpeza da resposta da IA do `ler-cardapio` (10/12/2026). Módulo puro (sem
// Deno), testado em Node: __tests__/iaSanitizar.test.mjs.
//
// A parte "genérica" (limparPII, limparTexto, numeroBR, validarArquivo) é
// IGUAL à de supabase/functions/ler-nota/sanitizar.ts: cada função publica só
// a própria pasta. Mudou aqui, mude lá (o teste confere as duas).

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

// ---------------------------------------------------------------- cardápio

export const MAX_ITENS_CARDAPIO = 80;
export const NICHOS = ['confeitaria', 'salgados', 'marmitas', 'hamburgueria', 'pizzaria', 'padaria', 'acai_sorvete', 'bebidas', 'petiscos'];

export const TIPOS_ITEM = ['produto', 'base', 'ingrediente'];
export type TipoItem = 'produto' | 'base' | 'ingrediente';
export type ItemCardapio = {
  nome: string; tamanho: string | null; preco: number | null; categoria: string | null;
  descricao: string | null; tipo: TipoItem; duvida: string | null;
};

/**
 * Resposta da IA → formato do contrato. Tira dado pessoal de todo texto,
 * converte preço, descarta linha sem nome, corta em 80 itens e repete só uma
 * vez o mesmo nome+tamanho+preço.
 */
export function posCardapio(raw: unknown): { itens: ItemCardapio[]; nicho: string | null } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const lista = Array.isArray(r.itens) ? r.itens : [];
  const itens: ItemCardapio[] = [];
  const vistos = new Set<string>();
  for (const bruto of lista) {
    if (itens.length >= MAX_ITENS_CARDAPIO) break;
    if (!bruto || typeof bruto !== 'object') continue;
    const it = bruto as Record<string, unknown>;
    const nome = limparTexto(it.nome, 80);
    if (nome.length < 2 || !/\p{L}/u.test(nome)) continue;
    const tamanho = limparTexto(it.tamanho, 40) || null;
    const p = numeroBR(it.preco);
    const preco = p !== null && p > 0 && p < 100000 ? arredondar(p, 2) : null;
    const categoria = limparTexto(it.categoria, 40) || null;
    const descricao = limparTexto(it.descricao, 160) || null;
    const tipo = (typeof it.tipo === 'string' && TIPOS_ITEM.includes(it.tipo) ? it.tipo : 'produto') as TipoItem;
    // Pergunta só faz sentido com "?" e tamanho de pergunta (nada de texto solto da IA).
    const d = limparTexto(it.duvida, 120);
    const duvida = d.length >= 8 && /\?\s*$/.test(d) ? d : null;
    const chave = `${nome.toLowerCase()}|${(tamanho || '').toLowerCase()}|${preco ?? ''}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    itens.push({ nome, tamanho, preco, categoria, descricao, tipo, duvida });
  }
  const nicho = typeof r.nicho === 'string' && NICHOS.includes(r.nicho) ? r.nicho : null;
  return { itens, nicho };
}
