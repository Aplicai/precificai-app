/**
 * Feedback do dono (22/12/2026): o rendimento no topo da tela da receita e a
 * caixa do preço tocável (src/screens/onboarding/receitaComRende.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const R = await import('../src/screens/onboarding/receitaComRende.js');

const receita = (rende, ings) => ({ rende, ingredientes: ings, embalagem: null });
const ing = (nome, quantidade, unidade = 'g') => ({ nome, quantidade, unidade });

test('rendeSeguro: inteiro de 1 a 1000', () => {
  assert.equal(R.rendeSeguro(30), 30);
  assert.equal(R.rendeSeguro('12'), 12);
  assert.equal(R.rendeSeguro(2.6), 3);
  assert.equal(R.rendeSeguro(0), 1);
  assert.equal(R.rendeSeguro(null), 1);
  assert.equal(R.rendeSeguro('abc'), 1);
  assert.equal(R.rendeSeguro(5000), 1000);
});

test('rendeDaReceita: sem tamanho pedido, o rendimento da IA', () => {
  assert.equal(R.rendeDaReceita(receita(30, [ing('Farinha', 500)]), {}), 30);
  assert.equal(R.rendeDaReceita(receita(undefined, [ing('Farinha', 500)]), {}), 1);
});

test('rendeDaReceita: com tamanho pedido, acompanha as quantidades; escolha da pessoa vale mais', () => {
  const r = receita(4, [ing('Massa', 600), ing('Recheio', 400)]);
  const pedido = { porcaoPedido: { valor: 100, unidade: 'g' } };
  assert.equal(R.rendeDaReceita(r, pedido), 10, '1000 g em fatias de 100 g');
  const maior = receita(4, [ing('Massa', 1200), ing('Recheio', 800)]);
  assert.equal(R.rendeDaReceita(maior, pedido), 20, 'dobrou a receita, dobra o rendimento');
  assert.equal(R.rendeDaReceita(maior, { ...pedido, rendeManual: true }), 4, 'mexeu no rendimento: fica o dela');
  assert.equal(R.rendeDaReceita(maior, { ...pedido, semReceita: true }), 4);
});

test('receitaParaSeguir: tira zerados, grava o rendimento mostrado, exige 1 ingrediente', () => {
  const r = receita(12, [ing('Farinha', 500), ing('Ovo', 0, 'un')]);
  const { receita: out, ok } = R.receitaParaSeguir(r, {});
  assert.equal(ok, true);
  assert.deepEqual(out.ingredientes.map((x) => x.nome), ['Farinha']);
  assert.equal(out.rende, 12);
  assert.equal(R.receitaParaSeguir(receita(12, [ing('Ovo', 0, 'un')]), {}).ok, false);
  assert.equal(R.receitaParaSeguir(null, {}).ok, false);
  assert.equal(R.receitaParaSeguir(null, {}).receita.rende, 1);
});

test('anteriorSemRende: ‹ dos preços volta para a receita (o rendimento está nela)', () => {
  assert.equal(R.anteriorSemRende('rende', {}), 'receita');
  assert.equal(R.anteriorSemRende('rende', { semReceita: true }), 'rende', 'quem digitou o custo passa pelo rendimento');
  assert.equal(R.anteriorSemRende('pedido', {}), 'pedido');
  assert.equal(R.anteriorSemRende(null, {}), null);
});

test('edicaoDoPrecoMostrado: o campo abre com o preço da caixa, na mesma unidade', () => {
  assert.deepEqual(R.edicaoDoPrecoMostrado({ precoAtual: 18.987, opcoesUn: ['kg', 'g'] }), { preco: 18.99, qtd: 1, un: 'kg', selecionar: true });
  assert.deepEqual(R.edicaoDoPrecoMostrado({ precoAtual: 7.5, opcoesUn: ['L', 'ml'] }), { preco: 7.5, qtd: 1, un: 'L', selecionar: true });
  assert.deepEqual(R.edicaoDoPrecoMostrado({ emb: true, precoAtual: 25, qtdPacote: 50 }), { preco: 25, qtd: 50, un: 'un', selecionar: true });
  assert.equal(R.edicaoDoPrecoMostrado({ precoAtual: null, opcoesUn: ['kg'] }).preco, null, 'sem preço: campo vazio');
  assert.equal(R.edicaoDoPrecoMostrado({ emb: true, precoAtual: 3, qtdPacote: 0 }).qtd, 1);
});

// ── Tela (contrato no código) ────────────────────────────────────────────

const entrada = readFileSync(new URL('../src/screens/onboarding/EntradaScreen.js', import.meta.url), 'utf8');
const montar = readFileSync(new URL('../src/screens/MontarReceitaScreen.js', import.meta.url), 'utf8');

test('Entrada: a tela da receita pergunta o rendimento antes da lista e segue direto para os preços', () => {
  const corpo = entrada.slice(entrada.indexOf('function telaReceita()'), entrada.indexOf('function telaCusto()'));
  const iRende = corpo.indexOf('blocoRende(');
  const iLista = corpo.indexOf('Receita inteira · ');
  assert.ok(iRende > 0 && iLista > 0 && iRende < iLista, 'rendimento em cima, receita embaixo');
  assert.match(corpo, /receitaParaSeguir\(/);
  assert.match(corpo, /irParaPrecos\(/);
});

test('Entrada: a caixa do "Você paga" abre o campo com o preço mostrado', () => {
  assert.match(entrada, /edicaoDoPrecoMostrado\(/);
  assert.match(entrada, /selecionarTudo=\{!!ed\.selecionar\}/);
  assert.match(entrada, /selecionarTudoAoFocarProps\(Platform\.OS\)/);
});

test('Entrada: "Pago isso mesmo" e "Pago outro valor" com a mesma letra (sem encolher)', () => {
  const linhas = entrada.split('\n').filter((l) => /texto="Pago (isso mesmo|outro valor)"/.test(l));
  assert.ok(linhas.length >= 4);
  for (const l of linhas) assert.match(l, /quebra/, l.trim());
});

test('Montar a receita: "Quanto essa receita rende?" vem antes dos ingredientes', () => {
  const iRende = montar.indexOf('Quanto essa receita rende?');
  const iChips = montar.indexOf('Toque nos ingredientes que você usa');
  assert.ok(iRende > 0 && iChips > 0 && iRende < iChips);
});
