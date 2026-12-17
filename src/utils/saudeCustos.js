/**
 * "Custos do mês" do Financeiro: quanto é bom? (rodada de UX de 17/12/2026)
 *
 * Antes a faixa (até 25% saudável, 25–35% atenção, acima crítico) olhava
 * TODOS os custos do mês, com o salário da dona junto. Quem vende R$ 4.000 e
 * tira R$ 2.000 de salário via "61,1% Crítico" em vermelho mesmo com o preço
 * certo e 15% de lucro: o salário dela não é gasto do negócio que dá para
 * cortar, é o que o preço paga para ela. Essas faixas do setor valem para as
 * contas (aluguel, luz, água, gás, internet, DAS, funcionários...).
 * Agora: a faixa olha só as contas; o salário aparece à parte, sem cor.
 *
 * O salário é a linha da categoria 'salario' do onboarding (categoriaFixa:
 * "Seu salário", "Pró-labore", "Retirada"...). Salário de funcionária fica nas contas.
 * Puro.
 */
import { categoriaFixa } from './onboardingV2';
import { classificarSaudeCustoFixo } from '../config/financeiro';

const v = (d) => (Number.isFinite(Number(d?.valor)) && Number(d.valor) > 0 ? Number(d.valor) : 0);

/**
 * @param fixas linhas de despesas_fixas ({ descricao, valor })
 * @param faturamento venda média do mês (R$)
 * @returns {{ total, salario, contas, percTotal, percSalario, percContas,
 *   faixa: 'saudavel'|'atencao'|'critico'|null }} faixa null sem vendas.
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
    faixa: fat > 0 ? classificarSaudeCustoFixo(perc(contas)) : null,
  };
}
