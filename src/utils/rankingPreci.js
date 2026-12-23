/**
 * Falas da Precí no Ranking de produtos (Tour v5, prints 282 e 285).
 *
 * Puro e testado (__tests__/rankingPreci.test.mjs). Voz: comadre do ramo,
 * "você", sem jargão, sem travessão, até 96 caracteres e UMA frase só.
 */
import { classeExibidaBCG, SEM_VENDAS, ACOMPANHAR } from './bcgClassify';

// Ação sugerida de cada grupo: o que a Precí fala quando a pessoa toca no produto.
const ACAO = {
  Estrela: { reacao: 'medalha', texto: 'Esse é campeão, vende muito e sobra bem, então mantenha sempre em destaque' },
  'Cavalo de Batalha': { reacao: 'preocupa', texto: 'Vende muito mas sobra pouco, renegocie os ingredientes ou suba o preço aos poucos' },
  'Quebra-Cabeça': { reacao: 'anuncia', texto: 'Sobra bem mas vende pouco, divulgue mais ou monte um combo com ele' },
  Abacaxi: { reacao: 'preocupa', texto: 'Vende pouco e sobra pouco, ajuste a receita ou o preço e, se não reagir, tire do cardápio' },
  [ACOMPANHAR]: { reacao: 'lupa', texto: 'Com tão poucos produtos ainda não dá para julgar, acompanhe as vendas nos próximos meses' },
  [SEM_VENDAS]: { reacao: 'anota', texto: 'Ainda não tem venda anotada dele, anote quantas vendeu que eu te digo o que fazer' },
};
const PREJUIZO = { reacao: 'fraco', texto: 'Cada venda dele dá prejuízo, suba o preço ou ajuste a receita antes de vender mais' };

/** { reacao, texto } da ação sugerida para o produto. Prejuízo de verdade é só 'fraco'. */
export function falaAcaoRanking(item) {
  if (item && item.prejuizo) return PREJUIZO;
  return ACAO[classeExibidaBCG(item)] || ACAO.Abacaxi;
}

/**
 * Números do produto para a folha da ação sugerida (curtos, sem jargão).
 * @returns {{rotulo:string, valor:string}[]}
 */
export function fatosRanking(item, medianaMargem, mesCurto) {
  const vendas = Number(item && item.qtdVendida) || 0;
  const m = Math.round(Number(item && item.margemPerc) || 0);
  const t = Math.round(Number(medianaMargem) || 0);
  const fatos = [{ rotulo: mesCurto ? `Vendas em ${mesCurto}` : 'Vendas no mês', valor: `${vendas} un` }];
  if (classeExibidaBCG(item) !== SEM_VENDAS || vendas > 0) {
    fatos.push({ rotulo: 'Ingredientes e embalagem', valor: `${Math.max(0, 100 - m)}% do preço` });
    fatos.push({ rotulo: 'Média dos seus produtos', valor: `${Math.max(0, 100 - t)}% do preço` });
  }
  return fatos;
}

/**
 * Fala do topo da tela (a única Precí da tela).
 * @param {object} s
 * @param {boolean} s.vazio       nenhum produto com preço
 * @param {boolean} s.editando    lista de vendas aberta
 * @param {boolean} s.faltaMes    o mês da análise ainda não tem vendas salvas
 * @param {string|null} s.puxadoDe mês de onde as vendas foram puxadas (virada)
 * @param {boolean} s.temPrejuizo algum produto dá prejuízo
 * @param {string} s.mes          mês da análise, só o nome ("novembro")
 * @param {number} [s.preenchidos] quantos produtos a importação acabou de preencher
 */
export function falaTopoRanking({ vazio, editando, faltaMes, puxadoDe, temPrejuizo, mes, preenchidos }) {
  if (vazio) return { reacao: 'lista', texto: 'Cadastre produtos com preço de venda que eu monto o ranking para você' };
  if (editando && preenchidos > 0) {
    return { reacao: 'certo', texto: `Preenchi ${preenchidos === 1 ? '1 produto' : `${preenchidos} produtos`}, confira e toque em Atualizar análise` };
  }
  if (editando) return { reacao: 'anota', texto: `Anote quanto vendeu de cada um em ${mes}, ou importe do seu sistema que eu preencho` };
  if (faltaMes && puxadoDe) return { reacao: 'lembrete', texto: `Puxei as vendas de ${puxadoDe}, confira e atualize para ${mes}` };
  if (faltaMes) return { reacao: 'lembrete', texto: `Faltam as vendas de ${mes} para eu montar o ranking` };
  if (temPrejuizo) return { reacao: 'prejuizo', texto: 'Tem produto dando prejuízo, toque nele que eu te digo o que fazer' };
  return { reacao: 'ranking', texto: `Olhei as vendas de ${mes}, toque num produto que eu te digo o que fazer` };
}

/** Lista de vendas: só o próximo campo depois deste (para o "próximo" do teclado). */
export function proximoCampo(ids, atual) {
  const i = (ids || []).indexOf(atual);
  return i >= 0 && i < ids.length - 1 ? ids[i + 1] : null;
}

/** Importar vendas: fala da Precí na conferência do que foi lido. */
export function falaImportarRevisao(total, semDestino) {
  const n = total === 1 ? '1 produto' : `${total} produtos`;
  if (semDestino > 0) {
    return { reacao: 'lupa', texto: `Achei ${n} e ${semDestino} ${semDestino === 1 ? 'ficou' : 'ficaram'} sem par, toque para escolher ou deixe de fora` };
  }
  return { reacao: 'certo', texto: `Achei ${n}, confira a quantidade e para onde vai cada um` };
}

export const FALA_IMPORTAR_ESCOLHER = { reacao: 'ia', texto: 'Mande o relatório do mês que eu leio e preencho as quantidades para você conferir' };
export const FALA_IMPORTAR_LENDO = { reacao: 'espera', texto: 'Estou lendo suas vendas, isso leva uns 15 segundos' };
