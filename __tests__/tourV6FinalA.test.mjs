/**
 * Tour v6 final (mobile), seção A — dados/funcionamento.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { faixaPrecoAgora } from '../src/screens/onboarding/entradaHelpers.js';

// 075/077/079: na taxa do Pix e nas perdas, o cartão do topo (prévia do que a
// pessoa está digitando) mostrava R$ 38,32 e a faixa "Preço agora R$ 36,49,
// igual ao de antes" (a faixa refazia a conta com o estado ainda sem a prévia).
test('faixa acompanha o preço da prévia (cartão do topo), não o estado gravado', () => {
  const estadoGravado = { pagamento: 'x' };
  const pilhaFn = () => ({ preco: 36.14 }); // estado sem a prévia
  const pilha = { preco: 36.49 };           // o que o topo mostra
  const f = faixaPrecoAgora({ passo: 'maquininha', estado: estadoGravado, pilha, precoTela: 36.14, pilhaFn });
  assert.match(f.texto, /36,49/);
  assert.doesNotMatch(f.texto, /igual ao de antes/);
  assert.equal(f.sinal, 1);
});

test('faixa: sem mudança na tela continua "Preço agora" com o preço do topo', () => {
  const f = faixaPrecoAgora({ passo: 'perdas', estado: {}, pilha: { preco: 20 }, precoTela: 20, pilhaFn: () => ({ preco: 20 }) });
  assert.match(f.texto, /20,00/);
});

// 342: "Suas contas já estão salvas" numa conta cujo Financeiro ainda pede o imposto.
test('subtítulo do produto seguinte não diz "contas salvas" sem o imposto respondido', async () => {
  const { subtituloProximoProduto, regimeDoFinanceiro } = await import('../src/screens/onboarding/entradaHelpers.js');
  assert.equal(regimeDoFinanceiro({ mei: true }, null), 'mei');
  assert.equal(regimeDoFinanceiro({ impostoPerc: 0.06 }, null), 'empresa');
  assert.equal(regimeDoFinanceiro({}, { regime: 'nenhum' }), 'nenhum');
  assert.equal(regimeDoFinanceiro({}, {}), null);
  assert.match(subtituloProximoProduto({ regime: 'mei' }), /contas já estão salvas/);
  const semImposto = subtituloProximoProduto({ regime: null });
  assert.doesNotMatch(semImposto, /contas já estão salvas/);
  assert.match(semImposto, /imposto/);
});

// 240: embalagem nova só aparecia na lista ~3 s depois de salvar.
test('linha nova entra na hora na seção da categoria (ou "Sem categoria")', async () => {
  const { inserirLinhaNaSecao } = await import('../src/utils/secoesOtimistas.js');
  const secs = [
    { title: 'Caixas', catId: 1, data: [{ id: 10, nome: 'Caixa' }], totalCount: 1 },
    { title: 'Sem categoria', catId: null, data: [{ id: 11, nome: 'Etiqueta' }], totalCount: 1 },
  ];
  const a = inserirLinhaNaSecao(secs, { id: 12, nome: 'Pote', categoria_id: null });
  assert.deepEqual(a[1].data.map((x) => x.id), [11, 12]);
  assert.equal(a[1].totalCount, 2);
  const b = inserirLinhaNaSecao(secs, { id: 13, nome: 'Caixa 2', categoria_id: 1 });
  assert.deepEqual(b[0].data.map((x) => x.id), [10, 13]);
  // Já está na lista: não duplica (devolve a mesma referência).
  assert.equal(inserirLinhaNaSecao(secs, { id: 10, nome: 'Caixa' }), secs);
  // Categoria que ainda não tem seção: vai para uma seção nova "Sem categoria" se não houver.
  const c = inserirLinhaNaSecao([], { id: 14, nome: 'Fita', categoria_id: 99 });
  assert.equal(c.length, 1);
  assert.deepEqual(c[0].data.map((x) => x.id), [14]);
});

// 088: a nota do "Quanto cada resposta somou" era um parágrafo técnico. Uma frase simples.
test('nota do "Quanto cada resposta somou" é uma frase curta, com os dois números do lucro', async () => {
  const { notaDoQuantoSomou } = await import('../src/screens/onboarding/entradaHelpers.js');
  const t = notaDoQuantoSomou([{ chave: 'lucro', valor: 8.33 }], [{ chave: 'receita', valor: 18.91 }, { chave: 'lucro', valor: 16.08 }]);
  assert.match(t, /16,08/);
  assert.match(t, /8,33/);
  assert.ok(t.length <= 140, `curta: ${t.length}`);
  assert.equal((t.match(/\./g) || []).length, 1, 'uma frase');
  const s = notaDoQuantoSomou([{ chave: 'lucro', valor: 2 }], [{ chave: 'receita', valor: 1 }, { chave: 'lucro', valor: 2 }]);
  assert.ok(s.length <= 100);
});
