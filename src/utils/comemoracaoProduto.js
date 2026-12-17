/**
 * Textos da comemoração do 2º e do 3º produto (mockup X72, 17/12/2026).
 * Puro e testado (__tests__/comemoracaoProduto.test.mjs). A tela fica em
 * src/components/ComemoracaoProduto.js.
 */
import { formatCurrency } from './calculations';

export const META_PRODUTOS = 3;

/**
 * @param {{ numero: number, produto?: { nome?: string, preco?: number, lucro?: number } }} p
 * @returns {{ titulo, detalhe, rotuloProgresso, progresso, total, textoProgresso, botaoProximo: string|null, completou: boolean }}
 */
export function textosComemoracaoProduto({ numero, produto } = {}) {
  const n = Math.max(1, Math.floor(Number(numero) || 1));
  const total = META_PRODUTOS;
  const completou = n >= total;
  const titulo = n === 1 ? 'Seu primeiro preço está pronto!' : `${n} produtos com preço certo!`;
  let detalhe = '';
  const nome = String((produto && produto.nome) || '').trim();
  const preco = Number(produto && produto.preco);
  const lucro = Number(produto && produto.lucro);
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
  const faltam = Math.max(0, total - n);
  const textoProgresso = completou
    ? 'Sua tabela de preços para o WhatsApp está pronta.'
    : `${faltam === 1 ? 'Mais 1' : `Mais ${faltam}`} e você ganha sua tabela de preços para o WhatsApp.`;
  const ordinal = `${Math.min(n + 1, total)}º`;
  return {
    titulo,
    detalhe,
    rotuloProgresso: `FAÇA ${total} PREÇOS`,
    progresso: Math.min(n, total),
    total,
    textoProgresso,
    botaoProximo: completou ? null : `Fazer o ${ordinal} agora`,
    completou,
  };
}
