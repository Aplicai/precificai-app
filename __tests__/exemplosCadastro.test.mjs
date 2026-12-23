import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exemploDoCadastro } from '../src/utils/exemplosCadastro.js';

test('exemplo do cadastro segue o ramo da conta', () => {
  assert.equal(exemploDoCadastro('receitaBase', 'Confeitaria'), 'Ex: Massa de chocolate');
  assert.equal(exemploDoCadastro('receitaBase', 'Pizzaria'), 'Ex: Massa de pizza');
  assert.equal(exemploDoCadastro('combo', 'Confeitaria e doces'), 'Ex: Caixa com 6 docinhos');
  assert.ok(!/marmita/i.test(exemploDoCadastro('combo', 'Confeitaria')));
  assert.equal(exemploDoCadastro('produto', ''), 'Ex: Bolo de chocolate');
  assert.equal(exemploDoCadastro('receitaBase', 'xyz'), 'Ex: Recheio de chocolate');
  assert.equal(exemploDoCadastro('nada', 'Confeitaria'), '');
});
