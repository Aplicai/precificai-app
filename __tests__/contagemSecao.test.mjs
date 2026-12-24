import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contagemSemOcultos } from '../src/utils/secoesOtimistas.js';

// Tour v8 re-check (web d-25): "DOCES (2)" com 1 produto depois de excluir.

test('desconta da contagem da seção os itens excluídos (janela do desfazer)', () => {
  const secao = { totalCount: 2, data: [{ id: 1 }, { id: 2 }] };
  assert.equal(contagemSemOcultos(secao, new Set([2])), 1);
  assert.equal(contagemSemOcultos(secao, new Set()), 2);
  assert.equal(contagemSemOcultos(secao, new Set([99])), 2);
});

test('sem totalCount usa o tamanho da lista; nunca negativo', () => {
  assert.equal(contagemSemOcultos({ data: [{ id: 1 }] }, new Set([1])), 0);
  assert.equal(contagemSemOcultos({ totalCount: 0, data: [{ id: 1 }] }, new Set([1])), 0);
  assert.equal(contagemSemOcultos(null, new Set()), 0);
});

for (const arq of ['ProdutosListScreen', 'PreparosScreen', 'EmbalagensScreen']) {
  test(`${arq}: contagem das seções descontando os excluídos`, () => {
    const t = readFileSync(new URL(`../src/screens/${arq}.js`, import.meta.url), 'utf8');
    assert.match(t, /totalCount: contagemSemOcultos\(s, undoDelete\.hiddenIds\)/);
  });
}

// Tour v8 re-check (web-prints-v2 d-02): um 2º "Salvo" atrás da folha do Financeiro.
test('Financeiro: o "Salvo" da página some enquanto a folha está aberta', () => {
  const t = readFileSync(new URL('../src/screens/FinanceiroConfigScreen.js', import.meta.url), 'utf8');
  assert.match(t, /\{savedFeedback && !aberta && \(/);
  assert.equal((t.match(/\{savedFeedback && \(/g) || []).length, 0);
});

// Re-check v3 (web 24): o "Salvo" da folha flutuava sobre a lista e cobria a
// linha "Manutenção de equipamentos". Agora fica no cabeçalho da folha.
test('Financeiro: o "Salvo" da folha fica no cabeçalho, sem flutuar sobre as linhas', () => {
  const t = readFileSync(new URL('../src/screens/FinanceiroConfigScreen.js', import.meta.url), 'utf8');
  const header = t.slice(t.indexOf('<View style={s.folhaHeader}>'), t.indexOf('<ScrollView style={s.folhaCorpo}'));
  assert.match(header, /savedFeedback \? \(\s*<View style=\{s\.toastFolha\}/);
  assert.doesNotMatch(t, /\[s\.toast, \{ bottom: 76 \}\]/);
  const estilo = t.slice(t.indexOf('toastFolha: {'), t.indexOf('toastFolha: {') + 300);
  assert.doesNotMatch(estilo, /position: 'absolute'/);
});
