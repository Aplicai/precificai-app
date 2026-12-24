/**
 * Web não tem "puxar para atualizar". Ao voltar para a aba (visibilitychange
 * → visible), limpa o cache de leitura de 45 s para mostrar o que mudou em
 * outro aparelho. Instalado uma vez (App.js, só na web). Puro: o document e a
 * limpeza são injetados (testado em __tests__/limparAoVoltar.test.mjs).
 * Revisão UX 1.0.1, #3.
 */
let instalado = false;

export function instalarLimpezaAoVoltar({ doc, limpar } = {}) {
  if (instalado) return;
  if (!doc || typeof doc.addEventListener !== 'function' || typeof limpar !== 'function') return;
  instalado = true;
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'visible') {
      try { limpar(); } catch (_) { /* nunca quebra a volta à aba */ }
    }
  });
}

/** Só para os testes. */
export function _resetParaTestes() { instalado = false; }
