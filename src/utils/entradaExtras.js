/**
 * Extras da Entrada (16/12/2026, pesquisa de onboarding):
 * - segmento "O que você vende?" troca os exemplos (Headspace/Canva);
 * - perda em reais por mês no resultado (MyFitnessPal/Airbnb);
 * - texto do preço para mandar no WhatsApp (InfinitePay).
 * Funções puras, testadas em __tests__/entradaExtras.test.mjs.
 */

export const SEGMENTOS = [
  { chave: 'doces', rotulo: 'Doces', exemplos: ['Brigadeiro de 25 g', 'Beijinho de 20 g', 'Bombom de morango', 'Trufa de 30 g'] },
  { chave: 'bolos', rotulo: 'Bolos', exemplos: ['Bolo de pote de 250 ml', 'Bolo de cenoura de 1 kg', 'Fatia de bolo de 120 g', 'Torta de limão de 20 cm'] },
  { chave: 'salgados', rotulo: 'Salgados', exemplos: ['Coxinha de 50 g', 'Esfiha de carne', 'Empada de frango', 'Pão de queijo de 30 g'] },
  { chave: 'marmitas', rotulo: 'Marmitas', exemplos: ['Marmita de 400 g', 'Marmita fit de 350 g', 'Feijoada de 500 g', 'Açaí de 500 ml'] },
  { chave: 'restaurante', rotulo: 'Restaurante', exemplos: ['Prato feito de 500 g', 'Frango à parmegiana', 'Strogonoff de frango', 'Feijoada de 500 g'] },
  { chave: 'lanches', rotulo: 'Lanches', exemplos: ['Hambúrguer artesanal de 180 g', 'X-salada', 'Cachorro-quente', 'Misto quente'] },
];

export const EXEMPLOS_GERAIS = ['Brigadeiro de 25 g', 'Marmita de 400 g', 'Açaí de 500 ml', 'Bolo de pote de 250 ml', 'Coxinha de 50 g'];

/** Exemplos do segmento escolhido; sem escolha (ou chave desconhecida), os gerais. */
export function exemplosDoSegmento(chave) {
  const s = SEGMENTOS.find((x) => x.chave === chave);
  return s ? s.exemplos : EXEMPLOS_GERAIS;
}

export const QUANTIDADES_MES = [50, 100, 300];

/** Diferença por venda × vendas no mês, arredondada a centavos. null se não der. */
export function perdaNoMes(diferencaPorVenda, vendasNoMes) {
  const d = Number(diferencaPorVenda);
  const q = Number(vendasNoMes);
  if (!(d > 0) || !(q > 0) || !Number.isFinite(d) || !Number.isFinite(q)) return null;
  return Math.round(d * q * 100) / 100;
}

/** Link do WhatsApp com o preço pronto (a pessoa escolhe o contato). */
export function linkWhatsAppDoPreco(nome, precoFormatado) {
  const n = String(nome || '').trim();
  const p = String(precoFormatado || '').trim();
  if (!n || !p) return null;
  return `https://wa.me/?text=${encodeURIComponent(`${n}: ${p}`)}`;
}
