import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { saudeCustosDoMes } from '../src/utils/saudeCustos.js';

const quase = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('salário da dona não acende "Crítico": a faixa olha só as contas (caso do Erick)', () => {
  const fixas = [
    { descricao: 'Seu salário', valor: 2000 },
    { descricao: 'Energia', valor: 120 }, { descricao: 'Água', valor: 40 }, { descricao: 'Gás', valor: 120 },
    { descricao: 'Internet e celular', valor: 80 }, { descricao: 'MEI (DAS)', valor: 82.05 },
  ];
  const s = saudeCustosDoMes(fixas, 4000);
  quase(s.percTotal, 2442.05 / 4000); // 61,1%: o número de antes continua certo
  quase(s.percContas, 442.05 / 4000);
  quase(s.percSalario, 0.5);
  assert.equal(s.faixa, 'saudavel');
});

test('contas altas continuam acendendo atenção/crítico; pró-labore conta como salário', () => {
  assert.equal(saudeCustosDoMes([{ descricao: 'Aluguel', valor: 1200 }, { descricao: 'Pró-labore', valor: 3000 }], 4000).faixa, 'atencao');
  assert.equal(saudeCustosDoMes([{ descricao: 'Aluguel', valor: 1500 }], 4000).faixa, 'critico');
  // Salário de funcionária é conta do negócio.
  assert.equal(saudeCustosDoMes([{ descricao: 'Salário da ajudante', valor: 1500 }], 4000).faixa, 'critico');
  assert.equal(saudeCustosDoMes([{ descricao: 'Aluguel', valor: 100 }], 0).faixa, null);
});
