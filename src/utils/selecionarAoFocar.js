/**
 * "Selecionar tudo ao focar" sem engolir a primeira tecla (web).
 *
 * Bug (2026-10): no react-native-web, `selectTextOnFocus` agenda o
 * `input.select()` num setTimeout. Quando a thread está ocupada (popup abrindo,
 * lista grande re-renderizando), o navegador processa a primeira tecla ANTES
 * desse timer — eventos de teclado têm prioridade sobre timers. O select()
 * chega depois, seleciona o que a pessoa acabou de digitar e a segunda tecla
 * substitui tudo: "140,00" vira "40,00", "12" vira "2".
 *
 * Aqui o texto é selecionado na hora do foco (o Chrome mantém a seleção até o
 * mouseup) e de novo no timer, para o Safari, que desfaz a seleção no mouseup.
 * O timer só seleciona se o valor ainda é o do momento do foco: se a pessoa já
 * digitou, não mexe.
 *
 * Uso (web e Android; no iOS continua o `selectTextOnFocus`):
 *   <TextInput {...selecionarTudoAoFocarProps(Platform.OS)} />
 */

export function criarSelecionarAoFocar({
  agendar = (fn) => setTimeout(fn, 0),
  elementoAtivo = () => (typeof document !== 'undefined' ? document.activeElement : null),
} = {}) {
  return function selecionarAoFocar(e) {
    const node = e && (e.target || (e.nativeEvent && e.nativeEvent.target));
    if (!node || typeof node.select !== 'function') return;
    const valorNoFoco = node.value;
    const selecionar = () => {
      if (elementoAtivo() !== node) return;
      if (node.value !== valorNoFoco) return; // já digitou: selecionar engoliria a próxima tecla
      node.select();
    };
    selecionar();
    agendar(selecionar);
  };
}

export const selecionarTudoAoFocar = criarSelecionarAoFocar();

/**
 * Props para o TextInput: no web usa o handler acima; no nativo mantém o
 * `selectTextOnFocus` (lá não há a corrida do timer).
 */
export function selecionarTudoAoFocarProps(platformOS) {
  if (platformOS === 'web') return { onFocus: selecionarTudoAoFocar };
  if (platformOS === 'android') return { onFocus: selecionarTudoNoFocoAndroid };
  return { selectTextOnFocus: true };
}

/**
 * Tour v5b (prints 083-089): no Android o `selectTextOnFocus` do RN 0.81 guarda
 * uma flag que só é consumida no primeiro `onLayout` com o campo focado
 * (ReactEditText.onLayout → selectAll()). O layout costuma chegar DEPOIS da
 * primeira tecla: o "5" de "580" ficava selecionado e o "8" o trocava → "80".
 *
 * Aqui a seleção é um comando único no foco (TextInput.setSelection →
 * setTextAndSelection). Esse comando leva o contador de eventos do JS: se a
 * pessoa já digitou, o nativo descarta o comando e não seleciona nada.
 * O fim (1e6) é limitado ao tamanho do texto pelo nativo (clampToTextLength).
 */
export function selecionarTudoNoFocoAndroid(e) {
  const alvo = e && (e.currentTarget || e.target);
  if (!alvo || typeof alvo.setSelection !== 'function') return;
  try { alvo.setSelection(0, 1000000); } catch (_) { /* segue sem selecionar */ }
}

/**
 * Tour v7 mobile (053): o campo de unidades mostra "0"; no Android a seleção
 * do foco pode ser descartada (tecla antes do comando) e o "5" virava "05".
 * Só dígitos, sem zero à esquerda: "05" → "5", "00" → "0", "" → "".
 */
export function quantidadeDigitada(v) {
  const d = String(v ?? '').replace(/[^0-9]/g, '');
  if (!d) return '';
  return d.replace(/^0+(?=\d)/, '');
}
