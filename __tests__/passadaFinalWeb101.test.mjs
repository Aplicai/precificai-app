/**
 * Passada final da versão web 1.0.1 (prints em tour-v8/web-prints-final).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { abasComPilhaLimpa, RAIZ_DAS_ABAS } from '../src/utils/navegacaoPersistida.js';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const abasComPilhaVelha = () => ({
  key: 'tab-1', type: 'tab', index: 0,
  routeNames: ['Início', 'Produtos', 'Mais'],
  routes: [
    { key: 'ini', name: 'Início', state: { key: 's0', index: 0, routes: [{ key: 'h', name: 'HomeMain' }] } },
    { key: 'pro', name: 'Produtos', state: { key: 's1', index: 2, routes: [
      { key: 'a', name: 'ProdutosList' }, { key: 'b', name: 'ProdutoForm' }, { key: 'c', name: 'Simulador' },
    ] } },
    { key: 'mai', name: 'Mais', state: { key: 's2', index: 1, routes: [
      { key: 'd', name: 'Configuracoes' }, { key: 'e', name: 'Privacidade' },
    ] } },
  ],
});

test('MÉDIO 1: menu lateral troca a pilha velha da aba pela tela pedida', () => {
  const novo = abasComPilhaLimpa(abasComPilhaVelha(), 'Mais', 'FinanceiroMain', { _t: 1 });
  assert.equal(novo.index, 2);
  const mais = novo.routes[2];
  assert.equal(mais.key, 'mai');
  assert.deepEqual(mais.state, { index: 0, routes: [{ name: 'FinanceiroMain', params: { _t: 1 } }] });
  // Outras abas ficam como estavam.
  assert.equal(novo.routes[1].state.routes.length, 3);
});

test('MÉDIO 1: fora do Mais a raiz da aba fica por baixo da tela pedida', () => {
  const p = abasComPilhaLimpa(abasComPilhaVelha(), 'Produtos', 'ProdutosList', { _t: 2 });
  assert.equal(p.index, 1);
  assert.deepEqual(p.routes[1].state, { index: 0, routes: [{ name: 'ProdutosList', params: { _t: 2 } }] });
  const c = abasComPilhaLimpa(abasComPilhaVelha(), 'Produtos', 'CombosScreen', { _t: 3 });
  assert.deepEqual(c.routes[1].state.routes.map((r) => r.name), [RAIZ_DAS_ABAS.Produtos, 'CombosScreen']);
  assert.equal(c.routes[1].state.index, 1);
});

test('MÉDIO 1: estado sem a aba ou inválido → null (cai no navigate)', () => {
  assert.equal(abasComPilhaLimpa(null, 'Mais', 'FinanceiroMain'), null);
  assert.equal(abasComPilhaLimpa({ routes: [] }, 'Mais', 'FinanceiroMain'), null);
  assert.equal(abasComPilhaLimpa(abasComPilhaVelha(), 'Insumos', 'MateriasPrimas'), null);
});

test('MÉDIO 1: Sidebar reseta o navegador das ABAS (target), não a pilha raiz', () => {
  const src = ler('src/components/web/Sidebar.js');
  assert.match(src, /abasComPilhaLimpa\(/);
  assert.match(src, /target: abas\.key/);
  assert.doesNotMatch(src, /routes: \(navState\?\.routes \|\| \[\]\)\.map/);
});
