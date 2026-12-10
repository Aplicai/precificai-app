/**
 * Valores sugeridos do novo onboarding (v2, 10/12/2026): contas típicas do mês
 * por ramo para um negócio pequeno de comida feito em casa, no Brasil.
 *
 * Tudo aqui é SUGESTÃO já preenchida no cartão de toque: a pessoa confirma
 * ("Isso mesmo") ou troca o valor. Nada disso vira número dela sem ela ver.
 *
 * Premissas (conservadoras, para não inflar o preço de quem está começando):
 *   - Negócio em casa: aluguel 0 por padrão (a cozinha é a de casa). Quem
 *     aluga um espaço responde "Sim" e põe o valor.
 *   - Energia, água e gás são a PARTE DO NEGÓCIO na conta da casa (o que a
 *     conta sobe por causa da produção), não a conta inteira.
 *   - Gás em botijão P13 (~R$ 110 a R$ 130 em 2026): ramos que assam ou
 *     fritam muito usam 1 a 2 botijões por mês só para a produção.
 *   - Energia pesa mais em quem tem freezer/geladeira extra (açaí, sorvete)
 *     ou forno elétrico, chapa e fritadeira.
 *   - Internet e celular: o plano usado para pedidos no WhatsApp/Instagram.
 *
 * Chaves de ramo = NICHOS da edge function montar-receita
 * (supabase/functions/montar-receita/index.ts) + 'geral' para quando o texto
 * não diz o ramo.
 */
import { SALARIO_MINIMO_VIGENTE } from '../config/financeiro';

/** Contas do mês sugeridas por ramo, em R$/mês. 0 = não tem. */
export const CONTAS_POR_NICHO = {
  // Forno e fogão quase todo dia; geladeira para recheios.
  confeitaria: { aluguel: 0, energia: 120, agua: 40, gas: 120, internet: 80 },
  // Fritura e massa cozida: bastante gás.
  salgados: { aluguel: 0, energia: 100, agua: 50, gas: 180, internet: 80 },
  // Panelas grandes todo dia: o ramo que mais gasta gás e água.
  marmitas: { aluguel: 0, energia: 150, agua: 70, gas: 240, internet: 80 },
  // Chapa a gás, freezer para carne e pão.
  hamburgueria: { aluguel: 0, energia: 150, agua: 40, gas: 180, internet: 80 },
  // Forno a gás em alta temperatura por horas.
  pizzaria: { aluguel: 0, energia: 150, agua: 40, gas: 300, internet: 80 },
  // Forno para pão quase todo dia.
  padaria: { aluguel: 0, energia: 180, agua: 50, gas: 200, internet: 80 },
  // Freezer ligado o mês todo; quase nada de fogão.
  acai_sorvete: { aluguel: 0, energia: 250, agua: 40, gas: 30, internet: 80 },
  // Liquidificador, cafeteira e geladeira; pouco fogão.
  bebidas: { aluguel: 0, energia: 120, agua: 60, gas: 30, internet: 80 },
  // Fritura e churrasqueira (gás ou carvão).
  petiscos: { aluguel: 0, energia: 100, agua: 40, gas: 200, internet: 80 },
  // Sem ramo: um meio-termo.
  geral: { aluguel: 0, energia: 100, agua: 40, gas: 100, internet: 80 },
};

/**
 * Quanto quer ganhar por mês (Fase 2). Não há valor padrão: a pessoa escolhe
 * (decisão do Erick, 10/12). O 2º é o salário mínimo de 2026
 * (src/config/financeiro.js).
 */
export const SALARIO_OPCOES = [1000, SALARIO_MINIMO_VIGENTE, 2000, 3000];

/**
 * DAS do MEI por mês (estimativa editável). Regra do MEI: 5% do salário
 * mínimo de INSS + R$ 1 de ICMS (comércio/indústria, onde entra quem produz
 * e vende comida). Com o mínimo de R$ 1.621 (2026): 81,05 + 1 = R$ 82,05.
 * Quem também presta serviço paga + R$ 5 de ISS; a pessoa ajusta no cartão.
 * Entra como conta FIXA do mês (não como % da venda), para o imposto não ser
 * contado duas vezes.
 */
export const DAS_MEI = Math.round((SALARIO_MINIMO_VIGENTE * 0.05 + 1) * 100) / 100;

/**
 * Quanto vende por mês, somando tudo (Fase 4), por ramo: 4 faixas em R$/mês.
 * `sugerido` é o índice já marcado. Valores de quem trabalha em casa, sozinho
 * ou com uma ajuda; teto do MEI = R$ 81.000/ano (R$ 6.750/mês), por isso a
 * maioria das faixas fica por aí. O sugerido também serve de estimativa para
 * a pilha do preço antes de a pessoa responder a Fase 4.
 */
export const FATURAMENTO_POR_NICHO = {
  confeitaria: { opcoes: [2000, 4000, 6000, 10000], sugerido: 2 },
  salgados: { opcoes: [2000, 4000, 6000, 10000], sugerido: 2 },
  marmitas: { opcoes: [3000, 6000, 9000, 15000], sugerido: 1 },
  hamburgueria: { opcoes: [3000, 6000, 10000, 15000], sugerido: 1 },
  pizzaria: { opcoes: [3000, 6000, 10000, 15000], sugerido: 1 },
  padaria: { opcoes: [2000, 4000, 6000, 10000], sugerido: 2 },
  acai_sorvete: { opcoes: [2000, 4000, 6000, 10000], sugerido: 2 },
  bebidas: { opcoes: [2000, 4000, 6000, 10000], sugerido: 1 },
  petiscos: { opcoes: [2000, 4000, 6000, 10000], sugerido: 2 },
  geral: { opcoes: [2000, 4000, 6000, 10000], sugerido: 2 },
};

/**
 * Taxa da maquininha sugerida (fração): 3,5% fica perto do crédito à vista
 * das maquininhas populares em 2026 (débito ~1,5% a 2%, crédito ~3% a 5%).
 * Uma taxa só, a maior que a pessoa costuma pagar (regra do Financeiro).
 */
export const TAXA_CARTAO_PADRAO = 0.035;

/**
 * Imposto sobre a venda para quem NÃO é MEI (fração). Simples Nacional,
 * Anexo I (comércio): a 1ª faixa começa em 4% e a alíquota efetiva sobe com o
 * faturamento; 6% é um valor conservador para a faixa de quem está saindo do
 * MEI. Editável: o contador da pessoa sabe o número certo.
 */
export const IMPOSTO_SIMPLES_PADRAO = 0.06;

/** "Quanto costuma sobrar ou estragar?" (fração) → margem de segurança. */
export const PERDAS_OPCOES = [0, 0.05, 0.10];
export const PERDAS_SUGERIDA = 0.05;

/** "De cada R$ 100 vendidos, quanto quer de lucro?" (fração). 15% = padrão do app. */
export const LUCRO_OPCOES = [0.10, 0.15, 0.20, 0.30];
export const LUCRO_SUGERIDO = 0.15;
