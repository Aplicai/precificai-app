/**
 * Importar vendas do mês no Ranking (rodada 6, H33).
 *
 * Funções puras (testadas em __tests__/vendasImportar.test.mjs):
 *   - lerCsvVendas(texto): planilha CSV exportada do sistema de vendas →
 *     [{ nome, quantidade }]. Lida no app, sem IA.
 *   - casarVendas(linhas, itens): cada linha lida → produto ou combo
 *     cadastrado, pela mesma similaridade de nomes da nota fiscal
 *     (similaridadeNomes de notaFiscal.js).
 *   - quantidadesParaPreencher(revisao): linhas marcadas → { chave: quantidade }
 *     (somando quando duas linhas vão para o mesmo produto).
 *
 * Itens do Ranking: `chave` = id do produto, ou -id do combo (mesma convenção
 * de MatrizBCGScreen/vendas_combos).
 */
import { similaridadeNomes, LIMIAR_CORRESPONDENCIA } from './notaFiscal';

export const MAX_LINHAS_VENDAS = 300;

// ---------- CSV ----------

const CAB_NOME = /^(produto|produtos|item|itens|nome|descri[cç][aã]o|descricao do produto|mercadoria|sku|prato|artigo|product|name)$/;
const CAB_QTD = /^(quantidade|qtd|qtde|qtd\.|quant|quant\.|qte|vendas|vendidos|vendido|unidades|un|itens vendidos|qtd vendida|quantidade vendida|total vendido|quantity|qty|sold)$/;
const LINHA_TOTAL = /^(total|totais|total geral|subtotal|soma)\b/i;

function semAcento(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function normCab(s) {
  return semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Separador mais provável na primeira linha com conteúdo: ; , ou tab. */
export function detectarSeparador(texto) {
  const linhas = String(texto || '').split(/\r?\n/).filter((l) => l.trim()).slice(0, 5);
  const conta = (sep) => linhas.reduce((a, l) => a + (dividirLinhaCsv(l, sep).length - 1), 0);
  const opcoes = [['\t', conta('\t')], [';', conta(';')], [',', conta(',')]];
  opcoes.sort((a, b) => b[1] - a[1]);
  return opcoes[0][1] > 0 ? opcoes[0][0] : ';';
}

/** Uma linha CSV → campos (aspas duplas, "" dentro de aspas). */
export function dividirLinhaCsv(linha, sep) {
  const out = [];
  let atual = '';
  let aspas = false;
  const s = String(linha || '');
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (aspas) {
      if (c === '"' && s[i + 1] === '"') { atual += '"'; i += 1; } else if (c === '"') aspas = false;
      else atual += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { out.push(atual); atual = ''; } else atual += c;
  }
  out.push(atual);
  return out.map((v) => v.trim());
}

/**
 * Quantidade em PT-BR: "12", "12,5", "1.234" (mil), "1.234,5", "3 un".
 * null se não for número. Negativo (estorno) = null.
 */
export function quantidadeBR(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  const m = String(v ?? '').replace(/\s+/g, '').match(/^-?\d[\d.,]*(?:un|und|unid|unidades|x)?$/i);
  if (!m) return null;
  let s = m[0].replace(/[a-z]+$/i, '').replace(/[.,]+$/, '');
  if (s.startsWith('-')) return null;
  const virg = s.lastIndexOf(',');
  const ponto = s.lastIndexOf('.');
  if (virg >= 0 && ponto >= 0) {
    s = virg > ponto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (virg >= 0) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) && !/^\d{1,3},\d{3}$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (ponto >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function ehTexto(v) {
  const t = String(v || '').trim();
  return t.length >= 2 && /\p{L}/u.test(t) && quantidadeBR(t) === null;
}

function limparNome(v) {
  return String(v || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/**
 * CSV → { linhas: [{ nome, quantidade }], erro: null | 'vazio' | 'colunas' }.
 * Acha as colunas pelo cabeçalho (produto/item/nome... e quantidade/qtd/vendas...);
 * sem cabeçalho reconhecido, usa a 1ª coluna de texto e a 1ª coluna de número
 * depois dela. Soma linhas repetidas do mesmo produto (relatório por venda),
 * ignora "Total" e linhas sem número. Máximo MAX_LINHAS_VENDAS produtos.
 */
export function lerCsvVendas(texto) {
  const bruto = String(texto || '').replace(/^﻿/, '');
  const linhasTxt = bruto.split(/\r?\n/).filter((l) => l.trim());
  if (!linhasTxt.length) return { linhas: [], erro: 'vazio' };
  const sep = detectarSeparador(bruto);
  const tabela = linhasTxt.map((l) => dividirLinhaCsv(l, sep));

  // Cabeçalho: uma das 5 primeiras linhas com coluna de nome E de quantidade.
  let iCab = -1; let colNome = -1; let colQtd = -1;
  for (let i = 0; i < Math.min(5, tabela.length) && iCab < 0; i += 1) {
    const cabs = tabela[i].map(normCab);
    const n = cabs.findIndex((c) => CAB_NOME.test(c));
    const q = cabs.findIndex((c) => CAB_QTD.test(c));
    if (n >= 0 && q >= 0 && n !== q) { iCab = i; colNome = n; colQtd = q; }
  }
  let dados = tabela;
  if (iCab >= 0) {
    dados = tabela.slice(iCab + 1);
  } else {
    // Sem cabeçalho: coluna de texto e a de número que mais aparecem.
    const largura = Math.max(...tabela.map((r) => r.length));
    let melhorTxt = -1; let melhorNum = -1; let contTxt = 0; let contNum = 0;
    for (let c = 0; c < largura; c += 1) {
      const t = tabela.filter((r) => ehTexto(r[c])).length;
      if (t > contTxt) { contTxt = t; melhorTxt = c; }
    }
    for (let c = 0; c < largura; c += 1) {
      if (c === melhorTxt) continue;
      const n = tabela.filter((r) => quantidadeBR(r[c]) !== null).length;
      if (n > contNum || (n === contNum && n > 0 && c > melhorTxt && melhorNum < melhorTxt)) { contNum = n; melhorNum = c; }
    }
    if (melhorTxt < 0 || melhorNum < 0 || contNum === 0) return { linhas: [], erro: 'colunas' };
    colNome = melhorTxt; colQtd = melhorNum;
  }

  const porNome = new Map();
  for (const r of dados) {
    const nome = limparNome(r[colNome]);
    if (!ehTexto(nome) || LINHA_TOTAL.test(nome)) continue;
    const q = quantidadeBR(r[colQtd]);
    if (q === null) continue;
    const chave = semAcento(nome).toLowerCase();
    const atual = porNome.get(chave);
    if (atual) atual.quantidade += q;
    else {
      if (porNome.size >= MAX_LINHAS_VENDAS) break;
      porNome.set(chave, { nome, quantidade: q });
    }
  }
  const linhas = [...porNome.values()].map((l) => ({ ...l, quantidade: Math.round(l.quantidade * 100) / 100 }));
  if (!linhas.length) return { linhas: [], erro: iCab >= 0 ? 'vazio' : 'colunas' };
  return { linhas, erro: null };
}

// ---------- resposta da IA ----------

/** { itens: [{ nome, quantidade }] } da função ler-vendas → linhas limpas (somadas por nome). */
export function linhasDaIA(resposta) {
  const lista = resposta && Array.isArray(resposta.itens) ? resposta.itens : [];
  const porNome = new Map();
  for (const it of lista) {
    if (!it || typeof it !== 'object') continue;
    const nome = limparNome(it.nome);
    const q = quantidadeBR(it.quantidade);
    if (!ehTexto(nome) || q === null || q <= 0) continue;
    const chave = semAcento(nome).toLowerCase();
    const atual = porNome.get(chave);
    if (atual) atual.quantidade += q;
    else if (porNome.size < MAX_LINHAS_VENDAS) porNome.set(chave, { nome, quantidade: q });
  }
  return [...porNome.values()];
}

// ---------- correspondência ----------

/** "25g" → "25 g" (o número e a unidade viram palavras separadas). */
function separarNumeros(s) {
  return String(s || '').replace(/(\d)(\p{L})/gu, '$1 $2').replace(/(\p{L})(\d)/gu, '$1 $2');
}

/** Nome do item sem o sufixo " (Combo)" que o Ranking põe nos combos. */
function nomeBase(nome) {
  return String(nome || '').replace(/\s*\(combo\)\s*$/i, '').trim();
}

/**
 * Melhor item cadastrado para um nome lido.
 * @param {string} nomeLido
 * @param {Array<{ chave: number, nome: string, isCombo?: boolean }>} itens
 * @returns {{ alvo: { chave, nome } | null, confianca: number }}
 */
export function sugerirItemVenda(nomeLido, itens) {
  let melhor = null;
  const lido = separarNumeros(nomeLido);
  const lidoCombo = /\b(combo|kit|caixa|caixinha|box)\b/i.test(lido);
  for (const it of itens || []) {
    if (!it || it.chave == null || !it.nome) continue;
    const base = nomeBase(it.nome);
    let s = similaridadeNomes(lido, separarNumeros(base));
    if (semAcento(lido).toLowerCase().replace(/\s+/g, '') === semAcento(base).toLowerCase().replace(/\s+/g, '')) s = 1;
    if (s <= 0) continue;
    // "Combo X" na planilha puxa para o combo; sem a palavra, para o produto.
    if (it.isCombo) s += lidoCombo ? 0.05 : -0.02;
    s = Math.max(0, Math.min(1, s));
    if (!melhor || s > melhor.s + 1e-9) melhor = { s, alvo: { chave: it.chave, nome: base } };
  }
  if (!melhor) return { alvo: null, confianca: 0 };
  const confianca = Math.round(melhor.s * 100) / 100;
  return { alvo: melhor.s >= LIMIAR_CORRESPONDENCIA ? melhor.alvo : null, confianca };
}

/**
 * Linhas lidas → linhas de revisão:
 *   { id, nomeLido, quantidade, alvo: { chave, nome } | null, confianca, usar }
 * `usar` começa ligado só quando achou um produto/combo.
 */
export function casarVendas(linhas, itens) {
  return (linhas || []).map((l, i) => {
    const { alvo, confianca } = sugerirItemVenda(l.nome, itens);
    return { id: i, nomeLido: l.nome, quantidade: l.quantidade, alvo, confianca, usar: !!alvo };
  });
}

/** Linhas marcadas e com destino → { chave: quantidade } (soma o que cai no mesmo item). */
export function quantidadesParaPreencher(revisao) {
  const out = {};
  for (const r of revisao || []) {
    if (!r || !r.usar || !r.alvo || r.alvo.chave == null) continue;
    const q = Number(r.quantidade);
    if (!Number.isFinite(q) || q < 0) continue;
    out[r.alvo.chave] = Math.round(((out[r.alvo.chave] || 0) + q) * 100) / 100;
  }
  return out;
}

/** Quantos produtos diferentes vão ser preenchidos. */
export function contarPreenchimentos(revisao) {
  return Object.keys(quantidadesParaPreencher(revisao)).length;
}

/** Tipo do arquivo escolhido para importar vendas, pelo nome/mime. */
export function tipoArquivoVendas(nome, mime) {
  const n = String(nome || '').toLowerCase();
  const m = String(mime || '').toLowerCase();
  if (n.endsWith('.csv') || m === 'text/csv' || m === 'text/comma-separated-values' || n.endsWith('.txt') || m === 'text/plain') return 'csv';
  if (n.endsWith('.xlsx') || m === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') return 'xlsx';
  if (n.endsWith('.xls') || m === 'application/vnd.ms-excel') return 'xls';
  if (n.endsWith('.pdf') || m === 'application/pdf') return 'pdf';
  if (m.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/.test(n)) return 'imagem';
  return null;
}

export const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// ---------- bytes do CSV → texto (UTF-8 ou Windows-1252 do Excel BR) ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** base64 → bytes, sem atob/Buffer (roda no Hermes, na web e no Node). */
export function base64ParaBytes(b64) {
  const s = String(b64 || '').replace(/^data:[^,]*,/, '').replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const c = [0, 1, 2, 3].map((k) => (i + k < s.length ? B64.indexOf(s[i + k]) : -1));
    const n = (c[0] << 18) | ((c[1] & 63) << 12) | ((Math.max(c[2], 0) & 63) << 6) | (Math.max(c[3], 0) & 63);
    if (c[1] >= 0 && o < out.length) out[o++] = (n >> 16) & 255;
    if (c[2] >= 0 && o < out.length) out[o++] = (n >> 8) & 255;
    if (c[3] >= 0 && o < out.length) out[o++] = n & 255;
  }
  return out.subarray(0, o);
}

// 0x80–0x9F do Windows-1252 (o resto é igual ao Latin-1).
const CP1252 = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021,
  0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160, 0x8b: 0x2039, 0x8c: 0x0152, 0x8e: 0x017d, 0x91: 0x2018,
  0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02dc,
  0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a, 0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178,
};

function utf8Estrito(b) {
  let out = '';
  for (let i = 0; i < b.length;) {
    const x = b[i];
    let cp; let n;
    if (x < 0x80) { cp = x; n = 1; } else if (x >= 0xc2 && x < 0xe0) { cp = x & 0x1f; n = 2; } else if (x >= 0xe0 && x < 0xf0) { cp = x & 0x0f; n = 3; } else if (x >= 0xf0 && x < 0xf5) { cp = x & 0x07; n = 4; } else return null;
    if (i + n > b.length) return null;
    for (let k = 1; k < n; k += 1) {
      if ((b[i + k] & 0xc0) !== 0x80) return null;
      cp = (cp << 6) | (b[i + k] & 0x3f);
    }
    out += String.fromCodePoint(cp);
    i += n;
  }
  return out;
}

/** Bytes do CSV → texto: UTF-8 se for válido, senão Windows-1252 (CSV salvo pelo Excel no Brasil). */
export function bytesParaTexto(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const utf = utf8Estrito(b);
  if (utf !== null) return utf.replace(/^﻿/, '');
  let out = '';
  for (const x of b) out += String.fromCharCode(CP1252[x] || x);
  return out;
}
