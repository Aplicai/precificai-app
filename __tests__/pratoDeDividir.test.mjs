/**
 * Prato de dividir (tábua, porção, "serve 4", pizza/bolo inteiro): a Entrada
 * pergunta se vende inteiro ou por porção (src/screens/onboarding/entradaHelpers.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const H = await import('../src/screens/onboarding/entradaHelpers.js');

test('pratoDeDividir: reconhece tábuas, porções e "serve N"', () => {
  for (const [nome, desc] of [
    ['Tchó Tchó', 'Tábua com picanha, linguiça, mandioca e farofa. Serve 4 pessoas'],
    ['Tábua de frios', null],
    ['Tabua mista', ''],
    ['Porção de batata frita', null],
    ['Porção de calabresa acebolada', 'acompanha pão'],
    ['Isca de peixe', 'Serve até 3 pessoas'],
    ['Costela no bafo', 'serve de 2 a 3'],
    ['Lasanha', 'Para 4 pessoas'],
    ['Feijoada', 'p/ 2 pessoas'],
    ['Combo de mesa', null],
    ['Combo família', null],
    ['Barca de sushi', '40 peças'],
    ['Pizza de calabresa', null],
    ['Bolo inteiro de chocolate', null],
    ['Bolo de cenoura', 'Bolo de 2 kg'],
    ['Torta inteira de limão', null],
    ['Petiscos para compartilhar', null],
  ]) assert.equal(H.pratoDeDividir(nome, desc), true, `${nome} / ${desc}`);
});

test('pratoDeDividir: produto individual não é prato de dividir', () => {
  for (const [nome, desc] of [
    ['Brigadeiro 25 g', null],
    ['Bolo de pote', null],
    ['Fatia de bolo de chocolate', null],
    ['Pedaço de pizza', null],
    ['Mini pizza', null],
    ['Marmita de frango', '500 g'],
    ['Porção individual de arroz', null],
    ['Prato executivo', 'Arroz, feijão e bife'],
    ['Hambúrguer artesanal', 'serve bem'],
    ['Bolo de cenoura', null],
    ['', null],
    [null, undefined],
  ]) assert.equal(H.pratoDeDividir(nome, desc), false, `${nome} / ${desc}`);
});

test('perguntarComoVende: prato de dividir pergunta, mesmo com rende 1 (tour 9 C15)', () => {
  assert.equal(H.perguntarComoVende({ nome: 'Tchó Tchó', descricao: 'tábua, serve 4', rende: 4 }), true);
  assert.equal(H.perguntarComoVende({ nome: 'Tábua de frios', rende: 1 }), true);
  // Caminho do cardápio: a dica do item diz "prato de dividir", a IA devolveu rende 1.
  assert.equal(H.perguntarComoVende({ nome: 'Tchó Tchó Tchó Tchó', descricao: 'Prato-assinatura da casa e o prato de dividir que mais vende.', rende: 1 }), true);
  assert.equal(H.perguntarComoVende({ nome: 'Tábua de frios', rende: 0 }), false);
  assert.equal(H.perguntarComoVende({ nome: 'Brigadeiro', rende: 30 }), false);
  assert.equal(H.perguntarComoVende({ nome: 'Pizza', rende: 'x' }), false);
});

const estadoTabua = () => ({
  produto: 'Tchó Tchó',
  receita: { rende: 4, ingredientes: [{ nome: 'Picanha', qtd: 1, un: 'kg' }], embalagem: null },
  _ui: { porcao: ['porção', 'porções'], rendeManual: false, fonte: 'ia' },
});

test('aplicarComoVende: "inteiro" → rende 1 unidade (preço do prato inteiro)', () => {
  const e0 = estadoTabua();
  const e = H.aplicarComoVende(e0, 'inteiro');
  assert.equal(e.receita.rende, 1);
  assert.deepEqual(e.receita.ingredientes, e0.receita.ingredientes);
  assert.deepEqual(e._ui.porcao, ['unidade', 'unidades']);
  assert.equal(e._ui.rendeManual, true);
  assert.equal(e._ui.vendeInteiro, true);
  assert.equal(e._ui.fonte, 'ia');
  assert.equal(e0.receita.rende, 4, 'não muda o estado de entrada');
});

test('aplicarComoVende: "porcao" mantém o rendimento da IA', () => {
  const e0 = estadoTabua();
  const e = H.aplicarComoVende(e0, 'porcao');
  assert.equal(e.receita.rende, 4);
  assert.deepEqual(e._ui.porcao, ['porção', 'porções']);
  assert.equal(e._ui.rendeManual, false);
  assert.equal(e._ui.vendeInteiro, false);
});

test('aplicarComoVende: inteiro → custo por unidade = custo do prato inteiro', async () => {
  const V2 = await import('../src/utils/onboardingV2.js');
  const picanha = { nome: 'Picanha', quantidade: 1000, unidade: 'g', precoCompra: 80, qtdCompra: 1, unidadeCompra: 'kg', fonte: 'mercado' };
  const e0 = { ...estadoTabua(), receita: { rende: 4, ingredientes: [picanha], embalagem: null } };
  const porPorcao = V2.custoUnitario(H.aplicarComoVende(e0, 'porcao'));
  const inteiro = V2.custoUnitario(H.aplicarComoVende(e0, 'inteiro'));
  assert.ok(Math.abs(porPorcao.ingredientes * 4 - inteiro.ingredientes) < 1e-6, `${porPorcao.ingredientes} × 4 != ${inteiro.ingredientes}`);
  assert.ok(Math.abs(inteiro.ingredientes - 80) < 1e-6);
});

test('aplicarComoVende: por porção com rende 1 usa o "serve N" da descrição', () => {
  const e0 = { ...estadoTabua(), receita: { rende: 1, ingredientes: [], embalagem: null } };
  const e = H.aplicarComoVende(e0, 'porcao', { descricao: 'Tábua com picanha, serve 4 pessoas' });
  assert.equal(e.receita.rende, 4);
  assert.deepEqual(e._ui.porcao, ['porção', 'porções']);
  const sem = H.aplicarComoVende(e0, 'porcao', { descricao: 'o prato de dividir que mais vende' });
  assert.equal(sem.receita.rende, 1, 'sem número: a pessoa ajusta no passo do rendimento');
  assert.equal(H.aplicarComoVende(e0, 'inteiro').receita.rende, 1);
});

test('pessoasQueServe', () => {
  assert.equal(H.pessoasQueServe('serve 4'), 4);
  assert.equal(H.pessoasQueServe('para 2 pessoas'), 2);
  assert.equal(H.pessoasQueServe('4 a 6 pessoas'), 4);
  assert.equal(H.pessoasQueServe('serve bem'), null);
  assert.equal(H.pessoasQueServe(null), null);
});

test('Tour 10 (C14/C16): por porção com o número respondido usa as porções', () => {
  const e0 = { ...estadoTabua(), receita: { rende: 1, ingredientes: [], embalagem: null } };
  assert.equal(H.porcoesConhecidas(e0, 'o prato de dividir'), null, 'sem número: pergunta');
  assert.equal(H.porcoesConhecidas(e0, 'serve 4 pessoas'), 4);
  assert.equal(H.porcoesConhecidas({ ...e0, receita: { rende: 8 } }), 8);
  const e = H.aplicarComoVende(e0, 'porcao', { porcoes: 6 });
  assert.equal(e.receita.rende, 6);
  assert.deepEqual(e._ui.porcao, ['porção', 'porções']);
  assert.equal(H.aplicarComoVende(e0, 'inteiro', { porcoes: 6 }).receita.rende, 1, 'inteiro ignora as porções');
});
