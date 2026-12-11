/**
 * Lógica pura do CampoNumero (src/components/CampoNumero.js).
 *
 * Bug (auditoria pré-Play 12/2026): campos com `value={String(numero)}` e
 * `onChangeText` que convertia a cada tecla apagavam a vírgula — "1," virava 1
 * e mostrava "1", então "1,5" virava 15 e "0,5" era impossível. O campo agora
 * guarda o TEXTO digitado enquanto está em foco e só mostra o número salvo
 * (formatado com vírgula) fora do foco.
 */
import { parseDecimalBR, parseMoneyBR, parseQuantidadeBR } from './calculations';

/** Lê o texto digitado com o parser certo para o tipo do campo. */
export function lerNumeroCampo(texto, tipo = 'quantidade') {
  if (tipo === 'dinheiro') return parseMoneyBR(texto);
  if (tipo === 'percentual') return parseDecimalBR(texto);
  return parseQuantidadeBR(texto);
}

/**
 * Número salvo → texto do campo, com vírgula e sem ponto de milhar (o ponto
 * seria relido como milhar/decimal conforme o parser). Dinheiro: 2 casas.
 * Quantidade/percentual: até 4 casas, sem zeros à direita.
 * `mostrarZero: false` deixa o campo vazio quando o valor é 0.
 */
export function formatarNumeroCampo(valor, tipo = 'quantidade', { mostrarZero = true } = {}) {
  if (valor === null || valor === undefined || valor === '') return '';
  const n = typeof valor === 'number' ? valor : lerNumeroCampo(valor, tipo);
  if (!Number.isFinite(n)) return '';
  if (n === 0 && !mostrarZero) return '';
  if (tipo === 'dinheiro') return n.toFixed(2).replace('.', ',');
  const fixo = n.toFixed(4).replace(/\.?0+$/, '');
  return fixo.replace('.', ',');
}

/**
 * Valor que o texto representa: número válido, `vazio` para campo vazio,
 * NaN para texto que não é número (o pai não é avisado).
 */
export function valorDoTextoCampo(texto, tipo = 'quantidade', vazio = 0) {
  if (texto == null || String(texto).trim() === '') return vazio;
  return lerNumeroCampo(texto, tipo);
}

/** Dois valores são o mesmo número (tolerância de arredondamento). */
export function mesmoNumeroCampo(a, b) {
  if (a === b) return true;
  const x = Number(a);
  const y = Number(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return Math.abs(x - y) < 1e-9;
}

/**
 * Enquanto o campo está em foco, o pai mudou o valor por outro caminho?
 * Então o texto digitado deve ser trocado pelo valor novo. Texto inválido
 * (NaN) nunca é trocado — a pessoa ainda está digitando.
 */
export function textoDesatualizadoCampo(texto, valor, tipo = 'quantidade', vazio = 0) {
  const doTexto = valorDoTextoCampo(texto, tipo, vazio);
  if (typeof doTexto === 'number' && Number.isNaN(doTexto)) return false;
  const v = valor === '' || valor === undefined ? null : valor;
  if (doTexto === null || v === null) return doTexto !== v;
  return !mesmoNumeroCampo(doTexto, typeof v === 'number' ? v : lerNumeroCampo(v, tipo));
}
