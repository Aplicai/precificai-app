// Tour 8: C06 (cardápio sem grupos/perguntas), B06 (massa de brigadeiro com
// granulado e forminha), C14 (tábua como embalagem), F12 (2500 sem vírgula).
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { normalizarItensCardapio, pareceBase, opcoesDaDuvida } from '../src/utils/cardapio.js';
import { validarRespostaIA, itensParaReceitaBase } from '../src/utils/montarReceita.js';
import { buscarSugestao, ingredientesParaReceitaBase, limparCacheIA } from '../src/services/montarReceitaService.js';
import { avisoValorSemVirgula } from '../src/utils/insumoFormHelpers.js';

const dbFalso = () => {
  const inseridos = [];
  let id = 10;
  return {
    inseridos,
    async getAllAsync() { return []; },
    async getFirstAsync() { return null; },
    async runAsync(sql, args) { inseridos.push({ sql, args }); id += 1; return { lastInsertRowId: id }; },
  };
};

test('C06: item sem preço com nome de base ganha pergunta (sem mudar o tipo)', () => {
  const itens = normalizarItensCardapio([
    { nome: 'Picanha na tábua', preco: 150, tipo: 'produto' },
    { nome: 'Molho especial', preco: null, tipo: 'produto' },
    { nome: 'Massa de pizza', preco: null },
    { nome: 'Molho da casa', preco: 5, tipo: 'produto' },
  ]);
  const por = Object.fromEntries(itens.map((i) => [i.nome, i]));
  assert.equal(por['Picanha na tábua'].duvida, null);
  assert.equal(por['Molho especial'].tipo, 'produto');
  assert.match(por['Molho especial'].duvida, /^Você vende molho especial ou usa dentro de outros produtos\?$/);
  assert.ok(por['Massa de pizza'].duvida);
  assert.equal(por['Molho da casa'].duvida, null, 'com preço é vendido: sem pergunta');
  assert.deepEqual(opcoesDaDuvida(por['Molho especial']).map((o) => o.tipo), ['produto', 'base', 'ingrediente']);
  assert.equal(pareceBase('Picanha'), false);
});

test('C06: pergunta da IA tem prioridade', () => {
  const [it] = normalizarItensCardapio([{ nome: 'Pão australiano', tipo: 'base', duvida: 'Você faz o pão ou compra pronto?' }]);
  assert.equal(it.duvida, 'Você faz o pão ou compra pronto?');
});

test('C14: tábua/travessa não é embalagem; descartável fica', () => {
  const ing = [{ nome: 'Picanha', quantidade: 600, unidade: 'g' }, { nome: 'Mandioca', quantidade: 500, unidade: 'g' }];
  assert.equal(validarRespostaIA({ tipo: 'produto', porcao: 'porção', rende: 1, ingredientes: ing, embalagem: 'Tábua de madeira' }, 'Tchó Tchó').embalagem, null);
  assert.equal(validarRespostaIA({ tipo: 'produto', porcao: 'porção', rende: 1, ingredientes: ing, embalagem: 'Travessa' }, 'Tchó Tchó').embalagem, null);
  assert.deepEqual(validarRespostaIA({ tipo: 'produto', porcao: 'porção', rende: 1, ingredientes: ing, embalagem: 'Bandeja descartável' }, 'Tchó Tchó').embalagem, ['Bandeja descartável', null]);
  assert.equal(validarRespostaIA({ tipo: 'base', porcao: 'g', rende: 1, ingredientes: ing, embalagem: 'Pote' }, 'Massa').embalagem, null);
});

test('B06: receita base sem forminha nem granulado (queijo prato fica)', () => {
  const itens = [
    { nome: 'Leite condensado', q: 395, un: 'g', emb: false },
    { nome: 'Chocolate granulado', q: 80, un: 'g', emb: false },
    { nome: 'Forminha nº 5', q: 1, un: 'un', emb: false },
    { nome: 'Queijo prato', q: 100, un: 'g', emb: false },
    { nome: 'Pote 250 ml', q: 1, un: 'un', emb: true },
  ];
  assert.deepEqual(itensParaReceitaBase(itens, 'Massa de brigadeiro').map((i) => i.nome), ['Leite condensado', 'Queijo prato']);
  assert.deepEqual(itensParaReceitaBase(itens, 'Cobertura de granulado').map((i) => i.nome), ['Leite condensado', 'Chocolate granulado', 'Queijo prato']);
});

test('B06: "massa de brigadeiro" pede a receita à IA (não reaproveita o Brigadeiro da biblioteca)', async () => {
  limparCacheIA();
  let pediu = null;
  const receita = { conhecido: true, tipo: 'base', porcao: 'g', rende: 1, embalagem: 'Forminha nº 5', ingredientes: [
    { nome: 'Leite condensado', quantidade: 395, unidade: 'g' },
    { nome: 'Chocolate em pó', quantidade: 40, unidade: 'g' },
    { nome: 'Manteiga', quantidade: 15, unidade: 'g' },
  ] };
  const sug = await buscarSugestao({ db: dbFalso(), nomeProduto: 'Massa de brigadeiro', segmento: 'Confeitaria', invocar: async (fn, opts) => { pediu = opts?.body?.produto; return { data: { ok: true, receita } }; } });
  assert.equal(pediu, 'Massa de brigadeiro');
  assert.equal(sug.tipo, 'base');
  assert.ok(!sug.itens.some((i) => i.emb), 'sem embalagem');
  assert.ok(!sug.itens.some((i) => /granulado/i.test(i.nome)));
});

test('B06: IA fora do ar → biblioteca, mas o formulário da base vem sem granulado e forminha', async () => {
  limparCacheIA();
  const db = dbFalso();
  const sug = await buscarSugestao({ db, nomeProduto: 'Massa de brigadeiro', segmento: 'Confeitaria', invocar: async () => ({ data: { ok: false } }) });
  const itens = sug.itens.map((i) => ({ nome: i.nome, q: i.q, un: i.un, emb: i.emb, preco: i.preco }));
  const r = await ingredientesParaReceitaBase(db, itens, 'Massa de brigadeiro');
  const nomes = db.inseridos.map((x) => x.args[0]);
  assert.ok(r.itens.length >= 3);
  assert.ok(!nomes.some((n) => /granulado|forminha/i.test(n)), nomes.join(', '));
});

test('F12: "2500" sem vírgula avisa o que foi entendido', () => {
  assert.equal(avisoValorSemVirgula('2500'), 'Entendi R$ 2.500,00. Se foi R$ 25,00, escreva 25,00.');
  assert.equal(avisoValorSemVirgula('25,00'), null);
  assert.equal(avisoValorSemVirgula('250'), null);
  assert.equal(avisoValorSemVirgula(''), null);
});
