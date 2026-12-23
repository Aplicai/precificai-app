/**
 * Regras puras das reações da Precí (sem React): quais existem, quais podem
 * espelhar, quais funcionam pequenas (só o rosto) e a reação de cada momento.
 * Guia: docs/marketing/mascote/PRECI-REACOES.md. Testes: __tests__/preciReacoes.test.mjs
 */
import { REACOES } from './reacoesSvg';

/** Sinal que fica ao contrário se espelhar (cifrão, visto, Z, gráfico). */
export const SEM_ESPELHO = new Set(['lucro', 'certo', 'lista', 'grafico', 'sono', 'maquininha', 'cofrinho']);

/** Abaixo de ~72 px os objetos somem: estas funcionam só com o rosto. */
export const SO_ROSTO = new Set(['pisca', 'amor', 'uau', 'desconfia', 'preocupa', 'triste', 'bora',
  'feliz', 'rindo', 'tonta', 'timida', 'sapeca', 'emocionada', 'aliviada', 'assustada', 'brava',
  'curiosa', 'entediada', 'cansada', 'beijo', 'nao', 'estilosa']);

export function reacaoValida(k) {
  return REACOES.includes(k) ? k : 'dica';
}

export function podeEspelhar(k) {
  return !SEM_ESPELHO.has(k);
}

/**
 * Reação de cada momento do app (um lugar só: trocar aqui troca em todo o app).
 * Prejuízo de verdade é só 'fraco'.
 */
export const REACAO_DO_MOMENTO = {
  // Conversa
  dica: 'dica', ensina: 'aponta', lembrete: 'lembrete', pensa: 'pensa', ia: 'calcula',
  // Avisos
  validacao: 'atencao', valorEstranho: 'desconfia', apertado: 'preocupa', prejuizo: 'fraco',
  semResultado: 'ops', erroCamera: 'ops',
  // Despedidas e exclusões
  excluir: 'triste', descartar: 'triste', sair: 'acena', excluirConta: 'triste',
  // Comemorações
  salvou: 'certo', etapa: 'trofeu', festa: 'festa', meta: 'meta',
  // Assuntos
  financeiro: 'calcula', contas: 'anota', vendas: 'grafico', relatorio: 'grafico', ranking: 'medalha',
  ingredientes: 'feira', receitas: 'cozinha', produtos: 'lista', embalagens: 'caixa', combos: 'presente',
  delivery: 'entrega', whatsapp: 'celular', listaCompras: 'lista', nota: 'nota', cardapio: 'anota',
  simulador: 'balanca', tabela: 'lista', precos: 'lupa', fichas: 'estudiosa', estoque: 'caixa',
  perfil: 'acena', ajuda: 'falando', sobre: 'emocionada', plano: 'cofrinho', mais: 'pisca',
  login: 'acena', trilha: 'bora', espera: 'espera',
};

export function reacaoDe(momento) {
  return reacaoValida(REACAO_DO_MOMENTO[momento] || momento);
}
