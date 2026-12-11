/**
 * planGate.js — recusa do SERVIDOR por causa do plano (puro, testável).
 *
 * Desde 2026-10-16 o Postgres também confere o plano (migration
 * 20261016120000_plano_no_servidor.sql): gravar no módulo Delivery exige Pro,
 * e passar de 5 produtos/combos no Grátis era recusado. Desde 10/12/2026 a
 * recusa significa conta só leitura (fim do teste grátis ou pagamento vencido). A recusa chega como erro
 * 42501 ("new row violates row-level security policy" ou "limite_do_plano").
 *
 * O app já bloqueia antes com o popup de upgrade; isto só cobre o caso em que
 * o app achou que podia (plano em cache vencido, duas abas, resposta
 * adulterada) e o servidor disse não. Em vez de "Erro ao salvar em
 * delivery_config: new row violates…", a pessoa lê o motivo real.
 */

import { semVenda, MSG_SOMENTE_LEITURA_APP } from './vendaNoAppRegras';

// Desde 10/12/2026 não existe mais plano Grátis: depois do teste de 7 dias a
// conta fica só leitura (migration 20261210120000_teste_gratis.sql). Recusa
// do servidor = conta só leitura, em qualquer tabela.
export const MSG_SOMENTE_LEITURA =
  'Sua conta está só para leitura. Assine o Pro para voltar a editar '
  + '(se já assinou, atualize a página).';

// Nome antigo mantido para quem já importava.
export const MSG_RECURSO_PRO = MSG_SOMENTE_LEITURA;

/** O erro (do PostgREST ou já traduzido pelo wrapper) é recusa por plano? */
export function isPlanRejection(err) {
  if (!err) return false;
  if (err.planRejected === true) return true;
  if (String(err.code || '') === '42501') return true;
  const msg = String(err.message || '');
  return /row-level security|limite_do_plano|somente_leitura/i.test(msg);
}

/** Mensagem amigável pra recusa por plano ao gravar em `table`. */
export function planRejectionMessage(_table) {
  // App instalado: sem "Assine" (política das lojas; ver vendaNoAppRegras).
  return semVenda(MSG_SOMENTE_LEITURA, MSG_SOMENTE_LEITURA_APP);
}

/** Erro pronto pra lançar: mensagem amigável + marca `planRejected`. */
export function planRejectionError(table) {
  const e = new Error(planRejectionMessage(table));
  e.planRejected = true;
  e.code = '42501';
  e.table = table;
  return e;
}

/**
 * Pra blocos catch das telas: se foi o plano, devolve a mensagem amigável que
 * o wrapper montou; senão, a mensagem genérica da própria tela.
 */
export function mensagemErroSalvar(err, fallback) {
  if (isPlanRejection(err)) {
    return err?.planRejected && err?.message ? err.message : planRejectionMessage();
  }
  return fallback;
}
