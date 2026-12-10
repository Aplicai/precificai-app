// Leitor do XML da NF-e / NFC-e (10/12/2026), SEM IA: o XML é exato.
// Módulo puro (sem Deno, sem DOM), testado em Node: __tests__/xmlNfe.test.mjs.
//
// Lê SÓ o necessário:
//   - emit/xFant (nome fantasia) ou emit/xNome (razão social) → fornecedor.
//     Se o emitente for pessoa física (tem <CPF> e não <CNPJ>), só o xFant;
//     sem ele, fornecedor = null (nunca nome de pessoa física);
//   - ide/dhEmi ou ide/dEmi → data (AAAA-MM-DD);
//   - cada det/prod: xProd, qCom, uCom, vProd, vUnCom.
// Nunca lê dest (comprador), endereços, CPF/CNPJ ou chave de acesso.
// Aceita prefixo de namespace (<nfe:det>), o envelope <nfeProc>, espaços e
// quebras de linha, comentários, CDATA e entidades (&amp; etc.).
// Tempo linear (só indexOf para a frente) e no máximo MAX_XML caracteres.

export type ItemXml = { descricao: string; quantidade: number; unidade: string; valor_total: number; valor_unitario: number };
export type NotaXml = { itens: ItemXml[]; fornecedor: string | null; data: string | null };

const MAX_ITENS = 150;
/** XML maior que isso não é nota de compra de pequeno negócio: recusa. */
export const MAX_XML = 3_000_000;

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function decodificar(t: string): string {
  return t.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_m: string, e: string) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&';
    if (k === 'lt') return '<';
    if (k === 'gt') return '>';
    if (k === 'quot') return '"';
    if (k === 'apos') return "'";
    const n = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  });
}

/**
 * Troca cada trecho `abre ... fecha` por `troca(miolo)`, varrendo com indexOf
 * (tempo linear). Trecho sem fechamento: corta até o fim.
 */
function trocarTrechos(t: string, abre: string, fecha: string, troca: (miolo: string) => string): string {
  let out = '';
  let i = 0;
  while (true) {
    const a = t.indexOf(abre, i);
    if (a < 0) break;
    out += t.slice(i, a);
    const f = t.indexOf(fecha, a + abre.length);
    if (f < 0) return out;
    out += troca(t.slice(a + abre.length, f));
    i = f + fecha.length;
  }
  return out + t.slice(i);
}

/** Tira BOM, comentários, CDATA e prefixos de namespace das tags. */
function preparar(xml: string): string {
  let t = String(xml ?? '').replace(/^\uFEFF/, '');
  t = trocarTrechos(t, '<!--', '-->', () => '');
  t = trocarTrechos(t, '<![CDATA[', ']]>', escapar);
  return t.replace(/<(\/?)[A-Za-z_][\w.-]{0,40}:(?=[A-Za-z_])/g, '<$1');
}

function ehFimDeNome(ch: string | undefined): boolean {
  return ch === '>' || ch === '/' || ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

/**
 * Conteúdo de cada <tag ...>...</tag> (sem aninhamento da mesma tag), em
 * tempo linear: só indexOf para a frente. <tag/> vazia é pulada. `max` para
 * cedo (primeiro()).
 */
function blocos(xml: string, tag: string, max = Infinity): string[] {
  const abre = `<${tag}`;
  const fecha = `</${tag}`;
  const out: string[] = [];
  let i = 0;
  while (out.length < max) {
    const a = xml.indexOf(abre, i);
    if (a < 0) break;
    if (!ehFimDeNome(xml[a + abre.length])) { i = a + abre.length; continue; } // <detPag>, <prodX>
    const fimAbre = xml.indexOf('>', a + abre.length);
    if (fimAbre < 0) break;
    if (xml[fimAbre - 1] === '/') { i = fimAbre + 1; continue; } // <tag/>
    let j = fimAbre + 1;
    let f = -1;
    while (true) {
      f = xml.indexOf(fecha, j);
      if (f < 0) break;
      const ch = xml[f + fecha.length];
      if (ch === '>' || ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') break;
      j = f + fecha.length;
    }
    if (f < 0) break;
    out.push(xml.slice(fimAbre + 1, f));
    i = f + fecha.length;
  }
  return out;
}

function primeiro(xml: string, tag: string): string | null {
  const b = blocos(xml, tag, 1);
  return b.length ? b[0] : null;
}

/** Texto de uma tag folha, com entidades resolvidas e espaços normalizados. */
function texto(xml: string | null, tag: string): string {
  if (!xml) return '';
  const b = primeiro(xml, tag);
  if (b === null || /</.test(b)) return '';
  return decodificar(b).replace(/\s+/g, ' ').trim();
}

function numero(xml: string, tag: string): number | null {
  const t = texto(xml, tag).replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** NF-e / NFC-e em XML → itens, fornecedor e data. null se não for NF-e com itens. */
export function lerXmlNfe(xml: string): NotaXml | null {
  if (typeof xml !== 'string' || xml.length > MAX_XML) return null;
  const p = preparar(xml);
  const nfe = primeiro(p, 'infNFe');
  if (!nfe) return null;

  const emit = primeiro(nfe, 'emit');
  let fornecedor: string | null = null;
  if (emit) {
    const pessoaFisica = /<CPF[\s>]/.test(emit) && !/<CNPJ[\s>]/.test(emit);
    const fantasia = texto(emit, 'xFant');
    const razao = texto(emit, 'xNome');
    fornecedor = fantasia || (pessoaFisica ? '' : razao) || null;
  }

  const ide = primeiro(nfe, 'ide');
  const dh = texto(ide, 'dhEmi') || texto(ide, 'dEmi');
  const data = /^\d{4}-\d{2}-\d{2}/.test(dh) ? dh.slice(0, 10) : null;

  const itens: ItemXml[] = [];
  for (const det of blocos(nfe, 'det')) {
    if (itens.length >= MAX_ITENS) break;
    const prod = primeiro(det, 'prod');
    if (!prod) continue;
    const descricao = texto(prod, 'xProd');
    const quantidade = numero(prod, 'qCom');
    const valor_total = numero(prod, 'vProd');
    let valor_unitario = numero(prod, 'vUnCom');
    if (!descricao || quantidade === null || quantidade <= 0 || valor_total === null || valor_total < 0) continue;
    if (valor_unitario === null || valor_unitario < 0) valor_unitario = valor_total / quantidade;
    itens.push({ descricao, quantidade, unidade: texto(prod, 'uCom') || 'UN', valor_total, valor_unitario });
  }
  if (!itens.length) return null;
  return { itens, fornecedor, data };
}
