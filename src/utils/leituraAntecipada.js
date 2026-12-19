/**
 * Leitura começada antes de quem vai usá-la existir (tour 16, rodada 17).
 *
 * A Jornada ("Seu próximo passo") só monta depois que a Home termina de
 * carregar, e só então começava a ler: o cartão chegava ~1-2 s depois do
 * resto. A Home agora começa a leitura da Jornada junto com a dela
 * (`iniciar`); a Jornada, ao montar, pega essa leitura (`tomar`) em vez de
 * ler de novo. Uma leitura é usada uma vez só e vale por `validadeMs`;
 * `descartar` joga fora (dado mudou no meio do caminho).
 *
 * Puro: `ler` é a função que lê (async); `agora` é injetável para teste.
 */
export function criarLeituraAntecipada({ ler, validadeMs = 10000, agora = () => Date.now() } = {}) {
  let atual = null; // { promessa, em }
  return {
    /**
     * Começa a ler (se já há uma leitura válida da mesma `chave`, reaproveita).
     * Tour 19 (rodada 20): `chave` = id da conta. A leitura de uma conta nunca
     * responde para outra (link mágico trocando de conta na abertura a frio).
     * → promessa.
     */
    iniciar(chave = null) {
      if (atual && atual.chave === chave && agora() - atual.em <= validadeMs) return atual.promessa;
      const promessa = Promise.resolve().then(() => ler());
      // Erro na leitura antecipada não vira rejeição sem dono.
      promessa.catch(() => {});
      atual = { promessa, em: agora(), chave };
      return promessa;
    },
    /** A leitura antecipada ainda válida desta `chave` (e a esquece), ou null. */
    tomar(chave = null) {
      const a = atual;
      atual = null;
      if (!a || a.chave !== chave || agora() - a.em > validadeMs) return null;
      return a.promessa;
    },
    descartar() { atual = null; },
    get pendente() { return !!atual; },
  };
}
