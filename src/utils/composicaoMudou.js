/**
 * Tour v6 (Frente A, item 2): salvar sem mudar nada regravava a receita
 * inteira (lê ids antigos, insere cada linha, apaga cada linha antiga: uma ida
 * à rede por linha no web). Com a mesma composição, pula essa parte.
 *
 * Compara listas de { tipo, id, quantidade } sem ligar para a ordem e com a
 * quantidade normalizada ("0,5" = "0.5" = 0.5). Lista inválida = mudou (na
 * dúvida, grava).
 */
function qtdNum(q) {
  if (q === null || q === undefined || q === '') return 0;
  if (typeof q === 'number') return Number.isFinite(q) ? q : NaN;
  const s = String(q).trim();
  // "1.000,5" (pt-BR) → 1000.5; "0,5" → 0.5; "0.5" → 0.5
  const t = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

function chaves(lista) {
  return lista.map((it) => `${it?.tipo}|${it?.id}|${Math.round(qtdNum(it?.quantidade) * 1e6) / 1e6}`).sort();
}

export function composicaoMudou(antes, depois) {
  if (!Array.isArray(antes) || !Array.isArray(depois)) return true;
  if (antes.length !== depois.length) return true;
  const a = chaves(antes);
  const b = chaves(depois);
  if (a.some((k) => k.includes('NaN')) || b.some((k) => k.includes('NaN'))) return true;
  return a.some((k, i) => k !== b[i]);
}

/** Itens do snapshot do formulário (JSON de buildFormSnapshot) ou null. */
export function itensDoSnapshot(snapshot) {
  if (typeof snapshot !== 'string' || !snapshot) return null;
  try {
    const o = JSON.parse(snapshot);
    return Array.isArray(o?.itens) ? o.itens : null;
  } catch { return null; }
}
