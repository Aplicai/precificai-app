/**
 * Tour v6 (Frente A, item 8): placeholders dos cadastros pelo ramo da conta.
 * "Ex: Massa de pizza" numa confeitaria soava estranho. Puro (testado em
 * __tests__/exemplosCadastro.test.mjs); o ramo sai de perfil.segmento via
 * nichoDoSegmento (o mesmo do Ranking).
 */
import { nichoDoSegmento } from './montarReceita';

const NEUTRO = { produto: 'Ex: Bolo de chocolate', receitaBase: 'Ex: Recheio de chocolate', combo: 'Ex: Combo da casa' };

const POR_NICHO = {
  confeitaria: { produto: 'Ex: Bolo de chocolate', receitaBase: 'Ex: Massa de chocolate', combo: 'Ex: Caixa com 6 docinhos' },
  salgados: { produto: 'Ex: Coxinha de frango', receitaBase: 'Ex: Massa de coxinha', combo: 'Ex: Cento de salgados' },
  marmitas: { produto: 'Ex: Marmita de frango 500 ml', receitaBase: 'Ex: Arroz temperado', combo: 'Ex: Marmita com bebida' },
  hamburgueria: { produto: 'Ex: X-Bacon', receitaBase: 'Ex: Molho da casa', combo: 'Ex: Lanche com fritas e bebida' },
  pizzaria: { produto: 'Ex: Pizza de calabresa', receitaBase: 'Ex: Massa de pizza', combo: 'Ex: Pizza com refrigerante' },
  padaria: { produto: 'Ex: Pão de queijo', receitaBase: 'Ex: Massa de pão doce', combo: 'Ex: Café da manhã' },
  acai_sorvete: { produto: 'Ex: Açaí 500 ml', receitaBase: 'Ex: Creme de ninho', combo: 'Ex: Dois açaís de 300 ml' },
  bebidas: { produto: 'Ex: Cappuccino', receitaBase: 'Ex: Calda de caramelo', combo: 'Ex: Café com bolo' },
  petiscos: { produto: 'Ex: Porção de fritas', receitaBase: 'Ex: Molho de alho', combo: 'Ex: Porção com bebida' },
};

/** @param {'produto'|'receitaBase'|'combo'} tipo  @param {string} [segmento] */
export function exemploDoCadastro(tipo, segmento) {
  if (!NEUTRO[tipo]) return '';
  const nicho = segmento ? nichoDoSegmento(segmento) : null;
  return (nicho && POR_NICHO[nicho] && POR_NICHO[nicho][tipo]) || NEUTRO[tipo];
}
