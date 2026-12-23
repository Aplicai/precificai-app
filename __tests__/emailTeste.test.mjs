/**
 * Testes — supabase/functions/email-teste/textos.ts (e-mails do teste grátis).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { montarEmailTeste, diaMesBrasilia } from '../supabase/functions/email-teste/textos.ts';

const fim = '2026-12-18T03:00:00Z'; // 18/12 00:00 em Brasília
const sair = 'https://exemplo.supabase.co/functions/v1/email-ciclo-vida?sair=abc.def';

test('data em Brasília', () => {
  assert.equal(diaMesBrasilia(fim), '18/12');
  assert.equal(diaMesBrasilia('lixo'), '');
});

test('d5: avisa a data, o só leitura e o preço', () => {
  const e = montarEmailTeste('teste_d5', fim, sair);
  assert.match(e.assunto, /2 dias/);
  for (const t of [e.html.replace(/&nbsp;/g, ' '), e.texto]) {
    assert.ok(t.includes('18/12'));
    assert.ok(t.includes('só para leitura'));
    assert.ok(t.includes('R$ 29,90'));
    assert.ok(t.includes(sair));
  }
});

test('fim: dados salvos e assinar', () => {
  const e = montarEmailTeste('teste_fim', fim, sair);
  assert.match(e.assunto, /acabou/);
  assert.ok(e.texto.includes('continuam salvos'));
});

test('aviso da mudança para quem já tinha conta', () => {
  const e = montarEmailTeste('aviso-teste-2026-12', fim, sair);
  assert.match(e.assunto, /7 dias/);
  assert.ok(e.texto.includes('até 18/12'));
  assert.ok(e.texto.includes('Nada do que você cadastrou é apagado'));
});

test('usa a moldura da marca: logo, Precí e descadastro', () => {
  for (const etapa of ['teste_d5', 'teste_fim', 'aviso-teste-2026-12']) {
    const e = montarEmailTeste(etapa, fim, sair);
    assert.ok(e.html.includes('logo-email-halo.png'));
    assert.ok(e.html.includes('/preci/'));
    assert.ok(e.html.includes(sair));
    assert.ok(e.html.includes(`utm_campaign=${etapa}`));
  }
});

test('sem travessão e sem HTML cru no texto', () => {
  for (const etapa of ['teste_d5', 'teste_fim', 'aviso-teste-2026-12']) {
    const e = montarEmailTeste(etapa, fim, sair);
    assert.doesNotMatch(e.assunto + e.texto + e.html, /—/);
    assert.doesNotMatch(e.texto, /<[a-z]/i);
  }
});

test('reinício: mesmos textos do teste, com campanha própria', () => {
  for (const [r, t] of [['reinicio_d5', 'teste_d5'], ['reinicio_fim', 'teste_fim']]) {
    const a = montarEmailTeste(r, fim, sair);
    assert.equal(a.assunto, montarEmailTeste(t, fim, sair).assunto);
    assert.ok(a.html.includes(`utm_campaign=${r}`));
  }
});
