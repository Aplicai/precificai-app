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

test('Home: foco escurece o resto (0,35, sem toque) e tem "Ver tudo"', () => {
  const src = fonte('src/screens/HomeScreen.js');
  assert.match(src, /deveFocarTrilha\(/);
  assert.match(src, /OPACIDADE_FORA_DO_FOCO\s*=\s*0\.35/);
  assert.match(src, /Ver tudo/);
  assert.match(src, /pointerEvents=\{focoAtivo \? 'none'/);
});

test('Skeleton fica parado com reduzir movimento', () => {
  const src = fonte('src/components/Skeleton.js');
  assert.match(src, /useReduzirMovimento/);
});
