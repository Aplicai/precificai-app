/**
 * avatarStore — foto de perfil da conta, compartilhada entre telas.
 *
 * Antes o Perfil guardava a foto só no AsyncStorage (`avatar_uri_<userId>`) e
 * a Home nunca lia: o topo mostrava só a inicial do negócio. Além disso o URI
 * apontava para o cache do ImagePicker, que o sistema pode apagar.
 *
 * Aqui: store de módulo + Set de listeners (mesmo padrão de useListDensity),
 * por conta (userId). No app instalado a foto escolhida é copiada para a pasta
 * de documentos (`avatar_<uid>.jpg`, sobrescreve) antes de gravar o URI.
 *
 * Dependências por parâmetro (storage, File, Paths, platform): testável em Node.
 */

export const AVATAR_KEY_PREFIX = 'avatar_uri_';

/** Chave do AsyncStorage da foto de uma conta (sem conta, null). */
export function chaveAvatar(userId) {
  if (!userId) return null;
  return `${AVATAR_KEY_PREFIX}${userId}`;
}

/** Nome do arquivo da foto na pasta de documentos: avatar_<uid>.jpg. */
export function nomeArquivoAvatar(userId) {
  const uid = String(userId || '').replace(/[^A-Za-z0-9_-]/g, '');
  return uid ? `avatar_${uid}.jpg` : null;
}

/**
 * Copia a foto escolhida para a pasta de documentos (só no app instalado).
 * Web ou falha na cópia: devolve o URI original (comportamento antigo).
 */
export function copiarParaDocumentos(uriOrigem, userId, { platform, File, Paths } = {}) {
  if (!uriOrigem || platform === 'web' || !File || !Paths) return uriOrigem;
  const nome = nomeArquivoAvatar(userId);
  if (!nome) return uriOrigem;
  try {
    const destino = new File(Paths.document, nome);
    if (destino.exists) destino.delete();
    new File(uriOrigem).copy(destino);
    return destino.uri || uriOrigem;
  } catch (_) {
    return uriOrigem;
  }
}

/** Apaga o arquivo copiado da conta (best-effort; web não tem arquivo). */
export function apagarArquivoAvatar(userId, { platform, File, Paths } = {}) {
  if (platform === 'web' || !File || !Paths) return;
  const nome = nomeArquivoAvatar(userId);
  if (!nome) return;
  try {
    const f = new File(Paths.document, nome);
    if (f.exists) f.delete();
  } catch (_) { /* segue */ }
}

/**
 * Cria o store. `deps`: { storage, platform, File, Paths }.
 * Estado: uma conta por vez ({ userId, uri }). `get(uid)` de outra conta → null.
 */
export function criarAvatarStore(deps = {}) {
  const { storage } = deps;
  let estado = { userId: null, uri: null };
  let carregando = null; // { userId, promise }
  const listeners = new Set();

  function notificar() {
    for (const fn of listeners) {
      try { fn(estado); } catch (_) { /* segue */ }
    }
  }

  function definirEstado(userId, uri) {
    estado = { userId: userId || null, uri: uri || null };
    notificar();
  }

  function get(userId) {
    if (!userId || estado.userId !== userId) return null;
    return estado.uri;
  }

  /** Carga inicial da conta (uma leitura por conta; repetir não relê). */
  function carregar(userId) {
    if (!userId) return Promise.resolve(null);
    if (estado.userId === userId) return Promise.resolve(estado.uri);
    if (carregando && carregando.userId === userId) return carregando.promise;
    const promise = (async () => {
      let uri = null;
      try { uri = (await storage?.getItem?.(chaveAvatar(userId))) || null; } catch (_) { uri = null; }
      // Outra conta entrou durante a leitura: não sobrescreve.
      if (carregando && carregando.userId === userId) {
        carregando = null;
        definirEstado(userId, uri);
      }
      return uri;
    })();
    carregando = { userId, promise };
    return promise;
  }

  /** Grava a foto escolhida (copia no app instalado) e avisa as telas. */
  async function definir(userId, uriEscolhido) {
    if (!userId || !uriEscolhido) return null;
    const uri = copiarParaDocumentos(uriEscolhido, userId, deps);
    await storage?.setItem?.(chaveAvatar(userId), uri);
    if (carregando && carregando.userId === userId) carregando = null;
    definirEstado(userId, uri);
    return uri;
  }

  async function remover(userId) {
    if (!userId) return;
    await storage?.removeItem?.(chaveAvatar(userId));
    apagarArquivoAvatar(userId, deps);
    if (carregando && carregando.userId === userId) carregando = null;
    definirEstado(userId, null);
  }

  /** Saída/troca de conta: esquece a foto em memória (o arquivo da conta fica). */
  function limpar() {
    carregando = null;
    definirEstado(null, null);
  }

  function assinar(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return { get, carregar, definir, remover, limpar, assinar, _estado: () => estado };
}
