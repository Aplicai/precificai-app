/**
 * Rodada 4 do onboarding (18/12/2026): selo do topo = quanto cada passo somou
 * ao preço (#6), contas extras (contador, ajudante...) no preço e no Financeiro
 * sem contar duas vezes, aviso de preço alto (#1) e nome com o tamanho.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import * as V2 from '../src/utils/onboardingV2.js';
import * as H from '../src/screens/onboarding/entradaHelpers.js';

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

test('referência continua R$ 3,27 (nada mudou no cálculo)', () => {
  assert.equal(V2.pilhaDoPreco(brigadeiroRef()).preco, 3.27);
});

test('#6 selo: "Preço agora R$ X (+R$ Y com <passo>)", Y = preço agora − preço ao chegar na tela', () => {
  const e = brigadeiroRef();
  const agora = V2.pilhaDoPreco(e).preco;
  const semPerdas = V2.pilhaDoPreco({ ...e, perdas: null, perdasProducao: null, perdasDepois: null }).preco;
  const selo = H.seloDoPasso('perdas', e, V2.pilhaDoPreco, semPerdas);
  const y = Math.round((agora - semPerdas) * 100) / 100;
  assert.equal(selo.texto, `Preço agora ${H.fmtReais2(agora)} (+${H.fmtReais2(y)} com as perdas)`);
  assert.equal(selo.sinal, 1);
  assert.equal(selo.delta, y);
});

test('#6 selo (A61/A62): refazer o passo sem mudar nada não diz que o preço subiu', () => {
  const e = brigadeiroRef({ lucro: 0.3 });
  const agora = V2.pilhaDoPreco(e).preco;
  const s1 = H.seloDoPasso('faturamento', e, V2.pilhaDoPreco, agora);
  assert.equal(s1.texto, `Preço agora ${H.fmtReais2(agora)}, igual ao de antes`);
  assert.equal(s1.sinal, 0);
  // O mesmo estado dá sempre o mesmo selo (nada acumulado de idas e voltas).
  assert.deepEqual(H.seloDoPasso('maquininha', e, V2.pilhaDoPreco, agora - 0.2), H.seloDoPasso('maquininha', { ...e }, V2.pilhaDoPreco, agora - 0.2));
});

test('#6 selo (A63): cada passo com o seu nome; vender mais baixa o preço com "−"', () => {
  const e = brigadeiroRef();
  const agora = V2.pilhaDoPreco(e).preco;
  assert.match(H.seloDoPasso('perdas', e, V2.pilhaDoPreco, agora - 0.1).texto, /com as perdas\)$/);
  assert.match(H.seloDoPasso('maquininha', e, V2.pilhaDoPreco, agora - 0.1).texto, /com as taxas de pagamento\)$/);
  assert.match(H.seloDoPasso('pagamento', e, V2.pilhaDoPreco, agora - 0.1).texto, /com a forma de pagamento\)$/);
  const mais = H.seloDoPasso('faturamento', e, V2.pilhaDoPreco, agora + 0.3);
  assert.equal(mais.sinal, -1);
  assert.match(mais.texto, /\(−R\$\s0,30 porque, com essas vendas, cada unidade paga uma parte menor do salário e das contas\)$/);
  // Tour 8 (A33): vender menos que a estimativa sobe o preço e o selo diz por quê.
  const menos = H.seloDoPasso('faturamento', e, V2.pilhaDoPreco, agora - 0.59);
  assert.match(menos.texto, /\(\+R\$\s0,59 porque, com essas vendas, cada unidade paga uma parte maior do salário e das contas\)$/);
  assert.doesNotMatch(menos.texto, /com as vendas do mês/);
  assert.equal(H.seloDoPasso('passo_que_nao_existe', e, V2.pilhaDoPreco, 0), null);
});

test('contas extras entram no preço, no Financeiro e casam com a linha que já existe', () => {
  const extras = [{ descricao: 'Contador', valor: 200 }, { descricao: 'Luz', valor: 50 }, { descricao: '', valor: 10 }];
  const e = brigadeiroRef({ contasExtras: extras });
  // "Luz" é a Energia (outra pergunta): fica fora para não contar duas vezes.
  assert.deepEqual(V2.contasExtrasValidas(e), [{ descricao: 'Contador', valor: 200 }]);
  assert.ok(V2.pilhaDoPreco(e).preco > 3.27);
  const fin = V2.montarFinanceiro(e);
  assert.ok(fin.despesasFixas.some((d) => d.descricao === 'Contador' && d.valor === 200));
  // Já existe "Contador" no Financeiro: atualiza a linha, não cria outra.
  const atuais = { cfgs: [], fat: [], fixas: [{ id: 9, descricao: 'contador', valor: 150 }], vars: [] };
  const plano = V2.planejarFinanceiro(atuais, e, { sobrescrever: true });
  assert.ok(plano.ops.some((o) => o.tabela === 'despesas_fixas' && o.acao === 'update' && o.id === 9 && o.campos.valor === 200));
  assert.ok(!plano.ops.some((o) => o.tabela === 'despesas_fixas' && o.acao === 'insert' && /contador/i.test(o.campos.descricao)));
  // Na volta (2º produto), a linha conta uma vez só.
  const lido = V2.financeiroParaEstado({ despesasFixas: [{ descricao: 'Contador', valor: 200 }] });
  const o = H.outrosDoFinanceiro(lido);
  assert.equal(o.outrosFixos, 0);
  assert.deepEqual(o.contasExtras, [{ descricao: 'Contador', valor: 200 }]);
});

test('#1 aviso de preço alto e nome com o tamanho', () => {
  assert.equal(H.avisoPrecoAlto(V2.pilhaDoPreco(brigadeiroRef())), null); // R$ 3,27 ≈ 4,8× o custo: caso normal, sem aviso
  assert.match(H.avisoPrecoAlto({ custo: 0.68, preco: 10.42, percentuais: { fixas: 0.61 } }), /levam 61% de cada venda/);
  assert.equal(H.avisoPrecoAlto({ custo: 1, preco: 2.5, percentuais: { fixas: 0.3 } }), null);
  assert.equal(H.nomeComTamanho('Brigadeiro', { valor: 25, unidade: 'g' }), 'Brigadeiro 25 g');
  assert.equal(H.nomeComTamanho('Bolo', { valor: 1500, unidade: 'g' }), 'Bolo 1,5 kg');
  assert.equal(H.nomeComTamanho('Brigadeiro', null), 'Brigadeiro');
});

test('A65: com o aviso de preço alto, o "já levam X%" da pilha não aparece junto', () => {
  const e = brigadeiroRef({ lucro: 0.3, faturamento: 1500 });
  const p = V2.pilhaDoPreco(e);
  const alto = 'Seu salário e as contas do mês levam 61% de cada venda...';
  const pilhaAvisos = ['Salário, contas, taxas e lucro já levam 93% do que você vende por mês e sobra pouco', 'Falta o preço de Manteiga.'];
  assert.deepEqual(H.avisosDoLucro(pilhaAvisos, alto), ['Falta o preço de Manteiga.']);
  assert.deepEqual(H.avisosDoLucro(pilhaAvisos, null), pilhaAvisos);
  // O texto real da pilha casa com o filtro.
  if (p.avisos.length) assert.ok(H.avisosDoLucro(p.avisos, alto).length < p.avisos.length || !p.avisos.some((a) => /já levam/.test(a)));
});

test('dica "Role para ver mais": só com conteúdo abaixo da dobra, antes de rolar e sem teclado', () => {
  assert.equal(H.deveMostrarDicaRolagem({ alto: 500, conteudo: 900, y: 0 }), true);
  // Fim da lista (ou quase): nunca.
  assert.equal(H.deveMostrarDicaRolagem({ alto: 500, conteudo: 900, y: 380 }), false);
  assert.equal(H.deveMostrarDicaRolagem({ alto: 500, conteudo: 530, y: 0 }), false);
  // Já rolou esta tela ou teclado aberto: some.
  assert.equal(H.deveMostrarDicaRolagem({ alto: 500, conteudo: 900, y: 0, jaRolou: true }), false);
  assert.equal(H.deveMostrarDicaRolagem({ alto: 500, conteudo: 900, y: 0, teclado: true }), false);
  // Antes de medir: nada.
  assert.equal(H.deveMostrarDicaRolagem({ alto: 0, conteudo: 900 }), false);
  assert.equal(H.deveMostrarDicaRolagem(), false);
});

test('A15: exemplo do "Pago outro valor" usa o próprio ingrediente e a unidade dele', () => {
  assert.equal(H.exemploPrecoPago('Chocolate granulado', 'g', 36), 'Exemplo: se 500 g de chocolate granulado custam R$ 18,00, coloque 18,00 por 500 g.');
  assert.equal(H.exemploPrecoPago('Leite', 'ml', 6), 'Exemplo: se 500 ml de leite custam R$ 3,00, coloque 3,00 por 500 ml.');
  assert.equal(H.exemploPrecoPago('Ovo', 'un', 0.9), 'Exemplo: se 12 unidades de ovo custam R$ 10,80, coloque 10,80 por 12 unidades.');
  assert.match(H.exemploPrecoPago('Cacau', 'g', null), /custam R\$ 10,00/);
  assert.doesNotMatch(H.exemploPrecoPago('Chocolate granulado', 'g', 36), /lata|395/);
});
