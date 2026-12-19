/**
 * Tour 13 (F07c): a frase do topo do relatório de ingredientes dizia "Seus
 * ingredientes estão em dia", em verde, com o leite condensado +21,1% logo
 * abaixo. Alta relevante de preço (mais de 10% na última compra) também conta.
 */
export const LIMITE_ALTA_RELEVANTE = 0.10;

/**
 * @param {{ pendencias: number, variacoes: Array<{ delta: number }> }} p
 * @returns {{ texto: string, tom: 'atencao' | 'ok' }}
 */
export function resumoIngredientes({ pendencias = 0, variacoes = [] } = {}) {
  if (pendencias > 0) {
    return {
      texto: `${pendencias} ${pendencias === 1 ? 'ingrediente precisa' : 'ingredientes precisam'} de atenção`,
      tom: 'atencao',
    };
  }
  const altas = (variacoes || []).filter((v) => Number(v?.delta) > LIMITE_ALTA_RELEVANTE).length;
  if (altas > 0) {
    return {
      texto: altas === 1 ? '1 ingrediente subiu mais de 10%' : `${altas} ingredientes subiram mais de 10%`,
      tom: 'atencao',
    };
  }
  return { texto: 'Seus ingredientes estão em dia', tom: 'ok' };
}
