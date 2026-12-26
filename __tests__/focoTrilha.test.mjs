/**
 * Rodada UX 1.0.1 (Frente B): foco na trilha (escurece o resto da Home para
 * quem está começando) e a trilha crescendo no lugar ao abrir/fechar.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const T = await import('../src/utils/trilha.js');
const N = await import('../src/utils/cresceNoLugar.js');
const fonte = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('deveFocarTrilha: só com menos de 3 etapas concluídas e sem dispensar', () => {
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: false }), true);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 2, focoDispensado: false }), true);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 3, focoDispensado: false }), false);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 10, focoDispensado: false }), false);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: true }), false);
});

const DIA = 24 * 60 * 60 * 1000;
const AGORA = Date.parse('2026-12-24T12:00:00Z');

test('deveFocarTrilha: conta antiga com 30 produtos com preço não foca (revisão #1)', () => {
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: false, prodsComPreco: 30 }), false);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 1, focoDispensado: false, prodsComPreco: 30,
    contaCriadaEm: new Date(AGORA - 400 * DIA).toISOString(), agora: AGORA }), false);
});

test('deveFocarTrilha: conta nova com 0 ou 1 produto com preço foca', () => {
  const criada = new Date(AGORA - 2 * DIA).toISOString();
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: false, prodsComPreco: 0, contaCriadaEm: criada, agora: AGORA }), true);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 1, focoDispensado: false, prodsComPreco: 1, contaCriadaEm: criada, agora: AGORA }), true);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 1, focoDispensado: false, prodsComPreco: 2, contaCriadaEm: criada, agora: AGORA }), false);
});

test('deveFocarTrilha: conta com mais de 14 dias não foca, mesmo sem produtos', () => {
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: false, prodsComPreco: 0,
    contaCriadaEm: new Date(AGORA - 15 * DIA).toISOString(), agora: AGORA }), false);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: false, prodsComPreco: 0,
    contaCriadaEm: new Date(AGORA - 13 * DIA).toISOString(), agora: AGORA }), true);
});

test('deveFocarTrilha: dispensado não foca, mesmo conta nova', () => {
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: true, prodsComPreco: 0,
    contaCriadaEm: new Date(AGORA - DIA).toISOString(), agora: AGORA }), false);
});

test('deveFocarTrilha: data de criação desconhecida decide só pelos produtos', () => {
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: false, prodsComPreco: 0, contaCriadaEm: null }), true);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: false, prodsComPreco: 1, contaCriadaEm: 'lixo' }), true);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: 0, focoDispensado: false, prodsComPreco: 5, contaCriadaEm: undefined }), false);
});

test('HomeScreen passa produtos com preço e criação da conta ao foco, só com dados carregados', () => {
  const s = fonte('src/screens/HomeScreen.js');
  assert.match(s, /deveFocarTrilha\(\{[^}]*prodsComPreco/);
  assert.match(s, /contaCriadaEm: user\?\.created_at/);
});

test('deveFocarTrilha: entrada estranha não foca', () => {
  assert.equal(T.deveFocarTrilha({}), false);
  assert.equal(T.deveFocarTrilha(), false);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: NaN, focoDispensado: false }), false);
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: null, focoDispensado: false }), false);
});

test('etapasConcluidas conta as etapas feitas; trilha ausente → null (não foca)', () => {
  assert.equal(T.etapasConcluidas(null), null);
  assert.equal(T.etapasConcluidas({}), null);
  const trilha = { etapas: [{ estado: 'done' }, { estado: 'done' }, { estado: 'cur' }, { estado: 'lock' }, { estado: 'andamento' }] };
  assert.equal(T.etapasConcluidas(trilha), 2);
});

test('trilha de uma conta nova (só o 1º preço) foca; ciclo do mês não', () => {
  const nova = { etapas: [{ estado: 'done' }, { estado: 'cur' }, { estado: 'lock' }, { estado: 'lock' }], ciclo: false };
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: T.etapasConcluidas(nova), focoDispensado: false }), true);
  const toda = { etapas: Array.from({ length: 7 }, () => ({ estado: 'done' })), ciclo: true };
  assert.equal(T.deveFocarTrilha({ etapasConcluidas: T.etapasConcluidas(toda), focoDispensado: false }), false);
});

test('chave do foco dispensado é por conta', () => {
  assert.notEqual(T.chaveFocoDispensado('a'), T.chaveFocoDispensado('b'));
  assert.match(T.chaveFocoDispensado('a'), /a$/);
});

test('cresceNoLugar: anima da altura antiga para a nova em até 250 ms', () => {
  const p = N.planoDeAltura({ antes: 120, depois: 640, reduzir: false });
  assert.deepEqual(p, { de: 120, para: 640, duracao: 250 });
  const f = N.planoDeAltura({ antes: 640, depois: 120, reduzir: false });
  assert.equal(f.duracao <= 250, true);
});

test('cresceNoLugar: reduzir movimento, sem altura antiga ou sem mudança → sem animação', () => {
  assert.equal(N.planoDeAltura({ antes: 120, depois: 640, reduzir: true }), null);
  assert.equal(N.planoDeAltura({ antes: 0, depois: 640, reduzir: false }), null);
  assert.equal(N.planoDeAltura({ antes: 300, depois: 300.4, reduzir: false }), null);
  assert.equal(N.planoDeAltura({ antes: NaN, depois: 300, reduzir: false }), null);
  assert.equal(N.planoDeAltura({ antes: 100, depois: 0, reduzir: false }), null);
});

test('Trilha abre/fecha crescendo no lugar e respeita reduzir movimento', () => {
  const src = fonte('src/components/trilha/Trilha.js');
  assert.match(src, /CresceNoLugar/);
  assert.match(src, /useReduzirMovimento/);
});

test('Home: foco escurece o resto (0,35, sem toque) e explica como mostrar a tela inteira', () => {
  const src = fonte('src/screens/HomeScreen.js');
  assert.match(src, /deveFocarTrilha\(/);
  assert.match(src, /OPACIDADE_FORA_DO_FOCO\s*=\s*0\.35/);
  assert.match(src, /deixei o resto da tela apagado/);
  assert.match(src, /Mostrar a tela inteira/);
  // Erick 26/12: um link só (o "Ver tudo" de baixo e "Mostrar o app inteiro" saíram)
  assert.doesNotMatch(src, />Ver tudo</);
  assert.doesNotMatch(src, /Mostrar o app inteiro/);
  assert.match(src, /pointerEvents=\{focoAtivo \? 'none'/);
});

test('Skeleton fica parado com reduzir movimento', () => {
  const src = fonte('src/components/Skeleton.js');
  assert.match(src, /useReduzirMovimento/);
});
