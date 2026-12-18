/**
 * "Custos do mês" do Financeiro: quanto é bom? (rodada de UX de 17/12/2026)
 *
 * Antes a faixa (até 25% saudável, 25–35% atenção, acima crítico) olhava
 * TODOS os custos do mês, com o salário da dona junto. Quem vende R$ 4.000 e
 * tira R$ 2.000 de salário via "61,1% Crítico" em vermelho mesmo com o preço
 * certo e 15% de lucro: o salário dela não é gasto do negócio que dá para
 * cortar, é o que o preço paga para ela. Essas faixas do setor valem para as
 * contas (aluguel, luz, água, gás, internet, DAS, funcionários...).
 * Rodada 5 (H02): a tela mostrava "Contas do mês 11,1% Saudável" (só contas)
 * e, logo abaixo, "Custos do mês R$ 61 em cada R$ 100" (com o salário): dois
 * números para a mesma coisa. Agora o número principal é contas + salário
 * (o mesmo da barra) e a faixa olha esse total com limites próprios para
 * quem inclui o salário (FAIXAS_CUSTOS_COM_SALARIO). Se as contas sozinhas
 * já passam das faixas do setor (25%/35%), vale a pior das duas.
 *
 * O salário é a linha da categoria 'salario' do onboarding (categoriaFixa:
 * "Seu salário", "Pró-labore", "Retirada"...). Salário de funcionária fica nas contas.
 * Puro.
 */
import { categoriaFixa } from './onboardingV2';
import { classificarSaudeCustoFixo } from '../config/financeiro';

// Contas + salário (o que o preço tem de pagar por mês, além dos ingredientes,
// taxas e lucro): até 45% cabe com folga; 45% a 65% o preço fica bem acima
// do custo dos ingredientes; acima de 65% sobra pouco para ingredientes e lucro.
export const FAIXAS_CUSTOS_COM_SALARIO = { saudavel: 0.45, atencao: 0.65 };
const ORDEM = ['saudavel', 'atencao', 'critico'];
function faixaTotal(p) {
  if (p < FAIXAS_CUSTOS_COM_SALARIO.saudavel) return 'saudavel';
  if (p < FAIXAS_CUSTOS_COM_SALARIO.atencao) return 'atencao';
  return 'critico';
}

const v = (d) => (Number.isFinite(Number(d?.valor)) && Number(d.valor) > 0 ? Number(d.valor) : 0);

/**
 * @param fixas linhas de despesas_fixas ({ descricao, valor })
 * @param faturamento venda média do mês (R$)
 * @returns {{ total, salario, contas, percTotal, percSalario, percContas,
 *   faixa, faixaContas: 'saudavel'|'atencao'|'critico'|null }} null sem vendas.
 *   `faixa` = selo do total (percTotal), o número que a tela mostra.
 */
export function saudeCustosDoMes(fixas, faturamento) {
  let salario = 0;
  let contas = 0;
  for (const d of fixas || []) {
    if (categoriaFixa(d?.descricao) === 'salario') salario += v(d);
    else contas += v(d);
  }
  const fat = Number(faturamento) > 0 ? Number(faturamento) : 0;
  const perc = (x) => (fat > 0 ? x / fat : 0);
  return {
    total: salario + contas,
    salario,
    contas,
    percTotal: perc(salario + contas),
    percSalario: perc(salario),
    percContas: perc(contas),
    faixa: fat > 0
      ? ORDEM[Math.max(ORDEM.indexOf(faixaTotal(perc(salario + contas))), ORDEM.indexOf(classificarSaudeCustoFixo(perc(contas))))]
      : null,
    faixaContas: fat > 0 ? classificarSaudeCustoFixo(perc(contas)) : null,
  };
}
