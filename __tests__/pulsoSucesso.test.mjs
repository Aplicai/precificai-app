import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ESCALA_PULSO, DURACAO_PULSO_MS, TEMPO_SALVO_MS, ROTULO_SALVO,
  deveDispararSucesso, etapasDoPulso, esperaAntesDeSair, estadoDoBotao, nivelDaComemoracao,
} from '../src/utils/pulsoSucesso.js';

test('regras do plano: pulso até 1,06 em 300 ms, "Salvo" por 1,2 s', () => {
  assert.equal(ESCALA_PULSO, 1.06);
  assert.ok(DURACAO_PULSO_MS <= 300);
  assert.equal(TEMPO_SALVO_MS, 1200);
  assert.ok(DURACAO_PULSO_MS + TEMPO_SALVO_MS > DURACAO_PULSO_MS);
  assert.equal(ROTULO_SALVO, 'Salvo');
});

test('sucesso só dispara ao virar verdadeiro (ou trocar de valor)', () => {
  assert.equal(deveDispararSucesso(false, true), true);
  assert.equal(deveDispararSucesso(undefined, true), true);
  assert.equal(deveDispararSucesso(true, true), false);
  assert.equal(deveDispararSucesso(true, false), false);
  assert.equal(deveDispararSucesso(1, 2), true);
  assert.equal(deveDispararSucesso(2, 2), false);
  assert.equal(deveDispararSucesso(0, 0), false);
});

test('pulso: sobe e volta em até 300 ms; reduzir movimento = sem etapas', () => {
  const etapas = etapasDoPulso(false);
  assert.equal(etapas.length, 2);
  assert.equal(etapas[0].para, ESCALA_PULSO);
  assert.equal(etapas[etapas.length - 1].para, 1);
  assert.ok(etapas.reduce((s, e) => s + e.ms, 0) <= 300);
  assert.deepEqual(etapasDoPulso(true), []);
});

test('espera antes de sair da tela: o pulso inteiro, ou nada com reduzir movimento', () => {
  assert.equal(esperaAntesDeSair(false), DURACAO_PULSO_MS);
  assert.equal(esperaAntesDeSair(true), 0);
  assert.ok(esperaAntesDeSair(false) < 400);
});

test('estado do botão: normal, gravando, salvo, desabilitado', () => {
  assert.deepEqual(estadoDoBotao({ texto: 'Salvar' }), { rotulo: 'Salvar', icone: null, aceitaToque: true, esmaecido: false });
  const gravando = estadoDoBotao({ texto: 'Salvar', carregando: true });
  assert.equal(gravando.aceitaToque, false);
  assert.equal(gravando.esmaecido, true);
  const salvo = estadoDoBotao({ texto: 'Salvar', mostrandoSucesso: true });
  assert.equal(salvo.rotulo, 'Salvo');
  assert.equal(salvo.icone, 'check');
  // Toque duplo durante o pulso não grava de novo; e o "Salvo" não fica apagado.
  assert.equal(salvo.aceitaToque, false);
  assert.equal(salvo.esmaecido, false);
  const off = estadoDoBotao({ texto: 'Salvar', disabled: true });
  assert.equal(off.aceitaToque, false);
  assert.equal(off.esmaecido, true);
  // Rótulo próprio do sucesso (ex.: "Produto salvo").
  assert.equal(estadoDoBotao({ texto: 'Salvar', mostrandoSucesso: true, textoSucesso: 'Pronto' }).rotulo, 'Pronto');
});

test('comemoração: o que mostrar em cada nível', () => {
  assert.deepEqual(nivelDaComemoracao('completa'), { confete: true, escala: true, gesto: 'completo' });
  assert.deepEqual(nivelDaComemoracao('discreta'), { confete: false, escala: false, gesto: 'pequeno' });
  assert.deepEqual(nivelDaComemoracao('nenhuma'), { confete: false, escala: false, gesto: 'nenhum' });
  // Ainda sem saber (null): não anima (evita um flash para quem pediu menos movimento).
  assert.deepEqual(nivelDaComemoracao(null), { confete: false, escala: false, gesto: 'nenhum' });
});

// ── salvarComPulso (Financeiro, UX 1.0.1) ──────────────────────────────
import { salvarComPulso } from '../src/utils/pulsoSucesso.js';

function fakePulso() {
  const p = { mostrandoRef: { current: false }, chamadas: 0 };
  p.pulsar = async () => { p.chamadas += 1; };
  return p;
}

test('salvarComPulso: gravou → pulsa e só então chama depois', async () => {
  const pulso = fakePulso(); const trava = { current: false }; const ordem = [];
  pulso.pulsar = async () => { ordem.push('pulso'); };
  const ok = await salvarComPulso({ trava, pulso, gravar: async () => { ordem.push('grava'); return true; }, depois: () => ordem.push('depois') });
  assert.equal(ok, true);
  assert.deepEqual(ordem, ['grava', 'pulso', 'depois']);
  assert.equal(trava.current, false);
});

test('salvarComPulso: erro (false ou exceção) → sem pulso, sem depois', async () => {
  for (const gravar of [async () => false, async () => undefined, async () => { throw new Error('offline'); }]) {
    const pulso = fakePulso(); const trava = { current: false }; let depois = 0;
    const ok = await salvarComPulso({ trava, pulso, gravar, depois: () => { depois += 1; } });
    assert.equal(ok, false);
    assert.equal(pulso.chamadas, 0);
    assert.equal(depois, 0);
    assert.equal(trava.current, false, 'trava solta depois do erro');
  }
});

test('salvarComPulso: toque duplo durante a gravação ou o pulso não grava duas vezes', async () => {
  const pulso = fakePulso(); const trava = { current: false }; let gravacoes = 0;
  let soltar; const espera = new Promise((r) => { soltar = r; });
  const gravar = async () => { gravacoes += 1; await espera; return true; };
  const a = salvarComPulso({ trava, pulso, gravar });
  const b = await salvarComPulso({ trava, pulso, gravar });
  assert.equal(b, false);
  soltar(); await a;
  assert.equal(gravacoes, 1);
  pulso.mostrandoRef.current = true;
  assert.equal(await salvarComPulso({ trava, pulso, gravar }), false);
  assert.equal(gravacoes, 1);
});
