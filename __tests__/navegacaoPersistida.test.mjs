/**
 * Testes: src/utils/navegacaoPersistida.js — F5 no navegador volta para a
 * tela em que a pessoa estava (Tour v6, Frente B item 8).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  CHAVE_NAVEGACAO, estadoValido, podarRotas, serializarNavegacao, lerNavegacao,
  lerNavegacaoDoNavegador, gravarNavegacaoNoNavegador, esquecerNavegacao,
  hrefSemRotaDeEntrada,
} from '../src/utils/navegacaoPersistida.js';
import { pilhaDoMaisParaCelular } from '../src/utils/navegacaoPersistida.js';
import { readFileSync } from 'node:fs';
import { LOCAL_KEYS_CLEARED_ON_SIGNOUT } from '../src/utils/logoutCleanup.js';

const abas = (aba, pilha) => ({
  type: 'stack', index: 0,
  routes: [{
    name: 'MainTabs',
    state: { type: 'tab', index: 0, routes: [{ name: aba, state: { type: 'stack', index: pilha.length - 1, routes: pilha.map((name) => ({ name })) } }] },
  }],
});

function janelaFalsa() {
  const m = new Map();
  return { sessionStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }, m };
}

test('ida e volta: mesma conta recebe o estado', () => {
  const st = abas('Mais', ['FinanceiroMain', 'Relatorios']);
  const txt = serializarNavegacao('u1', st);
  assert.ok(txt);
  const lido = lerNavegacao(txt, 'u1');
  assert.equal(lido.routes[0].name, 'MainTabs');
  assert.equal(lido.routes[0].state.routes[0].state.routes.at(-1).name, 'Relatorios');
});

test('outra conta, texto quebrado ou sem conta: nada volta', () => {
  const txt = serializarNavegacao('u1', abas('Produtos', ['ProdutosList']));
  assert.equal(lerNavegacao(txt, 'u2'), undefined);
  assert.equal(lerNavegacao(txt, null), undefined);
  assert.equal(lerNavegacao('{quebrado', 'u1'), undefined);
  assert.equal(lerNavegacao(JSON.stringify({ u: 'u1', s: { routes: [] } }), 'u1'), undefined);
  assert.equal(serializarNavegacao(null, abas('Produtos', ['ProdutosList'])), null);
});

test('fora das abas (Entrada, tour) não é guardado nem restaurado', () => {
  const entrada = { type: 'stack', index: 0, routes: [{ name: 'Entrada' }] };
  assert.equal(serializarNavegacao('u1', entrada), null);
  assert.equal(lerNavegacao(JSON.stringify({ u: 'u1', s: entrada }), 'u1'), undefined);
  // Raiz com Entrada por baixo das abas: só as abas voltam.
  const st = { type: 'stack', index: 1, routes: [{ name: 'Entrada' }, abas('Início', ['HomeMain']).routes[0]] };
  const lido = lerNavegacao(serializarNavegacao('u1', st), 'u1');
  assert.equal(lido.routes.length, 1);
  assert.equal(lido.index, 0);
});

test('estadoValido recusa índice fora da lista e rota sem nome', () => {
  assert.equal(estadoValido({ index: 2, routes: [{ name: 'A' }] }), false);
  assert.equal(estadoValido({ index: 0, routes: [{}] }), false);
  assert.equal(estadoValido({ index: 0, routes: [{ name: 'A', state: { routes: 'x' } }] }), false);
  assert.equal(estadoValido(abas('Início', ['HomeMain'])), true);
});

test('formulário em janela não reabre no F5: volta para a tela de baixo', () => {
  const st = abas('Insumos', ['MateriasPrimasList', 'MateriaPrimaForm']);
  const pod = podarRotas(st);
  const pilha = pod.routes[0].state.routes[0].state;
  assert.deepEqual(pilha.routes.map((r) => r.name), ['MateriasPrimasList']);
  assert.equal(pilha.index, 0);
});

test('sessionStorage: grava, lê, sai das abas apaga, esquecer apaga', () => {
  const w = janelaFalsa();
  gravarNavegacaoNoNavegador('u1', abas('Produtos', ['ProdutosList']), w);
  assert.ok(w.m.has(CHAVE_NAVEGACAO));
  assert.ok(lerNavegacaoDoNavegador('u1', w));
  gravarNavegacaoNoNavegador('u1', { index: 0, routes: [{ name: 'Entrada' }] }, w);
  assert.equal(w.m.has(CHAVE_NAVEGACAO), false);
  gravarNavegacaoNoNavegador('u1', abas('Produtos', ['ProdutosList']), w);
  esquecerNavegacao(w);
  assert.equal(w.m.has(CHAVE_NAVEGACAO), false);
  // Sem sessionStorage (app instalado): não quebra.
  assert.equal(lerNavegacaoDoNavegador('u1', {}), undefined);
  gravarNavegacaoNoNavegador('u1', abas('Produtos', ['ProdutosList']), {});
});

test('a chave não é do AsyncStorage (sessionStorage é limpo à parte no logout)', () => {
  assert.equal(LOCAL_KEYS_CLEARED_ON_SIGNOUT.includes(CHAVE_NAVEGACAO), false);
});

test('tour v7 (003): logado, "/login" vira "/" mantendo busca e âncora', () => {
  assert.equal(hrefSemRotaDeEntrada('https://precificaiapp.com/login'), 'https://precificaiapp.com/');
  assert.equal(hrefSemRotaDeEntrada('http://localhost:8310/login/'), 'http://localhost:8310/');
  assert.equal(hrefSemRotaDeEntrada('https://precificaiapp.com/register?x=1#a'), 'https://precificaiapp.com/?x=1#a');
  assert.equal(hrefSemRotaDeEntrada('https://precificaiapp.com/reset-password'), 'https://precificaiapp.com/');
});

test('tour v7 (003): fora das rotas de entrada não troca nada', () => {
  assert.equal(hrefSemRotaDeEntrada('https://precificaiapp.com/'), null);
  assert.equal(hrefSemRotaDeEntrada('https://precificaiapp.com/?assinatura=ok'), null);
  assert.equal(hrefSemRotaDeEntrada('https://precificaiapp.com/loginx'), null);
  assert.equal(hrefSemRotaDeEntrada(''), null);
  assert.equal(hrefSemRotaDeEntrada('não é url'), null);
});

// Tour v8 re-check (web m-18): Delivery aberto pelo menu lateral do computador
// e a janela encolhida para celular: a aba Mais ficava só com [Delivery] (ou
// [Financeiro, Delivery]) — sem seta de voltar e sem o menu por baixo.

test('pilhaDoMaisParaCelular: [Delivery] ganha o MaisMain por baixo', () => {
  const r = pilhaDoMaisParaCelular({ index: 0, routes: [{ name: 'DeliveryHub', key: 'd1', params: { _t: 1 } }] });
  assert.deepEqual(r, { index: 1, routes: [{ name: 'MaisMain' }, { name: 'DeliveryHub', key: 'd1', params: { _t: 1 } }] });
});

test('pilhaDoMaisParaCelular: o Financeiro de base do computador vira o MaisMain', () => {
  const r = pilhaDoMaisParaCelular({ index: 1, routes: [{ name: 'FinanceiroMain', key: 'f' }, { name: 'DeliveryHub', key: 'd' }] });
  assert.deepEqual(r, { index: 1, routes: [{ name: 'MaisMain' }, { name: 'DeliveryHub', key: 'd' }] });
});

test('pilhaDoMaisParaCelular: só o Financeiro → [MaisMain, Financeiro]', () => {
  const r = pilhaDoMaisParaCelular({ index: 0, routes: [{ name: 'FinanceiroMain', key: 'f' }] });
  assert.deepEqual(r, { index: 1, routes: [{ name: 'MaisMain' }, { name: 'FinanceiroMain', key: 'f' }] });
});

test('pilhaDoMaisParaCelular: pilha já certa ou vazia → null', () => {
  assert.equal(pilhaDoMaisParaCelular({ index: 1, routes: [{ name: 'MaisMain' }, { name: 'DeliveryHub' }] }), null);
  assert.equal(pilhaDoMaisParaCelular(null), null);
  assert.equal(pilhaDoMaisParaCelular({ routes: [] }), null);
});

test('AppNavigator: a aba Mais corrige a pilha ao passar para o layout de celular', () => {
  const t = readFileSync(new URL('../src/navigation/AppNavigator.js', import.meta.url), 'utf8');
  const mais = t.slice(t.indexOf('function MaisStack('), t.indexOf('const LAST_TAB_KEY'));
  assert.match(mais, /pilhaDoMaisParaCelular\(/);
  assert.match(mais, /CommonActions\.reset\(/);
});
