/**
 * Dica nativa do navegador (atributo `title`) para nomes cortados com "…".
 *
 * O react-native-web 0.21 NÃO repassa a prop `title` para o DOM (fica fora da
 * lista de props encaminhadas de View/Text), então `{ title: nome }` não fazia
 * nada. Aqui o atributo vai direto no elemento pelo ref. No celular o ref não
 * tem `setAttribute` e nada acontece.
 *
 * Uso: <Text numberOfLines={1} ref={refTituloWeb(nome)}>{nome}</Text>
 */
export function refTituloWeb(texto) {
  return (el) => {
    if (!el || typeof el.setAttribute !== 'function') return;
    const t = texto == null ? '' : String(texto).trim();
    if (t) el.setAttribute('title', t);
    else if (typeof el.removeAttribute === 'function') el.removeAttribute('title');
  };
}
