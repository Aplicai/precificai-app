// Tour v8 (web + Android, 24/12/2026): correções dos achados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { garantirRaizDasAbas, lerNavegacao, serializarNavegacao, RAIZ_DAS_ABAS } from '../src/utils/navegacaoPersistida.js';

const ler = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

const abas = (aba, pilha) => ({
  type: 'stack', index: 0,
  routes: [{
    name: 'MainTabs',
    state: { type: 'tab', index: 0, routes: [{ name: aba, state: { type: 'stack', stale: false, index: pilha.length - 1, routes: pilha.map((name) => ({ name, key: `${name}-1` })) } }] },
  }],
});

test('GRAVE 1: diálogos do Financeiro montam só ao abrir (portal por cima da folha "Custos do mês")', () => {
  const src = ler('src/screens/FinanceiroConfigScreen.js');
  assert.match(src, /\{editModal \? \(\s*<Modal visible=\{!!editModal && isFocused\}/);
  assert.match(src, /\{currencyModal \? \(\s*<CurrencyInputModal/);
  assert.match(src, /\{confirmDelete \? \(\s*<ConfirmDeleteModal/);
  assert.match(src, /\{ajuda \? <AjudaPreciModal/);
  // "Salvo" também aparece dentro da folha (o toast da tela fica atrás dela).
  const folha = src.slice(src.indexOf('function renderFolhaSecao()'), src.indexOf('function regimeAtual()'));
  assert.match(folha, /savedFeedback \?/);
});

test('GRAVE 2: o preço que conta chega ao valor certo mesmo sem requestAnimationFrame', () => {
  const src = ler('src/components/onboarding/PilhaDoPreco.js');
  const corpo = src.slice(src.indexOf('export function PrecoContando'), src.indexOf('/** Uma linha da lista'));
  assert.match(corpo, /setTimeout\(\(\) => \{ anim\.stop\(\); v\.setValue\(alvo\); setMostra\(alvo\); \}/);
  assert.match(corpo, /clearTimeout\(t\)/);
});

test('GRAVE 3: Combos mostra esqueleto (não "Nenhum combo criado") antes da 1ª leitura', () => {
  const src = ler('src/screens/DeliveryCombosScreen.js');
  assert.match(src, /const \[listaCarregada, setListaCarregada\] = useState\(false\)/);
  assert.match(src, /finally \{\s*isLoadingRef\.current = false;\s*setListaCarregada\(true\);/);
  assert.equal((src.match(/!listaCarregada \?/g) || []).length, 2, 'desktop e celular');
});

test('MÉDIO 4: pilha restaurada só com Combos ganha ProdutosList por baixo', () => {
  const txt = serializarNavegacao('u1', abas('Produtos', ['CombosScreen']));
  const lido = lerNavegacao(txt, 'u1');
  const pilha = lido.routes[0].state.routes[0].state;
  assert.deepEqual(pilha.routes.map((r) => r.name), ['ProdutosList', 'CombosScreen']);
  assert.equal(pilha.index, 1);
  assert.equal(pilha.stale, true);
});

test('MÉDIO 4: pilha que já começa na raiz fica igual; aba desconhecida não muda', () => {
  const ok = abas('Produtos', ['ProdutosList', 'CombosScreen']);
  assert.deepEqual(garantirRaizDasAbas(ok), ok);
  const outra = abas('Xyz', ['A']);
  assert.deepEqual(garantirRaizDasAbas(outra), outra);
  for (const aba of ['Início', 'Insumos', 'Preparos', 'Embalagens', 'Mais']) {
    const p = garantirRaizDasAbas(abas(aba, ['Qualquer'])).routes[0].state.routes[0].state;
    assert.equal(p.routes[0].name, RAIZ_DAS_ABAS[aba]);
  }
});

test('MÉDIO 4: barra lateral abre a tela com a raiz da aba por baixo (initial: false)', () => {
  const src = ler('src/components/web/Sidebar.js');
  assert.match(src, /initial: false/);
});
