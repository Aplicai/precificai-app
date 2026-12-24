/**
 * Regras puras da tela de entrada (EntradaScreen, onboarding v2).
 * Contrato: docs/onboarding/contrato-v2.md. Sem React/RN: testado em
 * __tests__/entradaHelpers.test.mjs.
 *
 * O cálculo do preço é do front 1 (src/utils/onboardingV2.js: pilhaDoPreco,
 * custoUnitario). Aqui ficam só a ordem das telas, a conversão da sugestão
 * de receita (buscarSugestao) para o estado do contrato, os cartões de
 * "Confira os preços" e a leitura do Financeiro para o 2º produto.
 */

import { SALARIO_MINIMO_VIGENTE } from '../../config/financeiro';
import { calcLucroPorVenda } from '../../utils/breakeven';
import { parseMoneyBR, parseDecimalBR } from '../../utils/calculations';
import { normTexto } from '../../utils/montarReceita';
import { combinarPerdas, taxaEfetiva } from '../../utils/onboardingV2';

/**
 * As 3 partes da entrada (rodada de UX de 17/12/2026; antes eram 5 fases).
 * FASES de onboardingV2 tem os mesmos `chave`.
 */
export const FASES_ENTRADA = [
  { chave: 'receita', titulo: 'A receita' },
  { chave: 'custos', titulo: 'Seus custos' },
  { chave: 'vendas', titulo: 'Vendas e lucro' },
];

/** Passo (uma pergunta por tela) → parte. */
const FASE_DO_PASSO = {
  inicio: 'receita',
  pedido: 'receita',
  buscando: 'receita',
  receita: 'receita',
  custo: 'receita',
  rende: 'receita',
  precos: 'receita',
  receitaPronta: 'receita',
  salario: 'custos',
  local: 'custos',
  aluguel: 'custos',
  contas: 'custos',
  mei: 'custos',
  imposto: 'custos',
  faturamento: 'vendas',
  pagamento: 'vendas',
  maquininha: 'vendas',
  perdas: 'vendas',
  lucro: 'vendas',
  resultado: 'vendas',
};

/** Todos os passos da Entrada (falas da Precí: __tests__/preci.test.mjs). */
export const PASSOS_ENTRADA = Object.keys(FASE_DO_PASSO);

/** Fases antigas (5) gravadas no progresso → passo onde retomar. */
const PASSO_DA_FASE_ANTIGA = { salario: 'salario', contas: 'aluguel', vendas: 'faturamento', lucro: 'perdas' };

/** Frase curta quando a parte termina. */
export const FRASE_DA_FASE = {
  receita: 'Parte 1 de 3 feita!',
  custos: 'Parte 2 de 3 feita!',
  vendas: 'Preço completo!',
};

export function faseDoPasso(passo) {
  return FASE_DO_PASSO[passo] || 'receita';
}

/** 1 a 3. */
export function numeroDaFase(chave) {
  const i = FASES_ENTRADA.findIndex((f) => f.chave === chave);
  return i >= 0 ? i + 1 : 1;
}

/**
 * Sequência de telas.
 *   Parte 1: 'inicio' (o que vamos fazer), o produto, a receita (ou 'custo',
 *     quando a pessoa prefere digitar quanto gasta: `semReceita`), quanto
 *     rende, os preços (ingredientes e embalagem) e 'receitaPronta'.
 *   Parte 2: salário, onde produz ('local'), aluguel (pula quando produz em
 *     casa: estado.local === 'casa'), as contas do mês e o imposto ('mei':
 *     MEI → DAS; empresa → % sobre as vendas na mesma tela; sem CNPJ → nada).
 *   Parte 3: vendas do mês, como os clientes pagam (Pix × cartão), quanto a
 *     maquininha cobra ('maquininha': pula quando nada vem no cartão), perdas
 *     e lucro.
 * Modo 'proximo' (2º e 3º produto): só a receita e o resultado.
 */
export function passosDoFluxo(estado, modo) {
  const ui = estado?._ui || {};
  // 22/12/2026: o rendimento fica no topo da tela da receita (receitaComRende);
  // a tela própria 'rende' só para quem digita o custo da receita inteira.
  const receita = ui.semReceita ? ['pedido', 'custo', 'rende', 'precos'] : ['pedido', 'receita', 'precos'];
  if (modo === 'proximo') return [...receita, 'resultado'];
  const custos = ['salario', 'local'];
  if (estado?.local !== 'casa') custos.push('aluguel');
  custos.push('contas', 'mei');
  // Rodada 3 (17/12/2026): a taxa do cartão (e do Pix) numa tela própria.
  // Tudo no Pix (0% no cartão): não tem maquininha para perguntar.
  const vendas = ['faturamento', 'pagamento'];
  if (!(estado?.pagamento && Number(estado.pagamento.cartao) === 0)) vendas.push('maquininha');
  return ['inicio', ...receita, 'receitaPronta', ...custos, ...vendas, 'perdas', 'lucro', 'resultado'];
}

/** Próximo passo depois de `passo` (null = acabou). */
export function proximoPasso(passo, estado, modo) {
  const l = passosDoFluxo(estado, modo);
  if (passo === 'buscando') return l[l.indexOf('pedido') + 1];
  const i = l.indexOf(passo);
  return i >= 0 && i < l.length - 1 ? l[i + 1] : null;
}

/** Passo anterior (null = é o primeiro). 'buscando' volta ao pedido. */
export function passoAnterior(passo, estado, modo) {
  if (passo === 'buscando') return 'pedido';
  const l = passosDoFluxo(estado, modo);
  const i = l.indexOf(passo);
  return i > 0 ? l[i - 1] : null;
}

/** Parte do preço que a resposta da tela mexe ("Seu salário"). */
const PARTE_DO_PASSO = {
  pedido: 'Ingredientes e embalagem', receita: 'Ingredientes e embalagem', custo: 'Ingredientes e embalagem',
  rende: 'Ingredientes e embalagem', precos: 'Ingredientes e embalagem',
  salario: 'Seu salário',
  local: 'Contas do mês', aluguel: 'Contas do mês', contas: 'Contas do mês',
  mei: 'Imposto',
  pagamento: 'Taxas do cartão e do Pix', maquininha: 'Taxas do cartão e do Pix',
  perdas: 'Perdas',
  lucro: 'Lucro do negócio',
};

/**
 * Linha "o que acabou de mudar" da pilha (rodada 3: frases que um leigo
 * entende, sem "entrou/subiu"): "Seu salário: + R$ 0,34 em cada unidade".
 * Vendas do mês dividem o salário e as contas: "Salário e contas divididos
 * pelas vendas: − R$ 0,30 em cada unidade". delta = preço depois − antes;
 * menos de meio centavo: null. → { texto, sinal: 1 | -1 } | null.
 */
export function linhaEntrou(passo, delta, porcao = 'unidade') {
  const d = Math.round((Number(delta) || 0) * 100) / 100;
  if (!(Math.abs(d) >= 0.01)) return null;
  const parte = passo === 'faturamento' ? 'Salário e contas divididos pelas vendas' : PARTE_DO_PASSO[passo];
  if (!parte) return null;
  const cada = String(porcao || '').trim() || 'unidade';
  return { texto: `${parte}: ${d > 0 ? '+' : '−'} ${fmtReais2(Math.abs(d))} em cada ${cada}`, sinal: d > 0 ? 1 : -1 };
}

/** "com <passo>" do selo do topo (A63: cada passo com o seu nome, nada de rótulo repetido). */
const SELO_COM = {
  pedido: 'os ingredientes e a embalagem',
  receita: 'os ingredientes e a embalagem',
  custo: 'os ingredientes e a embalagem',
  rende: 'os ingredientes e a embalagem',
  precos: 'os ingredientes e a embalagem',
  salario: 'o seu salário',
  local: 'o lugar onde você produz',
  aluguel: 'o aluguel',
  contas: 'as contas do mês',
  mei: 'o imposto',
  faturamento: 'as vendas do mês',
  pagamento: 'a forma de pagamento',
  // Tour v6 conf (006): a tela tem a taxa do cartão e a do Pix; "a taxa da maquininha" errava quando a mudança vinha do Pix.
  maquininha: 'as taxas de pagamento',
  perdas: 'as perdas',
  lucro: 'o lucro',
};

/**
 * Selo do topo depois de responder `passo` (rodada 4, #6, A54/A61-A64):
 * "Preço agora R$ 2,03 (+R$ 0,19 com as perdas)". O "+" é quanto ESSE passo
 * somou ao preço: preço do estado atual menos o preço com que a pessoa chegou
 * na tela (`precoAntes`, lido da mesma pilha). Nada acumulado: voltar e
 * responder igual dá "+R$ 0,00" → "igual ao de antes". A diferença entre esse
 * "+" e a parte da "Ver a conta" (salário e contas crescem junto com o preço)
 * é explicada na própria "Ver a conta".
 * pilhaFn = pilhaDoPreco. → { texto, sinal: 1 | -1 | 0, delta } | null.
 */
const PASSOS_DA_RECEITA = new Set(['pedido', 'receita', 'custo', 'rende', 'precos']);

export function seloDoPasso(passo, estado, pilhaFn, precoAntes = 0) {
  let com = SELO_COM[passo];
  // C14b (tour 9): receita sem embalagem não fala de embalagem.
  if (com && PASSOS_DA_RECEITA.has(passo) && !estado?.receita?.embalagem) com = 'os ingredientes';
  // C16b (tour 12): no "Quanto a receita rende?" o que mudou foi o rendimento,
  // não os ingredientes: "−R$ 3,97 com 5 porções".
  if (passo === 'rende') {
    const n = Math.round(Number(estado?.receita?.rende));
    if (n >= 1) {
      const ui = estado?._ui || {};
      const [sing, plur] = Array.isArray(ui.porcao) ? ui.porcao : ['unidade', 'unidades'];
      com = `${n} ${n === 1 ? sing : plur}`;
    }
  }
  // Tour v6 (mobile 036): o rendimento agora fica no topo da tela da receita;
  // mudar o rende dava "−R$ 0,17 com os ingredientes e a embalagem". Depois
  // do 1º preço, nesta tela o que mudou foi a receita (ingrediente ou rende).
  if (passo === 'receita' && com && Number(precoAntes) >= 0.01) com = 'as mudanças na receita';
  if (!com || typeof pilhaFn !== 'function') return null;
  let p = null;
  try { p = pilhaFn(estado); } catch (_) { return null; }
  if (!p || p.bloqueado) return null;
  const agora = Math.round((Number(p.preco) || 0) * 100) / 100;
  if (!(agora >= 0.01)) return null;
  const antes = Math.round((Number(precoAntes) || 0) * 100) / 100;
  const delta = Math.round((agora - antes) * 100) / 100;
  if (Math.abs(delta) < 0.01) {
    return { texto: `Preço agora ${fmtReais2(agora)}, igual ao de antes`, sinal: 0, delta: 0 };
  }
  const sinal = delta > 0 ? 1 : -1;
  // Tour 8 (A07): 1º selo (nada antes): "+R$ 0,68" repetia o próprio preço.
  if (!(antes >= 0.01) && sinal > 0) {
    return { texto: `Preço agora ${fmtReais2(agora)}, só com ${com}`, sinal, delta };
  }
  // Tour 8 (A33/A48b): "+R$ 0,59 com as vendas do mês" parecia dizer que
  // vender aumenta o preço. Até aqui o salário e as contas eram divididos por
  // uma venda estimada do ramo; a resposta troca a estimativa pela venda de
  // verdade, e o selo diz o que mudou: a parte das contas em cada unidade.
  // Tour 10 (A21): "+R$ 0,59: com essas vendas" soava robótico.
  if (passo === 'faturamento') {
    const parte = sinal > 0 ? 'cada unidade paga uma parte maior do salário e das contas' : 'cada unidade paga uma parte menor do salário e das contas';
    return { texto: `Preço agora ${fmtReais2(agora)} (${sinal > 0 ? '+' : '−'}${fmtReais2(Math.abs(delta))} porque, com essas vendas, ${parte})`, sinal, delta };
  }
  return { texto: `Preço agora ${fmtReais2(agora)} (${sinal > 0 ? '+' : '−'}${fmtReais2(Math.abs(delta))} com ${com})`, sinal, delta };
}

/**
 * Tour 16 (rodada 17): faixa "Preço agora" da tela, sempre a partir do que
 * está na tela agora (não de uma faixa guardada). Antes, voltar com ‹ para uma
 * tela (ex.: preço do 3º ingrediente) só mostrava a faixa se a guardada
 * batesse com o preço; senão ela sumia.
 *  - o preço mudou nesta tela: "Preço agora R$ X (+R$ Y com <esta tela>)";
 *  - a faixa de quando chegou ainda bate com o preço: ela;
 *  - senão, com preço: "Preço agora R$ X" (sem o quanto somou).
 * → { id, texto, sinal, preco } | null.
 */
export function faixaPrecoAgora({ entrou = null, passo, estado, pilha, precoTela = 0, pilhaFn, vazio = false } = {}) {
  if (vazio || !pilha || pilha.bloqueado) return null;
  const precoVivo = Number(pilha.preco) || 0;
  if (!(precoVivo >= 0.01)) return null;
  const antes = Number(precoTela) || 0;
  if (antes > 0 && Math.abs(precoVivo - antes) >= 0.005) {
    // Tour v6 (075/077/079): o selo sai da MESMA pilha do cartão do topo (com
    // a prévia do que está sendo digitado). Refazer a conta com `estado`
    // (ainda sem a prévia) dava "Preço agora R$ 36,14, igual ao de antes" com
    // R$ 36,49 no topo. `pilhaFn` fica só como garantia de que há conta.
    const l = typeof pilhaFn === 'function' ? seloDoPasso(passo, estado, () => pilha, antes) : null;
    if (l) return { id: `vivo-${passo}`, texto: l.texto, sinal: l.sinal, preco: precoVivo };
  } else if (entrou && entrou.texto && !(entrou.preco != null && Math.abs(precoVivo - Number(entrou.preco)) >= 0.005)) {
    return entrou;
  }
  return { id: `preco-${passo}`, texto: `Preço agora ${fmtReais2(Math.round(precoVivo * 100) / 100)}`, sinal: 0, preco: precoVivo };
}

// ── "Quanto cada passo somou" (rodada 5, #6) ───────────────────────────
// O selo do topo diz "+R$ X com <passo>": X = preço depois − preço antes de
// responder aquele passo (mesma pilhaDoPreco). Os mesmos X ficam guardados
// por passo (somados, se a pessoa volta e muda) e aparecem na "Ver a conta",
// então o selo e a conta mostram os mesmos números.

/** Grupo de cada passo na lista "quanto cada passo somou" (os da receita viram um só). */
const GRUPO_SOMA = {
  pedido: 'receita', receita: 'receita', custo: 'receita', rende: 'receita', precos: 'receita', receitaPronta: 'receita',
  salario: 'salario', local: 'contas', aluguel: 'contas', contas: 'contas', mei: 'mei',
  faturamento: 'faturamento', pagamento: 'pagamento', maquininha: 'pagamento', perdas: 'perdas', lucro: 'lucro',
};
const ROTULO_SOMA = {
  receita: 'Ingredientes e embalagem',
  salario: 'Seu salário',
  contas: 'Contas do mês',
  mei: 'Imposto',
  // A48b: é o ajuste da estimativa de vendas para a venda real, não "vender soma".
  faturamento: 'Salário e contas pelas suas vendas',
  pagamento: 'Cartão e Pix',
  perdas: 'Perdas',
  // Tour v7 Android (025): "Lucro +R$ 6,96" aqui x "Lucro do negócio R$ 2,89"
  // na composição. Aqui é quanto o PREÇO subiu ao escolher o lucro (as taxas,
  // o imposto e a parte do salário e das contas sobem junto); o rótulo diz.
  lucro: 'Lucro (e o que sobe junto)',
};
const ORDEM_SOMA = ['receita', 'salario', 'contas', 'mei', 'faturamento', 'pagamento', 'perdas', 'lucro'];

/** Diferença de preço em centavos (null = sem preço de um dos lados). */
export function deltaDoPasso(precoAntes, precoDepois) {
  const a = Math.round((Number(precoAntes) || 0) * 100);
  const d = Math.round((Number(precoDepois) || 0) * 100);
  return (d - a) / 100;
}

/** somas = { grupo: R$ } → nova cópia com `delta` somado ao grupo do `passo`. */
export function somarPasso(somas, passo, delta) {
  const g = GRUPO_SOMA[passo];
  const out = { ...(somas && typeof somas === 'object' ? somas : {}) };
  const d = Math.round((Number(delta) || 0) * 100);
  if (!g || !d) return out;
  out[g] = Math.round((Number(out[g]) || 0) * 100 + d) / 100;
  return out;
}

/**
 * Tour 17 (rodada 18): soma por TELA (não por grupo), para o selo da volta.
 * somasPasso = { passo: R$ } → cópia com `delta` somado ao `passo`.
 */
export function somarNoPasso(somasPasso, passo, delta) {
  const out = { ...(somasPasso && typeof somasPasso === 'object' ? somasPasso : {}) };
  const d = Math.round((Number(delta) || 0) * 100);
  if (!passo || !d) return out;
  out[passo] = Math.round((Number(out[passo]) || 0) * 100 + d) / 100;
  return out;
}

/**
 * Preço "antes" do selo de uma tela: o da chegada menos o que ela já tinha
 * somado nas visitas anteriores. Assim, ao voltar e mudar a maquininha, o
 * selo diz +R$ 0,10 (o total dela, que é o que a conta mostra), não +R$ 0,02.
 */
export function precoAntesDoPasso(precoTela, jaSomou) {
  const t = Math.round((Number(precoTela) || 0) * 100);
  const j = Math.round((Number(jaSomou) || 0) * 100);
  return (t - j) / 100;
}

/**
 * Linhas da "Ver a conta": [{ chave, rotulo, valor }]. A 1ª (ingredientes e
 * embalagem) é o preço menos o que os outros passos somaram, então a lista
 * sempre fecha no preço. Passos que não mudaram nada ficam de fora.
 * null quando só há a receita (nada para comparar).
 */
export function linhasQuantoSomou(somas, preco) {
  const sm = somas && typeof somas === 'object' ? somas : {};
  const total = Math.round((Number(preco) || 0) * 100);
  if (!(total > 0)) return null;
  const outros = ORDEM_SOMA.slice(1)
    .map((g) => ({ chave: g, rotulo: ROTULO_SOMA[g], centavos: Math.round((Number(sm[g]) || 0) * 100) }))
    .filter((l) => l.centavos !== 0);
  if (!outros.length) return null;
  const base = total - outros.reduce((a, l) => a + l.centavos, 0);
  return [{ chave: 'receita', rotulo: ROTULO_SOMA.receita, centavos: base }, ...outros]
    .map(({ chave, rotulo, centavos }) => ({ chave, rotulo, valor: centavos / 100 }));
}

/**
 * Aviso do preço muito acima do custo (rodada 4, #1): preço maior que 6× o
 * custo dos ingredientes e embalagem. → texto | null.
 */
// Tour 7 (A49): com 20% de lucro o preço passava de 6× o custo só por pouco
// (R$ 4,24 para R$ 0,68 de ingredientes) e o aviso aparecia sem o preço estar
// realmente alto. Agora só avisa quando, além dos 6×, salário + contas +
// taxas + lucro passam de 85% do preço (sobra menos de 15% para ingredientes).
const LIMIAR_PRECO_ALTO = 0.85;
const LUCRO_COMUM = 0.15;

export function avisoPrecoAlto(pilha) {
  const custo = Number(pilha?.custo) || 0;
  const preco = Number(pilha?.preco) || 0;
  const pcs = pilha?.percentuais || {};
  const fixas = Number(pcs.fixas) || 0;
  const lucro = Math.max(0, Number(pcs.lucro) || 0);
  const temSoma = Number(pcs.soma) > 0;
  const soma = temSoma ? Number(pcs.soma) : 0;
  if (!(custo > 0) || !(preco > custo * 6) || !(fixas > 0 || lucro > 0)) return null;
  if (temSoma && soma < LIMIAR_PRECO_ALTO) return null;
  const pc = Math.round(fixas * 100);
  // O lucro escolhido é o que estoura: com o lucro comum (15%) não estouraria.
  if (temSoma && lucro > LUCRO_COMUM && soma - lucro + LUCRO_COMUM < LIMIAR_PRECO_ALTO) {
    const pl = Math.round(lucro * 100);
    return `Seu salário e as contas do mês levam ${pc}% de cada venda e o lucro de ${pl}% leva mais ${pl}%. Sobra pouco do preço para os ingredientes, por isso ele ficou bem acima do que você gasta com eles. Escolhendo um lucro menor, o preço baixa.`;
  }
  return `Seu salário e as contas do mês levam ${pc}% de cada venda, por isso o preço ficou bem acima do que você gasta com ingredientes. Vendendo mais unidades por mês, essa parte se divide mais e o preço baixa.`;
}

/** "Brigadeiro" + { valor: 25, unidade: 'g' } → "Brigadeiro 25 g" (o tamanho que a pessoa digitou fica no nome). */
export function nomeComTamanho(produto, porcao) {
  const nome = String(produto || '').trim();
  const v = Number(porcao?.valor);
  const un = porcao?.unidade;
  if (!nome || !(v > 0) || !['g', 'ml'].includes(un)) return nome;
  const tam = un === 'g' && v >= 1000 ? `${String(v / 1000).replace('.', ',')} kg`
    : un === 'ml' && v >= 1000 ? `${String(v / 1000).replace('.', ',')} L`
      : `${String(v).replace('.', ',')} ${un === 'ml' ? 'ml' : 'g'}`;
  if (normTexto(nome).includes(normTexto(tam))) return nome;
  return `${nome} ${tam}`;
}

/** Só o texto de linhaEntrou (null quando não muda nada). */
export function textoEntrou(passo, delta, porcao) {
  const l = linhaEntrou(passo, delta, porcao);
  return l ? l.texto : null;
}

// ── Receita ─────────────────────────────────────────────────────────────

const UN_COMPRA = { g: 'kg', ml: 'L', un: 'un' };

/**
 * Item da sugestão (montarSugestao: preco por kg / L / un, null = a base não
 * conhece) → ingrediente do contrato. `medio` guarda o preço sugerido para o
 * aviso de valor fora da média.
 */
export function itemDaSugestao(it) {
  const un = it?.un === 'ml' || it?.un === 'un' ? it.un : 'g';
  const preco = Number(it?.preco) > 0 ? Math.round(Number(it.preco) * 100) / 100 : null;
  return {
    nome: String(it?.nome || '').trim(),
    quantidade: Number(it?.q) > 0 ? Number(it.q) : 0,
    unidade: un,
    precoCompra: preco,
    qtdCompra: 1,
    unidadeCompra: UN_COMPRA[un],
    fonte: it?.contaId ? 'usuario' : 'mercado',
    medio: preco,
    contaId: it?.contaId || null,
    contaTabela: it?.contaTabela || null,
  };
}

/** Embalagem da sugestão (1 por porção) → { nome, preco por unidade, quantidade: 1 }. */
export function embalagemDaSugestao(it) {
  if (!it || !it.nome) return null;
  const preco = Number(it.preco) > 0 ? Math.round(Number(it.preco) * 100) / 100 : null;
  return { nome: String(it.nome).trim(), preco, quantidade: 1, medio: preco, contaId: it.contaId || null, contaTabela: it.contaTabela || null };
}

/** Sugestão inteira → { ingredientes, embalagem }. */
export function receitaDaSugestao(s) {
  const itens = Array.isArray(s?.itens) ? s.itens : [];
  const emb = itens.find((i) => i && i.emb);
  return {
    ingredientes: itens.filter((i) => i && !i.emb && i.nome).map(itemDaSugestao),
    embalagem: embalagemDaSugestao(emb),
  };
}

// ── Prato de dividir (tábua, porção, pizza/bolo inteiro) ─────────────────
// A IA lê "Tchó Tchó — tábua, serve 4" como uma receita que rende 4 porções e
// o preço sai por porção, mas o restaurante vende a tábua inteira. Quando o
// nome/descrição indica um prato servido inteiro para dividir, a Entrada
// pergunta "Inteiro ou por porção?" (aplicarComoVende).

// Pedaço/porção individual de algo que normalmente se divide: não pergunta.
const RE_INDIVIDUAL = /\b(fatia|fatias|pedaco|pedacos|individual|mini|pote|cupcake|marmita|marmitex)\b/;
const RE_DIVIDIR = [
  /\btabuas?\b/,
  /\bporcao\b/,
  /\bserve (ate |de )?\d+/,
  /\b(para|pra|p) (ate )?\d+ (a \d+ )?pessoas\b/,
  /\b\d+ (a \d+ )?pessoas\b/,
  /\bcombo (de )?(mesa|familia|casal|galera)\b/,
  /\b(familia|compartilhar|barca|travessa|balde)\b/,
  // Tour 9 (C15): "o prato de dividir que mais vende" (dica do cardápio).
  /\b(de|para|pra) dividir\b/,
  /\bpizzas?\b/,
  /\b(bolo|torta|quiche|cuca|pudim)s? .*\binteir[oa]s?\b/,
  /\binteir[oa]s? .*\b(bolo|torta|quiche|cuca|pudim)\b/,
  /\bbolo\b.*\b\d+ ?(kg|quilos?)\b/,
];

/**
 * O item parece um prato servido inteiro para dividir (tábua, porção,
 * "serve 4", "para 2 pessoas", combo de mesa, pizza, bolo/torta inteiro)?
 * Fatia, pedaço, mini, pote e porção individual ficam de fora.
 */
export function pratoDeDividir(nome, descricao) {
  const nomeN = normTexto(nome);
  const descN = normTexto(descricao);
  if (!nomeN) return false;
  // "Bolo de 2 kg" com a descrição contando o tamanho: olha nome + descrição juntos.
  const tudo = `${nomeN} ${descN}`.trim();
  if (RE_INDIVIDUAL.test(nomeN)) return false;
  return RE_DIVIDIR.some((re) => re.test(tudo));
}

/**
 * Pergunta "inteiro ou por porção?" sempre que for prato de dividir — também
 * quando a IA já devolveu rende 1 (tour 9, C15: Tchó Tchó do cardápio ia direto
 * para "1 porção de 1450 g"). Rendimento inválido (não número) não pergunta.
 */
export function perguntarComoVende({ nome, descricao, rende } = {}) {
  return Number(rende) >= 1 && pratoDeDividir(nome, descricao);
}

/** "serve 4", "para 2 pessoas", "4 a 6 pessoas" → 4 / 2 / 4 (menor número). null sem número. */
export function pessoasQueServe(texto) {
  const t = normTexto(texto);
  if (!t) return null;
  const m = t.match(/\bserve (?:ate |de )?(\d+)/) || t.match(/\b(\d+) (?:a \d+ )?pessoas\b/);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n >= 2 && n <= 50 ? n : null;
}

/**
 * Resposta da pergunta: 'inteiro' → a receita rende 1 unidade (o preço é do
 * prato inteiro; o rendimento fica marcado como da pessoa para o tamanho não
 * o recalcular); 'porcao' → mantém o rendimento da IA. Não altera `estado`.
 */
export function aplicarComoVende(estado, escolha, { descricao = null, porcoes = null } = {}) {
  const e = estado || {};
  const ui = e._ui || {};
  // Tour 10 (C14/C16): por porção, o número que a pessoa respondeu em
  // "Quantas porções saem?" vale por cima do rendimento da IA.
  const nPorcoes = Math.round(Number(porcoes));
  if (escolha === 'porcao' && nPorcoes >= 2) {
    return {
      ...e,
      receita: { ...(e.receita || {}), rende: Math.min(nPorcoes, 1000) },
      _ui: { ...ui, porcao: ['porção', 'porções'], rendeManual: true, vendeInteiro: false },
    };
  }
  // Por porção com a IA rendendo 1 (prato inteiro): usa o "serve N" da descrição.
  if (escolha !== 'inteiro' && !(Number(e?.receita?.rende) > 1)) {
    const n = pessoasQueServe(`${descricao || ''} ${e?.pedido || ''} ${e?.produto || ''}`);
    if (n) {
      return {
        ...e,
        receita: { ...(e.receita || {}), rende: n },
        _ui: { ...ui, porcao: ['porção', 'porções'], rendeManual: false, vendeInteiro: false },
      };
    }
    return { ...e, _ui: { ...ui, porcao: ['porção', 'porções'], vendeInteiro: false } };
  }
  if (escolha === 'inteiro') {
    return {
      ...e,
      receita: { ...(e.receita || {}), rende: 1 },
      _ui: { ...ui, porcao: ['unidade', 'unidades'], rendeManual: true, vendeInteiro: true },
    };
  }
  return { ...e, _ui: { ...ui, vendeInteiro: false } };
}

/**
 * Tour 10 (C14/C16): quantas porções o "Por porção" já sabe sem perguntar —
 * o rendimento da IA (> 1) ou o "serve N" da descrição. null = perguntar
 * "Quantas porções saem?".
 */
export function porcoesConhecidas(estado, descricao = null) {
  const e = estado || {};
  const r = Math.round(Number(e?.receita?.rende));
  if (r > 1) return r;
  return pessoasQueServe(`${descricao || ''} ${e?.pedido || ''} ${e?.produto || ''}`);
}

/** Ingrediente único "custo da receita" (a pessoa digitou quanto gasta). */
export function ingredienteDeCusto(produto, custo) {
  const nome = `Receita de ${String(produto || 'produto').trim().toLowerCase()} (custo)`;
  return { nome, quantidade: 1, unidade: 'un', precoCompra: Number(custo) > 0 ? Number(custo) : null, qtdCompra: 1, unidadeCompra: 'un', fonte: 'usuario', medio: null, contaId: null, contaTabela: null };
}

const FATOR = { kg: 1000, g: 1, L: 1000, l: 1000, ml: 1, un: 1 };

/** R$ por g, ml ou un (unidade da receita). null sem preço. */
export function precoPorBase(ing) {
  const p = Number(ing?.precoCompra);
  const q = Number(ing?.qtdCompra) > 0 ? Number(ing.qtdCompra) : 1;
  const f = FATOR[ing?.unidadeCompra] || 1;
  if (!(p > 0)) return null;
  return p / (q * f);
}

/** R$ por kg, L ou un: o número que a pessoa vê e compara com a média. */
export function precoPorKg(ing) {
  const b = precoPorBase(ing);
  if (b == null) return null;
  return ing?.unidade === 'un' ? b : b * 1000;
}

/** Custo do ingrediente na receita inteira (R$). Sem preço = 0. */
export function custoIngrediente(ing) {
  const b = precoPorBase(ing);
  const q = Number(ing?.quantidade);
  return b != null && q > 0 ? b * q : 0;
}

/**
 * Cartões de "Confira os preços": os 3 ingredientes que mais impactam, depois
 * os que estão sem preço (até 3, para nada ficar de fora em silêncio), depois
 * a embalagem. Cada cartão: { tipo: 'ingrediente', indice } | { tipo: 'embalagem' }.
 */
export function cartoesDePreco(receita) {
  const ings = Array.isArray(receita?.ingredientes) ? receita.ingredientes : [];
  const comCusto = ings
    .map((ing, indice) => ({ indice, custo: custoIngrediente(ing) }))
    .filter((x) => x.custo > 0)
    .sort((a, b) => b.custo - a.custo)
    .slice(0, 3);
  const semPreco = ings
    .map((ing, indice) => ({ indice, ing }))
    .filter((x) => !(Number(x.ing.precoCompra) > 0) && Number(x.ing.quantidade) > 0)
    .slice(0, 3);
  const cartoes = [...comCusto, ...semPreco].map((x) => ({ tipo: 'ingrediente', indice: x.indice }));
  if (receita?.embalagem) cartoes.push({ tipo: 'embalagem' });
  return cartoes;
}

/** Fatia (0 a 1) do custo da receita que o ingrediente representa. */
export function pesoNoCusto(receita, indice) {
  const ings = Array.isArray(receita?.ingredientes) ? receita.ingredientes : [];
  const total = ings.reduce((a, i) => a + custoIngrediente(i), 0);
  return total > 0 ? custoIngrediente(ings[indice]) / total : 0;
}

/** Valor digitado muito longe da média (mais de 3x ou menos de 1/3). */
export function foraDaMedia(valor, medio) {
  const v = Number(valor);
  const m = Number(medio);
  if (!(v > 0) || !(m > 0)) return false;
  return v > m * 3 || v < m / 3;
}

/**
 * Tour 19 (rodada 20): "1500" para a farofa virou R$ 1.500 o kg sem aviso
 * (porção de R$ 105,88). Preço por kg/L bem acima do normal pede confirmação
 * antes de seguir: mais de 10× o preço médio do mercado (o da IA/biblioteca),
 * ou, sem média, mais de R$ 500 o kg/L. Por unidade (ovo, pão) só vale a
 * média. → texto da pergunta ("R$ 1.500,00 o kg? Confere?") ou null.
 */
export const LIMITE_PRECO_KG = 500;
export const VEZES_ACIMA_DA_MEDIA = 10;

export function confirmarPrecoAlto({ porKg, unidade, medio } = {}) {
  const v = Number(porKg);
  if (!(v > 0) || !Number.isFinite(v)) return null;
  const m = Number(medio);
  const porUnidade = unidade === 'un';
  const alto = m > 0 ? v > m * VEZES_ACIMA_DA_MEDIA : (!porUnidade && v > LIMITE_PRECO_KG);
  if (!alto) return null;
  const rotulo = porUnidade ? 'a unidade' : unidade === 'ml' ? 'o litro' : 'o kg';
  return `${fmtReais2(v)} ${rotulo}? Confere?`;
}

/**
 * Tour 20 (rodada 21): o exemplo do campo ("se 500 g custam R$ 750,00…")
 * saía de um preço implausível ainda não conferido. Só usa o preço atual se
 * ele é plausível ou foi confirmado; senão a média do mercado (ou nada →
 * o exemplo usa o valor genérico).
 */
export function precoParaExemplo({ precoAtual, unidade, medio, conferido = false } = {}) {
  const v = Number(precoAtual);
  if (!(v > 0)) return null;
  if (conferido || !confirmarPrecoAlto({ porKg: v, unidade, medio })) return v;
  const m = Number(medio);
  return m > 0 ? m : null;
}

/** Peso (g ou ml) de cada porção, quando a receita é toda em g/ml. */
export function pesoDaPorcao(receita, rende) {
  const ings = Array.isArray(receita?.ingredientes) ? receita.ingredientes : [];
  const r = Math.round(Number(rende) || 0);
  if (!ings.length || !(r > 0) || ings.some((i) => i.unidade === 'un')) return null;
  const total = ings.reduce((a, i) => a + (Number(i.quantidade) || 0), 0);
  const un = ings.every((i) => i.unidade === 'ml') ? 'ml' : 'g';
  return total > 0 ? { valor: Math.round(total / r), unidade: un } : null;
}

/**
 * Rendimento pelo tamanho do pedido ("Brigadeiro de 25 g"): peso da receita
 * inteira ÷ tamanho de cada porção. Só quando a receita é toda em g ou ml, na
 * mesma unidade do tamanho. null quando não dá para calcular.
 */
export function rendePeloTamanho(receita, porcaoPedido) {
  const ings = Array.isArray(receita?.ingredientes) ? receita.ingredientes : [];
  const v = Number(porcaoPedido?.valor);
  const un = porcaoPedido?.unidade;
  if (!ings.length || !(v > 0) || !['g', 'ml'].includes(un) || ings.some((i) => i.unidade === 'un')) return null;
  const total = ings.reduce((a, i) => a + (Number(i.quantidade) || 0), 0);
  const unReceita = ings.every((i) => i.unidade === 'ml') ? 'ml' : 'g';
  if (!(total > 0) || unReceita !== un) return null;
  return Math.min(1000, Math.max(1, Math.round(total / v)));
}

// ── Opções ──────────────────────────────────────────────────────────────

/**
 * Normaliza as opções de valoresPadrao (número ou { valor, rotulo }).
 * fracao: percentuais viram fração (15 → 0,15). Vazio ou inválido: fallback.
 */
export function normOpcoes(lista, fallback, { fracao = false } = {}) {
  const fonte = Array.isArray(lista) && lista.length ? lista : fallback;
  const out = [];
  for (const o of fonte || []) {
    const bruto = typeof o === 'object' && o !== null ? (o.valor ?? o.value) : o;
    let valor = Number(bruto);
    if (!Number.isFinite(valor) || valor < 0) continue;
    if (fracao && valor > 1) valor /= 100;
    const rotulo = typeof o === 'object' && o !== null ? (o.rotulo || o.label || null) : null;
    if (!out.some((x) => Math.abs(x.valor - valor) < 1e-9)) out.push({ valor, rotulo });
  }
  return out.length ? out : (fallback || []).map((v) => ({ valor: fracao && v > 1 ? v / 100 : v, rotulo: null }));
}

/** Percentual como fração (6 → 0,06; 0,06 fica). */
export function comoFracao(v, padrao) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return padrao;
  return n > 1 ? n / 100 : n;
}

/** Do config (atualizado todo ano; teste __tests__/salarioMinimoAno.test.mjs). */
export const SALARIO_MINIMO = SALARIO_MINIMO_VIGENTE;

export const PADROES = {
  salarioOpcoes: [1000, SALARIO_MINIMO, 2000, 3000],
  contas: { aluguel: 0, energia: 120, agua: 50, gas: 60, internet: 80 },
  das: 82,
  faturamentoOpcoes: [2000, 4000, 6000, 10000, 15000],
  taxaCartao: 0.035,
  impostoSimples: 0.06,
  perdasOpcoes: [0, 0.05, 0.1],
  lucroOpcoes: [0.1, 0.15, 0.2, 0.3],
};

/** Contas da Fase 3 (aluguel numa tela; as outras 4 juntas na tela seguinte). */
export const CONTAS = [
  { chave: 'aluguel', titulo: 'Aluguel do espaço', pergunta: 'Você paga aluguel do espaço?', dica: 'Se trabalha em casa e não paga aluguel à parte, toque em “Não pago aluguel”.', icone: 'home' },
  { chave: 'energia', titulo: 'Energia', pergunta: 'Quanto da conta de luz é do negócio?', dica: 'Forno, geladeira e freezer gastam. Uma parte da conta já serve.', icone: 'zap' },
  { chave: 'agua', titulo: 'Água', pergunta: 'E da conta de água?', dica: 'Só a parte que vai para a produção e a limpeza.', icone: 'droplet' },
  { chave: 'gas', titulo: 'Gás', pergunta: 'Quanto gasta de gás por mês?', dica: 'Botijão ou encanado, só o que usa para produzir.', icone: 'thermometer' },
  { chave: 'internet', titulo: 'Internet e celular', pergunta: 'E a internet e o celular do negócio?', dica: 'O plano que você usa para atender e vender.', icone: 'smartphone' },
];

/** Aluguel: pergunta própria (sim ou não). */
export const CONTA_ALUGUEL = CONTAS[0];
/** Luz, água, gás e internet: uma tela só, com os valores já preenchidos. */
export const CONTAS_DO_MES = CONTAS.filter((c) => c.chave !== 'aluguel');

/**
 * Valor que já vem no campo da conta: dentro de uma linha junta do
 * Financeiro ("Água e luz") = 0 (já está paga lá); valor que a conta já tem;
 * senão o valor comum do ramo.
 */
export function valorSugeridoConta(chave, padroesContas, atual) {
  if (contaCombinada(atual, chave)) return 0;
  const seu = atual?.contas?.[chave];
  if (seu != null && Number.isFinite(Number(seu))) return Math.max(0, Number(seu));
  return Math.max(0, Number(padroesContas?.[chave]) || 0);
}

/** Contas com luz, água, gás e internet preenchidas (o que a pessoa já mexeu fica). */
export function contasPreenchidas(contas, padroesContas, atual) {
  const out = { ...(contas || {}) };
  for (const c of CONTAS_DO_MES) {
    if (out[c.chave] == null || !Number.isFinite(Number(out[c.chave]))) out[c.chave] = valorSugeridoConta(c.chave, padroesContas, atual);
  }
  return out;
}

/** As 5 contas como vão para o cálculo: número >= 0 em cada uma (vazio = não tem). */
export function contasParaGravar(contas) {
  const c = contas || {};
  const out = {};
  for (const k of ['aluguel', 'energia', 'agua', 'gas', 'internet']) out[k] = Math.max(0, Number(c[k]) || 0);
  return out;
}

/**
 * Contas fixas comuns de um negócio de alimentação, além de luz, água, gás e
 * internet (rodada 4, A46): vêm zeradas e a pessoa preenche só as que tem.
 * O DAS do MEI fica na pergunta do imposto. Nomes sem categoria no Financeiro
 * (onboardingV2.contasExtrasValidas).
 */
export const CONTAS_SUGERIDAS = [
  { descricao: 'Contador', dica: 'Mensalidade do escritório de contabilidade' },
  // A30: custo TOTAL de quem trabalha com você, não só o salário.
  // A25b: dica curta (cabia cortada) e sem o "(s)".
  { descricao: 'Funcionários', dica: 'Custo total no mês: salário, INSS, FGTS e encargos', antes: ['Funcionário ou ajudante', 'Funcionário(s)'] },
  { descricao: 'Sistema ou aplicativo', dica: 'Cardápio online, app de pedidos, emissor de nota' },
  { descricao: 'Marketing e Instagram', dica: 'Anúncio, impulsionamento, quem cuida das redes' },
  { descricao: 'Manutenção de equipamentos', dica: 'Conserto do forno, da geladeira e de outros aparelhos' },
  { descricao: 'Transporte e combustível', dica: 'Gasolina das entregas e das compras do mês' },
  { descricao: 'Produtos de limpeza', dica: 'Detergente, álcool, pano, luva' },
];

/**
 * Lista da tela: as sugeridas (com o valor que já tinham) + as que a pessoa
 * colocou. [{ descricao, valor, sugerida }].
 */
export function extrasPreenchidos(extras, sugeridas = CONTAS_SUGERIDAS) {
  const lista = (Array.isArray(extras) ? extras : []).filter((x) => x && String(x.descricao || '').trim());
  const val = (x) => Math.max(0, Number(x?.valor) || 0);
  // Nome antigo da mesma conta ("Funcionário ou ajudante") cai na sugerida de hoje.
  const nomes = (s) => [s.descricao, ...(Array.isArray(s.antes) ? s.antes : [])].map(normTexto);
  const daSugerida = (x) => sugeridas.find((s) => nomes(s).includes(normTexto(x.descricao)));
  const out = sugeridas.map((s) => {
    const achou = lista.filter((x) => nomes(s).includes(normTexto(x.descricao)));
    return { descricao: s.descricao, valor: achou.reduce((a, x) => a + val(x), 0), sugerida: true };
  });
  for (const x of lista) {
    const sug = daSugerida(x);
    const ja = sug ? out.find((o) => o.sugerida && o.descricao === sug.descricao) : out.find((o) => normTexto(o.descricao) === normTexto(x.descricao));
    if (ja) { if (!ja.sugerida) ja.valor += val(x); continue; }
    out.push({ descricao: String(x.descricao).trim(), valor: val(x), sugerida: false });
  }
  return out;
}

/** Soma das contas extras (R$ por mês). */
export function totalExtras(extras) {
  return (Array.isArray(extras) ? extras : []).reduce((a, x) => a + Math.max(0, Number(x?.valor) || 0), 0);
}

/** Soma das contas (R$ por mês). */
export function totalDasContas(contas, chaves = CONTAS.map((c) => c.chave)) {
  const c = contas || {};
  return chaves.reduce((a, k) => a + Math.max(0, Number(c[k]) || 0), 0);
}

// ── Formatação ──────────────────────────────────────────────────────────

const milhar = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** "R$ 1.621" (inteiro) ou "R$ 7,50" (espaço não separável depois do "R$", A43). */
export function fmtReais(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 'R$ 0';
  const r = Math.round(n * 100) / 100;
  if (Math.abs(r - Math.round(r)) < 0.005) return `R$\u00A0${milhar(String(Math.round(r)))}`;
  const [i, d] = r.toFixed(2).split('.');
  return `R$\u00A0${milhar(i)},${d}`;
}

/** "R$ 0,34", "R$ 1.234,50" (sempre com centavos). */
export function fmtReais2(v) {
  const n = Math.round((Number(v) || 0) * 100) / 100;
  const [i, d] = Math.abs(n).toFixed(2).split('.');
  return `${n < 0 ? '−' : ''}R$\u00A0${milhar(i)},${d}`;
}

/** Fração → "3,5%". */
export function fmtPerc(f) {
  const n = Math.round((Number(f) || 0) * 1000) / 10;
  return `${String(n).replace('.', ',')}%`;
}

/** Quantidade da receita: "395 g", "1,2 kg", "1,5 L", "3 un". */
export function fmtQtd(q, un) {
  const n = Number(q) || 0;
  const br = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  // Número e unidade nunca em linhas diferentes (espaço não separável, A02/D07).
  if (un === 'g' && n >= 1000) return `${br(n / 1000)}\u00A0kg`;
  if (un === 'ml' && n >= 1000) return `${br(n / 1000)}\u00A0L`;
  return `${br(n)}\u00A0${un === 'un' ? (n === 1 ? 'unidade' : 'unidades') : un}`;
}

/**
 * Exemplo do "Pago outro valor" (A15) com o próprio ingrediente, não a lata de
 * leite condensado: "se 500 g de chocolate granulado custam R$ 18,00, coloque
 * 18,00 por 500 g". unidade = da receita ('g' | 'ml' | 'un'); precoBase = preço
 * do kg / litro / unidade (sem preço: R$ 10,00 de exemplo).
 */
export function exemploPrecoPago(nome, unidade, precoBase) {
  const n = String(nome || '').trim().toLowerCase() || 'esse ingrediente';
  const un = unidade === 'un' ? 'un' : unidade === 'ml' ? 'ml' : 'g';
  const qtd = un === 'un' ? 12 : 500;
  const rotulo = un === 'un' ? 'unidades' : un;
  const base = Number(precoBase);
  const valor = base > 0 ? Math.round(base * (un === 'un' ? qtd : qtd / 1000) * 100) / 100 : 10;
  const v = valor.toFixed(2).replace('.', ',');
  const q = `${qtd}\u00A0${rotulo}`;
  return `Exemplo: se ${q} de ${n} custam R$\u00A0${v}, coloque ${v} por ${q}.`;
}

/** Rótulo da unidade de compra: "kg", "litro", "unidade". */
export function rotuloCompra(unidade) {
  return unidade === 'un' ? 'unidade' : unidade === 'ml' ? 'litro' : 'kg';
}

// ── Financeiro que a conta já tem (financeiroParaEstado, front 1) ──────

/**
 * A conta já tem Financeiro de verdade? (resultado de financeiroParaEstado).
 * Lucro e perdas não contam: a conta nova já nasce com a linha de
 * configuracao (lucro 15%, perdas 0) pelo trigger handle_new_user.
 */
export function financeiroTemRespostas(fin) {
  if (!fin || typeof fin !== 'object') return false;
  const contas = fin.contas && Object.values(fin.contas).some((v) => v != null);
  return fin.salario != null || !!contas || Number(fin.das) > 0 || Number(fin.faturamento) > 0
    || fin.taxaCartao != null || fin.impostoPerc != null
    || Number(fin.outrosFixos) > 0 || Number(fin.outrosVariaveis) > 0 || Number(fin.gastosEstimados) > 0;
}

/**
 * 2º produto (Financeiro completo): financeiroParaEstado → estado com TUDO
 * respondido, para a pilha somar exatamente as linhas do banco, como a
 * gravação (buildPricingConfig). Nulo vira 0 (sem linha = não pesa); lucro
 * vazio = 15% (igual buildPricingConfig); o "Gastos do mês (estimativa)"
 * antigo continua no banco nesse caso, então entra em outrosFixos.
 */
export function estadoParaProximo(fin) {
  const f = fin || {};
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  const c = f.contas || {};
  const das = n(f.das);
  return {
    salario: n(f.salario),
    contas: { aluguel: n(c.aluguel), energia: n(c.energia), agua: n(c.agua), gas: n(c.gas), internet: n(c.internet) },
    mei: das > 0,
    das: das > 0 ? das : null,
    faturamento: n(f.faturamento),
    taxaCartao: n(f.taxaCartao),
    impostoPerc: n(f.impostoPerc),
    perdas: n(f.perdas),
    lucro: n(f.lucro) || 0.15,
    outrosFixos: n(f.outrosFixos) + n(f.gastosEstimados),
    outrosVariaveis: n(f.outrosVariaveis),
  };
}

/** Só as partes que a pilha soma além das perguntas (fluxo completo com Financeiro). */
export function outrosDoFinanceiro(fin) {
  const n = (v) => (Number(v) > 0 ? Number(v) : 0);
  // Linhas sem categoria (contador, ajudante...) viram contas da lista da
  // tela "Contas do mês" e saem de outrosFixos (senão contariam duas vezes).
  const outras = Array.isArray(fin?.linhasOutras) ? fin.linhasOutras.filter((l) => l && String(l.descricao || '').trim()) : [];
  const soma = outras.reduce((a, l) => a + n(l.valor), 0);
  const base = { outrosFixos: Math.max(0, Math.round((n(fin?.outrosFixos) - soma) * 100) / 100), outrosVariaveis: n(fin?.outrosVariaveis) };
  return outras.length ? { ...base, contasExtras: extrasPreenchidos(outras, []).map(({ descricao, valor }) => ({ descricao, valor })) } : base;
}

/**
 * Camadas do resultado somando exatamente o preço gravado: tira as pendentes
 * e as zeradas, e a diferença de centavos (preço gravado x pilha) vai para a
 * maior camada.
 */
export function camadasDoPreco(camadas, preco) {
  const lista = (camadas || []).filter((c) => c && !c.pendente && Number(c.valor) > 0).map((c) => ({ ...c }));
  const alvo = Math.round((Number(preco) || 0) * 100);
  if (!lista.length || !(alvo > 0)) return lista;
  const soma = lista.reduce((a, c) => a + Math.round(Number(c.valor) * 100), 0);
  const dif = alvo - soma;
  if (dif !== 0) {
    const maior = lista.reduce((m, c) => (Number(c.valor) > Number(m.valor) ? c : m), lista[0]);
    maior.valor = Math.round(Number(maior.valor) * 100 + dif) / 100;
  }
  for (const c of lista) c.valor = Math.round(Number(c.valor) * 100) / 100;
  return lista;
}

/** Garante que o valor atual da pessoa está entre as opções (no começo). */
export function opcoesComAtual(opcoes, atual) {
  const lista = Array.isArray(opcoes) ? opcoes : [];
  if (atual == null || !Number.isFinite(Number(atual))) return lista;
  if (lista.some((o) => Math.abs(o.valor - Number(atual)) < 1e-9)) return lista;
  return [{ valor: Number(atual), rotulo: null }, ...lista];
}

// ── Casos especiais do Financeiro (financeiroParaEstado, rodada 2) ─────
// Leitura defensiva: aceita os nomes de campo prováveis, para a tela não
// quebrar se o formato mudar um pouco.

/** Meses com vendas diferentes (sazonal)? */
export function faturamentoSazonal(fin) {
  if (!fin || typeof fin !== 'object') return false;
  if (fin.faturamentoVaria === true || fin.sazonal === true || fin.mesesDiferentes === true) return true;
  const lista = Array.isArray(fin.faturamentoMeses) ? fin.faturamentoMeses : Array.isArray(fin.meses) ? fin.meses : null;
  if (!lista) return false;
  const vals = lista.map((m) => Number(typeof m === 'object' && m ? m.valor : m)).filter((v) => v > 0);
  return new Set(vals.map((v) => Math.round(v * 100))).size > 1;
}

/** Conta que já está dentro de uma linha combinada ("Água e luz") → { descricao, valor } | null. */
export function contaCombinada(fin, chave) {
  // financeiroParaEstado: linhasCombinadas [{ descricao, valor, contas }] e
  // contasCombinadas ['agua', 'energia'].
  const linhas = [
    ...(Array.isArray(fin?.linhasCombinadas) ? fin.linhasCombinadas : []),
    ...(Array.isArray(fin?.contasCombinadas) ? fin.contasCombinadas.filter((c) => c && typeof c === 'object') : []),
  ];
  for (const c of linhas) {
    const chaves = c?.contas || c?.chaves || [];
    if (Array.isArray(chaves) && chaves.includes(chave)) return { descricao: String(c.descricao || '').trim(), valor: Number(c.valor) || 0 };
  }
  const soChaves = Array.isArray(fin?.contasCombinadas) ? fin.contasCombinadas.filter((c) => typeof c === 'string') : [];
  return soChaves.includes(chave) ? { descricao: '', valor: 0 } : null;
}

const nomeTaxa = (d) => String(d || '').trim().replace(/^taxas?\s+(da|de|do)?\s*/i, '').toLowerCase() || 'taxa';

/** Mais de uma taxa de cartão → { itens: [{ nome, percentual }], total } | null. */
export function taxasDuplicadas(fin) {
  const bruto = fin?.duplicados?.taxaCartao;
  const lista = Array.isArray(bruto) ? bruto : Array.isArray(bruto?.itens) ? bruto.itens : Array.isArray(bruto?.linhas) ? bruto.linhas : null;
  if (!lista || lista.length < 2) return null;
  const itens = lista.map((l) => ({ nome: nomeTaxa(l?.descricao), percentual: Math.max(0, Number(l?.percentual ?? l?.valor) || 0) }));
  const total = Number.isFinite(Number(bruto?.total)) ? Number(bruto.total) : itens.reduce((a, i) => a + i.percentual, 0);
  return { itens, total };
}

/** "Hoje você tem 2 taxas: crédito 4% e débito 2% (total 6%)." */
export function textoTaxasDuplicadas(dup) {
  if (!dup) return '';
  const partes = dup.itens.map((i) => `${i.nome} ${fmtPerc(i.percentual)}`);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}` : partes[0];
  return `Hoje você tem ${dup.itens.length} taxas: ${lista} (total ${fmtPerc(dup.total)}).`;
}

/** Estado vazio do contrato (+ _ui da tela). */
export function estadoInicial() {
  return {
    pedido: '',
    nicho: null,
    produto: '',
    receita: { rende: 1, ingredientes: [], embalagem: null },
    salario: null,
    contas: null,
    mei: null,
    das: null,
    faturamento: null,
    taxaCartao: null,
    impostoPerc: null,
    perdas: null,
    lucro: null,
    // Rodada de 17/12/2026: onde produz ('casa'|'espaco'|'ambos'), Pix ×
    // cartão ({ cartao, taxaCartao, taxaPix }) e as perdas em 2 partes.
    // taxaCartao/perdas continuam com o total (é o que vai para o Financeiro).
    local: null,
    pagamento: null,
    perdasProducao: null,
    perdasDepois: null,
    _ui: { passo: 'inicio', porcao: ['unidade', 'unidades'], fonte: null, parecida: null },
  };
}

/**
 * Retomada (lerJornada().entrada) → { passo, estado } ou null.
 * Passo salvo em estado._ui.passo; sem ele, o 1º passo da fase salva
 * (`fase` pode vir como chave ou número 1-5). Nunca retoma em 'buscando'
 * nem em 'resultado' (a gravação final não aconteceu).
 */
export function retomada(entrada) {
  const estado = entrada?.estado;
  if (!estado || typeof estado !== 'object') return null;
  const base = estadoInicial();
  const e = { ...base, ...estado, receita: { ...base.receita, ...(estado.receita || {}) }, _ui: { ...base._ui, ...(estado._ui || {}) } };
  let passo = estado._ui?.passo;
  const validos = passosDoFluxo(e, 'completo');
  // Imposto de empresa agora fica na mesma tela do MEI.
  if (passo === 'imposto') passo = 'mei';
  // Parou na tela antiga do rendimento: ele agora está na tela da receita.
  if (passo === 'rende' && !validos.includes('rende')) passo = 'receita';
  if (!validos.includes(passo) || passo === 'resultado') {
    let fase = entrada.fase;
    if (typeof fase === 'number') fase = FASES_ENTRADA[fase - 1]?.chave;
    const antigo = PASSO_DA_FASE_ANTIGA[fase];
    passo = antigo && validos.includes(antigo) ? antigo
      : validos.find((p) => faseDoPasso(p) === fase && !['inicio', 'pedido'].includes(p)) || 'pedido';
    if (passo === 'resultado') passo = 'lucro';
  }
  // Retomada de antes da tela única das contas (um cartão por conta, contaIdx):
  // as contas que ainda não tinham resposta (gravadas como 0) voltam a vir
  // preenchidas; aluguel sem resposta volta para a pergunta do aluguel.
  const idx = Number(e._ui.contaIdx);
  if (passo === 'contas' && Number.isInteger(idx) && idx < CONTAS.length && e.contas) {
    const contas = { ...e.contas };
    CONTAS.forEach((c, i) => { if (i >= idx) delete contas[c.chave]; });
    e.contas = contas;
  }
  if (passo === 'contas' && e.local !== 'casa' && (e.contas == null || e.contas.aluguel == null)) passo = 'aluguel';
  // Sem receita montada não dá para seguir: volta ao pedido.
  if (!e.receita.ingredientes?.length && !['inicio', 'pedido'].includes(passo)) passo = 'pedido';
  return { passo, estado: { ...e, _ui: { ...e._ui, passo } } };
}

/**
 * Tour 16 (rodada 17): rascunho de um produto do cardápio ({ fase, estado },
 * de rascunhoDoProduto em services/jornada.js) → { passo, estado } para
 * continuar de onde parou, ou null (sem receita montada: começa de novo).
 * No modo 'proximo' (Financeiro já feito) só valem as telas da receita.
 */
export function retomadaDoProduto(rascunho, modo = 'completo') {
  const r = retomada(rascunho);
  // (o 'rende' antigo já vem como 'receita' de retomada, quando há receita montada)
  if (!r || r.passo === 'pedido' || r.passo === 'inicio') return null;
  if (!(r.estado?.receita?.ingredientes || []).length && !r.estado?._ui?.semReceita) return null;
  if (modo === 'proximo') {
    const validos = passosDoFluxo(r.estado, 'proximo');
    if (!validos.includes(r.passo)) {
      // Parou nas contas (fluxo completo) e agora o Financeiro já está feito: vai para os preços da receita.
      const passo = validos.includes('precos') ? 'precos' : null;
      if (!passo) return null;
      return { passo, estado: { ...r.estado, _ui: { ...r.estado._ui, passo } } };
    }
  }
  return r;
}

/**
 * Para onde vai o progresso da tela: id do produto do cardápio cujo rascunho
 * guarda este passo, ou null (vai para a 1ª entrada, ou não guarda).
 * Guarda no rascunho só fora da 1ª entrada (modo 'proximo' ou aberto pelo
 * cardápio) e nunca no "buscando", no resultado nem antes da receita.
 */
export function idRascunhoDoEstado(estado, passo, { modo = 'completo', semProgresso = false } = {}) {
  if (modo === 'completo' && !semProgresso) return null;
  if (!passo || ['buscando', 'resultado', 'pedido', 'inicio'].includes(passo)) return null;
  const id = Number(estado?._ui?.itemCardapio?.produtoId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Texto de um aviso de pilhaDoPreco (string ou objeto). */
/**
 * Dica "Role para ver mais" (A02, A11, A18, A28, A42, C07): só enquanto há
 * conteúdo abaixo da dobra (mais de 40 px), a pessoa ainda não rolou esta tela
 * e o teclado está fechado. Some ao rolar e nunca aparece no fim da lista.
 * A dica fica numa faixa própria entre a rolagem e o rodapé (não cobre nada).
 */
export function deveMostrarDicaRolagem({ alto, conteudo, y = 0, jaRolou = false, teclado = false } = {}) {
  if (teclado || jaRolou) return false;
  const a = Number(alto) || 0;
  const c = Number(conteudo) || 0;
  if (!(a > 0) || !(c > 0)) return false;
  // Tour 8 (A03): com pouco abaixo da dobra (o fim do cartão "Já tem
  // cardápio pronto?") a dica cobria o próprio texto do cartão. O cartão
  // cortado já mostra que tem mais; a dica fica para quando falta bastante.
  return c - a - (Number(y) || 0) > DICA_ROLAGEM_MIN_PX;
}
export const DICA_ROLAGEM_MIN_PX = 140;

/**
 * Avisos da tela do lucro (A65): o aviso de preço alto (#1, com o link
 * "Ajustar quanto vendo por mês") e o "já levam X% do que você vende" da pilha
 * dizem quase a mesma coisa. Com os dois, fica só o de preço alto.
 * avisosPilha = pilha.avisos (texto ou objeto). → string[]
 */
/** Acima disso, a soma salário + contas + taxas + lucro vira aviso (A48: 70% assustava num preço normal). */
export const LIMITE_AVISO_CONTA = 0.85;

/** Aviso "Salário, contas, taxas e lucro já levam X%..." só acima de 85%. → texto | null. */
export function avisoDaConta(pilha) {
  const soma = Number(pilha?.percentuais?.soma) || 0;
  if (!(soma > LIMITE_AVISO_CONTA)) return null;
  return (Array.isArray(pilha?.avisos) ? pilha.avisos : []).map(textoDoAviso).find((t) => /já (levam|somam) [\d.,]+\s?%/.test(t)) || null;
}

/**
 * Tela do lucro (A46): no máximo UM aviso amarelo. Ordem: preço alto (> 6×
 * o custo); a soma acima de 85%; outro aviso da pilha (preço faltando etc.).
 */
export function avisoUnicoDoLucro(pilha, avisoAlto) {
  if (avisoAlto) return { texto: avisoAlto, alto: true };
  const conta = avisoDaConta(pilha);
  if (conta) return { texto: conta, alto: false };
  const outro = (Array.isArray(pilha?.avisos) ? pilha.avisos : []).map(textoDoAviso).find((t) => t && !/já (levam|somam) [\d.,]+\s?%/.test(t));
  return outro ? { texto: outro, alto: false } : null;
}

export function avisosDoLucro(avisosPilha, avisoAlto) {
  const lista = (Array.isArray(avisosPilha) ? avisosPilha : []).map(textoDoAviso).filter(Boolean);
  if (!avisoAlto) return lista;
  return lista.filter((t) => !/já (levam|somam) [\d.,]+\s?%/.test(t));
}

export function textoDoAviso(a) {
  if (!a) return '';
  if (typeof a === 'string') return a;
  return String(a.texto || a.mensagem || a.message || '');
}

/**
 * Tour 21 (rodada 22): com salário + contas (+ taxas e lucro) somando 100% ou
 * mais das vendas do mês a pilha fica bloqueada (preço 0) e o topo mostrava
 * só "R$ 0,00", sem selo e sem dizer por quê (ex.: salário R$ 2.000 e vendas
 * R$ 2.000; a resposta das vendas fica guardada ao voltar para o salário).
 * → texto do aviso para o topo | null (pilha com preço).
 */
/** Preço de partida da tela retomada (base do 1º selo): 0 sem preço ou bloqueada. */
export function precoDeRetomada(pilha) {
  if (!pilha || pilha.bloqueado) return 0;
  const p = Number(pilha.preco);
  return Number.isFinite(p) && p > 0 ? p : 0;
}

export function avisoBloqueioDoTopo(pilha) {
  if (!pilha || !pilha.bloqueado) return null;
  const t = (Array.isArray(pilha.avisos) ? pilha.avisos : []).map(textoDoAviso).find(Boolean);
  return t || 'Com esses números, a conta não fecha. Aumente as vendas do mês ou diminua o salário, as contas ou o lucro.';
}

// ── "Quanto você cobra hoje?" (resultado, rodada 3) ────────────────────

/**
 * Preço que fica gravado no produto ao sair do resultado (decisão do dono,
 * 22/12/2026): o que a pessoa cobra hoje, quando ela digitou um valor válido;
 * senão o preço calculado. O calculado continua na tela como recomendação.
 * @returns {number|null} em reais, arredondado no centavo
 */
export function precoParaGravarNaEntrada({ digitado, calculado } = {}) {
  const d = parseMoneyBR(digitado);
  if (Number.isFinite(d) && d > 0) return Math.round(d * 100) / 100;
  const c = Number(calculado);
  return Number.isFinite(c) && c > 0 ? c : null;
}

/**
 * Lucro (ou prejuízo) cobrando `cobrado` por unidade, com a MESMA conta da
 * Home e do produto (breakeven.calcLucroPorVenda): preço − custo × (1 +
 * perdas) − preço × (salário e contas ÷ vendas + taxas e imposto).
 * No mês: as vendas do mês (R$) feitas nesse preço → vendas × lucro ÷ preço
 * (no preço calculado dá exatamente o lucro escolhido, ex.: 15% das vendas).
 *
 * conta: { custo, fixasPerc, variaveisPerc, perdasPerc, faturamento } (a pilha
 * do preço: custo, percentuais.fixas, percentuais.taxas, percentuais.perdas,
 * faturamentoUsado).
 * @returns {{ lucro: number, lucroMes: number|null, ganha: boolean, empata: boolean }|null}
 */
export function lucroCobrando(cobrado, conta) {
  const p = Number(cobrado);
  if (!(p > 0) || !Number.isFinite(p)) return null;
  const c = conta || {};
  const { lucro } = calcLucroPorVenda({
    preco: p,
    custo: Number(c.custo) || 0,
    fixasPerc: Number(c.fixasPerc) || 0,
    variaveisPerc: Number(c.variaveisPerc) || 0,
    perdasPerc: Number(c.perdasPerc) || 0,
  });
  const fat = Number(c.faturamento) > 0 ? Number(c.faturamento) : null;
  const centavos = Math.round(lucro * 100);
  return { lucro, lucroMes: fat ? (fat * lucro) / p : null, ganha: centavos > 0, empata: centavos === 0 };
}

/** "brigadeiro" → "brigadeiros", "pão de mel" → "pães de mel" (o simples; o resto ganha "s"). */
function plural(palavra) {
  const p = String(palavra || '').trim();
  if (!p) return p;
  const [primeira, ...resto] = p.split(' ');
  if (/\d/.test(primeira)) return p;
  let pl = primeira;
  if (/^pão$/i.test(pl)) pl = 'pães';
  else if (/ão$/i.test(pl)) pl = pl.replace(/ão$/i, 'ões');
  else if (/[rz]$/i.test(pl)) pl += 'es';
  else if (/l$/i.test(pl)) pl = pl.replace(/l$/i, 'is');
  else if (!/s$/i.test(pl)) pl += 's';
  return [pl, ...resto].join(' ');
}

/** "brigadeiro" (porção 'unidade' → o nome do produto) ou "fatia". */
export function nomeDaUnidade(porcao, produto) {
  const pc = String(porcao || '').trim().toLowerCase();
  if (pc && pc !== 'unidade') return pc;
  const nome = String(produto || '').trim();
  if (!nome) return 'unidade';
  // "Brigadeiro" → "brigadeiro"; sigla ("X-Tudo", "BBQ") fica como está.
  return /^[A-ZÀ-Ý]{2}/.test(nome) || /^[A-Z]-/.test(nome) ? nome : nome[0].toLowerCase() + nome.slice(1);
}

/**
 * Textos da comparação: { titulo, mes } (verde quando ganha, vermelho quando perde).
 *   "Cobrando R$ 3,00 você ganha R$ 0,39 por brigadeiro"
 *   "Cobrando R$ 2,00 você perde R$ 0,55 em cada brigadeiro"
 */
export function textoCobrando(cobrado, r, { porcao, produto, faturamento } = {}) {
  if (!r) return null;
  const un = nomeDaUnidade(porcao, produto);
  const v = fmtReais2(cobrado);
  const titulo = r.empata
    ? `Cobrando ${v}, você empata: não sobra nem falta em cada ${un}`
    : r.ganha
      ? `Cobrando ${v}, você ganha ${fmtReais2(Math.abs(r.lucro))} em cada ${un}`
      : `Cobrando ${v}, você perde ${fmtReais2(Math.abs(r.lucro))} em cada ${un}`;
  let mes = null;
  if (r.lucroMes != null && !r.empata && Number(faturamento) > 0 && Number(cobrado) > 0) {
    // Quantas unidades dão as vendas do mês nesse preço (vendas ÷ preço).
    const qtd = Math.max(1, Math.round(Number(faturamento) / Number(cobrado)));
    const uns = qtd === 1 ? un : plural(un);
    mes = r.ganha
      ? `No fim do mês, vendendo cerca de ${milhar(String(qtd))} ${uns}, sobram ${fmtReais2(Math.abs(r.lucroMes))} para o negócio, além do seu salário.`
      : `No fim do mês, vendendo cerca de ${milhar(String(qtd))} ${uns}, são ${fmtReais2(Math.abs(r.lucroMes))} a menos, que faltam para pagar seu salário e as contas.`;
  }
  return { titulo, mes };
}

// ── "Continuar" só com a resposta dada (rodada 5, A37/A40/A46) ────────────

/**
 * Pagamento: segue quando a pessoa escolheu a divisão (ou já tinha respondido)
 * e, com tudo no Pix, respondeu se a conta cobra taxa no Pix.
 * pag = o que está na tela; editado = a pessoa mexeu agora; respondidoAntes = estado/Financeiro.
 */
export function pagamentoPodeSeguir(pag, { editado = false, respondidoAntes = false } = {}) {
  // A33: a divisão que já aparece marcada (padrão do ramo) conta como escolhida.
  const cartao0 = Number(pag?.cartao);
  const escolheu = !!(editado || respondidoAntes || Number.isFinite(cartao0));
  const pixRespondido = !!(pag?.pixOk || (!editado && respondidoAntes));
  const cartao = Number(pag?.cartao);
  return { escolheu, pixRespondido, podeSeguir: escolheu && Number.isFinite(cartao) && (cartao > 0 || pixRespondido) };
}

/**
 * Imposto: MEI precisa do DAS (> 0); empresa, da porcentagem escolhida (entre
 * 0 e 50%, nunca preenchida sozinha); sem CNPJ segue direto. Sem escolha, não.
 */
/**
 * A35/A36: mexer na divisão cartão × Pix. A taxa do Pix respondida em "Tudo no
 * Pix" não vale mais quando passa a ter cartão (a tela da maquininha pergunta
 * de novo); com tudo no cartão não há Pix e a taxa zera.
 */
export function pagamentoAoMudar(pag, patch = {}) {
  const novo = { ...(pag || {}), ...patch };
  if (patch.cartao != null) {
    const c = Number(patch.cartao);
    const antes = Number(pag?.cartao);
    if (c >= 1) { novo.taxaPix = 0; novo.pixOk = false; }
    else if (c > 0 && !(antes > 0)) { novo.taxaPix = 0; novo.pixOk = false; }
  }
  return novo;
}

/** O que grava: com 100% no cartão a taxa do Pix é 0. */
export function pagamentoParaGravar(pag) {
  const cartao = Math.min(1, Math.max(0, Number(pag?.cartao) || 0));
  return { cartao, taxaCartao: Number(pag?.taxaCartao) || 0, taxaPix: cartao >= 1 ? 0 : Math.max(0, Number(pag?.taxaPix) || 0) };
}

/** Texto embaixo da divisão (sem citar taxa do Pix antiga). */
export function dicaDoPagamento(pag, { pixRespondido = false } = {}) {
  const c = Number(pag?.cartao) || 0;
  if (c <= 0) {
    if (!pixRespondido) return 'Responda se a sua conta cobra taxa no Pix.';
    return Number(pag?.taxaPix) > 0 ? 'Essa taxa entra no preço de cada venda.' : 'Sem cartão e sem taxa no Pix, não entra taxa nenhuma no preço.';
  }
  if (c >= 1) return 'Na próxima tela você diz quanto a maquininha cobra, em média.';
  return 'Na próxima tela você diz quanto a maquininha cobra e se a sua conta cobra taxa no Pix.';
}

/**
 * Tour v5 (22/12/2026): a resposta do imposto que vai para o estado. Sempre
 * os 3 campos (mei, das, impostoPerc): a última escolha vale e limpa a do
 * outro regime (empresa 10% → MEI tirava só o DAS de dentro da tela, e um
 * 10% que já tinha seguido ficava no estado). Conta que já era MEI: o
 * imposto % fica null (a gravação não mexe nas linhas que existirem).
 * @returns {{ patch, ui: { cnpj } } | null} null = ainda não dá para seguir
 */
export function respostaDoImposto(cnpj, { das, perc, contaEraMei = false } = {}) {
  if (!impostoPodeSeguir(cnpj, { das, perc })) return null;
  if (cnpj === 'mei') return { patch: { mei: true, das: Number(das), impostoPerc: contaEraMei ? null : 0 }, ui: { cnpj } };
  if (cnpj === 'empresa') return { patch: { mei: false, das: null, impostoPerc: Number(perc) }, ui: { cnpj } };
  return { patch: { mei: false, das: null, impostoPerc: 0 }, ui: { cnpj } };
}

export function impostoPodeSeguir(cnpj, { das, perc } = {}) {
  if (cnpj === 'mei') return Number(das) > 0;
  if (cnpj === 'empresa') return perc != null && Number(perc) > 0 && Number(perc) < 0.5;
  return cnpj === 'nenhum';
}

/**
 * Tour 8 (A49): toque que tira a pessoa do resultado ("Entrar no app",
 * "Ainda não vendo esse produto") só vale com o resultado de verdade na tela.
 * Fechar a "Ver a conta" no voltar do Android devolvia o foco ao campo
 * "quanto você cobra hoje", o teclado subia de novo e o botão "Entrar no app"
 * subia junto, para onde estava o "Mudar o lucro": o toque seguinte levava
 * para a Home. Fica bloqueado: com a conta aberta, logo depois de fechá-la
 * (o teclado ainda está subindo), e depois do "Mudar o lucro"/"Ajustar as
 * vendas" (a tela já está indo para outra pergunta).
 */
export const ESPERA_DEPOIS_DA_CONTA_MS = 700;
export function podeSairDoResultado({ passo, contaAberta = false, fechouContaEm = 0, agora = Date.now(), mudando = false } = {}) {
  if (passo !== 'resultado' || contaAberta || mudando) return false;
  const fechou = Number(fechouContaEm) || 0;
  return !(fechou > 0 && agora - fechou >= 0 && agora - fechou < ESPERA_DEPOIS_DA_CONTA_MS);
}

/**
 * Tour 17 (rodada 18): o resultado dizia "Lucro de R$ 3,37" (camada do lucro,
 * que recebe o arredondamento das camadas) e a caixa verde e a Home "R$ 3,38"
 * (calcLucroPorVenda no preço). Uma fonte só: a camada do lucro fica com o
 * lucro da venda (lucroCobrando, a mesma conta da Home) e a diferença de
 * centavos vai para a maior das outras camadas (a soma continua = preço).
 */
export function camadasComLucroDaVenda(camadas, preco, conta) {
  const lista = camadasDoPreco(camadas, preco);
  const i = lista.findIndex((c) => c.chave === 'lucro');
  if (i < 0 || !conta) return lista;
  const l = lucroCobrando(preco, conta);
  if (!l || !(l.lucro > 0)) return lista;
  const alvo = Math.round(l.lucro * 100);
  const dif = Math.round(Number(lista[i].valor) * 100) - alvo;
  // Só o arredondamento (centavos); conta diferente de verdade fica como está.
  if (!dif || Math.abs(dif) > 5) return lista;
  const outros = lista.filter((_, j) => j !== i);
  if (!outros.length) return lista;
  const maior = outros.reduce((m, c) => (Number(c.valor) > Number(m.valor) ? c : m), outros[0]);
  const novoMaior = Math.round(Number(maior.valor) * 100) + dif;
  if (novoMaior <= 0) return lista;
  lista[i].valor = alvo / 100;
  maior.valor = novoMaior / 100;
  return lista;
}

/**
 * Rodada 19 (tour 18): ao abrir a Entrada, só espera a assinatura do servidor
 * (até 4 s, com a tela de carregando) quando o acesso ainda é desconhecido
 * ('legado' = o app ainda não leu). Com o acesso já conhecido (teste, pago ou
 * leitura, lido na abertura do app), a leitura vai por trás: logo depois de
 * reconectar ela podia segurar a tela uns segundos à toa.
 */
export function esperaAssinaturaAoAbrir(acesso) {
  const modo = acesso && acesso.modo;
  return !modo || modo === 'legado';
}

/**
 * Rodada 19 (tour 18): o ‹ (e o voltar do Android) na lista do cardápio lido
 * saía sem perguntar e perdia os itens. Com itens lidos na lista, pergunta
 * "Descartar os itens lidos?" (mesmo padrão do "Descartar este combo?").
 */
export function perguntaAntesDeDescartarCardapio(cardapio) {
  return !!cardapio && cardapio.etapa === 'lista' && Array.isArray(cardapio.itens) && cardapio.itens.length > 0;
}

/**
 * Tour v5 (#102): rotas do reset ao sair da Entrada. Logo depois do 1º preço
 * (abrirTrilha) a pessoa cai no Início com a trilha aberta, para entender os
 * próximos passos: `abrirTrilha: true` vai nos params do MainTabs e da
 * HomeMain (a Home abre o mapa da trilha quando vê o param). Só no Início e
 * sem tela por cima (extra): "Ver meus produtos", tabela etc. seguem iguais.
 */
export function rotasAoSairDaEntrada({ extra = [], aba = 'Início', abrirTrilha = false } = {}) {
  const resto = Array.isArray(extra) ? extra : [];
  const trilha = !!abrirTrilha && aba === 'Início' && resto.length === 0;
  if (!trilha) return [{ name: 'MainTabs', params: { initialTab: aba } }, ...resto];
  return [{
    name: 'MainTabs',
    params: { initialTab: 'Início', abrirTrilha: true },
    state: { routes: [{ name: 'Início', state: { routes: [{ name: 'HomeMain', params: { abrirTrilha: true } }] } }] },
  }];
}

/**
 * Tour v6 (079): o cartão do preço no topo só mudava depois do "Continuar" —
 * nas telas de perdas e de pagamento/maquininha a escolha ainda fica em
 * `edit`. Devolve o estado com essa escolha aplicada (só para mostrar; nada
 * é gravado). Fora desses passos, ou sem escolha, devolve o próprio estado.
 */
export function estadoComPrevia(passo, estado, edit) {
  if (!edit || !estado) return estado;
  if (passo === 'perdas') {
    const temProd = edit.prod !== undefined && edit.prod !== null;
    const temDep = edit.dep !== undefined && edit.dep !== null;
    if (!temProd && !temDep) return estado;
    const prod = temProd ? Number(edit.prod) || 0 : 0;
    const dep = temDep ? Number(edit.dep) || 0 : 0;
    return { ...estado, perdasProducao: prod, perdasDepois: dep, perdas: combinarPerdas(prod, dep) };
  }
  if ((passo === 'pagamento' || passo === 'maquininha') && edit.pag) {
    const p = pagamentoParaGravar(edit.pag);
    return { ...estado, pagamento: p, taxaCartao: taxaEfetiva(p) };
  }
  return estado;
}

/**
 * Tour v6 (088): nota do "Quanto cada resposta somou" (Ver a conta). O lucro
 * de cima (parte do preço que é lucro, ex.: R$ 5,52) e o "+R$ 7,86" de baixo
 * (quanto o preço subiu ao responder o lucro) são números diferentes e os dois
 * certos: ao subir o preço, as taxas, o imposto, as perdas e a parte do
 * salário e das contas sobem junto. A nota agora diz isso com os números.
 */
// Tour v6 final (088): era um parágrafo técnico. Agora uma frase simples.
const NOTA_SOMOU = 'É quanto o preço subiu a cada resposta que você deu.';
// Tour v6 conf (015): "Seu salário +R$ 8,88" aqui x R$ 13,86 na composição
// sem explicação. Os dois estão certos e têm bases diferentes: aqui é quanto
// o PREÇO subiu na hora da resposta; lá em cima é a parte de cada um no preço
// FINAL (salário e contas são uma porcentagem do preço e crescem com ele; o
// lucro levou junto taxas e perdas). Uma frase só, nomeando o que mudou.
const NOME_NA_NOTA = { salario: 'o salário', contas: 'as contas', perdas: 'as perdas', lucro: 'o lucro' };
export function notaDoQuantoSomou(camadas, somou) {
  const cs = Array.isArray(camadas) ? camadas : [];
  const ss = Array.isArray(somou) ? somou : [];
  const cent = (v) => Math.round((Number(v) || 0) * 100);
  const diferentes = Object.keys(NOME_NA_NOTA).filter((k) => {
    const c = cs.find((x) => x && x.chave === k);
    const l = ss.find((x) => x && x.chave === k);
    if (!c || !l) return false;
    const a = cent(c.valor);
    const b = cent(l.valor);
    return a > 0 && b !== 0 && a !== b;
  });
  if (!diferentes.length) return NOTA_SOMOU;
  const nomes = diferentes.map((k) => NOME_NA_NOTA[k]);
  const quem = nomes.length === 1 ? `${nomes[0]} muda`
    : nomes.length === 2 ? `${nomes[0]} e ${nomes[1]} mudam`
      : 'os valores mudam';
  return `Aqui é quanto o preço subiu na hora de cada resposta, e lá em cima é a parte de cada um no preço final, por isso ${quem}.`;
}

/**
 * Tour v6 (342): como a conta paga imposto, pelo Financeiro gravado (mesma
 * regra do regimeAtual do FinanceiroConfigScreen). → 'mei' | 'empresa' | 'nenhum' | null.
 */
export function regimeDoFinanceiro(fin, partes) {
  if (fin?.mei) return 'mei';
  if (Number(fin?.impostoPerc) > 0) return 'empresa';
  return partes?.regime || null;
}

/**
 * Tour v6 (342): subtítulo do "Qual o próximo produto?". "Suas contas já estão
 * salvas" aparecia numa conta cujo Financeiro ainda pedia o imposto.
 */
export function subtituloProximoProduto({ regime } = {}) {
  if (!regime) return 'Agora falta só a receita deste produto. O imposto você completa depois, no Financeiro.';
  return 'Suas contas já estão salvas, então agora falta só a receita deste produto.';
}

/**
 * Tour v6 conf-desktop (021): a faixa "Seu preço vai se montar aqui" ficava
 * 48 px mais estreita que o conteúdo no computador. O conteúdo é
 * min(área − 2·recuo, coluna); a faixa fica dentro de min(área, coluna) e
 * precisa de recuo lateral = metade da diferença para ter a mesma largura.
 * → recuo horizontal (px) de cada lado.
 */
export function recuoDaFaixaDoTopo(larguraArea, maxColuna, recuo = 24) {
  const area = Number(larguraArea) || 0;
  const max = Number(maxColuna) || 0;
  if (!(area > 0) || !(max > 0)) return recuo;
  const externa = Math.min(area, max);
  const conteudo = Math.max(0, Math.min(area - 2 * recuo, max));
  return Math.max(0, Math.min(recuo, (externa - conteudo) / 2));
}

/**
 * Feedback do Erick (23/12, print 033): o cartão do topo já mostra o preço
 * grande; a faixa verde repetia "Preço agora R$ 2,79, só com…". Aqui a faixa
 * fica só com o que mudou: "+R$ 0,31 com o lucro", "Igual ao de antes",
 * "Por enquanto, só os ingredientes e a embalagem". Sem nada além do preço → null.
 */
export function faixaSemRepetirPreco(texto) {
  const t = String(texto || '').trim();
  const m = t.match(/^Preço agora R\$\s?[\d.,]+\s*(.*)$/s);
  if (!m) return t || null;
  let resto = m[1].trim();
  if (!resto) return null;
  if (resto.startsWith('(') && resto.endsWith(')')) resto = resto.slice(1, -1).trim();
  if (resto.startsWith(',')) resto = resto.slice(1).trim();
  const so = resto.match(/^só com (.+)$/s);
  if (so) return `Por enquanto, só ${so[1]}`;
  return resto ? resto.charAt(0).toUpperCase() + resto.slice(1) : null;
}

/**
 * Sub do "Quantos essa receita rende?" (print 033): pergunta curta, com o
 * gênero da porção ("Em quantas fatias você corta?", "Quantos potes saem?").
 */
export function perguntaDoRende(porcoes) {
  const p = String(porcoes || '').trim() || 'unidades';
  if (/^fatias?$/i.test(p)) return 'Em quantas fatias você corta a receita?';
  if (/^peda[cç]os?$/i.test(p)) return 'Em quantos pedaços você corta a receita?';
  const fem = /(a|as|ão|ões|ade|ades)$/i.test(p);
  return `${fem ? 'Quantas' : 'Quantos'} ${p} saem da receita?`;
}

/**
 * Tour v7 Android (028): "Mudar o lucro" → "Ver meu preço" sem mudar nada
 * deixava o "Montando seu preço…" ~2,2 s (regravava tudo). Chave estável das
 * respostas que vão para o salvarEntrada (sem o `_ui`, chaves ordenadas): igual
 * à do último preço salvo = nada mudou, o resultado anterior volta na hora.
 * → string | null (null = não dá para comparar).
 */
export function chaveDoSalvamento(estado) {
  if (!estado || typeof estado !== 'object') return null;
  const ordenar = (v) => {
    if (Array.isArray(v)) return v.map(ordenar);
    if (v && typeof v === 'object') {
      const out = {};
      Object.keys(v).sort().forEach((k) => { if (v[k] !== undefined) out[k] = ordenar(v[k]); });
      return out;
    }
    return v;
  };
  const { _ui, ...dados } = estado;
  try { return JSON.stringify(ordenar(dados)); } catch (_) { return null; }
}

/**
 * Rodada UX 1.0.1 (Doherty, 24/12/2026): "Ver meu preço" responde na hora com
 * o esqueleto do resultado e "Calculando seu preço…"; passou de 4 s sem
 * resposta, vira "Quase lá…" (com o porquê embaixo), sem travar a tela.
 */
export const PRAZO_QUASE_LA_MS = 4000;
export function mensagemCalculando(ms) {
  const t = Number(ms);
  if (Number.isFinite(t) && t >= PRAZO_QUASE_LA_MS) {
    return { titulo: 'Quase lá…', detalhe: 'Salvando suas respostas. A conexão está lenta, falta pouco.' };
  }
  return { titulo: 'Calculando seu preço…', detalhe: null };
}

/**
 * Tour v8 (Android 18): cobrando R$ 2,00 com o preço certo em R$ 2,36, o
 * cartão ficava VERDE ("você ganha R$ 0,20") enquanto a Precí dizia que estava
 * abaixo do certo. Abaixo do preço certo é aviso, mesmo com lucro.
 * → 'ganha' (no preço certo ou acima) | 'abaixo' (lucro, mas abaixo do certo) | 'perde'.
 */
export function tomDoCobrando({ cobrado, certo, ganha = false, empata = false } = {}) {
  if (!ganha && !empata) return 'perde';
  const c = Number(cobrado);
  const p = Number(certo);
  if (Number.isFinite(c) && Number.isFinite(p) && p > 0 && c < p - 0.005) return 'abaixo';
  return 'ganha';
}

/**
 * Tour v8 (d-light-27): "250" num brigadeiro de R$ 2,64 virava R$ 250,00 e o
 * app comemorava. Preço de hoje mais de 10× acima (ou abaixo de 1/10) do
 * calculado pede confirmação antes de comemorar. → true quando fora do normal.
 */
export const VEZES_PRECO_HOJE = 10;
export function precoHojeForaDoNormal(cobrado, certo) {
  const c = typeof cobrado === 'number' ? cobrado : parseDecimalBR(cobrado);
  const p = Number(certo);
  if (!(c > 0) || !Number.isFinite(c) || !(p > 0) || !Number.isFinite(p)) return false;
  return c > p * VEZES_PRECO_HOJE || c < p / VEZES_PRECO_HOJE;
}
