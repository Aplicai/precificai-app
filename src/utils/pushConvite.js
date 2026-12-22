/**
 * Convite para notificações (Tour v5, print 184).
 *
 * Antes o pedido do sistema (Android 13+) abria no meio do salvar do produto,
 * sem nenhuma explicação. Agora: o produto salva, a tela fecha e, num momento
 * calmo (ATRASO_CONVITE_PUSH_MS depois), o app explica para que servem os
 * lembretes. Só se a pessoa topar o sistema pergunta.
 * Puro (sem React Native) para rodar no `node --test`.
 */

export const ATRASO_CONVITE_PUSH_MS = 1500;

export const CONVITE_NOTIFICACOES = {
  titulo: 'Quer receber lembretes?',
  mensagem: 'O Precificaí pode avisar quando um produto ficar com o lucro muito baixo e quando um ingrediente ou embalagem estiver acabando. Você pode desligar quando quiser em Configurações › Notificações.',
  sim: 'Quero receber',
  nao: 'Agora não',
};

/**
 * @param {{ jaPerguntado?: boolean, status?: string|null, canAskAgain?: boolean, ocupado?: boolean }} p
 * @returns {'pular'|'registrar'|'convidar'|'depois'}
 */
export function decidirConvitePush({ jaPerguntado, status, canAskAgain, ocupado } = {}) {
  if (jaPerguntado) return 'pular';
  if (status === 'granted') return 'registrar';
  if (!status) return 'pular';
  if (canAskAgain === false) return 'pular';
  if (ocupado) return 'depois';
  return 'convidar';
}
