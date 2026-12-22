/**
 * Testes — itens da receita do produto empilhados no celular (nome cortado
 * "Chocolate em p…" com Qtd/Un/Custo/✕ na mesma linha).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  larguraNomeNaLinha, deveEmpilharItens, LARGURA_MIN_NOME, NOME_EMPILHADO,
} from '../src/utils/linhaItemReceita.js';

test('360dp: sobram ~32dp para o nome na tabela', () => {
  assert.equal(larguraNomeNaLinha(360), 32);
  assert.ok(larguraNomeNaLinha(360) < LARGURA_MIN_NOME);
  assert.equal(larguraNomeNaLinha(0), 0);
  assert.equal(larguraNomeNaLinha(100), 0);
});

test('celular comum empilha; tablet com fonte normal mantém a tabela', () => {
  assert.equal(deveEmpilharItens({ larguraTela: 360, fontScale: 1 }), true);
  assert.equal(deveEmpilharItens({ larguraTela: 412, fontScale: 1 }), true);
  assert.equal(deveEmpilharItens({ larguraTela: 768, fontScale: 1 }), false);
});

test('fonte do sistema acima de 100% empilha mesmo com espaço', () => {
  assert.equal(deveEmpilharItens({ larguraTela: 768, fontScale: 1.15 }), true);
  assert.equal(deveEmpilharItens({ larguraTela: 768, fontScale: 1 }), false);
});

test('computador nunca empilha', () => {
  assert.equal(deveEmpilharItens({ larguraTela: 360, fontScale: 1.3, isDesktop: true }), false);
  assert.equal(deveEmpilharItens({ larguraTela: 1280, fontScale: 1, isDesktop: true }), false);
});

test('limite exato: 120dp de nome não empilha, 119 empilha', () => {
  const base = 360 - larguraNomeNaLinha(360); // tudo que não é nome
  assert.equal(deveEmpilharItens({ larguraTela: base + LARGURA_MIN_NOME }), false);
  assert.equal(deveEmpilharItens({ larguraTela: base + LARGURA_MIN_NOME - 1 }), true);
});

test('nome empilhado: 3 linhas, quebra só entre palavras', () => {
  assert.equal(NOME_EMPILHADO.numberOfLines, 3);
  assert.equal(NOME_EMPILHADO.textBreakStrategy, 'simple');
  assert.equal(NOME_EMPILHADO.android_hyphenationFrequency, 'none');
});
