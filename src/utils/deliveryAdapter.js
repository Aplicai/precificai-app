/**
 * Adapter delivery — APP-25/29 + sessão 28.30 (normalização legacy)
 *
 * Converte uma row de `delivery_config` (schema legado) para um shape canônico
 * usado pelo engine `calcularPrecoDelivery()` em precificacao.js.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * MAPA LEGACY → SEMÂNTICA REAL (origem de bugs em 28.14, 28.23, 28.27)
 *
 *   COLUNA NO DB              SEMÂNTICA REAL              UNIDADE
 *   ────────────────────      ───────────────────────     ─────────
 *   taxa_plataforma           Comissão da plataforma      % (0–100)
 *   comissao_app              Taxa de pagamento online    % (0–100)
 *   desconto_promocao         Cupom que a loja banca       R$ POR PEDIDO
 *   taxa_entrega              Entrega que a loja banca     R$ POR PEDIDO
 *   embalagem_extra           [DEPRECATED — não usar]      —
 *   outros_perc               Outras taxas embutidas (28.27) % (0–100)
 *   itens_por_pedido          Unidades num pedido, em média (12/2026; null = 1)
 *   mensalidade               Mensalidade do plano          R$/mês (12/2026)
 *   unidades_mes              Unidades vendidas/mês nela    (12/2026; null = mensalidade fora da conta)
 *   ativo                     Plataforma ativa             INT 0/1
 *
 * Cupom e entrega são por PEDIDO: viram custo por unidade divididos por
 * itens_por_pedido (custosPorUnidadeDaPlataforma). Antes entravam inteiros em
 * cada unidade — R$ 5 de frete levavam um brigadeiro de R$ 4,34 a R$ 11,50.
 *
 * IMPORTANTE: nomes das colunas continuam legacy pra evitar migration
 * destrutiva. Toda nova lógica deve passar por `normalizePlataforma()` que
 * retorna shape com nomes claros (`comissaoPct`, `taxaOnlinePct`, etc).
 * ─────────────────────────────────────────────────────────────────────────
 */

import { calcularPrecoDelivery, compararDeliveryVsBalcao } from './precificacao';

/**
 * Extrai params delivery a partir de uma row delivery_config.
 *
 * @param {object} plataformaRow - linha da tabela delivery_config
 * @param {object} contextoFinanceiro - { lucroPerc, fixoPerc, impostoPerc }
 *   - lucroPerc/fixoPerc/impostoPerc são DECIMAIS (0.15, 0.226, 0.04)
 *   - impostoPerc vem do agregado de despesas_variaveis (filtrar maquininha
 *     fora do delivery, mas hoje pegamos o total por simplicidade)
 *
 * @returns {object} params prontos pra passar pra calcularPrecoDelivery
 */
export function plataformaParaParamsDelivery(plataformaRow, contextoFinanceiro) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const porUn = custosPorUnidadeDaPlataforma(plataformaRow);
  return {
    lucroPerc: safe(contextoFinanceiro.lucroPerc),
    fixoPerc: safe(contextoFinanceiro.fixoPerc),
    impostoPerc: safe(contextoFinanceiro.impostoPerc),
    comissaoPerc: safe(plataformaRow.taxa_plataforma) / 100,
    taxaPagamentoOnlinePerc: safe(plataformaRow.comissao_app) / 100,
    // Por unidade (cupom/entrega por pedido ÷ unidades no pedido) + mensalidade.
    cupomR: porUn.cupomR,
    freteSubsidiadoR: porUn.freteR,
    mensalidadeR: porUn.mensalidadeR,
  };
}

/**
 * Calcula preço delivery pra um produto numa plataforma específica.
 *
 * @param {number} cmv - CMV do produto em R$
 * @param {object} plataformaRow
 * @param {object} contextoFinanceiro - ver plataformaParaParamsDelivery
 * @returns {object} resultado de calcularPrecoDelivery
 */
export function calcularPrecoDeliveryPlataforma(cmv, plataformaRow, contextoFinanceiro) {
  const params = plataformaParaParamsDelivery(plataformaRow, contextoFinanceiro);
  return calcularPrecoDelivery({ cmv, ...params });
}

/**
 * A despesa variável é imposto? Palavra inteira: "imposto(s)", "ICMS", "ISS",
 * "ISSQN", "Simples", "MEI", "tributo(s)" e "DAS" — este só como sigla
 * (maiúsculo, num texto que não está todo em maiúsculas) ou no começo
 * ("Das do MEI"). Auditoria 12/2026: `\bdas\b` casava a preposição e
 * "Taxa das maquininhas" virava imposto no delivery.
 */
export function ehDescricaoImposto(descricao) {
  const original = String(descricao || '');
  const desc = original.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/\b(imposto|impostos|icms|iss|issqn|simples|mei|tributo|tributos)\b/.test(desc)) return true;
  const tudoMaiusculo = original === original.toUpperCase();
  if (!tudoMaiusculo && /\bDAS\b/.test(original)) return true;
  return /^\s*das\b(?!\s+(maquin|vend|taxa|compra|entrega))/i.test(original);
}

/**
 * Helper: extrai imposto% das despesas_variaveis cadastradas.
 *
 * No delivery, imposto continua mas maquininha não (ver ehDescricaoImposto).
 *
 * @param {Array} despesasVariaveis - rows de despesas_variaveis (percentual em decimal 0-1)
 * @returns {number} imposto em decimal
 */
export function extrairImpostoPercentual(despesasVariaveis) {
  if (!Array.isArray(despesasVariaveis)) return 0;
  return despesasVariaveis
    .filter((d) => ehDescricaoImposto(d?.descricao))
    .reduce((acc, d) => acc + (Number.isFinite(d.percentual) ? d.percentual : 0), 0);
}

/**
 * Taxa da maquininha (decimal) cadastrada no Financeiro: soma das despesas
 * variáveis de cartão/maquininha/Pix que não são imposto. É o "pagamento" do
 * Site Próprio / WhatsApp (Pix, link ou maquininha na entrega).
 */
export function extrairMaquininhaPercentual(despesasVariaveis) {
  if (!Array.isArray(despesasVariaveis)) return 0;
  return despesasVariaveis
    .filter((d) => !ehDescricaoImposto(d?.descricao) && /maquin|cart[aã]o|cr[eé]dito|d[eé]bito|\bpix\b/i.test(String(d?.descricao || '')))
    .reduce((acc, d) => {
      const n = Number(d.percentual);
      return acc + (Number.isFinite(n) ? n : 0);
    }, 0);
}

/**
 * Custos em R$ da plataforma que cada UNIDADE carrega:
 *  - cupom e entrega que a loja banca são por PEDIDO → ÷ itens_por_pedido
 *    (sem o campo, ou inválido, vale 1: dados salvos antes continuam iguais);
 *  - mensalidade do plano ÷ unidades vendidas por mês nessa plataforma
 *    (sem as unidades, fica fora da conta e `mensalidadeSemUnidades` avisa).
 */
export function custosPorUnidadeDaPlataforma(plat) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const itensRaw = Number(plat?.itens_por_pedido);
  const itensPorPedido = plat?.itens_por_pedido != null && plat?.itens_por_pedido !== '' && Number.isFinite(itensRaw) && itensRaw > 0
    ? itensRaw : 1;
  const cupomPedido = safe(plat?.desconto_promocao) + safe(plat?.embalagem_extra);
  const fretePedido = safe(plat?.taxa_entrega);
  const mensalidade = Math.max(0, safe(plat?.mensalidade));
  const unidadesMes = Math.max(0, safe(plat?.unidades_mes));
  const mensalidadeR = mensalidade > 0 && unidadesMes > 0 ? mensalidade / unidadesMes : 0;
  return {
    itensPorPedido,
    cupomPedido,
    fretePedido,
    cupomR: cupomPedido / itensPorPedido,
    freteR: fretePedido / itensPorPedido,
    mensalidade,
    unidadesMes,
    mensalidadeR,
    mensalidadeSemUnidades: mensalidade > 0 && !(unidadesMes > 0),
  };
}

export { compararDeliveryVsBalcao };

/**
 * Sessão 28.30: normalizador canônico de plataforma.
 *
 * Recebe row do `delivery_config` (com nomes legacy confusos) e retorna shape
 * com nomes semânticos. Use em código novo. Telas legadas que ainda lêem
 * `plat.taxa_plataforma` etc continuam funcionando até serem migradas.
 *
 * @param {object} platRow
 * @returns {{
 *   id: number, nome: string, ativo: boolean,
 *   comissaoPct: number,         // decimal 0-1 (era taxa_plataforma)
 *   taxaOnlinePct: number,       // decimal 0-1 (era comissao_app)
 *   outrosPct: number,           // decimal 0-1 (28.27 — outros_perc)
 *   cupomR: number,              // R$ por unidade (desconto_promocao ÷ itens_por_pedido)
 *   freteSubsidiadoR: number,    // R$ por unidade (taxa_entrega ÷ itens_por_pedido)
 *   mensalidadeR: number,        // R$ por unidade (mensalidade ÷ unidades_mes)
 * }}
 */
export function normalizePlataforma(platRow) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    id: platRow?.id,
    nome: platRow?.plataforma || platRow?.nome || 'Plataforma',
    ativo: !!platRow?.ativo,
    comissaoPct: safe(platRow?.taxa_plataforma) / 100,
    taxaOnlinePct: safe(platRow?.comissao_app) / 100,
    outrosPct: safe(platRow?.outros_perc) / 100,
    // Por unidade: cupom/entrega são por pedido (÷ itens_por_pedido).
    cupomR: custosPorUnidadeDaPlataforma(platRow).cupomR,
    freteSubsidiadoR: custosPorUnidadeDaPlataforma(platRow).freteR,
    mensalidadeR: custosPorUnidadeDaPlataforma(platRow).mensalidadeR,
  };
}

/**
 * Sessão 28.25 (refactor): builder canônico do "contexto financeiro" usado em
 * SimuladorLoteScreen, SimulacaoProdutoScreen, DeliveryHubScreen, DeliveryPrecosScreen
 * e DeliveryCombosScreen. Antes, cada tela replicava ~10 linhas de cálculo
 * idêntico — risco de drift quando uma é mudada.
 *
 * @param {object} input
 * @param {Array}  input.cfgRows     - rows de `configuracao` (geralmente [{lucro_desejado, lucro_desejado_delivery, ...}])
 * @param {Array}  input.fixasRows   - rows de `despesas_fixas` (cada uma com `valor`)
 * @param {Array}  input.varsRows    - rows de `despesas_variaveis` ({descricao, percentual em decimal})
 * @param {Array}  input.fatRows     - rows de `faturamento_mensal` ({valor})
 * @param {object} [input.options]
 * @param {boolean}[input.options.usarLucroDelivery] - true → usa lucro_desejado_delivery; false → lucro_desejado balcão
 * @returns {{ lucroPerc:number, fixoPerc:number, impostoPerc:number, variavelPerc:number }}
 */
export function buildContextoFinanceiro({ cfgRows, fixasRows, varsRows, fatRows, options = {} }) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const cfg = (cfgRows && cfgRows[0]) || {};

  // Soma fixas e divide por faturamento médio pra obter %
  const totalFixas = (fixasRows || []).reduce((a, r) => a + safe(r.valor), 0);
  const fatLista = (fatRows || []).filter((r) => safe(r.valor) > 0);
  const fatMedio = fatLista.length > 0
    ? fatLista.reduce((a, r) => a + safe(r.valor), 0) / fatLista.length
    : 0;
  const fixoPerc = fatMedio > 0 ? totalFixas / fatMedio : 0;

  // Lucro desejado (delivery tem campo separado opcional)
  // Coage texto numérico ("0.2" vindo do banco) — Number.isFinite("0.2") é
  // false e jogava a margem configurada para o padrão de 15%.
  const numOuNaN = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const lucroDesejado = numOuNaN(cfg.lucro_desejado);
  const lucroDelivery = numOuNaN(cfg.lucro_desejado_delivery);
  const lucroPerc = options.usarLucroDelivery
    ? (Number.isFinite(lucroDelivery) ? lucroDelivery
       : Number.isFinite(lucroDesejado) ? lucroDesejado : 0.15)
    : (Number.isFinite(lucroDesejado) ? lucroDesejado : 0.15);

  const impostoPerc = extrairImpostoPercentual(varsRows || []);
  const maquininhaPerc = extrairMaquininhaPercentual(varsRows || []);
  const variavelPerc = (varsRows || []).reduce(
    (a, d) => a + (Number.isFinite(numOuNaN(d.percentual)) ? numOuNaN(d.percentual) : 0),
    0
  );

  return {
    lucroPerc, fixoPerc, impostoPerc, variavelPerc, maquininhaPerc,
    // Margem de segurança (decimal) — protege o CMV no preço sugerido (balcão/delivery/combo).
    margemSegurancaPerc: Number.isFinite(numOuNaN(cfg.margem_seguranca)) ? numOuNaN(cfg.margem_seguranca) : 0,
  };
}

/**
 * Embalagem de delivery no produto (design 2026-09-09).
 *
 * O produto leva embalagens extras só no delivery (caixa, marmita, sacola,
 * talher) — ver `embalagensDeliveryDoProduto` pra de onde vem a lista.
 * O custo no delivery é sempre `cmv (balcão) + Σ preço_unitário × quantidade`
 * — a embalagem de balcão (guardanapo, saquinho) costuma ir junto, então NÃO
 * é subtraída. Sem embalagem de delivery → custoDelivery === cmv.
 *
 * @param {object} input
 * @param {number} input.cmv - CMV unitário do balcão (ingredientes + receitas + embalagem balcão)
 * @param {number} [input.embalagemDeliveryPreco] - preco_unitario da embalagem de delivery (0/null = sem)
 * @param {number} [input.embalagemDeliveryQtd] - quantidade (default 1 quando há embalagem)
 * @returns {number} custo unitário no delivery
 */
export function custoDelivery({ cmv, embalagemDeliveryPreco, embalagemDeliveryQtd } = {}) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const preco = Math.max(0, safe(embalagemDeliveryPreco));
  if (preco <= 0) return safe(cmv);
  const qtd = (embalagemDeliveryQtd === null || embalagemDeliveryQtd === undefined || embalagemDeliveryQtd === '')
    ? 1
    : Math.max(0, safe(embalagemDeliveryQtd));
  return safe(cmv) + preco * qtd;
}

/**
 * Lê `produtos.embalagens_delivery` (jsonb): lista `[{ id, qtd }]` das
 * embalagens que vão junto no delivery (marmita + sacola + talher...).
 * Aceita array ou string JSON. Devolve `null` quando a coluna nunca foi
 * gravada ou veio inválida — quem chama cai no par legado.
 */
export function parseEmbalagensDelivery(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  let lista = raw;
  if (typeof raw === 'string') {
    try { lista = JSON.parse(raw); } catch { return null; }
  }
  if (!Array.isArray(lista)) return null;
  return normalizarEmbalagensDelivery(lista) || [];
}

/**
 * Limpa uma lista de embalagens de delivery para gravar/ler: descarta id
 * inválido, não repete embalagem (vale a primeira) e usa quantidade 1 quando
 * ela vem vazia. Devolve `null` para lista vazia (é o que vai para a coluna).
 */
export function normalizarEmbalagensDelivery(itens) {
  if (!Array.isArray(itens)) return null;
  const vistos = new Set();
  const out = [];
  for (const it of itens) {
    const id = Number(it?.id ?? it?.embalagem_id);
    if (!Number.isFinite(id) || id <= 0 || vistos.has(id)) continue;
    const rawQtd = it?.qtd ?? it?.quantidade;
    const num = Number(rawQtd);
    const qtd = (rawQtd === null || rawQtd === undefined || rawQtd === '')
      ? 1
      : (Number.isFinite(num) ? Math.max(0, num) : 1);
    vistos.add(id);
    out.push({ id, qtd });
  }
  return out.length ? out : null;
}

/**
 * Quais embalagens de delivery o produto leva — `[{ id, qtd }]`.
 *
 * A lista (`embalagens_delivery`) é a fonte desde 2026-10; o par legado
 * `embalagem_delivery_id` + `_quantidade` continua gravado com o PRIMEIRO item.
 * O legado vence em dois casos:
 *  - a lista nunca foi gravada (produto salvo antes da mudança);
 *  - o legado aponta pra uma embalagem que não é a primeira da lista — sinal de
 *    que uma aba aberta com a versão antiga do app regravou só o par legado.
 */
export function embalagensDeliveryDoProduto(produto) {
  const legadoId = produto?.embalagem_delivery_id ? Number(produto.embalagem_delivery_id) : null;
  const lista = parseEmbalagensDelivery(produto?.embalagens_delivery);
  const legadoVence = lista === null || (legadoId && (!lista.length || lista[0].id !== legadoId));
  if (!legadoVence) return lista;
  if (!legadoId) return [];
  return normalizarEmbalagensDelivery([{ id: legadoId, qtd: produto.embalagem_delivery_quantidade }]) || [];
}

/**
 * Resolve as embalagens de delivery de uma row de `produtos` contra um mapa
 * `{ [embalagemId]: { preco_unitario, nome } }` (ou array de rows de embalagens).
 *
 * @returns {{ id: number|null, nome: string|null, preco: number, qtd: number, custo: number, itens: Array }}
 *   `custo` = soma de preco × qtd de todas as embalagens (0 quando o produto
 *   não tem embalagem de delivery). Embalagem que não existe mais conta 0.
 *   Com UMA embalagem, `preco`/`qtd` são os dela. Com várias, `preco` = custo
 *   somado e `qtd` = 1, de modo que `preco × qtd` continua sendo o custo total
 *   pra quem repassa os dois a `custoDelivery`. `itens` traz o detalhe por linha.
 */
export function embalagemDeliveryDoProduto(produto, embalagens) {
  const safe = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const refs = embalagensDeliveryDoProduto(produto);
  if (!refs.length) return { id: null, nome: null, preco: 0, qtd: 0, custo: 0, itens: [] };
  const achar = (id) => {
    if (Array.isArray(embalagens)) return embalagens.find((e) => e && Number(e.id) === id) || null;
    if (embalagens && typeof embalagens === 'object') return embalagens[id] || null;
    return null;
  };
  const itens = refs.map(({ id, qtd }) => {
    const emb = achar(id);
    if (!emb) return { id, nome: null, preco: 0, qtd: 0, custo: 0 };
    const preco = Math.max(0, safe(emb.preco_unitario));
    return { id, nome: emb.nome || null, preco, qtd, custo: preco * qtd };
  });
  if (itens.length === 1) return { ...itens[0], itens };
  const custo = itens.reduce((a, i) => a + i.custo, 0);
  const nomes = itens.map((i) => i.nome).filter(Boolean);
  return { id: itens[0].id, nome: nomes.length ? nomes.join(' + ') : null, preco: custo, qtd: 1, custo, itens };
}

/**
 * Embalagens de delivery de um COMBO.
 *
 *  - Combo com lista própria (`delivery_combos.embalagens_delivery`) → vale ela.
 *    É o caso de quem manda o combo inteiro numa sacola/caixa só.
 *  - Sem lista própria → soma as embalagens de delivery de cada PRODUTO do combo
 *    (× quantidade do item). Assim o combo já sai certo sem configurar nada.
 *
 * As duas NÃO se somam: se cada produto leva "sacola" e o combo também, somar
 * contaria a sacola várias vezes.
 *
 * @param {object} input
 * @param {object} input.combo - row de delivery_combos
 * @param {Array} input.itens - rows de delivery_combo_itens ({ tipo, item_id, quantidade })
 * @param {Array|object} input.embalagens - rows de embalagens (array ou mapa por id)
 * @param {(produtoId:number)=>number} input.custoEmbDeliveryDoProduto - custo das
 *   embalagens de delivery de UMA unidade do produto
 * @returns {{ custo: number, origem: 'combo'|'produtos'|null, itens: Array }}
 */
export function embalagemDeliveryDoCombo({ combo, itens, embalagens, custoEmbDeliveryDoProduto } = {}) {
  const propria = embalagemDeliveryDoProduto({ embalagens_delivery: combo?.embalagens_delivery }, embalagens);
  if (propria.itens.length > 0) return { custo: propria.custo, origem: 'combo', itens: propria.itens };
  let custo = 0;
  for (const item of itens || []) {
    if ((item?.tipo || 'produto') !== 'produto') continue;
    const c = Number(typeof custoEmbDeliveryDoProduto === 'function' ? custoEmbDeliveryDoProduto(item.item_id) : 0);
    if (!Number.isFinite(c) || c <= 0) continue;
    const q = Number(item.quantidade);
    custo += c * (Number.isFinite(q) && q > 0 ? q : 1);
  }
  return { custo, origem: custo > 0 ? 'produtos' : null, itens: [] };
}
