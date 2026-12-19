/**
 * Nome do negócio já conhecido nesta abertura do app, por conta (tour 16,
 * rodada 17). Depois do "Sair por agora" o nome no topo da Home só aparecia
 * com a leitura do perfil, que ia na fila atrás das ~13 leituras da Home
 * (~6 s). "Seu negócio" e a Entrada já sabem o nome: a Home começa com ele.
 * Só memória (some ao fechar o app); a leitura do perfil continua valendo.
 */
let guardado = { uid: null, nome: '' };

export function guardarNomeNegocioSessao(uid, nome) {
  const n = String(nome || '').trim();
  if (!uid || !n) return;
  guardado = { uid: String(uid), nome: n };
}

/** Nome guardado desta conta, ou ''. */
export function nomeNegocioSessao(uid) {
  return uid && guardado.uid === String(uid) ? guardado.nome : '';
}

export function limparNomeNegocioSessao() {
  guardado = { uid: null, nome: '' };
}
