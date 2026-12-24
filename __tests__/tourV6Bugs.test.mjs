/**
 * Testes — bugs funcionais do Tour v6 (Android, 23/12/2026).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoComPrevia, notaDoQuantoSomou } from '../src/screens/onboarding/entradaHelpers.js';
import { combinarPerdas, taxaEfetiva } from '../src/utils/onboardingV2.js';

// 079: o cartão do preço no topo acompanha a opção de perda marcada (antes só
// mudava depois do Continuar).
test('079 perdas: a escolha ainda não confirmada entra no preço do topo', () => {
  const estado = { produto: 'Pudim', perdas: null };
  const e = estadoComPrevia('perdas', estado, { prod: 0.05, dep: 0.03 });
  assert.equal(e.perdasProducao, 0.05);
  assert.equal(e.perdasDepois, 0.03);
  assert.equal(e.perdas, combinarPerdas(0.05, 0.03));
  assert.equal(estado.perdas, null, 'não mexe no estado original');
});

test('079 perdas: só uma das duas escolhida conta a outra como zero', () => {
  const e = estadoComPrevia('perdas', {}, { prod: 0.1, dep: null });
  assert.equal(e.perdas, combinarPerdas(0.1, 0));
});

test('079 pagamento e maquininha: a taxa escolhida entra no preço do topo', () => {
  const pag = { cartao: 0.5, taxaCartao: 0.04, taxaPix: 0 };
  for (const passo of ['pagamento', 'maquininha']) {
    const e = estadoComPrevia(passo, {}, { pag });
    assert.deepEqual(e.pagamento, pag);
    assert.equal(e.taxaCartao, taxaEfetiva(pag));
  }
});

test('079 sem edição (ou em outro passo) devolve o mesmo estado', () => {
  const estado = { perdas: 0.1 };
  assert.equal(estadoComPrevia('perdas', estado, null), estado);
  assert.equal(estadoComPrevia('lucro', estado, { prod: 0.05, dep: 0 }), estado);
  assert.equal(estadoComPrevia('perdas', estado, { outro: {} }), estado);
});

// 088: "Lucro do negócio R$ 5,52" (a parte do preço que é lucro: 15% de R$ 36,79)
// x "Lucro +R$ 7,86" (quanto o PREÇO subiu ao responder o lucro: lucro + taxas,
// imposto e perdas que crescem junto). Os dois estão certos; a nota passa a dizer
// isso com os números da tela.
test('088 a nota do "Quanto cada resposta somou" explica a diferença do lucro', () => {
  const camadas = [{ chave: 'ingredientes', valor: 18 }, { chave: 'lucro', valor: 5.52 }];
  const somou = [{ chave: 'receita', valor: 28.93 }, { chave: 'lucro', valor: 7.86 }];
  const t = notaDoQuantoSomou(camadas, somou);
  assert.match(t, /o lucro muda/);
  assert.match(t, /preço final/);
});

test('088 sem diferença no lucro a nota fica a de sempre', () => {
  const t = notaDoQuantoSomou([{ chave: 'lucro', valor: 2 }], [{ chave: 'receita', valor: 1 }, { chave: 'lucro', valor: 2 }]);
  assert.equal(t, 'É quanto o preço subiu a cada resposta que você deu.');
});

// 093: a parada 0 mostrava o preço que a pessoa COBRA (R$ 30,00, gravado no
// produto quando ela mantém o preço dela), não o preço certo (R$ 36,79). O
// preço certo do 1º preço vai nos dados da missão 'entrada'.
test('093 parada 0 mostra o preço certo do 1º preço, não o cobrado hoje', async () => {
  const T = await import('../src/utils/trilha.js');
  const r = { produtos: [{ id: 7, nome: 'Pudim', preco_venda: 30, temReceita: true }] };
  const j = { concluidas: new Set(['entrada']), dados: { entrada: { preco_certo: 36.79, produto_id: 7 } }, erro: false };
  const out = T.avaliarParadas(r, j, new Date('2026-12-23T12:00:00'));
  assert.match(out.primeiro_preco.resumo, /36,79/);
  assert.doesNotMatch(out.primeiro_preco.resumo, /30,00/);
  // Outro produto (ou sem o dado): fica o preço do produto.
  const j2 = { concluidas: new Set(['entrada']), dados: { entrada: { preco_certo: 36.79, produto_id: 99 } }, erro: false };
  assert.match(T.avaliarParadas(r, j2, new Date('2026-12-23T12:00:00')).primeiro_preco.resumo, /30,00/);
});

// 326: o topo dizia "etapa 1 de 6" enquanto o cartão mostrava a etapa 0.
test('326 topo da trilha na etapa 0 não diz "etapa 1"', async () => {
  const T = await import('../src/utils/trilha.js');
  assert.equal(T.textoDoTopo({ etapaAtual: 0, total: 6 }), 'Sua trilha, o começo de tudo');
  assert.equal(T.textoDoTopo({ etapaAtual: 2, total: 6 }), 'Sua trilha, etapa 2 de 6');
});

// 146/218: produto com PREJUÍZO na lista de Produtos — a faixa da Precí dizia
// só "preço baixo demais". Prejuízo agora tem a fala dele (e vem antes).
test('218 faixa de Produtos fala de prejuízo quando há produto no prejuízo', async () => {
  const X = await import('../src/components/preci/faixa.js');
  const F = await import('../src/data/preciFalas.js');
  const d = X.dicaDaTela('produtos', { abaixo: 2, prejuizo: 1, podeFiltrar: true });
  assert.equal(d.chave, 'lembrete.produtos_prejuizo');
  assert.equal(d.valores.qtd, '1 produto');
  assert.equal(d.acao, 'filtro_abaixo');
  for (let s = 0; s < 4; s++) {
    const t = F.falaCom(d.chave, s, { qtd: '999 produtos' });
    assert.match(t, /preju[ií]zo/i);
    assert.ok(t.length <= X.MAX_FAIXA, t);
  }
  assert.equal(X.dicaDaTela('produtos', { abaixo: 2, prejuizo: 0, podeFiltrar: true }).chave, 'lembrete.produtos_abaixo');
});

// 215: "1 produto passa a dar prejuízo" para um produto que JÁ dava prejuízo.
test('215 simulador: quem já estava no prejuízo não "passa a dar" prejuízo', async () => {
  const { falaSimulador } = await import('../src/utils/preciRelatorios.js');
  const r = [{ margemNova: -0.65 }];
  const f = falaSimulador({ ajuste: 10, resultados: r, noPrejuizo: 0, jaNoPrejuizo: 1, emRisco: 1 });
  assert.equal(f.reacao, 'fraco');
  assert.doesNotMatch(f.texto, /passa a dar/);
  assert.match(f.texto, /já/);
  assert.ok(f.texto.length <= 96, f.texto);
  const g = falaSimulador({ ajuste: 10, resultados: r, noPrejuizo: 0, jaNoPrejuizo: 3 });
  assert.match(g.texto, /3 produtos/);
  assert.ok(g.texto.length <= 96, g.texto);
  // Os que passam a dar prejuízo continuam primeiro.
  assert.match(falaSimulador({ ajuste: 10, resultados: r, noPrejuizo: 1, jaNoPrejuizo: 2 }).texto, /passa a dar/);
});

test('215 simulador: com baixa, quem já estava no prejuízo "continua" (não "perde mais")', async () => {
  const { falaSimulador } = await import('../src/utils/preciRelatorios.js');
  for (const n of [1, 12]) {
    const f = falaSimulador({ ajuste: -10, resultados: [{ margemNova: -0.4 }], jaNoPrejuizo: n });
    assert.match(f.texto, /continua/);
    assert.ok(f.texto.length <= 96, f.texto);
  }
});

// Tour v8 re-check (Android 46): "Brigadeiro 25 g a R$ 1,40" com o produto
// salvo a R$ 1,30 — o preço certo agora vem rotulado como tal.
test('parada 0: preço certo diferente do salvo vem rotulado "preço certo"', async () => {
  const T = await import('../src/utils/trilha.js');
  const nb = (s) => s.replace(/\u00a0/g, ' ');
  const r = { produtos: [{ id: 7, nome: 'Brigadeiro 25 g', preco_venda: 1.3, temReceita: true }] };
  const j = { concluidas: new Set(['entrada']), dados: { entrada: { preco_certo: 1.4, produto_id: 7 } }, erro: false };
  assert.equal(nb(T.avaliarParadas(r, j, new Date('2026-12-23T12:00:00')).primeiro_preco.resumo), 'Brigadeiro 25 g, preço certo R$ 1,40');
  // Igual ao salvo: frase curta de sempre.
  const j2 = { concluidas: new Set(['entrada']), dados: { entrada: { preco_certo: 1.3, produto_id: 7 } }, erro: false };
  assert.equal(nb(T.avaliarParadas(r, j2, new Date('2026-12-23T12:00:00')).primeiro_preco.resumo), 'Brigadeiro 25 g a R$ 1,30');
});
