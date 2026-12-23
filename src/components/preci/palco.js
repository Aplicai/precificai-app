/**
 * Palco da Precí: regra pura (sem React) de "no máximo UMA Precí visível"
 * (regra 2 do Erick; tour desktop v6: 020, 025, 028, 034, 045, 060, 067, 081).
 *
 * - Precí de janela (diálogo, folha de ajuda, sheet, modal de formulário) se
 *   registra enquanto aparece (`abrirJanela`). Janelas empilhadas: só a do
 *   topo (a última aberta) mostra a Precí.
 * - Precí da página (faixa, dica da tela, trilha, companheira) some enquanto
 *   houver qualquer janela com Precí aberta, e também quando a tela dela não
 *   está em foco (formulário aberto por cima como transparentModal).
 *
 * Store no nível do módulo + Set de ouvintes (mesmo padrão de useListDensity).
 * Testes: __tests__/preciPalco.test.mjs
 */

let seq = 0;
const pilha = [];
const ouvintes = new Set();

function avisar() {
  ouvintes.forEach((fn) => {
    try { fn(); } catch { /* ouvinte quebrado não derruba os outros */ }
  });
}

/** Registra uma janela com Precí. Devolve o id (use em fecharJanela). */
export function abrirJanela() {
  seq += 1;
  pilha.push(seq);
  avisar();
  return seq;
}

export function fecharJanela(id) {
  const i = pilha.indexOf(id);
  if (i < 0) return;
  pilha.splice(i, 1);
  avisar();
}

/** Id da janela de cima (a única que mostra a Precí), ou null. */
export function janelaNoTopo() {
  return pilha.length ? pilha[pilha.length - 1] : null;
}

export function temJanela() {
  return pilha.length > 0;
}

/** Ouve mudanças na pilha. Devolve a função que para de ouvir. */
export function ouvirPalco(fn) {
  ouvintes.add(fn);
  return () => { ouvintes.delete(fn); };
}

/**
 * A Precí aparece agora?
 * @param {object} p
 * @param {'janela'|'pagina'|'livre'} p.modo  livre = sempre (quem chama decide)
 * @param {number|null} [p.id]   id da janela (modo janela)
 * @param {boolean} [p.focada=true] a tela dela está em foco
 */
export function preciVisivel({ modo, id = null, focada = true } = {}) {
  if (modo === 'livre') return true;
  if (modo === 'janela') return id != null && janelaNoTopo() === id;
  return focada !== false && !temJanela();
}

/** Só para testes. */
export function _zerarPalco() {
  pilha.length = 0;
  ouvintes.clear();
}
