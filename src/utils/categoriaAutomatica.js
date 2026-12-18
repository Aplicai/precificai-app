/**
 * categoriaAutomatica — categoria do produto pelo nome (rodada 4, B10).
 *
 * Produto que nasce no onboarding, no "Montar com IA" ou no Preço rápido caía
 * em "Sem categoria". Aqui uma heurística local (sem IA) escolhe Doces,
 * Bolos, Salgados... e, se já existe uma categoria com esse nome na conta, ela
 * é reaproveitada. Testado em __tests__/categoriaAutomatica.test.mjs.
 */
import { normTexto } from './montarReceita';

// Ordem importa: o primeiro que bate ganha ("torta de frango" é Salgados).
const REGRAS = [
  ['Bebidas', /\b(suco|refri|refrigerante|cafe|cha|agua|vitamina|milk ?shake|smoothie|drink|caipirinha|limonada|cerveja)\b/],
  ['Marmitas', /\b(marmita|marmitex|quentinha|prato feito|pf|executivo|refeicao|fit)\b/],
  ['Pizzas', /\bpizza/],
  ['Lanches', /\b(hamburguer|burger|lanche|sanduiche|hot ?dog|cachorro quente|x ?(tudo|salada|bacon|burguer)|wrap|tapioca|crepe)\b/],
  ['Salgados', /\b(coxinha|empada|empadinha|esfiha|esfirra|pastel|quibe|kibe|risole|enroladinho|bolinha de queijo|salgad|pao de queijo|torta salgada|quiche|frango|carne|calabresa|presunto|lasanha|escondidinho)\b/],
  ['Bolos', /\b(bolo|cupcake|naked|pao de lo|rocambole)\b/],
  ['Tortas', /\b(torta|cheesecake|pave|banoffee)\b/],
  ['Pães', /\b(pao|paes|baguete|brioche|focaccia|bisnaga)\b/],
  ['Doces', /\b(brigadeiro|beijinho|bombom|trufa|doce|docinho|cajuzinho|bem casado|pudim|mousse|brownie|cookie|biscoito|alfajor|pe de moleque|cocada|palha italiana|sorvete|picole|geladinho|chup chup|acai|gelatina|merengue|suspiro|macaron|donut|sonho|churros|pipoca)\b/],
];

/** Nome da categoria sugerida para o produto, ou null se nenhuma regra bater. */
export function categoriaPorNome(nome) {
  const t = normTexto(nome);
  if (!t) return null;
  const r = REGRAS.find(([, re]) => re.test(t));
  return r ? r[0] : null;
}

/**
 * Categoria existente com o mesmo nome (sem acento/caixa), ou null.
 * `categorias` = linhas de categorias_produtos ({ id, nome }).
 */
export function categoriaExistente(categorias, nomeCategoria) {
  const alvo = normTexto(nomeCategoria);
  if (!alvo) return null;
  return (categorias || []).find((c) => normTexto(c?.nome) === alvo) || null;
}

/**
 * Plano para "Organizar em categorias": para cada produto sem categoria cuja
 * categoria dá para adivinhar, devolve { produtoId, categoria }. Só faz sentido
 * oferecer o botão com 2 ou mais.
 */
export function planoOrganizarCategorias(produtos) {
  return (produtos || [])
    .filter((p) => !p?.categoria_id)
    .map((p) => ({ produtoId: p.id, categoria: categoriaPorNome(p.nome) }))
    .filter((x) => x.categoria);
}
