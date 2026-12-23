/**
 * Tour 12 — servidor fora (H10a–H10j), autosave sem mudança (L02), histórico
 * de preço (F09), dica do salário (A14b), Financeiro (C21), ordem dos itens
 * (F13), selo das porções (C16b), missão da tabela (D06) e plurais.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  ehFalhaDeRede, ehErroDefinitivoDeToken, respostaAuthEhFalhaDeRede, prazoDaRequisicao,
  decidirSaidaEspuria, sessaoDoArmazenamento,
} from '../src/utils/authRede.js';
import { criarFetchComPrazo, leituraSemSessao } from '../src/utils/fetchComPrazo.js';
import { dadosOkHome, comPrazo } from '../src/utils/cargaSegura.js';
import { chaveDeGravacao, deveAutoSalvar } from '../src/utils/gravacaoSegura.js';
import { linhasNovasDoHistorico, avisoValorSemVirgula } from '../src/utils/insumoFormHelpers.js';
import { variacoesDePreco } from '../src/utils/relatorios.js';
import { pendenciasCustosPorVenda, rotuloChipPendencia } from '../src/utils/financeiroStatus.js';
import { ordemPadraoPorId } from '../src/database/sqlParse.js';
import { plural, contagem } from '../src/utils/plural.js';
import { textoTresPrecos } from '../src/services/jornada.js';
import * as H from '../src/screens/onboarding/entradaHelpers.js';

// ── H10j: rede não desloga ─────────────────────────────────────────────
test('H10j: falha de rede/infra x erro definitivo do token', () => {
  assert.equal(ehFalhaDeRede({ name: 'AuthRetryableFetchError', status: 0 }), true);
  assert.equal(ehFalhaDeRede({ name: 'AuthUnknownError', message: 'Unexpected token <' }), true);
  assert.equal(ehFalhaDeRede({ name: 'AuthApiError', status: 503 }), true);
  assert.equal(ehFalhaDeRede({ name: 'AuthApiError', status: 429 }), true);
  assert.equal(ehFalhaDeRede(new TypeError('Network request failed')), true);
  assert.equal(ehFalhaDeRede({ name: 'AuthApiError', status: 400, code: 'refresh_token_not_found' }), false);

  assert.equal(ehErroDefinitivoDeToken({ name: 'AuthApiError', status: 400, code: 'refresh_token_not_found' }), true);
  assert.equal(ehErroDefinitivoDeToken({ name: 'AuthApiError', status: 401 }), true);
  assert.equal(ehErroDefinitivoDeToken({ name: 'AuthSessionMissingError', message: 'Auth session missing!' }), true);
  assert.equal(ehErroDefinitivoDeToken({ name: 'AuthRetryableFetchError', status: 0 }), false);
  assert.equal(ehErroDefinitivoDeToken(null), false);
});

test('H10j: SIGNED_OUT espúrio só sai com erro definitivo', () => {
  assert.equal(decidirSaidaEspuria({ temSessaoAnterior: true, sessaoNova: { a: 1 } }), 'manter-nova');
  assert.equal(decidirSaidaEspuria({ temSessaoAnterior: true, erro: { name: 'AuthRetryableFetchError' } }), 'manter-offline');
  assert.equal(decidirSaidaEspuria({ temSessaoAnterior: true, erro: { name: 'AuthApiError', status: 400, code: 'refresh_token_not_found' } }), 'sair');
  assert.equal(decidirSaidaEspuria({ temSessaoAnterior: false, erro: { name: 'AuthRetryableFetchError' } }), 'sair');
});

test('H10j: resposta de infra do auth vira falha de rede; recusa do GoTrue não', () => {
  const u = 'https://x.supabase.co/auth/v1/token?grant_type=refresh_token';
  assert.equal(respostaAuthEhFalhaDeRede({ url: u, status: 500, contentType: 'application/json' }), true);
  assert.equal(respostaAuthEhFalhaDeRede({ url: u, status: 521, contentType: 'text/html' }), true);
  assert.equal(respostaAuthEhFalhaDeRede({ url: u, status: 404, contentType: 'text/html' }), true);
  assert.equal(respostaAuthEhFalhaDeRede({ url: u, status: 400, contentType: 'application/json' }), false);
  assert.equal(respostaAuthEhFalhaDeRede({ url: u, status: 200, contentType: 'application/json' }), false);
  assert.equal(respostaAuthEhFalhaDeRede({ url: 'https://x.supabase.co/rest/v1/produtos', status: 500 }), false);
});

test('H10j: sessão guardada no aparelho', () => {
  const s = { access_token: 'a', refresh_token: 'r', user: { id: 'u1' } };
  assert.deepEqual(sessaoDoArmazenamento(JSON.stringify(s)), s);
  assert.deepEqual(sessaoDoArmazenamento(JSON.stringify({ currentSession: s })), s);
  assert.equal(sessaoDoArmazenamento('{lixo'), null);
  assert.equal(sessaoDoArmazenamento(JSON.stringify({ access_token: 'a' })), null);
  assert.equal(sessaoDoArmazenamento(null), null);
});

// ── H10a–H10g: prazo ───────────────────────────────────────────────────
test('prazo por tipo de URL (Storage/Functions sem prazo)', () => {
  assert.ok(prazoDaRequisicao('https://x.supabase.co/rest/v1/produtos?select=*') > 0);
  assert.ok(prazoDaRequisicao('https://x.supabase.co/auth/v1/token') > 0);
  assert.equal(prazoDaRequisicao('https://x.supabase.co/functions/v1/ler-cardapio'), null);
  assert.equal(prazoDaRequisicao('https://x.supabase.co/storage/v1/object/x'), null);
});

test('fetchComPrazo: requisição pendurada vira erro de rede no prazo', async () => {
  const pendurado = (_u, init) => new Promise((_, rej) => {
    init.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); });
  });
  const f = criarFetchComPrazo(pendurado, { prazo: () => 20 });
  await assert.rejects(f('https://x.supabase.co/rest/v1/produtos', {}), (e) => /prazo esgotado/.test(e.message));
});

test('fetchComPrazo: 5xx do auth vira TypeError; 400 passa', async () => {
  const resp = (status, ct) => async () => ({ status, ok: status < 400, headers: { get: () => ct } });
  const u = 'https://x.supabase.co/auth/v1/token?grant_type=refresh_token';
  await assert.rejects(criarFetchComPrazo(resp(502, 'text/html'), { prazo: () => null })(u, {}), TypeError);
  const r = await criarFetchComPrazo(resp(400, 'application/json'), { prazo: () => null })(u, {});
  assert.equal(r.status, 400);
});

test('leitura com a chave anônima e alguém logado = falha (RLS daria [] = "conta vazia")', async () => {
  assert.equal(leituraSemSessao({ url: 'https://x/rest/v1/produtos', authorization: 'Bearer ANON', anonKey: 'ANON', usuarioLogado: true }), true);
  assert.equal(leituraSemSessao({ url: 'https://x/rest/v1/produtos', authorization: 'Bearer JWT', anonKey: 'ANON', usuarioLogado: true }), false);
  assert.equal(leituraSemSessao({ url: 'https://x/rest/v1/produtos', authorization: 'Bearer ANON', anonKey: 'ANON', usuarioLogado: false }), false);
  const f = criarFetchComPrazo(async () => ({ status: 200, headers: { get: () => '' } }), { prazo: () => null, anonKey: 'ANON', usuarioLogado: () => true });
  await assert.rejects(f('https://x/rest/v1/produtos', { headers: { Authorization: 'Bearer ANON' } }), TypeError);
});

test('comPrazo: estoura com o aviso de conexão; resultado a tempo passa', async () => {
  await assert.rejects(comPrazo(new Promise(() => {}), 10), (e) => e.prazoEsgotado === true && /Sem conexão/.test(e.message));
  assert.equal(await comPrazo(Promise.resolve(7), 50), 7);
});

// ── H10i: falha de leitura nunca é "conta vazia" ───────────────────────
test('H10i: Home só decide "conta nova" depois de uma carga boa', () => {
  assert.equal(dadosOkHome({ loading: true, carregouOk: false }), false);
  assert.equal(dadosOkHome({ loading: false, carregouOk: false }), false); // erro antes da 1ª carga / "Tentar de novo" em curso
  assert.equal(dadosOkHome({ loading: false, carregouOk: true }), true); // erro depois: mantém o último conteúdo
});

// ── L02/D09b/E01: abrir não grava ──────────────────────────────────────
test('L02: autosave sem mudança real não grava', () => {
  const base = chaveDeGravacao(['Brigadeiro', 1, 3.27, null, 7]);
  assert.equal(deveAutoSalvar(null, base), false); // 1ª passada = estado carregado
  assert.equal(deveAutoSalvar(base, chaveDeGravacao(['Brigadeiro', 1, 3.27, null, 7])), false);
  assert.equal(deveAutoSalvar(base, chaveDeGravacao(['Brigadeiro', 1, 3.5, null, 7])), true);
  assert.equal(chaveDeGravacao([NaN, undefined]), '[null,null]');
});

// ── F09: preço de antes no histórico ───────────────────────────────────
test('F09: ingrediente sem histórico grava o preço de antes e o novo', () => {
  const antes = { valor_pago: 18.99, preco_por_kg: 48.08 };
  const agora = { valor_pago: 22.99, preco_por_kg: 58.2 };
  assert.deepEqual(linhasNovasDoHistorico({ ultimo: null, antes, agora }), [antes, agora]);
  // Já tinha o de antes: só o novo.
  assert.deepEqual(linhasNovasDoHistorico({ ultimo: antes, antes, agora }), [agora]);
  // Nada mudou.
  assert.deepEqual(linhasNovasDoHistorico({ ultimo: agora, antes, agora }), []);
  // Histórico velho com outro preço (o de antes nunca entrou): os dois.
  assert.equal(linhasNovasDoHistorico({ ultimo: { valor_pago: 15, preco_por_kg: 38 }, antes, agora }).length, 2);
  // E o relatório passa a mostrar a mudança.
  const v = variacoesDePreco([{ id: 1, nome: 'Leite condensado', preco_por_kg: 58.2 }],
    [{ materia_prima_id: 1, preco_por_kg: 48.08, data: '2026-12-18T10:00:00Z' }, { materia_prima_id: 1, preco_por_kg: 58.2, data: '2026-12-18T10:00:01Z' }]);
  assert.equal(v.length, 1);
  assert.equal(v[0].anterior, 48.08);
});

// ── A14b: dica do valor sem vírgula ────────────────────────────────────
test('A14b: "2500" no salário mostra a mesma dica do ingrediente', () => {
  assert.equal(avisoValorSemVirgula('2500'), 'Entendi R$ 2.500,00. Se foi R$ 25,00, escreva 25,00.');
  assert.equal(avisoValorSemVirgula('2.500,00'), null);
});

// ── C21/I05 ────────────────────────────────────────────────────────────
test('C21: imposto e pagamento só pendentes enquanto falta "Custos por venda"', () => {
  assert.deepEqual(pendenciasCustosPorVenda({ variaveisOk: true, impostoRespondido: false, pagamentoRespondido: false }), { imposto: false, pagamento: false });
  assert.deepEqual(pendenciasCustosPorVenda({ variaveisOk: false, impostoRespondido: true, pagamentoRespondido: false }), { imposto: false, pagamento: true });
  assert.equal(rotuloChipPendencia({ key: 'variaveis', label: 'Custos por venda' }), 'Custos por venda (imposto e pagamento)');
  assert.equal(rotuloChipPendencia({ key: 'fixas', label: 'Custos do mês' }), 'Custos do mês');
});

// ── F13/H19 ────────────────────────────────────────────────────────────
test('F13: itens de receita sem ORDER BY saem por id', () => {
  assert.equal(ordemPadraoPorId('produto_ingredientes', 'SELECT * FROM produto_ingredientes WHERE produto_id = ?'), true);
  assert.equal(ordemPadraoPorId('preparo_ingredientes', 'SELECT pi.* FROM preparo_ingredientes pi JOIN materias_primas mp ON mp.id = pi.materia_prima_id'), true);
  assert.equal(ordemPadraoPorId('produto_ingredientes', 'SELECT * FROM produto_ingredientes ORDER BY quantidade_utilizada DESC'), false);
  assert.equal(ordemPadraoPorId('produto_ingredientes', 'SELECT COUNT(*) as n FROM produto_ingredientes'), false);
  assert.equal(ordemPadraoPorId('produtos', 'SELECT * FROM produtos'), false);
});

// ── C16b ───────────────────────────────────────────────────────────────
test('C16b: selo do rendimento fala das porções', () => {
  const estado = { receita: { rende: 5 }, _ui: { porcao: ['porção', 'porções'] } };
  const l = H.seloDoPasso('rende', estado, () => ({ preco: 15.9 }), 19.87);
  assert.match(l.texto, /com 5 porções\)$/);
  const um = H.seloDoPasso('rende', { receita: { rende: 1 }, _ui: { porcao: ['unidade', 'unidades'] } }, () => ({ preco: 20 }), 10);
  assert.match(um.texto, /com 1 unidade\)$/);
  // Tour v6 (mobile 036): na tela da receita (com o rende no topo) o delta fala da receita.
  assert.match(H.seloDoPasso('receita', estado, () => ({ preco: 15.9 }), 19.87).texto, /com as mudanças na receita\)$/);
  assert.match(H.seloDoPasso('custo', estado, () => ({ preco: 15.9 }), 19.87).texto, /com os ingredientes\)$/);
});

// ── D06 ────────────────────────────────────────────────────────────────
test('D06: missão não promete "ganhar" a tabela que já abre', () => {
  assert.equal(textoTresPrecos(2).texto, 'Mais 1 produto e sua tabela de preços para o WhatsApp fica completa.');
  assert.ok(!/ganha/.test(textoTresPrecos(1).texto));
  assert.ok(!/ganha/.test(textoTresPrecos(null).texto));
});

// ── Plurais ────────────────────────────────────────────────────────────
test('plural/contagem', () => {
  assert.equal(contagem(1, 'produto'), '1 produto');
  assert.equal(contagem(2, 'produto'), '2 produtos');
  assert.equal(contagem(0, 'produto'), '0 produtos');
  assert.equal(contagem(1, 'venda no mês', 'vendas no mês'), '1 venda no mês');
  assert.equal(plural(3, 'receita base', 'receitas base'), 'receitas base');
});
