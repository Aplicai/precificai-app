/**
 * Testes — venda da assinatura só no navegador (política da Google Play).
 *
 * No app instalado (Android/iOS) não pode haver preço, botão de assinar, link
 * nem menção a pagar no site. Estes testes travam:
 *   1. a regra por plataforma (só 'web' vende);
 *   2. os textos neutros do app (sem "assine", "R$", "site", "Pix", "cartão");
 *   3. o navegador continua com os textos de antes.
 */
import { test, afterEach } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  podeVenderNaPlataforma, definirVendaNoApp, vendeNoApp, semVenda,
  mensagemRecursoSemVenda, frasePrevia, MSG_SOMENTE_LEITURA_APP, AVISO_EM_BREVE,
} from '../src/utils/vendaNoAppRegras.js';
import { montarAviso } from '../src/utils/avisoAcesso.js';
import { mensagemSomenteLeitura } from '../src/utils/acesso.js';
import { planRejectionMessage, mensagemErroSalvar, MSG_SOMENTE_LEITURA } from '../src/utils/planGate.js';

// Palavras que no app instalado levariam a pessoa a pagar fora da loja.
const PROIBIDO = /assine|assinar|R\$|site|precificaiapp|pix|cart[aã]o|pague|renovar agora|ver planos/i;

afterEach(() => definirVendaNoApp(true));

test('só o navegador vende', () => {
  assert.equal(podeVenderNaPlataforma('web'), true);
  assert.equal(podeVenderNaPlataforma('android'), false);
  assert.equal(podeVenderNaPlataforma('ios'), false);
  assert.equal(podeVenderNaPlataforma(undefined), false);
});

test('padrão = vende (navegador e testes antigos sem mudança)', () => {
  assert.equal(vendeNoApp(), true);
  assert.equal(semVenda('web', 'app'), 'web');
  definirVendaNoApp(false);
  assert.equal(vendeNoApp(), false);
  assert.equal(semVenda('web', 'app'), 'app');
});

test('textos neutros do app não mencionam compra', () => {
  for (const t of [mensagemRecursoSemVenda('Pro'), MSG_SOMENTE_LEITURA_APP, frasePrevia('salvar plataformas e preços')]) {
    assert.doesNotMatch(t, PROIBIDO, t);
  }
  assert.match(mensagemRecursoSemVenda('Pro'), /plano Pro/);
  assert.match(mensagemRecursoSemVenda('Pro'), /chega em breve/);
  assert.equal(frasePrevia('salvar plataformas e preços'), 'Salvar plataformas e preços faz parte do plano Pro.');
  assert.equal(frasePrevia(''), 'Editar faz parte do plano Pro.');
});

const agora = Date.now();
const SITUACOES = [
  [{ modo: 'leitura', motivo: 'teste_acabou' }, null, null],
  [{ modo: 'leitura', motivo: 'pagamento_falhou' }, null, null],
  [{ modo: 'teste', diasRestantes: 1 }, null, null],
  [{ modo: 'teste', diasRestantes: 5 }, null, null],
  [{ modo: 'pago' }, 'past_due', new Date(agora + 3 * 86400000).toISOString()],
];

test('avisos do app: sem pedir para assinar/pagar e sem popup diário', () => {
  for (const [acesso, status, exp] of SITUACOES) {
    const a = montarAviso(acesso, status, exp, false);
    assert.ok(a, JSON.stringify(acesso));
    for (const campo of ['faixa', 'titulo', 'mensagem', 'chip']) {
      if (a[campo]) assert.doesNotMatch(a[campo], PROIBIDO, `${campo}: ${a[campo]}`);
    }
    assert.equal(a.popupDiario, false);
  }
});

test('avisos do navegador ficam como antes', () => {
  const a = montarAviso({ modo: 'leitura', motivo: 'teste_acabou' }, null, null);
  assert.match(a.mensagem, /assine o Pro/);
  assert.equal(a.popupDiario, true);
  const t = montarAviso({ modo: 'teste', diasRestantes: 1 }, null, null);
  assert.match(t.faixa, /até você assinar/);
  assert.equal(montarAviso({ modo: 'pago' }, 'active', null), null);
  assert.equal(montarAviso({ modo: 'pago' }, 'active', null, false), null);
});

test('mensagens de só leitura (banco/servidor) no app não pedem para assinar', () => {
  definirVendaNoApp(false);
  for (const t of [mensagemSomenteLeitura('teste_acabou'), mensagemSomenteLeitura('pagamento_falhou'), planRejectionMessage('produtos'), mensagemErroSalvar({ code: '42501' }, 'x')]) {
    assert.doesNotMatch(t, PROIBIDO, t);
    assert.match(t, /só para leitura/);
  }
  definirVendaNoApp(true);
  assert.equal(planRejectionMessage('produtos'), MSG_SOMENTE_LEITURA);
  assert.match(mensagemSomenteLeitura('teste_acabou'), /Assine/);
});

test('aviso de "em breve" é a única menção à assinatura no app', () => {
  assert.equal(AVISO_EM_BREVE, 'A assinatura pelo app chega em breve.');
});

test('app instalado: pagamento recusado oferece suporte (e-mail), sem link de pagamento', async () => {
  const { urlSuporte, ROTULO_SUPORTE } = await import('../src/utils/avisoAcesso.js');
  const a = montarAviso({ modo: 'leitura', motivo: 'pagamento_falhou' }, null, null, false);
  assert.equal(a.suporte, true);
  assert.equal(ROTULO_SUPORTE, 'Falar com o suporte');
  const url = urlSuporte(a.assuntoSuporte);
  assert.match(url, /^mailto:/);
  assert.doesNotMatch(url, /pix|checkout|asaas|R\$/i);
  // navegador continua com o fluxo de assinar, sem o botão de suporte
  assert.ok(!montarAviso({ modo: 'leitura', motivo: 'pagamento_falhou' }, null, null, true).suporte);
});
