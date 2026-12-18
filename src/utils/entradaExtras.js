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

// ── Exemplos do "Qual o próximo produto?" (rodada 5, B02) ───────────────

function normEx(t) {
  return String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Ramo do app (montarReceita: confeitaria, salgados...) → chave do segmento da Entrada. */
export function segmentoPeloNicho(nicho) {
  const mapa = {
    confeitaria: 'doces', salgados: 'salgados', padaria: 'salgados', marmitas: 'marmitas',
    hamburgueria: 'lanches', pizzaria: 'restaurante', petiscos: 'restaurante',
  };
  return mapa[String(nicho || '')] || null;
}

/**
 * Exemplos do segmento sem repetir o que a pessoa já calculou: tira o exemplo
 * cuja primeira palavra é a de um produto feito ("Brigadeiro 25 g" tira
 * "Brigadeiro de 25 g"). Se sobrar nada, devolve a lista toda.
 */
export function exemplosSemRepetir(chave, feitos = []) {
  const lista = exemplosDoSegmento(chave);
  const primeiras = new Set((Array.isArray(feitos) ? feitos : []).map((n) => normEx(n).split(' ')[0]).filter(Boolean));
  if (!primeiras.size) return lista;
  const resto = lista.filter((x) => !primeiras.has(normEx(x).split(' ')[0]));
  return resto.length ? resto : lista;
}

export const QUANTIDADES_MES = [50, 100, 300];

/** Diferença por venda × vendas no mês, arredondada a centavos. null se não der. */
export function perdaNoMes(diferencaPorVenda, vendasNoMes) {
  const d = Number(diferencaPorVenda);
  const q = Number(vendasNoMes);
  if (!(d > 0) || !(q > 0) || !Number.isFinite(d) || !Number.isFinite(q)) return null;
  return Math.round(d * q * 100) / 100;
}

/**
 * Mensagem curta do preço para o cliente (tour 7, A59: antes ia só
 * "Brigadeiro 25 g: R$ 3,27", com cara de rascunho). O telefone não entra:
 * a mensagem já sai do WhatsApp da própria pessoa.
 */
export function mensagemWhatsAppDoPreco(nome, precoFormatado, { porcao = 'unidade', negocio = '' } = {}) {
  const n = String(nome || '').trim();
  const p = String(precoFormatado || '').trim();
  if (!n || !p) return null;
  const por = String(porcao || '').trim() || 'unidade';
  const neg = String(negocio || '').trim();
  const fim = neg ? `Encomendas com ${neg}, é só me chamar aqui.` : 'Para encomendar, é só me chamar aqui.';
  return `Olá! ${n} por ${p} cada ${por}. ${fim}`;
}

/** Link do WhatsApp com o preço pronto (a pessoa escolhe o contato). */
export function linkWhatsAppDoPreco(nome, precoFormatado, opcoes) {
  const msg = mensagemWhatsAppDoPreco(nome, precoFormatado, opcoes);
  if (!msg) return null;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}
