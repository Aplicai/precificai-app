/**
 * Valores do Financeiro que provavelmente foram digitados com o ponto de
 * milhar lido como vírgula (auditoria 12/2026): "2.125" gravado como
 * R$ 2,13 em vez de R$ 2.125,00. O dono decidiu NÃO corrigir os dados
 * sozinho — a tela avisa e oferece a correção (×1000) ou "Está certo".
 *
 * Puro (sem banco/AsyncStorage) — testado em __tests__/valoresSuspeitos.test.mjs.
 */
import { parseMoneyBR, roundMoney } from './calculations';

/** Custo fixo mensal > 0 e abaixo disso é suspeito. */
export const LIMITE_FIXA_SUSPEITA = 10;
/** Faturamento do mês > 0 e abaixo disso é suspeito. */
export const LIMITE_FATURAMENTO_SUSPEITO = 100;
/** Chave do AsyncStorage com as chaves de aviso que a pessoa marcou "Está certo". */
export const CHAVE_SUSPEITOS_DISPENSADOS = 'financeiro_valores_suspeitos_ok';

const valorNum = (v) => {
  const n = parseMoneyBR(v);
  return Number.isFinite(n) ? n : 0;
};
const sugerir = (v) => roundMoney(v * 1000);

/**
 * @param {{ fixas?: Array<{id, descricao, valor}>, faturamento?: Array<{id, mes, valor}>, dispensados?: string[] }} p
 * @returns {Array<{ chave: string, chaves: string[], tipo: 'fixa'|'faturamento', ids: any[], rotulo: string, valor: number, sugerido: number }>}
 *   Faturamento: meses com o mesmo valor suspeito viram um aviso só (no modo
 *   "média" os 12 meses têm o mesmo valor). Dispensa é por item (fixa:id / fat:id).
 */
export function encontrarValoresSuspeitos({ fixas = [], faturamento = [], dispensados = [] } = {}) {
  const ok = new Set(dispensados || []);
  const out = [];

  for (const d of fixas || []) {
    if (!d) continue;
    const v = valorNum(d.valor);
    const chave = `fixa:${d.id}`;
    if (!(v > 0 && v < LIMITE_FIXA_SUSPEITA) || ok.has(chave)) continue;
    out.push({ chave, chaves: [chave], tipo: 'fixa', ids: [d.id], rotulo: String(d.descricao || 'Custo mensal'), valor: v, sugerido: sugerir(v) });
  }

  const grupos = new Map();
  for (const f of faturamento || []) {
    if (!f) continue;
    const v = valorNum(f.valor);
    const chave = `fat:${f.id}`;
    if (!(v > 0 && v < LIMITE_FATURAMENTO_SUSPEITO) || ok.has(chave)) continue;
    if (!grupos.has(v)) grupos.set(v, []);
    grupos.get(v).push(f);
  }
  for (const [v, meses] of grupos) {
    const chaves = meses.map(m => `fat:${m.id}`);
    out.push({
      chave: chaves.join('|'),
      chaves,
      tipo: 'faturamento',
      ids: meses.map(m => m.id),
      rotulo: meses.length === 1 && meses[0].mes ? `Faturamento de ${meses[0].mes}` : 'Faturamento do mês',
      valor: v,
      sugerido: sugerir(v),
    });
  }
  return out;
}

/** Textos do aviso: "Aluguel está R$ 2,13. Você quis dizer R$ 2.125,00?" */
export function textoValorSuspeito(s, formatar) {
  return {
    mensagem: `${s.rotulo} está ${formatar(s.valor)}. Você quis dizer ${formatar(s.sugerido)}?`,
    botaoCorrigir: `Corrigir para ${formatar(s.sugerido)}`,
    botaoManter: 'Está certo',
  };
}
