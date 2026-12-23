/**
 * Testes — a Precí do Financeiro (Tour v5, comentários 219/220/234/236/237/337):
 * a fala depende do estado e segue as regras de voz.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  falaFinanceiro, FALA_FALTA, FALA_FALTA_IMPOSTO, FALA_NAO_FECHA, AJUDA_FINANCEIRO, FALA_FOLHA_CUSTOS,
} from '../src/components/financeiro/falaFinanceiro.js';
import { REACOES } from '../src/components/preci/reacoesSvg.js';
import { reacaoDe } from '../src/components/preci/reacoes.js';

const etapas = (done) => ['faturamento', 'fixas', 'variaveis', 'lucro'].map((key) => ({ key, done: done.includes(key) }));
const status = (done) => ({ completo: done.length === 4, etapas: etapas(done) });
const completo = status(['faturamento', 'fixas', 'variaveis', 'lucro']);

test('falta preencher: lembra a 1ª etapa pendente', () => {
  assert.deepEqual(falaFinanceiro({ status: status([]) }), { texto: FALA_FALTA.faturamento, reacao: 'lembrete', tipo: 'falta' });
  assert.equal(falaFinanceiro({ status: status(['faturamento']) }).texto, FALA_FALTA.fixas);
  assert.equal(falaFinanceiro({ status: status(['faturamento', 'fixas', 'lucro']) }).texto, FALA_FALTA.variaveis);
  assert.equal(falaFinanceiro({ status: status(['faturamento', 'fixas', 'variaveis']) }).texto, FALA_FALTA.lucro);
  assert.equal(falaFinanceiro({ status: null }), null);
});

test('completo: imposto → não fecha → crítico → atenção → saudável', () => {
  assert.equal(falaFinanceiro({ status: completo, faltaImposto: true, inviavel: true }).texto, FALA_FALTA_IMPOSTO);
  assert.deepEqual(falaFinanceiro({ status: completo, inviavel: true, faixa: 'critico' }), { texto: FALA_NAO_FECHA, reacao: 'preocupa', tipo: 'naoFecha' });
  const c = falaFinanceiro({ status: completo, faixa: 'critico', percCustos: 0.7 });
  assert.equal(c.reacao, 'preocupa');
  assert.match(c.texto, /70%/);
  const a = falaFinanceiro({ status: completo, faixa: 'atencao', percCustos: 0.464 });
  // Tour desktop v6 (058): neutra, sem a placa de aviso.
  assert.equal(a.reacao, 'financeiro');
  assert.match(a.texto, /46%/);
  const s = falaFinanceiro({ status: completo, faixa: 'saudavel', percCustos: 0.3 });
  assert.equal(s.tipo, 'saudavel');
  assert.equal(s.reacao, 'certo');
});

test('voz: até 96 caracteres, sem travessão, sem jargão, sem duas frases curtas', () => {
  const falas = [
    ...Object.values(FALA_FALTA), FALA_FALTA_IMPOSTO, FALA_NAO_FECHA, FALA_FOLHA_CUSTOS,
    AJUDA_FINANCEIRO.custos.fala, AJUDA_FINANCEIRO.vezes.fala,
    ...['critico', 'atencao', 'saudavel'].map((faixa) => falaFinanceiro({ status: completo, faixa, percCustos: 0.999 }).texto),
  ];
  for (const f of falas) {
    assert.ok(f.length <= 96, `${f.length}: ${f}`);
    assert.doesNotMatch(f, /[—–]/, f);
    assert.doesNotMatch(f, /\b(CMV|markup|margem)\b/i, f);
    assert.doesNotMatch(f, /[.!?] \p{Lu}/u, `duas frases: ${f}`);
  }
});

test('reações usadas existem', () => {
  for (const k of ['lembrete', 'preocupa', 'financeiro', 'certo', 'ensina', 'contas']) {
    assert.ok(REACOES.includes(reacaoDe(k)), k);
  }
});

test('tela: uma Precí no topo, sem "?" nem selo no resumo, ajudas na folha da Precí', () => {
  const f = readFileSync(new URL('../src/screens/FinanceiroConfigScreen.js', import.meta.url), 'utf8');
  assert.doesNotMatch(f, /InfoTooltip/);
  assert.doesNotMatch(f, /saudeSelo/);
  assert.match(f, /<AjudaPreciModal ajuda=\{ajuda\}/);
  assert.match(f, /useDicaDaVez\('financeiro'\)/);
  assert.equal((f.match(/<PreciDica\b/g) || []).length, 2, 'topo da tela + folha Custos do mês');
  assert.doesNotMatch(f, /Alert\.alert\([^)]*[Ee]xclu/);
});
