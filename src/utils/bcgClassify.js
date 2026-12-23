// Classificação da Matriz BCG (ranking de produtos) — extraída de
// MatrizBCGScreen para permitir teste unitário (`node --test`) e desacoplar a
// regra de negócio da UI.
//
// CONTRATO: cada item deve trazer { precoVenda, margemPerc, qtdVendida }, onde
// `qtdVendida` é a quantidade do MÊS DE REFERÊNCIA — o mês anterior já fechado,
// que o usuário digita e vê na tela. A classificação cruza dois eixos (margem x
// vendas) usando a mediana de cada um.
//
// HISTÓRICO DO BUG (corrigido nesta sessão): após o redesign 28.49, que deslocou
// `currentMonth` para o mês anterior, a classificação continuou lendo
// `qtdVendidaRanking` (= dois meses atrás). Resultado: o ranking ignorava as
// vendas que o usuário acabara de cadastrar (apareciam 0 un). O fix é classificar
// pelo MESMO mês que é digitado/exibido: `qtdVendida`.

const sortAsc = (arr) => [...arr].sort((a, b) => a - b);

// Mediana simples. Array vazio → 0 (chamadores garantem base não-vazia quando
// relevante).
export function median(arr) {
  if (!arr || arr.length === 0) return 0;
  const s = sortAsc(arr);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Tour v5 (285): produto com PREJUÍZO real não pode cair num grupo positivo
// ("Mina de ouro"/"Estrela"/"Apostas"). O eixo de margem é RELATIVO (mediana),
// então o Brigadeiro com ingredientes = 97% do preço virava "Mina de ouro"
// só por vender muito. Prejuízo = lucro por venda (`margemVenda`, depois de
// contas, taxas e perdas) <= 0; sem essa informação, margem bruta <= 0.
export function temPrejuizoBCG(p) {
  if (!p || !(p.precoVenda > 0)) return false;
  const mv = p.margemVenda;
  if (mv != null && Number.isFinite(Number(mv))) return Number(mv) <= 0;
  const m = Number(p.margemPerc);
  return !Number.isFinite(m) || m <= 0;
}

// Tour v6 (076/078): a coluna "Sobra" da tabela (web) mostrava a margem BRUTA
// (preço − ingredientes/embalagem: Brigadeiro "3%") enquanto a folha "O que
// fazer", o Painel e os Produtos falam do lucro de cada venda depois de contas,
// taxas e perdas (−54%). A tabela passa a mostrar o MESMO lucro por venda (%).
// Sem `margemVenda` (config ainda não lida), cai na margem bruta.
export function lucroPercExibidoBCG(p) {
  const mv = p ? p.margemVenda : null;
  if (mv != null && Number.isFinite(Number(mv))) return Number(mv) * 100;
  const m = Number(p && p.margemPerc);
  return Number.isFinite(m) ? m : 0;
}

// Recebe a lista de produtos/combos já com custo, margem e quantidade vendida no
// mês de referência. Devolve a MESMA lista com `classificacao` preenchida.
export function classificarMatrizBCG(items) {
  const list = items || [];
  const validItems = list.filter((p) => p.precoVenda > 0);

  // Menos de 2 produtos válidos: não há base para mediana/quadrantes.
  if (validItems.length < 2) {
    return list.map((p) => (temPrejuizoBCG(p)
      ? { ...p, classificacao: 'Abacaxi', prejuizo: true }
      : { ...p, classificacao: 'Quebra-Cabeça' }));
  }

  // Sessão 28.25: produto SEM venda não pode virar Estrela/Cavalo. Só entram na
  // mediana de vendas os itens COM venda > 0.
  const itensComVenda = validItems.filter((p) => p.qtdVendida > 0);
  const medianaVendas = itensComVenda.length > 0
    ? median(itensComVenda.map((p) => p.qtdVendida))
    : 0;
  // Tour 11 (H33): a régua de margem é a dos produtos que estão sendo
  // comparados (os que venderam). Antes o combo sem venda entrava na mediana
  // e jogava o Brigadeiro (o que mais sobra) para "Mina de ouro".
  const medianaMargem = medianaMargemBCG(list);

  return list.map((p) => {
    if (temPrejuizoBCG(p)) return { ...p, classificacao: 'Abacaxi', prejuizo: true };
    // Tour 11 (H33): empate pela MESMA conta do texto (% arredondado). 79,1% e
    // 78,9% são "igual à média (21%)" no texto, então contam como margem boa;
    // antes um décimo de diferença dava "sobra pouco" e "Tente reduzir custos".
    const altaMargem = nivelMargemBCG(p.margemPerc, medianaMargem) === 'alta';
    // Sessão 28.73 (B2): eixo de VENDAS usa `>` ESTRITO — item exatamente na
    // mediana conta como baixa venda, evitando clusters na mediana inflarem
    // "alta venda".
    const altaVenda = p.qtdVendida > 0 && p.qtdVendida > medianaVendas;
    let classificacao;
    if (altaMargem && altaVenda) classificacao = 'Estrela';
    else if (!altaMargem && altaVenda) classificacao = 'Cavalo de Batalha';
    else if (altaMargem && !altaVenda) classificacao = 'Quebra-Cabeça';
    else classificacao = 'Abacaxi';
    return { ...p, classificacao };
  });
}

// Mediana de margem usada na classificação (só itens com preço). Exposta pra
// tela colorir a margem pela MESMA régua do texto/quadrante: antes o selo era
// verde por regra absoluta (>= 40%) ao lado de "a margem de 48% é baixa".
export function medianaMargemBCG(items) {
  const validItems = (items || []).filter((p) => p.precoVenda > 0);
  // Tour 11 (H33): com 2+ produtos vendidos, a régua é só deles.
  const comVenda = validItems.filter((p) => Number(p.qtdVendida) > 0);
  const base = comVenda.length >= 2 ? comVenda : validItems;
  return median(base.map((p) => p.margemPerc));
}

// 'negativa' (< 0), 'alta' (>= mediana, igual à classificação) ou 'baixa'.
// Compara em % inteiro, igual ao texto ("levam 21%, igual à média (21%)").
export function nivelMargemBCG(margemPerc, medianaMargem) {
  const m = Number(margemPerc);
  if (!Number.isFinite(m) || m < 0) return 'negativa';
  return Math.round(m) >= Math.round(Number(medianaMargem) || 0) ? 'alta' : 'baixa';
}

// ─────────────────────────────────────────────────────────────────────
// 17/12/2026 — produto sem venda anotada e textos do ranking.
// Antes: "Repensar — margem de 81% abaixo da típica (81%)" para produto sem
// venda nenhuma (recomendava tirar do cardápio sem ter dado) e a "margem"
// bruta de 81% se confundia com o lucro de 15% do resto do app.
// ─────────────────────────────────────────────────────────────────────

export const SEM_VENDAS = 'Sem vendas';
// Tour 8 (H35): "Repensar" suavizado (ver suavizarRankingBCG) é uma classe
// exibida própria — o resumo, o filtro e a lista contam igual.
export const ACOMPANHAR = 'Acompanhar';

/** Classe mostrada na tela: produto com preço e sem venda anotada fica fora dos 4 grupos. */
export function classeExibidaBCG(item) {
  if (!item) return SEM_VENDAS;
  // Tour v5 (285): prejuízo aparece em "Repensar" mesmo sem venda anotada.
  if (item.prejuizo) return 'Abacaxi';
  if (item.precoVenda > 0 && !(Number(item.qtdVendida) > 0)) return SEM_VENDAS;
  if (item.suavizado) return ACOMPANHAR;
  return item.classificacao;
}

/** Contagem por classe exibida (só itens com preço). */
export function contarClassesBCG(items) {
  const c = { 'Estrela': 0, 'Cavalo de Batalha': 0, 'Quebra-Cabeça': 0, 'Abacaxi': 0, [ACOMPANHAR]: 0, [SEM_VENDAS]: 0 };
  (items || []).filter((p) => p.precoVenda > 0).forEach((p) => {
    const k = classeExibidaBCG(p);
    if (c[k] !== undefined) c[k]++;
  });
  return c;
}

/**
 * Explicação em linguagem simples. A "margem" do ranking é o que sobra do preço
 * depois dos ingredientes e da embalagem (antes do salário, das contas e das
 * taxas) — dito assim para não ser lida como o lucro do Painel.
 * Compara com a média já ARREDONDADA: nunca "81% abaixo da média (81%)".
 */
export function explicarItemBCG(item, medianaMargem) {
  const vendas = Number(item && item.qtdVendida) || 0;
  const m = Math.round(Number(item && item.margemPerc) || 0);
  const t = Math.round(Number(medianaMargem) || 0);
  if (item && item.prejuizo) {
    const leva0 = `ingredientes e embalagem levam ${Math.max(0, 100 - m)}% do preço`;
    const abre = vendas > 0 ? `Vendeu ${vendas} un no mês anterior, mas cada venda dá prejuízo` : 'Cada venda dá prejuízo';
    return `${abre}: ${leva0} e não sobra para pagar as contas. Suba o preço ou ajuste a receita antes de vender mais.`;
  }
  if (classeExibidaBCG(item) === SEM_VENDAS) {
    return 'Nenhuma venda anotada no mês anterior. Anote quantas unidades vendeu para o ranking dizer o que fazer com ele.';
  }
  const un = `${vendas} un no mês anterior`;
  // Tour 7 (H55): "sobram 79% do preço" era lido como lucro (o lucro real, depois
  // do salário e das contas, é bem menor). Agora fala do que os ingredientes e a
  // embalagem LEVAM do preço — número correto e que não ilude.
  const custo = Math.max(0, 100 - m);
  const custoMedio = Math.max(0, 100 - t);
  const leva = `ingredientes e embalagem levam ${custo}% do preço`;
  let comparacao;
  if (custo < custoMedio) comparacao = `menos que a média dos seus produtos (${custoMedio}%)`;
  else if (custo > custoMedio) comparacao = `mais que a média dos seus produtos (${custoMedio}%)`;
  else comparacao = `igual à média dos seus produtos (${custoMedio}%)`;
  if (item && item.suavizado) {
    // Tour 11 (H33): o suavizado pode ser o que MAIS vendeu (2 produtos com a
    // margem igual): o texto diz o lado certo.
    const vendeuMais = item.classificacao === 'Estrela' || item.classificacao === 'Cavalo de Batalha';
    return vendeuMais
      ? `Vendeu mais que os outros (${un}); ${leva}, ${comparacao}. Com tão poucos produtos para comparar, ainda não dá para separar em grupos: acompanhe as vendas nos próximos meses.`
      : `Vendeu menos que os outros (${un}); ${leva}, ${comparacao}. Com tão poucos produtos para comparar, ainda não dá para dizer que ele vai mal: acompanhe as vendas nos próximos meses.`;
  }
  switch (item.classificacao) {
    case 'Estrela':
      return `Vendeu bem (${un}) e ${leva}, ${comparacao}. Continue investindo nele!`;
    case 'Cavalo de Batalha':
      return `Vendeu bem (${un}), mas ${leva}, ${comparacao}. Tente reduzir custos ou subir o preço aos poucos.`;
    case 'Quebra-Cabeça':
      // Tour 11: "mas … igual à média" se contradizia; sem o "mas".
      return `Vendeu pouco (${un}); ${leva}, ${comparacao}. Divulgue mais ou crie combos com ele.`;
    default:
      return `Vendeu pouco (${un}) e ${leva}, ${comparacao}. Vale ajustar a receita ou o preço; se continuar parado, pense em tirar do cardápio.`;
  }
}

// Tour 7 (H55): com menos de 4 produtos no ranking, ou com a margem igual à
// média (arredondada), "Repensar — tirar do cardápio" é duro demais: o produto
// só "vendeu pouco" porque há 2 para comparar. Marca esses itens como
// `suavizado` (a tela mostra "Acompanhar" e texto neutro). Não muda a
// classificação em si (contagens/filtros continuam iguais).
export const MIN_PRODUTOS_RANKING = 4;
export function suavizarRankingBCG(items) {
  const list = items || [];
  const validos = list.filter((p) => p.precoVenda > 0);
  const poucos = validos.length < MIN_PRODUTOS_RANKING;
  const t = Math.round(medianaMargemBCG(list));
  // Tour 11 (H33): poucos produtos vendidos e todos com a margem praticamente
  // igual (mesmo % inteiro, ±1): não há o que separar no eixo da margem e o de
  // vendas com 2 itens é só "um vendeu mais que o outro". Todos "Acompanhar".
  const vendidos = validos.filter((p) => Number(p.qtdVendida) > 0);
  const margens = vendidos.map((p) => Math.round(Number(p.margemPerc) || 0));
  const todosIguais = vendidos.length >= 2 && vendidos.length < MIN_PRODUTOS_RANKING
    && Math.max(...margens) - Math.min(...margens) <= 1;
  return list.map((p) => {
    // Tour v5 (285): prejuízo nunca é suavizado para "Acompanhar".
    if (p.prejuizo) return p;
    const vendeu = p.precoVenda > 0 && Number(p.qtdVendida) > 0;
    if (todosIguais && vendeu) return { ...p, suavizado: true };
    const ehRepensar = p.classificacao === 'Abacaxi' && classeExibidaBCG({ ...p, suavizado: false }) === 'Abacaxi';
    const margemIgual = Math.round(Number(p.margemPerc) || 0) === t;
    return ehRepensar && (poucos || margemIgual) ? { ...p, suavizado: true } : p;
  });
}

/**
 * Tour 14: rótulo de acessibilidade do cartão do Ranking. Fala o lucro de
 * cada venda (depois de contas, taxas e perdas; o mesmo % do resto do app),
 * não a margem bruta (dizia "margem 81%" ao lado de 15% no app).
 * @param {{ nome:string, margemVenda?:number|null }} p
 */
export function rotuloA11yRanking(p, classe, vendasTxt) {
  const partes = [p?.nome || 'Produto', classe];
  const m = Number(p?.margemVenda);
  if (p?.margemVenda != null && Number.isFinite(m)) {
    const pct = `${(Math.abs(m) * 100).toFixed(1).replace('.', ',')}%`;
    partes.push(m >= 0 ? `lucro de ${pct} por venda` : `prejuízo de ${pct} por venda`);
  }
  if (vendasTxt) partes.push(vendasTxt);
  return partes.filter(Boolean).join(', ');
}
