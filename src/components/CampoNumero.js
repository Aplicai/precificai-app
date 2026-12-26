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
 *  - soltarAoFecharTeclado: quando o teclado fecha (voltar do Android) grava o
 *    digitado, esconde o cursor e recolhe a seleção — SEM blur(), que mandava
 *    o foco para o próximo campo (padrão false)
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
import { aoFecharTecladoCampoNumero, aoTocarCampoNumero } from '../utils/cursorDoCampo';
import { aceitarDigitacaoDinheiro, aceitarDigitacaoPercentual, aceitarDigitacaoQuantidade } from '../utils/calculations';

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

  const handleChange = useCallback((bruto) => {
    // 2ª rodada web 26/12: R$ e % aceitam uma vírgula só e 2 casas; o que
    // quebra o formato mantém o texto anterior (o cursor fica no fim e
    // digitar por cima de "18,98" virava "18,9818,98").
    const anterior = textoRef.current !== null ? textoRef.current : formatarNumeroCampo(valor, tipo, { mostrarZero });
    let t = bruto;
    // Apagar sempre funciona (um valor antigo com 4 casas não trava o campo).
    const apagando = String(bruto ?? '').length < String(anterior ?? '').length;
    if (apagando) t = bruto;
    else if (tipo === 'dinheiro') t = aceitarDigitacaoDinheiro(anterior, bruto);
    else if (tipo === 'percentual') t = aceitarDigitacaoPercentual(anterior, bruto);
    // Rodada 2 Android: a Qtd aceitava "0,2,5-" e "1,2,3". Quantidade: dígitos
    // e uma vírgula; letra, sinal ou segunda vírgula mantém o anterior.
    else t = aceitarDigitacaoQuantidade(anterior, bruto);
    if (t === anterior && t !== bruto) { setTexto(t); return; }
    setTexto(t);
    const n = valorDoTextoCampo(t, tipo, vazio);
    if (typeof n === 'number' && Number.isNaN(n)) return;
    if (onChange) onChange(n);
  }, [tipo, vazio, onChange, valor, mostrarZero]);

  // Grava o texto digitado sem sair do foco (teclado fechou pelo voltar).
  const confirmar = useCallback(() => {
    const atual = textoRef.current;
    if (!onConfirmar || atual === null) return;
    const n = valorDoTextoCampo(atual, tipo, vazio);
    if (!(typeof n === 'number' && Number.isNaN(n))) onConfirmar(n);
  }, [tipo, vazio, onConfirmar]);

  const handleBlur = useCallback((e) => {
    confirmar();
    setTexto(null);
    if (onBlur) onBlur(e);
  }, [confirmar, onBlur]);

  return {
    value: texto !== null ? texto : formatarNumeroCampo(valor, tipo, { mostrarZero }),
    onChangeText: handleChange,
    onFocus: handleFocus,
    onBlur: handleBlur,
    confirmarAgora: confirmar,
  };
}

function CampoNumero({
  valor, tipo = 'quantidade', onChange, onConfirmar, vazio = 0, mostrarZero = true,
  selecionarTudo = true, soltarAoFecharTeclado = false, onFocus, onBlur, onPressIn, onPressOut,
  keyboardType = 'decimal-pad', ...rest
}, ref) {
  // Tour 17 (rodada 18): no Android o voltar fecha o teclado mas o campo
  // continua em foco (o Qtd do produto ficava destacado, com o texto
  // selecionado). Re-check v4 (android 11): o blur() daqui mandava o foco para
  // o próximo campo; agora o teclado fechar grava, esconde o cursor e recolhe
  // a seleção, e o campo segue focado (utils/cursorDoCampo).
  const inputRef = useRef(null);
  const focadoRef = useRef(false);
  const campoRef = useRef(null);
  const [cursorEscondido, setCursorEscondido] = useState(false);
  const tocouEscondidoRef = useRef(false);
  const juntarRef = useCallback((el) => {
    inputRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  }, [ref]);
  useEffect(() => {
    if (!soltarAoFecharTeclado || Platform.OS === 'web') return undefined;
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      const acao = aoFecharTecladoCampoNumero({ os: Platform.OS, ativo: true, focado: focadoRef.current });
      if (acao.confirmar && campoRef.current) campoRef.current.confirmarAgora();
      if (acao.recolherSelecao) {
        try { inputRef.current && inputRef.current.setSelection && inputRef.current.setSelection(1000000, 1000000); } catch (_) { /* segue */ }
      }
      if (acao.esconderCursor) setCursorEscondido(true);
    });
    return () => { try { sub.remove(); } catch (_) {} };
  }, [soltarAoFecharTeclado]);
  const onBlurComposto = useCallback((e) => {
    focadoRef.current = false;
    setCursorEscondido(false);
    if (onBlur) onBlur(e);
  }, [onBlur]);
  // Toque no campo que seguiu focado: não vem onFocus, então devolve o cursor
  // e, depois que o toque nativo posicionou o cursor, seleciona tudo de novo.
  const onPressInComposto = useCallback((e) => {
    const acao = aoTocarCampoNumero({ cursorEscondido, selecionarTudo });
    tocouEscondidoRef.current = acao.selecionarTudo;
    if (acao.mostrarCursor) setCursorEscondido(false);
    if (onPressIn) onPressIn(e);
  }, [cursorEscondido, selecionarTudo, onPressIn]);
  const onPressOutComposto = useCallback((e) => {
    if (tocouEscondidoRef.current) {
      tocouEscondidoRef.current = false;
      try { inputRef.current && inputRef.current.setSelection && inputRef.current.setSelection(0, 1000000); } catch (_) { /* segue */ }
    }
    if (onPressOut) onPressOut(e);
  }, [onPressOut]);
  // No web o "selecionar tudo" é um onFocus; compõe com o nosso.
  // No nativo vem a prop de selecionar ao focar; repassada no spread abaixo.
  const { onFocus: selOnFocus, ...selResto } = selecionarTudo ? selecionarTudoAoFocarProps(Platform.OS) : {};
  const onFocusComposto = useCallback((e) => {
    focadoRef.current = true;
    setCursorEscondido(false);
    if (selOnFocus) selOnFocus(e);
    if (onFocus) onFocus(e);
  }, [selOnFocus, onFocus]);
  const campo = useCampoNumero({
    valor, tipo, onChange, onConfirmar, vazio, mostrarZero, onFocus: onFocusComposto, onBlur: onBlurComposto,
  });
  campoRef.current = campo;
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
      onPressIn={onPressInComposto}
      onPressOut={onPressOutComposto}
      caretHidden={cursorEscondido}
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
