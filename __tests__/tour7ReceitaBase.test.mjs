// Tour 7 (B06): "massa de brigadeiro" é reconhecida como receita base pela
// heurística local ANTES da IA, então "Criar como receita base" não tinha
// receita para levar. A Entrada agora busca a sugestão na hora e leva os
// ingredientes — mesma cadeia testada aqui.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { classificarPedido } from '../src/utils/tipoPedido.js';
import { buscarSugestao, ingredientesParaReceitaBase, limparCacheIA } from '../src/services/montarReceitaService.js';
import { receitaDaSugestao } from '../src/screens/onboarding/entradaHelpers.js';
import { itensDaReceita } from '../src/utils/onboardingV2.js';

function dbFalso() {
  let id = 500;
  return {
    async getAllAsync() { return []; },
    async getFirstAsync() { return null; },
    async runAsync() { id += 1; return { lastInsertRowId: id }; },
  };
}

test('massa de brigadeiro: base de certeza alta (vai direto para a pergunta, sem receita)', () => {
  const c = classificarPedido('massa de brigadeiro');
  assert.equal(c.tipo, 'base');
  assert.equal(c.certeza, 'alta');
});

test('Criar como receita base: sugestão → ingredientes e rendimento para o formulário', async () => {
  limparCacheIA();
  const receita = { conhecido: true, tipo: 'base', porcao: 'g', rende: 1, ingredientes: [
    { nome: 'Leite condensado', quantidade: 395, unidade: 'g' },
    { nome: 'Manteiga', quantidade: 15, unidade: 'g' },
    { nome: 'Chocolate em pó', quantidade: 40, unidade: 'g' },
  ] };
  const db = dbFalso();
  const sug = await buscarSugestao({ db, nomeProduto: 'Massa de brigadeiro', segmento: 'Confeitaria', invocar: async () => ({ data: { ok: true, receita } }) });
  assert.ok(sug && !sug.desconhecido && sug.fonte !== 'nicho', `fonte ${sug?.fonte}`);
  const e = { receita: { ingredientes: receitaDaSugestao(sug).ingredientes, embalagem: null } };
  const r = await ingredientesParaReceitaBase(db, itensDaReceita(e));
  assert.ok(r.itens.length >= 3, `itens ${r.itens.length}`);
  assert.ok(r.rende > 0);
});
