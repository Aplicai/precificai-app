/**
 * Jornada de missões (novo onboarding, contrato docs/onboarding/contrato-v2.md).
 *
 * Progresso por conta, na tabela `jornada_missoes` (migration
 * 20261210150000_jornada_missoes.sql), lida e gravada direto pelo client do
 * Supabase. Nada aqui lança: falha de rede/RLS devolve vazio (a Home e a
 * Entrada nunca quebram por causa da jornada).
 *
 * Missões, em ordem: 'entrada' (1º preço), 'tres_precos', 'conferir_precos',
 * 'negocio_whatsapp', 'lista_compras'. ('delivery' saiu em 16/12/2026: só
 * interessa a quem vende por app e travava quem está começando. O Delivery
 * continua em Mais › Delivery.)
 *
 * `missoesDerivadas(db)` marca como feitas as missões que os dados da conta já
 * provam (contas antigas veem o progresso certo sem gravar nada).
 */
import { supabase } from '../config/supabase';
import { isErrorResult } from '../database/dbResult';
import { MARCA_VALOR_ESTIMADO } from '../utils/insumoDisplay';
import { digitosTelefone } from '../utils/telefoneBR';

const TABELA = 'jornada_missoes';

export const MISSOES = ['entrada', 'tres_precos', 'conferir_precos', 'negocio_whatsapp', 'lista_compras'];

function vazia(erro = false) {
  return { concluidas: new Set(), entrada: null, dados: {}, temLinhaEntrada: false, erro };
}

async function usuarioId() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.user?.id || null;
  } catch (_) {
    return null;
  }
}

function objeto(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

/**
 * → { concluidas: Set<string>, entrada: { fase, estado, adiada_em } | null,
 *     dados: { [missao]: object }, temLinhaEntrada: boolean, erro: boolean }
 * `entrada` só vem enquanto a 1ª entrada não foi concluída (é de onde ela continua).
 * `erro: true` = não deu para ler (sem sessão, rede, tabela ausente): quem chama
 * não deve gravar nem concluir nada com base neste resultado vazio.
 */
export async function lerJornada() {
  try {
    const uid = await usuarioId();
    if (!uid) return vazia(true);
    const { data, error } = await supabase
      .from(TABELA)
      .select('missao, concluida_em, dados')
      .eq('user_id', uid);
    if (error || !Array.isArray(data)) return vazia(true);
    const out = vazia(false);
    for (const row of data) {
      if (!row || !row.missao) continue;
      out.dados[row.missao] = objeto(row.dados);
      if (row.concluida_em) out.concluidas.add(row.missao);
    }
    const dEntrada = out.dados.entrada;
    if (!out.concluidas.has('entrada') && dEntrada
      && (dEntrada.fase != null || dEntrada.estado != null || dEntrada.adiada_em != null)) {
      out.entrada = { fase: dEntrada.fase ?? null, estado: dEntrada.estado ?? null, adiada_em: dEntrada.adiada_em ?? null };
    }
    // Linha 'entrada' existir (mesmo sem concluir) = conta passou pela entrada nova.
    out.temLinhaEntrada = Object.prototype.hasOwnProperty.call(out.dados, 'entrada');
    return out;
  } catch (_) {
    return vazia(true);
  }
}

async function lerLinha(uid, missao) {
  const { data, error } = await supabase
    .from(TABELA)
    .select('missao, concluida_em, dados')
    .eq('user_id', uid)
    .eq('missao', missao)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function gravar(uid, missao, campos) {
  const { error } = await supabase
    .from(TABELA)
    .upsert(
      { user_id: uid, missao, ...campos, atualizado_em: new Date().toISOString() },
      { onConflict: 'user_id,missao' },
    );
  if (error) throw error;
}

/**
 * Guarda em que fase a pessoa parou na 1ª entrada (missao='entrada').
 * O upsert NUNCA leva `concluida_em`: linha nova nasce sem conclusão (null) e
 * uma gravação parcial atrasada não desfaz uma entrada já concluída.
 * `dados` é mesclado: chaves já gravadas (ex.: `adiada_em`, `celebrada_em`)
 * ficam; `extra` (opcional, ex.: { adiada_em }) entra junto.
 * → true se gravou.
 */
export async function salvarEntradaParcial(fase, estado, extra) {
  try {
    const uid = await usuarioId();
    if (!uid) return false;
    const atual = await lerLinha(uid, 'entrada');
    const dados = { ...objeto(atual?.dados), ...objeto(extra), fase: fase ?? null, estado: estado ?? null };
    await gravar(uid, 'entrada', { dados });
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Marca a missão como feita (concluida_em = agora). Já feita: mantém a data
 * original. `extra` (opcional) entra em `dados` (ex.: { produtoId, preco }).
 * → true se ficou marcada.
 */
export async function concluirMissao(chave, extra) {
  try {
    if (!MISSOES.includes(chave)) return false;
    const uid = await usuarioId();
    if (!uid) return false;
    const atual = await lerLinha(uid, chave);
    if (atual?.concluida_em && !extra) return true;
    await gravar(uid, chave, {
      concluida_em: atual?.concluida_em || new Date().toISOString(),
      dados: { ...objeto(atual?.dados), ...objeto(extra) },
    });
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Linhas de apoio que NÃO são missões (trilha da Home: 'trilha', 'fechamento').
 * `mudar(dadosAtuais)` devolve os dados novos; a linha nunca recebe
 * `concluida_em` (não conta no progresso das missões). → true se gravou.
 */
export const LINHAS_DE_APOIO = ['trilha', 'fechamento'];
export async function atualizarDadosDaLinha(missao, mudar) {
  try {
    if (!LINHAS_DE_APOIO.includes(missao) || typeof mudar !== 'function') return false;
    const uid = await usuarioId();
    if (!uid) return false;
    const atual = await lerLinha(uid, missao);
    const dados = objeto(mudar(objeto(atual?.dados)));
    await gravar(uid, missao, { dados });
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Confete já mostrado para estas missões (uma vez por missão, em qualquer
 * aparelho). Missão derivada dos dados e sem linha ainda: grava a linha já
 * concluída, com `dados.celebrada_em`.
 */
export async function marcarCelebradas(chaves) {
  const lista = (chaves || []).filter((c) => MISSOES.includes(c));
  if (!lista.length) return false;
  try {
    const uid = await usuarioId();
    if (!uid) return false;
    const agora = new Date().toISOString();
    for (const chave of lista) {
      const atual = await lerLinha(uid, chave);
      await gravar(uid, chave, {
        concluida_em: atual?.concluida_em || agora,
        dados: { ...objeto(atual?.dados), celebrada_em: agora },
      });
    }
    return true;
  } catch (_) {
    return false;
  }
}

function linhas(rows) {
  return Array.isArray(rows) && !isErrorResult(rows) ? rows : null;
}

async function tentar(db, sql) {
  try {
    return linhas(await db.getAllAsync(sql));
  } catch (_) {
    return null;
  }
}

/**
 * Missões que os dados da conta já provam (Set). Leitura com erro nunca marca
 * nada (erro do wrapper vem como `[]`, que não pode virar "feito").
 * - ≥ 1 produto com preço → 'entrada'; ≥ 3 → 'tres_precos'
 * - nome do negócio + telefone (DDD + número) no perfil → 'negocio_whatsapp'
 * - `opts.conferirPeloDado`: todos os ingredientes com preço próprio (nenhum
 *   zerado ou estimado do Kit) → 'conferir_precos'. Só para quem NÃO passou
 *   pela entrada nova: lá os preços vêm da média do mercado e precisam ser
 *   conferidos de verdade.
 * - `opts.contagem` (objeto): recebe `precos` = produtos com preço (só se a
 *   leitura deu certo), para o título da missão 'tres_precos'.
 */
export async function missoesDerivadas(db, opts = {}) {
  const feitas = new Set();
  if (!db) return feitas;
  try {
    const [produtos, perfil, insumos, ings, preps, embs] = await Promise.all([
      tentar(db, 'SELECT id, preco_venda FROM produtos'),
      tentar(db, 'SELECT nome_negocio, telefone FROM perfil LIMIT 1'),
      opts.conferirPeloDado ? tentar(db, 'SELECT valor_pago, marca FROM materias_primas') : Promise.resolve(null),
      tentar(db, 'SELECT produto_id FROM produto_ingredientes'),
      tentar(db, 'SELECT produto_id FROM produto_preparos'),
      tentar(db, 'SELECT produto_id FROM produto_embalagens'),
    ]);

    // Tour 7 (C29): o cardápio importado cria produtos com o preço que a
    // pessoa já cobra, mas SEM receita, e isso dava "Missão feita: Seu
    // primeiro preço!" sem nenhum preço calculado. Preço "feito" = produto
    // com preço E com receita (ingrediente, base ou embalagem).
    const receitasOk = Array.isArray(ings) || Array.isArray(preps) || Array.isArray(embs);
    const comReceita = new Set(
      [...(ings || []), ...(preps || []), ...(embs || [])].map((r) => String(r?.produto_id)),
    );
    const comPreco = receitasOk
      ? (produtos || []).filter((p) => Number(p?.preco_venda) > 0 && comReceita.has(String(p?.id))).length
      : 0;
    // Contagem para o título ao vivo da missão ("Faça 3 preços (1 de 3)").
    // Só com leitura OK (produtos null = erro: não mostra número).
    if (opts.contagem && typeof opts.contagem === 'object' && Array.isArray(produtos) && receitasOk) opts.contagem.precos = comPreco;
    if (comPreco >= 1) feitas.add('entrada');
    if (comPreco >= 3) feitas.add('tres_precos');

    const p = (perfil || [])[0];
    if (p && String(p.nome_negocio || '').trim() && digitosTelefone(p.telefone).length >= 10) {
      feitas.add('negocio_whatsapp');
    }

    if (opts.conferirPeloDado && insumos && insumos.length > 0) {
      const todosConferidos = insumos.every((r) => Number(r?.valor_pago) > 0 && r?.marca !== MARCA_VALOR_ESTIMADO);
      if (todosConferidos) feitas.add('conferir_precos');
    }
  } catch (_) { /* nada derivado */ }
  return feitas;
}

/**
 * Título e texto da missão 'tres_precos' com a contagem ao vivo. O antigo
 * "3 preços prontos" parecia missão feita com 1 produto só.
 * precos: produtos com preço (null/undefined = não deu para contar).
 */
export const META_PRECOS = 3;
export function textoTresPrecos(precos) {
  const n = Number.isFinite(Number(precos)) && precos != null ? Math.max(0, Math.floor(Number(precos))) : null;
  if (n != null && n >= META_PRECOS) return { titulo: '3 preços prontos', texto: 'Sua tabela de preços está pronta para mandar no WhatsApp.' };
  const titulo = n == null ? 'Faça 3 preços' : `Faça 3 preços (${n} de ${META_PRECOS})`;
  const faltam = n == null ? null : META_PRECOS - n;
  // Tour 12 (D06): a tabela do WhatsApp já abre com 1 ou 2 produtos (atalho
  // WhatsApp da Home). A missão não promete "ganhar" o que já existe: diz que
  // a tabela fica completa com 3.
  const texto = faltam == null
    ? 'Com 3 produtos com preço sua tabela de preços para o WhatsApp fica completa.'
    : `${faltam === 1 ? 'Mais 1 produto' : `Mais ${faltam} produtos`} e sua tabela de preços para o WhatsApp fica completa.`;
  return { titulo, texto };
}

/** Progresso para a Home: { feitas, total, proxima } (proxima = 1ª não feita, ou null). */
export function progressoJornada(concluidas) {
  const set = concluidas instanceof Set ? concluidas : new Set(concluidas || []);
  const feitas = MISSOES.filter((m) => set.has(m)).length;
  return { feitas, total: MISSOES.length, proxima: MISSOES.find((m) => !set.has(m)) || null };
}

// ── Fila do cardápio (docs/ia-importar/contrato.md) ─────────────────────
// Linha missao='cardapio', dados = { itens: [{ id, nome, tamanho, preco,
// categoria, pedido }], feitos: [id] }. NÃO é uma das 6 missões: nunca recebe
// concluida_em e não conta no progresso.

const FILA = 'cardapio';

function itemDaFila(it) {
  if (!it || typeof it !== 'object' || !it.id || !it.pedido) return null;
  const preco = Number(it.preco);
  return {
    id: String(it.id),
    nome: String(it.nome || it.pedido),
    tamanho: it.tamanho ?? null,
    preco: Number.isFinite(preco) && preco > 0 ? preco : null,
    categoria: it.categoria ?? null,
    pedido: String(it.pedido),
  };
}

/** `dados` da linha 'cardapio' (ex.: lerJornada().dados.cardapio) → { itens, feitos: Set }. */
export function filaDoCardapio(dados) {
  const d = objeto(dados);
  const itens = (Array.isArray(d.itens) ? d.itens : []).map(itemDaFila).filter(Boolean);
  const feitos = new Set((Array.isArray(d.feitos) ? d.feitos : []).map(String));
  return { itens, feitos };
}

/**
 * Grava a fila (substitui a anterior; quem chama junta com a antiga se quiser,
 * ver juntarFila em src/utils/cardapio.js). `feitos` recomeça vazio.
 * → true se gravou.
 */
export async function salvarFilaCardapio(itens) {
  try {
    const uid = await usuarioId();
    if (!uid) return false;
    const lista = (Array.isArray(itens) ? itens : []).map(itemDaFila).filter(Boolean).slice(0, 80);
    const atual = await lerLinha(uid, FILA);
    await gravar(uid, FILA, { dados: { ...objeto(atual?.dados), itens: lista, feitos: [] } });
    return true;
  } catch (_) {
    return false;
  }
}

/** → { itens, feitos: Set<id>, erro: boolean }. Nunca lança. */
export async function lerFilaCardapio() {
  try {
    const uid = await usuarioId();
    if (!uid) return { itens: [], feitos: new Set(), erro: true };
    const linha = await lerLinha(uid, FILA);
    return { ...filaDoCardapio(linha?.dados), erro: false };
  } catch (_) {
    return { itens: [], feitos: new Set(), erro: true };
  }
}

/** Marca o item da fila como calculado. → true se gravou. */
export async function marcarItemCardapioFeito(id) {
  try {
    if (!id) return false;
    const uid = await usuarioId();
    if (!uid) return false;
    const atual = await lerLinha(uid, FILA);
    if (!atual) return false;
    const dados = objeto(atual.dados);
    const feitos = new Set((Array.isArray(dados.feitos) ? dados.feitos : []).map(String));
    if (feitos.has(String(id))) return true;
    feitos.add(String(id));
    await gravar(uid, FILA, { dados: { ...dados, feitos: [...feitos] } });
    return true;
  } catch (_) {
    return false;
  }
}

// ── Rascunho de produto do cardápio (tour 16, rodada 17) ────────────────
// "Quer parar agora?" promete "você continua de onde parou", mas o produto do
// cardápio reaberto pela Home (Tchó Tchó) começava do zero: o progresso dele
// não era guardado (só o da 1ª entrada). Linha missao='rascunhos_cardapio',
// dados = { [produtoId]: { fase, estado, em } }. NÃO é missão (não conta no
// progresso). Apagado quando o preço do produto é salvo.

export const RASCUNHOS_CARDAPIO = 'rascunhos_cardapio';
const MAX_RASCUNHOS = 20;

function idProduto(id) {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? String(n) : null;
}

/** `dados` da linha de rascunhos → { [produtoId]: { fase, estado, em } } (só os válidos). */
export function rascunhosDoCardapio(dados) {
  const d = objeto(dados);
  const out = {};
  for (const [k, v] of Object.entries(d)) {
    const id = idProduto(k);
    const r = objeto(v);
    if (!id || !r.estado || typeof r.estado !== 'object') continue;
    out[id] = { fase: r.fase ?? null, estado: r.estado, em: r.em || null };
  }
  return out;
}

/**
 * Progresso guardado do produto `produtoId` (lerJornada()): o rascunho dele,
 * ou a 1ª entrada parada nesse mesmo produto do cardápio. → { fase, estado,
 * deEntrada } ou null.
 */
export function rascunhoDoProduto(jornada, produtoId) {
  const id = idProduto(produtoId);
  if (!id || !jornada || jornada.erro) return null;
  const r = rascunhosDoCardapio(jornada.dados?.[RASCUNHOS_CARDAPIO])[id];
  const e = jornada.entrada;
  const doItem = e?.estado?._ui?.itemCardapio?.produtoId;
  const daEntrada = e && e.estado && idProduto(doItem) === id ? { fase: e.fase ?? null, estado: e.estado, deEntrada: true, em: e.estado?._ui?.salvoEm || null } : null;
  if (r && daEntrada) return String(r.em || '') >= String(daEntrada.em || '') ? { ...r, deEntrada: false } : daEntrada;
  if (r) return { ...r, deEntrada: false };
  return daEntrada;
}

/** produtoIds (Number) com progresso guardado (rascunho ou 1ª entrada parada neles). */
export function idsComRascunho(jornada) {
  const ids = new Set();
  if (!jornada || jornada.erro) return ids;
  for (const k of Object.keys(rascunhosDoCardapio(jornada.dados?.[RASCUNHOS_CARDAPIO]))) ids.add(Number(k));
  const doItem = idProduto(jornada.entrada?.estado?._ui?.itemCardapio?.produtoId);
  if (doItem) ids.add(Number(doItem));
  return ids;
}

/** Guarda o progresso do produto (fica só os 20 mais recentes). → true se gravou. */
export async function salvarRascunhoProduto(produtoId, fase, estado) {
  try {
    const id = idProduto(produtoId);
    if (!id || !estado || typeof estado !== 'object') return false;
    const uid = await usuarioId();
    if (!uid) return false;
    const atual = await lerLinha(uid, RASCUNHOS_CARDAPIO);
    const todos = { ...rascunhosDoCardapio(atual?.dados), [id]: { fase: fase ?? null, estado, em: new Date().toISOString() } };
    const ordem = Object.keys(todos).sort((a, b) => String(todos[b].em || '').localeCompare(String(todos[a].em || '')));
    const dados = {};
    for (const k of ordem.slice(0, MAX_RASCUNHOS)) dados[k] = todos[k];
    await gravar(uid, RASCUNHOS_CARDAPIO, { dados });
    return true;
  } catch (_) {
    return false;
  }
}

/** Apaga o rascunho do produto (o preço dele foi salvo). → true se não ficou rascunho. */
export async function apagarRascunhoProduto(produtoId) {
  try {
    const id = idProduto(produtoId);
    if (!id) return false;
    const uid = await usuarioId();
    if (!uid) return false;
    const atual = await lerLinha(uid, RASCUNHOS_CARDAPIO);
    const todos = rascunhosDoCardapio(atual?.dados);
    if (!todos[id]) return true;
    delete todos[id];
    await gravar(uid, RASCUNHOS_CARDAPIO, { dados: todos });
    return true;
  } catch (_) {
    return false;
  }
}
