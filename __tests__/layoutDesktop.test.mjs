import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  tamanhoPreci, PRECI_DESKTOP, ehRaizDaSidebar, mostrarVoltar, LARGURA_DESKTOP, larguraColunaTelaCheia,
} from '../src/utils/layoutDesktop.js';

test('tamanhoPreci: celular mantém o tamanho de sempre', () => {
  assert.equal(tamanhoPreci(56, false, 'faixa'), 56);
  assert.equal(tamanhoPreci(44, false), 44);
});

test('tamanhoPreci: no computador nunca menor que o mínimo do lugar', () => {
  assert.equal(tamanhoPreci(56, true, 'faixa'), PRECI_DESKTOP.faixa);
  assert.equal(tamanhoPreci(44, true, 'dica'), PRECI_DESKTOP.dica);
  assert.equal(tamanhoPreci(96, true, 'cima'), PRECI_DESKTOP.cima);
  assert.equal(tamanhoPreci(70, true, 'home'), PRECI_DESKTOP.home);
  // Pedido maior que o mínimo continua valendo.
  assert.equal(tamanhoPreci(140, true, 'dica'), 140);
  assert.ok(PRECI_DESKTOP.faixa >= 72 && PRECI_DESKTOP.faixa <= 80);
  assert.ok(PRECI_DESKTOP.home >= 110 && PRECI_DESKTOP.home <= 130);
});

test('ehRaizDaSidebar: páginas de topo da sidebar', () => {
  for (const t of ['DeliveryHub', 'MatrizBCG', 'AtualizarPrecos', 'Relatorios', 'ListaCompras', 'ExportPDF', 'Configuracoes', 'CombosScreen', 'DeliveryCombosScreen', 'HomeMain']) {
    assert.equal(ehRaizDaSidebar(t), true, t);
  }
  for (const t of ['ProdutoForm', 'DeliveryPrecos', 'Perfil', 'RelatorioInsumos', undefined, null, '']) {
    assert.equal(ehRaizDaSidebar(t), false, String(t));
  }
});

test('mostrarVoltar: raiz da sidebar sem seta, mesmo com stack embaixo', () => {
  assert.equal(mostrarVoltar({ nomeTela: 'AtualizarPrecos', podeVoltar: true }), false);
  assert.equal(mostrarVoltar({ nomeTela: 'Relatorios', temPai: true }), false);
  assert.equal(mostrarVoltar({ nomeTela: 'DeliveryCombosScreen', podeVoltar: true, temPai: true }), false);
});

test('mostrarVoltar: com returnTo (veio de outro lugar) mostra a seta', () => {
  assert.equal(mostrarVoltar({ nomeTela: 'AtualizarPrecos', returnTo: 'HomeMain' }), true);
});

test('mostrarVoltar: sub-telas continuam com seta', () => {
  assert.equal(mostrarVoltar({ nomeTela: 'ProdutoForm', podeVoltar: true }), true);
  assert.equal(mostrarVoltar({ nomeTela: 'DeliveryPrecos', temPai: true }), true);
  assert.equal(mostrarVoltar({ nomeTela: 'Perfil' }), false);
});

test('LARGURA_DESKTOP: um padrão por tipo de tela', () => {
  assert.ok(LARGURA_DESKTOP.formulario === 760);
  assert.ok(LARGURA_DESKTOP.coluna > LARGURA_DESKTOP.formulario);
  assert.ok(LARGURA_DESKTOP.lista > LARGURA_DESKTOP.coluna);
});

test('larguraColunaTelaCheia: celular e app nativo mantêm a coluna de sempre', () => {
  assert.equal(larguraColunaTelaCheia(520, { web: false, largura: 1400 }), 520);
  assert.equal(larguraColunaTelaCheia(520, { web: true, largura: 800 }), 520);
  assert.equal(larguraColunaTelaCheia(560), 560);
});

test('larguraColunaTelaCheia: no computador vai à largura de formulário', () => {
  assert.equal(larguraColunaTelaCheia(520, { web: true, largura: 1024 }), LARGURA_DESKTOP.formulario);
  assert.equal(larguraColunaTelaCheia(900, { web: true, largura: 1366 }), 900);
});
