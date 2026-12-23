/**
 * Reação da Precí em cada tela vazia (EmptyState comPreci="<tela>") e na busca
 * sem resultado. Comentário 332 do Tour v5 (Erick, 23/12/2026): cada tela com
 * a reação que combina com ela, das 80 de docs/marketing/mascote/PRECI-REACOES.md.
 * Sem React: __tests__/preciCadastros.test.mjs.
 */
import { reacaoDe } from './reacoes';

/** Reação da Precí em cada tela vazia (as 80 de PRECI-REACOES.md). */
export const REACAO_DO_VAZIO = {
  ingredientes: 'feira',
  receitas: 'cozinha',
  embalagens: 'caixa',
  produtos: 'bora',
  combos: 'presente',
  lista_compras: 'lista',
  atualizar_precos: 'lupa',
  delivery_precos: 'entrega',
  delivery_produtos: 'entrega',
  plataformas: 'celular',
  comparativo: 'grafico',
  estoque: 'caixa',
  caixa: 'maquininha',
  fornecedores: 'feira',
  relatorio: 'grafico',
  relatorio_sem_preco: 'lupa',
  relatorio_sem_vendas: 'maquininha',
  simulador: 'calcula',
  sem_conexao: 'espera',
  busca: 'semResultado',
};

export function reacaoDoVazio(tela) {
  return reacaoDe(REACAO_DO_VAZIO[tela] || 'acena');
}

