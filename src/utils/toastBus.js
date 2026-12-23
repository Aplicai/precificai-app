/**
 * Sessão 28.53 — Toast bus global.
 *
 * Pub-sub leve para disparar InfoToast de qualquer tela, mesmo após
 * `navigation.goBack()`. Resolve o problema de feedback após ações que
 * encerram a tela (ex: salvar entrada/ajuste de estoque, exportar PDF).
 *
 * Uso (em qualquer screen):
 *   import { showToast } from '../utils/toastBus';
 *   await save();
 *   showToast('Entrada registrada', 'check-circle');
 *   navigation.goBack();
 *
 * Um único <GlobalToastHost /> deve estar montado na raiz do app.
 */

const listeners = new Set();

/**
 * Monta o payload do toast. Aceita a forma posicional
 * `showToast(msg, icon, durationMs)` e, por tolerância, também um objeto
 * `showToast({ message, icon, durationMs })` — antes, o objeto ia parar no
 * `message` e o InfoToast quebrava ao tentar renderizá-lo como texto.
 */
export function montarPayloadToast(message, icon, durationMs) {
  let msg = message;
  let ic = icon;
  let dur = durationMs;
  if (msg && typeof msg === 'object') {
    ic = ic ?? msg.icon;
    dur = dur ?? msg.durationMs;
    msg = msg.message;
  }
  if (msg == null) msg = '';
  else if (typeof msg !== 'string') msg = String(msg);
  return {
    message: msg,
    icon: typeof ic === 'string' && ic ? ic : 'check-circle',
    durationMs: typeof dur === 'number' && dur > 0 ? dur : 2500,
  };
}

/**
 * `opcoes.topo`: mostra no alto da tela (tour 13, D06b: o "Copiado" ficava por
 * cima da prévia da área de transferência que o Android mostra embaixo).
 */
export function showToast(message, icon, durationMs, opcoes) {
  const payload = { ...montarPayloadToast(message, icon, durationMs), id: Date.now() + Math.random() };
  if (opcoes && opcoes.topo) payload.topo = true;
  // Tour 14: `alto` = embaixo, mas acima da prévia da área de transferência
  // do Android (o `topo` cobria o título de telas sem cabeçalho).
  if (opcoes && opcoes.alto) payload.alto = true;
  listeners.forEach((fn) => {
    try { fn(payload); } catch (_) {}
  });
}

/**
 * Tour v6 (021): toast de erro saía verde (cor de sucesso). O tipo vem do
 * ícone que as telas já passam: alerta/x = erro (fundo vermelho no InfoToast).
 */
const ICONES_DE_ERRO = new Set(['alert-circle', 'alert-triangle', 'alert-octagon', 'x-circle']);
export function ehToastDeErro(icon) {
  return typeof icon === 'string' && ICONES_DE_ERRO.has(icon);
}

export function subscribeToast(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
