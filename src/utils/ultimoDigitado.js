/**
 * Tour 20 (rodada 21): digitar "3,27" e tocar em voltar na hora gravava 3,20.
 * O último toque ainda não tinha virado render (o `formRef` é espelhado no
 * render e o timer do autosave só é reagendado no efeito seguinte), então a
 * saída achava "nada pendente" ou gravava o texto anterior.
 *
 * Aqui: o texto digitado entra no ref NA HORA (no onChangeText), e a saída
 * decide gravar comparando o que está no ref com o que já foi gravado — sem
 * depender de haver um timer agendado. Puro (testado em rodada21.test.mjs).
 */

/** Novo objeto do form com `campo` = `texto` (o último digitado vale). */
export function comCampo(form, campo, texto) {
  return { ...(form || {}), [campo]: texto };
}

/**
 * Na saída da tela: grava agora? avisa as outras telas quando terminar?
 * - `pendentes`: { registro, composicao } calculado do ref mais recente
 *   (null = não deu para comparar → grava por segurança);
 * - `timerAgendado`: havia autosave esperando o debounce;
 * - `emVoo`: uma gravação do mesmo registro ainda está rodando.
 */
export function decidirGravacaoNaSaida({ pendentes, timerAgendado = false, emVoo = false } = {}) {
  const temPendente = pendentes == null ? true : !!(pendentes.registro || pendentes.composicao);
  const gravar = temPendente || !!timerAgendado;
  return { gravar, avisar: gravar || !!emVoo };
}
