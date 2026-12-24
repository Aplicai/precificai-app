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
 */
export const INICIO_DO_TEXTO = Object.freeze({ start: 0, end: 0 });

export function selecaoDoCampo({ os, foco, multiline, focadoNoNativo = false } = {}) {
  if (os !== 'android' || multiline) return undefined;
  if (foco || focadoNoNativo) return undefined;
  return INICIO_DO_TEXTO;
}
