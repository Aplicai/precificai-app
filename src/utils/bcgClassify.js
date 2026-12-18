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

// Recebe a lista de produtos/combos já com custo, margem e quantidade vendida no
// mês de referência. Devolve a MESMA lista com `classificacao` preenchida.
export function classificarMatrizBCG(items) {
  const list = items || [];
  const validItems = list.filter((p) => p.precoVenda > 0);

  // Menos de 2 produtos válidos: não há base para mediana/quadrantes.
  if (validItems.length < 2) {
    return list.map((p) => ({ ...p, classificacao: 'Quebra-Cabeça' }));
  }

  // Sessão 28.25: produto SEM venda não pode virar Estrela/Cavalo. Só entram na
  // mediana de vendas os itens COM venda > 0.
  const itensComVenda = validItems.filter((p) => p.qtdVendida > 0);
  const medianaVendas = itensComVenda.length > 0
    ? median(itensComVenda.map((p) => p.qtdVendida))
    : 0;
  const medianaMargem = median(validItems.map((p) => p.margemPerc));

  return list.map((p) => {
    const altaMargem = p.margemPerc >= medianaMargem;
    // Sessão 28.73 (B2): eixo de VENDAS usa `>` ESTRITO — item exatamente na
    // mediana conta como baixa venda, evitando clusters na mediana inflarem
    // "alta venda". Margem mantém `>=` (empate conta como alta).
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
  return median(validItems.map((p) => p.margemPerc));
}

// 'negativa' (< 0), 'alta' (>= mediana, igual à classificação) ou 'baixa'.
export function nivelMargemBCG(margemPerc, medianaMargem) {
  const m = Number(margemPerc);
  if (!Number.isFinite(m) || m < 0) return 'negativa';
  return m >= medianaMargem ? 'alta' : 'baixa';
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
    return `Vendeu menos que os outros (${un}); ${leva}, ${comparacao}. Com tão poucos produtos para comparar, ainda não dá para dizer que ele vai mal: acompanhe as vendas nos próximos meses.`;
  }
  switch (item.classificacao) {
    case 'Estrela':
      return `Vendeu bem (${un}) e ${leva}, ${comparacao}. Continue investindo nele!`;
    case 'Cavalo de Batalha':
      return `Vendeu bem (${un}), mas ${leva}, ${comparacao}. Tente reduzir custos ou subir o preço aos poucos.`;
    case 'Quebra-Cabeça':
      return `Vendeu pouco (${un}), mas ${leva}, ${comparacao}. Divulgue mais ou crie combos com ele.`;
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
  return list.map((p) => {
    const ehRepensar = p.classificacao === 'Abacaxi' && classeExibidaBCG({ ...p, suavizado: false }) === 'Abacaxi';
    const margemIgual = Math.round(Number(p.margemPerc) || 0) === t;
    return ehRepensar && (poucos || margemIgual) ? { ...p, suavizado: true } : p;
  });
}
