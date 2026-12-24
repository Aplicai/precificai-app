/**
 * Revisão UX 1.0.1 (#2): o PostgREST corta leituras em 1000 linhas; o wrapper
 * pagina SELECT sem LIMIT até a página vir incompleta (teto de 20 páginas).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const P = await import('../src/database/paginacao.js');
const linhas = (n, base = 0) => Array.from({ length: n }, (_, i) => ({ id: base + i + 1 }));

test('lê todas as páginas: 1000 + 1000 + 5 = 2005', async () => {
  const pedidos = [];
  const r = await P.lerTodasAsPaginas(async (de, ate) => {
    pedidos.push([de, ate]);
    const n = de === 0 ? 1000 : de === 1000 ? 1000 : 5;
    return { data: linhas(n, de), error: null };
  });
  assert.equal(r.error, null);
  assert.equal(r.data.length, 2005);
  assert.equal(r.truncado, false);
  assert.deepEqual(pedidos, [[0, 999], [1000, 1999], [2000, 2999]]);
});

test('menos de 1000 linhas: uma página só', async () => {
  let chamadas = 0;
  const r = await P.lerTodasAsPaginas(async () => { chamadas++; return { data: linhas(12), error: null }; });
  assert.equal(chamadas, 1);
  assert.equal(r.data.length, 12);
});

test('exatamente 1000: pede a próxima, que vem vazia', async () => {
  let chamadas = 0;
  const r = await P.lerTodasAsPaginas(async (de) => { chamadas++; return { data: de === 0 ? linhas(1000) : [], error: null }; });
  assert.equal(chamadas, 2);
  assert.equal(r.data.length, 1000);
});

test('erro na página 2 vira erro, não sucesso parcial', async () => {
  const r = await P.lerTodasAsPaginas(async (de) => (de === 0
    ? { data: linhas(1000), error: null }
    : { data: null, error: { message: 'timeout' } }));
  assert.ok(r.error);
  assert.equal(r.error.message, 'timeout');
  assert.equal(r.data, null);
});

test('teto de páginas: devolve o que leu e marca truncado', async () => {
  let chamadas = 0;
  const r = await P.lerTodasAsPaginas(async (de) => { chamadas++; return { data: linhas(1000, de), error: null }; }, { maxPaginas: 3 });
  assert.equal(chamadas, 3);
  assert.equal(r.data.length, 3000);
  assert.equal(r.truncado, true);
  assert.equal(r.error, null);
});

test('padrões: 1000 por página e 20 páginas', () => {
  assert.equal(P.TAMANHO_PAGINA, 1000);
  assert.equal(P.MAX_PAGINAS, 20);
});

test('supabaseDb pagina o SELECT simples sem LIMIT e avisa o Sentry ao truncar', () => {
  const s = readFileSync(new URL('../src/database/supabaseDb.js', import.meta.url), 'utf8');
  assert.match(s, /from '\.\/paginacao'/);
  assert.match(s, /lerTodasAsPaginas\(/);
  assert.match(s, /\.range\(/);
  assert.match(s, /truncado/);
  assert.match(s, /addBreadcrumb/);
});
