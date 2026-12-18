/**
 * Tour 8 — Entrada (onboarding): A49 (sair do resultado só com o resultado na
 * tela), A07 (1º selo sem repetir o preço), A03 (dica de rolagem só com
 * bastante conteúdo abaixo).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import * as H from '../src/screens/onboarding/entradaHelpers.js';

test('A49: "Entrar no app" só vale com o resultado na tela', () => {
  const agora = 100000;
  assert.equal(H.podeSairDoResultado({ passo: 'resultado', agora }), true);
  // Outra pergunta (depois do "Mudar o lucro"): nunca.
  assert.equal(H.podeSairDoResultado({ passo: 'lucro', agora }), false);
  assert.equal(H.podeSairDoResultado({ passo: 'resultado', mudando: true, agora }), false);
  // "Ver a conta" aberta, ou acabou de fechar (teclado subindo de novo).
  assert.equal(H.podeSairDoResultado({ passo: 'resultado', contaAberta: true, agora }), false);
  assert.equal(H.podeSairDoResultado({ passo: 'resultado', fechouContaEm: agora - 100, agora }), false);
  assert.equal(H.podeSairDoResultado({ passo: 'resultado', fechouContaEm: agora - H.ESPERA_DEPOIS_DA_CONTA_MS, agora }), true);
  assert.equal(H.podeSairDoResultado(), false);
});

test('A07: o 1º selo não repete o preço ("+R$ 0,68" de R$ 0,68)', () => {
  const pilha = () => ({ preco: 0.68, bloqueado: false });
  const selo = H.seloDoPasso('receita', { receita: { embalagem: { nome: 'Forminha' } } }, pilha, 0);
  assert.equal(selo.texto, `Preço agora ${H.fmtReais2(0.68)}, só com os ingredientes e a embalagem`);
  // C14b (tour 9): sem embalagem, não fala de embalagem.
  assert.equal(H.seloDoPasso('receita', { receita: { embalagem: null } }, pilha, 0).texto, `Preço agora ${H.fmtReais2(0.68)}, só com os ingredientes`);
  assert.equal(selo.sinal, 1);
  // Com preço antes, segue o "+R$ X com ...".
  assert.match(H.seloDoPasso('perdas', {}, pilha, 0.5).texto, /\(\+R\$\s0,18 com as perdas\)$/);
});

test('A03: pouco conteúdo abaixo da dobra não mostra a dica por cima do cartão', () => {
  assert.equal(H.deveMostrarDicaRolagem({ alto: 1000, conteudo: 1080, y: 0 }), false);
  assert.equal(H.deveMostrarDicaRolagem({ alto: 1000, conteudo: 1000 + H.DICA_ROLAGEM_MIN_PX + 1, y: 0 }), true);
});
