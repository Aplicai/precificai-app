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

import { nadaMudouNoFormulario, nadaMudouNaFicha } from '../src/utils/salvarSemMudanca.js';

test('MÉDIO 5: preço do balcão e custo do Plataformas vêm da mesma linha do produto; foco relê do servidor', () => {
  const src = ler('src/screens/DeliveryHubScreen.js');
  assert.match(src, /const balcao = safeNum\(prod \? prod\.preco_venda : p\.preco_venda\)/);
  assert.match(src, /useFocusEffect\(useCallback\(\(\) => \{ clearQueryCache\(\); loadData\(\); \}, \[\]\)\)/);
});

test('MÉDIO 6: formulário igual ao aberto → nada a gravar', () => {
  const snap = JSON.stringify({ nome: 'Pudim', itens: [] });
  assert.equal(nadaMudouNoFormulario({ editando: true, snapshotPronto: true, snapshotInicial: snap, snapshotAtual: snap }), true);
  assert.equal(nadaMudouNoFormulario({ editando: true, snapshotPronto: true, snapshotInicial: snap, snapshotAtual: snap, precoResolvido: 8, precoNoForm: 8 }), true);
});

test('MÉDIO 6: qualquer diferença, sem base ou criando → salva normal', () => {
  const snap = JSON.stringify({ nome: 'Pudim' });
  assert.equal(nadaMudouNoFormulario({ editando: false, snapshotPronto: true, snapshotInicial: snap, snapshotAtual: snap }), false);
  assert.equal(nadaMudouNoFormulario({ editando: true, snapshotPronto: false, snapshotInicial: snap, snapshotAtual: snap }), false);
  assert.equal(nadaMudouNoFormulario({ editando: true, snapshotPronto: true, snapshotInicial: null, snapshotAtual: snap }), false);
  assert.equal(nadaMudouNoFormulario({ editando: true, snapshotPronto: true, snapshotInicial: snap, snapshotAtual: JSON.stringify({ nome: 'Pudim 2' }) }), false);
  // Preço vazio vira o sugerido ao salvar: é mudança.
  assert.equal(nadaMudouNoFormulario({ editando: true, snapshotPronto: true, snapshotInicial: snap, snapshotAtual: snap, precoResolvido: 7.77, precoNoForm: 0 }), false);
});

test('MÉDIO 6: ficha em tela cheia usa as pendências do autosave', () => {
  assert.equal(nadaMudouNaFicha({ editando: true, pendentes: { registro: false, composicao: false } }), true);
  assert.equal(nadaMudouNaFicha({ editando: true, pendentes: { registro: true, composicao: false } }), false);
  assert.equal(nadaMudouNaFicha({ editando: true, pendentes: { registro: false, composicao: true } }), false);
  assert.equal(nadaMudouNaFicha({ editando: true, pendentes: null }), false);
  assert.equal(nadaMudouNaFicha({ editando: false, pendentes: { registro: false, composicao: false } }), false);
  assert.equal(nadaMudouNaFicha({ editando: true, pendentes: { registro: false, composicao: false }, precoResolvido: 8, precoNoForm: 8.5 }), false);
});

test('MÉDIO 6 / Android A: salvar sem mudança pulsa e sai; "Salvando…" aparece no toque', () => {
  const ficha = ler('src/screens/ProdutoFormScreen.js');
  assert.match(ficha, /nadaMudouNaFicha\(\{/);
  assert.match(ficha, /'Salvando…' : 'Salvar e voltar'/);
  const modal = ler('src/components/EntityCreateModal.js');
  assert.match(modal, /nadaMudouNoFormulario\(\{/);
  const hook = ler('src/hooks/usePulsoSucesso.js');
  assert.match(hook, /return esperarPintura\(\)\.then/);
});

test('Android H: "ocupado" só quando grava de verdade', () => {
  assert.match(ler('src/screens/MateriaPrimaFormScreen.js'), /busy: voltando && isFormComplete\(form\)/);
  assert.match(ler('src/screens/EmbalagemFormScreen.js'), /busy: saving && isFormComplete\(form\)/);
  assert.match(ler('src/screens/ProdutoFormScreen.js'), /busy: saving && !!form\.nome\.trim\(\)/);
});

test('Android F: toast "Receita base salva" acima do "+"', () => {
  assert.match(ler('src/components/EntityCreateModal.js'), /showToast\('Receita base salva', 'check-circle', undefined, \{ alto: true \}\)/);
});

import { tomDoCobrando, precoHojeForaDoNormal } from '../src/screens/onboarding/entradaHelpers.js';
import { mostrarSetasDeRolagem, RECUO_SETAS_CELULAR } from '../src/utils/rolagemWeb.js';

test('MÉDIO 8: preço de hoje 10× acima/abaixo do calculado pede confirmação', () => {
  assert.equal(precoHojeForaDoNormal(250, 2.64), true);
  assert.equal(precoHojeForaDoNormal(0.2, 2.64), true);
  assert.equal(precoHojeForaDoNormal(2.5, 2.64), false);
  assert.equal(precoHojeForaDoNormal(26.4, 2.64), false, 'exatamente 10× ainda é normal');
  assert.equal(precoHojeForaDoNormal('250,00', 2.64), true, 'texto PT-BR via parseDecimalBR');
  assert.equal(precoHojeForaDoNormal(0, 2.64), false);
  assert.equal(precoHojeForaDoNormal(250, 0), false);
  const src = ler('src/screens/onboarding/EntradaScreen.js');
  assert.match(src, /const podeEntrar = !pedeCobra \|\| \(Number\(precoHoje\) > 0 && !conferirPrecoHoje\)/);
  assert.match(src, /É isso mesmo/);
});

test('Android E: com lucro mas abaixo do preço certo o cartão é aviso', () => {
  assert.equal(tomDoCobrando({ cobrado: 2, certo: 2.36, ganha: true }), 'abaixo');
  assert.equal(tomDoCobrando({ cobrado: 2.36, certo: 2.36, ganha: true }), 'ganha');
  assert.equal(tomDoCobrando({ cobrado: 3, certo: 2.36, ganha: true }), 'ganha');
  assert.equal(tomDoCobrando({ cobrado: 1, certo: 2.36, ganha: false }), 'perde');
  assert.equal(tomDoCobrando({ cobrado: 1.7, certo: 2.36, empata: true }), 'abaixo');
});

test('MÉDIO 7: setas de rolagem só no computador ou em tela estreita com mouse', () => {
  assert.equal(mostrarSetasDeRolagem({ largura: 1280, toque: false }), true);
  assert.equal(mostrarSetasDeRolagem({ largura: 1280, toque: true }), true);
  assert.equal(mostrarSetasDeRolagem({ largura: 390, toque: true }), false);
  assert.equal(mostrarSetasDeRolagem({ largura: 800, toque: false }), true);
  assert.ok(RECUO_SETAS_CELULAR >= 100);
  assert.match(ler('src/components/web/BotoesRolagem.js'), /if \(!mostrarSetasDeRolagem\(\{ largura: width, toque: temToque\(\) \}\)\) return null;/);
});

test('Android C/D: atalho "Mostrar o app inteiro" no topo da trilha; trilha rola até a parada no app', () => {
  const home = ler('src/screens/HomeScreen.js');
  assert.match(home, /topo=\{focoAtivo \? \(/);
  assert.match(home, /rolagemRef=\{homeScrollRef\}/);
  assert.match(home, /ref=\{homeScrollRef\}/);
  const trilha = ler('src/components/trilha/Trilha.js');
  assert.match(trilha, /const pedirRolagem = \(\) => \{ setRolar\(\(n\) => n \+ 1\); \};/);
  assert.match(trilha, /atual\.measureLayout\(base/);
});

test('LEVES: subtítulo da faixa em 2 linhas, resumo igual ao título some, links separados, versão 1.0.1 (6)', () => {
  assert.match(ler('src/components/trilha/TrilhaFaixa.js'), /s\.sub, \{ color: cores\.textoSecundario \}\]\} numberOfLines=\{2\}/);
  assert.match(ler('src/components/trilha/TrilhaMapa.js'), /p\.resumo && !atual && resumoDiferente\(p\)/);
  assert.match(ler('src/screens/HomeScreen.js'), /verTudo: \{[^}]*marginTop: spacing\.md/);
  const app = JSON.parse(ler('app.json'));
  assert.equal(app.expo.version, '1.0.1');
  assert.equal(app.expo.android.versionCode, 6);
  assert.match(ler('src/components/SearchBar.js'), /isWeb && enableShortcut && mostrarDicaAtalho/);
});

test('Android G/I: Mais opções rola ao abrir; linha selecionada com cor opaca', () => {
  assert.match(ler('src/screens/MaisScreen.js'), /rolagemMaisRef\.current\?\.scrollTo/);
  for (const f of ['ProdutosListScreen', 'MateriasPrimasScreen', 'PreparosScreen', 'EmbalagensScreen']) {
    assert.ok(!/rowSelected: \{\s*backgroundColor: colors\.primary \+ '0E'/.test(ler(`src/screens/${f}.js`)), f);
  }
});
