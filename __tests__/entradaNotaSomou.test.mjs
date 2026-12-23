// Tour v6 conf (015): "Seu salário +R$ 8,88" em "Quanto cada resposta somou"
// x R$ 13,86 na composição. Bases diferentes (subiu na hora x parte do preço
// final); a nota diz isso numa frase só.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notaDoQuantoSomou } from '../src/screens/onboarding/entradaHelpers.js';

const camadas = [
  { chave: 'ingredientes', valor: 15 }, { chave: 'salario', valor: 13.86 },
  { chave: 'contas', valor: 1.2 }, { chave: 'perdas', valor: 1.45 }, { chave: 'lucro', valor: 6.24 },
];

test('salário e lucro diferentes: nomeia os dois, uma frase', () => {
  const somou = [{ chave: 'receita', valor: 17.78 }, { chave: 'salario', valor: 8.88 }, { chave: 'contas', valor: 1.2 }, { chave: 'perdas', valor: 1.45 }, { chave: 'lucro', valor: 10.19 }];
  const t = notaDoQuantoSomou(camadas, somou);
  assert.match(t, /o salário e o lucro mudam\.$/);
  assert.equal((t.match(/\./g) || []).length, 1);
  assert.doesNotMatch(t, /—/);
});

test('só o salário diferente: singular', () => {
  const somou = [{ chave: 'receita', valor: 10 }, { chave: 'salario', valor: 8.88 }];
  assert.match(notaDoQuantoSomou(camadas, somou), /o salário muda\.$/);
});

test('três ou mais diferentes: "os valores mudam"', () => {
  const somou = [{ chave: 'receita', valor: 10 }, { chave: 'salario', valor: 8 }, { chave: 'contas', valor: 0.5 }, { chave: 'lucro', valor: 10 }];
  assert.match(notaDoQuantoSomou(camadas, somou), /os valores mudam\.$/);
});

test('tudo igual ou sem dados: nota de sempre', () => {
  const somou = [{ chave: 'receita', valor: 10 }, { chave: 'salario', valor: 13.86 }];
  assert.equal(notaDoQuantoSomou(camadas, somou), 'É quanto o preço subiu a cada resposta que você deu.');
  assert.equal(notaDoQuantoSomou(null, null), 'É quanto o preço subiu a cada resposta que você deu.');
});
