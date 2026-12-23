/**
 * dataSync — Sessão 28.43
 *
 * Pub-sub minimalista para sincronização cross-screen quando dados de
 * uma tabela mudam. Resolve o problema "atualizei preço em AtualizarPrecos
 * mas a lista de Insumos mostra preço velho" — o useFocusEffect do React
 * Navigation às vezes não dispara confiavelmente em tab switches no web.
 *
 * Uso:
 *   // Após save:
 *   notifyDataChanged('materias_primas');
 *
 *   // Em telas que listam essa tabela:
 *   useEffect(() => subscribeDataChanged((table) => {
 *     if (table === 'materias_primas') loadData();
 *   }), []);
 *
 * Também guarda um timestamp da última mudança por tabela; useful pra
 * invalidação tardia (loadData pula se já está fresh).
 */

const listeners = new Set();
const lastUpdate = {};

/**
 * Notifica que uma tabela mudou. Chama todos os subscribers com o nome
 * da tabela.
 */
export function notifyDataChanged(table, linha = null) {
  if (!table) return;
  lastUpdate[table] = Date.now();
  // Tour 12 (F06): a linha já gravada vai junto (opcional). A lista troca o
  // item na hora, antes de reler do servidor (~0,5-2 s com o preço antigo).
  if (linha && linha.id != null) linhasRecentes.set(`${table}:${linha.id}`, { linha, em: Date.now() });
  // Snapshot pra evitar mutation durante iteração
  const snapshot = Array.from(listeners);
  for (const cb of snapshot) {
    try { cb(table, linha); } catch (e) { console.warn('[dataSync] listener error', e); }
  }
}

// Linhas gravadas há pouco (ver notifyDataChanged). Uma releitura que saiu
// ANTES da gravação e volta depois dela não pode pôr o valor velho de volta.
const linhasRecentes = new Map();

/**
 * Aplica nas `rows` as linhas de `table` gravadas depois de `desde` (ms),
 * nos últimos 15 s. Devolve um array novo (ou o mesmo, se nada mudou).
 */
export function aplicarLinhasRecentes(table, rows, desde) {
  if (!Array.isArray(rows) || !linhasRecentes.size) return rows;
  const agora = Date.now();
  let mudou = false;
  const out = rows.map((r) => {
    const rec = r && linhasRecentes.get(`${table}:${r.id}`);
    if (!rec) return r;
    if (agora - rec.em > 15000) { linhasRecentes.delete(`${table}:${r.id}`); return r; }
    if (rec.em <= desde) return r;
    mudou = true;
    return { ...r, ...rec.linha };
  });
  return mudou ? out : rows;
}

/**
 * Inscreve um callback. Retorna função de unsubscribe.
 */
/** Tour v6 (337): linhas gravadas pela conta que saiu não entram nas listas da próxima. */
export function esquecerLinhasRecentes() { linhasRecentes.clear(); }

export function subscribeDataChanged(cb) {
  if (typeof cb !== 'function') return () => {};
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/**
 * Timestamp (ms) da última notificação pra essa tabela. Zero se nunca
 * foi notificada.
 */
export function getLastUpdate(table) {
  return lastUpdate[table] || 0;
}
