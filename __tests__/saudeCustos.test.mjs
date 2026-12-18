import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { saudeCustosDoMes } from '../src/utils/saudeCustos.js';

const quase = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('H02: o número e o selo são contas + salário, o mesmo da barra "de cada R$ 100" (caso do tour)', () => {
  const fixas = [
    { descricao: 'Seu salário', valor: 2000 },
    { descricao: 'Energia', valor: 120 }, { descricao: 'Água', valor: 40 }, { descricao: 'Gás', valor: 120 },
    { descricao: 'Internet e celular', valor: 80 }, { descricao: 'MEI (DAS)', valor: 82.05 },
  ];
  const s = saudeCustosDoMes(fixas, 4000);
  quase(s.percTotal, 2442.05 / 4000); // 61,05% → "R$ 61 em cada R$ 100"
  assert.equal(Math.round(s.percTotal * 100), 61);
  quase(s.percContas, 442.05 / 4000);
  quase(s.percSalario, 0.5);
  // 61% com o salário: não é "Saudável" (antes o selo olhava só os 11% de contas),
  // mas também não acende "Crítico" só porque o salário entrou.
  assert.equal(s.faixa, 'atencao');
  assert.equal(s.faixaContas, 'saudavel');
});

test('faixas do total com salário: até 45% saudável, até 65% atenção, acima crítico', () => {
  assert.equal(saudeCustosDoMes([{ descricao: 'Seu salário', valor: 1500 }, { descricao: 'Luz', valor: 200 }], 4000).faixa, 'saudavel'); // 42,5%
  assert.equal(saudeCustosDoMes([{ descricao: 'Seu salário', valor: 1800 }], 4000).faixa, 'atencao'); // 45%
  assert.equal(saudeCustosDoMes([{ descricao: 'Pró-labore', valor: 3000 }], 4000).faixa, 'critico'); // 75%
});

test('contas altas acendem atenção/crítico mesmo com total baixo; salário de funcionária é conta', () => {
  assert.equal(saudeCustosDoMes([{ descricao: 'Aluguel', valor: 1200 }], 4000).faixa, 'atencao'); // 30% de contas
  assert.equal(saudeCustosDoMes([{ descricao: 'Aluguel', valor: 1500 }], 4000).faixa, 'critico');
  assert.equal(saudeCustosDoMes([{ descricao: 'Salário da ajudante', valor: 1500 }], 4000).faixaContas, 'critico');
  assert.equal(saudeCustosDoMes([{ descricao: 'Aluguel', valor: 100 }], 0).faixa, null);
});
