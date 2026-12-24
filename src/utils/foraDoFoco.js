/**
 * Revisão UX 1.0.1 (9): na web, o conteúdo esmaecido da Home (foco na trilha)
 * ainda recebia o Tab do teclado. Com o foco ativo o nó DOM ganha
 * aria-hidden="true" e `inert` (sem foco, sem clique, fora do leitor de tela);
 * ao sair do foco os dois saem. Puro: recebe o nó (ou null no nativo).
 */
export function aplicarForaDoFoco(no, ativo) {
  if (!no || typeof no.setAttribute !== 'function' || typeof no.removeAttribute !== 'function') return false;
  if (ativo) {
    no.setAttribute('aria-hidden', 'true');
    no.setAttribute('inert', '');
  } else {
    no.removeAttribute('aria-hidden');
    no.removeAttribute('inert');
  }
  return true;
}
