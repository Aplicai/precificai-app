/**
 * Tour 12 (H10i/H10g): regras puras de "carga com erro" usadas pelas telas.
 *
 * Regra geral: falha de leitura NUNCA vira "conta vazia". Uma decisão de
 * "conta nova/sem dados" (atalhos de conta nova, Jornada, onboarding, seed de
 * padrões) só vale depois de uma carga que deu certo.
 */

export const MSG_SEM_CONEXAO = 'Sem conexão com o servidor. Seus dados estão salvos. Toque em “Tentar de novo”.';

/**
 * Tour 15 (rodada 16): sem nenhuma carga boa (nada na tela), "Seus dados estão
 * salvos" não faz sentido. Conta nova aberta sem internet lê isto.
 */
export const MSG_SEM_CONEXAO_SEM_DADOS = 'Sem conexão com o servidor. Assim que voltar, seus dados aparecem aqui.';

/** Texto da faixa de erro: com dados na tela (carga boa ou cache) ou sem nada. */
export function mensagemSemConexao({ temDados } = {}) {
  return temDados ? MSG_SEM_CONEXAO : MSG_SEM_CONEXAO_SEM_DADOS;
}

/** Sem nada na tela e sem conexão, a tela tenta de novo sozinha a cada tanto. */
export const PRAZO_NOVA_TENTATIVA_MS = 15000;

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

/**
 * Tour v6 (316/318): um padrão só para "sem internet" (a Precí 'espera' +
 * "Tentar de novo"); a faixa vermelha fica só para erro que não é de rede.
 * O erro é de conexão? Olha a mensagem, a info segura do wrapper
 * (DbReadError.info) e, se souber, se o aparelho está sem rede.
 * @param {Error|string|null} erro
 * @param {{ online?: boolean }} [opts] online=false (navigator.onLine) decide sozinho
 */
const PADRAO_REDE = /network request failed|failed to fetch|networkerror|load failed|sem conex|internet|offline|prazo esgotado|timed? ?out|econn|enotfound|socket hang up|fetch/i;
export function ehErroDeConexao(erro, { online } = {}) {
  if (online === false) return true;
  if (!erro) return false;
  if (erro.prazoEsgotado) return true;
  const partes = typeof erro === 'string' ? [erro] : [erro.message, erro.info, erro.name];
  return partes.some((p) => p && PADRAO_REDE.test(String(p)));
}

/** A fala da Precí sem internet: com algo na tela (cache/carga boa) ou sem nada. */
export function falaSemConexao({ temDados } = {}) {
  return temDados
    ? 'Fiquei sem internet, então mostro o que já tinha carregado até ela voltar.'
    : 'Fiquei sem internet agora, e assim que ela voltar eu mostro tudo aqui de novo.';
}

/** navigator.onLine no navegador; fora dele, não sabe (undefined). */
export function aparelhoOnline() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && typeof window !== 'undefined') return navigator.onLine;
  } catch { /* não sabe */ }
  return undefined;
}
