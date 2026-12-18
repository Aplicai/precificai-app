/**
 * Rodada 5 do onboarding (tour 5, 18/12/2026): selos × "Ver a conta" (#6),
 * aviso do resultado só acima de 85% e um só na tela do lucro, Pix com
 * cartão, "Mudar o lucro" e a nova tentativa das funções de IA.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import * as V2 from '../src/utils/onboardingV2.js';
import * as H from '../src/screens/onboarding/entradaHelpers.js';
import { comNovaTentativa, erroVaiDeNovo } from '../src/services/arquivoIA.js';

function brigadeiroRef(extra = {}) {
  const ing = (nome, q, porKg) => ({ nome, quantidade: q, unidade: 'g', precoCompra: porKg, qtdCompra: 1, unidadeCompra: 'kg' });
  return {
    nicho: 'confeitaria', produto: 'Brigadeiro',
    receita: {
      rende: 21,
      ingredientes: [ing('Leite condensado', 395, 18.99), ing('Chocolate em pó', 40, 50), ing('Manteiga', 15, 56), ing('Chocolate granulado', 80, 36)],
      embalagem: { nome: 'Forminha nº 5', preco: 5, quantidade: 100 },
    },
    salario: 2000,
    contas: { aluguel: 0, energia: 120, agua: 40, gas: 120, internet: 80 },
    mei: true, das: 82.05,
    faturamento: 4000,
    impostoPerc: 0,
    pagamento: { cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }, taxaCartao: 0.021,
    perdasProducao: 0.05, perdasDepois: 0, perdas: 0.05,
    lucro: 0.15,
    ...extra,
  };
}

/** O fluxo na ordem das telas: cada passo acrescenta as suas respostas ao estado. */
function caminho() {
  const ref = brigadeiroRef();
  const so = { nicho: ref.nicho, produto: ref.produto, receita: ref.receita };
  const passos = [
    ['salario', { salario: ref.salario }],
    ['contas', { contas: ref.contas }],
    ['mei', { mei: ref.mei, das: ref.das, impostoPerc: 0 }],
    ['faturamento', { faturamento: ref.faturamento }],
    ['pagamento', { pagamento: ref.pagamento, taxaCartao: ref.taxaCartao }],
    ['perdas', { perdasProducao: 0.05, perdasDepois: 0, perdas: 0.05 }],
    ['lucro', { lucro: 0.15 }],
  ];
  return { so, passos };
}

/** Faz o que a tela faz: antes = preço ao chegar; depois = preço ao avançar; selo e somas com o mesmo X. */
function andar() {
  const { so, passos } = caminho();
  let e = { ...so };
  let antes = V2.pilhaDoPreco(e).preco;
  let somas = {};
  const selos = [];
  for (const [passo, patch] of passos) {
    e = { ...e, ...patch };
    const selo = H.seloDoPasso(passo, e, V2.pilhaDoPreco, antes);
    const depois = V2.pilhaDoPreco(e).preco;
    const x = H.deltaDoPasso(antes, depois);
    somas = H.somarPasso(somas, passo, x);
    selos.push({ passo, selo, x });
    antes = depois;
  }
  return { e, somas, selos, preco: V2.pilhaDoPreco(e).preco };
}

test('#6: o selo de cada passo mostra o preço novo e o mesmo X que vai para a "Ver a conta"', () => {
  const { selos, somas, preco } = andar();
  assert.equal(preco, 3.27, 'referência');
  for (const { selo, x } of selos) {
    if (!x) continue;
    assert.ok(selo, 'tem selo');
    assert.equal(selo.delta, x, `selo de ${selo.texto}`);
    assert.ok(!/igual ao de antes/.test(selo.texto), 'preço mudou: nada de "igual ao de antes"');
  }
  const linhas = H.linhasQuantoSomou(somas, preco);
  assert.ok(linhas && linhas.length > 2);
  const soma = Math.round(linhas.reduce((a, l) => a + l.valor * 100, 0));
  assert.equal(soma, Math.round(preco * 100), 'as linhas fecham no preço');
  // Cada linha (fora a 1ª) é exatamente o "+R$ X" que o selo daquele passo mostrou.
  const porGrupo = { salario: 'salario', contas: 'contas', mei: 'mei', faturamento: 'faturamento', pagamento: 'pagamento', perdas: 'perdas', lucro: 'lucro' };
  for (const { passo, x } of selos) {
    const l = linhas.find((k) => k.chave === porGrupo[passo]);
    if (!x) { assert.equal(l, undefined); continue; }
    assert.equal(l.valor, x, passo);
  }
  // A40: as perdas somam o efeito delas no preço (custo × markup), não só os 3 centavos da parte.
  const perdas = selos.find((s) => s.passo === 'perdas');
  assert.ok(perdas.x > 0.03);
});

test('#6: o selo mostra o preço novo, não o da tela anterior', () => {
  const { so } = caminho();
  const antes = V2.pilhaDoPreco({ ...so, salario: 2000 }).preco;
  const e = { ...so, salario: 2000, contas: brigadeiroRef().contas };
  const selo = H.seloDoPasso('contas', e, V2.pilhaDoPreco, antes);
  const agora = V2.pilhaDoPreco(e).preco;
  assert.ok(selo.texto.startsWith(`Preço agora ${H.fmtReais2(agora)}`), selo.texto);
  assert.ok(/com as contas do mês/.test(selo.texto));
});

test('#6: voltar e mudar soma no mesmo passo; sem mudança não muda nada', () => {
  let s = H.somarPasso({}, 'pagamento', 0.10);
  s = H.somarPasso(s, 'maquininha', 0.02);
  assert.equal(s.pagamento, 0.12, 'pagamento e maquininha são uma linha só');
  assert.deepEqual(H.somarPasso(s, 'perdas', 0), s);
  assert.deepEqual(H.somarPasso(s, 'resultado', 1), s, 'passo sem grupo é ignorado');
  assert.equal(H.linhasQuantoSomou({}, 3), null, 'só a receita: nada a comparar');
  assert.equal(H.linhasQuantoSomou({ salario: 1 }, 0), null);
});

test('Mudar o lucro: o MESMO produto, a linha do lucro acompanha e a conta fecha', () => {
  const { e, somas, preco } = andar();
  const novo = { ...e, lucro: 0.3 };
  const precoNovo = V2.pilhaDoPreco(novo).preco;
  assert.ok(precoNovo > preco);
  const s2 = H.somarPasso(somas, 'lucro', H.deltaDoPasso(preco, precoNovo));
  const linhas = H.linhasQuantoSomou(s2, precoNovo);
  assert.equal(Math.round(linhas.reduce((a, l) => a + l.valor * 100, 0)), Math.round(precoNovo * 100));
  assert.equal(linhas.find((l) => l.chave === 'receita').valor, H.linhasQuantoSomou(somas, preco).find((l) => l.chave === 'receita').valor, 'o começo não muda');
});

test('A48: aviso da soma no resultado só acima de 85%', () => {
  const p = V2.pilhaDoPreco(brigadeiroRef());
  assert.ok(p.percentuais.soma > 0.7 && p.percentuais.soma < 0.85, 'referência com ~78%');
  assert.equal(H.avisoDaConta(p), null, 'preço normal sem aviso');
  assert.equal(H.avisoPrecoAlto(p), null, 'nem o de preço alto (< 6× o custo)');
  const alto = V2.pilhaDoPreco(brigadeiroRef({ faturamento: 3000 }));
  assert.ok(alto.percentuais.soma > 0.85, String(alto.percentuais.soma));
  assert.match(H.avisoDaConta(alto) || '', /já (levam|somam)/);
});

test('A46: tela do lucro com no máximo um aviso', () => {
  const p = V2.pilhaDoPreco(brigadeiroRef({ faturamento: 3000, lucro: 0.3 }));
  const alto = H.avisoPrecoAlto(p);
  const u = H.avisoUnicoDoLucro(p, alto);
  assert.ok(u && typeof u.texto === 'string');
  if (alto) assert.equal(u.texto, alto);
  assert.equal(H.avisoUnicoDoLucro(V2.pilhaDoPreco(brigadeiroRef()), null), null, 'referência: nenhum aviso');
});

test('A33/A35/A36: pagamento — o marcado vale, Pix antigo some com cartão', () => {
  assert.equal(H.pagamentoPodeSeguir({ cartao: 0.6, taxaCartao: 0.035, taxaPix: 0 }).podeSeguir, true);
  // Tudo no Pix com taxa de 1% → 60% no cartão: a taxa do Pix antiga zera (a maquininha pergunta).
  const pix = { cartao: 0, taxaCartao: 0.035, taxaPix: 0.01, pixOk: true };
  const m = H.pagamentoAoMudar(pix, { cartao: 0.6 });
  assert.equal(m.taxaPix, 0);
  assert.equal(m.pixOk, false);
  // 60% → 50%: não mexe na taxa do Pix respondida na maquininha.
  assert.equal(H.pagamentoAoMudar({ cartao: 0.6, taxaPix: 0.01 }, { cartao: 0.5 }).taxaPix, 0.01);
  // Tudo no cartão: sem Pix, sem taxa; o texto não cita taxa do Pix.
  const c = H.pagamentoAoMudar(pix, { cartao: 1 });
  assert.equal(c.taxaPix, 0);
  assert.equal(H.pagamentoParaGravar({ cartao: 1, taxaCartao: 0.035, taxaPix: 0.01 }).taxaPix, 0);
  assert.doesNotMatch(H.dicaDoPagamento({ cartao: 1, taxaPix: 0.01 }), /Pix/);
  assert.match(H.dicaDoPagamento({ cartao: 0.6 }), /Pix/, 'com parte no Pix, a pergunta é na tela da maquininha');
  assert.equal(H.dicaDoPagamento({ cartao: 0 }), 'Responda se a sua conta cobra taxa no Pix.');
});

test('C04: 1 nova tentativa só em erro de rede/IA', async () => {
  let n = 0;
  const r = await comNovaTentativa(async () => { n += 1; return n === 1 ? { ok: false, error: 'rede' } : { ok: true, itens: [] }; }, { esperaMs: 0 });
  assert.equal(n, 2);
  assert.equal(r.ok, true);
  n = 0;
  const r2 = await comNovaTentativa(async () => { n += 1; return { ok: false, error: 'limite' }; }, { esperaMs: 0 });
  assert.equal(n, 1, 'limite não repete');
  assert.equal(r2.error, 'limite');
  n = 0;
  await comNovaTentativa(async () => { n += 1; return { ok: false, error: 'ia' }; }, { esperaMs: 0 });
  assert.equal(n, 2, 'no máximo 2 vezes');
  assert.equal(erroVaiDeNovo({ ok: false, error: 'unauthorized' }), false);
});

test('C04: montar-receita tenta de novo depois de erro de rede', async () => {
  const { pedirReceitaIA } = await import('../src/services/montarReceitaService.js');
  let n = 0;
  const invocar = async () => {
    n += 1;
    if (n === 1) return { error: new Error('fetch') };
    return { data: { ok: true, receita: { porcao: 'pote', rende: 10, ingredientes: [{ nome: 'paçoca', quantidade: 200, unidade: 'g' }, { nome: 'leite condensado', quantidade: 395, unidade: 'g' }] } } };
  };
  const r = await pedirReceitaIA(invocar, 'bolo de pote de paçoca');
  assert.equal(n, 2);
  assert.ok(r && !r.desconhecido);
  n = 0;
  assert.equal(await pedirReceitaIA(async () => { n += 1; return { data: { ok: false, error: 'limite' } }; }, 'x'), null);
  assert.equal(n, 1, 'resposta da função (sem erro de rede) não repete');
});
