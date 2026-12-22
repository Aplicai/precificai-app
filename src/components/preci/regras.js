/**
 * Regras puras da Precí no app, fase A (.specs/plans/preci-no-app.design.md):
 * quando a companheira aparece, quando vira o rostinho, onde fica, a pose de
 * cada passo da Entrada e o pulinho. Sem React/RN: __tests__/preci.test.mjs.
 */

export const POSES = ['parada', 'acenando', 'pulando', 'comemorando', 'falando'];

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
 * A companheira do canto só existe na Entrada completa (1º preço), em conta
 * que ainda não tem preço. Sem saber (null) não aparece: nunca pisca na tela.
 * Telas do cardápio e da receita base têm listas e botões próprios: sem ela.
 */
export function companheiraVisivel({ pronto, leitura, modo, entradaFeita: feita, cardapio, base } = {}) {
  return !!pronto && !leitura && modo === 'completo' && feita === false && !cardapio && !base;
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

/** 'lado' (computador largo: na sobra ao lado da coluna) ou 'base' (acima do rodapé). */
export function lugarDaCompanheira(largura) {
  return Number(largura) >= LARGURA_AO_LADO ? 'lado' : 'base';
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
