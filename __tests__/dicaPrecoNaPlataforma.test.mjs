import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { dicaPrecoNaPlataforma, calcPrecoMesmoLucroDoBalcao, calcPrecoMinimoDelivery } from '../src/utils/deliveryPricing.js';
import { taxasPadraoDaPlataforma } from '../src/utils/deliveryPlataformasPadrao.js';

const CTX = { lucroPerc: 0.15, fixoPerc: 0.3, impostoPerc: 0, variavelPerc: 0.021, margemSegurancaPerc: 0.05 };
const IFOOD = { id: 1, plataforma: 'iFood', ...taxasPadraoDaPlataforma('iFood'), ativo: 1 };

test('produto com lucro no balcão: dica "ganha o mesmo"', () => {
  const d = dicaPrecoNaPlataforma({ precoBalcao: 10, cmvBalcao: 3, plat: IFOOD, contexto: CTX });
  assert.equal(d.tipo, 'mesmoLucro');
  assert.equal(d.preco, calcPrecoMesmoLucroDoBalcao({ precoBalcao: 10, cmvBalcao: 3, plat: IFOOD, contexto: CTX }).preco);
});

test('produto em prejuízo no balcão (Brigadeiro R$ 0,50): mostra o mínimo em vez de nada', () => {
  const d = dicaPrecoNaPlataforma({ precoBalcao: 0.5, cmvBalcao: 0.48, plat: IFOOD, contexto: CTX });
  assert.equal(d.tipo, 'minimo');
  const min = calcPrecoMinimoDelivery({ cmv: 0.48, plat: IFOOD, contexto: CTX, precoBalcao: 0.5 });
  assert.ok(min.ok);
  assert.equal(d.preco, min.preco);
  assert.ok(d.preco > 0.5);
});

test('sem custo e sem lucro: sem dica', () => {
  const d = dicaPrecoNaPlataforma({ precoBalcao: 0, cmvBalcao: 0, plat: IFOOD, contexto: CTX });
  assert.deepEqual(d, { tipo: null, preco: null });
});
