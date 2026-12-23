/**
 * Regras puras da Precí no app, fase A (.specs/plans/preci-no-app.design.md):
 * quando a companheira aparece, quando vira o rostinho, onde fica, a pose de
 * cada passo da Entrada e o pulinho. Sem React/RN: __tests__/preci.test.mjs.
 */

export const POSES = ['parada', 'acenando', 'pulando', 'comemorando', 'falando', 'pensando', 'fraco'];

/** Minimizado fica salvo no aparelho (AsyncStorage). */
export const CHAVE_MINIMIZADA = 'preci_companheira_minimizada';

/** Largura da companheira ao lado do formulário (computador). */
export const LARGURA_LATERAL = 230;
/** A partir daqui a sobra ao lado da coluna da Entrada (520) cabe a companheira. */
export const LARGURA_AO_LADO = 1100;
/** Tela mais baixa que isso: só o rostinho (o balão tomaria a área do campo). */
export const ALTURA_MINIMA_BALAO = 600;

/**
 * A 1ª entrada já foi feita? Linha 'entrada' concluída ou o que os dados
 * provam (missoesDerivadas: contas antigas). Leitura com erro → null (não sabe).
 */
export function entradaFeita(jornada, derivadas) {
  if (!jornada || jornada.erro) return null;
  const c = jornada.concluidas instanceof Set ? jornada.concluidas : new Set(jornada.concluidas || []);
  if (c.has('entrada')) return true;
  if (derivadas && (derivadas instanceof Set ? derivadas.has('entrada') : [].concat(derivadas).includes('entrada'))) return true;
  return false;
}

/**
 * A companheira do canto existe na Entrada completa (1º preço), em conta
 * que ainda não tem preço, e no "Próximo produto". Sem saber (null) não aparece: nunca pisca na tela.
 * Telas do cardápio e da receita base têm listas e botões próprios: sem ela.
 */
export function companheiraVisivel({ pronto, leitura, modo, entradaFeita: feita, cardapio, base } = {}) {
  if (!pronto || leitura || cardapio || base) return false;
  // Tour v6 (133–135): no "Próximo produto" ela também acompanha (antes o
  // fluxo ficava sem Precí depois da 1ª tela).
  if (modo === 'proximo') return true;
  return modo === 'completo' && feita === false;
}

/**
 * Tour v6 (086): reação da companheira depois de comparar o preço certo com o
 * que a pessoa cobra hoje. lucro = lucro por unidade cobrando o preço de hoje
 * (lucroCobrando), quando se sabe.
 *  - 'perde': cobrando hoje dá prejuízo (pose 'fraco').
 *  - 'apertado': cobra menos que o preço certo (ou empata), sem prejuízo.
 *  - 'ganha': cobra o preço certo ou mais.
 */
export function reacaoDaComparacao({ cobrado, certo, lucro } = {}) {
  const c = Number(cobrado);
  const p = Number(certo);
  if (!(c > 0) || !Number.isFinite(c)) return null;
  if (lucro != null && Number.isFinite(Number(lucro)) && Math.round(Number(lucro) * 100) < 0) return 'perde';
  if (p > 0 && Math.round((p - c) * 100) >= 1) return 'apertado';
  if (lucro != null && Math.round(Number(lucro) * 100) === 0) return 'apertado';
  return 'ganha';
}

/** Na Home, a Precí fica no cartão só enquanto falta missão. */
export function preciNaJornada(proximaMissao) {
  return !!proximaMissao;
}

/**
 * 'balao' (Precí + fala) ou 'rostinho' (só o rosto, que reabre o balão).
 * Teclado aberto ou tela baixa encolhem; ao lado do formulário (computador)
 * o teclado não cobre nada.
 */
export function formaDaCompanheira({ minimizada = false, tecladoAberto = false, alturaTela = 800, aoLado = false } = {}) {
  if (minimizada) return 'rostinho';
  if (aoLado) return 'balao';
  if (tecladoAberto) return 'rostinho';
  if (Number(alturaTela) > 0 && Number(alturaTela) < ALTURA_MINIMA_BALAO) return 'rostinho';
  return 'balao';
}

/** Folga entre a companheira e a coluna (24) e a borda da área (12). */
export const FOLGA_LATERAL = 36;

/**
 * 'lado' (computador largo: na sobra ao lado da coluna) ou 'base' (faixa no
 * fluxo, acima do rodapé: nunca por cima do conteúdo).
 * Tour desktop final (109–111): decide pela ÁREA da tela (no computador ela
 * fica dentro da sidebar, então é a janela menos a sidebar), não pela janela,
 * e pela largura real da coluna (760 no computador). Só vai ao lado quando a
 * sobra comporta a companheira inteira.
 * @param {number} largura largura da área onde a tela é desenhada
 * @param {number} [larguraColuna=520]
 */
export function lugarDaCompanheira(largura, larguraColuna = 520) {
  const area = Number(largura) || 0;
  const coluna = Number(larguraColuna) || 520;
  const sobra = (area - coluna) / 2;
  return sobra >= LARGURA_LATERAL + FOLGA_LATERAL ? 'lado' : 'base';
}

const POSE_DO_PASSO = {
  inicio: 'acenando',
  buscando: 'parada',
  receitaPronta: 'comemorando',
  resultado: 'comemorando',
};

export function poseDaEntrada(passo) {
  return POSE_DO_PASSO[passo] || 'falando';
}

/** Uma camada entrou no preço (mudou pelo menos 1 centavo e o preço existe). */
export function deuPulinho(precoAntes, precoDepois) {
  const a = Number(precoAntes);
  const d = Number(precoDepois);
  if (!Number.isFinite(a) || !Number.isFinite(d) || d <= 0) return false;
  return Math.abs(d - a) >= 0.01;
}

export async function lerMinimizada(storage) {
  try {
    if (!storage) return false;
    return (await storage.getItem(CHAVE_MINIMIZADA)) === '1';
  } catch (_) {
    return false;
  }
}

export async function salvarMinimizada(storage, valor) {
  try {
    if (storage) await storage.setItem(CHAVE_MINIMIZADA, valor ? '1' : '0');
  } catch (_) { /* fica só nesta sessão */ }
}

// ── Fase B: "Opa, prejuízo!" (produto no prejuízo) ──────────────────────────
// .specs/plans/preci-interacoes.md. No máximo 1 vez por sessão do app (o
// flag é do módulo: volta a valer quando o app abre de novo). Só na lista de
// Produtos, sem a pessoa no meio de uma tarefa.

/** Prejuízo por venda abaixo disso (meio centavo) conta. Mesmo corte de relatorios.vendeNoPrejuizo. */
export const PREJUIZO_MINIMO = -0.005;

let toFracoMostrado = false;
export function toFracoJaMostrado() { return toFracoMostrado; }
export function marcarToFracoMostrado() { toFracoMostrado = true; }
/** Só para testes. */
export function _zerarToFraco() { toFracoMostrado = false; }

/**
 * Produto no prejuízo: tem receita, tem preço e o lucro por venda (tudo
 * descontado, igual à linha vermelha "Prejuízo de" da lista) é negativo.
 * Sem preço ou sem receita não é prejuízo: é pendência (outra fala).
 */
export function produtoNoPrejuizo(p) {
  if (!p || p.semReceita) return false;
  const preco = Number(p.precoVenda != null ? p.precoVenda : p.preco_venda);
  const lucro = p.lucro == null ? NaN : Number(p.lucro);
  return Number.isFinite(preco) && preco > 0 && Number.isFinite(lucro) && lucro < PREJUIZO_MINIMO;
}

/** O que mais perde por venda (empate: o primeiro da lista). null se nenhum. */
export function produtoMaisFraco(produtos) {
  let pior = null;
  for (const p of Array.isArray(produtos) ? produtos : []) {
    if (!produtoNoPrejuizo(p) || p.id == null || !String(p.nome || '').trim()) continue;
    if (!pior || Number(p.lucro) < Number(pior.lucro)) pior = p;
  }
  return pior ? { id: pior.id, nome: String(pior.nome).trim(), lucro: Number(pior.lucro) } : null;
}

/**
 * Mostra o "Opa, prejuízo!" agora? Devolve o produto ({ id, nome, lucro }) ou null.
 * Nunca: já mostrou nesta sessão, carregando, erro de carga ou lista do cache
 * (sem conexão: erro técnico), selecionando em massa, buscando ou filtrando
 * (a pessoa está no meio de uma tarefa), ou conta só leitura.
 */
export function toFracoAgora({
  jaMostrou = false, produtos, carregando = false, erro = false, offline = false,
  selecionando = false, buscando = false, filtrando = false, leitura = false,
} = {}) {
  if (jaMostrou || carregando || erro || offline || selecionando || buscando || filtrando || leitura) return null;
  return produtoMaisFraco(produtos);
}
