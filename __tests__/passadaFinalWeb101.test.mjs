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

import { mascararReais, trilhaSemValores } from '../src/utils/trilha.js';

test('MÉDIO 2: olho fechado esconde os R$ da trilha aberta', () => {
  assert.equal(mascararReais('Brigadeiro 25 g, preço certo R$ 2,64'), 'Brigadeiro 25 g, preço certo R$ ••');
  assert.equal(mascararReais('R$ 2.000 por mês'), 'R$ •• por mês');
  assert.equal(mascararReais('5 de 5 paradas'), '5 de 5 paradas');
  assert.equal(mascararReais(null), null);
  const t = { etapas: [
    { n: 0, resumo: 'Bolo, preço certo R$ 12,50', paradas: [{ key: 'a', resumo: 'R$ 4.000' }] },
    { n: 1, resumo: '2 de 5 paradas', paradas: [{ key: 'b', resumo: null }] },
  ] };
  const m = trilhaSemValores(t);
  assert.equal(m.etapas[0].resumo, 'Bolo, preço certo R$ ••');
  assert.equal(m.etapas[0].paradas[0].resumo, 'R$ ••');
  assert.equal(m.etapas[1].paradas[0].resumo, null);
  assert.equal(t.etapas[0].resumo, 'Bolo, preço certo R$ 12,50');
  assert.equal(trilhaSemValores(null), null);
});

test('MÉDIO 2: Home passa ocultarValores para a trilha e o mapa usa a trilha mascarada', () => {
  assert.match(ler('src/screens/HomeScreen.js'), /<Trilha[\s\S]{0,300}ocultarValores=\{ocultarValores\}/);
  const t = ler('src/components/trilha/Trilha.js');
  assert.match(t, /ocultarValores \? trilhaSemValores\(trilha\) : trilha/);
  assert.match(t, /<TrilhaMapa\s+trilha=\{trilhaDoMapa\}/);
});

test('MÉDIO 3: Ranking só rola até as vendas quando a pessoa toca para abrir', () => {
  const src = ler('src/screens/MatrizBCGScreen.js');
  assert.match(src, /if \(!showVendas \|\| Platform\.OS !== 'web' \|\| !abriuVendasNoToque\.current\) return undefined;/);
  assert.match(src, /onPress=\{abrirVendasNoToque\}/);
  // A abertura automática (mês sem vendas) não marca o toque.
  assert.match(src, /setShowVendas\(!hasCurrentMonth && !carriedMonth\)/);
  assert.equal((src.match(/abriuVendasNoToque\.current = true/g) || []).length, 1);
});

test('MÉDIO 4: chips da meta e de conservação cabem no celular web (sem depender do adjustsFontSizeToFit)', () => {
  const sim = ler('src/screens/SimuladorScreen.js');
  assert.match(sim, /\{formatReaisCompacto\(v\)\.replace\(\/\^R\\\$\\s\/, ''\)\}/);
  assert.doesNotMatch(sim, /quickBtnText[^>]*adjustsFontSizeToFit/);
  assert.match(sim, /quickBtnText: \{[^}]*textAlign: 'center'/);
  const ficha = ler('src/screens/ProdutoFormScreen.js');
  assert.doesNotMatch(ficha, /conservLabel[^>]*adjustsFontSizeToFit/);
  assert.match(ficha, /conservChips: \{[^}]*flexWrap: 'wrap'/);
  assert.match(ficha, /conservChip: \{\s*flexGrow: 1, flexShrink: 0, flexBasis: 'auto'/);
});

test('MÉDIO 5: lista de compras soma sem arredondar e some quando tudo volta a 0', () => {
  const src = ler('src/screens/ListaComprasScreen.js');
  assert.match(src, /const custoTotal = centavos\(items\.reduce\(\(a, i\) => a \+ safeNum\(i\.custoEstimado\), 0\)\);/);
  assert.doesNotMatch(src, /Math\.round\(safeNum\(i\.custoEstimado\) \* 100\)/);
  assert.match(src, /useEffect\(\(\) => \{\s*if \(!temProdutosSelecionados\) setLista\(null\);\s*\}, \[temProdutosSelecionados\]\);/);
  // Exportar só aparece com lista.
  assert.match(src, /\{lista \? \(\s*<TouchableOpacity\s+style=\{\[styles\.exportBtn/);
  // Somar sem arredondar: 3 × 0,226 = 0,678 → 0,68 (linhas arredondadas: 3 × 0,23 = 0,69).
  const linhas = [0.226, 0.226, 0.226];
  const arred = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
  assert.equal(arred(linhas.reduce((a, v) => a + v, 0)), 0.68);
  assert.equal(arred(linhas.reduce((a, v) => a + arred(v), 0)), 0.69);
});

test('MÉDIO 6: textos úteis quebram a linha no celular em vez de cortar', () => {
  const ap = ler('src/screens/AtualizarPrecosScreen.js');
  assert.match(ap, /<Text style=\{styles\.rowSub\} numberOfLines=\{2\}>\{getPriceLabel\(item\)\}<\/Text>/);
  const reg = ler('src/screens/RegisterScreen.js');
  assert.doesNotMatch(reg, /placeholder=\{`\$\{MIN_PASSWORD_LENGTH\} ou mais, com letra e número`\}/);
  assert.match(reg, /\{!password \? \(\s*<Text[^>]*>\s*\{`Use \$\{MIN_PASSWORD_LENGTH\} ou mais caracteres, com letra e número`\}/);
  const vazio = ler('src/components/EmptyState.js');
  assert.match(vazio, /<Text style=\{styles\.ctaText\} numberOfLines=\{2\}>\{ctaLabel\}<\/Text>/);
  assert.match(vazio, /ctaText: \{[^}]*textAlign: 'center'/);
});

test('LEVE 7: títulos e rótulos curtos cabem; Perdas com %; passo 2 do delivery serve sem app', () => {
  assert.match(ler('src/components/trilha/TrilhaFaixa.js'), /numberOfLines=\{2\} maxFontSizeMultiplier=\{1\.3\}>\{faixa\.etapa\.titulo\}/);
  assert.match(ler('src/screens/HomeScreen.js'), /atalhoTexto: \{ fontSize: 11,[^}]*paddingHorizontal: 0 \}/);
  assert.doesNotMatch(ler('src/screens/RelatorioInsumosScreen.js'), />Cadastrados</);
  assert.match(ler('src/screens/TabelaPrecosScreen.js'), /botaoMetade: \{ flex: 1, minWidth: 160 \}/);
  assert.match(ler('src/components/ComoCalculadoModal.js'), /label="\+ Perdas \(desperdício, quebra\)"[^>]*pct=\{pct\(resultado\.preco > 0 \? c\.perdasR \/ resultado\.preco : 0\)\}/);
  const hub = ler('src/screens/DeliveryHubScreen.js');
  const bloco = hub.match(/export const PASSOS_DELIVERY = \[([\s\S]*?)\]/)[1];
  const passos = [...bloco.matchAll(/'([^']*)'/g)].map((x) => x[1]);
  assert.equal(passos.length, 3);
  assert.doesNotMatch(passos[1], /aqui embaixo/);
  for (const p of passos) {
    assert.ok(p.length <= 96, p);
    assert.doesNotMatch(p, /—/);
    assert.doesNotMatch(p, /[.?!]\s+\S/);
  }
});

test('telaAtualDaAba lê o topo da pilha da aba (refaz o clique do menu se a aba não estava montada)', async () => {
  const { telaAtualDaAba } = await import('../src/utils/navegacaoPersistida.js');
  const abas = { routes: [
    { name: 'Produtos', state: { index: 1, routes: [{ name: 'ProdutosList' }, { name: 'ProdutoForm' }] } },
    { name: 'Mais', state: { index: 1, routes: [{ name: 'MaisMain' }, { name: 'FinanceiroMain' }] } },
    { name: 'Insumos' },
  ] };
  assert.equal(telaAtualDaAba(abas, 'Mais'), 'FinanceiroMain');
  assert.equal(telaAtualDaAba(abas, 'Produtos'), 'ProdutoForm');
  assert.equal(telaAtualDaAba(abas, 'Insumos'), null);
  assert.equal(telaAtualDaAba(null, 'Mais'), null);
  const sidebar = (await import('node:fs')).readFileSync(new URL('../src/components/web/Sidebar.js', import.meta.url), 'utf8');
  assert.match(sidebar, /telaAtualDaAba\(abasAgora, item\.tab\) === item\.screen/);
});
