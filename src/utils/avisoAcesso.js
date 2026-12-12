/**
 * avisoAcesso — textos dos avisos de teste grátis / só leitura / pagamento que
 * não passou (puro, testável). Usado por src/components/AcessoAviso.js.
 *
 * `vende` = o app pode vender a assinatura aqui (navegador). No app instalado
 * (Google Play / App Store) os textos não pedem para assinar nem pagar: só
 * informam a situação (ver vendaNoAppRegras.js).
 */
import { DIAS_AVISO_FORTE, textoDiasRestantes } from './acesso';
import { calcPagamentoFalhou, textosPagamentoFalhou } from './pagamentoFalhou';
import { AVISO_EM_BREVE } from './vendaNoAppRegras';
import { EMPRESA } from '../config/empresa';

/**
 * Caminho neutro para quem está no app instalado com o pagamento recusado ou o
 * plano anual vencendo: falar com o suporte por e-mail (sem preço nem link de
 * pagamento — permitido pela loja). Os avisos com `suporte: true` mostram o
 * botão "Falar com o suporte".
 */
export const ROTULO_SUPORTE = 'Falar com o suporte';
export function urlSuporte(assunto = 'Ajuda com minha conta') {
  return `mailto:${EMPRESA.email}?subject=${encodeURIComponent(assunto)}`;
}

/** Textos e cor do aviso para a situação atual; null = nada a avisar. */
export function montarAviso(acesso, planStatus, planExpiresAt, vende = true, origem = null) {
  // Assinatura da Google Play com a cobrança recusada: quem resolve é a loja
  // (trocar o cartão lá). Assinar de novo aqui daria "já assinado".
  const daLoja = origem === 'google_play' || origem === 'app_store';
  if (daLoja) {
    const pfLoja = acesso.modo === 'leitura'
      ? (acesso.motivo === 'pagamento_falhou' ? { expirou: true } : null)
      : calcPagamentoFalhou({ status: planStatus, expiresAt: planExpiresAt });
    if (pfLoja) {
      const venc = !pfLoja.expirou && pfLoja.venceEm ? pfLoja.venceEm.toLocaleDateString('pt-BR') : '';
      const faixa = pfLoja.expirou
        ? 'O pagamento na Google Play não passou e a conta está só para leitura.'
        : `O pagamento na Google Play não passou. O Pro continua${venc ? ` até ${venc}` : ' por poucos dias'}.`;
      return {
        tom: 'erro',
        faixa,
        titulo: 'O pagamento na Google Play não passou',
        mensagem: `${faixa} Atualize a forma de pagamento em Play Store › Pagamentos e assinaturas.`,
        popupDiario: false,
        loja: true,
      };
    }
  }
  if (acesso.modo === 'leitura') {
    if (acesso.motivo === 'pagamento_falhou') {
      if (!vende) {
        return {
          tom: 'erro',
          faixa: 'Seu pagamento não passou. A conta está só para leitura.',
          titulo: 'Seu pagamento não passou',
          mensagem: 'A conta está só para leitura. Seus produtos e preços continuam salvos e você pode consultá-los. Se precisar de ajuda, fale com o suporte.',
          popupDiario: false,
          suporte: true,
          assuntoSuporte: 'Meu pagamento não passou',
        };
      }
      const t = textosPagamentoFalhou({ expirou: true, venc: '' });
      return { tom: 'erro', faixa: 'Seu pagamento não passou. A conta está só para leitura.', titulo: t.titulo, mensagem: t.mensagem, popupDiario: true };
    }
    if (!vende) {
      return {
        tom: 'erro',
        faixa: 'Seu teste grátis acabou. Você pode ver tudo, mas não criar nem editar.',
        titulo: 'Seu teste grátis acabou',
        mensagem: `Seus ingredientes, produtos e preços continuam salvos e você pode consultá-los. Criar e editar faz parte do plano Pro. ${AVISO_EM_BREVE}`,
        popupDiario: false,
      };
    }
    return {
      tom: 'erro',
      faixa: 'Seu teste grátis acabou. Você pode ver tudo, mas para editar precisa assinar.',
      titulo: 'Seu teste grátis acabou',
      mensagem: 'Seus ingredientes, produtos e preços continuam salvos e você pode consultá-los. Para criar e editar de novo, assine o Pro.',
      popupDiario: true,
    };
  }
  if (acesso.modo === 'teste') {
    const prazo = textoDiasRestantes(acesso.diasRestantes);
    return {
      tom: acesso.diasRestantes <= DIAS_AVISO_FORTE ? 'alerta' : 'leve',
      faixa: vende
        ? `Teste grátis: ${prazo}. Depois, a conta fica só para leitura até você assinar.`
        : `Teste grátis: ${prazo}. Depois, a conta fica só para leitura.`,
      chip: `Teste grátis: ${prazo}`,
      titulo: vende ? 'Continue com tudo liberado' : 'Teste grátis',
      mensagem: vende
        ? `Seu teste grátis termina em breve (${prazo}). Assine o Pro para continuar criando e editando sem interrupção.`
        : `Seu teste grátis termina em breve (${prazo}). Depois, a conta fica só para leitura. ${AVISO_EM_BREVE}`,
      popupDiario: false,
    };
  }
  // Pago, mas a cobrança venceu e ainda está no período pago.
  const pf = calcPagamentoFalhou({ status: planStatus, expiresAt: planExpiresAt });
  if (pf && !pf.expirou) {
    const venc = pf.venceEm ? pf.venceEm.toLocaleDateString('pt-BR') : '';
    if (!vende) {
      const faixa = `Seu pagamento não passou. O plano Pro continua${venc ? ` até ${venc}` : ' por poucos dias'}.`;
      return { tom: 'erro', faixa, titulo: 'Seu pagamento não passou', mensagem: faixa, popupDiario: false, suporte: true, assuntoSuporte: 'Meu pagamento não passou' };
    }
    const t = textosPagamentoFalhou({ expirou: false, venc });
    return { tom: 'erro', faixa: t.faixa, titulo: t.titulo, mensagem: t.mensagem, popupDiario: true };
  }
  return null;
}
