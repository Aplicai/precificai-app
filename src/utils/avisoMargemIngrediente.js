/**
 * Tour 7 (F05b): aviso "Margem em risco" ao mudar o preço de um ingrediente.
 * Antes avisava todo produto abaixo da meta — mesmo quando o ingrediente
 * ficou MAIS BARATO. Agora só entra o produto cuja margem PIOROU com a troca
 * e que ficou abaixo da meta. Puro (sem React) para rodar em `npm test`.
 */
import { isMargemBaixa } from './margemMeta';
import { formatPercentBR } from './calculations';

const EPS = 0.0005; // 0,05 ponto percentual: abaixo disso é arredondamento

/**
 * @param {Array<{nome:string, margemAntes:number, margemDepois:number,
 *   paraMetaAntes?:number, paraMetaDepois?:number}>} produtos
 * @param {number} margemMeta fração (0.15)
 * @returns {string[]} linhas "Brigadeiro: margem de 15,0% para 9,2%"
 */
export function produtosComMargemPior(produtos, margemMeta) {
  const out = [];
  for (const p of produtos || []) {
    const antes = Number(p?.paraMetaAntes ?? p?.margemAntes);
    const depois = Number(p?.paraMetaDepois ?? p?.margemDepois);
    if (!Number.isFinite(antes) || !Number.isFinite(depois)) continue;
    if (!(depois < antes - EPS)) continue; // não piorou
    if (!isMargemBaixa(depois, margemMeta)) continue; // piorou, mas segue na meta
    out.push(`${p.nome}: margem de ${formatPercentBR(Number(p.margemAntes) * 100, 1)} para ${formatPercentBR(Number(p.margemDepois) * 100, 1)}`);
  }
  return out;
}

/** Texto do modal: "O novo preço baixou a margem de 1 produto:" / "de 2 produtos:". */
export function tituloAvisoMargem(n) {
  return n === 1 ? 'O novo preço baixou a margem deste produto:' : `O novo preço baixou a margem destes ${n} produtos:`;
}
