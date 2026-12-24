/**
 * Pulso de sucesso (rodada UX 1.0.1): depois de uma gravação CONFIRMADA o
 * botão cresce um pouco e volta (1 → 1,06 → 1 em 300 ms) e mostra "✓ Salvo"
 * por 1,2 s. Com "reduzir movimento" só troca o rótulo. Puro (testado em
 * __tests__/pulsoSucesso.test.mjs); o hook fica em src/hooks/usePulsoSucesso.js.
 */
export const ESCALA_PULSO = 1.06;
export const DURACAO_PULSO_MS = 300;
export const TEMPO_SALVO_MS = 1200;
export const ROTULO_SALVO = 'Salvo';

/**
 * Autosave de edição com entrada inválida (sem nome, quantidade/preço vazios):
 * não grava e devolve este valor, para o "Salvar e voltar" ficar na tela e
 * marcar o campo em vez de mostrar "Salvo".
 */
export const SALVAR_INVALIDO = 'invalido';

/** Resultado do autosave → 'invalido' | 'erro' (false) | 'ok' (o resto). */
export function desfechoDoSalvar(resultado) {
  if (resultado === SALVAR_INVALIDO) return 'invalido';
  if (resultado === false) return 'erro';
  return 'ok';
}

/** Etapas da escala (vazio com reduzir movimento). */
export function etapasDoPulso(reduzir) {
  if (reduzir) return [];
  const meio = DURACAO_PULSO_MS / 2;
  return [{ para: ESCALA_PULSO, ms: meio }, { para: 1, ms: meio }];
}

/**
 * Tour v8 (web d-light-44 / Android 37, 52, 79): com 300 ms (ou 0 com
 * "reduzir movimento") o "✓ Salvo" não chegava a ser visto antes de a tela
 * fechar. Agora o rótulo fica pelo menos 600 ms na tela, com ou sem movimento
 * (sem movimento: sem escala, mas o rótulo fica).
 */
export const SALVO_VISIVEL_MIN_MS = 600;

/** Quanto esperar antes de sair da tela depois do sucesso (o "✓ Salvo" precisa ser visto). */
export function esperaAntesDeSair(_reduzir) {
  return Math.max(SALVO_VISIVEL_MIN_MS, DURACAO_PULSO_MS);
}

/**
 * Espera cancelável (o tempo do pulso antes de sair da tela). `cancelar()`
 * deixa a promessa pendente para sempre: quem faz `await` (navegar, fechar)
 * não roda numa tela que já sumiu. ms 0 → resolve na hora.
 */
export function criarEspera(ms, { agendar = setTimeout, cancelar = clearTimeout } = {}) {
  let id = null;
  let cancelada = false;
  const promessa = new Promise((resolve) => {
    if (!ms) { resolve(); return; }
    id = agendar(() => { id = null; if (!cancelada) resolve(); }, ms);
  });
  return {
    promessa,
    cancelar() {
      cancelada = true;
      if (id != null) { cancelar(id); id = null; }
    },
  };
}

/** Rótulo, ícone e se aceita toque. Durante o "Salvo" não aceita toque (sem gravação dupla). */
export function estadoDoBotao({ texto, carregando = false, mostrandoSucesso = false, disabled = false } = {}) {
  if (mostrandoSucesso && !carregando) {
    return { rotulo: ROTULO_SALVO, icone: 'check', aceitaToque: false, esmaecido: false };
  }
  const inativo = !!(disabled || carregando);
  return { rotulo: texto, icone: null, aceitaToque: !inativo, esmaecido: inativo };
}

/**
 * O que cada nível de nivelDeAnimacao (src/utils/movimento.js) mostra numa
 * comemoração. `null` = ainda lendo o contador/preferência: nada anima.
 */
export function nivelDaComemoracao(nivel) {
  if (nivel === 'completa') return { confete: true, escala: true, gesto: 'completo' };
  if (nivel === 'discreta') return { confete: false, escala: false, gesto: 'pequeno' };
  return { confete: false, escala: false, gesto: 'nenhum' };
}

/**
 * Gravação com pulso (botões feitos à mão, ex.: Financeiro): só pulsa se
 * `gravar()` devolver `true` (gravação confirmada); erro/exceção → sem pulso
 * (o erro já aparece como hoje). `trava` (ref) e o "Salvo" na tela barram o
 * toque duplo. `depois` (fechar, voltar) roda só depois do pulso.
 * → true se gravou.
 */
export async function salvarComPulso({ trava, pulso, gravar, depois } = {}) {
  if (trava?.current || pulso?.mostrandoRef?.current) return false;
  if (trava) trava.current = true;
  try {
    let ok = false;
    try { ok = (await gravar()) === true; } catch (_) { ok = false; }
    if (!ok) return false;
    await pulso?.pulsar?.();
    depois?.();
    return true;
  } finally {
    if (trava) trava.current = false;
  }
}
