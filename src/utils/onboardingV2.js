/**
 * Novo onboarding (v2, 10/12/2026): "o preço vai se montando".
 * Plano: ~/.claude/plans/magical-greeting-harp.md
 * Contrato entre as frentes: docs/onboarding/contrato-v2.md
 *
 * A "pilha do preço" fica no topo de cada tela e ganha uma camada a cada
 * resposta: ingredientes, embalagem, seu salário, contas do mês, impostos e
 * taxas, perdas e lucro. As camadas em R$ somam o preço, que é calculado com
 * a MESMA conta do resto do app (src/utils/calculations.js):
 *
 *   preço = custo × (1 + perdas) / (1 − fixas/faturamento − (taxa + imposto) − lucro)
 *
 * (calcDespesasFixasPercentual + calcMarkup + calcPrecoSugerido, que é o que
 * buildPricingConfig monta a partir das linhas do Financeiro). Com todas as
 * fases respondidas, o preço daqui = calcPrecoSugerido(custo,
 * buildPricingConfig(linhas de montarFinanceiro)) (teste em
 * __tests__/onboardingV2.test.mjs).
 *
 * Puro, sem React/RN/Supabase.
 */
import {
  calcPrecoBase, calcCustoIngrediente, calcPrecoUnitarioEmbalagem, getTipoUnidade,
  calcDespesasFixasPercentual, calcMarkup, calcPrecoSugerido, parseDecimalBR, parseMoneyBR, roundMoney,
} from './calculations';
import { arredondarPrecoSugerido } from './breakeven';
import { normTexto, capitalizar, acharReceita, nichoDoProduto, nichoDoSegmento } from './montarReceita';
import { RECEITAS_SUGERIDAS } from '../data/receitasSugeridas';
import {
  CONTAS_POR_NICHO, SALARIO_OPCOES, DAS_MEI, FATURAMENTO_POR_NICHO, TAXA_CARTAO_PADRAO,
  IMPOSTO_SIMPLES_PADRAO, PERDAS_OPCOES, PERDAS_SUGERIDA, LUCRO_OPCOES, LUCRO_SUGERIDO,
} from '../data/contasPadrao';

/** Lucro que o app usa quando não há lucro gravado (buildPricingConfig). */
export const LUCRO_PADRAO = 0.15;

/** Ramos que a edge function montar-receita aceita (NICHOS). */
export const NICHOS = ['confeitaria', 'salgados', 'marmitas', 'hamburgueria', 'pizzaria', 'padaria', 'acai_sorvete', 'bebidas', 'petiscos'];

/** Soma dos percentuais (fixas + taxas + lucro) que acende o aviso. ≥ 100% bloqueia. */
export const LIMITE_ATENCAO = 0.70;

/**
 * As 3 partes da 1ª entrada, na ordem (rodada de UX de 17/12/2026; antes eram
 * 5 fases). `passos` = chaves das telas da parte (uma pergunta por tela);
 * `camadas` = camadas da pilha que a parte preenche.
 */
export const FASES = [
  { chave: 'receita', titulo: 'A receita', passos: ['inicio', 'pedido', 'receita', 'rende', 'precos', 'receitaPronta'], camadas: ['ingredientes', 'embalagem'] },
  { chave: 'custos', titulo: 'Seus custos', passos: ['salario', 'local', 'aluguel', 'contas', 'mei'], camadas: ['salario', 'contas'] },
  { chave: 'vendas', titulo: 'Vendas e lucro', passos: ['faturamento', 'pagamento', 'perdas', 'lucro'], camadas: ['impostos_taxas', 'perdas', 'lucro'] },
];

/** Descrições gravadas no Financeiro (contrato). */
export const DESCRICOES_FIXAS = {
  salario: 'Seu salário',
  aluguel: 'Aluguel',
  energia: 'Energia',
  agua: 'Água',
  gas: 'Gás',
  internet: 'Internet e celular',
  das: 'MEI (DAS)',
};
export const DESCRICOES_VARIAVEIS = {
  taxaCartao: 'Taxa da maquininha',
  impostoPerc: 'Impostos',
};

const CHAVES_CONTAS = ['aluguel', 'energia', 'agua', 'gas', 'internet'];

/** Valor de `perfil.segmento` para o ramo (chips de src/utils/perfilSetup.js). */
const SEGMENTO_DO_NICHO = {
  confeitaria: 'Confeitaria', salgados: 'Salgados', marmitas: 'Marmitas', hamburgueria: 'Hamburgueria',
  pizzaria: 'Pizzaria', padaria: 'Padaria', acai_sorvete: 'Açaí e sorvetes', bebidas: 'Bebidas', petiscos: 'Petiscos',
};
export function segmentoDoNicho(nicho) {
  return SEGMENTO_DO_NICHO[nicho] || '';
}

// ───────────────────────── números ─────────────────────────

/** Número finito ou null (aceita "1.621", "3,5", number). */
function num(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = parseMoneyBR(String(v).replace('%', ''));
  return Number.isFinite(n) ? n : null;
}

/** R$ do mês: ≥ 0, em centavos (o mesmo número que vai para o banco). */
function dinheiro(v) {
  const n = num(v);
  return n != null && n > 0 ? roundMoney(n) : 0;
}

/**
 * Fração (0.035). Defesa: valor > 1 veio em pontos percentuais (3,5) e vira
 * fração. Nenhum percentual válido aqui passa de 100%.
 */
function fracao(v) {
  const n = num(v);
  if (n == null || !(n > 0)) return 0;
  const f = n > 1 ? n / 100 : n;
  return Math.round(f * 1e6) / 1e6;
}

const centavos = (v) => Math.round(v * 100);
const pct = (f) => `${Math.round(f * 100)}%`;

// ─────────────── pagamento e perdas por partes (17/12/2026) ───────────────
//
// Pagamento: de cada R$ 100, quanto vem no cartão; a taxa da maquininha e a
// taxa do Pix. O que entra no preço é a taxa MÉDIA por venda:
//   taxa efetiva = %cartão × taxa do cartão + (1 − %cartão) × taxa do Pix
// (60% × 3,5% + 40% × 0% = 2,1%). Ela vai para despesas_variaveis no lugar
// da taxa da maquininha, então todo o resto do app continua igual.
//
// Perdas: "na produção" (fator de segurança: massa que gruda, doce que sai
// feio) e "depois de pronto" (quebra, sobra, estraga sem vender). Uma vem
// depois da outra, então elas se multiplicam:
//   custo efetivo = custo × (1 + produção) × (1 + depois)
// O fator combinado (1 + a)(1 + b) − 1 é o que vai para
// configuracao.margem_seguranca (o mesmo campo de sempre: breakeven, delivery,
// combos e a tela do produto continuam exatos). As partes ficam guardadas à
// parte (src/services/ajustesPreco.js) só para reabrir as telas.

/** Fração de 0 a 1 (60 ou 0,6 → 0,6). */
function fracao01(v) {
  const n = num(v);
  if (n == null || !(n > 0)) return 0;
  const f = n > 1 ? n / 100 : n;
  return Math.min(1, Math.round(f * 1e6) / 1e6);
}

/** Taxa média por venda (fração) de { cartao, taxaCartao, taxaPix }. */
export function taxaEfetiva(pagamento) {
  const p = pagamento || {};
  const cartao = fracao01(p.cartao);
  const t = cartao * fracao(p.taxaCartao) + (1 - cartao) * fracao(p.taxaPix);
  return Math.round(t * 1e6) / 1e6;
}

/** Perdas na produção e depois de pronto → fator combinado (1 + a)(1 + b) − 1. */
export function combinarPerdas(producao, depois) {
  const f = (1 + fracao(producao)) * (1 + fracao(depois)) - 1;
  return Math.round(f * 1e6) / 1e6;
}

/** A pessoa respondeu como os clientes pagam (taxa única antiga ou por partes). */
export function respondeuPagamento(e) {
  return e?.taxaCartao != null || (e?.pagamento != null && typeof e.pagamento === 'object');
}

/** A pessoa respondeu as perdas (valor único antigo ou por partes). */
export function respondeuPerdas(e) {
  return e?.perdas != null || e?.perdasProducao != null || e?.perdasDepois != null;
}

/** Taxa que entra no preço: a média das partes, ou a taxa única antiga. */
export function taxaDoEstado(e) {
  return e?.pagamento && typeof e.pagamento === 'object' ? taxaEfetiva(e.pagamento) : fracao(e?.taxaCartao);
}

/** Perdas que entram no preço: as duas partes combinadas, ou o valor único antigo. */
export function perdasDoEstado(e) {
  return e?.perdasProducao != null || e?.perdasDepois != null
    ? combinarPerdas(e.perdasProducao, e.perdasDepois)
    : fracao(e?.perdas);
}

// ───────────────────────── entender o pedido ─────────────────────────

const INICIO_FRASE = /^(eu\s+)?(vendo|fa[cç]o|produzo|trabalho\s+com|quero\s+precificar|preciso\s+precificar|quero\s+calcular(\s+o\s+pre[cç]o\s+d[eoa]s?)?)\s+/i;
const ARTIGO = /^(um|uma|uns|umas|o|a|os|as)\s+/i;

/** "25", "1,5" → número. */
const lerNumero = (s) => { const n = parseDecimalBR(s); return Number.isFinite(n) ? n : null; };

/**
 * Texto livre → { produto, nicho, porcao } sem IA.
 *   "brigadeiro gourmet de 25 g"         → Brigadeiro gourmet · confeitaria · 25 g
 *   "marmita fitness 400g"               → Marmita fitness · marmitas · 400 g
 *   "açaí 500 ml com 3 acompanhamentos"  → Açaí 500 ml com 3 acompanhamentos · acai_sorvete · 500 ml
 *   "cento de coxinha"                   → Cento de coxinha · salgados · 100 un
 *   "bolo de pote"                       → Bolo de pote · confeitaria · null
 *
 * Porção em gramas sai do nome ("Brigadeiro gourmet"); em ml/L, kg, cento,
 * dúzia e pacote fica no nome, porque é o que diferencia o produto ("Açaí
 * 500 ml" x "Açaí 300 ml") e a biblioteca de receitas casa por esse termo.
 * porcao.unidade: 'g' | 'ml' | 'un' (kg vira g, L vira ml; cento = 100 un).
 * nicho: chave de NICHOS ou null (não deu para saber).
 * E-mail e telefone são cortados: o nome do produto pode ir para a IA.
 */
export function entenderPedido(texto) {
  let t = String(texto ?? '')
    .replace(/\S+@\S+/g, ' ')                              // e-mail
    .replace(/\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4}/g, ' ')     // telefone
    .replace(/\d{6,}/g, ' ')                               // sequências longas
    .replace(/[—–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  t = t.replace(INICIO_FRASE, '').replace(ARTIGO, '').trim();

  let porcao = null;
  // Medida: "25 g", "400g", "1,5 kg", "500 ml", "1 L", "2 litros".
  const reMedida = /(\s+(?:de|com)\s+|\s+|^)(\d+(?:[.,]\d+)?)\s*(kg|quilos?|g|gr|grs|gramas?|ml|mls|mililitros?|l|litros?)(?![a-zÀ-ÿ])/i;
  const m = t.match(reMedida);
  if (m) {
    const valor = lerNumero(m[2]);
    const u = m[3].toLowerCase();
    if (valor != null && valor > 0) {
      if (/^(g|gr|grs|gramas?)$/.test(u)) {
        porcao = { valor, unidade: 'g' };
        t = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).trim(); // sai do nome
      } else if (/^(kg|quilos?)$/.test(u)) {
        porcao = { valor: Math.round(valor * 1000), unidade: 'g' };
        t = t.replace(m[0], `${m[1]}${m[2]} kg`);
      } else if (/^(ml|mls|mililitros?)$/.test(u)) {
        porcao = { valor, unidade: 'ml' };
        t = t.replace(m[0], `${m[1]}${m[2]} ml`);
      } else {
        porcao = { valor: Math.round(valor * 1000), unidade: 'ml' };
        t = t.replace(m[0], `${m[1]}${m[2]} L`);
      }
    }
  }
  const n = normTexto(t);
  if (!porcao) {
    if (/\bcentos?\b/.test(n)) porcao = { valor: 100, unidade: 'un' };
    else if (/\bduzias?\b/.test(n)) porcao = { valor: 12, unidade: 'un' };
    else if (/\b(por|o) (kg|quilo)\b/.test(n)) porcao = { valor: 1000, unidade: 'g' };
    else {
      const p = n.match(/\b(pacote|kit|caixa|caixinha|saquinho|bandeja) (com|de) (\d+)\b(?! ?(g|kg|ml|l)\b)/);
      if (p) porcao = { valor: Number(p[3]), unidade: 'un' };
    }
  }

  // Limpa o fim ("brigadeiro de" depois de tirar "25 g") e a pontuação.
  t = t.replace(/[.,;:!?]+$/g, '').replace(/\s+(de|com|do|da)$/i, '').replace(/\s+/g, ' ').trim();
  const produto = capitalizar(t).slice(0, 80).trim();

  return { produto, nicho: nichoDoPedido(produto || texto), porcao };
}

/**
 * Ramo do pedido, na ordem de buscarSugestao: palavra do produto
 * (nichoDoProduto), receita da biblioteca que casa com o nome, palavra solta
 * (nichoDoSegmento). null quando nada responde.
 */
function nichoDoPedido(texto) {
  const ramo = nichoDoProduto(texto);
  const receita = acharReceita(texto, RECEITAS_SUGERIDAS, ramo);
  const nicho = ramo || receita?.nicho || nichoDoSegmento(texto);
  return NICHOS.includes(nicho) ? nicho : null;
}

// ───────────────────────── valores sugeridos ─────────────────────────

/** Chave conhecida: o próprio ramo, o ramo de um segmento livre ou 'geral'. */
function chaveNicho(nicho) {
  if (nicho && CONTAS_POR_NICHO[nicho]) return nicho;
  const n = nichoDoSegmento(nicho);
  return n && CONTAS_POR_NICHO[n] ? n : 'geral';
}

/**
 * Valores já preenchidos nos cartões (src/data/contasPadrao.js). Aceita a
 * chave do ramo ou um segmento livre ("Confeitaria artesanal").
 * Salário não tem sugerido: a pessoa escolhe.
 */
export function valoresPadrao(nicho) {
  const k = chaveNicho(nicho);
  const fat = FATURAMENTO_POR_NICHO[k] || FATURAMENTO_POR_NICHO.geral;
  return {
    nicho: k,
    salarioOpcoes: [...SALARIO_OPCOES],
    contas: { ...CONTAS_POR_NICHO[k] },
    das: DAS_MEI,
    faturamentoOpcoes: [...fat.opcoes],
    faturamentoSugerido: fat.opcoes[fat.sugerido],
    taxaCartao: TAXA_CARTAO_PADRAO,
    impostoSimples: IMPOSTO_SIMPLES_PADRAO,
    perdasOpcoes: [...PERDAS_OPCOES],
    perdasSugerida: PERDAS_SUGERIDA,
    lucroOpcoes: [...LUCRO_OPCOES],
    lucroSugerido: LUCRO_SUGERIDO,
  };
}

// ───────────────────────── custo da receita ─────────────────────────

/** 'g' | 'ml' | 'un' | null */
function unidadeUso(u) {
  const t = String(u ?? '').trim().toLowerCase();
  if (t === 'g' || t === 'gr' || t.startsWith('grama')) return 'g';
  if (t === 'ml' || t.startsWith('mililit')) return 'ml';
  if (t === 'un' || t.startsWith('unid')) return 'un';
  return null;
}

/** Rende como o salvarPrecoMontado grava: inteiro de 1 a 1000. */
export function rendeDaReceita(estado) {
  return Math.min(1000, Math.max(1, Math.round(Number(estado?.receita?.rende) || 1)));
}

/**
 * Preço do ingrediente por kg (g), por litro (ml) ou por unidade (un), a
 * partir do que a pessoa paga na compra (calcPrecoBase: R$ 7,50 a lata de
 * 395 g → R$ 18,99/kg). g e ml valem igual (densidade 1, como precoMedio).
 * Compra em unidade e receita em peso (ou o contrário) não dá para converter:
 * fica sem preço e com aviso, nunca um custo 1000× errado.
 * @returns {{ preco: number, semPreco: boolean, incompativel: boolean }}
 */
function precoBaseDoIngrediente(ing, un) {
  const precoCompra = num(ing?.precoCompra);
  const qtdCompra = num(ing?.qtdCompra);
  if (precoCompra != null && precoCompra > 0) {
    const unCompra = ing?.unidadeCompra || (un === 'ml' ? 'mL' : un);
    const compraEmUnidade = getTipoUnidade(unCompra) === 'unidade';
    if (compraEmUnidade !== (un === 'un')) return { preco: 0, semPreco: false, incompativel: true };
    const base = calcPrecoBase(precoCompra, qtdCompra != null && qtdCompra > 0 ? qtdCompra : 1, unCompra);
    return { preco: base > 0 ? base : 0, semPreco: !(base > 0), incompativel: false };
  }
  // Já veio por kg/L/un (item de buscarSugestao sem o pacote).
  const direto = num(ing?.preco);
  if (direto != null && direto > 0) return { preco: direto, semPreco: false, incompativel: false };
  return { preco: 0, semPreco: true, incompativel: false };
}

/** Quantas embalagens vão em cada unidade vendida: 1 a 50, padrão 1. */
export function porUnidadeEmbalagem(e) {
  const n = num(e?.porUnidade);
  return n != null && n > 0 ? Math.min(50, Math.round(n * 100) / 100) : 1;
}

/**
 * Linhas da receita no formato de salvarPrecoMontado
 * (src/services/montarReceitaService.js): [{ nome, q, un, emb, preco, contaId?, contaTabela? }].
 * q = quantidade da receita inteira (g/ml/un); preco por kg/L/un. Embalagem:
 * q = quantas por unidade vendida (porUnidade, padrão 1), preço por unidade =
 * preço do pacote ÷ quantidade do pacote.
 * Ingrediente sem nome ou sem quantidade fica de fora (como no salvar).
 */
export function itensDaReceita(estado) {
  const r = estado?.receita || {};
  const itens = [];
  for (const ing of Array.isArray(r.ingredientes) ? r.ingredientes : []) {
    const nome = String(ing?.nome ?? '').trim();
    const q = num(ing?.quantidade);
    const un = unidadeUso(ing?.unidade);
    if (!nome || !(q > 0) || !un) continue;
    const p = precoBaseDoIngrediente(ing, un);
    const it = { nome, q, un, emb: false, preco: p.preco, semPreco: p.semPreco, incompativel: p.incompativel };
    if (ing.contaId != null) { it.contaId = ing.contaId; it.contaTabela = ing.contaTabela || 'materias_primas'; }
    itens.push(it);
  }
  // Embalagem principal + outras (caixinha, saquinho, etiqueta). preco = o
  // pacote, quantidade = quantas vêm nele, porUnidade = quantas vão em cada
  // unidade vendida (padrão 1).
  const embs = [r.embalagem, ...(Array.isArray(r.outrasEmbalagens) ? r.outrasEmbalagens : [])];
  for (const e of embs) {
    const nomeEmb = String(e?.nome ?? '').trim();
    if (!e || !nomeEmb) continue;
    const qtd = num(e.quantidade);
    const por = porUnidadeEmbalagem(e);
    const unit = calcPrecoUnitarioEmbalagem(num(e.preco) || 0, qtd != null && qtd > 0 ? qtd : 1);
    const it = { nome: nomeEmb, q: por, un: 'un', emb: true, preco: unit > 0 ? unit : 0, semPreco: !(unit > 0), incompativel: false };
    if (e.contaId != null) { it.contaId = e.contaId; it.contaTabela = e.contaTabela || 'embalagens'; }
    itens.push(it);
  }
  return itens;
}

/**
 * Custo por unidade vendida, em R$: { ingredientes, embalagem }.
 * Mesma conta da tela do produto: Σ calcCustoIngrediente(preço/kg, q) ÷ rende
 * + embalagem (1 por unidade).
 * Extras: custoReceita (receita inteira, com a embalagem de todas as
 * unidades), rende, semPreco e incompativeis (nomes).
 */
export function custoUnitario(estado) {
  const itens = itensDaReceita(estado);
  const rende = rendeDaReceita(estado);
  let totalIng = 0;
  let emb = 0;
  const semPreco = [];
  const incompativeis = [];
  for (const it of itens) {
    if (it.semPreco) semPreco.push(it.nome);
    if (it.incompativel) incompativeis.push(it.nome);
    if (it.emb) { emb += it.preco * it.q; continue; }
    const unBase = it.un === 'ml' ? 'mL' : it.un;
    totalIng += calcCustoIngrediente(it.preco, it.q, unBase, unBase);
  }
  const ingredientes = totalIng / rende;
  return { ingredientes, embalagem: emb, custoReceita: totalIng + emb * rende, rende, semPreco, incompativeis };
}

// ───────────────────────── financeiro ─────────────────────────

/** Total das contas do mês respondidas (sem o DAS). */
function totalContas(estado) {
  const c = estado?.contas || {};
  return CHAVES_CONTAS.reduce((a, k) => a + dinheiro(c[k]), 0);
}

/**
 * Contas além das 5 perguntas (contador, ajudante, sistema...; rodada 4,
 * 18/12/2026): [{ descricao, valor }] com nome, sem repetir, e que não seja
 * de outra pergunta ("Luz" já é Energia; "Água e luz" junta duas) — essas
 * contariam duas vezes.
 */
export function contasExtrasValidas(estado) {
  const lista = Array.isArray(estado?.contasExtras) ? estado.contasExtras : [];
  const vistos = new Set();
  const out = [];
  for (const x of lista) {
    const descricao = String(x?.descricao || '').trim().slice(0, 60);
    const k = normTexto(descricao);
    if (!descricao || !k || vistos.has(k) || categoriaFixa(descricao) !== null || contasDaLinha(descricao).length > 0) continue;
    vistos.add(k);
    out.push({ descricao, valor: dinheiro(x.valor) });
  }
  return out;
}

/** Soma das contas extras (R$/mês). */
export function totalContasExtras(estado) {
  return contasExtrasValidas(estado).reduce((a, x) => a + x.valor, 0);
}

/** DAS do MEI (R$/mês): só para MEI; sem valor, o padrão de contasPadrao. */
function valorDas(estado) {
  if (estado?.mei !== true) return 0;
  return estado.das == null ? DAS_MEI : dinheiro(estado.das);
}

/**
 * Linhas do Financeiro a partir das respostas (tabelas que já existem):
 *   despesasFixas: Seu salário, Aluguel, Energia, Água, Gás, Internet e
 *     celular, MEI (DAS) → despesas_fixas (R$/mês);
 *   despesasVariaveis: Taxa da maquininha, Impostos → despesas_variaveis (fração);
 *   faturamentoMensal → faturamento_mensal (o mesmo valor nos 12 meses);
 *   configuracao: lucro_desejado, margem_seguranca (perdas: as duas partes
 *     combinadas, perdasDoEstado).
 * Taxa da maquininha = a taxa média de Pix e cartão (taxaDoEstado).
 * Valores 0 não viram linha. MEI: o imposto é o DAS fixo; "Impostos" (% da
 * venda) não entra, para não contar duas vezes. Sem lucro: o padrão do app (15%).
 */
export function montarFinanceiro(estado) {
  const e = estado || {};
  const despesasFixas = [];
  const fixa = (chave, v) => { const valor = dinheiro(v); if (valor > 0) despesasFixas.push({ descricao: DESCRICOES_FIXAS[chave], valor }); };
  fixa('salario', e.salario);
  const c = e.contas || {};
  for (const k of CHAVES_CONTAS) fixa(k, c[k]);
  fixa('das', valorDas(e));
  for (const x of contasExtrasValidas(e)) if (x.valor > 0) despesasFixas.push({ descricao: x.descricao, valor: x.valor });

  const despesasVariaveis = [];
  const taxa = taxaDoEstado(e);
  if (taxa > 0) despesasVariaveis.push({ descricao: DESCRICOES_VARIAVEIS.taxaCartao, percentual: taxa });
  const imposto = e.mei === true ? 0 : fracao(e.impostoPerc);
  if (imposto > 0) despesasVariaveis.push({ descricao: DESCRICOES_VARIAVEIS.impostoPerc, percentual: imposto });

  const lucro = fracao(e.lucro);
  return {
    despesasFixas,
    despesasVariaveis,
    faturamentoMensal: dinheiro(e.faturamento),
    configuracao: {
      lucro_desejado: lucro > 0 ? lucro : LUCRO_PADRAO,
      margem_seguranca: perdasDoEstado(e),
    },
  };
}

// ───────────────────── Financeiro que já existe ─────────────────────
//
// Conta que já tem linhas no Financeiro (Preço rápido antigo, Financeiro
// feito à mão): as respostas vêm preenchidas com o que está lá
// (financeiroParaEstado) e a gravação (planejarFinanceiro) nunca apaga nem
// conta duas vezes. As linhas casam por CATEGORIA, não pelo nome exato
// ("Luz" = energia, "Pró-labore" = salário). Várias linhas na mesma categoria
// ("Cartão crédito" + "Cartão débito") valem pela SOMA. Linhas sem categoria
// (salário de funcionária, taxa do iFood, "Água e luz" juntas) entram em
// `outrosFixos` / `outrosVariaveis`: a gravação não mexe nelas e a pilha soma.

export const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// Testes no texto sem acento e sem pontuação (normTexto). Ordem = prioridade.
const RE_CONTA = {
  aluguel: (t) => /aluguel/.test(t) && !/maquin/.test(t),
  energia: (t) => /energia|\bluz\b|eletric/.test(t),
  agua: (t) => /\bagua\b|saneamento/.test(t),
  gas: (t) => /\bgas\b|botij/.test(t),
  internet: (t) => /internet|celular|telefone|wi ?fi/.test(t),
};
const CATEGORIAS_FIXAS = [
  // Só o salário de quem é dona(o). "Salários", "Salário da Maria", "Salário
  // da ajudante" são de outra pessoa: ficam como estão.
  ['salario', (t) => /^salario$|seu salario|meu salario|salario (da|do) (dona|dono|propriet)|pro ?labore|retirada/.test(t)],
  ['aluguel', RE_CONTA.aluguel],
  ['energia', RE_CONTA.energia],
  ['agua', RE_CONTA.agua],
  ['gas', RE_CONTA.gas],
  ['internet', RE_CONTA.internet],
  ['das', (t) => /(^|imposto |guia |pagamento )das\b|\bdas mei\b|\bmei\b|simples nacional/.test(t)],
];
/** "Gastos do mês (estimativa)" do Preço rápido: vai a 0 quando a pessoa responde as contas. */
const ehEstimativaAntiga = (t) => /^gastos do mes estimativa/.test(t);
/** Taxa de plataforma (iFood etc.) NÃO é a maquininha. */
const PLATAFORMA = /ifood|i food|delivery|rappi|aiqfome|\bapp\b|aplicativo|plataforma|99 ?food|uber/;
const CATEGORIAS_VARIAVEIS = [
  ['taxaCartao', (t) => !PLATAFORMA.test(t) && /maquin|cartao|credito|debito|stone|cielo|getnet|pagseguro|mercado ?pago|picpay|sumup|\bton\b|infinite|taxas por venda ajuste depois/.test(t)],
  ['impostoPerc', (t) => /imposto|simples|icms|\biss\b|tribut/.test(t)],
];
const ehPlaceholderTaxa = (t) => /ajuste depois/.test(t);

/** Contas do mês que a linha junta ("Água e luz" → ['energia', 'agua']); [] ou 1 item = não junta. */
export function contasDaLinha(descricao) {
  const t = normTexto(descricao);
  return CHAVES_CONTAS.filter((k) => RE_CONTA[k](t));
}

/** Categoria da despesa fixa: salario|aluguel|energia|agua|gas|internet|das|'estimativa'|null. */
export function categoriaFixa(descricao) {
  const t = normTexto(descricao);
  if (ehEstimativaAntiga(t)) return 'estimativa';
  if (contasDaLinha(descricao).length > 1) return null; // "Água e luz": nenhuma pergunta sozinha
  const c = CATEGORIAS_FIXAS.find(([, f]) => f(t));
  return c ? c[0] : null;
}
/** Categoria da despesa variável: taxaCartao|impostoPerc|null. */
export function categoriaVariavel(descricao) {
  const t = normTexto(descricao);
  const c = CATEGORIAS_VARIAVEIS.find(([, f]) => f(t));
  return c ? c[0] : null;
}

/**
 * Rótulo da fatia "por venda" do resumo do Financeiro. Tour v6 (061/068): no
 * MEI o imposto é só o DAS (contas do mês; montarFinanceiro não grava imposto
 * em %), e "Imposto e taxas da venda R$ 3" parecia imposto contado duas vezes.
 * Sem imposto em % (> 0), a fatia é só maquininha/Pix e o rótulo diz isso.
 */
export function rotuloTaxasDaVenda(despesasVariaveis) {
  const linhas = (despesasVariaveis || []).filter((d) => Number(d?.percentual) > 0);
  if (linhas.length === 0) return 'Imposto e taxas da venda';
  const temImposto = linhas.some((d) => categoriaVariavel(d.descricao) === 'impostoPerc');
  return temImposto ? 'Imposto e taxas da venda' : 'Taxas da maquininha e Pix';
}

/** Linhas por categoria (todas, na ordem do banco) + o resto. */
function classificar(linhas, categoria) {
  const grupos = {};
  const outros = [];
  const estimativas = [];
  for (const l of linhas || []) {
    const c = categoria(l?.descricao);
    if (c === 'estimativa') estimativas.push(l);
    else if (c) (grupos[c] = grupos[c] || []).push(l);
    else outros.push(l);
  }
  return { grupos, outros, estimativas };
}

const mediaMeses = (fat) => {
  const m = (fat || []).filter((f) => (num(f?.valor) || 0) > 0);
  return m.length ? m.reduce((a, f) => a + num(f.valor), 0) / m.length : 0;
};
const umaCfg = (c) => (Array.isArray(c) ? c[0] : c) || null;
const valorDe = (l) => Math.max(0, num(l?.valor) || 0);
const percDe = (l) => Math.max(0, num(l?.percentual) || 0);
/** Soma do grupo (null sem linha). */
const somaGrupo = (g, de) => (g && g.length ? g.reduce((a, l) => a + de(l), 0) : null);

/**
 * Linhas do Financeiro → respostas das Fases 2 a 5, para vir tudo preenchido.
 * @param {{ despesasFixas, despesasVariaveis, faturamentoMensal, configuracao }} rows
 *   linhas cruas das tabelas (configuracao: a lista ou a 1ª linha).
 * @returns {{ salario, contas, mei, das, faturamento, faturamentoVaria,
 *   faturamentoMeses, taxaCartao, impostoPerc, perdas, lucro, outrosFixos,
 *   outrosVariaveis, gastosEstimados, contasCombinadas, linhasCombinadas, duplicados }}
 *   - null = não há linha (a tela pergunta / usa o sugerido);
 *   - contas: null sem nenhuma conta; senão { aluguel, energia, agua, gas,
 *     internet }, null nas que faltam e 0 nas que já estão numa linha que
 *     junta contas ("Água e luz");
 *   - categoria com várias linhas: o valor é a SOMA, e `duplicados[chave]`
 *     lista TODAS as linhas dela: fixas [{ descricao, valor }] (R$),
 *     variáveis [{ descricao, percentual }] (fração);
 *   - mei: true com DAS > 0, senão null. Com MEI, linhas de imposto % vão para
 *     outrosVariaveis (impostoPerc null): a gravação não mexe nelas;
 *   - faturamento: média dos meses > 0; faturamentoVaria: true quando os
 *     meses com valor não são iguais (responder outro valor troca os 12
 *     meses: a tela avisa); faturamentoMeses: [{ mes, valor }] como no banco;
 *   - outrosFixos (R$) / outrosVariaveis (fração): linhas sem pergunta; não
 *     mudam e entram na pilha (deixe no estado);
 *   - contasCombinadas: contas que já estão numa linha junta (['agua',
 *     'energia']); linhasCombinadas: [{ descricao, valor, contas }];
 *   - gastosEstimados: o "Gastos do mês (estimativa)" antigo, que NÃO entra
 *     na pilha porque vai a 0 quando as contas são respondidas.
 */
export function financeiroParaEstado(rows = {}) {
  const fx = classificar(rows.despesasFixas, categoriaFixa);
  const vr = classificar(rows.despesasVariaveis, categoriaVariavel);
  const g = fx.grupos;
  const linhasCombinadas = fx.outros
    .map((l) => ({ descricao: l.descricao, valor: valorDe(l), contas: contasDaLinha(l.descricao) }))
    .filter((l) => l.contas.length > 1);
  const contasCombinadas = CHAVES_CONTAS.filter((k) => linhasCombinadas.some((l) => l.contas.includes(k)));
  const temConta = CHAVES_CONTAS.some((k) => g[k]) || contasCombinadas.length > 0;
  const contas = temConta
    ? Object.fromEntries(CHAVES_CONTAS.map((k) => [k, g[k] ? somaGrupo(g[k], valorDe) : contasCombinadas.includes(k) ? 0 : null]))
    : null;
  const das = somaGrupo(g.das, valorDe);
  const mei = das > 0;
  const impostoSoma = somaGrupo(vr.grupos.impostoPerc, percDe);
  const fat = mediaMeses(rows.faturamentoMensal);
  const cfg = umaCfg(rows.configuracao);
  const lucro = cfg ? num(cfg.lucro_desejado) : null;
  const perdas = cfg ? num(cfg.margem_seguranca) : null;

  const duplicados = {};
  const anotar = (grupos, de, campo) => {
    for (const [k, linhas] of Object.entries(grupos)) {
      if (linhas.length > 1) duplicados[k] = linhas.map((l) => ({ descricao: l.descricao, [campo]: de(l) }));
    }
  };
  anotar(g, valorDe, 'valor');
  anotar(vr.grupos, percDe, 'percentual');
  const mesesComValor = (rows.faturamentoMensal || []).filter((f) => (num(f?.valor) || 0) > 0).map((f) => num(f.valor));
  const faturamentoVaria = mesesComValor.length > 1 && Math.max(...mesesComValor) - Math.min(...mesesComValor) > 1;

  return {
    salario: somaGrupo(g.salario, valorDe),
    contas,
    mei: mei ? true : null,
    das: mei ? das : null,
    faturamento: fat > 0 ? fat : null,
    faturamentoVaria,
    faturamentoMeses: (rows.faturamentoMensal || []).map((f) => ({ mes: f.mes, valor: Math.max(0, num(f.valor) || 0) })),
    taxaCartao: somaGrupo(vr.grupos.taxaCartao, percDe),
    impostoPerc: mei ? null : impostoSoma,
    perdas: perdas != null && perdas >= 0 ? perdas : null,
    lucro: lucro != null && lucro > 0 ? lucro : null,
    outrosFixos: fx.outros.reduce((a, l) => a + valorDe(l), 0),
    // Linhas sem categoria que viram contas da lista (contador, ajudante...):
    // já estão dentro de outrosFixos.
    linhasOutras: fx.outros.filter((l) => contasDaLinha(l.descricao).length === 0).map((l) => ({ descricao: String(l.descricao || '').trim(), valor: valorDe(l) })),
    outrosVariaveis: vr.outros.reduce((a, l) => a + percDe(l), 0) + (mei && impostoSoma ? impostoSoma : 0),
    gastosEstimados: fx.estimativas.reduce((a, l) => a + valorDe(l), 0),
    contasCombinadas,
    linhasCombinadas,
    duplicados,
  };
}

/**
 * O que gravar no Financeiro para as respostas, sem destruir nem duplicar:
 *   - configuracao: lucro e perdas só onde está vazio/0 (a escolha antiga
 *     vale), salvo `sobrescrever` (a pessoa respondeu de novo na tela);
 *   - faturamento_mensal: sem `sobrescrever`, só preenche os meses que faltam
 *     ou estão em 0 (mês com valor nunca muda). Com `sobrescrever` e resposta
 *     diferente da média atual (mais de R$ 1), os 12 meses ficam com a
 *     resposta (a tela avisa "vale para todos os meses"); igual, nada muda;
 *   - despesas_fixas / despesas_variaveis por categoria: total da categoria
 *     diferente da resposta e (`sobrescrever` ou total 0) → a 1ª linha fica
 *     com a resposta e as outras da categoria vão a 0 (não apaga). Sem linha,
 *     insere. Nunca uma 2ª linha da mesma categoria. "Taxas por venda (ajuste
 *     depois)" vira "Taxa da maquininha". Linhas sem categoria não são tocadas;
 *   - MEI: imposto % vai a 0 só se a pessoa respondeu impostoPerc (senão as
 *     linhas ficam, como em financeiroParaEstado);
 *   - "Gastos do mês (estimativa)" antigo vai a 0 quando as contas foram
 *     respondidas (não apaga; não conta duas vezes).
 * Pergunta não respondida (null) não mexe em nada.
 *
 * @param {{ cfgs, fat, fixas, vars }} atuais linhas lidas do banco
 * @returns {{ ops: Array<{ tabela, acao: 'insert'|'update', id?, campos }>,
 *   final: { cfgs, fat, fixas, vars } }} final = como as tabelas ficam (para
 *   conferir o preço ANTES de gravar).
 */
export function planejarFinanceiro(atuais = {}, estado, { sobrescrever = false } = {}) {
  const e = estado || {};
  const fin = montarFinanceiro(e);
  const copia = (l) => (l || []).map((r) => ({ ...r }));
  const final = { cfgs: copia(atuais.cfgs), fat: copia(atuais.fat), fixas: copia(atuais.fixas), vars: copia(atuais.vars) };
  const ops = [];
  const atualizar = (tabela, row, campos) => { ops.push({ tabela, acao: 'update', id: row.id, campos }); Object.assign(row, campos); };
  const inserir = (tabela, lista, campos) => { ops.push({ tabela, acao: 'insert', campos }); lista.push({ id: null, ...campos }); };
  const pode = (atual) => sobrescrever || !((num(atual) || 0) > 0);
  const difere = (a, b, tol) => Math.abs((num(a) || 0) - b) > tol;

  // configuracao
  const cfg = final.cfgs[0];
  if (cfg) {
    const campos = {};
    if (e.lucro != null && pode(cfg.lucro_desejado) && difere(cfg.lucro_desejado, fin.configuracao.lucro_desejado, 1e-9)) campos.lucro_desejado = fin.configuracao.lucro_desejado;
    if (respondeuPerdas(e) && pode(cfg.margem_seguranca) && difere(cfg.margem_seguranca, fin.configuracao.margem_seguranca, 1e-9)) campos.margem_seguranca = fin.configuracao.margem_seguranca;
    if (!((num(cfg.lucro_desejado) || 0) > 0) && campos.lucro_desejado == null) campos.lucro_desejado = fin.configuracao.lucro_desejado;
    if (Object.keys(campos).length) atualizar('configuracao', cfg, campos);
  } else {
    inserir('configuracao', final.cfgs, { ...fin.configuracao });
  }

  // faturamento_mensal
  const resposta = fin.faturamentoMensal;
  if (resposta > 0) {
    const media = mediaMeses(final.fat);
    const todos = sobrescrever && media > 0 && Math.abs(media - resposta) > 1;
    const igual = sobrescrever && media > 0 && !todos;
    if (!igual) {
      const tem = new Set();
      for (const f of final.fat) {
        tem.add(normTexto(f.mes).slice(0, 3));
        const v = num(f.valor) || 0;
        if (todos ? difere(v, resposta, 0.004) : !(v > 0)) atualizar('faturamento_mensal', f, { valor: resposta });
      }
      for (const mes of MESES) {
        if (!tem.has(normTexto(mes))) inserir('faturamento_mensal', final.fat, { mes, valor: resposta });
      }
    }
  }

  // Categoria (fixa ou variável): total ≠ resposta → 1ª linha = resposta, as outras 0.
  const aplicar = (tabela, linhas, campo, alvo, descricaoNova, tol, renomear) => {
    if (alvo === undefined) return;
    if (!linhas || !linhas.length) {
      if (alvo > 0) inserir(tabela, tabela === 'despesas_fixas' ? final.fixas : final.vars, { descricao: descricaoNova, [campo]: alvo });
      return;
    }
    const total = linhas.reduce((a, l) => a + Math.max(0, num(l[campo]) || 0), 0);
    if (!difere(total, alvo, tol) || !pode(total)) return;
    const [primeira, ...resto] = linhas;
    const campos = { [campo]: alvo };
    if (renomear && alvo > 0 && ehPlaceholderTaxa(normTexto(primeira.descricao))) campos.descricao = descricaoNova;
    if (difere(primeira[campo], alvo, tol) || campos.descricao) atualizar(tabela, primeira, campos);
    for (const l of resto) if ((num(l[campo]) || 0) > 0) atualizar(tabela, l, { [campo]: 0 });
  };

  // despesas_fixas
  const fx = classificar(final.fixas, categoriaFixa);
  const alvoFixa = {
    salario: e.salario != null ? dinheiro(e.salario) : undefined,
    das: e.mei === true ? valorDas(e) : e.mei === false ? 0 : undefined,
  };
  for (const k of CHAVES_CONTAS) alvoFixa[k] = e.contas && e.contas[k] != null ? dinheiro(e.contas[k]) : undefined;
  for (const [k] of CATEGORIAS_FIXAS) aplicar('despesas_fixas', fx.grupos[k], 'valor', alvoFixa[k], DESCRICOES_FIXAS[k], 0.004, false);
  // Contas extras: casam pelo nome com as linhas sem categoria (nunca duplica).
  for (const x of contasExtrasValidas(e)) {
    const k = normTexto(x.descricao);
    const linhas = fx.outros.filter((l) => normTexto(l?.descricao) === k);
    aplicar('despesas_fixas', linhas.length ? linhas : null, 'valor', x.valor, x.descricao, 0.004, false);
  }
  if (e.contas != null) {
    for (const row of fx.estimativas) if ((num(row.valor) || 0) > 0) atualizar('despesas_fixas', row, { valor: 0 });
  }

  // despesas_variaveis
  const vr = classificar(final.vars, categoriaVariavel);
  const alvoVar = {
    taxaCartao: respondeuPagamento(e) ? taxaDoEstado(e) : undefined,
    impostoPerc: e.impostoPerc == null ? undefined : e.mei === true ? 0 : fracao(e.impostoPerc),
  };
  for (const [k] of CATEGORIAS_VARIAVEIS) aplicar('despesas_variaveis', vr.grupos[k], 'percentual', alvoVar[k], DESCRICOES_VARIAVEIS[k], 1e-6, true);

  return { ops, final };
}

/** Aviso de bloqueio (percentuais ≥ 100%), o mesmo da pilha. */
export function textoBloqueio(soma) {
  return `Salário, contas, taxas e lucro somam ${pct(soma)} do que você vende por mês. Assim nenhum preço fecha a conta. Aumente as vendas do mês ou diminua o salário, as contas ou o lucro.`;
}

// ───────────────────────── pilha do preço ─────────────────────────

const ROTULOS = {
  ingredientes: 'Ingredientes',
  embalagem: 'Embalagem',
  salario: 'Seu salário',
  contas: 'Contas do mês',
  impostos_taxas: 'Imposto e taxas da venda',
  perdas: 'Perdas',
  lucro: 'Lucro do negócio',
};
/** Ordem da pilha = ordem das fases (de baixo para cima). */
const ORDEM = ['ingredientes', 'embalagem', 'salario', 'contas', 'impostos_taxas', 'perdas', 'lucro'];

function listaNomes(nomes) {
  if (nomes.length <= 1) return nomes[0] || '';
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/**
 * Pilha do preço para o estado atual (respondido até agora).
 *
 * @returns {{
 *   camadas: Array<{ chave, rotulo, valor, pendente, estimado }>,
 *   preco: number,          // R$ por unidade, em centavos (= soma das camadas)
 *   avisos: string[],
 *   bloqueado: boolean,     // percentuais ≥ 100%: nenhum preço fecha a conta
 *   alerta: 'ok'|'atencao'|'bloqueio',
 *   precoExato: number, custo: number, faturamentoUsado: number,
 *   percentuais: { salario, contas, fixas, taxas, lucro, soma, perdas },
 * }}
 *
 * Fase não respondida (campo null): camada `pendente: true`, valor 0, e fica
 * fora do preço parcial. Salário e contas respondidos antes das vendas do mês
 * (Fase 4) usam o faturamento sugerido do ramo e vêm com `estimado: true`.
 * Nada é escondido: com os percentuais em 100% ou mais o preço fica 0,
 * `bloqueado: true` e o aviso diz o que mudar (nunca zera custo fixo em silêncio).
 */
export function pilhaDoPreco(estado) {
  const e = estado || {};
  const padrao = valoresPadrao(e.nicho);
  const cu = custoUnitario(e);
  const temReceita = itensDaReceita(e).some((i) => !i.emb);

  const resp = {
    salario: e.salario != null,
    contas: e.contas != null || e.mei != null || dinheiro(e.outrosFixos) > 0 || totalContasExtras(e) > 0,
    vendas: num(e.faturamento) > 0,
    taxas: respondeuPagamento(e) || e.impostoPerc != null || (num(e.outrosVariaveis) || 0) > 0,
    perdas: respondeuPerdas(e),
    lucro: e.lucro != null,
  };
  // Mesmos números que montarFinanceiro grava.
  const fin = montarFinanceiro(e);
  // Sem arredondar: a média dos meses (financeiroParaEstado) bate com a do banco.
  const faturamentoUsado = resp.vendas ? num(e.faturamento) : padrao.faturamentoSugerido;
  const salario = resp.salario ? dinheiro(e.salario) : 0;
  // Linhas do Financeiro que já existiam e não casam com nenhuma pergunta
  // (financeiroParaEstado): entram na conta igual ao banco.
  const outrosFixos = dinheiro(e.outrosFixos);
  const outrosVariaveis = Math.max(0, num(e.outrosVariaveis) || 0);
  const contas = resp.contas ? totalContas(e) + valorDas(e) + outrosFixos + totalContasExtras(e) : 0;
  const taxas = resp.taxas ? fin.despesasVariaveis.reduce((a, d) => a + d.percentual, 0) + outrosVariaveis : 0;
  const lucro = resp.lucro ? fin.configuracao.lucro_desejado : 0;
  const perdas = resp.perdas ? fin.configuracao.margem_seguranca : 0;

  const salarioPerc = calcDespesasFixasPercentual(salario, faturamentoUsado);
  const contasPerc = calcDespesasFixasPercentual(contas, faturamentoUsado);
  const fixasPerc = calcDespesasFixasPercentual(salario + contas, faturamentoUsado);
  const soma = fixasPerc + taxas + lucro;
  const markup = calcMarkup(fixasPerc, taxas, lucro);
  const bloqueado = !(markup > 0);

  const custo = cu.ingredientes + cu.embalagem;
  const precoExato = bloqueado ? 0 : calcPrecoSugerido(custo, markup, perdas);
  // Teto no centavo (arredondarPrecoSugerido): o mesmo sugerido da ficha do
  // produto e o que salvarPrecoMontado grava; nunca abaixo da meta.
  const preco = arredondarPrecoSugerido(precoExato);

  const valores = {
    ingredientes: cu.ingredientes,
    embalagem: cu.embalagem,
    perdas: custo * perdas,
    salario: bloqueado ? 0 : precoExato * salarioPerc,
    contas: bloqueado ? 0 : precoExato * contasPerc,
    impostos_taxas: bloqueado ? 0 : precoExato * taxas,
    lucro: bloqueado ? 0 : precoExato * lucro,
  };
  const pendente = {
    ingredientes: !temReceita,
    embalagem: !temReceita,
    salario: !resp.salario,
    contas: !resp.contas,
    impostos_taxas: !resp.taxas,
    perdas: !resp.perdas,
    lucro: !resp.lucro,
  };

  // Em centavos, e a sobra do arredondamento vai para a maior camada: a soma
  // das camadas mostradas é sempre igual ao preço mostrado.
  const cents = {};
  for (const k of ORDEM) cents[k] = pendente[k] ? 0 : centavos(valores[k]);
  if (!bloqueado) {
    const sobra = centavos(preco) - ORDEM.reduce((a, k) => a + cents[k], 0);
    if (sobra !== 0) {
      const maior = ORDEM.filter((k) => !pendente[k]).sort((a, b) => cents[b] - cents[a])[0];
      if (maior) cents[maior] += sobra;
    }
  }
  const estimado = !resp.vendas;
  const camadas = ORDEM.map((chave) => ({
    chave,
    rotulo: ROTULOS[chave],
    valor: cents[chave] / 100,
    pendente: pendente[chave],
    estimado: !pendente[chave] && estimado && (chave === 'salario' || chave === 'contas'),
  }));

  const avisos = [];
  let alerta = 'ok';
  if (bloqueado) {
    alerta = 'bloqueio';
    avisos.push(textoBloqueio(soma));
  } else if (soma >= LIMITE_ATENCAO) {
    alerta = 'atencao';
    avisos.push(`Salário, contas, taxas e lucro já levam ${pct(soma)} do que você vende por mês e sobra pouco para os ingredientes, por isso o preço sobe bastante; vale conferir se as vendas do mês estão certas.`);
  }
  if (temReceita && cu.semPreco.length) {
    avisos.push(`Falta o preço de ${listaNomes(cu.semPreco)}. Sem ele, o custo fica menor do que é.`);
  }
  if (cu.incompativeis.length) {
    avisos.push(`Confira a medida de ${listaNomes(cu.incompativeis)}: a receita e a compra estão em medidas diferentes (unidade e peso).`);
  }

  return {
    camadas,
    preco: bloqueado ? 0 : preco,
    avisos,
    bloqueado,
    alerta,
    precoExato,
    custo,
    faturamentoUsado,
    // perdas: fator sobre o custo (configuracao.margem_seguranca), não sobre a venda.
    percentuais: { salario: salarioPerc, contas: contasPerc, fixas: fixasPerc, taxas, lucro, soma, perdas },
  };
}
