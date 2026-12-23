/**
 * Cor de cada categoria de produto: UMA fonte para Produtos, Ranking, Lista de
 * compras, Fichas técnicas e Atualizar preços (tour desktop v6: 080, 086, 091).
 *
 * Antes cada tela pintava pela POSIÇÃO da categoria na própria lista, e a
 * lista muda de tela para tela ("Doces" azul em Produtos e laranja no
 * Ranking; "Sem categoria" cinza, azul, amarela ou verde). Agora a cor sai do
 * NOME (o que todas as telas têm), então a mesma categoria tem a mesma cor em
 * todo lugar. "Sem categoria" é sempre cinza e "Combos", sempre a mesma.
 *
 * Puro (sem React): __tests__/corCategoria.test.mjs.
 */

export const PALETA_CATEGORIAS = [
  '#004d47', '#265bb0', '#e3b842', '#e3704d', '#6a4fb0',
  '#2d9a8c', '#c4532d', '#8b6cc1', '#d4a843', '#3d7ab5',
  '#5c8a4f', '#b84c65',
];

export const COR_SEM_CATEGORIA = '#9AA5A3';
export const COR_COMBOS = '#8b6cc1';

function normalizar(nome) {
  return String(nome == null ? '' : nome)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Sem nome, "Sem categoria" ou "Outros" (o grupo de quem não tem categoria). */
export function ehSemCategoria(nome) {
  const n = normalizar(nome);
  return !n || n === 'sem categoria' || n === 'null' || n === 'undefined';
}

/** Hash estável (FNV-1a 32 bits) do nome normalizado. */
function hash(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Cor da categoria pelo nome (mesma em todas as telas). */
export function corDaCategoria(nome) {
  if (ehSemCategoria(nome)) return COR_SEM_CATEGORIA;
  const n = normalizar(nome);
  if (n === 'combos' || n === 'combos / kits' || n === 'combos delivery') return COR_COMBOS;
  return PALETA_CATEGORIAS[hash(n) % PALETA_CATEGORIAS.length];
}
