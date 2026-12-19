/**
 * CampoNumero — campo numérico que não apaga a vírgula enquanto a pessoa digita.
 *
 * Antes: `value={String(numero)}` + converter a cada tecla → "1," virava "1"
 * e "1,5" virava 15. Aqui o texto digitado fica em estado local enquanto o
 * campo está em foco; fora do foco mostra o número salvo com vírgula.
 *
 * Props:
 *  - valor: número salvo (ou null)
 *  - tipo: 'quantidade' | 'dinheiro' | 'percentual' (escolhe o parser)
 *  - onChange(n): a cada texto válido (atualiza custos na hora)
 *  - onConfirmar(n): ao sair do campo (gravar no banco, por exemplo)
 *  - vazio: valor quando o campo fica vazio (padrão 0)
 *  - mostrarZero: false deixa o campo vazio quando o valor é 0
 *  - selecionarTudo: seleciona o texto ao focar (padrão true)
 *  - soltarAoFecharTeclado: tira o foco quando o teclado fecha (voltar do
 *    Android), para o campo não ficar destacado/selecionado (padrão false)
 *  - demais props vão para o TextInput (style, keyboardType, ref...)
 *
 * Para usar com outro componente de campo (ex.: InputField), use o hook
 * `useCampoNumero`, que devolve { value, onChangeText, onFocus, onBlur }.
 */
import React, { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, PixelRatio, Platform, StyleSheet, TextInput } from 'react-native';
import { ESCALA_MAX_QTD, fonteQtdSemQuebra, larguraQtdSemQuebra } from '../utils/qtdSemQuebra';
import { selecionarTudoAoFocarProps } from '../utils/selecionarAoFocar';
import {
  formatarNumeroCampo, valorDoTextoCampo, textoDesatualizadoCampo,
} from '../utils/campoNumero';

/**
 * Tour 19 (rodada 20): o `soltarAoFecharTeclado` para qualquer TextInput
 * (Delivery: o cursor ficava no campo depois de fechar o teclado com o gesto).
 * Teclado fechou com o campo em foco → tira o foco (dispara o onBlur dele).
 */
export function useSoltarAoFecharTeclado(inputRef, ativo = true) {
  useEffect(() => {
    if (!ativo || Platform.OS === 'web') return undefined;
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      const el = inputRef && inputRef.current;
      try {
        if (el && (typeof el.isFocused !== 'function' || el.isFocused())) el.blur();
      } catch (_) { /* segue */ }
    });
    return () => { try { sub.remove(); } catch (_) {} };
  }, [inputRef, ativo]);
}

export function useCampoNumero({
  valor, tipo = 'quantidade', onChange, onConfirmar, vazio = 0, mostrarZero = true,
  onFocus, onBlur,
}) {
  // null = fora do foco (mostra o valor salvo formatado)
  const [texto, setTexto] = useState(null);
  const textoRef = useRef(null);
  textoRef.current = texto;

  // O pai mudou o valor por outro caminho com o campo em foco: mostra o novo.
  useEffect(() => {
    const atual = textoRef.current;
    if (atual === null) return;
    if (textoDesatualizadoCampo(atual, valor, tipo, vazio)) {
      setTexto(formatarNumeroCampo(valor, tipo, { mostrarZero }));
    }
  }, [valor, tipo, vazio, mostrarZero]);

  const handleFocus = useCallback((e) => {
    setTexto(formatarNumeroCampo(valor, tipo, { mostrarZero }));
    if (onFocus) onFocus(e);
  }, [valor, tipo, mostrarZero, onFocus]);

  const handleChange = useCallback((t) => {
    setTexto(t);
    const n = valorDoTextoCampo(t, tipo, vazio);
    if (typeof n === 'number' && Number.isNaN(n)) return;
    if (onChange) onChange(n);
  }, [tipo, vazio, onChange]);

  const handleBlur = useCallback((e) => {
    const atual = textoRef.current;
    setTexto(null);
    if (onConfirmar && atual !== null) {
      const n = valorDoTextoCampo(atual, tipo, vazio);
      if (!(typeof n === 'number' && Number.isNaN(n))) onConfirmar(n);
    }
    if (onBlur) onBlur(e);
  }, [tipo, vazio, onConfirmar, onBlur]);

  return {
    value: texto !== null ? texto : formatarNumeroCampo(valor, tipo, { mostrarZero }),
    onChangeText: handleChange,
    onFocus: handleFocus,
    onBlur: handleBlur,
  };
}

function CampoNumero({
  valor, tipo = 'quantidade', onChange, onConfirmar, vazio = 0, mostrarZero = true,
  selecionarTudo = true, soltarAoFecharTeclado = false, onFocus, onBlur, keyboardType = 'decimal-pad', ...rest
}, ref) {
  // Tour 17 (rodada 18): no Android o voltar fecha o teclado mas o campo
  // continua em foco (o Qtd do produto ficava destacado, com o texto
  // selecionado). Com soltarAoFecharTeclado, o teclado fechou: sai do foco.
  const inputRef = useRef(null);
  const focadoRef = useRef(false);
  const juntarRef = useCallback((el) => {
    inputRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  }, [ref]);
  useEffect(() => {
    if (!soltarAoFecharTeclado || Platform.OS === 'web') return undefined;
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      if (!focadoRef.current) return;
      try { inputRef.current && inputRef.current.blur(); } catch (_) { /* segue */ }
    });
    return () => { try { sub.remove(); } catch (_) {} };
  }, [soltarAoFecharTeclado]);
  const onBlurComposto = useCallback((e) => {
    focadoRef.current = false;
    if (onBlur) onBlur(e);
  }, [onBlur]);
  // No web o "selecionar tudo" é um onFocus; compõe com o nosso.
  // No nativo vem a prop de selecionar ao focar; repassada no spread abaixo.
  const { onFocus: selOnFocus, ...selResto } = selecionarTudo ? selecionarTudoAoFocarProps(Platform.OS) : {};
  const onFocusComposto = useCallback((e) => {
    focadoRef.current = true;
    if (selOnFocus) selOnFocus(e);
    if (onFocus) onFocus(e);
  }, [selOnFocus, onFocus]);
  const campo = useCampoNumero({
    valor, tipo, onChange, onConfirmar, vazio, mostrarZero, onFocus: onFocusComposto, onBlur: onBlurComposto,
  });
  // Tour 16 (rodada 17): campo de várias linhas (arraste rola a página) nunca quebra o número.
  const ajuste = rest.multiline && rest.numberOfLines === 1 ? estiloQtdSemQuebra(campo.value, rest.style) : null;
  return (
    <TextInput
      ref={juntarRef}
      keyboardType={keyboardType}
      {...selResto}
      {...rest}
      style={ajuste ? [rest.style, ajuste] : rest.style}
      value={campo.value}
      onChangeText={campo.onChangeText}
      onFocus={campo.onFocus}
      onBlur={campo.onBlur}
    />
  );
}

/**
 * Tour 15 (rodada 16): no Android, um TextInput de UMA linha com o texto
 * centralizado diz ao ScrollView que "pode rolar na horizontal" (o layout do
 * EditText centralizado tem largura enorme) e segura o toque: arrastar
 * começando em cima do campo (ex.: "Qtd" da embalagem) não rolava a página.
 * Campo de várias linhas não rola na horizontal e solta o arraste para a
 * página. Uma linha só na prática: o teclado numérico não tem Enter.
 * Espalhe nas props de campos numéricos centralizados dentro de rolagem.
 */
export const PROPS_ARRASTE_ROLA_PAGINA = Platform.OS === 'android'
  ? { multiline: true, numberOfLines: 1, submitBehavior: 'blurAndSubmit', maxFontSizeMultiplier: ESCALA_MAX_QTD }
  : {};

/**
 * Tour 16 (rodada 17): com fonte grande "0,395" quebrava em duas linhas
 * nesses campos de várias linhas. Campo com largura fixa: a fonte diminui o
 * que precisar; sem largura fixa: a largura mínima cresce para o texto.
 * Só no Android (onde o campo é de várias linhas). → estilo extra ou null.
 */
export function estiloQtdSemQuebra(texto, style) {
  if (Platform.OS !== 'android') return null;
  const st = StyleSheet.flatten(style) || {};
  const fonte = Number(st.fontSize) || 14;
  const padding = st.paddingHorizontal ?? st.padding ?? 0;
  const borda = st.borderWidth ?? 0;
  let escala = 1;
  try { escala = PixelRatio.getFontScale(); } catch (_) { escala = 1; }
  if (typeof st.width === 'number') {
    const f = fonteQtdSemQuebra(texto, { largura: st.width, fonte, padding, borda, escala });
    return f < fonte ? { fontSize: f } : null;
  }
  const minimo = larguraQtdSemQuebra(texto, { fonte, padding, borda, escala });
  return minimo > (Number(st.minWidth) || 0) ? { minWidth: minimo } : null;
}

export default forwardRef(CampoNumero);
