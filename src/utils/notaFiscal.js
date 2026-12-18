/**
 * notaFiscal (puro, testado em __tests__/notaFiscal.test.mjs).
 *
 * Transforma os itens que a função `ler-nota` devolve (descrição de cupom/NF-e,
 * quantidade, unidade comercial, valor total) no modelo do app e sugere qual
 * ingrediente ou embalagem da conta cada item atualiza.
 * Contrato: docs/ia-importar/contrato.md (frente C).
 *
 *  - interpretarItemNota("LEITE COND MOCA 395G", 2, "UN", 14.98)
 *      → { nomeLimpo: 'Leite condensado', qtdCompra: 790, unidadeCompra: 'g', valorPago: 14.98, tipoSugerido: 'ingrediente' }
 *  - sugerirCorrespondencia(item, materias, embalagens) → { alvo: { tabela, id, nome } | null, confianca }
 *  - variacaoPreco(antigo, novo) → % (7.15) ou null
 *  - planoAtualizacaoInsumo / planoAtualizacaoEmbalagem: os valores a gravar.
 */
import { calcPrecoBase, normalizarUnidade, getTipoUnidade, converterParaBase, roundMoney, formatCurrency, formatNumberBR } from './calculations';

// ---------- normalização ----------

/** Sem acento, maiúsculo, só [A-Z0-9 ,./]. */
function semAcentoUpper(s) {
  return String(s == null ? '' : s)
    .replace(/[çÇ]/g, 'C')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase();
}

/** Para comparar nomes: sem acento, minúsculo, só [a-z0-9 ]. */
export function normalizarNome(s) {
  return semAcentoUpper(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// ---------- dicionários ----------

/** Abreviações de cupom. Multi-palavra primeiro (aplicadas antes das simples). */
const ABREV_FRASES = [
  [['FAR', 'TRIG'], 'farinha de trigo'],
  [['FARINHA', 'TRIGO'], 'farinha de trigo'],
  [['FAR', 'TRIGO'], 'farinha de trigo'],
  [['FAR', 'ROSCA'], 'farinha de rosca'],
  [['FAR', 'MANDIOCA'], 'farinha de mandioca'],
  [['CR', 'LEITE'], 'creme de leite'],
  [['CREME', 'LEITE'], 'creme de leite'],
  [['LEITE', 'PO'], 'leite em pó'],
  [['CHOC', 'PO'], 'chocolate em pó'],
  [['CHOCOLATE', 'PO'], 'chocolate em pó'],
  [['CACAU', 'PO'], 'cacau em pó'],
  [['OLEO', 'SOJA'], 'óleo de soja'],
  [['OLEO', 'MILHO'], 'óleo de milho'],
  [['OLEO', 'GIRASSOL'], 'óleo de girassol'],
  [['AMID', 'MILHO'], 'amido de milho'],
  [['AMIDO', 'MILHO'], 'amido de milho'],
  [['ACUCAR', 'CONF'], 'açúcar de confeiteiro'],
  [['ACUCAR', 'CONFEITEIRO'], 'açúcar de confeiteiro'],
  [['ESS', 'BAUN'], 'essência de baunilha'],
  [['ESS', 'BAUNILHA'], 'essência de baunilha'],
  [['MEIO', 'AMARGO'], 'meio amargo'],
  [['COCO', 'RAL'], 'coco ralado'],
  [['LEITE', 'COCO'], 'leite de coco'],
  [['DOCE', 'LEITE'], 'doce de leite'],
  [['QJO', 'MUSS'], 'queijo muçarela'],
  [['QUEIJO', 'MUSS'], 'queijo muçarela'],
  [['FERM', 'QUIM'], 'fermento químico'],
  [['FERM', 'BIOL'], 'fermento biológico'],
  [['EMB', 'PET'], 'embalagem pet'],
];

const ABREV = {
  COND: 'condensado', REF: 'refinado', CR: 'creme', CHOC: 'chocolate', ACHOC: 'achocolatado',
  MARG: 'margarina', FAR: 'farinha', TRIG: 'trigo', MANT: 'manteiga', FERM: 'fermento',
  BICARB: 'bicarbonato', ESS: 'essência', INTEG: 'integral', INT: 'integral', DESN: 'desnatado',
  DESNAT: 'desnatado', SEMIDESN: 'semidesnatado', GRANUL: 'granulado', GRAN: 'granulado',
  COB: 'cobertura', BCO: 'branco', BCA: 'branca', BRANC: 'branco', TRAD: 'tradicional',
  QJO: 'queijo', MUSS: 'muçarela', REQ: 'requeijão', CONF: 'confeiteiro', AMID: 'amido',
  EMB: 'embalagem', DESC: 'descartável', DESCART: 'descartável', RAL: 'ralado', PEQ: 'pequeno',
  GDE: 'grande', MED: 'médio', LIQ: 'líquido', CRIST: 'cristal', MOR: 'morango', BAUN: 'baunilha',
  CX: 'caixa', PO: 'pó', MIN: 'mineral', SAQ: 'saquinho', TP: 'tipo', ORG: 'orgânico', PAST: 'pasta',
};

/** Palavras sem acento no cupom → com acento. */
const ACENTOS = {
  ACUCAR: 'açúcar', AGUA: 'água', OLEO: 'óleo', CAFE: 'café', FEIJAO: 'feijão', LIMAO: 'limão', MAMAO: 'mamão',
  MELAO: 'melão', PAO: 'pão', ACAI: 'açaí', PACOCA: 'paçoca', LACTEA: 'láctea', MACA: 'maçã',
  REQUEIJAO: 'requeijão', MUCARELA: 'muçarela', AMENDOA: 'amêndoa', CANELA: 'canela',
  GELATINA: 'gelatina', LIMOES: 'limões', CHA: 'chá', MAMAE: 'mamãe', PASSAS: 'passas',
  CODORNA: 'codorna', CEREJA: 'cereja', ESSENCIA: 'essência', LIQUIDO: 'líquido',
  DESCARTAVEL: 'descartável', ORGANICO: 'orgânico', GUARDANAPO: 'guardanapo', CAMARAO: 'camarão',
  FRANGO: 'frango', SALSICHA: 'salsicha', PRESUNTO: 'presunto', BACON: 'bacon', TOMATE: 'tomate',
  CEBOLA: 'cebola', MOLHO: 'molho', MILHO: 'milho', MELANCIA: 'melancia', MARACUJA: 'maracujá',
  ABACAXI: 'abacaxi', LIMA: 'lima', SORVETE: 'sorvete', PISTACHE: 'pistache', AVELA: 'avelã',
};

/** Marcas comuns (cupom costuma trazer). Frases com mais de uma palavra primeiro. */
const MARCAS_FRASES = [
  ['DONA', 'BENTA'], ['TIO', 'JOAO'], ['DR', 'OETKER'], ['SANTA', 'AMALIA'], ['DA', 'BARRA'],
  ['ALTO', 'ALEGRE'], ['COCA', 'COLA'], ['CACAU', 'SHOW'], ['LA', 'VIOLETERA'], ['MAIS', 'VITA'],
];
const MARCAS = new Set([
  'MOCA', 'NESTLE', 'UNIAO', 'LIZA', 'ITAMBE', 'PIRACANJUBA', 'ELEGE', 'PARMALAT', 'QUATA',
  'DANONE', 'VIGOR', 'BATAVO', 'TIROL', 'PRESIDENT', 'AVIACAO', 'QUALY', 'DORIANA', 'DELICIA',
  'SADIA', 'PERDIGAO', 'SEARA', 'AURORA', 'FRIBOI', 'RENATA', 'CAMIL', 'KNORR', 'MAGGI', 'ARCOR',
  'GAROTO', 'HARALD', 'MELKEN', 'NEUGEBAUER', 'SICAO', 'CALLEBAUT', 'MAVALERIO', 'FLEISCHMANN',
  'ROYAL', 'OETKER', 'APTI', 'YOKI', 'KITANO', 'SINHA', 'SOYA', 'COCAMAR', 'CAMPONESA', 'MOLICO',
  'NINHO', 'GLORIA', 'ITALAC', 'BETANIA', 'MARATA', 'CARAMURU', 'VILMA', 'ANACONDA', 'GUARANI',
  'CARAVELAS', 'PRIMOR', 'MEDALHA', 'BAUDUCCO', 'TRIANGULO', 'NUTELLA', 'FERRERO', 'HERSHEYS',
  'LACTA', 'NEGRESCO', 'OREO', 'MAIZENA', 'KIMIMO', 'TODDY', 'NESCAU', 'MOKA', 'PILAO', 'MELITTA',
  'TRES', 'CORACOES', 'DULCORA', 'MARIZA', 'EMBALIXO', 'PRAFESTA', 'ULTRAFEST', 'GALVANOTEK',
  'PRAFESTA', 'MAGO', 'CRISTALCOPO', 'COPOBRAS', 'TOTALPLAST', 'PLASTILANIA', 'MAMMA', 'QUALITA',
  'GREAT', 'VALUE', 'TAEQ', 'DOVE', 'SELETA', 'ATIVA', 'COLORADO', 'CRISTAL', 'GUARANI',
]);
// CRISTAL é marca e tipo de açúcar: só tira se não for o 2º token de "AÇÚCAR CRISTAL".

/** Começo do nome que indica embalagem. */
const PALAVRAS_EMBALAGEM = new Set([
  'EMB', 'EMBALAGEM', 'POTE', 'POTES', 'FORMINHA', 'FORMINHAS', 'CAIXA', 'CAIXAS', 'CX', 'SACO',
  'SACOS', 'SACOLA', 'SACOLAS', 'TAMPA', 'TAMPAS', 'COPO', 'COPOS', 'BANDEJA', 'BANDEJAS',
  'MARMITEX', 'MARMITA', 'GUARDANAPO', 'GUARDANAPOS', 'PALITO', 'PALITOS', 'CANUDO', 'CANUDOS',
  'ETIQUETA', 'ETIQUETAS', 'FITA', 'FITILHO', 'SAQUINHO', 'SAQUINHOS', 'CUMBUCA', 'TABULEIRO',
  'BLISTER', 'CELOFANE', 'PAPEL', 'FILME', 'ALUMINIO',
]);

/** "PAPEL" só é embalagem com um destes depois (papel higiênico/toalha não). */
const PAPEL_EMBALAGEM = new Set(['MANTEIGA', 'ALUMINIO', 'FILME', 'CHUMBO', 'KRAFT', 'CELOFANE', 'ACOPLADO', 'SEDA', 'VEGETAL']);

/** Limpeza e higiene: nem ingrediente nem embalagem. */
const NAO_ALIMENTO = [
  'DETERGENTE', 'SABAO', 'SABONETE', 'PAPEL HIGIENICO', 'PAPEL HIG', 'PAPEL TOALHA', 'AMACIANTE',
  'DESINFETANTE', 'SHAMPOO', 'XAMPU', 'CONDICIONADOR', 'ESPONJA', 'AGUA SANITARIA', 'ALVEJANTE',
  'LIMPADOR', 'LIMPA ', 'MULTIUSO', 'MULTI USO', 'INSETICIDA', 'DESODORANTE', 'CREME DENTAL',
  'ESCOVA', 'SACO LIXO', 'SACO P LIXO', 'SACO DE LIXO', 'VASSOURA', 'RODO', 'PANO DE CHAO', 'PANO MULTI',
  'CLORO', 'LAVA ROUPA', 'LAVA LOUCA', 'LAVA ROUPAS', 'FRALDA', 'ABSORVENTE', 'AROMATIZADOR',
  'CERA ', 'LUSTRA', 'TIRA MANCHA', 'SAPONACEO', 'ODORIZADOR', 'REPELENTE', 'HIGIENICO',
];

/** true = item de limpeza/higiene (fica "Ignorar" sempre). */
export function pareceNaoAlimento(descricao) {
  const t = ` ${semAcentoUpper(descricao).replace(/[^A-Z0-9]+/g, ' ').trim()} `;
  if (/^ PAPEL (?!(MANTEIGA|ALUMINIO|FILME|CHUMBO|KRAFT|CELOFANE|ACOPLADO|SEDA|VEGETAL)\b)/.test(t)) return true;
  return NAO_ALIMENTO.some((w) => t.includes(` ${w.trim()} `) || (w.endsWith(' ') && t.includes(` ${w}`)));
}

/** Ruído que sai do nome. */
const RUIDO = new Set([
  'UN', 'UND', 'UNID', 'UNIDS', 'UNIDADE', 'UNIDADES', 'PCT', 'PC', 'PCTE', 'PACOTE', 'PCS', 'SC',
  'FD', 'FARDO', 'LT', 'LATA', 'GF', 'GARRAFA', 'TP', 'TIPO', 'KG', 'G', 'GR', 'ML', 'L', 'C', 'S',
  'COM', 'SEM', 'DZ', 'DUZIA', 'BAG', 'REFIL', 'SACHE', 'VD', 'PET',
]);

const UNIDADE_MEDIDA_TXT = {
  G: 'g', GR: 'g', GRS: 'g', GRAMA: 'g', GRAMAS: 'g',
  KG: 'kg', KGS: 'kg', K: 'kg', QUILO: 'kg',
  ML: 'ml', MLS: 'ml',
  L: 'L', LT: 'L', LTS: 'L', LITRO: 'L', LITROS: 'L',
};
const RE_MEDIDA = /(\d+(?:[.,]\d+)?)\s*(KGS?|GRAMAS?|GRS?|G|MLS?|LITROS?|LTS?|LT|L|K)(?![A-Z])/;

function num(s) {
  const n = parseFloat(String(s).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

/** Unidade comercial (uCom) → { tipo: 'medida', un } | { tipo: 'contagem', fator }. */
function lerUnidadeComercial(u) {
  const t = semAcentoUpper(u).replace(/[^A-Z]/g, '');
  if (UNIDADE_MEDIDA_TXT[t] && t !== 'K') return { tipo: 'medida', un: UNIDADE_MEDIDA_TXT[t], sigla: t };
  if (t === 'DZ' || t === 'DUZIA') return { tipo: 'contagem', fator: 12, sigla: t };
  return { tipo: 'contagem', fator: 1, sigla: t }; // UN, CX, PCT, FD, SC, LATA, vazio...
}

function arredQtd(n) {
  return Math.round(n * 1000) / 1000;
}

function capitalizar(s) {
  const t = String(s || '').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/**
 * Interpreta um item da nota.
 * @returns {{ nomeLimpo: string, qtdCompra: number, unidadeCompra: 'g'|'kg'|'ml'|'L'|'un', valorPago: number, tipoSugerido: 'ingrediente'|'embalagem' }}
 */
export function interpretarItemNota(descricao, quantidade, unidade, valor_total) {
  let txt = semAcentoUpper(descricao)
    .replace(/[^A-Z0-9.,/%\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokensOrig = txt.split(/\s+/).filter(Boolean);

  // Pacote: "C/30", "C/ 30", "COM 30", "CX 12 UN", "30UN", "6X1L", "DZ".
  let pacote = 1;
  let multiplo = null; // "6X1L": 6 vezes a medida
  const mx = txt.match(/(\d+)\s*X\s*(\d+(?:[.,]\d+)?)\s*(KGS?|GRS?|G|MLS?|LTS?|LT|L)(?![A-Z])/);
  if (mx) {
    multiplo = Number(mx[1]);
    txt = txt.replace(mx[0], `${mx[2]}${mx[3]}`);
  }
  const mc = txt.match(/\bC\s*\/\s*(\d+)\b/) || txt.match(/\bCOM\s+(\d+)\b/)
    // "CX 12", "FD 6", "PCT 10" (o número não é medida: "PCT 500G" não conta)
    || txt.match(/\b(?:CX|FD|PCT|PC|PAC)\s*(\d+)(?![.,]\d)(?!\s*(?:KGS?|GRS?|G|MLS?|LTS?|LT|L)\b)\b/);
  if (mc) {
    pacote = Number(mc[1]) || 1;
    txt = txt.replace(mc[0], ' ');
  } else {
    const mu = txt.match(/\b(\d+)\s*(?:UN|UND|UNID|UNIDADES?|UNDS?)\b/);
    if (mu) {
      pacote = Number(mu[1]) || 1;
      txt = txt.replace(mu[0], ' ');
    } else if (/\b(DZ|DUZIA)\b/.test(txt)) {
      pacote = 12;
    }
  }
  if (multiplo) pacote *= multiplo;

  // Medida do conteúdo: "395G", "1KG", "900 ML", "1,5L".
  let medida = null;
  const mm = txt.match(RE_MEDIDA);
  if (mm) {
    const v = num(mm[1]);
    const un = UNIDADE_MEDIDA_TXT[mm[2]];
    if (v > 0 && un) medida = { v, un, txt: mm[0] };
    txt = txt.replace(mm[0], ' ');
  }

  let tokens = txt.replace(/[.,/%]/g, ' ').split(/\s+/).filter(Boolean);

  // Tipo: a primeira palavra diz se é embalagem ("CX" só se não vier número depois).
  const primeiro = tokens[0] || '';
  const naoAlimento = pareceNaoAlimento(descricao);
  const ehEmbalagem = !naoAlimento && PALAVRAS_EMBALAGEM.has(primeiro)
    && !(primeiro === 'CX' && /^\d/.test(tokensOrig[1] || ''))
    && !(primeiro === 'PAPEL' && !PAPEL_EMBALAGEM.has(tokens[1] || ''));
  const tipoSugerido = ehEmbalagem ? 'embalagem' : 'ingrediente';

  // Marcas (frases e palavras soltas).
  for (const frase of MARCAS_FRASES) {
    for (let i = 0; i + frase.length <= tokens.length; i++) {
      if (frase.every((p, k) => tokens[i + k] === p)) { tokens.splice(i, frase.length); break; }
    }
  }
  tokens = tokens.filter((t, i) => {
    if (!MARCAS.has(t)) return true;
    if (t === 'CRISTAL' && i > 0 && tokens[i - 1] === 'ACUCAR') return true;
    return i === 0; // a 1ª palavra nunca é marca ("NESCAU" sozinho fica)
  });

  // Ruído, números soltos e "N5" → "nº 5".
  const partes = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'CX') { if (i === 0 && ehEmbalagem) partes.push('CX'); continue; }
    if (RUIDO.has(t) && !(ehEmbalagem && i === 0)) {
      if (t === 'PET' && ehEmbalagem) partes.push(t); // "EMB PET" é o material
      continue;
    }
    if (/^N(\d+)$/.test(t)) { partes.push(`Nº${t.slice(1)}`); continue; }
    if (/^T(\d)$/.test(t)) { partes.push(`TIPO${t.slice(1)}`); continue; }
    if (/^\d+$/.test(t)) continue;
    partes.push(t);
  }

  // Abreviações: frases, depois palavras; acentos.
  const out = [];
  for (let i = 0; i < partes.length; i++) {
    const frase = ABREV_FRASES.find(([f]) => f.every((p, k) => partes[i + k] === p));
    if (frase) { out.push(frase[1]); i += frase[0].length - 1; continue; }
    const t = partes[i];
    if (/^Nº\d+$/.test(t)) { out.push(`nº ${t.slice(2)}`); continue; }
    if (/^TIPO\d$/.test(t)) { out.push(`tipo ${t.slice(4)}`); continue; }
    if (ABREV[t]) { out.push(ABREV[t]); continue; }
    if (ACENTOS[t]) { out.push(ACENTOS[t]); continue; }
    out.push(t.toLowerCase());
  }
  // Embalagem guarda a capacidade no nome ("Pote 250 ml" ≠ "Pote 500 ml").
  if (ehEmbalagem && medida) out.push(`${String(medida.v).replace('.', ',')} ${medida.un}`);
  const nomeLimpo = capitalizar(out.join(' ').replace(/\s+/g, ' ').trim()) || capitalizar(String(descricao || '').toLowerCase().trim());

  // Quantidade comprada no modelo do app.
  const q = Number(quantidade) > 0 ? Number(quantidade) : 1;
  let uc = lerUnidadeComercial(unidade);
  // Auditoria 12/2026: "LT" na nota costuma ser LATA ("LEITE COCO 200ML",
  // 24 LT = 24 latas de 200 ml = 4,8 L, não 24 L). Com a medida na descrição,
  // LT conta latas; "L" também, se a quantidade for inteira (12 L de um item
  // "900ML" são 12 frascos). Sem medida na descrição, ou "L" fracionado
  // (1,5 L a granel), continua litro.
  if (uc.tipo === 'medida' && medida && (uc.sigla === 'LT' || (uc.sigla === 'L' && Number.isInteger(q)))) {
    uc = { tipo: 'contagem', fator: 1, sigla: uc.sigla };
  }
  // A unidade que já traz o fator (DZ) manda: o "DZ"/"C/12" da descrição não multiplica de novo.
  if (uc.tipo === 'contagem' && uc.fator > 1) pacote = 1;
  let qtdCompra;
  let unidadeCompra;
  if (ehEmbalagem) {
    qtdCompra = q * (uc.tipo === 'contagem' ? uc.fator * pacote : 1);
    unidadeCompra = 'un';
  } else if (uc.tipo === 'medida') {
    qtdCompra = q; // vendido a granel: 1,235 KG
    unidadeCompra = uc.un;
  } else if (medida) {
    qtdCompra = q * uc.fator * pacote * medida.v;
    unidadeCompra = medida.un;
  } else {
    qtdCompra = q * uc.fator * pacote;
    unidadeCompra = 'un';
  }

  const vt = Number(valor_total);
  return {
    nomeLimpo,
    qtdCompra: arredQtd(qtdCompra),
    unidadeCompra,
    valorPago: Number.isFinite(vt) && vt > 0 ? roundMoney(vt) : 0,
    tipoSugerido,
    naoAlimento,
  };
}

// ---------- correspondência ----------

const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'em', 'com', 'sem', 'para', 'e', 'a', 'o', 'p', 'c']);
/** Qualificadores: pesam pouco (ovo branco ≈ ovo; açúcar refinado ≈ açúcar). */
const QUALIF = new Set([
  'branco', 'branca', 'vermelho', 'vermelha', 'refinado', 'refinada', 'cristal', 'extra', 'tradicional',
  'integral', 'especial', 'premium', 'tipo', 'grande', 'medio', 'media', 'pequeno', 'pequena', 'comum',
  'fino', 'fina', 'light', 'zero', 'fresco', 'fresca', 'uht', 'natural', 'novo', 'nova', 'organico',
  'caipira', 'puro', 'pura', 'nacional', 'importado', 'selecionado', 'selecionada', 'sache', 'kg', 'un',
  'pct', 'pacote', 'embalagem', 'lata', 'caixinha', 'granel', 'pasteurizado', 'longa', 'vida', 'ml', 'g', 'l',
]);

function radical(t) {
  let s = t;
  if (s.length > 4 && s.endsWith('oes')) s = s.slice(0, -3) + 'ao';
  else if (s.length > 4 && s.endsWith('aes')) s = s.slice(0, -3) + 'ao';
  else if (s.length > 4 && s.endsWith('res')) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith('s')) s = s.slice(0, -1);
  return s;
}

const MARCAS_MIN = new Set([...MARCAS].map((m) => m.toLowerCase()));

function tokensNome(nome) {
  return normalizarNome(nome)
    .split(' ')
    .filter((t) => t && !STOP.has(t) && !MARCAS_MIN.has(t))
    .map((t) => (/^\d+$/.test(t) ? t : radical(t)));
}

function pesoToken(t) {
  return QUALIF.has(t) || /^\d+$/.test(t) ? 0.3 : 1;
}

function tokensIguais(a, b) {
  if (a === b) return 1;
  const [c, l] = a.length <= b.length ? [a, b] : [b, a];
  if (c.length >= 3 && !/^\d+$/.test(c) && l.startsWith(c)) return 0.9; // "cond" ≈ "condensado"
  return 0;
}

/**
 * Similaridade 0..1 entre dois nomes: Dice ponderado nos radicais, com
 * qualificadores pesando 0,3 e desconto quando sobra palavra "forte" de um
 * lado (leite condensado ≠ leite).
 */
export function similaridadeNomes(a, b) {
  const ta = [...new Set(tokensNome(a))];
  const tb = [...new Set(tokensNome(b))];
  if (!ta.length || !tb.length) return 0;
  const usadosB = new Set();
  let soma = 0;
  const casouA = new Set();
  for (const x of ta) {
    let melhor = 0; let idx = -1;
    tb.forEach((y, j) => {
      if (usadosB.has(j)) return;
      const s = tokensIguais(x, y);
      if (s > melhor) { melhor = s; idx = j; }
    });
    if (idx >= 0) {
      usadosB.add(idx);
      casouA.add(x);
      soma += melhor * Math.min(pesoToken(x), pesoToken(tb[idx])) * 2;
    }
  }
  const pa = ta.reduce((s, t) => s + pesoToken(t), 0);
  const pb = tb.reduce((s, t) => s + pesoToken(t), 0);
  let score = soma / (pa + pb);
  const sobraForteA = ta.some((t) => !casouA.has(t) && pesoToken(t) === 1);
  const sobraForteB = tb.some((t, j) => !usadosB.has(j) && pesoToken(t) === 1);
  if (sobraForteA) score *= 0.85;
  if (sobraForteB) score *= 0.85;
  return Math.max(0, Math.min(1, score));
}

export const LIMIAR_CORRESPONDENCIA = 0.6;

function familia(un) {
  const n = String(un || '').toLowerCase();
  if (n === 'ml') return 'volume';
  if (/^unidade|^rolo/i.test(un || '')) return 'unidade';
  if (/^metro/i.test(un || '')) return 'metro';
  return getTipoUnidade(normalizarUnidade(un) || un); // 'peso' | 'volume' | 'unidade'
}

/**
 * Melhor alvo para o item entre os ingredientes (`materias_primas`) e as
 * embalagens da conta. Abaixo do limiar: alvo null (sugerir criar novo).
 * @returns {{ alvo: { tabela: 'materias_primas'|'embalagens', id, nome } | null, confianca: number }}
 */
export function sugerirCorrespondencia(item, materias, embalagens) {
  const nome = item && item.nomeLimpo;
  if (!nome) return { alvo: null, confianca: 0 };
  const famItem = familia(item.unidadeCompra);
  const ehEmb = item.tipoSugerido === 'embalagem';
  let melhor = null;
  const avaliar = (row, tabela) => {
    if (!row || row.id == null || !row.nome) return;
    let s = similaridadeNomes(nome, row.nome);
    if (s <= 0) return;
    if (tabela === 'materias_primas') {
      if (ehEmb) s -= 0.15;
      if (row.unidade_medida) s += familia(row.unidade_medida) === famItem ? 0.05 : -0.1;
    } else {
      s += ehEmb ? 0.05 : -0.15;
    }
    s = Math.max(0, Math.min(1, s));
    const preferida = (tabela === 'embalagens') === ehEmb;
    if (!melhor || s > melhor.s + 1e-9 || (Math.abs(s - melhor.s) < 1e-9 && preferida && !melhor.preferida)) {
      melhor = { s, preferida, alvo: { tabela, id: row.id, nome: row.nome } };
    }
  };
  (materias || []).forEach((r) => avaliar(r, 'materias_primas'));
  (embalagens || []).forEach((r) => avaliar(r, 'embalagens'));
  if (!melhor) return { alvo: null, confianca: 0 };
  const confianca = Math.round(melhor.s * 100) / 100;
  return { alvo: melhor.s >= LIMIAR_CORRESPONDENCIA ? melhor.alvo : null, confianca };
}

// ---------- preço ----------

/** Variação em % (7.15 = +7,15%). null quando não dá para comparar. */
export function variacaoPreco(antigo, novo) {
  const a = Number(antigo);
  const n = Number(novo);
  if (!Number.isFinite(a) || !Number.isFinite(n) || a <= 0 || n < 0) return null;
  return Math.round(((n - a) / a) * 10000) / 100;
}

/** "+7%", "-3%", "0%". */
export function textoVariacao(pct) {
  if (pct == null || !Number.isFinite(pct)) return '';
  const r = Math.round(pct);
  if (r === 0) return '0%';
  return `${r > 0 ? '+' : ''}${r}%`;
}

/**
 * "R$ 4,50 → R$ 4,80". Preço de centavos (abaixo de R$ 0,10, ex.: forminha a
 * R$ 0,055) com 3 casas nos dois lados: com 2 casas "R$ 0,05 → R$ 0,06"
 * parecia +20% quando era +10% (rodada 5, F08).
 */
export function textoAntesDepois(antigo, novo) {
  const a = Number(antigo);
  const n = Number(novo);
  if (!Number.isFinite(a) || !Number.isFinite(n)) return '';
  if (Math.min(a, n) < 0.1) {
    const f = (v) => `R$\u00A0${formatNumberBR(v, 3)}`;
    return `${f(a)} → ${f(n)}`;
  }
  return `${formatCurrency(a)} → ${formatCurrency(n)}`;
}

/** Unidade do contrato ('ml') → unidade do app ('mL'). */
export function unidadeDoApp(un) {
  return normalizarUnidade(un) || 'un';
}

/**
 * Valores para atualizar um ingrediente existente com o item da nota.
 * Mantém a unidade e a perda (fator) do ingrediente: só troca quanto pagou e
 * quanto veio. Unidade de outra família (g × un) não dá: { ok: false, motivo: 'unidade' }.
 * Comparação no tamanho do pacote que a pessoa já tinha cadastrado.
 */
export function planoAtualizacaoInsumo(item, row) {
  if (!item || !row) return { ok: false, motivo: 'erro' };
  const unRow = normalizarUnidade(row.unidade_medida) || 'g';
  const unItem = unidadeDoApp(item.unidadeCompra);
  if (getTipoUnidade(unRow) !== getTipoUnidade(unItem)) return { ok: false, motivo: 'unidade' };
  if (!(item.qtdCompra > 0) || !(item.valorPago > 0)) return { ok: false, motivo: 'valor' };
  const tipo = getTipoUnidade(unRow);
  const qtdNaUnidade = tipo === 'unidade'
    ? item.qtdCompra
    : converterParaBase(item.qtdCompra, unItem) / converterParaBase(1, unRow);
  const qbAntiga = Number(row.quantidade_bruta) || 0;
  const qlAntiga = Number(row.quantidade_liquida) || 0;
  const fator = qbAntiga > 0 && qlAntiga > 0 ? Math.min(1, qlAntiga / qbAntiga) : 1;
  const quantidade_bruta = arredQtd(qtdNaUnidade);
  const quantidade_liquida = arredQtd(qtdNaUnidade * fator);
  const valor_pago = roundMoney(item.valorPago);
  const preco_por_kg = calcPrecoBase(valor_pago, quantidade_liquida, unRow);
  const antigo = Number(row.valor_pago) > 0 && qbAntiga > 0 ? Number(row.valor_pago) : null;
  // Variação calculada SEM arredondar (rodada 5, F08); `novo` arredondado
  // segue para quem precisa de centavos, `novoExato` para o texto.
  const novoExato = antigo != null ? (valor_pago / quantidade_bruta) * qbAntiga : valor_pago;
  const novoMesmoTamanho = roundMoney(novoExato);
  return {
    ok: true,
    valor_pago, quantidade_bruta, quantidade_liquida, unidade_medida: unRow,
    fator_correcao: quantidade_bruta > 0 ? quantidade_liquida / quantidade_bruta : 1,
    preco_por_kg,
    antigo, novo: novoMesmoTamanho, novoExato, pct: antigo != null ? variacaoPreco(antigo, novoExato) : null,
  };
}

/** Valores para atualizar uma embalagem existente (preço do pacote, quantidade, unitário). */
export function planoAtualizacaoEmbalagem(item, row) {
  if (!item || !row) return { ok: false, motivo: 'erro' };
  if (unidadeDoApp(item.unidadeCompra) !== 'un' || /^metro/i.test(row.unidade_medida || '')) {
    return { ok: false, motivo: 'unidade' };
  }
  if (!(item.qtdCompra > 0) || !(item.valorPago > 0)) return { ok: false, motivo: 'valor' };
  const quantidade = item.qtdCompra;
  const preco_embalagem = roundMoney(item.valorPago);
  const preco_unitario = preco_embalagem / quantidade;
  const qAntiga = Number(row.quantidade) || 0;
  const antigo = Number(row.preco_embalagem) > 0 && qAntiga > 0 ? Number(row.preco_embalagem) : null;
  const novoExato = antigo != null ? preco_unitario * qAntiga : preco_embalagem;
  const novo = roundMoney(novoExato);
  return {
    ok: true, quantidade, preco_embalagem, preco_unitario,
    unidade_medida: row.unidade_medida || 'Unidades',
    antigo, novo, novoExato, pct: antigo != null ? variacaoPreco(antigo, novoExato) : null,
  };
}

/** Valores para criar ingrediente novo com o item. */
export function novoInsumoDoItem(item) {
  const unidade_medida = unidadeDoApp(item.unidadeCompra);
  const q = item.qtdCompra > 0 ? item.qtdCompra : 1;
  const valor_pago = roundMoney(item.valorPago || 0);
  return {
    nome: item.nomeLimpo, unidade_medida, quantidade_bruta: q, quantidade_liquida: q,
    fator_correcao: 1, valor_pago, preco_por_kg: calcPrecoBase(valor_pago, q, unidade_medida),
  };
}

/** Valores para criar embalagem nova com o item. */
export function novaEmbalagemDoItem(item) {
  const quantidade = item.qtdCompra > 0 && unidadeDoApp(item.unidadeCompra) === 'un' ? item.qtdCompra : 1;
  const preco_embalagem = roundMoney(item.valorPago || 0);
  return {
    nome: item.nomeLimpo, quantidade, unidade_medida: 'Unidades', preco_embalagem,
    preco_unitario: preco_embalagem / quantidade,
  };
}

// ---------- categoria sugerida ----------

const GRUPOS_CATEGORIA = [
  { chaves: ['leite', 'creme', 'manteiga', 'queijo', 'requeijao', 'iogurte', 'nata', 'margarina', 'mucarela'], cats: ['latic', 'leite', 'frio'] },
  { chaves: ['chocolate', 'cacau', 'achocolatado', 'granulado', 'cobertura'], cats: ['chocolate', 'cacau', 'confeit', 'doce'] },
  { chaves: ['farinha', 'amido', 'fuba', 'aveia', 'fermento', 'bicarbonato', 'acucar', 'arroz', 'feijao'], cats: ['seco', 'mercearia', 'farinha', 'graos', 'basico'] },
  { chaves: ['ovo'], cats: ['ovo'] },
  { chaves: ['oleo', 'azeite', 'gordura'], cats: ['oleo', 'gordura'] },
  { chaves: ['frango', 'carne', 'bacon', 'presunto', 'linguica', 'salsicha', 'calabresa', 'peito'], cats: ['carne', 'frio', 'proteina', 'acougue'] },
  { chaves: ['morango', 'banana', 'limao', 'maracuja', 'abacaxi', 'coco', 'uva', 'manga', 'laranja', 'maca'], cats: ['fruta', 'hortifruti'] },
  { chaves: ['tomate', 'cebola', 'alho', 'batata', 'cenoura', 'alface', 'pimentao'], cats: ['legume', 'verdura', 'hortifruti', 'vegeta'] },
];

/** id da categoria da conta que combina com o nome (ou null). */
export function sugerirCategoria(nomeLimpo, categorias) {
  const toks = tokensNome(nomeLimpo);
  if (!toks.length || !Array.isArray(categorias) || !categorias.length) return null;
  for (const g of GRUPOS_CATEGORIA) {
    if (!toks.some((t) => g.chaves.some((c) => t === radical(c) || t.startsWith(radical(c))))) continue;
    const cat = categorias.find((c) => {
      const n = normalizarNome(c && c.nome);
      return n && g.cats.some((k) => n.includes(k));
    });
    if (cat) return cat.id;
  }
  return null;
}

// ---------- mesmo destino duas vezes ----------

function familiaCompra(un) {
  return getTipoUnidade(unidadeDoApp(un)); // 'peso' | 'volume' | 'unidade'
}

/**
 * Soma itens da nota que vão para o mesmo destino numa compra só. Unidades da
 * mesma família (g + kg, ml + L) viram a base (g, ml); famílias diferentes não
 * somam (devolve null).
 */
export function somarItensNota(its) {
  const lista = (its || []).filter(Boolean);
  if (!lista.length) return null;
  if (lista.length === 1) return lista[0];
  const fam = familiaCompra(lista[0].unidadeCompra);
  if (lista.some((i) => familiaCompra(i.unidadeCompra) !== fam)) return null;
  const mesmas = lista.every((i) => i.unidadeCompra === lista[0].unidadeCompra);
  let unidadeCompra = lista[0].unidadeCompra;
  let qtd;
  if (mesmas || fam === 'unidade') {
    qtd = lista.reduce((s, i) => s + (Number(i.qtdCompra) || 0), 0);
  } else {
    unidadeCompra = fam === 'peso' ? 'g' : 'ml';
    qtd = lista.reduce((s, i) => s + converterParaBase(Number(i.qtdCompra) || 0, unidadeDoApp(i.unidadeCompra)), 0);
  }
  return {
    ...lista[0],
    qtdCompra: arredQtd(qtd),
    unidadeCompra,
    valorPago: roundMoney(lista.reduce((s, i) => s + (Number(i.valorPago) || 0), 0)),
    somados: lista.length,
  };
}

/** Chave do destino de uma linha da revisão (null = ignorar). */
export function chaveDestino(linha) {
  const a = linha && linha.acao;
  if (!a || a.tipo === 'ignorar') return null;
  const fam = familiaCompra(linha.it && linha.it.unidadeCompra);
  if (a.tipo === 'atualizar' && a.alvo) return `${a.alvo.tabela}:${a.alvo.id}|${fam}`;
  return `${a.tipo}:${normalizarNome(linha.it && linha.it.nomeLimpo)}|${fam}`;
}

/**
 * Agrupa as linhas (`{ key, it, acao }`) que vão para o mesmo ingrediente ou
 * embalagem (ou o mesmo nome novo): uma gravação e um histórico por grupo.
 * @returns {Array<{ chave, acao, it, linhas }>} na ordem da 1ª aparição
 */
export function agruparLinhasNota(linhas) {
  const grupos = new Map();
  for (const l of linhas || []) {
    const chave = chaveDestino(l);
    if (!chave) continue;
    if (!grupos.has(chave)) grupos.set(chave, { chave, acao: l.acao, linhas: [] });
    grupos.get(chave).linhas.push(l);
  }
  return [...grupos.values()].map((g) => ({ ...g, it: somarItensNota(g.linhas.map((l) => l.it)) }));
}

// ---------- ação inicial de cada linha ----------

export const LIMITE_VARIACAO = 50; // % acima disso: "Confira a quantidade"

/**
 * Ação inicial de uma linha da revisão. Na dúvida, "ignorar" (nunca duplica):
 *  - limpeza/higiene ou sem valor → ignorar;
 *  - casou e a unidade bate → atualizar; variação > 50% → ignorar até confirmar;
 *  - casou mas a unidade é de outra família → ignorar ("Unidade diferente de X");
 *  - não casou → ignorar, marcado como novo (o "Criar todos os itens novos" vira).
 * @param rowAlvo linha do banco do alvo sugerido (materias_primas ou embalagens)
 * @returns {{ acao, plano, motivo: null|'nao_alimento'|'sem_valor'|'unidade'|'variacao'|'novo', alvo }}
 */
export function decidirAcaoInicial(it, sugestao, rowAlvo) {
  const alvo = sugestao && sugestao.alvo ? sugestao.alvo : null;
  if (it.naoAlimento) return { acao: { tipo: 'ignorar' }, plano: null, motivo: 'nao_alimento', alvo: null };
  if (!(it.valorPago > 0)) return { acao: { tipo: 'ignorar' }, plano: null, motivo: 'sem_valor', alvo: null };
  if (!alvo) return { acao: { tipo: 'ignorar' }, plano: null, motivo: 'novo', alvo: null };
  const plano = alvo.tabela === 'materias_primas' ? planoAtualizacaoInsumo(it, rowAlvo) : planoAtualizacaoEmbalagem(it, rowAlvo);
  if (!plano || !plano.ok) return { acao: { tipo: 'ignorar' }, plano: null, motivo: 'unidade', alvo };
  if (plano.pct != null && Math.abs(plano.pct) > LIMITE_VARIACAO) {
    return { acao: { tipo: 'ignorar' }, plano, motivo: 'variacao', alvo };
  }
  return { acao: { tipo: 'atualizar', alvo }, plano, motivo: null, alvo };
}

/** "Criar todos os itens novos": linhas novas e ignoradas viram criar; limpeza fica de fora. */
export function aplicarCriarTodos(linhas) {
  return (linhas || []).map((l) => {
    if (l.motivo !== 'novo' || l.acao.tipo !== 'ignorar' || (l.it && l.it.naoAlimento) || !(l.it && l.it.valorPago > 0)) return l;
    return { ...l, acao: { tipo: l.it.tipoSugerido === 'embalagem' ? 'criar_embalagem' : 'criar_ingrediente' } };
  });
}

/** Quantas linhas o "Criar todos os itens novos" mudaria. */
export function contarNovosParaCriar(linhas) {
  return (linhas || []).filter((l) => l.motivo === 'novo' && l.acao.tipo === 'ignorar' && l.it && !l.it.naoAlimento && l.it.valorPago > 0).length;
}

/**
 * Linhas da tela de revisão (ImportarNotaScreen) a partir dos itens que a
 * função ler-nota devolve: interpreta cada item, acha o ingrediente/embalagem
 * da conta e decide a ação inicial. Testado com NF-e sintética em
 * __tests__/notaFiscalXml.test.mjs.
 */
export function montarLinhasRevisao(itens, materias, embalagens, maxItens = 150) {
  const mats = materias || [];
  const embs = embalagens || [];
  const mp = new Map(mats.map((r) => [r.id, r]));
  const emb = new Map(embs.map((r) => [r.id, r]));
  return (itens || []).slice(0, maxItens).map((bruto, i) => {
    const it = interpretarItemNota(bruto.descricao, bruto.quantidade, bruto.unidade, bruto.valor_total);
    if (!(it.valorPago > 0) && Number(bruto.valor_unitario) > 0) {
      it.valorPago = Math.round(Number(bruto.valor_unitario) * (Number(bruto.quantidade) || 1) * 100) / 100;
    }
    const sug = sugerirCorrespondencia(it, mats, embs);
    const row = sug.alvo ? (sug.alvo.tabela === 'materias_primas' ? mp.get(sug.alvo.id) : emb.get(sug.alvo.id)) : null;
    const d = decidirAcaoInicial(it, sug, row);
    return {
      key: `${i}-${bruto.descricao}`, descricao: String(bruto.descricao || ''), it,
      acao: d.acao, plano: d.plano, motivo: d.motivo, alvoSugerido: d.alvo, confianca: sug.confianca,
    };
  });
}
