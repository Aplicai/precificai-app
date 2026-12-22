/**
 * Tour v5 (prints 239/312): depois de mudar o Financeiro, o cartão "Seu
 * negócio no mês" do Início ficava com os números antigos.
 *
 * Duas causas no wrapper SQL → PostgREST (supabaseDb):
 *  1) o cache era limpo ANTES da gravação ir ao servidor; uma leitura que
 *     saía nesse meio-tempo voltava com o dado velho e ficava no cache;
 *  2) uma leitura EM VOO que começou antes da gravação era entregue a quem
 *     pedia depois dela.
 * E nenhuma tela avisava a Home que o Financeiro mudou.
 *
 * Aqui: versão por tabela que sobe quando a gravação TERMINA, aviso para
 * quem assina (a Home relê) e a regra de reaproveitar leitura em voo.
 * Puro (sem Supabase/React): testado em __tests__/tourV5Lote2.test.mjs.
 */

const versoes = new Map();
const assinantes = new Set();

/** Tabela do SQL de gravação (INSERT/UPDATE/DELETE), ou null. */
export function tabelaDaEscrita(sql) {
  const m = String(sql || '').match(/(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE|DELETE\s+FROM)\s+(\w+)/i);
  return m ? m[1].toLowerCase() : null;
}

/** Gravação concluída em `tabela`: sobe a versão e avisa os assinantes. */
export function avisarEscrita(tabela) {
  if (!tabela) return;
  const t = String(tabela).toLowerCase();
  versoes.set(t, (versoes.get(t) || 0) + 1);
  for (const fn of [...assinantes]) {
    try { fn(t); } catch (_) { /* um assinante quebrado não derruba os outros */ }
  }
}

export function assinarEscritas(fn) {
  if (typeof fn !== 'function') return () => {};
  assinantes.add(fn);
  return () => { assinantes.delete(fn); };
}

/** Soma das versões das tabelas (sobe a cada gravação concluída em qualquer uma). */
export function versaoEscritas(tabelas = []) {
  let soma = 0;
  for (const t of tabelas) soma += versoes.get(String(t).toLowerCase()) || 0;
  return soma;
}

/** Leitura em voo só é reaproveitada se começou depois da última gravação. */
export function podeReaproveitarLeitura(emVoo, versaoAtual) {
  return !!emVoo && emVoo.version === versaoAtual;
}
