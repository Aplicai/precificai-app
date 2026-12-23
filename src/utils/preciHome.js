/**
 * A Precí nas Pendências da Home (Tour v5, 199). Puro e testado
 * (__tests__/preciHome.test.mjs).
 *
 * Prejuízo de verdade é só a reação 'fraco', com o título "Opa, prejuízo!".
 * Voz: uma frase, sem jargão (nunca "margem"), até 96 caracteres.
 */
import { TITULO_FRACO } from '../data/preciFalas';

export const TITULO_PREJUIZO = TITULO_FRACO;

/**
 * @param {Array<{ tipo: 'error'|'warning'|string }>} alertas
 * @returns {{ texto: string, reacao: string, titulo?: string, tom?: 'alerta' }}
 */
export function falaPendencias(alertas) {
  const lista = Array.isArray(alertas) ? alertas : [];
  if (lista.length === 0) return { texto: 'Nada pendente por aqui, seus preços estão em ordem', reacao: 'certo' };
  const prejuizo = lista.filter((a) => a && a.tipo === 'error').length;
  if (prejuizo === 1) return { titulo: TITULO_PREJUIZO, tom: 'alerta', reacao: 'fraco', texto: 'Tem um produto dando prejuízo, toque nele que a gente acerta o preço' };
  if (prejuizo > 1) return { titulo: TITULO_PREJUIZO, tom: 'alerta', reacao: 'fraco', texto: `Tem ${prejuizo} produtos dando prejuízo, toque em cada um que a gente acerta o preço` };
  return { texto: 'Esses produtos rendem menos do que você quer, toque em um para rever o preço', reacao: 'preocupa' };
}
