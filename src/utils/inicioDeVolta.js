/**
 * Início "de volta" (17/11/2026): conta sem nenhum dado que abre o app de novo.
 *
 * Por quê: em 8 dias, 10 contas vazias abriram o app (7 pelo app instalado no
 * Android) e saíram sem fazer nada. Elas viam o mesmo cartão do 1º acesso, que
 * já tinham ignorado. Quem volta vê um exemplo pronto (o que o app entrega) e
 * o caminho para quem não sabe o custo da receita.
 *
 * O Kit de Início foi descartado: das 27 contas que usaram desde setembro,
 * nenhuma chegou a um preço próprio.
 *
 * Puro, sem React/RN (testado em __tests__/inicioDeVolta.test.mjs).
 */
import { calcularPrecoRapido } from './precoRapido.js';

/** Conta criada há mais que isto e ainda vazia = "voltou sem dados". */
export const HORAS_PARA_VOLTA = 24;

/**
 * Números do exemplo: os mesmos dos placeholders do Preço rápido, para a
 * pessoa reconhecer a conta quando chegar lá.
 */
export const EXEMPLO_VOLTA = { custoReceita: '40', rendimento: '20', gastoMes: '2000', vendaMes: '8000' };

/**
 * @param {string|Date|null|undefined} criadaEm `user.created_at` do Supabase
 * @param {number} [agora] ms (teste)
 * @returns {boolean} true quando a conta tem mais de HORAS_PARA_VOLTA horas.
 *   Data ausente ou inválida → false (fica o cartão do 1º acesso).
 */
export function ehVolta(criadaEm, agora = Date.now()) {
  if (!criadaEm) return false;
  const t = new Date(criadaEm).getTime();
  if (!Number.isFinite(t)) return false;
  return agora - t > HORAS_PARA_VOLTA * 3600 * 1000;
}

/**
 * O exemplo calculado com a mesma conta do Preço rápido.
 * @returns {{ custoUnit: number, preco: number, custoReceita: number, rendimento: number, gastoMes: number, vendaMes: number }}
 */
export function exemploDeVolta() {
  const r = calcularPrecoRapido(EXEMPLO_VOLTA);
  // "Custo + 25%": o jeito comum de cobrar. Com os gastos do mês (25% do que
  // vende), cada unidade vendida assim dá prejuízo.
  const ingenuo = Math.round(r.custoUnit * 1.25 * 100) / 100;
  const resultadoIngenuo = ingenuo - r.custoUnit - ingenuo * r.fixosPerc;
  return {
    ingenuo,
    resultadoIngenuo,
    custoReceita: Number(EXEMPLO_VOLTA.custoReceita),
    rendimento: Number(EXEMPLO_VOLTA.rendimento),
    gastoMes: Number(EXEMPLO_VOLTA.gastoMes),
    vendaMes: Number(EXEMPLO_VOLTA.vendaMes),
    custoUnit: r.custoUnit,
    preco: r.preco,
  };
}
