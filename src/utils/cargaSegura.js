/**
 * Tour 12 (H10i/H10g): regras puras de "carga com erro" usadas pelas telas.
 *
 * Regra geral: falha de leitura NUNCA vira "conta vazia". Uma decisão de
 * "conta nova/sem dados" (atalhos de conta nova, Jornada, onboarding, seed de
 * padrões) só vale depois de uma carga que deu certo.
 */

export const MSG_SEM_CONEXAO = 'Sem conexão com o servidor. Seus dados estão salvos. Toque em “Tentar de novo”.';

/** Depois deste tempo carregando, a tela mostra o aviso de conexão (sem cancelar a carga). */
export const PRAZO_AVISO_CARGA_MS = 10000;

/** Prazo de uma carga inteira de tela (ex.: Atualizar preços) antes do estado de erro. */
export const PRAZO_CARGA_MS = 12000;

/**
 * Os números da Home podem decidir o que mostrar ("comece aqui", atalhos de
 * conta nova, painel)? Só com pelo menos uma carga boa. Um erro depois dela
 * mantém o último conteúdo bom na tela (com o banner de erro por cima).
 */
export function dadosOkHome({ loading, carregouOk } = {}) {
  return !loading && !!carregouOk;
}

/**
 * Corre `promessa` contra um prazo. Estourou → rejeita com um erro de prazo
 * (a tela cai no próprio estado de erro com "Tentar de novo"). A promessa
 * original segue rodando; o resultado tardio é ignorado por quem chamou.
 */
export function comPrazo(promessa, ms = PRAZO_CARGA_MS, mensagem = MSG_SEM_CONEXAO) {
  let timer = null;
  const prazo = new Promise((_, rej) => {
    timer = setTimeout(() => {
      const e = new Error(mensagem);
      e.name = 'PrazoEsgotado';
      e.prazoEsgotado = true;
      rej(e);
    }, ms);
  });
  return Promise.race([Promise.resolve(promessa), prazo]).finally(() => clearTimeout(timer));
}
