import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { margemMediaPercent } from '../src/utils/margemMedia.js';

const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('média das margens em fração vira porcentagem', () => {
  perto(margemMediaPercent([{ margem: 0.2, precoVenda: 10 }, { margem: 0.4, precoVenda: 8 }]), 30);
});

test('produto sem preço (sentinela -1) fica fora', () => {
  perto(margemMediaPercent([{ margem: 0.3, precoVenda: 10 }, { margem: -1, precoVenda: 0 }]), 30);
});

test('margem negativa real entra na média', () => {
  perto(margemMediaPercent([{ margem: -0.1, precoVenda: 5 }, { margem: 0.3, precoVenda: 5 }]), 10);
});

test('valores não numéricos são ignorados', () => {
  perto(margemMediaPercent([{ margem: 'abc', precoVenda: 5 }, { margem: null }, { margem: undefined }, { margem: '' }, { margem: 0.5, precoVenda: 2 }]), 50);
});

test('lista vazia ou sem margens dá null (tela mostra —)', () => {
  assert.equal(margemMediaPercent([]), null);
  assert.equal(margemMediaPercent(null), null);
  assert.equal(margemMediaPercent([{ margem: -1, precoVenda: 0 }]), null);
});

test('não depende do campo antigo margemPercent', () => {
  perto(margemMediaPercent([{ margemPercent: 99, margem: 0.25, precoVenda: 4 }]), 25);
});
