import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { tabelaPorId, acharLinhaNasListas } from '../src/database/linhaDoCache.js';

const ok = () => true;

test('reconhece só o SELECT * por id', () => {
  assert.equal(tabelaPorId('SELECT * FROM materias_primas WHERE id = ?'), 'materias_primas');
  assert.equal(tabelaPorId('SELECT nome FROM materias_primas WHERE id = ?'), null);
  assert.equal(tabelaPorId('SELECT * FROM materias_primas WHERE id = ? AND x = 1'), null);
});

test('acha a linha na lista inteira da mesma conta e tabela', () => {
  const linha = { id: 5, nome: 'Leite' };
  const entradas = new Map([
    ['u1|SELECT * FROM materias_primas ORDER BY nome|[]', { data: [linha, { id: 6 }] }],
  ]);
  assert.equal(acharLinhaNasListas(entradas, { userId: 'u1', tabela: 'materias_primas', id: 5, valida: ok }), linha);
  assert.equal(acharLinhaNasListas(entradas, { userId: 'u1', tabela: 'materias_primas', id: '5', valida: ok }), linha);
});

test('não usa lista de outra conta, filtrada, de outra tabela, vencida ou sem a linha', () => {
  const l = { data: [{ id: 5 }] };
  const casos = [
    ['u2|SELECT * FROM materias_primas|[]', l],
    ['u1|SELECT * FROM materias_primas WHERE categoria_id = ?|[3]', l],
    ['u1|SELECT * FROM embalagens|[]', l],
    ['u1|SELECT id, nome FROM materias_primas|[]', l],
  ];
  for (const c of casos) {
    assert.equal(acharLinhaNasListas(new Map([c]), { userId: 'u1', tabela: 'materias_primas', id: 5, valida: ok }), undefined, c[0]);
  }
  const m = new Map([['u1|SELECT * FROM materias_primas|[]', l]]);
  assert.equal(acharLinhaNasListas(m, { userId: 'u1', tabela: 'materias_primas', id: 5, valida: () => false }), undefined);
  assert.equal(acharLinhaNasListas(m, { userId: 'u1', tabela: 'materias_primas', id: 9, valida: ok }), undefined);
});
