/**
 * relatorios — contas puras das telas de Relatórios (Relatório simples,
 * Relatório de ingredientes e o PDF do relatório). Sem React, sem banco:
 * testado em __tests__/relatorios.test.mjs.
 */
import { calcMarkup, calcPrecoSugerido, formatCurrency, formatNumberBR, calcCustoIngrediente, calcCustoPreparo, getDivisorRendimento } from './calculations';
import { isMarcaEstimada } from './insumoDisplay';
import { arredondarPrecoSugerido } from './breakeven';

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_NOMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Índice 0..11 do mês de uma linha de `faturamento_mensal`. A tabela só tem
 * `mes` (TEXT: 'Jan'..'Dez', gravado pelo Financeiro) e `valor`; não existe
 * coluna de ano. Aceita também '1'..'12'. Desconhecido → -1.
 */
export function indiceDoMes(mes) {
  const n = Number(mes);
  if (Number.isInteger(n) && n >= 1 && n <= 12) return n - 1;
  const chave = String(mes || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .trim().toLowerCase().slice(0, 3);
  return MESES_CURTOS.indexOf(chave);
}

/**
 * Tendência do faturamento: compara os DOIS meses preenchidos (valor > 0)
 * mais recentes, andando para trás a partir do mês atual. Só usa o que o
 * dono digitou no Financeiro, sem projeção.
 *
 * Retorna null quando não há comparação real:
 *  - menos de 2 meses preenchidos;
 *  - todos os meses com o MESMO valor (média digitada uma vez e repetida
 *    nos 12 meses pelo Financeiro / Preço rápido: não é dado mês a mês).
 *
 * `direcao`: 'subiu' | 'desceu' | 'estavel' (variação que arredonda a 0,0%).
 */
export function calcTendenciaFaturamento(fat, hoje = new Date()) {
  const porMes = new Map();
  for (const f of fat || []) {
    const i = indiceDoMes(f?.mes);
    const v = num(f?.valor);
    if (i < 0 || v <= 0) continue;
    porMes.set(i, v);
  }
  if (porMes.size < 2) return null;
  if (new Set(porMes.values()).size < 2) return null;

  const atual = hoje.getMonth();
  const recentes = [];
  for (let k = 0; k < 12 && recentes.length < 2; k++) {
    const i = (atual - k + 12) % 12;
    if (porMes.has(i)) recentes.push(i);
  }
  const [iPara, iDe] = recentes;
  const valorDe = porMes.get(iDe);
  const valorPara = porMes.get(iPara);
  const variacaoPct = ((valorPara - valorDe) / valorDe) * 100;
  const arredondada = Math.round(variacaoPct * 10) / 10;
  const direcao = arredondada > 0 ? 'subiu' : arredondada < 0 ? 'desceu' : 'estavel';
  return {
    mesDe: MESES_NOMES[iDe],
    mesPara: MESES_NOMES[iPara],
    valorDe,
    valorPara,
    variacaoPct,
    variacaoTexto: Math.abs(arredondada).toFixed(1).replace('.', ','),
    direcao,
  };
}

/**
 * Preço sugerido de UM produto, igual ao "Preço sugerido" da tela do produto
 * (ProdutoFormScreen): markup do Financeiro (buildPricingConfig), ou o markup
 * com a margem própria do produto (`margem_lucro_produto`) quando ela existe,
 * aplicado ao custo protegido pela margem de segurança. Markup inviável → 0.
 */
export function precoSugeridoProduto(custoUnitario, produto, pricingConfig) {
  const pc = pricingConfig || {};
  // Margem própria só quando positiva: 0/vazio (Kit, Preço rápido, modal
  // rápido) = margem da conta, mesma regra de margemDoProduto (margemMeta.js).
  const margemProduto = Number(produto?.margem_lucro_produto);
  const markup = margemProduto > 0 && margemProduto < 1
    ? calcMarkup(pc.despFixasPerc, pc.despVarPerc, margemProduto)
    : num(pc.markup);
  if (!(markup > 0)) return 0;
  // Teto no centavo: o mesmo sugerido da ficha e da Entrada (arredondarPrecoSugerido).
  return arredondarPrecoSugerido(calcPrecoSugerido(custoUnitario, markup, pc.margemSeguranca || 0));
}

/**
 * Mesmo critério do aviso de preços da Home/Ingredientes
 * (PrecosZeradosBanner, "N de M sem o seu preço"): valor pago vazio/zero OU
 * ainda o valor estimado pelo Kit de Início.
 */
export function semPrecoDoDono(insumo) {
  const v = insumo?.valor_pago;
  return v == null || Number(v) === 0 || isMarcaEstimada(insumo?.marca);
}

/**
 * Separa os ingredientes com preço em:
 *  - desatualizados: última atualização registrada há mais de `limiteDias`;
 *  - semHistorico: nenhum registro em historico_precos (não dá pra saber a idade).
 * `historico` = linhas de historico_precos ({ materia_prima_id, data }).
 */
export function classificarIdadePrecos(insumos, historico, now = Date.now(), limiteDias = 60) {
  const dia = 24 * 60 * 60 * 1000;
  const ultima = {};
  for (const h of historico || []) {
    const ts = h?.data || h?.created_at;
    if (!ts || h?.materia_prima_id == null) continue;
    const t = new Date(ts).getTime();
    if (!Number.isFinite(t)) continue;
    const cur = ultima[h.materia_prima_id];
    if (!cur || t > cur) ultima[h.materia_prima_id] = t;
  }
  const desatualizados = [];
  const semHistorico = [];
  for (const i of insumos || []) {
    // #9: sem linha em historico_precos, vale a data do próprio cadastro
    // (updated_at/created_at). Antes quem acabou de cadastrar no onboarding via
    // "6 ingredientes sem data de atualização", um falso alarme.
    let t = ultima[i.id];
    if (!t) {
      const proprio = new Date(i?.updated_at || i?.created_at || '').getTime();
      if (Number.isFinite(proprio)) t = proprio;
    }
    if (!t) { semHistorico.push(i); continue; }
    const idadeDias = (now - t) / dia;
    if (idadeDias > limiteDias) desatualizados.push({ ...i, idadeDias });
  }
  desatualizados.sort((a, b) => b.idadeDias - a.idadeDias);
  return { desatualizados, semHistorico };
}

/**
 * Faixa de preço por categoria (média/mín/máx de preco_por_kg) dos itens com
 * preço do dono. Categorias sem nenhum item com preço ficam de fora.
 */
export function statsPorCategoria(insumos) {
  const byCat = {};
  for (const m of insumos || []) {
    if (isMarcaEstimada(m.marca)) continue;
    const preco = num(m.preco_por_kg);
    if (preco <= 0) continue;
    const cat = m.categoria_nome || 'Sem categoria';
    if (!byCat[cat]) byCat[cat] = { nome: cat, items: [], total: 0, count: 0 };
    byCat[cat].items.push({ nome: m.nome, marca: m.marca, preco, unidade: m.unidade_medida });
    byCat[cat].total += preco;
    byCat[cat].count += 1;
  }
  return Object.values(byCat).map((c) => ({
    ...c,
    media: c.total / c.count,
    max: Math.max(...c.items.map((i) => i.preco)),
    min: Math.min(...c.items.map((i) => i.preco)),
  })).sort((a, b) => b.count - a.count);
}

/**
 * Produtos do card "Atenção!": margem abaixo de `limite` (10%), INCLUINDO
 * margem negativa (vende no prejuízo). Ordem: pior margem primeiro, então
 * quem dá prejuízo aparece no topo.
 */
export function selecionarAtencao(produtos, limite = 0.10) {
  // margemParaMeta (breakeven.calcLucroPorVenda): a régua única da meta; o
  // preço sugerido do app (teto no centavo) não entra aqui.
  const paraMeta = (p) => Number(p?.margemParaMeta ?? p?.margem);
  return (produtos || [])
    .filter((p) => Number.isFinite(Number(p?.margem)) && paraMeta(p) < limite)
    .sort((a, b) => Number(a.margem) - Number(b.margem));
}

/** Prejuízo por venda: lucro líquido por unidade abaixo de meio centavo negativo. */
export function vendeNoPrejuizo(p) {
  return num(p?.lucro) < -0.005;
}

/** Só sugere aumentar quando o preço sugerido é maior que o preço atual. */
export function deveSugerirAumento(p) {
  return num(p?.precoSugerido) > 0 && num(p.precoSugerido) > num(p?.precoVenda) + 0.005;
}

/**
 * Frase da margem apertada (sem prejuízo). Margem bem baixa (< 5%): "quase o
 * que você cobra"; perto da meta, diz a margem real (a lista vai até a meta).
 */
export function frasePoucaMargem(p) {
  const m = Number(p?.margem);
  if (Number.isFinite(m) && m >= 0.05) {
    return `está com margem de ${formatNumberBR(m * 100, 1)}%, abaixo da sua meta.`;
  }
  return 'está te custando quase o que você cobra.';
}

/** Frase do "Atenção!" (PDF): prejuízo primeiro, depois margem apertada. */
export function textoAtencao(p) {
  const base = vendeNoPrejuizo(p)
    ? `${p.nome}: você perde ${formatCurrency(Math.abs(num(p.lucro)))} a cada venda.`
    : `${p.nome} ${frasePoucaMargem(p)}`;
  return deveSugerirAumento(p)
    ? `${base} O preço sugerido é ${formatCurrency(p.precoSugerido)} (hoje: ${formatCurrency(p.precoVenda)}).`
    : `${base} Revise os custos e o preço desse produto.`;
}

/**
 * Troca o custo/kg das linhas de produto_preparos (com `preparo_id`) pelo
 * custo atual das receitas base (Map de sincronizarCustosPreparos), como faz
 * a tela do produto. Sem Map (sincronização falhou) → linhas como vieram.
 */
export function aplicarCustoAtualPreparos(linhas, custos) {
  if (!custos || typeof custos.get !== 'function') return linhas || [];
  return (linhas || []).map((l) => {
    const c = custos.get(l.preparo_id);
    return c ? { ...l, custo_por_kg: c.custo_por_kg } : l;
  });
}

/**
 * "De cada R$ 100 que você vende": reparte R$ 100 entre ingredientes, contas
 * do mês, custos por venda e lucro a partir das frações (0..1). Arredonda em
 * centavos pelo maior resto, então as quatro partes SEMPRE somam R$ 100,00
 * (antes o bloco mostrava "de cada R$ 10" e o topo "de cada R$ 100").
 * Lucro negativo (prejuízo) vira `lucro` negativo e as outras partes passam de
 * R$ 100 na mesma medida.
 */
export function partesDeCem({ ingredientes = 0, fixas = 0, variaveis = 0 } = {}) {
  const fr = [ingredientes, fixas, variaveis].map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0));
  const custos = fr.map((f) => f * 10000);
  const base = custos.map((c) => Math.floor(c));
  const lucroExato = 10000 - custos.reduce((a, b) => a + b, 0);
  let lucroCent = Math.floor(lucroExato);
  // Centavos que faltam para fechar 10000 vão para as maiores frações.
  let falta = 10000 - base.reduce((a, b) => a + b, 0) - lucroCent;
  const restos = [...custos.map((c, i) => ({ i, r: c - base[i] })), { i: 3, r: lucroExato - lucroCent }]
    .sort((a, b) => b.r - a.r);
  for (let k = 0; falta > 0 && k < restos.length; k += 1, falta -= 1) {
    if (restos[k].i === 3) lucroCent += 1; else base[restos[k].i] += 1;
  }
  return {
    ingredientes: base[0] / 100,
    fixas: base[1] / 100,
    variaveis: base[2] / 100,
    lucro: lucroCent / 100,
  };
}

/**
 * Tour 14: arredonda valores para inteiros que SOMAM `total` pelo maior resto
 * (a Home mostrava "R$ 16" e os Relatórios "R$ 17" de lucro para os mesmos
 * dados; o PDF somava 100,1%). Aceita valores negativos (prejuízo).
 * @param {number[]} valores  partes na escala final (ex.: 15,7 = R$ 15,70)
 * @param {number} total      inteiro que as partes devem somar
 * @returns {number[]} inteiros na mesma ordem
 */
export function arredondarSomando(valores, total) {
  const vs = (valores || []).map((v) => {
    const n = Number(v);
    // Corta ruído de ponto flutuante (0.15 * 100 = 15.000000000000002).
    return Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 : 0;
  });
  const base = vs.map((v) => Math.floor(v));
  let falta = Math.round(total) - base.reduce((a, b) => a + b, 0);
  const ordem = vs.map((v, i) => ({ i, r: Math.round((v - base[i]) * 1e6) / 1e6 })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; falta > 0 && ordem.length; k = (k + 1) % ordem.length, falta -= 1) base[ordem[k].i] += 1;
  for (let k = ordem.length - 1; falta < 0 && ordem.length; k = (k - 1 + ordem.length) % ordem.length, falta += 1) base[ordem[k].i] -= 1;
  return base;
}

/**
 * Tour 14: "De cada R$ 100" em reais INTEIROS (Home, Relatórios e o texto
 * compartilhado usam esta mesma conta). Frações 0..1 dos custos; o lucro é o
 * que sobra (negativo = prejuízo). As quatro partes somam sempre R$ 100.
 * Frações = Σ(custo com perdas) / Σ preço, contas do mês %, taxas %.
 */
export function reaisDeCem({ ingredientes = 0, fixas = 0, variaveis = 0 } = {}) {
  const fr = [ingredientes, fixas, variaveis].map(num);
  const lucro = 1 - fr[0] - fr[1] - fr[2];
  const [i, f, v, l] = arredondarSomando([...fr, lucro].map((x) => x * 100), 100);
  return { ingredientes: i, fixas: f, variaveis: v, lucro: l };
}

/**
 * Tour 14: "Composição do Preço" do PDF com 1 casa, somando 100,0% (antes
 * 100,1%). A margem fica com o arredondamento normal (é o mesmo número do
 * "Margem" do resumo da ficha); os custos repartem o resto pelo maior resto.
 * @param {number[]} custos  frações (0..1) de cada custo no preço
 * @param {number} margem    fração da margem
 * @returns {{ custos: number[], margem: number }} frações já arredondadas a 0,1%
 */
export function composicaoSomando100(custos, margem) {
  const m = Math.round(num(margem) * 1000);
  const partes = arredondarSomando((custos || []).map((c) => num(c) * 1000), 1000 - m);
  return { custos: partes.map((p) => p / 1000), margem: m / 1000 };
}

/**
 * #9: "Ingredientes que mais pesam" pelo CUSTO dentro das receitas, não pelo
 * R$/kg (o cravo a R$ 150/kg usado em 2 g aparecia na frente do leite
 * condensado, que é mais da metade do custo do brigadeiro).
 * `usos` = linhas de produto_ingredientes + preparo_ingredientes
 * ({ materia_prima_id, quantidade_utilizada }). Devolve só quem é usado, com
 * `custoNasReceitas` (R$) e `parte` (0..1 do total), do maior para o menor.
 */
export function rankingCustoNasReceitas(insumos, usos) {
  const porId = {};
  for (const i of insumos || []) porId[i.id] = i;
  const soma = {};
  for (const u of usos || []) {
    const mp = porId[u?.materia_prima_id];
    if (!mp) continue;
    const c = calcCustoIngrediente(mp.preco_por_kg, u.quantidade_utilizada, mp.unidade_medida, mp.unidade_medida);
    if (!(c > 0)) continue;
    soma[mp.id] = (soma[mp.id] || 0) + c;
  }
  const total = Object.values(soma).reduce((a, b) => a + b, 0);
  return Object.keys(soma)
    .map((id) => ({ ...porId[id], custoNasReceitas: soma[id], parte: total > 0 ? soma[id] / total : 0 }))
    .sort((a, b) => b.custoNasReceitas - a.custoNasReceitas);
}

/**
 * F09 (tour 11): "Os que mais impactam no custo" pelo uso REAL nos produtos.
 * Antes somava toda linha de produto_ingredientes + preparo_ingredientes:
 * ingrediente só de receita base que nenhum produto usa (Creme de leite e
 * Cacau da "Massa de brigadeiro") entrava, e o Chocolate em pó 50% do
 * Brigadeiro ficava de fora do top 5.
 *
 * Custo do ingrediente em cada produto, por unidade vendida: direto
 * (produto_ingredientes) + via receita base usada (produto_preparos, rateado
 * pela parte do ingrediente no custo da receita base). Peso de cada produto:
 * as vendas do mês mais recente com venda anotada; sem venda nenhuma, 1 por
 * produto. Sem nenhum produto usando ingrediente → cai no ranking antigo.
 *
 * → [{ ...insumo, custoNasReceitas, parte }] (maior primeiro)
 */
export function rankingCustoNosProdutos({
  insumos = [], produtos = [], produtoIngredientes = [], produtoPreparos = [],
  preparos = [], preparoIngredientes = [], vendas = [],
} = {}) {
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const porId = {};
  for (const i of insumos || []) porId[i.id] = i;
  const custoMp = (mpId, qtd) => {
    const mp = porId[mpId];
    if (!mp) return 0;
    return num(calcCustoIngrediente(mp.preco_por_kg, qtd, mp.unidade_medida, mp.unidade_medida));
  };

  // Parte de cada ingrediente no custo de cada receita base.
  const partesPrep = {};
  for (const l of preparoIngredientes || []) {
    if (!l) continue;
    const c = custoMp(l.materia_prima_id, l.quantidade_utilizada);
    if (!(c > 0)) continue;
    const m = (partesPrep[l.preparo_id] = partesPrep[l.preparo_id] || {});
    m[l.materia_prima_id] = (m[l.materia_prima_id] || 0) + c;
  }
  const custoKgPrep = {};
  for (const pr of preparos || []) if (pr) custoKgPrep[pr.id] = num(pr.custo_por_kg);

  // Peso pelas vendas do mês mais recente com venda.
  const comVenda = (vendas || []).filter((v) => v && num(v.quantidade) > 0 && v.data);
  const ultimoMes = comVenda.map((v) => String(v.data).slice(0, 7)).sort().pop() || null;
  const vendidos = {};
  for (const v of comVenda) {
    if (String(v.data).slice(0, 7) !== ultimoMes) continue;
    vendidos[v.produto_id] = (vendidos[v.produto_id] || 0) + num(v.quantidade);
  }
  const usaVendas = Object.keys(vendidos).length > 0;

  const ingsPorProd = {};
  for (const l of produtoIngredientes || []) if (l) (ingsPorProd[l.produto_id] = ingsPorProd[l.produto_id] || []).push(l);
  const prepsPorProd = {};
  for (const l of produtoPreparos || []) if (l) (prepsPorProd[l.produto_id] = prepsPorProd[l.produto_id] || []).push(l);

  const soma = {};
  let algumUso = false;
  for (const p of produtos || []) {
    if (!p) continue;
    const peso = usaVendas ? num(vendidos[p.id]) : 1;
    const divisor = num(getDivisorRendimento(p)) || 1;
    const add = (mpId, c) => {
      if (!(c > 0)) return;
      algumUso = true;
      if (!(peso > 0)) return;
      soma[mpId] = (soma[mpId] || 0) + (c / divisor) * peso;
    };
    for (const l of ingsPorProd[p.id] || []) add(l.materia_prima_id, custoMp(l.materia_prima_id, l.quantidade_utilizada));
    for (const l of prepsPorProd[p.id] || []) {
      const partes = partesPrep[l.preparo_id];
      if (!partes) continue;
      const totalLote = Object.values(partes).reduce((a, b) => a + b, 0);
      const custoNoProduto = num(calcCustoPreparo(custoKgPrep[l.preparo_id], l.quantidade_utilizada, l.unidade_medida || 'g'));
      if (!(totalLote > 0) || !(custoNoProduto > 0)) continue;
      for (const mpId of Object.keys(partes)) add(mpId, custoNoProduto * (partes[mpId] / totalLote));
    }
  }
  if (!algumUso) {
    return rankingCustoNasReceitas(insumos, [...(produtoIngredientes || []), ...(preparoIngredientes || [])]);
  }
  const total = Object.values(soma).reduce((a, b) => a + b, 0);
  return Object.keys(soma)
    .filter((id) => porId[id])
    .map((id) => ({ ...porId[id], custoNasReceitas: soma[id], parte: total > 0 ? soma[id] / total : 0 }))
    .sort((a, b) => b.custoNasReceitas - a.custoNasReceitas);
}

/**
 * H13b (tour 9): "Preços que mudaram". Antes comparava os 2 últimos registros
 * do histórico; quando a última mudança não virou histórico (ex.: só a
 * quantidade comprada mudou), mostrava "16,43 → 4,01" com o preço atual em
 * 18,99. Agora: atual = preço por kg/L/un GRAVADO no ingrediente; anterior =
 * o registro mais recente do histórico com preço diferente do atual.
 * insumos: [{ id, nome, marca, preco_por_kg }]; historico: [{ materia_prima_id, preco_por_kg, data }].
 * → [{ materia_prima_id, nome, atual, anterior, delta, quando }], maior variação primeiro.
 */
export function variacoesDePreco(insumos, historico, { minimo = 0.05, ignorar } = {}) {
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const porId = new Map((insumos || []).map((i) => [String(i.id), i]));
  const hist = {};
  for (const h of historico || []) {
    if (!h || h.materia_prima_id == null) continue;
    (hist[String(h.materia_prima_id)] = hist[String(h.materia_prima_id)] || []).push(h);
  }
  const out = [];
  for (const id of Object.keys(hist)) {
    const ins = porId.get(id);
    if (!ins || (ignorar && ignorar(ins))) continue;
    const atual = num(ins.preco_por_kg);
    if (!(atual > 0)) continue;
    const arr = hist[id].slice().sort((a, b) => new Date(b.data || 0).getTime() - new Date(a.data || 0).getTime());
    // Mais recente com preço diferente do atual (diferença de centavo não conta).
    const ant = arr.find((h) => num(h.preco_por_kg) > 0 && Math.abs(num(h.preco_por_kg) - atual) / atual > 0.001);
    if (!ant) continue;
    const anterior = num(ant.preco_por_kg);
    const delta = (atual - anterior) / anterior;
    if (Math.abs(delta) < minimo) continue;
    // "Quando": o registro que levou ao preço atual (o mais novo depois do anterior), ou o mais novo.
    const idxAnt = arr.indexOf(ant);
    const quando = (idxAnt > 0 ? arr[idxAnt - 1].data : arr[0].data) || null;
    out.push({ materia_prima_id: ins.id, nome: ins.nome, atual, anterior, delta, quando });
  }
  out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return out;
}
