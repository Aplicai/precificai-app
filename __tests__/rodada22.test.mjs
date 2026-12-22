/**
 * Tour 21 (rodada 22): preço do topo na Entrada retomada (R5) e carregando
 * neutro no lugar da tela bege vazia (C01x). Roda via `npm test` (node --test).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { pilhaDoPreco } from '../src/utils/onboardingV2.js';
import {
  retomada, estadoInicial, outrosDoFinanceiro, seloDoPasso, faixaPrecoAgora, deltaDoPasso, somarPasso,
  linhasQuantoSomou, precoDeRetomada, avisoBloqueioDoTopo,
} from '../src/screens/onboarding/entradaHelpers.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// Brigadeiro 25 g do tour: R$ 0,63 de ingredientes + R$ 0,05 de forminha = R$ 0,68.
const RECEITA = {
  rende: 1,
  ingredientes: [{ nome: 'Leite condensado', quantidade: 1, unidade: 'un', preco: 0.63 }],
  embalagem: { nome: 'Forminha', preco: 0.05, quantidade: 1 },
};
const comReceita = (e) => ({ ...e, nicho: 'confeitaria', produto: 'Brigadeiro 25 g', receita: RECEITA });

// Conta vazia que saiu no "Por qual produto vamos começar?" e voltou pela Home.
function estadoRetomado() {
  const salvo = { fase: 'receita', estado: { ...estadoInicial(), _ui: { ...estadoInicial()._ui, passo: 'pedido', atual: null } } };
  const r = retomada(salvo);
  assert.equal(r.passo, 'pedido');
  return { ...r.estado, ...outrosDoFinanceiro(null), _ui: { ...r.estado._ui, atual: null } };
}

/** Anda pelas telas como irPara/anotarEntrou/comSomaDoPasso: selo de cada uma e as somas. */
function percorrer(e0, respostas) {
  let e = e0;
  let precoTela = pilhaDoPreco(e).preco;
  const selos = [];
  for (const [passo, patch] of respostas) {
    e = { ...e, ...patch };
    const p = pilhaDoPreco(e);
    const selo = !p.bloqueado ? seloDoPasso(passo, e, pilhaDoPreco, precoTela) : null;
    if (!p.bloqueado && precoTela > 0) e = { ...e, _ui: { ...e._ui, somas: somarPasso(e._ui?.somas, passo, deltaDoPasso(precoTela, p.preco)) } };
    if (!p.bloqueado) precoTela = p.preco;
    selos.push({ passo, preco: p.bloqueado ? 0 : p.preco, selo: selo?.texto || null });
  }
  return { e, selos };
}

const PARTE2 = [
  ['salario', { salario: 2000 }],
  ['local', { local: 'casa', contas: { aluguel: 0 } }],
  ['contas', { contas: { aluguel: 0, energia: 0, agua: 0, gas: 0, internet: 0 } }],
  ['mei', { mei: false, impostoPerc: 0 }],
];

test('R5: retomada começa no custo da receita (R$ 0,68), igual ao fluxo direto', () => {
  const retomado = comReceita(estadoRetomado());
  const direto = comReceita({ ...estadoInicial(), ...outrosDoFinanceiro(null) });
  assert.equal(pilhaDoPreco(retomado).preco, 0.68);
  assert.equal(precoDeRetomada(pilhaDoPreco(retomado)), 0.68);
  assert.deepEqual(percorrer(retomado, PARTE2).selos, percorrer(direto, PARTE2).selos);
});

test('R5: na Parte 2 retomada cada tela tem preço e selo (salário +R$ 0,34 → R$ 1,02)', () => {
  const { selos } = percorrer(comReceita(estadoRetomado()), PARTE2);
  assert.equal(selos[0].preco, 1.02);
  assert.match(selos[0].selo, /1,02.*\+R\$\s?0,34 com o seu salário/);
  for (const s of selos) assert.ok(s.preco > 0, `${s.passo} sem preço`);
});

test('R5: "Quanto cada resposta somou" fecha no preço do topo da retomada', () => {
  const { e } = percorrer(comReceita(estadoRetomado()), [...PARTE2, ['faturamento', { faturamento: 4000 }]]);
  const p = pilhaDoPreco(e);
  const linhas = linhasQuantoSomou(e._ui.somas, p.preco);
  const soma = linhas.reduce((a, l) => a + Math.round(l.valor * 100), 0);
  assert.equal(soma, Math.round(p.preco * 100));
  assert.equal(linhas.find((l) => l.chave === 'salario').valor, 0.34);
  assert.equal(linhas[0].valor, 0.68);
});

test('precoDeRetomada: mesmo estado da tela (com as linhas do Financeiro); bloqueada = 0', () => {
  const base = comReceita(estadoRetomado());
  const comOutros = { ...base, ...outrosDoFinanceiro({ outrosFixos: 300 }) };
  assert.equal(precoDeRetomada(pilhaDoPreco(comOutros)), pilhaDoPreco(comOutros).preco);
  assert.notEqual(precoDeRetomada(pilhaDoPreco(comOutros)), precoDeRetomada(pilhaDoPreco(base)));
  assert.equal(precoDeRetomada(pilhaDoPreco({ ...base, salario: 2000, faturamento: 2000 })), 0);
  assert.equal(precoDeRetomada(null), 0);
});

test('R5 (causa): vendas R$ 2.000 com salário R$ 2.000 bloqueiam a pilha; o topo agora explica', () => {
  const e = comReceita({ ...estadoRetomado(), salario: 2000, faturamento: 2000 });
  const p = pilhaDoPreco(e);
  assert.equal(p.bloqueado, true);
  assert.equal(p.preco, 0);
  // Antes: só "R$ 0,00", sem selo.
  assert.equal(faixaPrecoAgora({ passo: 'salario', estado: e, pilha: p, precoTela: 1.05, pilhaFn: pilhaDoPreco }), null);
  assert.match(avisoBloqueioDoTopo(p), /nenhum preço fecha a conta/);
  assert.match(avisoBloqueioDoTopo(p), /Aumente as vendas do mês/);
  assert.equal(avisoBloqueioDoTopo({ bloqueado: true, avisos: [] }), 'Com esses números, a conta não fecha. Aumente as vendas do mês ou diminua o salário, as contas ou o lucro.');
  assert.equal(avisoBloqueioDoTopo(pilhaDoPreco({ ...e, faturamento: 4000 })), null);
  assert.equal(avisoBloqueioDoTopo(null), null);
  // Vendas R$ 4.000: R$ 1,36, +R$ 0,31 sobre o último preço que fechou (R$ 1,05).
  const p4 = pilhaDoPreco({ ...e, faturamento: 4000 });
  assert.equal(p4.preco, 1.36);
  assert.match(seloDoPasso('faturamento', { ...e, faturamento: 4000 }, pilhaDoPreco, 1.05).texto, /\+R\$\s?0,31/);
});

test('guardas: topo bloqueado, base da retomada e carregando neutro', () => {
  const pilhaSrc = src('src/components/onboarding/PilhaDoPreco.js');
  assert.match(pilhaSrc, /A conta não fecha/);
  assert.match(pilhaSrc, /algo && texto && !bloqueio/);
  assert.match(pilhaSrc, /aviso=\{bloqueio\}/);
  const ent = src('src/screens/onboarding/EntradaScreen.js');
  assert.match(ent, /bloqueio=\{avisoBloqueioDoTopo\(pilha\)\}/);
  assert.match(ent, /precoTelaRef\.current = precoDeRetomada\(pilhaSegura\(eR\)\)/);
  assert.doesNotMatch(ent, /pilhaSegura\(r\.estado\)\.preco/);
  const nav = src('src/navigation/AppNavigator.js');
  // Abertura (22/12/2026): a mesma cara da abertura nativa (TelaAbertura).
  assert.match(nav, /if \(!initialRoute\) \{[\s\S]{0,500}return <TelaAbertura \/>;/);
});
