/**
 * Regras puras dos botões de rolagem no web (tour v5, comentário 278: "nem
 * todo mundo tem mouse com bolinha"). Sem React: testadas em
 * __tests__/rolagemWeb.test.mjs. O componente é src/components/web/BotoesRolagem.js.
 */

/** Abaixo disso (px) a lista "cabe": nada de botões por causa de 1 ou 2 px. */
export const FOLGA_ROLAGEM = 8;
/** Quanto da altura visível anda a cada toque (sobra um pedaço para não perder o fio). */
export const FRACAO_PAGINA = 0.85;

function num(x) {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * @param {{ altura:number, conteudo:number, offset:number, folga?:number }} m
 *   altura = parte visível; conteudo = tamanho total; offset = quanto já rolou
 * @returns {{ transborda:boolean, podeSubir:boolean, podeDescer:boolean, maximo:number }}
 */
export function estadoRolagem({ altura, conteudo, offset, folga = FOLGA_ROLAGEM }) {
  const a = num(altura);
  const c = num(conteudo);
  const o = num(offset);
  const maximo = Math.max(0, c - a);
  const transborda = a > 0 && maximo > folga;
  return {
    transborda,
    podeSubir: transborda && o > folga,
    podeDescer: transborda && o < maximo - folga,
    maximo,
  };
}

/**
 * Para onde rolar ao tocar em subir/descer: uma "página" (85% da parte
 * visível), sem passar do começo nem do fim.
 * @param {{ altura:number, conteudo:number, offset:number, direcao:'subir'|'descer', fracao?:number }} m
 * @returns {number}
 */
export function proximoOffset({ altura, conteudo, offset, direcao, fracao = FRACAO_PAGINA }) {
  const a = num(altura);
  const maximo = Math.max(0, num(conteudo) - a);
  const passo = Math.max(40, Math.round(a * fracao));
  const alvo = num(offset) + (direcao === 'subir' ? -passo : passo);
  return Math.min(maximo, Math.max(0, alvo));
}

/**
 * Tour v8 (m-light-79, -81, -90, -96): no celular (tela estreita com toque) as
 * setas cobriam preços e o "Abrir ficha"/"Ajustar" — e o dedo já rola a lista.
 * Elas ficam só onde ajudam: computador, ou tela estreita com mouse.
 * @param {{ largura:number, toque:boolean }} p
 */
export const LARGURA_SETAS_SEMPRE = 1024;
export function mostrarSetasDeRolagem({ largura, toque } = {}) {
  if (num(largura) >= LARGURA_SETAS_SEMPRE) return true;
  return !toque;
}

/** Altura das duas setas no celular (2 × 40 + espaço + distância do rodapé) — recuo no fim da lista. */
export const RECUO_SETAS_CELULAR = 40 * 2 + 8 + 24;
