/**
 * pagamentoFalhou — "a cobrança do plano venceu sem pagamento?" (10/12/2026)
 *
 * O asaas-webhook marca a assinatura como past_due quando a cobrança vence
 * (cartão recusado, Pix não pago). Enquanto a validade não passa, a conta
 * segue no plano pago; depois, cai para o grátis. Antes disto o app não dizia
 * nada: quem tinha o cartão recusado nem sabia.
 *
 * Funções puras pra dar pra testar com data fixa.
 */

/**
 * @param {object} p
 * @param {string|null} p.status     status da assinatura (subscriptions.status)
 * @param {string|null} p.expiresAt  ISO da validade
 * @param {Date|number} [p.agora]
 * @returns {null | { expirou: boolean, venceEm: Date|null }}
 *   null = não avisar. `expirou` = a conta já está no grátis.
 */
export function calcPagamentoFalhou({ status, expiresAt, agora } = {}) {
  if (status !== 'past_due') return null;
  const now = agora instanceof Date ? agora.getTime() : (Number.isFinite(agora) ? agora : Date.now());
  const vence = expiresAt ? new Date(expiresAt) : null;
  if (vence && !Number.isFinite(vence.getTime())) return { expirou: false, venceEm: null };
  return { expirou: !!vence && vence.getTime() <= now, venceEm: vence };
}

/** Dia local "AAAA-MM-DD" (o popup aparece uma vez por dia). */
export function diaLocal(agora = new Date()) {
  const d = agora instanceof Date ? agora : new Date(agora);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Mostra o popup se ainda não mostrou hoje. */
export function devePopup(ultimoDia, agora = new Date()) {
  return ultimoDia !== diaLocal(agora);
}

/** Textos do aviso. `venc` = data já formatada (dd/mm/aaaa) ou vazio. */
export function textosPagamentoFalhou({ expirou, venc }) {
  return {
    faixa: expirou
      ? 'Seu pagamento não passou e a conta está só para leitura.'
      : `Seu pagamento não passou. O plano Pro continua${venc ? ` até ${venc}` : ' por poucos dias'}.`,
    titulo: 'Seu pagamento não passou',
    mensagem: expirou
      ? 'A cobrança do plano Pro venceu sem pagamento e a conta está só para leitura. Seus produtos e preços continuam salvos e você pode consultá-los. Pague com outro cartão ou no Pix para voltar a editar.'
      : `A cobrança do plano Pro venceu sem pagamento. No cartão, isso costuma ser cartão vencido, trocado ou sem limite. Pague com outro cartão ou no Pix para não perder o Pro${venc ? ` em ${venc}` : ''}.`,
  };
}
