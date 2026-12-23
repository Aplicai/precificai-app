/**
 * Testes — tour v5b (Android): campo de valor que perde o 1º dígito,
 * "arredondado" do Sugerir preço abaixo do sugerido, média de custo distorcida
 * por um produto com prejuízo, voltar do Simulador e legenda do "Repensar".
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

import { selecionarTudoAoFocarProps } from '../src/utils/selecionarAoFocar.js';
import { suggestPrice, precoArredondado, mostrarBotaoPsicologico } from '../src/services/aiPricing.js';
import { mixDeCusto, vendasPorProduto } from '../src/utils/mixDeCusto.js';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

// ── 1. Campo de valor perde o primeiro dígito (prints 083-089) ──────────────
test('Android: não usa o selectTextOnFocus do RN (re-seleciona tudo no 1º layout depois de digitar)', () => {
  const props = selecionarTudoAoFocarProps('android');
  assert.equal(props.selectTextOnFocus, undefined);
  assert.equal(typeof props.onFocus, 'function');
});

test('Android: seleciona tudo UMA vez, no foco, pelo setSelection do TextInput', () => {
  const chamadas = [];
  const alvo = { setSelection: (a, b) => chamadas.push([a, b]) };
  selecionarTudoAoFocarProps('android').onFocus({ currentTarget: alvo, target: 123 });
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0][0], 0);
  assert.ok(chamadas[0][1] >= 1000, 'fim além do texto (o nativo limita ao tamanho)');
});

test('Android: foco sem instância com setSelection não quebra', () => {
  const { onFocus } = selecionarTudoAoFocarProps('android');
  assert.doesNotThrow(() => onFocus({ target: 42 }));
  assert.doesNotThrow(() => onFocus(undefined));
});

// ── 2. "Ou arredondado" abaixo do sugerido (print 060) ──────────────────────
test('preço arredondado nunca fica abaixo do sugerido', () => {
  // Tour v6 (211): o final mais perto acima, não um salto de 40 centavos.
  assert.equal(precoArredondado(1.34), 1.39);
  assert.equal(precoArredondado(1.5), 1.5);
  assert.equal(precoArredondado(1.51), 1.59);
  assert.equal(precoArredondado(12.85), 12.9);
  assert.equal(precoArredondado(12.95), 12.99);
  assert.equal(precoArredondado(13.05), 13.49);
  assert.equal(precoArredondado(1.99), 1.99);
  assert.equal(precoArredondado(0.62), 0.69);
  assert.equal(precoArredondado(9.95), 9.99);
  assert.equal(precoArredondado(10.01), 10.49);
  for (let c = 0.05; c < 60; c += 0.37) {
    const r = precoArredondado(c);
    assert.ok(r >= c - 1e-9, `${c} → ${r}`);
  }
});

test('suggestPrice: preco_psicologico >= preco_sugerido para vários custos', async () => {
  for (const cmv of [0.31, 0.47, 0.5, 1.2, 3.33, 7.9, 12.4]) {
    const r = await suggestPrice({ cmv, despesas_variaveis_pct: 0.05, despesas_fixas_pct: 0.2, margem_alvo: 0.15 });
    assert.ok(r.preco_psicologico >= r.preco_sugerido, `${cmv}: ${r.preco_psicologico} < ${r.preco_sugerido}`);
  }
});

test('botão do arredondado não aparece se ele for menor que o sugerido', () => {
  assert.equal(mostrarBotaoPsicologico({ preco_sugerido: 2.05, preco_psicologico: 1.99 }), false);
  assert.equal(mostrarBotaoPsicologico({ preco_sugerido: 1.34, preco_psicologico: 1.49 }), true);
});

// ── 3. Um produto com prejuízo enorme distorce a média (prints 047, 065) ────
const BRIG = { id: 'b', nome: 'Brigadeiro', custo: 0.5, preco: 1.5 };
const BEIJ = { id: 'j', nome: 'Beijinho teste', custo: 5.2, preco: 2.5 };

test('mix: com vendas anotadas pesa pelo que vendeu', () => {
  const m = mixDeCusto([BRIG, BEIJ], { b: 100, j: 2 });
  assert.equal(m.base, 'vendas');
  assert.ok(Math.abs(m.perc - (0.5 * 100 + 5.2 * 2) / (1.5 * 100 + 2.5 * 2)) < 1e-9);
  assert.deepEqual(m.foraDaMedia, []);
});

test('mix: sem vendas, produto que custa mais que o preço fica fora da média (e é apontado)', () => {
  const m = mixDeCusto([BRIG, BEIJ], {});
  assert.equal(m.base, 'cardapio');
  assert.ok(Math.abs(m.perc - 0.5 / 1.5) < 1e-9, String(m.perc));
  assert.deepEqual(m.foraDaMedia, ['Beijinho teste']);
});

test('mix: sem vendas e TODOS com prejuízo, mostra a conta real (não esconde)', () => {
  const m = mixDeCusto([BEIJ], {});
  assert.ok(m.perc > 2);
  assert.deepEqual(m.foraDaMedia, []);
});

test('mix: sem produtos → 0', () => {
  assert.equal(mixDeCusto([], {}).perc, 0);
});

test('vendasPorProduto soma as quantidades', () => {
  assert.deepEqual(vendasPorProduto([
    { produto_id: 'b', quantidade: 10 }, { produto_id: 'b', quantidade: '5' }, { produto_id: 'j', quantidade: null },
  ]), { b: 15, j: 0 });
  assert.deepEqual(vendasPorProduto(null), {});
});

test('Home, Relatórios e Simulador usam o mesmo mix de custo', () => {
  for (const f of ['screens/HomeScreen.js', 'screens/RelatorioSimplesScreen.js', 'screens/SimuladorScreen.js']) {
    assert.match(src(f), /mixDeCusto\(/, f);
  }
});

// ── 5. Voltar do Simulador aberto pelo produto (print 066) ──────────────────
test('Simulador aberto pela ficha abre na pilha atual (não na do Mais)', () => {
  const nav = src('navigation/AppNavigator.js');
  const produtosStack = nav.slice(nav.indexOf('function ProdutosStack'), nav.indexOf('function isDesktopWebNow'));
  assert.match(produtosStack, /name="Simulador"/);
  const form = src('screens/ProdutoFormScreen.js');
  assert.doesNotMatch(form, /navigate\('Mais', \{ screen: 'Simulador'/);
  assert.match(form, /navigation\.navigate\('Simulador'\)/);
});

// ── 6. Legenda do "Repensar" (print 079) ────────────────────────────────────
test('legenda do Repensar cobre produto com prejuízo', () => {
  const bcg = src('screens/MatrizBCGScreen.js');
  const abacaxi = bcg.slice(bcg.indexOf("'Abacaxi': {"), bcg.indexOf('const CLASSIFICATION_ORDER'));
  assert.match(abacaxi, /prejuízo/);
  assert.match(src('components/BCGQuadranteModal.js'), /prejuízo ou vendem pouco/);
});
