/**
 * Textos da comemoração do 2º e do 3º produto (mockup X72, 17/12/2026).
 * Puro e testado (__tests__/comemoracaoProduto.test.mjs). A tela fica em
 * src/components/ComemoracaoProduto.js.
 */
import { formatCurrency } from './calculations';

export const META_PRODUTOS = 3;

/**
 * @param {{ numero: number, produto?: { nome?: string, preco?: number, lucro?: number } }} p
 * @returns {{ titulo, fala, detalhe, valores, rotuloProgresso, progresso, total, textoProgresso, botaoProximo: string|null, completou: boolean }}
 * valores (rodada 3): { nome, preco: 'R$ 2,65', lucro: 'R$ 0,40', prejuizo: boolean } | null
 *   — preço e lucro por unidade lado a lado (antes só o preço aparecia).
 */
export function textosComemoracaoProduto({ numero, produto } = {}) {
  const n = Math.max(1, Math.floor(Number(numero) || 1));
  const total = META_PRODUTOS;
  const completou = n >= total;
  const titulo = n === 1 ? 'Seu primeiro preço está pronto!' : `${n} preços prontos!`;
  let detalhe = '';
  const nome = String((produto && produto.nome) || '').trim();
  const preco = Number(produto && produto.preco);
  // null/undefined = sem lucro conhecido (Number(null) daria 0 e diria "R$ 0,00 de lucro").
  const lucro = produto && produto.lucro != null && produto.lucro !== '' ? Number(produto.lucro) : NaN;
  if (nome && Number.isFinite(preco) && preco > 0) {
    detalhe = `${nome}: ${formatCurrency(preco)}`;
    if (Number.isFinite(lucro)) {
      detalhe += lucro >= 0
        ? `, com ${formatCurrency(lucro)} de lucro em cada.`
        : `. Atenção: ${formatCurrency(Math.abs(lucro))} de prejuízo em cada.`;
    } else {
      detalhe += '.';
    }
  }
  const valores = nome && Number.isFinite(preco) && preco > 0 && Number.isFinite(lucro)
    ? { nome, preco: formatCurrency(preco), lucro: formatCurrency(Math.abs(lucro)), prejuizo: lucro < 0 }
    : null;
  const faltam = Math.max(0, total - n);
  const textoProgresso = completou
    ? 'Sua tabela de preços para o WhatsApp está pronta.'
    : `${faltam === 1 ? 'Mais 1' : `Mais ${faltam}`} e sua tabela de preços para o WhatsApp fica completa.`;
  const ordinal = `${Math.min(n + 1, total)}º`;
  // Tour v5 (198): a Precí felicita, na voz dela (uma frase, sem jargão).
  const fala = completou
    ? 'Três preços prontos e sua tabela do WhatsApp já pode sair, parabéns!'
    : n === 2
      ? 'Dois preços prontos, falta só mais um para a sua tabela ficar completa!'
      : 'Seu primeiro preço saiu certinho, bora para o próximo?';
  return {
    titulo,
    fala,
    detalhe,
    valores,
    rotuloProgresso: `Faça ${total} preços`,
    progresso: Math.min(n, total),
    total,
    textoProgresso,
    botaoProximo: completou ? null : `Fazer o ${ordinal} agora`,
    completou,
  };
}

/**
 * Tour 17 (rodada 18): pedido que fica na tela quando chega outro com a
 * comemoração já aberta. Mesmo número: mantém o aberto (mesmo objeto, sem
 * re-render, sem trocar o modo sem fade e sem perder o lucro do fim da
 * Entrada). Outro número ou nada aberto: o novo.
 */
export function pedidoNaTela(atual, pedido) {
  if (!pedido) return atual || null;
  if (atual && Number(atual.numero) === Number(pedido.numero)) return atual;
  return pedido;
}

/**
 * Tour 18 (rodada 19): no Android o 1º quadro do Modal sai com o tamanho
 * errado (conteúdo deslocado, a tela de trás aparecendo). O conteúdo fica
 * invisível até a medida cobrir a janela (tolerância de 10%, barras do
 * sistema); se a medida nunca bater, o componente mostra mesmo assim
 * depois de um prazo curto.
 */
export const PRAZO_LAYOUT_COMEMORACAO_MS = 150;
export function layoutCobreAJanela(alturaLayout, alturaJanela) {
  const a = Number(alturaLayout);
  const j = Number(alturaJanela);
  if (!(a > 0)) return false;
  if (!(j > 0)) return true; // sem a janela para comparar: mostra
  return a >= j * 0.9;
}

/**
 * Tour v5 (198): "preço certo" = tem preço e NÃO dá prejuízo. Lucro por
 * unidade <= 0 (ou que arredonda para R$ 0,00) não conta. Lucro desconhecido
 * (null) conta: sem a conta não há como dizer que está errado.
 */
export function produtoComPrecoCerto(p) {
  if (!p || !(Number(p.preco) > 0)) return false;
  // Tour v6 (137): cobrar abaixo do preço sugerido não é "preço certo", mesmo
  // com algum lucro (o Pudim abaixo do sugerido contava). Arredonda ao centavo.
  const sug = Number(p.sugerido);
  if (Number.isFinite(sug) && sug > 0 && Math.round(Number(p.preco) * 100) < Math.round(sug * 100)) return false;
  if (p.lucro == null || p.lucro === '') return true;
  const l = Number(p.lucro);
  if (!Number.isFinite(l)) return true;
  return l >= 0.005;
}

/**
 * Tour v5 (198): decide a comemoração a partir dos produtos com preço (o
 * último salvo = maior id). Só comemora se o último salvo tem preço certo, e o
 * número é o de produtos com preço certo (2 ou 3). Senão, null.
 * @param {Array<{ id:number, nome:string, preco:number, lucro:number|null }>} produtos
 */
export function escolherComemoracao(produtos) {
  const lista = (produtos || []).filter((p) => p && Number(p.preco) > 0);
  if (lista.length === 0) return null;
  const ultimo = lista.reduce((a, b) => (Number(b.id) > Number(a.id) ? b : a));
  if (!produtoComPrecoCerto(ultimo)) return null;
  // Tour v6 (conf 024): a contagem é a da missão "Faça 3 preços" (produtos com
  // preço), a mesma que a Entrada mostra; só o ÚLTIMO precisa estar certo para festejar.
  const numero = lista.length;
  if (numero !== 2 && numero !== 3) return null;
  return { numero, produto: { nome: ultimo.nome, preco: Number(ultimo.preco) || 0, lucro: ultimo.lucro == null ? null : Number(ultimo.lucro) } };
}
