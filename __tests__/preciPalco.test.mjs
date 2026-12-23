/**
 * Tour desktop v6 (23/12/2026): uma Precí por vez (palco), reação que cabe no
 * tamanho, "clique" no computador, cor única de categoria e o aviso de
 * prejuízo ao abrir o produto.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  abrirJanela, fecharJanela, janelaNoTopo, temJanela, ouvirPalco, preciVisivel, _zerarPalco,
} from '../src/components/preci/palco.js';
import {
  reacaoNoTamanho, SO_ROSTO, COM_PLACA, ROSTO_PARECIDO, TAMANHO_PLACA_LEGIVEL, TAMANHO_OBJETO_LEGIVEL,
} from '../src/components/preci/reacoes.js';
import { REACOES } from '../src/components/preci/reacoesSvg.js';
import { trocarToquePorClique, usaClique, verboDoAparelho } from '../src/utils/verboToque.js';
import { corDaCategoria, COR_SEM_CATEGORIA, COR_COMBOS, PALETA_CATEGORIAS } from '../src/utils/corCategoria.js';
import { falaFormProduto } from '../src/components/preci/formularios.js';

beforeEach(() => _zerarPalco());

test('palco: sem janela, a Precí da página aparece (se a tela estiver em foco)', () => {
  assert.equal(temJanela(), false);
  assert.equal(preciVisivel({ modo: 'pagina' }), true);
  assert.equal(preciVisivel({ modo: 'pagina', focada: false }), false);
  assert.equal(preciVisivel({ modo: 'livre', focada: false }), true);
});

test('palco: janela aberta esconde a da página; só a janela de cima mostra a Precí', () => {
  const lista = abrirJanela(); // ex.: formulário em modal
  assert.equal(preciVisivel({ modo: 'pagina' }), false);
  assert.equal(preciVisivel({ modo: 'janela', id: lista }), true);
  const ajuda = abrirJanela(); // "?" ou diálogo de excluir por cima
  assert.equal(janelaNoTopo(), ajuda);
  assert.equal(preciVisivel({ modo: 'janela', id: lista }), false);
  assert.equal(preciVisivel({ modo: 'janela', id: ajuda }), true);
  fecharJanela(ajuda);
  assert.equal(preciVisivel({ modo: 'janela', id: lista }), true);
  fecharJanela(lista);
  assert.equal(preciVisivel({ modo: 'pagina' }), true);
  // Fechar duas vezes ou id desconhecido não quebra.
  fecharJanela(lista);
  fecharJanela(999);
  assert.equal(janelaNoTopo(), null);
});

test('palco: fechar a de baixo primeiro mantém a de cima', () => {
  const a = abrirJanela();
  const b = abrirJanela();
  fecharJanela(a);
  assert.equal(janelaNoTopo(), b);
  assert.equal(preciVisivel({ modo: 'janela', id: b }), true);
  assert.equal(preciVisivel({ modo: 'janela', id: null }), false);
});

test('palco: avisa quem ouve e para de avisar ao sair', () => {
  let n = 0;
  const parar = ouvirPalco(() => { n += 1; });
  const a = abrirJanela();
  fecharJanela(a);
  assert.equal(n, 2);
  parar();
  abrirJanela();
  assert.equal(n, 2);
});

test('reação no tamanho: plaquinha só grande, objeto só a partir de 72 px', () => {
  for (const k of COM_PLACA) {
    assert.equal(reacaoNoTamanho(k, TAMANHO_PLACA_LEGIVEL), k);
    const pequena = reacaoNoTamanho(k, 76);
    assert.notEqual(pequena, k, k);
    assert.ok(SO_ROSTO.has(pequena), `${k} → ${pequena}`);
  }
  assert.equal(reacaoNoTamanho('feira', TAMANHO_OBJETO_LEGIVEL), 'feira');
  assert.ok(SO_ROSTO.has(reacaoNoTamanho('feira', 48)));
  assert.equal(reacaoNoTamanho('trofeu', 44), 'uau');
  // Só rosto: igual em qualquer tamanho.
  assert.equal(reacaoNoTamanho('preocupa', 32), 'preocupa');
  assert.equal(reacaoNoTamanho('nao-existe', 120), 'dica');
  // Toda troca vai para uma reação que existe e só tem rosto.
  for (const v of Object.values(ROSTO_PARECIDO)) assert.ok(REACOES.includes(v) && SO_ROSTO.has(v), v);
  for (const k of REACOES) {
    const r = reacaoNoTamanho(k, 40);
    assert.ok(REACOES.includes(r), `${k} → ${r}`);
    assert.ok(!COM_PLACA.has(r), `${k} pequena ainda com placa`);
  }
});

test('toque → clique: palavra inteira, mantém maiúsculas', () => {
  assert.equal(trocarToquePorClique('Toque no preço'), 'Clique no preço');
  assert.equal(trocarToquePorClique('é só tocar nele'), 'é só clicar nele');
  assert.equal(trocarToquePorClique('OU TOQUE NUM EXEMPLO'), 'OU CLIQUE NUM EXEMPLO');
  assert.equal(trocarToquePorClique('toque na parada amarela que eu vou junto'), 'clique na parada amarela que eu vou junto');
  assert.equal(trocarToquePorClique('Continue tocando nos que você usa.'), 'Continue clicando nos que você usa.');
  assert.equal(trocarToquePorClique('Os ingredientes que você tocar aparecem aqui.'), 'Os ingredientes que você clicar aparecem aqui.');
  // Não mexe em palavras que só contêm "toque".
  assert.equal(trocarToquePorClique('Controle de estoque e retoque'), 'Controle de estoque e retoque');
  assert.equal(trocarToquePorClique(''), '');
  assert.equal(trocarToquePorClique(null), null);
});

test('toque → clique: só no computador (web com mouse ou sem toque)', () => {
  assert.equal(usaClique({ web: false }), false);
  assert.equal(usaClique({ web: true, ponteiroFino: true, temToque: true, largura: 800 }), true);
  assert.equal(usaClique({ web: true, ponteiroFino: false, temToque: true, largura: 1366 }), false); // tablet
  assert.equal(usaClique({ web: true, ponteiroFino: false, temToque: false, largura: 800 }), true);
  assert.equal(usaClique({ web: true, ponteiroFino: null, temToque: true, largura: 1366 }), true);
  assert.equal(usaClique({ web: true, ponteiroFino: null, temToque: true, largura: 390 }), false);
  assert.equal(verboDoAparelho('Toque no app', { web: false }), 'Toque no app');
  assert.equal(verboDoAparelho('Toque no app', { web: true, ponteiroFino: true }), 'Clique no app');
  // Sem navegador (Node, nativo): continua "toque".
  assert.equal(verboDoAparelho('Toque no app'), 'Toque no app');
});

test('cor da categoria: mesma em todas as telas, pelo nome', () => {
  assert.equal(corDaCategoria('Doces'), corDaCategoria('doces'));
  assert.equal(corDaCategoria('Laticínios'), corDaCategoria('laticinios '));
  assert.ok(PALETA_CATEGORIAS.includes(corDaCategoria('Bolos')));
  assert.equal(corDaCategoria('Sem categoria'), COR_SEM_CATEGORIA);
  assert.equal(corDaCategoria(null), COR_SEM_CATEGORIA);
  assert.equal(corDaCategoria(''), COR_SEM_CATEGORIA);
  assert.equal(corDaCategoria('Combos'), COR_COMBOS);
});

test('produto no prejuízo: a Precí avisa com "fraco" e palavras simples', () => {
  const f = falaFormProduto({ editando: true, prejuizo: true });
  assert.equal(f.reacao, 'prejuizo');
  assert.equal(f.tom, 'alerta');
  assert.match(f.texto, /tira dinheiro do seu bolso/);
  assert.ok(f.texto.length <= 96, f.texto);
  assert.doesNotMatch(f.texto, /[.!?] \S|—|margem|CMV|markup/i);
  // Sem prejuízo, a fala de sempre; faltando o nome, o aviso vem primeiro.
  assert.notEqual(falaFormProduto({ editando: true }).reacao, 'prejuizo');
  assert.match(falaFormProduto({ editando: true, prejuizo: true, faltas: ['o nome'] }).texto, /o nome/);
});
