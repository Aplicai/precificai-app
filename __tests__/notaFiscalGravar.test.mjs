/**
 * Rodada 5 (F05/F06): nota fiscal de ponta a ponta, XML → revisão → gravar.
 * A NF-e sintética de confeitaria (__tests__/fixtures/nfe-confeitaria.xml)
 * passa pelo leitor da função ler-nota, pela revisão (montarLinhasRevisao +
 * agruparLinhasNota, como na tela) e pela gravação (gravarGruposNota, a mesma
 * que ImportarNotaScreen chama) num banco falso que registra cada SQL.
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/notaFiscalGravar.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { lerXmlNfe } from '../supabase/functions/ler-nota/xmlNfe.ts';
import { posNota } from '../supabase/functions/ler-nota/sanitizar.ts';
import { montarLinhasRevisao, agruparLinhasNota, aplicarCriarTodos } from '../src/utils/notaFiscal.js';
import { gravarGruposNota } from '../src/services/notaFiscalGravar.js';

const XML = readFileSync(new URL('./fixtures/nfe-confeitaria.xml', import.meta.url), 'utf8');
const close = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `esperado ${b}, obtido ${a}`);

const MATERIAS = [
  { id: 1, nome: 'Leite condensado', unidade_medida: 'g', quantidade_bruta: 395, quantidade_liquida: 395, valor_pago: 6.2, preco_por_kg: 15.7 },
  { id: 2, nome: 'Açúcar', unidade_medida: 'kg', quantidade_bruta: 1, quantidade_liquida: 1, valor_pago: 4.5, preco_por_kg: 4.5 },
  { id: 3, nome: 'Chocolate em pó 50%', unidade_medida: 'kg', quantidade_bruta: 1, quantidade_liquida: 1, valor_pago: 44, preco_por_kg: 44 },
];
const EMBALAGENS = [
  { id: 9, nome: 'Forminha nº 5', unidade_medida: 'Unidades', quantidade: 100, preco_embalagem: 5, preco_unitario: 0.05 },
];

/** Banco falso: SELECT por id nas tabelas dadas, runAsync registra tudo. */
function dbFalso({ materias = [], embalagens = [], falharEm = null } = {}) {
  const tabelas = { materias_primas: materias, embalagens };
  const sql = [];
  let proximoId = 100;
  return {
    sql,
    async getFirstAsync(q, params) {
      const t = /FROM (\w+)/.exec(q)[1];
      return (tabelas[t] || []).find((r) => r.id === params[0]) || null;
    },
    async runAsync(q, params) {
      if (falharEm && q.includes(falharEm)) throw new Error('falha simulada');
      sql.push({ q, params });
      return { lastInsertRowId: proximoId++, changes: 1 };
    },
  };
}

const lerNota = () => posNota(lerXmlNfe(XML));

test('conta com os 4 itens cadastrados: grava 3 ingredientes e a forminha com os preços da nota', async () => {
  const nota = lerNota();
  const linhas = montarLinhasRevisao(nota.itens, MATERIAS, EMBALAGENS);
  const db = dbFalso({ materias: MATERIAS, embalagens: EMBALAGENS });
  const r = await gravarGruposNota(db, agruparLinhasNota(linhas), { agora: () => '2026-12-18T12:00:00.000Z' });
  assert.equal(r.atualizados, 4);
  assert.equal(r.criados, 0);
  assert.equal(r.falhas.length, 0);
  assert.equal(r.mudouCusto, true);

  const updMp = db.sql.filter((s) => s.q.startsWith('UPDATE materias_primas'));
  assert.equal(updMp.length, 3);
  // Leite condensado: 12 latas de 395 g por R$ 77,88 → 4.740 g, R$ 16,43 o kg.
  const leite = updMp.find((s) => s.params[5] === 1).params;
  close(leite[0], 4740, 1);
  assert.equal(leite[3], 77.88);
  close(leite[4], 77.88 / 4.74);
  // Cada ingrediente que mudou de preço ganha uma linha no histórico.
  assert.equal(db.sql.filter((s) => s.q.startsWith('INSERT INTO historico_precos')).length, 3);

  // Forminha: 3 pacotes com 100 → 300 un; preço por unidade = valor da nota ÷ 300.
  const form = db.sql.find((s) => s.q.startsWith('UPDATE embalagens')).params;
  assert.equal(form[0], 300);
  close(form[2], form[1] / 300, 1e-9);
  assert.equal(form[3], '2026-12-18T12:00:00.000Z');
  assert.equal(form[4], 9);
  // Nada criado em duplicidade.
  assert.equal(db.sql.filter((s) => s.q.startsWith('INSERT INTO materias_primas') || s.q.startsWith('INSERT INTO embalagens')).length, 0);
});

test('conta vazia + "Criar todos os itens novos": cria 3 ingredientes e 1 embalagem', async () => {
  const nota = lerNota();
  const linhas = aplicarCriarTodos(montarLinhasRevisao(nota.itens, [], []));
  const db = dbFalso();
  const r = await gravarGruposNota(db, agruparLinhasNota(linhas), { catInsumos: [] });
  assert.equal(r.criados, 4);
  assert.equal(r.atualizados, 0);
  assert.equal(r.falhas.length, 0);
  assert.equal(db.sql.filter((s) => s.q.startsWith('INSERT INTO materias_primas')).length, 3);
  const emb = db.sql.find((s) => s.q.startsWith('INSERT INTO embalagens')).params;
  assert.equal(emb[3], 300);           // quantidade
  assert.equal(emb[4], 'Unidades');    // unidade_medida
  close(emb[6], emb[5] / 300, 1e-9);   // preço por unidade
});

test('sem "Criar todos", itens novos ficam como ignorados e nada é gravado', async () => {
  const nota = lerNota();
  const linhas = montarLinhasRevisao(nota.itens, [], []);
  const db = dbFalso();
  const r = await gravarGruposNota(db, agruparLinhasNota(linhas));
  assert.equal(r.atualizados + r.criados, 0);
  assert.equal(db.sql.length, 0);
});

test('falha num item não derruba os outros e volta na lista de falhas', async () => {
  const nota = lerNota();
  const linhas = montarLinhasRevisao(nota.itens, MATERIAS, EMBALAGENS);
  const db = dbFalso({ materias: MATERIAS, embalagens: EMBALAGENS, falharEm: 'UPDATE embalagens' });
  const r = await gravarGruposNota(db, agruparLinhasNota(linhas));
  assert.equal(r.atualizados, 3);
  assert.equal(r.falhas.length, 1);
  assert.equal(r.falhas[0].acao.alvo.tabela, 'embalagens');
});

test('a tela grava pelo serviço (não tem um laço próprio)', () => {
  const tela = readFileSync(new URL('../src/screens/ImportarNotaScreen.js', import.meta.url), 'utf8');
  assert.match(tela, /gravarGruposNota\(db, grupos/);
  assert.doesNotMatch(tela, /UPDATE materias_primas/);
});
