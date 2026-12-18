/**
 * Testes — avisos de valor suspeito no Financeiro (auditoria 12/2026).
 *
 * Contas em produção têm custo fixo de R$\u00A02,125 (era 2.125 = R$\u00A02.125) e
 * faturamento de R$\u00A01–50. O dono decidiu NÃO corrigir sozinho: o app avisa e
 * oferece "Corrigir para R$\u00A02.125,00" (×1000) ou "Está certo".
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  encontrarValoresSuspeitos, textoValorSuspeito, LIMITE_FIXA_SUSPEITA, LIMITE_FATURAMENTO_SUSPEITO,
} from '../src/utils/valoresSuspeitos.js';
import { formatCurrency } from '../src/utils/calculations.js';

test('limites: custo fixo < 10 e faturamento < 100 (e > 0)', () => {
  assert.equal(LIMITE_FIXA_SUSPEITA, 10);
  assert.equal(LIMITE_FATURAMENTO_SUSPEITO, 100);
  const r = encontrarValoresSuspeitos({
    fixas: [
      { id: 1, descricao: 'Aluguel', valor: 2.125 },
      { id: 2, descricao: 'Água', valor: 0 },
      { id: 3, descricao: 'Luz', valor: 10 },
      { id: 4, descricao: 'Internet', valor: 9.99 },
      { id: 5, descricao: 'Gás', valor: null },
    ],
    faturamento: [],
  });
  assert.deepEqual(r.map(s => s.chave), ['fixa:1', 'fixa:4']);
  assert.equal(r[0].tipo, 'fixa');
  assert.equal(r[0].rotulo, 'Aluguel');
  assert.equal(r[0].valor, 2.125);
  assert.equal(r[0].sugerido, 2125); // ×1000, em centavos
  assert.deepEqual(r[0].ids, [1]);
});

test('faturamento: meses com o mesmo valor viram UM aviso (modo média)', () => {
  const fat = [
    { id: 11, mes: 'Jan', valor: 8 },
    { id: 12, mes: 'Fev', valor: 8 },
    { id: 13, mes: 'Mar', valor: 0 },
    { id: 14, mes: 'Abr', valor: 100 },
  ];
  const r = encontrarValoresSuspeitos({ fixas: [], faturamento: fat });
  assert.equal(r.length, 1);
  assert.equal(r[0].tipo, 'faturamento');
  assert.deepEqual(r[0].ids, [11, 12]);
  assert.deepEqual(r[0].chaves, ['fat:11', 'fat:12']);
  assert.equal(r[0].rotulo, 'Faturamento do mês');
  assert.equal(r[0].sugerido, 8000);
});

test('faturamento: mês único suspeito leva o nome do mês', () => {
  const r = encontrarValoresSuspeitos({ faturamento: [{ id: 1, mes: 'Jan', valor: 12.5 }, { id: 2, mes: 'Fev', valor: 9000 }] });
  assert.equal(r.length, 1);
  assert.equal(r[0].rotulo, 'Faturamento de Jan');
  assert.equal(r[0].sugerido, 12500);
});

test('"Está certo" fica guardado por item e esconde o aviso', () => {
  const fixas = [{ id: 1, descricao: 'Aluguel', valor: 2.125 }, { id: 2, descricao: 'Luz', valor: 3 }];
  const fat = [{ id: 11, mes: 'Jan', valor: 8 }, { id: 12, mes: 'Fev', valor: 8 }];
  const r = encontrarValoresSuspeitos({ fixas, faturamento: fat, dispensados: ['fixa:1', 'fat:11', 'fat:12'] });
  assert.deepEqual(r.map(s => s.chave), ['fixa:2']);
  // Dispensa amarrada ao VALOR? Não: ao item. Mas se o mês dispensado mudar,
  // os outros continuam avisando.
  const r2 = encontrarValoresSuspeitos({ fixas: [], faturamento: fat, dispensados: ['fat:11'] });
  assert.deepEqual(r2[0].ids, [12]);
});

test('aceita valores em texto e ignora lixo', () => {
  const r = encontrarValoresSuspeitos({ fixas: [{ id: 1, descricao: 'X', valor: '2.5' }, { id: 2, descricao: 'Y', valor: 'abc' }] });
  assert.equal(r.length, 1);
  assert.equal(r[0].sugerido, 2500);
  assert.deepEqual(encontrarValoresSuspeitos({}), []);
  assert.deepEqual(encontrarValoresSuspeitos(), []);
});

test('texto do aviso e do botão', () => {
  const [s] = encontrarValoresSuspeitos({ fixas: [{ id: 1, descricao: 'Aluguel', valor: 2.125 }] });
  const t = textoValorSuspeito(s, formatCurrency);
  assert.equal(t.mensagem, 'Aluguel está R$\u00A02,13. Você quis dizer R$\u00A02.125,00?');
  assert.equal(t.botaoCorrigir, 'Corrigir para R$\u00A02.125,00');
  assert.equal(t.botaoManter, 'Está certo');
});
