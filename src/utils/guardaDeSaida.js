/**
 * Guarda de saída por rota (web).
 *
 * Web re-check v3 (04): a seta de voltar do WebHeader navega com
 * navigation.navigate para a tela-pai, o que não dispara o beforeRemove da
 * ficha — saía sem o "Confira o preço". A tela registra aqui uma guarda pela
 * chave da sua rota; o header pergunta antes de navegar.
 *
 * A guarda recebe `prosseguir` e devolve true quando segura a saída (ela
 * chama `prosseguir` depois, se a pessoa decidir sair).
 */
const guardas = new Map();

export function registrarGuardaDeSaida(chave, guarda) {
  if (!chave || typeof guarda !== 'function') return () => {};
  guardas.set(chave, guarda);
  return () => { if (guardas.get(chave) === guarda) guardas.delete(chave); };
}

export function pedirSaida(chave, prosseguir) {
  const guarda = chave ? guardas.get(chave) : null;
  if (!guarda) return false;
  try { return guarda(prosseguir) === true; } catch (_) { return false; }
}
