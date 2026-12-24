// UX 1.0.1 (Frente C): Fitts (alvo de toque ≥ 48), Hick (menos escolhas no
// Mais) e "expandir no lugar" na lista de produtos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALVO_MINIMO, hitSlopPara, alvoDoChip } from '../src/utils/alvoToque.js';
import { separarMenuMais, PRINCIPAIS_DO_MAIS } from '../src/utils/menuMais.js';
import { alternarExpandido, linhasDoProdutoExpandido } from '../src/utils/produtoExpandido.js';

test('ALVO_MINIMO é 48', () => {
  assert.equal(ALVO_MINIMO, 48);
});

test('hitSlopPara completa até 48 em cada eixo', () => {
  assert.deepEqual(hitSlopPara(24), { top: 12, bottom: 12, left: 12, right: 12 });
  assert.deepEqual(hitSlopPara(48), { top: 0, bottom: 0, left: 0, right: 0 });
  assert.deepEqual(hitSlopPara(60), { top: 0, bottom: 0, left: 0, right: 0 });
  // ímpar arredonda para cima (nunca fica abaixo de 48)
  assert.deepEqual(hitSlopPara(23), { top: 13, bottom: 13, left: 13, right: 13 });
  // largura e altura separadas: pílula larga e baixa só cresce na vertical
  assert.deepEqual(hitSlopPara(120, 32), { top: 8, bottom: 8, left: 0, right: 0 });
});

test('hitSlopPara com tamanho inválido ainda garante 48', () => {
  assert.deepEqual(hitSlopPara(undefined), { top: 24, bottom: 24, left: 24, right: 24 });
  assert.deepEqual(hitSlopPara(NaN, 0), { top: 24, bottom: 24, left: 24, right: 24 });
});

test('Chip tocável tem minHeight >= 40 e hitSlop até 48', () => {
  for (const altura of [28, 36]) {
    const alvo = alvoDoChip(altura, true);
    assert.ok(alvo.minHeight >= 40, `minHeight ${alvo.minHeight}`);
    assert.ok(alvo.minHeight + alvo.hitSlop.top + alvo.hitSlop.bottom >= 48);
  }
});

test('Chip só de leitura mantém a altura da densidade e não ganha hitSlop', () => {
  assert.deepEqual(alvoDoChip(28, false), { minHeight: 28, hitSlop: undefined });
});

const GRUPOS = [
  { key: 'operacao', title: 'Dia a dia', groupColor: 'verde', items: [
    { key: 'embalagens' }, { key: 'financeiro' }, { key: 'atualizar_precos' },
    { key: 'tabela_precos' }, { key: 'listacompras' }, { key: 'combos' },
    { key: 'exportpdf' }, { key: 'delivery' },
  ] },
  { key: 'analise', title: 'Ver resultados', groupColor: 'laranja', items: [
    { key: 'relatorio' }, { key: 'bcg' }, { key: 'fluxo_dre' },
  ] },
  { key: 'conta', title: 'Sua conta', groupColor: 'roxo', items: [
    { key: 'config' }, { key: 'notificacoes' }, { key: 'suporte' },
  ] },
];

test('Mais: no máximo 6 itens visíveis, na ordem de importância', () => {
  const { principais } = separarMenuMais(GRUPOS);
  assert.ok(principais.length <= 6);
  assert.deepEqual(principais.map((i) => i.key), PRINCIPAIS_DO_MAIS);
  assert.deepEqual(principais.map((i) => i.key), ['embalagens', 'financeiro', 'delivery', 'listacompras', 'relatorio', 'suporte']);
  // cada item principal leva a cor do grupo de origem (ícone igual ao de antes)
  assert.equal(principais.find((i) => i.key === 'relatorio').groupColor, 'laranja');
});

test('Mais: nenhum destino some — cada item fica em exatamente um lugar', () => {
  const { principais, outros } = separarMenuMais(GRUPOS);
  const todos = [...principais.map((i) => i.key), ...outros.flatMap((g) => g.items.map((i) => i.key))];
  const original = GRUPOS.flatMap((g) => g.items.map((i) => i.key));
  assert.equal(todos.length, original.length);
  assert.deepEqual([...todos].sort(), [...original].sort());
  // os recolhidos mantêm o grupo e a ordem originais
  assert.deepEqual(outros.map((g) => g.key), ['operacao', 'analise', 'conta']);
  assert.deepEqual(outros[0].items.map((i) => i.key), ['atualizar_precos', 'tabela_precos', 'combos', 'exportpdf']);
});

test('Mais: item principal oculto (flag/plano) não é inventado; grupo vazio sai dos recolhidos', () => {
  const grupos = [
    { key: 'a', items: [{ key: 'financeiro' }, { key: 'x' }] },
    { key: 'b', items: [{ key: 'suporte' }] },
  ];
  const { principais, outros } = separarMenuMais(grupos);
  assert.deepEqual(principais.map((i) => i.key), ['financeiro', 'suporte']);
  assert.deepEqual(outros.map((g) => g.key), ['a']);
  assert.deepEqual(separarMenuMais([]), { principais: [], outros: [] });
  assert.deepEqual(separarMenuMais(undefined), { principais: [], outros: [] });
});

test('Mais: limite máximo respeitado mesmo com lista maior', () => {
  const { principais, outros } = separarMenuMais(GRUPOS, ['config', 'bcg', 'combos'], 2);
  assert.deepEqual(principais.map((i) => i.key), ['config', 'bcg']);
  assert.ok(outros.some((g) => g.items.some((i) => i.key === 'combos')));
});

test('Produto expandido: só um por vez; tocar de novo recolhe', () => {
  assert.equal(alternarExpandido(null, 5), 5);
  assert.equal(alternarExpandido(5, 7), 7);
  assert.equal(alternarExpandido(7, 7), null);
});

test('Produto expandido: custo, preço, lucro e lucro (%)', () => {
  const linhas = linhasDoProdutoExpandido({ custoTotal: 4, precoVenda: 10, lucro: 3.5, margem: 0.35 });
  assert.deepEqual(linhas.map((l) => l.label), ['Custo dos itens', 'Preço de venda', 'Lucro por venda', 'Lucro (%)']);
  assert.ok(linhas[0].valor.includes('4,00'));
  assert.ok(linhas[1].valor.includes('10,00'));
  assert.ok(linhas[2].valor.includes('3,50'));
  assert.equal(linhas[3].valor, '35,0%');
  assert.ok(linhas.every((l) => !l.negativo));
});

test('Produto expandido: prejuízo marca as linhas de lucro como negativas', () => {
  const linhas = linhasDoProdutoExpandido({ custoTotal: 12, precoVenda: 10, lucro: -2, margem: -0.2 });
  assert.equal(linhas[2].negativo, true);
  assert.equal(linhas[3].negativo, true);
});

test('Produto expandido: sem receita ou sem preço não mostra números inventados', () => {
  const semReceita = linhasDoProdutoExpandido({ semReceita: true, precoVenda: 10, margem: -2 });
  assert.equal(semReceita[2].valor, 'Falta a receita');
  assert.equal(semReceita[3].valor, 'Falta a receita');
  const semPreco = linhasDoProdutoExpandido({ custoTotal: 3, precoVenda: 0, lucro: -3, margem: -1 });
  assert.equal(semPreco[1].valor, 'Sem preço');
  assert.equal(semPreco[3].valor, 'Sem preço');
  assert.ok(!semPreco[3].negativo);
});
