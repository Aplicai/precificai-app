/**
 * cascadeRecalc — APP-08, 09, 10, 23
 *
 * Quando um insumo tem o preço atualizado, a mudança precisa propagar:
 *   insumo  →  preparo  →  produto  →  combo  →  delivery_produto
 *
 * Hoje a app não faz cascade automático: a testadora atualizou o preço
 * do ovo nos insumos, abriu o preparo "massa de bolo branca" e o valor
 * do ovo NÃO atualizou. Já a farinha atualizou — comportamento
 * inconsistente que confunde o usuário.
 *
 * Estratégia escolhida (compromisso entre simplicidade e correção):
 *   - Não fazer cascade automático recalculando tudo a cada UPDATE (caro
 *     e perigoso se houver bug).
 *   - Em vez disso: recalcular sob demanda quando o usuário abre uma
 *     tela que mostra preços agregados (preparos, produtos, combos).
 *   - Adicionar funções utilitárias `recalcularPreparo`, `recalcularProduto`
 *     e `recalcularCombo` chamadas pela cada tela ao montar.
 *
 * Isso garante que o usuário sempre vê o valor mais recente, mesmo que
 * o cache de `custo_por_kg` (preparo) ou `custo` (combo) esteja stale.
 */

import { estaSomenteLeitura } from '../utils/somenteLeitura';
import { calcCustoIngrediente, calcCustoPreparo, getDivisorRendimento, calcCustoPorKgPreparo, calcCustosPreparos, custoPreparoDifere } from '../utils/calculations';
import { resolveCustoUnitarioItemCombo } from '../utils/comboPricing';
import { isErrorResult, rowsOrThrow } from '../database/dbResult';

async function clearQueryCache() {
  try {
    const mod = await import('../database/supabaseDb');
    mod.clearQueryCache?.();
  } catch (_) { /* nativo/teste: sem wrapper */ }
}

const safe = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// Tabela que pode não existir em DB legado (SQLite antigo LANÇA "no such
// table" → lista vazia). Erro MARCADO do wrapper (rede/sessão/RLS) não é
// "vazio": lança DbReadError pra ninguém gravar custo em cima dele.
async function lerTabelaOpcional(db, sql, params) {
  let rows;
  try {
    rows = await db.getAllAsync(sql, params);
  } catch (_) {
    return [];
  }
  return rowsOrThrow(rows);
}

/**
 * Recalcula `custo_por_kg` de um preparo a partir dos insumos atuais.
 * Persiste no DB.
 *
 * Sessão 28.37: agora também considera sub-preparos (preparos usados como ingrediente
 * dentro de outro preparo). Lê preparo_subpreparos e soma calcCustoPreparo de cada.
 * NÃO é recursivo aqui — cada sub-preparo usa seu `custo_por_kg` atual em DB.
 * `recalcularTodosPreparos` cuida da ordem iterando N vezes até estabilizar.
 */
export async function recalcularPreparo(db, preparoId) {
  // C18 (tour 9): as 4 leituras saem juntas (eram em fila: ~7 idas ao servidor).
  const [p, ingsRaw, subs, embs] = await Promise.all([
    db.getFirstAsync('SELECT * FROM preparos WHERE id = ?', [preparoId]),
    db.getAllAsync(
      'SELECT pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM preparo_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.preparo_id = ?',
      [preparoId]
    ),
    // Sessão 28.37: sub-preparos. Silencioso se a tabela não existir (DB legado).
    lerTabelaOpcional(db,
      'SELECT ps.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM preparo_subpreparos ps JOIN preparos pr ON pr.id = ps.sub_preparo_id WHERE ps.preparo_id = ?',
      [preparoId]
    ),
    // Auditoria 2026-09-09 [B1]: embalagens da receita base (preparo_embalagens)
    // ENTRAM no custo — o form (PreparoFormScreen) promete isso na UI e agora
    // soma a mesma coisa: Σ preco_unitario × quantidade_utilizada.
    // Silencioso se a tabela não existir (DB legado).
    lerTabelaOpcional(db,
      'SELECT pe.quantidade_utilizada, em.preco_unitario FROM preparo_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id WHERE pe.preparo_id = ?',
      [preparoId]
    ),
  ]);
  if (!p) return null;
  // Auditoria 12/2026: leitura com erro (wrapper devolve [] MARCADO) virava
  // "sem ingredientes" e gravava custo 0. Agora lança (rowsOrThrow) e nada é gravado.
  const ings = rowsOrThrow(ingsRaw);
  const custoInsumos = ings.reduce((a, i) => a + calcCustoIngrediente(i.preco_por_kg, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida), 0);

  const custoSubs = subs.reduce(
    (a, s) => a + (Number(s.custo_por_kg) > 0 && Number(s.quantidade_utilizada) > 0
      ? calcCustoPreparo(s.custo_por_kg, s.quantidade_utilizada, s.unidade_medida || 'g')
      : 0),
    0
  );

  const custoEmbs = embs.reduce((a, e) => a + safe(e.preco_unitario) * safe(e.quantidade_utilizada), 0);

  // Receita sem nenhuma linha = custo digitado à mão: não toca (mesma regra de
  // sincronizarCustosPreparos). Antes gravava 0 e apagava o custo.
  if (ings.length + subs.length + embs.length === 0) return null;

  const custoTotal = custoInsumos + custoSubs + custoEmbs;
  const rendimento = safe(p.rendimento_total);
  // Sessão 28.72 — fórmula canônica do form (sempre * 1000)
  const custoPorKg = rendimento > 0
    ? calcCustoPorKgPreparo(custoTotal, rendimento, p.unidade_medida)
    : custoTotal;
  // custo_total vai junto: gravar só custo_por_kg deixava o total congelado no
  // valor antigo (ex.: o que o Kit de Início escreveu) e a lista mostrava lixo.
  await db.runAsync('UPDATE preparos SET custo_por_kg = ?, custo_total = ? WHERE id = ?', [custoPorKg, custoTotal, preparoId]);
  return { id: preparoId, custoTotal, custoPorKg };
}

/**
 * Recalcula custo total e custo unitário de um produto a partir dos
 * insumos + preparos + embalagens atuais. NÃO persiste preço de venda.
 */
export async function recalcularProduto(db, produtoId) {
  const prod = await db.getFirstAsync('SELECT * FROM produtos WHERE id = ?', [produtoId]);
  if (!prod) return null;

  const [ings, preps, embs] = await Promise.all([
    db.getAllAsync(
      'SELECT pi.quantidade_utilizada, mp.preco_por_kg, mp.unidade_medida FROM produto_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id WHERE pi.produto_id = ?',
      [produtoId]
    ),
    db.getAllAsync(
      'SELECT pp.quantidade_utilizada, pr.custo_por_kg, pr.unidade_medida FROM produto_preparos pp JOIN preparos pr ON pr.id = pp.preparo_id WHERE pp.produto_id = ?',
      [produtoId]
    ),
    db.getAllAsync(
      'SELECT pe.quantidade_utilizada, em.preco_unitario FROM produto_embalagens pe JOIN embalagens em ON em.id = pe.embalagem_id WHERE pe.produto_id = ?',
      [produtoId]
    ),
  ]);

  const custoIng = (ings || []).reduce((a, i) => a + calcCustoIngrediente(i.preco_por_kg, i.quantidade_utilizada, i.unidade_medida, i.unidade_medida), 0);
  const custoPr = (preps || []).reduce((a, pp) => a + calcCustoPreparo(pp.custo_por_kg, pp.quantidade_utilizada, pp.unidade_medida || 'g'), 0);
  const custoEmb = (embs || []).reduce((a, e) => a + safe(e.preco_unitario) * safe(e.quantidade_utilizada), 0);
  const custoTotal = custoIng + custoPr + custoEmb;
  const divisor = getDivisorRendimento(prod);
  const custoUnitario = divisor > 0 ? custoTotal / divisor : custoTotal;
  return { id: produtoId, custoTotal, custoUnitario };
}

/**
 * Recalcula custo de um combo somando os custos dos componentes.
 * Persiste no DB.
 */
export async function recalcularCombo(db, comboId) {
  const c = await db.getFirstAsync('SELECT * FROM delivery_combos WHERE id = ?', [comboId]);
  if (!c) return null;
  const itens = await db.getAllAsync('SELECT * FROM delivery_combo_itens WHERE combo_id = ?', [comboId]);
  let custo = 0;
  for (const item of itens || []) {
    const qt = safe(item.quantidade);
    if (item.tipo === 'produto') {
      const r = await recalcularProduto(db, item.item_id);
      custo += (r?.custoUnitario || 0) * qt;
    } else if (item.tipo === 'materia_prima') {
      // Auditoria 2026-09-09 [B2]: `quantidade` do item está na unidade NATIVA do
      // insumo (kg, L, un, g — a mesma que o modal de combo mostra no badge).
      // Antes fixava 'g' → "1 kg de farinha a R$ 5/kg" virava R$ 0,005.
      // Mesma função do modal/lista de combos (comboPricing.resolveCustoUnitarioItemCombo).
      const m = await db.getFirstAsync('SELECT preco_por_kg, unidade_medida FROM materias_primas WHERE id = ?', [item.item_id]);
      if (m) custo += resolveCustoUnitarioItemCombo('materia_prima', m).custo * qt;
    } else if (item.tipo === 'preparo') {
      const p = await db.getFirstAsync('SELECT custo_por_kg, unidade_medida FROM preparos WHERE id = ?', [item.item_id]);
      if (p) custo += resolveCustoUnitarioItemCombo('preparo', p).custo * qt;
    } else if (item.tipo === 'embalagem') {
      const e = await db.getFirstAsync('SELECT preco_unitario FROM embalagens WHERE id = ?', [item.item_id]);
      if (e) custo += resolveCustoUnitarioItemCombo('embalagem', e).custo * qt;
    }
  }
  // Sessão 28.44 — bug #4: schema delivery_combos não tem coluna `custo`.
  // Antes: UPDATE falhava silenciosamente (catch warns) toda vez. Agora:
  // não persistimos. DeliveryCombosScreen sempre re-deriva client-side.
  // (Se um dia for útil cachear, adicionar coluna em migration primeiro.)
  return { id: comboId, custo };
}

/**
 * Recalcula TODOS os preparos do usuário. Usado quando um insumo tem
 * preço atualizado.
 *
 * Sessão 28.37: agora itera até estabilizar (max 5 passadas) — quando preparo A
 * usa preparo B (sub-preparo), recalcular A precisa do custo_por_kg atualizado
 * de B. Sem ordenação topológica, basta iterar até que nenhum custo mude. Com
 * 10 níveis de profundidade real, 5 passadas garante convergência com folga.
 * Ciclos são prevenidos no UI (PreparoForm.loadPreparosCatalogo + CHECK no DB).
 */
export async function recalcularTodosPreparos(db) {
  const preparos = await db.getAllAsync('SELECT id FROM preparos');
  if (isErrorResult(preparos)) return 0;
  const ids = (preparos || []).map(p => p.id);
  const MAX_PASSES = 5;
  let prevHash = '';
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    for (const id of ids) {
      try { await recalcularPreparo(db, id); } catch (e) { console.warn('[cascadeRecalc.preparo]', id, e); }
    }
    // Lê custos atuais — se nada mudou desde a passada anterior, encerra.
    try {
      const snap = await db.getAllAsync('SELECT id, custo_por_kg FROM preparos ORDER BY id');
      if (isErrorResult(snap)) break;
      const hash = (snap || []).map(r => `${r.id}:${Number(r.custo_por_kg).toFixed(6)}`).join('|');
      if (hash === prevHash) break;
      prevHash = hash;
    } catch (_) { break; }
  }
  return ids.length;
}

/**
 * Recalcula TODOS os combos. Usado quando produtos componentes mudam.
 */
export async function recalcularTodosCombos(db) {
  const combos = await db.getAllAsync('SELECT id FROM delivery_combos');
  for (const c of combos || []) {
    try { await recalcularCombo(db, c.id); } catch (e) { console.warn('[cascadeRecalc.combo]', c.id, e); }
  }
  return (combos || []).length;
}

/**
 * Atalho: cascade completo a partir de mudança em insumo.
 * Recalcula preparos → combos. Produtos são recalculados sob demanda
 * (não persistem `custo` no schema).
 */
export async function cascadeFromInsumo(db) {
  const nPreparos = await recalcularTodosPreparos(db);
  const nCombos = await recalcularTodosCombos(db);
  // Sessão 28.36: invalidação granular não bastava — chaves de cache do
  // wrapper supabaseDb incluem o SQL inteiro, então 'SELECT * FROM preparos'
  // NÃO incluía 'materias_primas' e ficava em cache mesmo após o cascade
  // atualizar custo_por_kg. Resultado: tela Preparos mostrava custo antigo
  // por até 2s após editar insumo. Clear total é simples e robusto.
  try {
    const { clearQueryCache } = await import('../database/supabaseDb');
    clearQueryCache?.();
  } catch (_) {}
  return { preparos: nPreparos, combos: nCombos };
}


/**
 * Audit C3/A12 — cascade DIRECIONADO: recalcula só os preparos afetados por um
 * insumo (uso direto) e sobe pelos pais via `preparo_subpreparos` até convergir
 * (máx 5 níveis). Bem mais barato que `recalcularTodosPreparos` e, ao contrário
 * do cascade inline antigo do MateriaPrimaForm, inclui sub-preparos.
 */
export async function recalcularPreparosDoInsumo(db, insumoId) {
  const direct = await db.getAllAsync(
    'SELECT DISTINCT preparo_id FROM preparo_ingredientes WHERE materia_prima_id = ?', [insumoId]
  );
  return _recalcularPreparosESeusPais(db, (direct || []).map(r => r.preparo_id));
}

/**
 * C18 (tour 9) — preço de um ingrediente mudou: regrava o `custo` das linhas
 * de preparo_ingredientes DESTE ingrediente (em paralelo) e recalcula as
 * receitas base que o usam e seus pais. Antes (inline no MateriaPrimaForm):
 * para cada receita base relia todos os ingredientes e regravava linha a
 * linha, em sequência — ~5 s de "Salvando…".
 * → ids das receitas base recalculadas.
 */
export async function propagarPrecoDoInsumo(db, insumoId, { precoPorKg, unidade } = {}) {
  const linhas = rowsOrThrow(await db.getAllAsync(
    'SELECT preparo_id, quantidade_utilizada FROM preparo_ingredientes WHERE materia_prima_id = ?', [insumoId]
  ));
  if (!linhas.length) return [];
  const un = unidade || 'g';
  // Uma gravação por (receita, ingrediente), como antes; todas ao mesmo tempo.
  const porPreparo = new Map();
  for (const l of linhas) {
    if (l?.preparo_id == null) continue;
    porPreparo.set(l.preparo_id, calcCustoIngrediente(Number(precoPorKg) || 0, l.quantidade_utilizada, un, un));
  }
  await Promise.all([...porPreparo].map(([prepId, custo]) => db.runAsync(
    'UPDATE preparo_ingredientes SET custo=? WHERE preparo_id=? AND materia_prima_id=?',
    [custo, prepId, insumoId]
  ).catch((e) => { console.warn('[cascadeRecalc.propagarPreco]', prepId, e); })));
  return _recalcularPreparosESeusPais(db, [...porPreparo.keys()]);
}

/**
 * Audit A12 — `cascadeFromPreparo` era importado pelo ProdutoForm mas não existia
 * (no-op silencioso). Recalcula o preparo e todos os pais que o usam como sub-preparo,
 * depois os combos.
 */
export async function cascadeFromPreparo(db, preparoId) {
  await _recalcularPreparosESeusPais(db, [preparoId]);
  await recalcularTodosCombos(db);
  // Antes chamava clearQueryCache() sem importar → ReferenceError engolido pelo caller.
  await clearQueryCache();
}

async function _recalcularPreparosESeusPais(db, startIds) {
  const done = new Set();
  let ids = new Set((startIds || []).filter(Boolean));
  for (let pass = 0; pass < 5 && ids.size > 0; pass++) {
    // C18 (tour 9): as receitas do mesmo nível são recalculadas em paralelo
    // (antes uma por vez: 3 idas ao servidor cada, em fila).
    // Um pai calculado no MESMO nível que o filho (em paralelo) pode ter lido o
    // custo antigo do filho: ele volta na próxima passada.
    const feitosAntes = new Set(done);
    await Promise.all([...ids].map((id) => recalcularPreparo(db, id)
      .catch((e) => { console.warn('[cascadeRecalc.preparo]', id, e); })));
    for (const id of ids) done.add(id);
    let parents = [];
    try {
      const list = [...ids];
      parents = await db.getAllAsync(
        `SELECT DISTINCT preparo_id FROM preparo_subpreparos WHERE sub_preparo_id IN (${list.map(() => '?').join(',')})`,
        list
      );
    } catch (_) { /* DB legado sem preparo_subpreparos */ }
    ids = new Set((parents || []).map(r => r.preparo_id).filter(x => x && !feitosAntes.has(x)));
  }
  return [...done];
}


// PostgREST corta leituras em 1000 linhas (max-rows padrão do Supabase) e o
// wrapper não pagina. Lista cortada daria custo MENOR — nesse caso não grava.
const MAX_LINHAS_SYNC = 1000;
let _syncEmVoo = null;

/**
 * Sincroniza custo_total/custo_por_kg de TODAS as receitas base com os preços
 * atuais dos insumos/embalagens/sub-receitas (bug 2026-10: "R$ 0,01" no
 * Brigadeiro — custo gravado pelo Kit de Início antigo nunca era refeito se o
 * preço do insumo mudasse por um caminho sem cascade, ex.: reajuste em massa).
 *
 * 6 leituras simples (sem JOIN) + UPDATE só nas receitas cujo valor gravado
 * diverge. Receitas sem linhas não são tocadas (custo manual). Qualquer falha
 * de leitura → não grava nada e devolve null. Chamadas simultâneas compartilham
 * a mesma execução.
 *
 * Retorna Map(id → { custo_total, custo_por_kg }) ou null. O Map leva
 * `alterados` = quantas receitas foram regravadas (a Home recarrega se > 0).
 */
export function sincronizarCustosPreparos(db) {
  // Só leitura (teste acabou): abrir uma tela não pode tentar regravar custos.
  if (estaSomenteLeitura()) return Promise.resolve(null);
  if (_syncEmVoo) return _syncEmVoo;
  _syncEmVoo = _sincronizarCustosPreparos(db).finally(() => { _syncEmVoo = null; });
  return _syncEmVoo;
}

async function _sincronizarCustosPreparos(db) {
  const leituras = await Promise.all([
    db.getAllAsync('SELECT * FROM preparos'),
    db.getAllAsync('SELECT * FROM preparo_ingredientes'),
    db.getAllAsync('SELECT * FROM materias_primas'),
    db.getAllAsync('SELECT * FROM preparo_subpreparos'),
    db.getAllAsync('SELECT * FROM preparo_embalagens'),
    db.getAllAsync('SELECT * FROM embalagens'),
  ]);
  if (leituras.some(r => !Array.isArray(r) || isErrorResult(r) || r.length >= MAX_LINHAS_SYNC)) return null;
  const [preparos, ingredientes, materias, subpreparos, embalagensLinhas, embalagens] = leituras;
  const custos = calcCustosPreparos({ preparos, ingredientes, materias, subpreparos, embalagensLinhas, embalagens });

  const divergentes = preparos.filter(p => {
    const c = custos.get(p.id);
    return c && (custoPreparoDifere(p.custo_por_kg, c.custo_por_kg) || custoPreparoDifere(p.custo_total, c.custo_total));
  });
  let alterados = 0;
  for (const p of divergentes) {
    const c = custos.get(p.id);
    try {
      await db.runAsync('UPDATE preparos SET custo_por_kg = ?, custo_total = ? WHERE id = ?', [c.custo_por_kg, c.custo_total, p.id]);
      alterados++;
    } catch (e) { console.warn('[cascadeRecalc.sincronizar]', p.id, e); }
  }
  custos.alterados = alterados;
  return custos;
}

/**
 * Atalho pras telas: devolve `rows` (linhas de `preparos` já carregadas) com
 * custo_total/custo_por_kg trocados pelos valores atuais. Linhas sincronizadas
 * levam `_custoSincronizado: true` (custo 0 aí é real, não "ainda não carregou").
 * Se a sincronização falhar, devolve `rows` como veio — nunca derruba a tela.
 */
// `custosEmAndamento` (opcional): sincronizarCustosPreparos(db) já iniciado
// junto com a leitura das linhas (rodada 19: abrir um produto esperava a
// lista e SÓ DEPOIS as 6 leituras da sincronização).
export async function aplicarCustosPreparos(db, rows, custosEmAndamento) {
  // Leitura que falhou (marcada pelo wrapper) volta intacta — a tela precisa ver a marca.
  if (!Array.isArray(rows) || rows.length === 0 || isErrorResult(rows)) return rows;
  try {
    const custos = await (custosEmAndamento || sincronizarCustosPreparos(db));
    if (!custos) return rows;
    return rows.map(r => {
      const c = custos.get(r.id);
      return c ? { ...r, custo_total: c.custo_total, custo_por_kg: c.custo_por_kg, _custoSincronizado: true } : r;
    });
  } catch (e) {
    console.warn('[cascadeRecalc.aplicarCustosPreparos]', e);
    return rows;
  }
}
