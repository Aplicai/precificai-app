/**
 * Regras puras de movimento (rodada UX 1.0.1).
 * - "Reduzir movimento" do sistema desliga toda animação.
 * - O que a pessoa vê muitas vezes anima menos: completa nas 3 primeiras, depois discreta.
 * O hook que lê a preferência do sistema fica em src/hooks/useReduzirMovimento.js.
 */
export const VEZES_COMPLETA = 3;
export const PREFIXO_USO = '@movimento:uso:';

/** 'completa' | 'discreta' | 'nenhuma' */
export function nivelDeAnimacao(vezes, reduzir) {
  if (reduzir) return 'nenhuma';
  const n = Number.isFinite(vezes) && vezes > 0 ? vezes : 0;
  return n < VEZES_COMPLETA ? 'completa' : 'discreta';
}

/**
 * Soma 1 ao contador de uso da chave e devolve o total ANTES desta vez
 * (0 na primeira). `storage` é o AsyncStorage (getItem/setItem). Nunca lança:
 * se o storage falhar, devolve 0 (anima completo, que é o seguro).
 */
export async function registrarUso(chave, storage) {
  try {
    const k = PREFIXO_USO + chave;
    const atual = parseInt((await storage.getItem(k)) || '0', 10);
    const antes = Number.isFinite(atual) && atual > 0 ? atual : 0;
    await storage.setItem(k, String(antes + 1));
    return antes;
  } catch {
    return 0;
  }
}
