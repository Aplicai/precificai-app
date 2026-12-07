/**
 * Testes — supabase/functions/asaas-webhook/cobrancaVencida.ts
 * E-mail "o pagamento não passou": link só do Asaas, valores em PT-BR, texto
 * certo para cartão e para Pix.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { diaMes, linkFaturaSeguro, montarEmailCobranca, reais } from '../supabase/functions/asaas-webhook/cobrancaVencida.ts';

test('linkFaturaSeguro aceita só https em asaas.com', () => {
  assert.equal(linkFaturaSeguro('https://www.asaas.com/i/abc123'), 'https://www.asaas.com/i/abc123');
  assert.equal(linkFaturaSeguro('https://asaas.com/i/abc'), 'https://asaas.com/i/abc');
  assert.equal(linkFaturaSeguro('http://www.asaas.com/i/abc'), null);
  assert.equal(linkFaturaSeguro('https://asaas.com.golpe.io/i/abc'), null);
  assert.equal(linkFaturaSeguro('https://golpeasaas.com/i/abc'), null);
  assert.equal(linkFaturaSeguro('javascript:alert(1)'), null);
  assert.equal(linkFaturaSeguro(undefined), null);
});

test('reais e diaMes formatam em PT-BR', () => {
  assert.equal(reais(29.9), 'R$ 29,90');
  assert.equal(reais(1538.9), 'R$ 1.538,90');
  assert.equal(diaMes('2026-12-01'), '01/12');
  assert.equal(diaMes(''), '');
});

const base = { valor: 29.9, plano: 'pro', ciclo: 'mensal', vencimento: '2026-12-01', link: 'https://www.asaas.com/i/x1', cartao: true };

test('cartão: fala do cartão, valor, vencimento e link', () => {
  const e = montarEmailCobranca(base);
  assert.match(e.assunto, /cartão/);
  for (const parte of [e.html, e.texto]) {
    assert.ok(parte.includes('R$ 29,90'));
    assert.ok(parte.includes('01/12'));
    assert.ok(parte.includes('plano Pro (mensal)'));
    assert.ok(parte.includes('https://www.asaas.com/i/x1'));
    assert.ok(parte.includes('continuam salvos'));
  }
});

test('Pix/anual: não fala de cartão', () => {
  const e = montarEmailCobranca({ ...base, valor: 322.9, ciclo: 'anual', cartao: false });
  assert.doesNotMatch(e.assunto + e.texto, /cartão/);
  assert.ok(e.texto.includes('R$ 322,90'));
  assert.ok(e.texto.includes('(anual)'));
});

test('sem travessão no texto', () => {
  const e = montarEmailCobranca(base);
  assert.doesNotMatch(e.assunto + e.texto + e.html, /—/);
});
