/**
 * "Toque/tocar" no celular, "Clique/clicar" no computador (tour desktop v6:
 * 003, 007, 008, 010, 065, 069, 070, 074, 076, 082, 085).
 *
 * - trocarToquePorClique(texto): regra pura, mantém maiúsculas ("Toque no" →
 *   "Clique no", "TOQUE" → "CLIQUE", "é só tocar nele" → "é só clicar nele").
 *   Só troca a palavra inteira (estoque, retoque ficam como estão).
 * - usaClique(): web com mouse (ponteiro fino) ou sem tela de toque. Celular,
 *   tablet e os apps nativos continuam com "toque".
 * - verboDoAparelho(texto): aplica a troca só quando usaClique().
 *
 * Sem import de react-native (testado em __tests__/verboToque.test.mjs): o
 * nativo não tem `document`, então cai sempre no "toque".
 */

const MAPA = {
  toque: 'clique',
  toques: 'cliques',
  toquei: 'cliquei',
  toquem: 'cliquem',
  tocar: 'clicar',
  tocando: 'clicando',
  tocou: 'clicou',
  toca: 'clica',
};

const RE = /(^|[^0-9A-Za-zÀ-ÿ])(toques|toquei|toquem|toque|tocar|tocando|tocou|toca)(?![0-9A-Za-zÀ-ÿ])/gi;

function mesmaCaixa(original, novo) {
  if (original === original.toUpperCase()) return novo.toUpperCase();
  if (original[0] === original[0].toUpperCase()) return novo[0].toUpperCase() + novo.slice(1);
  return novo;
}

export function trocarToquePorClique(texto) {
  if (typeof texto !== 'string' || !texto) return texto;
  return texto.replace(RE, (_, antes, palavra) => antes + mesmaCaixa(palavra, MAPA[palavra.toLowerCase()]));
}

/**
 * @param {object} [amb] ambiente (testes); padrão: o navegador de verdade
 * @param {boolean} [amb.web]
 * @param {boolean|null} [amb.ponteiroFino] matchMedia('(pointer: fine)'); null = não sabe
 * @param {boolean} [amb.temToque]
 * @param {number} [amb.largura]
 */
export function usaClique(amb) {
  const a = amb || ambienteAtual();
  if (!a.web) return false;
  if (a.ponteiroFino === true) return true;
  if (!a.temToque) return true;
  // Sem saber o ponteiro: tela larga conta como computador.
  return a.ponteiroFino == null && (a.largura || 0) >= 1024;
}

function ambienteAtual() {
  const w = typeof window !== 'undefined' ? window : null;
  const web = !!w && typeof document !== 'undefined' && typeof w.innerWidth === 'number';
  if (!web) return { web: false };
  let ponteiroFino = null;
  try {
    if (typeof w.matchMedia === 'function') ponteiroFino = !!w.matchMedia('(pointer: fine)').matches;
  } catch { ponteiroFino = null; }
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const temToque = ('ontouchstart' in w) || (Number(nav.maxTouchPoints) || 0) > 0;
  return { web, ponteiroFino, temToque, largura: w.innerWidth };
}

export function verboDoAparelho(texto, amb) {
  return usaClique(amb) ? trocarToquePorClique(texto) : texto;
}
