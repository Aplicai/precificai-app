/**
 * Lógica pura do ValorPercentualEditavel (src/components/ValorPercentualEditavel.js).
 *
 * Bug (teste da v4 no Android, 12/2026): as taxas só mudavam pelos botões
 * − e + ("No cartão" de 5% em 5%, maquininha e Pix de 0,5% em 0,5%). Quem
 * paga 3,79% na maquininha não conseguia pôr 3,79%. Agora o número do meio
 * também é um campo: toca, digita (vírgula PT-BR) e vale ao sair do campo.
 *
 * Tudo aqui trabalha com FRAÇÃO (0,0379 = 3,79%), como o resto do app, e
 * guarda até 2 casas do percentual (4 casas da fração).
 *
 * Passo dos botões (decisão): o + e o − somam/subtraem exatamente o passo ao
 * valor atual, sem "encaixar" na grade (3,79% + 0,5 = 4,29%). Encaixar
 * (3,79 → 4) trocaria em silêncio o número que a pessoa digitou; somar o
 * passo é o que o botão promete. Antes o passo arredondava a fração em 3
 * casas e 3,79% virava 4,3%.
 */
import { parseDecimalBR } from './calculations';

/** Fração com no máximo 2 casas no percentual (0,037891 → 0,0379). */
export function arredondarFracaoPerc(f) {
  const n = Number(f);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

function limitar(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

/**
 * Fração → texto do percentual com vírgula e até 2 casas, sem zeros à
 * direita: 0,0379 → "3,79", 0,035 → "3,5", 0,04 → "4". `sufixo` põe o "%".
 */
export function fmtPercEditavel(fracao, { sufixo = false } = {}) {
  const pct = arredondarFracaoPerc(fracao) * 100;
  const txt = (Math.round(pct * 100) / 100).toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  return sufixo ? `${txt}%` : txt;
}

/**
 * Texto digitado (percentual) → fração dentro de [min, max], com 2 casas no
 * percentual; null quando não é número (campo vazio, "abc", só ","). Aceita
 * "3,79", "3.79", "3,79%" e espaços. Fora do limite → encosta no limite.
 */
export function lerPercDigitado(texto, { min = 0, max = 1 } = {}) {
  if (texto == null) return null;
  const limpo = String(texto).replace(/%/g, '').replace(/\s+/g, '');
  if (!limpo) return null;
  const pct = parseDecimalBR(limpo);
  if (!Number.isFinite(pct)) return null;
  return arredondarFracaoPerc(limitar(pct / 100, min, max));
}

/** O texto ainda está no meio da digitação ("3," / "3.")? Aí não avisa o pai. */
export function percIncompleto(texto) {
  return /[.,]\s*%?\s*$/.test(String(texto || '').trim());
}

/**
 * Botões − e +: soma `delta` (fração, ex.: 0,005) ao valor atual, sem
 * encaixar na grade do passo, e segura em [min, max].
 */
export function passoPerc(fracao, delta, { min = 0, max = 1 } = {}) {
  const atual = Number(fracao);
  const base = Number.isFinite(atual) ? atual : 0;
  return arredondarFracaoPerc(limitar(base + Number(delta || 0), min, max));
}

/**
 * Tour v5 (22/12/2026): o valor que vai para o pai ENQUANTO a pessoa digita.
 * O campo abre com o número selecionado, então a 1ª tecla troca tudo: para
 * digitar "0,99" no Pix o texto passa por "0". Avisar 0 no meio da digitação
 * zerava a taxa e a tela escondia o campo do Pix ("Não cobra"), engolindo o
 * resto. Agora 0 (e texto incompleto) só vale ao sair do campo / tocar em OK.
 * @returns fração ou null (= não avisa agora)
 */
export function valorParaAvisarAoDigitar(texto, { min = 0, max = 1 } = {}) {
  if (percIncompleto(texto)) return null;
  const n = lerPercDigitado(texto, { min, max });
  if (n === null || !(n > 0)) return null;
  return n;
}
