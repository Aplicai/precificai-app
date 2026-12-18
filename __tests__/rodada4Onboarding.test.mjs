/**
 * Rodada 4 do onboarding (18/12/2026): selo do topo = a mesma conta do "Ver a
 * conta" (#6), contas extras (contador, ajudante...) no preço e no Financeiro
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

test('#6 selo: o valor é o da camada (Ver a conta), e a nota explica a diferença do preço todo', () => {
  const e = brigadeiroRef();
  const p = V2.pilhaDoPreco(e);
  const perdas = p.camadas.find((c) => c.chave === 'perdas').valor;
  const selo = H.seloDoPasso('perdas', e, V2.pilhaDoPreco, 'unidade');
  assert.equal(selo.texto, `Perdas: ${H.fmtReais2(perdas)} em cada unidade`);
  assert.match(selo.nota, /^O preço subiu R\$ [\d,]+ no total/);
  // Ir e voltar não acumula: o selo depende só do estado atual.
  assert.deepEqual(H.seloDoPasso('maquininha', e, V2.pilhaDoPreco), H.seloDoPasso('maquininha', { ...e }, V2.pilhaDoPreco));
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
