/**
 * Botões de rolagem no web (tour v5, 278): quando aparecem e quanto andam.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estadoRolagem, proximoOffset, FOLGA_ROLAGEM } from '../src/utils/rolagemWeb.js';

test('lista que cabe na tela não mostra botões', () => {
  assert.equal(estadoRolagem({ altura: 600, conteudo: 500, offset: 0 }).transborda, false);
  assert.equal(estadoRolagem({ altura: 600, conteudo: 600 + FOLGA_ROLAGEM, offset: 0 }).transborda, false);
  assert.equal(estadoRolagem({ altura: 0, conteudo: 900, offset: 0 }).transborda, false, 'sem medida ainda');
  assert.equal(estadoRolagem({ altura: undefined, conteudo: NaN, offset: null }).transborda, false);
});

test('lista longa: no topo só desce, no meio os dois, no fim só sobe', () => {
  const topo = estadoRolagem({ altura: 600, conteudo: 2000, offset: 0 });
  assert.deepEqual([topo.transborda, topo.podeSubir, topo.podeDescer], [true, false, true]);
  const meio = estadoRolagem({ altura: 600, conteudo: 2000, offset: 700 });
  assert.deepEqual([meio.podeSubir, meio.podeDescer], [true, true]);
  const fim = estadoRolagem({ altura: 600, conteudo: 2000, offset: 1400 });
  assert.deepEqual([fim.podeSubir, fim.podeDescer], [true, false]);
  assert.equal(fim.maximo, 1400);
});

test('cada toque anda 85% da parte visível sem passar das pontas', () => {
  assert.equal(proximoOffset({ altura: 600, conteudo: 2000, offset: 0, direcao: 'descer' }), 510);
  assert.equal(proximoOffset({ altura: 600, conteudo: 2000, offset: 510, direcao: 'subir' }), 0);
  assert.equal(proximoOffset({ altura: 600, conteudo: 2000, offset: 1300, direcao: 'descer' }), 1400);
  assert.equal(proximoOffset({ altura: 600, conteudo: 2000, offset: 100, direcao: 'subir' }), 0);
  // Janela minúscula: anda pelo menos 40 px.
  assert.equal(proximoOffset({ altura: 20, conteudo: 2000, offset: 0, direcao: 'descer' }), 40);
});

test('componente só no web e com os ícones do app', () => {
  const c = readFileSync(new URL('../src/components/web/BotoesRolagem.js', import.meta.url), 'utf8');
  assert.match(c, /Platform\.OS !== 'web'/);
  assert.match(c, /from '\.\.\/Icon'/);
  assert.match(c, /scrollToOffset/);
  assert.match(c, /utils\/theme/);
});
