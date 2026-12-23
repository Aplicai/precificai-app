/**
 * Montar a receita tocando (21/10/2026): busca a sugestão e grava a receita.
 * Lógica pura em src/utils/montarReceita.js; desenho em
 * .specs/plans/ia-monta-receita.design.md.
 *
 * Gravação (salvarPrecoMontado): igual ao Preço rápido (Financeiro onde está
 * vazio, produto por unidade com o preço calculado), mas no lugar do
 * ingrediente "Receita do X (custo estimado)" grava os ingredientes de
 * verdade, reaproveitando os da conta pelo nome (mesma unidade):
 *   - materias_primas em g / mL / un, quantidade 1000 (ou 1 un), valor pago =
 *     preço por kg/L/un (preco_por_kg igual);
 *   - produto_ingredientes com as quantidades da receita inteira;
 *   - a embalagem em embalagens + produto_embalagens (1 por porção = rende);
 *   - produtos.rendimento_unidades = rende (custo por unidade = total / rende).
 * Ingrediente sem preço entra com valor 0 (a pessoa completa depois).
 * Sem transação no wrapper: se algo falha, apaga o que esta gravação criou.
 * Velocidade (17/12/2026): cada gravação é uma ida ao Supabase; ingredientes
 * novos e o produto vão juntos (emParalelo), e as ligações vão em 2 filas
 * (ingredientes e embalagens), cada uma na ordem da receita.
 */
import { calcularPrecoRapido, parseValorBR } from '../utils/precoRapido';
import { normTexto, acharReceita, validarRespostaIA, iaNaoConhece, montarSugestao, nichoDoSegmento, nichoDoProduto, canonizarReceita, receitaCobreNome, precoMedio, garantirOleoFritura, itensParaReceitaBase } from '../utils/montarReceita';
import { classificarPedido } from '../utils/tipoPedido';
import { RECEITAS_SUGERIDAS, INGREDIENTES_POR_NICHO, EMBALAGEM_POR_NICHO, EMBALAGENS as E, PORCAO_POR_NICHO } from '../data/receitasSugeridas';
import { garantirFinanceiro } from './precoRapidoService';
import { rowsOrThrow } from '../database/dbResult';
import { converterParaBase, converterDeBase } from '../utils/calculations';
import { arredondarPrecoSugerido } from '../utils/breakeven';
import { emParalelo } from '../utils/emParalelo';
import { inserirVarios } from '../database/inserirVarios';
import { composicaoMudou } from '../utils/composicaoMudou';
import { categoriaPorNome, categoriaExistente } from '../utils/categoriaAutomatica';

/**
 * Rodada 4 (B10): categoria do produto novo pelo nome (Doces, Bolos...),
 * reaproveitando a que já existe. Melhor esforço: erro aqui só deixa o produto
 * sem categoria, como era antes.
 */
export async function categoriaAutomaticaId(db, nomeProduto, catsLidas = null) {
  const nomeCat = categoriaPorNome(nomeProduto);
  if (!nomeCat) return null;
  try {
    // Tour 11: a lista pode vir lida antes (junto com outras leituras).
    const cats = (catsLidas ? await catsLidas : null) || await db.getAllAsync('SELECT id, nome FROM categorias_produtos');
    const ja = Array.isArray(cats) ? categoriaExistente(cats, nomeCat) : null;
    if (ja) return ja.id;
    const r = await db.runAsync('INSERT INTO categorias_produtos (nome, icone) VALUES (?, ?)', [nomeCat, 'tag']);
    return r?.lastInsertRowId || null;
  } catch (_) {
    return null;
  }
}

// Rodada 5 (C04): prazo folgado no cliente (rede lenta no celular) e 1 nova
// tentativa em erro de rede/prazo/5xx.
const PRAZO_IA_MS = 30000;

// Receita da IA por nome: voltar à tela ("Ver ou mudar") não gasta outra
// consulta do dia nem troca os ingredientes sugeridos.
const cacheIA = new Map();
/** Para testes. */
export function limparCacheIA() { cacheIA.clear(); }

let nomesBiblioteca = null;
/** Nomes de ingredientes da biblioteca (para casar os nomes da IA). */
export function nomesConhecidos() {
  if (!nomesBiblioteca) {
    const s = new Set();
    for (const r of RECEITAS_SUGERIDAS) for (const [n] of r.ingredientes || []) s.add(n);
    for (const l of Object.values(INGREDIENTES_POR_NICHO)) for (const [n] of l) s.add(n);
    nomesBiblioteca = [...s];
  }
  return nomesBiblioteca;
}

async function linhas(db, sql, args) {
  const r = args ? await db.getAllAsync(sql, args) : await db.getAllAsync(sql);
  return Array.isArray(r) ? r : [];
}

function unCurta(u) {
  const t = String(u || '').toLowerCase();
  if (t === 'g' || t === 'kg' || t.startsWith('grama') || t.startsWith('quilo')) return 'g';
  if (t === 'ml' || t === 'l' || t.startsWith('mililit') || t.startsWith('litro')) return 'ml';
  if (t === 'un' || t.startsWith('unid')) return 'un';
  return null;
}

/**
 * Ingredientes e embalagens da conta → Map normTexto(nome) → { id, preco, un, tabela, unRaw, qtd }.
 * un: g/ml/un (para comparar com a receita); unRaw: a unidade gravada (kg, L,
 * g...), que decide em que unidade vai a quantidade da ligação.
 * Nome repetido: fica o que tem preço. estrito: erro de leitura lança (ao
 * salvar, "conta vazia" por engano duplicaria ingredientes).
 */
export async function carregarPrecosConta(db, { estrito = false } = {}) {
  const mapa = new Map();
  const ler = async (sql) => {
    const r = await db.getAllAsync(sql);
    return estrito ? rowsOrThrow(r) : (Array.isArray(r) ? r : []);
  };
  const por = (k, v) => { const atual = mapa.get(k); if (k && (!atual || (!(atual.preco > 0) && v.preco > 0))) mapa.set(k, v); };
  try {
    // As duas leituras juntas (antes uma esperava a outra).
    const [mps, embs] = await Promise.all([
      ler('SELECT id, nome, preco_por_kg, unidade_medida, quantidade_bruta FROM materias_primas'),
      ler('SELECT id, nome, preco_unitario, quantidade FROM embalagens'),
    ]);
    for (const m of mps) {
      const un = unCurta(m.unidade_medida);
      if (un) por(normTexto(m.nome), { id: m.id, preco: Number(m.preco_por_kg) || 0, un, tabela: 'materias_primas', unRaw: m.unidade_medida || un, qtd: Number(m.quantidade_bruta) || 0 });
    }
    for (const e of embs) {
      por(normTexto(e.nome), { id: e.id, preco: Number(e.preco_unitario) || 0, un: 'un', tabela: 'embalagens', unRaw: 'un', qtd: Number(e.quantidade) || 0 });
    }
  } catch (e) {
    if (estrito) throw e;
    /* sem a conta: só preços médios */
  }
  return mapa;
}

/** `motivo` do corpo de um erro do functions.invoke (FunctionsHttpError.context = Response). */
async function motivoDoErro(erro) {
  const ctx = erro?.context;
  if (!ctx || typeof ctx !== 'object') return null;
  try {
    const resp = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
    const corpo = typeof resp.json === 'function' ? await resp.json() : null;
    return typeof corpo?.motivo === 'string' ? corpo.motivo : null;
  } catch (_) {
    return null;
  }
}

/**
 * Chama a edge function com prazo. null = qualquer falha (o app segue com o nicho).
 * { desconhecido: true } = a IA não sabe o que é o produto (rodada 5, C10).
 * { confirmarEmail: true } = conta sem e-mail confirmado (a função recusa).
 * descricao: o que vai no produto (do cardápio ou escrito pela pessoa).
 */
export async function pedirReceitaIA(invocar, produto, nicho, descricao = null, { tentativas = 2, prazoMs = PRAZO_IA_MS } = {}) {
  if (typeof invocar !== 'function') return null;
  const desc = String(descricao || '').trim().slice(0, 160);
  for (let i = 0; i < Math.max(1, tentativas); i += 1) {
    let prazo;
    let r;
    try {
      r = await Promise.race([
        invocar('montar-receita', { body: { produto, nicho: nicho || undefined, descricao: desc || undefined } }),
        new Promise((ok) => { prazo = setTimeout(() => ok(null), prazoMs); }),
      ]);
    } catch (_) {
      r = null;
    } finally {
      clearTimeout(prazo);
    }
    // 401 { motivo: 'confirmar_email' } (auditoria de segurança 18/12): a IA
    // só atende conta com e-mail confirmado. Não adianta tentar de novo.
    if (r && (r.data?.motivo === 'confirmar_email' || (await motivoDoErro(r.error)) === 'confirmar_email')) return { confirmarEmail: true };
    // Rede/prazo (null) ou erro do client (5xx, fetch): tenta mais uma vez.
    if (!r || r.error) continue;
    if (!r.data?.ok) return null;
    try {
      if (iaNaoConhece(r.data.receita)) return { desconhecido: true };
      return canonizarReceita(validarRespostaIA(r.data.receita, produto), nomesConhecidos());
    } catch (_) {
      return null;
    }
  }
  return null;
}

/**
 * Embalagem que a IA disse sem preço na base ("Marmita de aluminio com
 * tampa"): usa a do ramo, que já tem preço médio. Sem embalagem do ramo,
 * fica a da IA (a pessoa põe o preço).
 */
let embalagensBiblioteca = null;
function embalagemConhecida(nome) {
  if (!embalagensBiblioteca) {
    embalagensBiblioteca = new Map();
    const por = (e) => { if (Array.isArray(e) && e[0] && Number(e[1]) > 0 && !embalagensBiblioteca.has(normTexto(e[0]))) embalagensBiblioteca.set(normTexto(e[0]), e); };
    Object.values(EMBALAGEM_POR_NICHO).forEach(por);
    RECEITAS_SUGERIDAS.forEach((r) => por(r.embalagem));
  }
  return embalagensBiblioteca.get(normTexto(nome)) || null;
}

const DOCINHO = /\b(brigadeiros?|beijinhos?|trufas?|bombons?|bombom|docinhos?|casadinhos?|cajuzinhos?|camafeus?|olho de sogra|bicho de pe|macarons?)\b/;

/**
 * Embalagem da receita da IA, nesta ordem: a que a IA disse, se a base ou a
 * biblioteca conhece; pela palavra que ela usou ("forminha", "celofane",
 * "acetato"...); pela porção (fatia, pote, copo, cento...); docinho vai em
 * forminha. Nada disso: fica o nome da IA sem preço (a pessoa põe), nunca o
 * pote do ramo para tudo.
 */
function embalagemDoNicho(receita, ramo, nomeProduto = '', daBiblioteca = null) {
  if (!receita) return receita;
  const e = receita.embalagem?.[0] || '';
  if (e && precoMedio(e, 'un') != null) return receita;
  const conhecida = e ? embalagemConhecida(e) : null;
  if (conhecida) return { ...receita, embalagem: conhecida };
  const k = normTexto(e);
  const porc = normTexto(receita.porcao?.[0]);
  const prod = normTexto(nomeProduto);
  const fino = /\b(gourmet|fino|finos|fina|finas|casamento)\b/.test(prod);
  const forminha = fino ? E.FORMINHA_GOURMET : E.FORMINHA_5;
  const pizza = () => (/\b(broto|brotinho|pequena|individual)\b/.test(prod) ? E.CAIXA_PIZZA_25 : E.CAIXA_PIZZA);
  const porPalavra = [
    [/empad|forma de aluminio|forminha de aluminio/, () => E.FORMINHA_EMPADA],
    [/forminha|papel chumbo/, () => forminha],
    [/congelad/, () => E.SACO_CONGELADOS],
    [/hot ?dog|cachorro/, () => E.HOT_DOG],
    [/hamburg|\blanche/, () => E.CAIXA_HAMBURGUER],
    [/frit|batata|\bporcao\b/, () => E.BATATA],
    [/picol/, () => E.PICOLE],
    [/geladinho|sacole|chup/, () => E.GELADINHO],
    [/temaki|\bcone\b/, () => ['Cone para temaki', 0.25]],
    [/sushi|\bbarca\b/, () => ['Barca para sushi', 3.00]],
    [/sopa|caldo|termic/, () => ['Pote térmico 500 ml', 0.80]],
    [/pizza/, () => (ramo === 'pizzaria' || /^pizza/.test(porc) ? pizza() : null)],
    [/\b(1|2) ?l\b|litro/, () => E.POTE_SORVETE],
    [/espresso|expresso|80 ?ml|copo pequeno|cafezinho/, () => E.COPO_PEQUENO],
    [/copo|\btaca\b/, () => (ramo === 'acai_sorvete' ? E.COPO_ACAI : E.COPO)],
    [/celofane|saquinho|\bsaco\b|sacola/, () => (ramo === 'salgados' ? E.SAQUINHO_SALGADO : ramo === 'padaria' ? E.SACO_PAO : E.SAQUINHO_DOCE)],
    [/marmit|quentinha/, () => E.MARMITEX],
    [/\bpote\b/, () => E.POTE_250],
    [/fatia|acetato/, () => E.EMB_FATIA],
    [/caixa.*bolo|disco/, () => E.CAIXA_BOLO],
    [/sanduiche/, () => E.SANDUICHE],
  ];
  const porPorcao = [
    [/^(cento|centos)$/, () => (ramo === 'salgados' ? E.CAIXA_CENTO : fino ? E.FORMINHAS_GOURMET_CENTO : E.FORMINHAS_CENTO)],
    [/^pacote/, () => E.SACO_CONGELADOS],
    [/^fatia/, () => E.EMB_FATIA],
    [/^pote/, () => E.POTE_250],
    [/^(copo|taca|dose)/, () => (ramo === 'acai_sorvete' ? E.COPO_ACAI : E.COPO)],
    [/^(marmita|quentinha|prato)/, () => E.MARMITEX],
    [/^pizza/, () => pizza()],
    [/^porcao/, () => (ramo === 'petiscos' ? E.BANDEJA : null)],
  ];
  // Sopa e caldo: pote térmico, mesmo que a IA diga só "pote".
  if (/\b(sopa|caldo|canja)\b/.test(prod) && (!k || /pote|copo|marmit/.test(k))) return { ...receita, embalagem: ['Pote térmico 500 ml', 0.80] };
  for (const [re, f] of porPalavra) if (k && re.test(k)) { const x = f(); if (x) return { ...receita, embalagem: x }; }
  for (const [re, f] of porPorcao) if (re.test(porc)) { const x = f(); if (x) return { ...receita, embalagem: x }; }
  // A receita parecida da biblioteca, do mesmo ramo, sabe a embalagem certa
  // (cachorro-quente prensado → embalagem de cachorro-quente).
  if (daBiblioteca?.embalagem && daBiblioteca.nicho === ramo) return { ...receita, embalagem: daBiblioteca.embalagem };
  if (/^(lanche|hamburguer|sanduiche)/.test(porc)) return { ...receita, embalagem: E.CAIXA_HAMBURGUER };
  if (ramo === 'confeitaria' && DOCINHO.test(prod)) return { ...receita, embalagem: forminha };
  return receita; // a da IA, sem preço (ou nenhuma)
}

/**
 * Sugestão para a tela: biblioteca (se cobre o nome) > IA > biblioteca > nicho.
 * @returns {{ fonte, porcao, rende, itens, nicho, tipo: 'base'|'produto'|null }}
 */
export async function buscarSugestao({ db, nomeProduto, segmento, invocar, descricao = null }) {
  // O produto diz mais que o perfil: coxinha numa confeitaria é salgado.
  // Ramo de verdade (ou null): só ele vai para a IA e escolhe a embalagem.
  const ramo = nichoDoProduto(nomeProduto) || nichoDoSegmento(segmento) || nichoDoSegmento(nomeProduto);
  const nicho = ramo || 'geral'; // lista de reserva quando nada responde (sem ramo: itens básicos)
  // Rodada 19 (tour 18, "O que vai no X?" em 4,2 s): os preços da conta (2
  // leituras) saem junto com a IA em vez de antes dela.
  const precosContaP = db ? carregarPrecosConta(db).catch(() => new Map()) : Promise.resolve(new Map());
  let receita = acharReceita(nomeProduto, RECEITAS_SUGERIDAS, nichoDoProduto(nomeProduto));
  let parecida = false;
  let tipoIA = null; // 'base' | 'produto' | null (o que a IA disse; src/utils/tipoPedido.js)
  let confirmarEmail = false; // a IA recusou: conta sem e-mail confirmado
  // Tour 8 (B06): "massa de brigadeiro" casava com a receita do Brigadeiro da
  // biblioteca (com granulado e forminha) e nem chamava a IA. Receita base de
  // certeza alta pede a receita à IA (que devolve tipo 'base', sem embalagem).
  const ehBase = classificarPedido(nomeProduto).tipo === 'base';
  // Nome mais específico que a receita da biblioteca ("de carne seca" x
  // carne moída): a IA monta a certa; se falhar, fica a da biblioteca.
  // C10 (r6): com a descrição do que vai no produto, a IA monta a partir dela (nem olha a biblioteca).
  if ((ehBase || String(descricao || '').trim() || !receita || !receitaCobreNome(nomeProduto, receita)) && normTexto(nomeProduto).replace(/[^a-z]/g, '').length >= 2) {
    const chave = `${normTexto(nomeProduto)}|${ramo || ''}|${normTexto(descricao)}`;
    let ia = cacheIA.get(chave) || null;
    if (!ia) {
      ia = await pedirReceitaIA(invocar, String(nomeProduto || '').trim().slice(0, 80), ramo, descricao);
      // Sem e-mail confirmado: segue sem a IA (lista da biblioteca/ramo) e a tela avisa.
      if (ia?.confirmarEmail) { confirmarEmail = true; ia = null; }
      if (ia) cacheIA.set(chave, ia);
    }
    // A IA não sabe o que é: sem receita de outro ramo; a tela pede a descrição.
    if (ia?.desconhecido) {
      const precosConta = await precosContaP;
      return { fonte: 'desconhecido', desconhecido: true, porcao: (PORCAO_POR_NICHO[nicho] || [['unidade', 'unidades']])[0], rende: 1, itens: [], nicho, parecida: null, conta: precosConta, tipo: null };
    }
    if (ia) {
      tipoIA = ia.tipo === 'base' || ia.tipo === 'produto' ? ia.tipo : null;
      // Receita base não ganha embalagem do ramo (forminha de docinho etc.).
      receita = tipoIA === 'base' || (ehBase && !tipoIA)
        ? { ...garantirOleoFritura(ia, nomeProduto), embalagem: null }
        : embalagemDoNicho(garantirOleoFritura(ia, nomeProduto), ramo, nomeProduto, receita);
    }
    // A IA falhou: a receita parecida da biblioteca só serve se for do mesmo
    // ramo ("Paleta suína" não pode virar picolé); senão, a lista do ramo.
    else if (receita && (!receita.nicho || receita.nicho === nicho)) parecida = true;
    else receita = null;
  }
  const precosConta = await precosContaP;
  const s = montarSugestao({ receita, nicho, ingredientesPorNicho: INGREDIENTES_POR_NICHO, embalagemPorNicho: EMBALAGEM_POR_NICHO, porcaoPorNicho: PORCAO_POR_NICHO, precosConta });
  return { ...s, nicho, parecida: parecida ? receita.nome : null, conta: precosConta, tipo: tipoIA, ...(confirmarEmail ? { confirmarEmail: true } : {}) };
}

/**
 * Tour 6 (B05): "Criar como receita base" no Montar com IA abria o formulário
 * vazio, perdendo a receita que a IA já tinha montado. Liga cada ingrediente
 * da receita a um ingrediente da conta (pelo id da tela ou pelo nome, mesma
 * unidade) ou cria o que falta com o preço médio, como no salvar do produto.
 * A receita base em si NÃO é gravada aqui: o formulário abre preenchido e a
 * pessoa confere e salva (ou cancela).
 *
 * itens: formato de itensDaReceita (embalagem fica de fora).
 * → { itens: [{ materiaPrimaId, quantidade }], rende } — quantidade na unidade
 *   do ingrediente da conta (kg, g, L...); rende = soma de g/ml da receita.
 */
export async function ingredientesParaReceitaBase(db, itens, nomeBase = '') {
  // Tour 8 (B06): receita base não leva embalagem (forminha) nem decoração por
  // fora (granulado), mesmo que a receita de origem tenha.
  const lista = itensParaReceitaBase(itens, nomeBase).filter((i) => String(i.nome || '').trim() && Number(i.q) > 0);
  if (!lista.length) return { itens: [], rende: 0 };
  const conta = await carregarPrecosConta(db, { estrito: true });
  const porId = new Map([...conta.values()].filter((c) => c.tabela === 'materias_primas').map((c) => [Number(c.id), c]));
  const novos = new Map();
  const out = [];
  let gramas = 0;
  for (const it of lista) {
    let c = null;
    if (it.contaId && (it.contaTabela || 'materias_primas') === 'materias_primas') {
      c = porId.get(Number(it.contaId)) || { id: Number(it.contaId), un: it.un, unRaw: it.un };
    }
    if (!c) {
      const x = conta.get(normTexto(it.nome));
      if (x && x.tabela === 'materias_primas' && x.un === it.un) c = x;
    }
    if (!c) {
      const k = `${normTexto(it.nome)}:${it.un}`;
      c = novos.get(k) || null;
      if (!c) {
        const preco1 = Number(it.preco) > 0 ? Number(it.preco) : 0;
        const unidade = it.un === 'ml' ? 'mL' : it.un;
        const qtd = it.un === 'un' ? 1 : 1000;
        const r = await db.runAsync(
          'INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
          [String(it.nome).trim().slice(0, 80), '', null, qtd, qtd, 1, unidade, preco1, preco1],
        );
        const id = r?.lastInsertRowId;
        if (!id) throw new Error('Não consegui salvar os ingredientes. Tente de novo.');
        c = { id: Number(id), un: it.un, unRaw: unidade };
        novos.set(k, c);
      }
    }
    const q = c.un !== 'un' ? converterDeBase(Number(it.q), c.unRaw) : Number(it.q);
    out.push({ materiaPrimaId: Number(c.id), quantidade: Math.round(q * 100000) / 100000 });
    if (it.un !== 'un') gramas += Number(it.q);
  }
  return { itens: out, rende: Math.round(gramas) };
}

/**
 * Grava o produto com a receita montada.
 * entrada: { nome, itens: [{nome,q,un,emb,preco,contaId}], rende, gastoMes, vendaMes, cobraHoje, lucro, taxasPerc, margemSeguranca, custoReceita,
 *            produtoId?, precoVenda? }
 *   produtoId: completa um produto que já existe e ainda não tem receita (veio
 *     do cardápio) em vez de criar outro. Produto com receita → erro (não
 *     mistura com a receita que a pessoa já montou).
 *   precoVenda: preço que fica gravado (o que a pessoa já cobra). Sem ele,
 *     grava o preço calculado.
 * → { produtoId, preco (calculado), precoGravado, ingredientesNovos }
 */
/** O produto e as ligações dele (para completar/substituir a receita). Não lança: rowsOrThrow decide. */
/**
 * Tour v6 (item 2): a receita que o produto já tem (linhas lidas) é a mesma
 * que vai ser gravada (ligações do plano)? Item novo ou receita base no
 * produto = mudou. Puro (testado em __tests__/montarReceitaSemMudanca.test.mjs).
 */
export function receitaIgual(anterior, ligacoes) {
  if (!anterior || !Array.isArray(ligacoes)) return false;
  if ((anterior.preps || []).length) return false;
  if (ligacoes.some((l) => l.id == null)) return false;
  const antes = [
    ...(anterior.ings || []).map((r) => ({ tipo: 'mp', id: r.materia_prima_id, quantidade: r.quantidade_utilizada })),
    ...(anterior.embs || []).map((r) => ({ tipo: 'emb', id: r.embalagem_id, quantidade: r.quantidade_utilizada })),
  ];
  if (antes.some((x) => x.id == null)) return false;
  return !composicaoMudou(antes, ligacoes.map((l) => ({ tipo: l.tipo, id: l.id, quantidade: l.q })));
}

/** Linha do produto já tem esses valores (nada a gravar no UPDATE). */
export function produtoSemMudanca(anterior, { nome, rende, precoGravado }) {
  if (!anterior) return false;
  const n = (v) => Number(v) || 0;
  return String(anterior.nome || '') === String(nome || '')
    && n(anterior.rendimento_total) === 1
    && String(anterior.unidade_rendimento || '') === 'por_unidade'
    && n(anterior.rendimento_unidades) === n(rende)
    && Math.abs(n(anterior.preco_venda) - n(precoGravado)) < 0.005;
}

export function lerProdutoExistente(db, id) {
  return Promise.all([
    db.getAllAsync('SELECT * FROM produtos WHERE id = ?', [id]),
    // Tour v6 (item 2): com a quantidade, para "Mudar o lucro" sem mexer na
    // receita não apagar e regravar as mesmas linhas.
    db.getAllAsync('SELECT id, materia_prima_id, quantidade_utilizada FROM produto_ingredientes WHERE produto_id = ?', [id]),
    db.getAllAsync('SELECT id FROM produto_preparos WHERE produto_id = ?', [id]),
    db.getAllAsync('SELECT id, embalagem_id, quantidade_utilizada FROM produto_embalagens WHERE produto_id = ?', [id]),
  ]);
}

export async function salvarPrecoMontado(db, entrada, { contaLida = null, categoriasLidas = null, categoriaPronta = null, financeiroPronto = false, existenteLido = null } = {}) {
  const nome = String(entrada?.nome || '').trim();
  const itens = (entrada?.itens || []).filter((i) => i && i.nome && Number(i.q) > 0);
  const rende = Math.min(1000, Math.max(1, Math.round(Number(entrada?.rende) || 1)));
  if (!nome) throw new Error('Produto sem nome');
  if (!itens.length) throw new Error('Receita sem ingredientes');
  const calc = calcularPrecoRapido({ ...entrada, rendimento: rende });
  if (!calc.ok) throw new Error('Preço incompleto');
  const preco = arredondarPrecoSugerido(calc.preco); // mesmo teto da Entrada e da ficha
  const precoGravado = Number(entrada?.precoVenda) > 0 ? Math.round(Number(entrada.precoVenda) * 100) / 100 : preco;
  const produtoExistente = Number(entrada?.produtoId) > 0 ? Number(entrada.produtoId) : null;

  // Produto do cardápio: tem que existir e estar sem receita. Leitura com erro lança.
  let anterior = null;
  // Receita que o produto já tinha (só quando é para trocar): apagada junto
  // com a gravação do produto (passo 2), ou mantida se ficou igual.
  let receitaAnterior = null;
  if (produtoExistente) {
    // Tour 12 (A27c): pode vir lido antes (salvarEntrada lê junto com o Financeiro).
    const [linhas, ings, preps, embs] = await (existenteLido || lerProdutoExistente(db, produtoExistente));
    [linhas, ings, preps, embs].forEach(rowsOrThrow);
    anterior = linhas[0] || null;
    if (!anterior) throw new Error('Esse produto não existe mais. Volte para Produtos.');
    if (ings.length || preps.length || embs.length) {
      // Rodada 4: "Ajustar quanto vendo por mês" no resultado recalcula o MESMO
      // produto que esta entrada acabou de gravar: troca a receita dele.
      if (!entrada?.substituirReceita) throw new Error('Esse produto já tem receita. Abra o produto para editar.');
      receitaAnterior = { ings, preps, embs };
    }
  }

  // Financeiro já completo (salvarEntrada acabou de gravar e conferir): nada a criar.
  if (!financeiroPronto) await garantirFinanceiro(db, { vendaMes: parseValorBR(entrada.vendaMes), gastoMes: parseValorBR(entrada.gastoMes) });

  // Conta lida de verdade (erro de leitura não vira "conta vazia").
  // Tour 11: pode vir já lida (salvarEntrada lê junto com o Financeiro).
  const conta = contaLida ? await contaLida : await carregarPrecosConta(db, { estrito: true });
  const porId = new Map([...conta.values()].map((c) => [`${c.tabela}:${c.id}`, c]));
  // Item da conta: pelo id que veio da tela ou, posto à mão ("+ Outro"), pelo
  // nome (mesma unidade). Nunca duplica.
  const daConta = (it, tabela) => {
    if (it.contaId && (it.contaTabela || tabela) === tabela) return porId.get(`${tabela}:${it.contaId}`) || { id: it.contaId, tabela, un: it.un, unRaw: it.un, preco: Number(it.preco) || 0, qtd: 0 };
    if (it.contaId) return null;
    const c = conta.get(normTexto(it.nome));
    return c && c.tabela === tabela && (tabela === 'embalagens' || c.un === it.un) ? c : null;
  };
  // Preço que a pessoa viu (médio onde a conta não tinha, ou o que ela
  // mudou na tela): grava no item da conta, senão o produto sai com outro
  // custo. Só depois do produto salvo.
  const precosParaGravar = [];
  // Item ligado pela tela (contaId): o preço da tela é o da pessoa e vale.
  // Ligado só pelo nome: preenche apenas se a conta estava sem preço (nunca
  // troca o preço real dela pelo médio do mercado).
  const anotarPreco = (c, preco1, daTela) => {
    if (!c || !(preco1 > 0) || Math.abs((Number(c.preco) || 0) - preco1) < 0.005) return;
    if (!daTela && Number(c.preco) > 0) return;
    precosParaGravar.push({ c, preco1 });
  };
  const gravarPreco = async ({ c, preco1 }) => {
    if (c.tabela === 'embalagens') {
      const qtd = c.qtd > 0 ? c.qtd : 1;
      await db.runAsync('UPDATE embalagens SET preco_embalagem = ?, preco_unitario = ? WHERE id = ?', [Math.round(preco1 * qtd * 100) / 100, preco1, c.id]);
      return;
    }
    // preco_por_kg é por kg / L / un; valor_pago é o que se pagou por quantidade_bruta (na unidade gravada).
    const base = c.un === 'un' ? (c.qtd > 0 ? c.qtd : 1) : converterParaBase(c.qtd > 0 ? c.qtd : converterDeBase(1000, c.unRaw), c.unRaw);
    const valor = c.un === 'un' ? preco1 * base : (preco1 * base) / 1000;
    await db.runAsync('UPDATE materias_primas SET valor_pago = ?, preco_por_kg = ? WHERE id = ?', [Math.round(valor * 100) / 100, preco1, c.id]);
  };

  // Todas juntas; o mesmo item duas vezes fica com o último preço (como na fila de antes).
  const ultimoPorItemDe = (lista) => new Map(lista.map((p) => [`${p.c.tabela}:${p.c.id}`, p]));
  let precosGravando = Promise.resolve();
  const criados = { materias: [], embalagens: [], produto: null, produtoAtualizado: null, mexeuNaReceita: !receitaAnterior };
  try {
    // 1. Plano (sem banco): item da conta ou item novo, sem repetir nome.
    // `novos` = um INSERT por item novo; a ligação aponta para ele pelo índice.
    const novos = [];
    const novoPorChave = new Map();
    const pedirNovo = (chave, sql, params, tipo) => {
      if (!novoPorChave.has(chave)) { novoPorChave.set(chave, novos.length); novos.push({ sql, params, tipo }); }
      return { novo: novoPorChave.get(chave) };
    };
    const ligacoes = [];
    for (const it of itens) {
      const preco1 = Number(it.preco) > 0 ? Number(it.preco) : 0;
      if (it.emb) {
        const cEmb = daConta(it, 'embalagens');
        anotarPreco(cEmb, preco1, !!it.contaId);
        const alvo = cEmb?.id ? { id: cEmb.id } : pedirNovo(
          `e:${normTexto(it.nome)}`,
          'INSERT INTO embalagens (nome, marca, categoria_id, quantidade, unidade_medida, preco_embalagem, preco_unitario) VALUES (?,?,?,?,?,?,?)',
          [it.nome, '', null, 1, 'Unidades', preco1, preco1],
          'emb',
        );
        ligacoes.push({ tipo: 'emb', ...alvo, q: Number(it.q) * rende });
        continue;
      }
      const cMp = daConta(it, 'materias_primas');
      anotarPreco(cMp, preco1, !!it.contaId);
      const unidade = it.un === 'ml' ? 'mL' : it.un;
      const qtd = it.un === 'un' ? 1 : 1000;
      const alvo = cMp?.id ? { id: cMp.id } : pedirNovo(
        `m:${normTexto(it.nome)}:${it.un}`,
        'INSERT INTO materias_primas (nome, marca, categoria_id, quantidade_bruta, quantidade_liquida, fator_correcao, unidade_medida, valor_pago, preco_por_kg) VALUES (?,?,?,?,?,?,?,?,?)',
        [it.nome, '', null, qtd, qtd, 1, unidade, preco1, preco1],
        'mp',
      );
      // A ligação guarda a quantidade na unidade do ingrediente (kg, L, g...):
      // 360 g de uma farinha cadastrada em kg = 0,36.
      const q = cMp && cMp.un !== 'un' ? converterDeBase(Number(it.q), cMp.unRaw) : Number(it.q);
      ligacoes.push({ tipo: 'mp', ...alvo, q: Math.round(q * 100000) / 100000 });
    }

    // Tour v6 (item 2): "Mudar o lucro" sem mexer na receita regravava tudo
    // (apagar 3 tabelas e inserir as linhas de novo). Mesma receita e mesmo
    // produto: nada disso vai ao servidor.
    const mesmaReceita = !!receitaAnterior && receitaIgual(receitaAnterior, ligacoes);
    if (!mesmaReceita) criados.mexeuNaReceita = true;
    const apagarReceitaAnterior = receitaAnterior && !mesmaReceita ? async () => {
      // Tour 12 (A27c): as 3 juntas (eram 3 idas ao servidor, uma atrás da outra).
      await Promise.all([
        db.runAsync('DELETE FROM produto_ingredientes WHERE produto_id = ?', [produtoExistente]),
        db.runAsync('DELETE FROM produto_embalagens WHERE produto_id = ?', [produtoExistente]),
        db.runAsync('DELETE FROM produto_preparos WHERE produto_id = ?', [produtoExistente]),
      ]);
    } : null;
    const produtoIgual = !!anterior && produtoSemMudanca(anterior, { nome, rende, precoGravado });

    // 2. Itens novos, o produto e a limpeza da receita antiga ao mesmo tempo
    // (não dependem um do outro; as ligações novas só vão no passo 3).
    const gravarProduto = async () => {
      if (produtoExistente) {
        if (produtoIgual) { criados.produtoAtualizado = produtoExistente; return produtoExistente; }
        await db.runAsync(
          'UPDATE produtos SET nome = ?, rendimento_total = ?, unidade_rendimento = ?, rendimento_unidades = ?, preco_venda = ? WHERE id = ?',
          [nome, 1, 'por_unidade', rende, precoGravado, produtoExistente]
        );
        criados.produtoAtualizado = produtoExistente;
        return produtoExistente;
      }
      const categoriaId = categoriaPronta ? await categoriaPronta : await categoriaAutomaticaId(db, nome, categoriasLidas);
      const pr = await db.runAsync(
        `INSERT INTO produtos (nome, categoria_id, rendimento_total, unidade_rendimento, rendimento_unidades,
         tempo_preparo, preco_venda, margem_lucro_produto, validade_dias, temp_congelado, tempo_congelado,
         temp_refrigerado, tempo_refrigerado, temp_ambiente, tempo_ambiente,
         modo_preparo, observacoes, embalagem_delivery_id, embalagem_delivery_quantidade, embalagens_delivery) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [nome, categoriaId, 1, 'por_unidade', rende, 0, precoGravado, 0, 0, '', '', '', '', '', '', '', '', null, null, null]
      );
      criados.produto = pr?.lastInsertRowId || null;
      if (!criados.produto) throw new Error('Produto não foi salvo');
      return criados.produto;
    };
    const idsNovos = new Array(novos.length).fill(null);
    const gravarNovo = (n, i) => async () => {
      const r = await db.runAsync(n.sql, n.params);
      const id = r?.lastInsertRowId;
      if (!id) throw new Error(n.tipo === 'emb' ? 'Embalagem não foi salva' : 'Ingrediente não foi salvo');
      idsNovos[i] = id;
      (n.tipo === 'emb' ? criados.embalagens : criados.materias).push(id);
      return id;
    };
    // Tour v6 (083): itens novos da mesma tabela num INSERT só (o 1º produto
    // cria quase todos os ingredientes: eram uma ida ao servidor por item, e o
    // app instalado abre no máximo 5 conexões por servidor ao mesmo tempo, o
    // resto esperava na fila — o 1º "Ver meu preço" ficava em "conexão lenta").
    // Os ids voltam na ordem das linhas (mesma garantia do faturamento).
    const gruposNovos = new Map();
    novos.forEach((n, i) => { gruposNovos.set(n.sql, [...(gruposNovos.get(n.sql) || []), i]); });
    const gravarGrupo = (idxs) => async () => {
      if (idxs.length === 1) { await gravarNovo(novos[idxs[0]], idxs[0])(); return; }
      const rs = await inserirVarios(db, novos[idxs[0]].sql, idxs.map((i) => novos[i].params));
      idxs.forEach((i, k) => {
        const id = rs?.[k]?.lastInsertRowId;
        if (!id) throw new Error(novos[i].tipo === 'emb' ? 'Embalagem não foi salva' : 'Ingrediente não foi salvo');
        idsNovos[i] = id;
        (novos[i].tipo === 'emb' ? criados.embalagens : criados.materias).push(id);
      });
    };
    await emParalelo([gravarProduto, ...(apagarReceitaAnterior ? [apagarReceitaAnterior] : []), ...[...gruposNovos.values()].map(gravarGrupo)]);
    const idProduto = produtoExistente || criados.produto;

    // 3. Ligações: ingredientes numa fila e embalagens noutra, as duas juntas.
    // Cada fila na ordem da receita (é a ordem em que o produto mostra a lista).
    const idDe = (l) => (l.id != null ? l.id : idsNovos[l.novo]);
    // Tour 11: cada fila num INSERT só (as linhas na ordem da receita).
    const fila = (tipo, sql) => async () => {
      await inserirVarios(db, sql, ligacoes.filter((x) => x.tipo === tipo).map((l) => [idProduto, idDe(l), l.q]));
    };
    // Tour 15 (rodada 16): os preços dos itens que JÁ estavam na conta (linhas
    // que existem, sem ligação com as novas) vão junto com as ligações, e não
    // numa ida ao servidor só deles depois. Produto já salvo (passo 2).
    precosGravando = Promise.all([...ultimoPorItemDe(precosParaGravar).values()]
      .map((p) => gravarPreco(p).catch(() => { /* produto já salvo; o preço a pessoa ajusta depois */ })));
    if (!mesmaReceita) {
      await emParalelo([
        fila('mp', 'INSERT INTO produto_ingredientes (produto_id, materia_prima_id, quantidade_utilizada) VALUES (?,?,?)'),
        fila('emb', 'INSERT INTO produto_embalagens (produto_id, embalagem_id, quantidade_utilizada) VALUES (?,?,?)'),
      ]);
    }
  } catch (e) {
    if (criados.produto) { try { await db.runAsync('DELETE FROM produtos WHERE id = ?', [criados.produto]); } catch (_) {} }
    // Produto do cardápio: tira as ligações desta gravação (ele não tinha
    // nenhuma) e volta o que estava no produto.
    if (criados.produtoAtualizado && anterior) {
      if (criados.mexeuNaReceita) {
        try { await db.runAsync('DELETE FROM produto_ingredientes WHERE produto_id = ?', [criados.produtoAtualizado]); } catch (_) {}
        try { await db.runAsync('DELETE FROM produto_embalagens WHERE produto_id = ?', [criados.produtoAtualizado]); } catch (_) {}
      }
      try {
        await db.runAsync(
          'UPDATE produtos SET nome = ?, rendimento_total = ?, unidade_rendimento = ?, rendimento_unidades = ?, preco_venda = ? WHERE id = ?',
          [anterior.nome, anterior.rendimento_total, anterior.unidade_rendimento, anterior.rendimento_unidades, anterior.preco_venda, criados.produtoAtualizado]
        );
      } catch (_) {}
    }
    for (const id of criados.materias) { try { await db.runAsync('DELETE FROM materias_primas WHERE id = ?', [id]); } catch (_) {} }
    for (const id of criados.embalagens) { try { await db.runAsync('DELETE FROM embalagens WHERE id = ?', [id]); } catch (_) {} }
    throw e;
  }
  // Preços dos itens da conta (começaram junto com as ligações).
  await precosGravando;
  return { produtoId: produtoExistente || criados.produto, preco, precoGravado, ingredientesNovos: criados.materias.length };
}
