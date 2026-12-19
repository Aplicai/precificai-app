import { getDatabase } from '../database/database';
import { rowsOrThrow, countOrThrow } from '../database/dbResult';

/**
 * Regra de "Financeiro completo" (decisão do dono, 14/10/2026 — reverte 4ca0482):
 * margem de lucro + faturamento mensal + custos do mês + custos por venda.
 * Sem os custos o preço sugerido não fica certo, então nenhuma etapa é
 * opcional: todas seguram o banner e a pendência da Home até serem preenchidas.
 *
 * Puro (sem DB) — usado aqui, em `setupStatus.js` e no cálculo inline da
 * Home, pra que os três nunca discordem. Testado em
 * `__tests__/financeiroStatus.test.mjs`.
 *
 * Preço rápido (31/10/2026): quem salva o 1º preço sai com as 4 etapas
 * preenchidas (precoRapidoService.garantirFinanceiro grava lucro, vendas,
 * gastos do mês e um custo por venda de 0%), então nenhum aviso "pendente"
 * acende depois dele. A regra aqui não muda: continua contando linhas.
 */
export function montarStatusFinanceiro({ lucroOk, faturamentoOk, fixasOk, variaveisOk }) {
  const etapas = [
    { key: 'faturamento', label: 'Vendas do mês', done: !!faturamentoOk },
    { key: 'fixas', label: 'Custos do mês', done: !!fixasOk },
    { key: 'variaveis', label: 'Custos por venda', done: !!variaveisOk },
    { key: 'lucro', label: 'Lucro do negócio', done: !!lucroOk },
  ];

  const concluidas = etapas.filter(e => e.done).length;
  const completo = concluidas === etapas.length;
  const progresso = concluidas / etapas.length;

  return { etapas, concluidas, total: etapas.length, completo, progresso };
}

// Ordem e palavras de quem vende comida (não de contador).
const NOMES_PENDENCIA = [
  ['lucro', 'lucro do negócio'],
  ['faturamento', 'quanto o negócio vende por mês'],
  ['fixas', 'custos do mês'],
  ['variaveis', 'custos por venda'],
];

/**
 * "Falta: margem de lucro, custos do mês e custos por venda." — '' quando
 * completo ou sem status. Usado nos avisos da Home e no banner.
 */
export function textoPendenciaFinanceiro(status) {
  if (!status?.etapas) return '';
  const faltando = NOMES_PENDENCIA
    .filter(([key]) => status.etapas.find(e => e.key === key)?.done === false)
    .map(([, nome]) => nome);
  if (faltando.length === 0) return '';
  const lista = faltando.length === 1
    ? faltando[0]
    : `${faltando.slice(0, -1).join(', ')} e ${faltando[faltando.length - 1]}`;
  return `Falta: ${lista}.`;
}

// Broadcast do status (module-level store, mesmo padrão de useListDensity):
// o FinanceiroPendenteBanner é global e só lia o status na montagem, então
// continuava "Falta: …" depois de o usuário salvar no Financeiro. Toda leitura
// via getFinanceiroStatus (e a Home, que calcula inline) publica aqui.
const assinantesStatus = new Set();

export function assinarStatusFinanceiro(fn) {
  assinantesStatus.add(fn);
  return () => { assinantesStatus.delete(fn); };
}

// Tour 11 (velocidade): último status publicado (de qualquer fonte) e quando.
let _recente = null;
let _recenteEm = 0;

export function publicarStatusFinanceiro(status) {
  if (!status?.etapas) return;
  _recente = status;
  _recenteEm = Date.now();
  for (const fn of [...assinantesStatus]) {
    try { fn(status); } catch { /* um assinante quebrado não derruba os outros */ }
  }
}

// Leituras simultâneas (salvar no Financeiro + troca de tela + banner) podem
// voltar fora de ordem: uma leitura ANTIGA ("incompleto") que chega depois da
// nova ("completo") não pode ser publicada, senão o aviso volta e fica.
let _ultimaLeitura = 0;
let _ultimaPublicada = 0;
let _ultimoStatus = null;

export async function getFinanceiroStatus() {
  const leitura = ++_ultimaLeitura;
  const db = await getDatabase();

  // Audit perf: eram 4 queries SEQUENCIAIS de tabela inteira, disparadas a cada
  // mudança de navegação (screenListeners) e pelos banners. Agora: paralelo + COUNT(*).
  // Leitura que falha LANÇA (DbReadError). Antes o catch aqui engolia e devolvia
  // tudo "pendente": o banner "Configuração financeira pendente" aparecia para
  // quem já tinha configurado, só porque a rede oscilou. Quem chama já trata.
  const n = (sql) => countOrThrow(db, sql);
  const [configRows, fatN, fixasN, variaveisN] = await Promise.all([
    db.getAllAsync('SELECT * FROM configuracao LIMIT 1').then(rowsOrThrow),
    n('SELECT COUNT(*) as n FROM faturamento_mensal WHERE valor > 0'),
    n('SELECT COUNT(*) as n FROM despesas_fixas'),
    n('SELECT COUNT(*) as n FROM despesas_variaveis'),
  ]);
  const config = configRows[0] ?? null;

  const status = montarStatusFinanceiro({
    lucroOk: config != null && config.lucro_desejado > 0,
    faturamentoOk: fatN >= 1,
    fixasOk: fixasN > 0,
    variaveisOk: variaveisN > 0,
  });
  if (leitura > _ultimaPublicada) {
    _ultimaPublicada = leitura;
    _ultimoStatus = status;
    publicarStatusFinanceiro(status);
    return status;
  }
  // Leitura antiga que terminou depois de uma mais nova: devolve o status
  // mais recente (senão quem chama reacenderia o aviso com dado velho).
  return _ultimoStatus || status;
}

/**
 * Tour 11 (velocidade): para banners e troca de aba. Se algum status foi
 * publicado há menos de `maxIdadeMs` (a Home publica a cada carga, o
 * Financeiro a cada salvar), usa esse; senão lê (4 idas ao servidor que
 * disputavam a rede com a carga da tela que acabou de abrir).
 */
/**
 * Tour 18 (rodada 19): último status publicado (qualquer idade) ou null, sem
 * ler o banco. O ponto vermelho do Mais (MainTabs) e a linha "Falta completar"
 * do Financeiro (MaisScreen) começam DESTE valor e seguem o mesmo broadcast —
 * antes a aba montada depois da publicação começava sem a etiqueta até a 2ª visita.
 */
export function ultimoStatusFinanceiro() {
  return _recente;
}

/** Financeiro pendente segundo o último status publicado (false sem status). */
export function financeiroPendenteAgora() {
  return !!(_recente && _recente.etapas && !_recente.completo);
}

/** Saída da conta: o status da conta anterior não vale para a próxima. */
export function esquecerStatusFinanceiro() {
  _recente = null;
  _recenteEm = 0;
}

export function getFinanceiroStatusRecente(maxIdadeMs = 5000) {
  if (_recente && Date.now() - _recenteEm < maxIdadeMs) return Promise.resolve(_recente);
  return getFinanceiroStatus();
}

/**
 * Tour 12 (C21/I05): "Faltam 3 de 4" com 4 linhas em laranja. "Como você paga
 * imposto" e "Como seus clientes pagam" são as partes da etapa "Custos por
 * venda": só ficam laranja enquanto ESSA etapa falta (e a linha não foi
 * respondida). O chip da etapa diz quais linhas a compõem.
 */
export function pendenciasCustosPorVenda({ variaveisOk, impostoRespondido, pagamentoRespondido } = {}) {
  if (variaveisOk) return { imposto: false, pagamento: false };
  return { imposto: !impostoRespondido, pagamento: !pagamentoRespondido };
}

export function rotuloChipPendencia(etapa) {
  if (!etapa) return '';
  if (etapa.key === 'variaveis') return 'Custos por venda (imposto e pagamento)';
  return etapa.label;
}
