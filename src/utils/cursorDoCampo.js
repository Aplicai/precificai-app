/**
 * Onde o cursor do campo de uma linha fica no Android.
 *
 * Tour v6 (198, 200, 264): fora do foco, o EditText mostrava o FIM do texto
 * longo; por isso o cursor é preso no início quando ninguém está editando.
 *
 * Tour v8 re-check (GRAVE 1): o voltar do Android fecha o teclado SEM tirar o
 * foco. O InputField marcava "sem foco" e prendia a seleção em 0 com o campo
 * ainda focado: ao tocar de novo (sem novo onFocus) o dígito entrava no
 * começo — "1,305" + 9 → "91,305". Nunca prender enquanto o campo nativo
 * ainda está focado.
 *
 * Re-check v3 (android 13, 27, 30, 31): chamar blur() quando o teclado fecha
 * mandava o foco para um campo de uma tela ESCONDIDA atrás (o "Buscar" da
 * lista recebia os dígitos). Agora o foco lógico só termina no onBlur de
 * verdade; o teclado fechar só apaga a borda. E o toque (onPressIn) já solta
 * o cursor antes do onFocus, para o dígito entrar onde a pessoa tocou.
 */
export const INICIO_DO_TEXTO = Object.freeze({ start: 0, end: 0 });

export function selecaoDoCampo({ os, foco, multiline, focadoNoNativo = false, tocado = false } = {}) {
  if (os !== 'android' || multiline) return undefined;
  if (foco || focadoNoNativo || tocado) return undefined;
  return INICIO_DO_TEXTO;
}

/**
 * Estado do campo por evento. `foco` = foco real (onFocus → onBlur);
 * `borda` = destaque verde (some quando o teclado fecha); `tocado` = o dedo
 * já pousou no campo (solta o cursor antes do onFocus).
 */
export const ESTADO_INICIAL_DO_CAMPO = Object.freeze({ foco: false, borda: false, tocado: false });

export function proximoEstadoDoCampo(estado = ESTADO_INICIAL_DO_CAMPO, evento) {
  const s = { ...ESTADO_INICIAL_DO_CAMPO, ...estado };
  switch (evento) {
    case 'focus': return { foco: true, borda: true, tocado: s.tocado };
    case 'blur': return { foco: false, borda: false, tocado: false };
    case 'pressIn': return { foco: s.foco, borda: s.foco ? true : s.borda, tocado: true };
    case 'keyboardHide': return { foco: s.foco, borda: false, tocado: s.tocado };
    default: return s;
  }
}

/**
 * CampoNumero (Qtd da ficha do produto) quando o teclado fecha.
 *
 * Re-check v4 (android 11): o blur() do teclado fechar fazia o Android passar
 * o foco para o próximo campo ("A receita rende (unidades)" ganhava borda e
 * cursor). Agora o campo nunca sai do foco aqui: grava o que foi digitado,
 * esconde o cursor e recolhe a seleção (o campo não fica "destacado").
 */
export function aoFecharTecladoCampoNumero({ os, ativo, focado } = {}) {
  const agir = os !== 'web' && !!ativo && !!focado;
  return { blur: false, confirmar: agir, esconderCursor: agir, recolherSelecao: agir };
}

/**
 * Toque no CampoNumero que seguiu focado com o teclado fechado: não há novo
 * onFocus, então o toque devolve o cursor e o "selecionar tudo" do foco.
 */
export function aoTocarCampoNumero({ cursorEscondido, selecionarTudo } = {}) {
  return { mostrarCursor: !!cursorEscondido, selecionarTudo: !!cursorEscondido && !!selecionarTudo };
}
