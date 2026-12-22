/**
 * Tour v5 (prints 310/311): o Perfil aberto pelo avatar mostrava por 2–3 s
 * os campos VAZIOS com o selo "Salvo automaticamente". Agora: carregando →
 * aviso de carregamento (sem campos); erro → só a faixa de "tentar de novo";
 * pronto → campos (e autosave) liberados.
 * Puro: testado em __tests__/tourV5Lote2.test.mjs.
 */
export function estadoFormPerfil({ loaded = false, loadError = null } = {}) {
  if (loaded) return 'pronto';
  return loadError ? 'erro' : 'carregando';
}
