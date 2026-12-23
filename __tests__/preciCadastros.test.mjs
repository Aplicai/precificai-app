/**
 * Testes — a Precí nas telas de cadastro (Tour v5, 23/12/2026): reação de
 * cada tela vazia (src/components/preci/vazio.js) e falas dos formulários
 * (src/components/preci/formularios.js), na voz dela.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REACOES } from '../src/components/preci/reacoesSvg.js';
import { REACAO_DO_VAZIO, reacaoDoVazio } from '../src/components/preci/vazio.js';
import {
  juntarFaltas, falaFormReceitaBase, falaFormIngrediente, falaFormEmbalagem, falaFormCombo,
  falaFormProduto, falaSugestaoPreco, falaImportarNota, FALA_NOTA_ERRO,
} from '../src/components/preci/formularios.js';
import { TELAS_VAZIAS, FALAS } from '../src/data/preciFalas.js';

function vozOk(t, onde) {
  assert.equal(typeof t, 'string', onde);
  assert.ok(t.length <= 96, `${onde}: longa demais (${t.length}): ${t}`);
  assert.doesNotMatch(t, /—|–|\bCMV\b|markup|margem/i, `${onde}: ${t}`);
  // Nunca duas frases curtas separadas por ponto ("cara de ChatGPT").
  assert.doesNotMatch(t.replace(/R\$ ?[\d.,]+/g, '').replace(/\d+[.,]\d+/g, ''), /[.!?]\s+\S/, `${onde}: duas frases: ${t}`);
}

test('toda tela vazia tem uma reação que existe (e não mais a mesma em todas)', () => {
  for (const tela of TELAS_VAZIAS) {
    assert.ok(REACAO_DO_VAZIO[tela], `falta reação para ${tela}`);
    assert.ok(REACOES.includes(reacaoDoVazio(tela)), `${tela} → ${reacaoDoVazio(tela)}`);
  }
  assert.equal(reacaoDoVazio('ingredientes'), 'feira');
  assert.equal(reacaoDoVazio('receitas'), 'cozinha');
  assert.equal(reacaoDoVazio('embalagens'), 'caixa');
  assert.equal(reacaoDoVazio('combos'), 'presente');
  assert.equal(reacaoDoVazio('busca'), 'ops');
  assert.ok(new Set(TELAS_VAZIAS.map(reacaoDoVazio)).size > 5);
});

test('busca sem resultado tem fala da Precí', () => {
  assert.ok(Array.isArray(FALAS['vazio.busca']) && FALAS['vazio.busca'].length >= 2);
  for (const t of FALAS['vazio.busca']) vozOk(t, 'vazio.busca');
});

test('juntarFaltas liga com vírgula e "e"', () => {
  assert.equal(juntarFaltas([]), '');
  assert.equal(juntarFaltas(['o nome', false]), 'o nome');
  assert.equal(juntarFaltas(['o nome', 'o preço']), 'o nome e o preço');
  assert.equal(juntarFaltas(['a', 'b', 'c']), 'a, b e c');
});

test('formulários: explica sem erro, avisa com atencao quando falta campo', () => {
  const casos = [
    [falaFormReceitaBase, { erros: { nome: true, rendimento_total: true } }, /o nome e quanto a receita rende/],
    [falaFormIngrediente, { faltas: ['quanto você pagou'] }, /quanto você pagou/],
    [falaFormEmbalagem, { faltas: ['o nome', 'o preço do pacote'] }, /o nome e o preço do pacote/],
    [falaFormCombo, { faltas: ['pelo menos um produto'] }, /pelo menos um produto/],
    [falaFormProduto, { faltas: ['o nome'] }, /o nome/],
  ];
  for (const [fn, comErro, re] of casos) {
    for (const editando of [false, true]) {
      const f = fn({ editando });
      vozOk(f.texto, `${fn.name} editando=${editando}`);
      assert.notEqual(f.reacao, 'atencao');
      assert.ok(REACOES.includes(f.reacao), f.reacao);
    }
    const a = fn(comErro);
    vozOk(a.texto, `${fn.name} aviso`);
    assert.equal(a.reacao, 'atencao');
    assert.match(a.texto, re);
  }
  // Receita base explica o que é (126).
  assert.match(falaFormReceitaBase().texto, /entra em vários produtos/);
  vozOk(falaFormProduto({ comIA: true }).texto, 'produto IA');
});

test('Sugerir preço: fala curta, preocupada quando o preço de hoje é bem menor', () => {
  const a = falaSugestaoPreco({ preco_sugerido: 1.99, preco_atual: 0.5, margem_resultante: 0.151, alertas: ['x'] });
  assert.equal(a.reacao, 'preocupa');
  assert.match(a.texto, /15% de lucro/);
  const b = falaSugestaoPreco({ preco_sugerido: 10, preco_atual: 9.5, margem_resultante: 0.2, alertas: [] });
  assert.equal(b.reacao, 'dica');
  const c = falaSugestaoPreco({ preco_sugerido: 10, margem_resultante: 0.2, alertas: ['algo'] });
  assert.equal(c.reacao, 'atencao');
  for (const f of [a, b, c, falaSugestaoPreco(null)]) vozOk(f.texto, 'sugestão');
});

test('Importar nota: câmera negada com a Precí; erro técnico sem ela', () => {
  const p = falaImportarNota('permissao');
  assert.equal(p.reacao, 'ops');
  assert.equal(p.erroComPreci, true);
  assert.match(p.texto, /configurações/);
  for (const k of ['rede', 'unauthorized', 'erro', null]) assert.equal(falaImportarNota(k).erroComPreci, false, String(k));
  for (const [k, t] of Object.entries(FALA_NOTA_ERRO)) vozOk(t, `nota.${k}`);
  vozOk(falaImportarNota(null).texto, 'nota');
});
