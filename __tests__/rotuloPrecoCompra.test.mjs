/** Testes — rótulos e validação da tela Atualizar Preços (auditoria pré-Play 12/2026). */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { quantidadeDoPreco, rotuloDoPreco, erroDoNovoPreco } from '../src/utils/rotuloPrecoCompra.js';

test('rótulo diz de quanto é o valor pago', () => {
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 395, unidade_medida: 'g' }), 'Valor pago por 395 g');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1.5, unidade_medida: 'kg' }), 'Valor pago por 1,5 kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 12, unidade_medida: 'un' }), 'Valor pago por 12 unidades');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 0, unidade_medida: 'g' }), 'Valor pago');
  assert.equal(rotuloDoPreco({ aba: 'embalagens', quantidade: 100, unidade_medida: 'Unidades' }), 'Preço do pacote com 100 unidades');
  assert.equal(rotuloDoPreco({ aba: 'embalagens', quantidade: 1 }), 'Preço do pacote com 1 unidade');
  assert.equal(rotuloDoPreco({ aba: 'embalagens' }), 'Preço da embalagem');
  assert.equal(rotuloDoPreco({ aba: 'produtos' }), 'Preço de venda');
  assert.equal(quantidadeDoPreco(null), '');
});

test('1000 g / 1 kg vira "por kg" e 1000 ml / 1 L vira "por litro"', () => {
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1000, unidade_medida: 'g' }), 'Valor pago por kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1, unidade_medida: 'kg' }), 'Valor pago por kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1000, unidade_medida: 'ml' }), 'Valor pago por litro');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1, unidade_medida: 'L' }), 'Valor pago por litro');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 395, unidade_medida: 'g' }), 'Valor pago por 395 g');
});

test('tour 6 (H16): 2000 g vira 2 kg; 4740 g, 4,74 kg; 1500 ml, 1,5 L', () => {
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 2000, unidade_medida: 'g' }), 'Valor pago por 2 kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 4740, unidade_medida: 'g' }), 'Valor pago por 4,74 kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1500, unidade_medida: 'ml' }), 'Valor pago por 1,5 L');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 999, unidade_medida: 'g' }), 'Valor pago por 999 g');
});

test('preço zero bloqueado para ingrediente e embalagem', () => {
  assert.ok(erroDoNovoPreco(0, 'insumos'));
  assert.ok(erroDoNovoPreco(0, 'embalagens'));
  assert.equal(erroDoNovoPreco(0, 'produtos'), null);
  assert.ok(erroDoNovoPreco(NaN, 'produtos'));
  assert.ok(erroDoNovoPreco(-1, 'combos'));
  assert.equal(erroDoNovoPreco(12.5, 'insumos'), null);
});
