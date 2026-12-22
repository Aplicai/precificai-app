/**
 * Linha de item da receita do produto (ingrediente, receita base, embalagem).
 *
 * No celular de 360dp a linha em tabela (Qtd 56 + Un 28 + Custo 94 + ✕ 32 +
 * espaços) deixava ~40dp para o nome: "Chocolate em pó" saía "Choc…". Quando o
 * nome teria menos de LARGURA_MIN_NOME, ou a fonte do sistema está aumentada,
 * a linha empilha: 1ª linha o nome inteiro (e a marca), 2ª linha Qtd, Un,
 * Custo e ✕ alinhados à direita. No computador a tabela continua igual.
 * Puro (testado em __tests__/linhaItemReceita.test.mjs).
 */

export const LARGURA_MIN_NOME = 120;

// Medidas da tela (ProdutoFormScreen): margem da tela (layout.screenX 24),
// padding (12) e borda (1) do Card, padding da linha (8), colunas fixas e gaps.
export const MEDIDAS_LINHA = Object.freeze({
  margemTela: 24,
  paddingCard: 12,
  bordaCard: 1,
  paddingLinha: 8,
  qtd: 56,
  un: 28,
  custo: 94, // 92 + marginLeft 2
  remover: 32,
  gap: 6,
  colunas: 5, // nome, qtd, un, custo, ✕ → 4 gaps
  respiroNome: 4,
});

/** Largura (dp) que sobra para o nome na linha em tabela. */
export function larguraNomeNaLinha(larguraTela, m = MEDIDAS_LINHA) {
  const w = Number(larguraTela);
  if (!(w > 0)) return 0;
  const laterais = 2 * (m.margemTela + m.paddingCard + m.bordaCard + m.paddingLinha);
  const fixas = m.qtd + m.un + m.custo + m.remover;
  const gaps = (m.colunas - 1) * m.gap;
  return Math.max(0, w - laterais - fixas - gaps - m.respiroNome);
}

/**
 * Empilhar os itens? Nunca no computador; no celular/tablet quando o nome teria
 * menos de LARGURA_MIN_NOME ou a fonte do sistema está acima de 100%.
 */
export function deveEmpilharItens({ larguraTela, fontScale = 1, isDesktop = false } = {}) {
  if (isDesktop) return false;
  const escala = Number(fontScale);
  if (Number.isFinite(escala) && escala > 1) return true;
  return larguraNomeNaLinha(larguraTela) < LARGURA_MIN_NOME;
}

/**
 * Nome no modo empilhado: até 3 linhas na largura toda, quebra só entre
 * palavras (sem cortar no meio da palavra).
 */
export const NOME_EMPILHADO = Object.freeze({
  numberOfLines: 3,
  ellipsizeMode: 'tail',
  textBreakStrategy: 'simple',
  android_hyphenationFrequency: 'none',
});
