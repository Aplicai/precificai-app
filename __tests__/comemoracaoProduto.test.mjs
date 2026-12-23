import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { textosComemoracaoProduto } from '../src/utils/comemoracaoProduto.js';

test('2º produto: título, preço/lucro e convite para o 3º', () => {
  const t = textosComemoracaoProduto({ numero: 2, produto: { nome: 'Beijinho', preco: 2.65, lucro: 0.4 } });
  assert.equal(t.titulo, '2 produtos com preço certo!');
  assert.match(t.detalhe, /^Beijinho: R\$\s?2,65, com R\$\s?0,40 de lucro em cada\.$/);
  assert.equal(t.progresso, 2);
  assert.equal(t.total, 3);
  assert.equal(t.textoProgresso, 'Mais 1 e sua tabela de preços para o WhatsApp fica completa.');
  assert.equal(t.botaoProximo, 'Fazer o 3º agora');
  assert.equal(t.completou, false);
});

test('3º produto: completa a meta e sem botão de próximo', () => {
  const t = textosComemoracaoProduto({ numero: 3, produto: { nome: 'Bolo', preco: 40, lucro: 6 } });
  assert.equal(t.titulo, '3 produtos com preço certo!');
  assert.equal(t.progresso, 3);
  assert.equal(t.completou, true);
  assert.equal(t.botaoProximo, null);
  assert.match(t.textoProgresso, /tabela de preços .* está pronta/);
});

test('prejuízo é dito com clareza; sem produto não inventa detalhe', () => {
  const t = textosComemoracaoProduto({ numero: 2, produto: { nome: 'Pudim', preco: 5, lucro: -0.5 } });
  assert.match(t.detalhe, /prejuízo/);
  assert.equal(textosComemoracaoProduto({ numero: 2 }).detalhe, '');
  assert.equal(textosComemoracaoProduto({ numero: 5 }).progresso, 3);
});

test('Tour v5 (198): a Precí felicita numa frase só e o rótulo não grita', async () => {
  const { textosComemoracaoProduto: tx } = await import('../src/utils/comemoracaoProduto.js');
  for (const n of [1, 2, 3]) {
    const t = tx({ numero: n });
    assert.ok(t.fala && t.fala.length <= 96, t.fala);
    assert.doesNotMatch(t.fala, /[.!?]\s+\S|margem|[—–]/i, t.fala);
    assert.notEqual(t.rotuloProgresso, t.rotuloProgresso.toUpperCase());
  }
  assert.match(tx({ numero: 3 }).fala, /tabela/);
});
