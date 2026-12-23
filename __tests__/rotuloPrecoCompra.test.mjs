/** Testes — rótulos e validação da tela Atualizar Preços (auditoria pré-Play 12/2026). */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { quantidadeDoPreco, rotuloDoPreco, erroDoNovoPreco } from '../src/utils/rotuloPrecoCompra.js';

test('rótulo diz de quanto é o valor pago', () => {
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 395, unidade_medida: 'g' }), 'Quanto pagou pelo pacote de 395 g');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1.5, unidade_medida: 'kg' }), 'Quanto pagou pelo pacote de 1,5 kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 12, unidade_medida: 'un' }), 'Quanto pagou pelo pacote de 12 unidades');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 0, unidade_medida: 'g' }), 'Quanto pagou pelo pacote');
  assert.equal(rotuloDoPreco({ aba: 'embalagens', quantidade: 100, unidade_medida: 'Unidades' }), 'Preço do pacote com 100 unidades');
  assert.equal(rotuloDoPreco({ aba: 'embalagens', quantidade: 1 }), 'Preço da unidade');
  assert.equal(rotuloDoPreco({ aba: 'embalagens' }), 'Preço da embalagem');
  assert.equal(rotuloDoPreco({ aba: 'produtos' }), 'Preço de venda');
  assert.equal(quantidadeDoPreco(null), '');
});

test('tour desktop v6 (022/027): 1000 g e 1 kg dizem o pacote, não "por kg"', () => {
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1000, unidade_medida: 'g' }), 'Quanto pagou pelo pacote de 1 kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1, unidade_medida: 'kg' }), 'Quanto pagou pelo pacote de 1 kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1000, unidade_medida: 'ml' }), 'Quanto pagou pelo pacote de 1 L');
  for (const q of [[1000, 'g'], [1, 'kg'], [1000, 'ml'], [1, 'L'], [395, 'g']]) {
    assert.doesNotMatch(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: q[0], unidade_medida: q[1] }), /por (kg|litro)$/);
  }
});

test('tour 6 (H16): 2000 g vira 2 kg; 4740 g, 4,74 kg; 1500 ml, 1,5 L', () => {
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 2000, unidade_medida: 'g' }), 'Quanto pagou pelo pacote de 2 kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 4740, unidade_medida: 'g' }), 'Quanto pagou pelo pacote de 4,74 kg');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 1500, unidade_medida: 'ml' }), 'Quanto pagou pelo pacote de 1,5 L');
  assert.equal(rotuloDoPreco({ aba: 'insumos', quantidade_bruta: 999, unidade_medida: 'g' }), 'Quanto pagou pelo pacote de 999 g');
});

test('preço zero bloqueado para ingrediente e embalagem', () => {
  assert.ok(erroDoNovoPreco(0, 'insumos'));
  assert.ok(erroDoNovoPreco(0, 'embalagens'));
  assert.equal(erroDoNovoPreco(0, 'produtos'), null);
  assert.ok(erroDoNovoPreco(NaN, 'produtos'));
  assert.ok(erroDoNovoPreco(-1, 'combos'));
  assert.equal(erroDoNovoPreco(12.5, 'insumos'), null);
});
