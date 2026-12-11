/**
 * somenteLeitura — trava de gravação do modo só leitura (10/12/2026).
 *
 * Depois dos 7 dias de teste (ou com pagamento vencido) a conta vê tudo mas não
 * cria nem edita. O servidor barra de verdade (migration 20261210120000); aqui
 * o app barra ANTES, com a mensagem certa e a janela de assinatura, em vez de
 * "Erro ao salvar".
 *
 * Sem dependências de React/Supabase: o usePlan registra a leitura do acesso
 * (registrarAcesso) e quem quiser abrir a janela escuta onPedirAssinatura.
 *   - supabaseDb.runAsync chama erroSeSomenteLeitura(sql) antes de gravar.
 *   - Botões "Novo", duplicar, Kit de Início: if (!exigirEscrita()) return;
 *   - Gravações automáticas (recalcular custos ao abrir tela): pular se
 *     estaSomenteLeitura().
 */
import { mensagemSomenteLeitura, sqlBloqueadoNoSomenteLeitura } from './acesso';
import { isPlanRejection } from './planGate';

let _lerAcesso = () => ({ modo: 'legado' });
const _ouvintes = new Set();
let _ultimoPedido = 0;

/** O usePlan informa como ler o acesso atual (getAcesso). */
export function registrarAcesso(fn) {
  if (typeof fn === 'function') _lerAcesso = fn;
}

export function estaSomenteLeitura() {
  try { return _lerAcesso()?.modo === 'leitura'; } catch { return false; }
}

function motivoAtual() {
  try { return _lerAcesso()?.motivo || 'teste_acabou'; } catch { return 'teste_acabou'; }
}

/** Escuta pedidos de abrir a janela de assinatura. Devolve a função de parar. */
export function onPedirAssinatura(fn) {
  _ouvintes.add(fn);
  return () => _ouvintes.delete(fn);
}

/**
 * Pede a janela de assinatura. Ignora repetições em 1,5 s (uma tela que grava
 * várias tabelas seguidas não abre a janela várias vezes).
 */
export function pedirAssinatura(agora = Date.now()) {
  if (agora - _ultimoPedido < 1500) return;
  _ultimoPedido = agora;
  const payload = { motivo: motivoAtual() };
  _ouvintes.forEach((fn) => { try { fn(payload); } catch (_) {} });
}

/** Para botões de criar/editar: true = pode seguir; false = abriu a assinatura. */
export function exigirEscrita() {
  if (!estaSomenteLeitura()) return true;
  pedirAssinatura();
  return false;
}

/** Erro no mesmo formato da recusa do servidor (planGate.isPlanRejection). */
export function erroSomenteLeitura() {
  const e = new Error(mensagemSomenteLeitura(motivoAtual()));
  e.planRejected = true;
  e.somenteLeitura = true;
  e.code = '42501';
  return e;
}

/** Para o wrapper do banco: devolve o erro se o comando não pode rodar agora. */
export function erroSeSomenteLeitura(sql) {
  if (!estaSomenteLeitura() || !sqlBloqueadoNoSomenteLeitura(sql)) return null;
  pedirAssinatura();
  return erroSomenteLeitura();
}

/**
 * Para RPCs que gravam (estoque): a recusa do servidor (42501 'somente_leitura',
 * migration 20261211130000) vira o erro com a mensagem certa e abre a janela
 * de assinatura. Outros erros passam sem mudança.
 */
export function traduzirRecusaDoServidor(err) {
  if (!isPlanRejection(err) || err?.somenteLeitura) return err;
  pedirAssinatura();
  return erroSomenteLeitura();
}

/** Só para testes. */
export function _resetarParaTeste() {
  _lerAcesso = () => ({ modo: 'legado' });
  _ouvintes.clear();
  _ultimoPedido = 0;
}
