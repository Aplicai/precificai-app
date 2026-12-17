/**
 * Receita base × produto vendido (rodada 3 de UX, 17/12/2026).
 *
 * "Massa de brigadeiro", "ganache", "recheio de ninho", "molho de tomate" são
 * RECEITAS BASE: vão dentro de outros produtos e moram na aba Receitas.
 * "Brigadeiro de 25 g", "bolo de pote 250 ml", "marmita 500 g" são PRODUTOS
 * vendidos: seguem para o cálculo do preço.
 *
 * Heurística local, pura e testada (__tests__/tipoPedido.test.mjs), usada
 * antes de chamar a IA. A edge function `montar-receita` também devolve
 * `tipo: 'base' | 'produto'` (quando publicada); a tela junta as duas.
 */

function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Começo do nome que quase sempre é receita base.
const INICIO_BASE = [
  'massa', 'massas', 'ganache', 'recheio', 'recheios', 'cobertura', 'coberturas', 'calda', 'caldas',
  'molho', 'molhos', 'creme de confeiteiro', 'creme confeiteiro', 'creme belga', 'creme base',
  'base de', 'base para', 'base pra', 'fundo de', 'caldo de', 'caldo base', 'chantilly', 'chantili',
  'glace', 'glacê', 'fondant', 'pasta americana', 'merengue', 'praline', 'pralinê', 'crocante de',
  'farofa doce', 'pao de lo', 'pao de lo de', 'marinada', 'tempero', 'tempero caseiro', 'mousse base',
  'brigadeiro de enrolar', 'brigadeiro para rechear', 'brigadeiro de rechear', 'brigadeiro para recheio',
  'ganache de', 'buttercream', 'creme de manteiga', 'massa base', 'massa pronta', 'calda de',
];

// Palavras que, em qualquer lugar, indicam receita base ("para rechear").
const MEIO_BASE = /\b(para|pra) (rechear|recheio|cobrir|cobertura|montar|confeitar)\b|\b(massa|receita) base\b/;

// Sinais de produto vendido: tamanho/peso da porção, embalagem de venda.
const TAMANHO = /\b\d+([.,]\d+)?\s?(g|gr|grs|gramas?|kg|ml|l|litros?|cm)\b/;
// Só embalagem/porção de venda: nome de produto ("massa de PIZZA") não conta.
const VENDA = /\b(pote|potes|fatia|fatias|copo|copos|marmita|marmitas|marmitex|caixa|caixinha|cento|centos|unidade|unidades|kit|kits|combo|combos|cesta|cestas|porcao|porcoes|cone|cones|taca|tacas|pedaco|pedacos|mini|duzia|duzias)\b/;

/**
 * @param {string} texto o que a pessoa escreveu ("Massa de brigadeiro")
 * @returns {{ tipo: 'base'|'produto', certeza: 'alta'|'baixa' }}
 *   certeza 'alta' = a tela pode perguntar; 'baixa' = segue como produto.
 */
export function classificarPedido(texto) {
  const t = norm(texto);
  if (!t) return { tipo: 'produto', certeza: 'baixa' };
  const comecaBase = INICIO_BASE.some((p) => {
    const k = norm(p);
    return t === k || t.startsWith(`${k} `);
  });
  const meioBase = MEIO_BASE.test(t);
  const venda = VENDA.test(t) || TAMANHO.test(t);
  if ((comecaBase || meioBase) && !venda) return { tipo: 'base', certeza: 'alta' };
  // "Recheio de ninho 500 g": base com tamanho (quem vende recheio pronto
  // existe, mas é raro). Pergunta, sem afirmar.
  if (comecaBase && venda && !VENDA.test(t)) return { tipo: 'base', certeza: 'baixa' };
  return { tipo: 'produto', certeza: venda ? 'alta' : 'baixa' };
}

/** Junta o que a heurística acha com o que a IA disse ('base'|'produto'|null). */
export function tipoFinal(local, tipoIA) {
  if (tipoIA === 'base' || tipoIA === 'produto') {
    // A heurística com tamanho/embalagem de venda manda: "brigadeiro de 25 g" é produto.
    if (local?.tipo === 'produto' && local?.certeza === 'alta') return 'produto';
    return tipoIA;
  }
  return local?.tipo === 'base' ? 'base' : 'produto';
}

/** Frase da tela quando parece receita base. */
export const FRASE_BASE = 'Isso parece uma receita base, que vai dentro de outros produtos.';
