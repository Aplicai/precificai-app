import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faixaSemRepetirPreco, perguntaDoRende } from '../src/screens/onboarding/entradaHelpers.js';

test('faixa do topo não repete o preço do cartão', () => {
  assert.equal(faixaSemRepetirPreco('Preço agora R$ 2,79, só com os ingredientes e a embalagem'), 'Por enquanto, só os ingredientes e a embalagem');
  assert.equal(faixaSemRepetirPreco('Preço agora R$ 3,10 (+R$ 0,31 com o lucro)'), '+R$ 0,31 com o lucro');
  assert.equal(faixaSemRepetirPreco('Preço agora R$ 1.203,10 (−R$ 0,31 com 12 fatias)'), '−R$ 0,31 com 12 fatias');
  assert.equal(faixaSemRepetirPreco('Preço agora R$ 3,10, igual ao de antes'), 'Igual ao de antes');
  assert.equal(faixaSemRepetirPreco('Preço agora R$ 3,10'), null);
  assert.equal(faixaSemRepetirPreco('Seu salário: + R$ 0,34 em cada unidade'), 'Seu salário: + R$ 0,34 em cada unidade');
  assert.equal(faixaSemRepetirPreco(''), null);
});

test('pergunta do rende com o gênero da porção', () => {
  assert.equal(perguntaDoRende('fatias'), 'Em quantas fatias você corta a receita?');
  assert.equal(perguntaDoRende('potes'), 'Quantos potes saem da receita?');
  assert.equal(perguntaDoRende('unidades'), 'Quantas unidades saem da receita?');
  assert.equal(perguntaDoRende('porções'), 'Quantas porções saem da receita?');
  assert.equal(perguntaDoRende('marmitas'), 'Quantas marmitas saem da receita?');
});
