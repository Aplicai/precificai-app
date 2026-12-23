/**
 * Testes — as 80 reações aprovadas no app (23/12/2026): SVG gerado, regras de
 * reação (src/components/preci/reacoes.js), dicas sem repetir
 * (src/utils/dicaSemRepetir.js) e o catálogo de dicas (src/data/preciDicas.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REACOES_SVG, REACOES } from '../src/components/preci/reacoesSvg.js';
import { REACAO_DO_MOMENTO, reacaoDe, reacaoValida, podeEspelhar } from '../src/components/preci/reacoes.js';
import { indiceDaVez, ordemEmbaralhada } from '../src/utils/dicaSemRepetir.js';
import { DICAS } from '../src/data/preciDicas.js';

// As 6 originais (feliz, fraco, pensa têm plaquinha com texto: R$ 1,49, OPA, PREJUÍZO!, R$?).
const COM_PLACA = new Set(['feliz', 'fraco', 'pensa']);

test('as 80 reações aprovadas estão no app, claro e escuro; só as originais com plaquinha têm texto', () => {
  assert.equal(REACOES.length, 81);
  for (const k of REACOES) {
    const [claro, escuro] = REACOES_SVG[k];
    for (const x of [claro, escuro]) {
      assert.match(x, /^<svg[^>]*viewBox="[-0-9 .]+"/, k);
      if (!COM_PLACA.has(k)) assert.doesNotMatch(x, /<text/, k);
    }
  }
});

test('todo momento aponta para uma reação que existe; prejuízo é só fraco', () => {
  for (const [m, k] of Object.entries(REACAO_DO_MOMENTO)) assert.ok(REACOES.includes(k), `${m} → ${k}`);
  assert.equal(reacaoDe('prejuizo'), 'fraco');
  assert.equal(reacaoValida('nao-existe'), 'dica');
  assert.equal(podeEspelhar('lucro'), false);
  assert.equal(podeEspelhar('dica'), true);
});

test('dica da vez: passa por todas antes de repetir', () => {
  for (const n of [1, 5, 23]) {
    const vistos = new Set();
    for (let c = 0; c < n; c++) vistos.add(indiceDaVez(n, c, 'ingredientes'));
    assert.equal(vistos.size, n);
    assert.equal(indiceDaVez(n, n, 'ingredientes'), indiceDaVez(n, 0, 'ingredientes'));
  }
  assert.deepEqual(ordemEmbaralhada(10, 'x'), ordemEmbaralhada(10, 'x'));
  assert.equal(indiceDaVez(0, 3), -1);
});

test('catálogo de dicas: voz da Precí', () => {
  for (const [tela, lista] of Object.entries(DICAS)) {
    assert.ok(Array.isArray(lista) && lista.length >= 20, `${tela}: mínimo 20 dicas (tem ${lista.length})`);
    const textos = new Set();
    for (const d of lista) {
      assert.equal(typeof d.texto, 'string', tela);
      assert.ok(d.texto.length <= 96, `${tela}: longa demais: ${d.texto}`);
      assert.doesNotMatch(d.texto, /—|–|\bCMV\b|markup|margem/i, `${tela}: ${d.texto}`);
      // "Duas frases curtas separadas por ponto" (cara de ChatGPT): um ponto final só no fim.
      assert.doesNotMatch(d.texto.replace(/R\$ ?[\d.,]+/g, '').replace(/\d+[.,]\d+/g, ''), /[.!?]\s+\S/, `${tela}: duas frases: ${d.texto}`);
      assert.ok(!textos.has(d.texto), `${tela}: repetida: ${d.texto}`);
      textos.add(d.texto);
      if (d.reacao) assert.ok(REACOES.includes(d.reacao), `${tela}: reação ${d.reacao}`);
    }
  }
});

test('tour v6 (330): dica de recurso que a conta não usa (requer) fica de fora', async () => {
  const { dicasPossiveis } = await import('../src/utils/dicaSemRepetir.js');
  const { DICAS } = await import('../src/data/preciDicas.js');
  const lista = [{ texto: 'a' }, { texto: 'b', requer: 'produtos' }];
  assert.equal(dicasPossiveis(lista, { produtos: false }).length, 1);
  assert.equal(dicasPossiveis(lista, { produtos: true }).length, 2);
  assert.equal(dicasPossiveis(lista, null).length, 2, 'sem saber: mantém');
  // Mais (conta vazia): nada de Ranking.
  const semProdutos = dicasPossiveis(DICAS.mais, { produtos: false });
  assert.ok(!semProdutos.some((d) => /ranking/i.test(d.texto)));
  assert.ok(semProdutos.length >= 10, 'ainda sobram dicas para conta vazia');
  const { REQUISITOS_DICA } = await import('../src/utils/dicaSemRepetir.js');
  for (const lista2 of Object.values(DICAS)) for (const d of lista2) {
    if (!d.requer) continue;
    for (const r of [].concat(d.requer)) assert.ok(REQUISITOS_DICA[r], `requer desconhecido: ${r}`);
  }
});

test('tour v6 (322/339): conta vazia não ouve dica de coisa que não tem', async () => {
  const { dicasPossiveis, REQUISITOS_DICA } = await import('../src/utils/dicaSemRepetir.js');
  const { DICAS } = await import('../src/data/preciDicas.js');
  const vazia = Object.fromEntries(Object.keys(REQUISITOS_DICA).map((k) => [k, false]));
  const home = dicasPossiveis(DICAS.home, vazia);
  assert.ok(!home.some((d) => /olhinho|lista de compras|ranking/i.test(d.texto)));
  assert.ok(home.length >= 10, 'ainda sobram dicas na Home para conta vazia');
  // Lista com vários requisitos: precisa de todos.
  const l = [{ texto: 'x', requer: ['produtos', 'vendas'] }];
  assert.equal(dicasPossiveis(l, { produtos: true, vendas: false }).length, 0);
  assert.equal(dicasPossiveis(l, { produtos: true, vendas: true }).length, 1);
  assert.equal(dicasPossiveis(l, { produtos: true }).length, 1, 'sem saber das vendas: mantém');
});
