/**
 * acesso — teste grátis de 7 dias e modo só leitura (10/12/2026).
 *
 * Espelho de public.pode_gravar (migration 20261210120000_teste_gratis.sql):
 *   pago           → tudo liberado
 *   no teste       → tudo liberado (como Pro) até `testeAte`
 *   depois         → SÓ LEITURA: vê e apaga, mas não cria nem edita
 * A data do fim do teste vem do servidor (rpc meu_acesso), para não duplicar a
 * data de lançamento aqui.
 *
 * `testeAte === undefined` = o servidor ainda não tem a regra (migration não
 * aplicada) ou não respondeu: modo 'legado', sem bloquear nada. O servidor
 * barra de qualquer forma quando a regra existir.
 *
 * Funções puras pra dar pra testar com data fixa.
 */

import { vendeNoApp } from './vendaNoAppRegras';

const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * A partir de quantos dias restantes o aviso do teste aparece (faixa em todas
 * as telas). 17/12/2026: só no último dia (antes 2); nos outros dias o teste
 * fica em silêncio — o bloqueio no 8º dia continua igual.
 */
export const DIAS_AVISO_FORTE = 1;

/**
 * @param {object} p
 * @param {boolean} p.pago           tem plano pago (servidor, ou regra do cliente)
 * @param {string|null|undefined} p.testeAte  ISO do fim do teste; undefined = desconhecido
 * @param {string|null} [p.status]   subscriptions.status (past_due = pagamento falhou)
 * @param {Date|number} [p.agora]
 * @returns {{ modo: 'pago'|'teste'|'leitura'|'legado', diasRestantes?: number, testeAte?: Date, motivo?: 'teste_acabou'|'pagamento_falhou' }}
 */
export function calcAcesso({ pago, testeAte, status, agora } = {}) {
  if (pago) return { modo: 'pago' };
  if (testeAte === undefined) return { modo: 'legado' };
  const now = agora instanceof Date ? agora.getTime() : (Number.isFinite(agora) ? agora : Date.now());
  const fim = testeAte ? new Date(testeAte) : null;
  const t = fim ? fim.getTime() : NaN;
  if (Number.isFinite(t) && t > now) {
    return { modo: 'teste', testeAte: fim, diasRestantes: Math.max(1, Math.ceil((t - now) / DIA_MS)) };
  }
  return { modo: 'leitura', motivo: status === 'past_due' ? 'pagamento_falhou' : 'teste_acabou' };
}

/** "falta 1 dia" / "faltam 3 dias" */
export function textoDiasRestantes(dias) {
  return dias <= 1 ? 'falta 1 dia' : `faltam ${dias} dias`;
}

/** Mensagem do erro de gravação bloqueada (aparece em toasts e alerts das telas). */
export function mensagemSomenteLeitura(motivo) {
  // App instalado: informa sem pedir para assinar (política das lojas).
  if (!vendeNoApp()) {
    return motivo === 'pagamento_falhou'
      ? 'Seu pagamento não passou e a conta está só para leitura. Você pode consultar tudo, mas não criar nem editar.'
      : 'Seu teste grátis acabou e a conta está só para leitura. Você pode consultar tudo, mas não criar nem editar.';
  }
  return motivo === 'pagamento_falhou'
    ? 'Seu pagamento não passou e a conta está só para leitura. Assine para voltar a editar.'
    : 'Seu teste grátis acabou e a conta está só para leitura. Assine para voltar a editar.';
}

/**
 * Tabelas que o só leitura bloqueia (INSERT/UPDATE). Mesma lista da migration.
 * `configuracao` só no UPDATE: a linha padrão é criada sozinha ao abrir telas.
 */
export const TABELAS_BLOQUEADAS = new Set([
  'produtos', 'preparos', 'materias_primas', 'embalagens',
  'produto_ingredientes', 'produto_embalagens', 'produto_preparos',
  'preparo_ingredientes', 'preparo_subpreparos', 'preparo_embalagens',
  'categorias_produtos', 'categorias_insumos', 'categorias_preparos', 'categorias_embalagens',
  'embalagem_categoria_padrao',
  'delivery_config', 'produto_preco_delivery', 'delivery_produtos', 'delivery_produto_itens',
  'delivery_adicionais', 'delivery_combos', 'delivery_combo_itens',
  'despesas_fixas', 'despesas_variaveis', 'faturamento_mensal', 'historico_precos',
  'vendas', 'vendas_combos', 'fluxo_caixa_movimentos', 'dre_mensal', 'estoque_movimentos',
]);

/**
 * O comando SQL grava numa tabela bloqueada? (INSERT/UPDATE; DELETE é livre.)
 * @param {string} sql
 */
export function sqlBloqueadoNoSomenteLeitura(sql) {
  const s = String(sql || '').trim().replace(/\s+/g, ' ');
  let m = /^INSERT(?: OR \w+)? INTO "?(\w+)"?/i.exec(s);
  if (m) return TABELAS_BLOQUEADAS.has(m[1].toLowerCase());
  m = /^UPDATE "?(\w+)"?/i.exec(s);
  if (m) {
    const t = m[1].toLowerCase();
    return t === 'configuracao' || TABELAS_BLOQUEADAS.has(t);
  }
  return false;
}
