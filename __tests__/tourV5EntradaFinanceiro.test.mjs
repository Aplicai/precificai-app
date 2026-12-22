/**
 * Testes — tour v5 (Android, 22/12/2026): Entrada (imposto, Pix) e
 * Financeiro (Pix, conta personalizada, assistente guiado).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { valorParaAvisarAoDigitar } from '../src/utils/percentualEditavel.js';
import { respostaDoImposto } from '../src/screens/onboarding/entradaHelpers.js';
import { montarFinanceiro } from '../src/utils/onboardingV2.js';
import { respostaPendenteDaFolha } from '../src/utils/ajustesPreco.js';
import { montarContasDoMes } from '../src/utils/contasDoMes.js';
import {
  valorContaConfirmado, motivoContinuarDesligado, faltaImpostoAoCompletar,
} from '../src/components/financeiro/wizardSteps.js';
import { montarStatusFinanceiro } from '../src/utils/financeiroStatus.js';

// ── Bug 2 / 6: o campo de % selecionado; digitar "0,99" começava com "0" ──
test('valorParaAvisarAoDigitar: "0" no meio da digitação não vai para o pai (o Pix sumia)', () => {
  assert.equal(valorParaAvisarAoDigitar('0', { max: 0.05 }), null);
  assert.equal(valorParaAvisarAoDigitar('0,', { max: 0.05 }), null);
  assert.equal(valorParaAvisarAoDigitar('0,0', { max: 0.05 }), null);
  assert.equal(valorParaAvisarAoDigitar('0,9', { max: 0.05 }), 0.009);
  assert.equal(valorParaAvisarAoDigitar('0,99', { max: 0.05 }), 0.0099);
  assert.equal(valorParaAvisarAoDigitar('3,', { max: 0.15 }), null);
  assert.equal(valorParaAvisarAoDigitar('3,79', { max: 0.15 }), 0.0379);
  assert.equal(valorParaAvisarAoDigitar('', { max: 0.15 }), null);
});

// ── Bug 1: a última escolha de imposto é a que vale ──
test('respostaDoImposto: MEI depois de "empresa" limpa a porcentagem e grava o DAS', () => {
  const r = respostaDoImposto('mei', { das: 82.05, perc: 0.1, contaEraMei: false });
  assert.deepEqual(r.patch, { mei: true, das: 82.05, impostoPerc: 0 });
  assert.deepEqual(r.ui, { cnpj: 'mei' });
  // Estado que tinha 10% (foi até as vendas como empresa e voltou):
  const e = { contas: {}, impostoPerc: 0.1, mei: false, das: null, ...r.patch };
  const fin = montarFinanceiro(e);
  assert.ok(fin.despesasFixas.some((d) => /DAS/.test(d.descricao) && d.valor === 82.05));
  assert.ok(!fin.despesasVariaveis.some((d) => /Impostos/.test(d.descricao)));
});

test('respostaDoImposto: empresa depois de MEI tira o DAS; sem CNPJ tira os dois', () => {
  assert.deepEqual(respostaDoImposto('empresa', { das: 82.05, perc: 0.06 }).patch, { mei: false, das: null, impostoPerc: 0.06 });
  assert.deepEqual(respostaDoImposto('nenhum', { das: 82.05, perc: 0.06 }).patch, { mei: false, das: null, impostoPerc: 0 });
  // conta que já era MEI: o imposto % que existir não é mexido (null), como antes
  assert.equal(respostaDoImposto('mei', { das: 82.05, contaEraMei: true }).patch.impostoPerc, null);
  // sem dado suficiente: não segue
  assert.equal(respostaDoImposto('empresa', { perc: null }), null);
  assert.equal(respostaDoImposto('mei', { das: 0 }), null);
  assert.equal(respostaDoImposto(null, {}), null);
});

// ── Bug 2 (Financeiro): fechar a folha com a taxa do Pix mudada salva ──
test('respostaPendenteDaFolha: Pix mudado e não salvo vira resposta ao fechar', () => {
  const base = { cartao: 0.7, taxaCartao: 0.0379, taxaPix: 0 };
  const ed = { ...base, taxaPix: 0.0099 };
  const r = respostaPendenteDaFolha('pagamento', { edPag: ed, basePag: base, temPag: true });
  assert.deepEqual(r.pagamento, ed);
  assert.ok(Math.abs(r.taxaCartao - 0.0295) < 1e-6);
  assert.equal(respostaPendenteDaFolha('pagamento', { edPag: { ...base }, basePag: base, temPag: true }), null);
  assert.equal(respostaPendenteDaFolha('pagamento', { edPag: null, basePag: base, temPag: true }), null);
  // sem resposta guardada, qualquer edição vale
  assert.ok(respostaPendenteDaFolha('pagamento', { edPag: { ...base }, basePag: base, temPag: false }));
});

test('respostaPendenteDaFolha: perdas mudadas viram resposta; outras folhas, nada', () => {
  const r = respostaPendenteDaFolha('perdas', { edPerdas: { producao: 0.05, depois: 0.03 }, basePerdas: { producao: 0, depois: 0 }, temPerdas: true });
  assert.equal(r.perdasProducao, 0.05);
  assert.equal(r.perdasDepois, 0.03);
  assert.ok(Math.abs(r.perdas - 0.0815) < 1e-9);
  assert.equal(respostaPendenteDaFolha('imposto', { edPag: { cartao: 1, taxaCartao: 0.03, taxaPix: 0 } }), null);
});

// ── Bug 3: "Aluguel da maquina de cartao" não vira "Aluguel" ──
test('montarContasDoMes: aluguel da maquininha fica com o nome da pessoa (em "outras")', () => {
  const { comuns, outras } = montarContasDoMes([
    { id: 1, descricao: 'Seu salário', valor: 2500 },
    { id: 2, descricao: 'Aluguel da maquina de cartao', valor: 40 },
  ]);
  assert.equal(comuns.find((c) => c.chave === 'aluguel').despesa, null);
  assert.deepEqual(outras.map((d) => d.descricao), ['Aluguel da maquina de cartao']);
  // aluguel de verdade continua casando
  const r2 = montarContasDoMes([{ id: 3, descricao: 'Aluguel', valor: 900 }]);
  assert.equal(r2.comuns.find((c) => c.chave === 'aluguel').valor, 900);
});

// ── Bug 4: salário com a sugestão em cinza ──
test('valorContaConfirmado: OK com o campo vazio usa a sugestão mostrada', () => {
  assert.equal(valorContaConfirmado('', { sugestao: 1621 }), 1621);
  assert.equal(valorContaConfirmado('  ', { sugestao: 1621 }), 1621);
  assert.equal(valorContaConfirmado('2.000', { sugestao: 1621 }), 2000);
  assert.equal(valorContaConfirmado('0', { sugestao: 1621 }), 0);
  assert.equal(valorContaConfirmado('', {}), 0);
  assert.equal(valorContaConfirmado('abc', { sugestao: 1621 }), 0);
});

test('motivoContinuarDesligado: diz por que o Continuar está desligado', () => {
  assert.match(motivoContinuarDesligado('fixas', false), /custo do mês/);
  assert.match(motivoContinuarDesligado('variaveis', false), /custo por venda/);
  assert.equal(motivoContinuarDesligado('fixas', true), '');
  assert.equal(motivoContinuarDesligado('nada', false), '');
});

// ── Bug 5: "Configuração completa!" sem o imposto escolhido ──
test('faltaImpostoAoCompletar: completo sem regime de imposto → falta', () => {
  const completo = montarStatusFinanceiro({ lucroOk: true, faturamentoOk: true, fixasOk: true, variaveisOk: true });
  const incompleto = montarStatusFinanceiro({ lucroOk: true, faturamentoOk: false, fixasOk: true, variaveisOk: true });
  assert.equal(faltaImpostoAoCompletar(completo, null), true);
  assert.equal(faltaImpostoAoCompletar(completo, 'mei'), false);
  assert.equal(faltaImpostoAoCompletar(completo, 'nenhum'), false);
  assert.equal(faltaImpostoAoCompletar(incompleto, null), false);
  assert.equal(faltaImpostoAoCompletar(null, null), false);
});
