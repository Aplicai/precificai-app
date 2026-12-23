/**
 * Regras puras das reações da Precí (sem React): quais existem, quais podem
 * espelhar, quais funcionam pequenas (só o rosto) e a reação de cada momento.
 * Guia: docs/marketing/mascote/PRECI-REACOES.md. Testes: __tests__/preciReacoes.test.mjs
 */
import { REACOES } from './reacoesSvg';

/** Sinal que fica ao contrário se espelhar (cifrão, visto, Z, gráfico). */
export const SEM_ESPELHO = new Set(['lucro', 'certo', 'lista', 'grafico', 'sono', 'maquininha', 'cofrinho']);

/** Abaixo de ~72 px os objetos somem: estas funcionam só com o rosto. */
export const SO_ROSTO = new Set(['pisca', 'amor', 'uau', 'desconfia', 'preocupa', 'triste', 'chorando', 'bora',
  'feliz', 'rindo', 'tonta', 'timida', 'sapeca', 'emocionada', 'aliviada', 'assustada', 'brava',
  'curiosa', 'entediada', 'cansada', 'beijo', 'nao', 'estilosa']);

/**
 * Tour desktop v6 (070, 076, 078, 101): a plaquinha (feliz "R$ 1,49", fraco
 * "OPA, PREJUÍZO!", pensa "R$?") e o balãozinho do `falando` só se leem com a
 * Precí bem grande; o objeto na mão das outras some abaixo de ~72 px. Nesses
 * tamanhos ela troca pela reação de rosto mais parecida (mesmo sentimento).
 */
export const TAMANHO_PLACA_LEGIVEL = 112;
export const TAMANHO_OBJETO_LEGIVEL = 72;
export const COM_PLACA = new Set(['feliz', 'fraco', 'pensa', 'falando']);
/** Sem nada na mão: funcionam em qualquer tamanho. */
const SEM_OBJETO = new Set([...SO_ROSTO, 'festa', 'ops', 'acena', 'comadre', 'estudiosa', 'aponta']);
/** Rosto mais parecido de cada reação com objeto (o resto vira `pisca`). */
export const ROSTO_PARECIDO = {
  feliz: 'estilosa', fraco: 'triste', pensa: 'curiosa', falando: 'pisca',
  trofeu: 'uau', lucro: 'uau', certo: 'estilosa', presente: 'uau', medalha: 'uau', meta: 'uau',
  chegada: 'uau', decola: 'uau', cresce: 'uau', fogo: 'uau', balao: 'uau',
  favorita: 'amor', obrigada: 'amor', atencao: 'curiosa', lembrete: 'curiosa',
  espera: 'cansada', sono: 'cansada', anuncia: 'bora',
};

/** A reação que funciona no tamanho pedido (px). */
export function reacaoNoTamanho(k, tamanho) {
  const r = reacaoValida(k);
  const t = Number(tamanho) || 0;
  if (COM_PLACA.has(r)) return t >= TAMANHO_PLACA_LEGIVEL ? r : ROSTO_PARECIDO[r];
  if (t >= TAMANHO_OBJETO_LEGIVEL || SEM_OBJETO.has(r)) return r;
  return ROSTO_PARECIDO[r] || 'pisca';
}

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
  excluir: 'triste', descartar: 'triste', sair: 'acena', excluirConta: 'chorando',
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
