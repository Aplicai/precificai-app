/**
 * Tour v6 (290): o "Ex.:" de cada grupo do Ranking falava em X-Bacon numa conta
 * de confeitaria. Agora o exemplo sai do ramo da conta (perfil.segmento →
 * nichoDoSegmento); sem ramo conhecido, um exemplo neutro.
 * Puro, sem React/RN (testado em __tests__/exemplosRanking.test.mjs).
 */
import { nichoDoSegmento } from './montarReceita';

export const QUADRANTES_RANKING = ['estrela', 'vaca', 'interrogacao', 'abacaxi'];

// Neutro: serve para qualquer ramo de comida.
const NEUTRO = {
  estrela: 'Ex.: aquele produto que sempre sai e deixa um bom dinheiro, o carro-chefe da casa.',
  vaca: 'Ex.: aquele produto caprichado que deixa um ótimo dinheiro mas quase ninguém pede.',
  interrogacao: 'Ex.: a promoção que sai muito mas em cada venda quase não sobra dinheiro.',
  abacaxi: 'Ex.: aquele produto antigo que ninguém pede há meses e ainda deixa ingrediente parado.',
};

const POR_NICHO = {
  confeitaria: {
    estrela: 'Ex.: o bolo de chocolate que sai toda semana e deixa um bom dinheiro.',
    vaca: 'Ex.: a torta especial que deixa um ótimo dinheiro mas pouca gente encomenda.',
    interrogacao: 'Ex.: o brigadeiro tradicional que sai aos montes mas cada um quase não sobra nada.',
    abacaxi: 'Ex.: aquele doce que ninguém pede há meses e deixa ingrediente parado no armário.',
  },
  salgados: {
    estrela: 'Ex.: a coxinha que sai o dia todo e deixa um bom dinheiro.',
    vaca: 'Ex.: a empada especial que deixa um ótimo dinheiro mas pouca gente pede.',
    interrogacao: 'Ex.: o cento de salgadinhos em promoção que sai muito mas quase não sobra nada.',
    abacaxi: 'Ex.: aquele salgado que ninguém pede há meses e ainda ocupa espaço no freezer.',
  },
  marmitas: {
    estrela: 'Ex.: a marmita de frango que sai todo dia e deixa um bom dinheiro.',
    vaca: 'Ex.: o prato especial que deixa um ótimo dinheiro mas pouca gente pede.',
    interrogacao: 'Ex.: o PF em promoção que sai muito mas cada um quase não sobra dinheiro.',
    abacaxi: 'Ex.: aquele prato que ninguém pede há meses e ainda deixa ingrediente parado.',
  },
  hamburgueria: {
    estrela: 'Ex.: o X-Bacon que sempre sai e deixa um bom dinheiro, o carro-chefe da casa.',
    vaca: 'Ex.: o lanche especial da casa que deixa um ótimo dinheiro mas quase ninguém pede.',
    interrogacao: 'Ex.: o combo promocional que sai muito mas cada venda quase não sobra dinheiro.',
    abacaxi: 'Ex.: aquele lanche antigo que ninguém pede há meses e ainda tem ingrediente parado.',
  },
  pizzaria: {
    estrela: 'Ex.: a pizza de calabresa que sai toda noite e deixa um bom dinheiro.',
    vaca: 'Ex.: a pizza especial da casa que deixa um ótimo dinheiro mas pouca gente pede.',
    interrogacao: 'Ex.: a pizza em promoção que sai muito mas cada uma quase não sobra dinheiro.',
    abacaxi: 'Ex.: aquele sabor que ninguém pede há meses e ainda deixa ingrediente parado.',
  },
  padaria: {
    estrela: 'Ex.: o pão de queijo que sai a manhã toda e deixa um bom dinheiro.',
    vaca: 'Ex.: o pão especial que deixa um ótimo dinheiro mas pouca gente leva.',
    interrogacao: 'Ex.: o pãozinho francês que sai aos montes mas cada um quase não sobra nada.',
    abacaxi: 'Ex.: aquela rosca que ninguém leva há meses e ainda sobra no fim do dia.',
  },
  acai_sorvete: {
    estrela: 'Ex.: o açaí de 500 ml que sai todo dia e deixa um bom dinheiro.',
    vaca: 'Ex.: a taça especial que deixa um ótimo dinheiro mas pouca gente pede.',
    interrogacao: 'Ex.: o açaí com adicional à vontade que sai muito mas quase não sobra nada.',
    abacaxi: 'Ex.: aquele sabor de picolé que ninguém pede há meses e ocupa o freezer.',
  },
  bebidas: {
    estrela: 'Ex.: o cappuccino que sai o dia todo e deixa um bom dinheiro.',
    vaca: 'Ex.: a bebida especial da casa que deixa um ótimo dinheiro mas pouca gente pede.',
    interrogacao: 'Ex.: o suco em promoção que sai muito mas cada copo quase não sobra nada.',
    abacaxi: 'Ex.: aquela bebida que ninguém pede há meses e ainda tem ingrediente parado.',
  },
  petiscos: {
    estrela: 'Ex.: o espetinho de carne que sai toda noite e deixa um bom dinheiro.',
    vaca: 'Ex.: a porção especial que deixa um ótimo dinheiro mas pouca gente pede.',
    interrogacao: 'Ex.: a porção de fritas que sai muito mas cada uma quase não sobra nada.',
    abacaxi: 'Ex.: aquele petisco que ninguém pede há meses e ainda deixa ingrediente parado.',
  },
};

/**
 * Exemplo do grupo do Ranking para o ramo da conta.
 * @param {string} quadrante 'estrela' | 'vaca' | 'interrogacao' | 'abacaxi'
 * @param {string} [segmento] texto livre de perfil.segmento
 * @returns {string|null}
 */
export function exemploDoQuadrante(quadrante, segmento) {
  if (!NEUTRO[quadrante]) return null;
  const nicho = segmento ? nichoDoSegmento(segmento) : null;
  const doNicho = nicho && POR_NICHO[nicho];
  return (doNicho && doNicho[quadrante]) || NEUTRO[quadrante];
}
