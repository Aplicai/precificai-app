import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { aceitarDigitacaoDinheiro } from '../src/utils/calculations.js';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('campo de R$ não aceita duas vírgulas nem 3 casas (digitar por cima de 18,98 não grava 18,9818)', () => {
  assert.equal(aceitarDigitacaoDinheiro('18,98', '18,981'), '18,98');
  assert.equal(aceitarDigitacaoDinheiro('18,98', '18,9818,98'), '18,98');
  assert.equal(aceitarDigitacaoDinheiro('18,9', '18,98'), '18,98');
  assert.equal(aceitarDigitacaoDinheiro('', '1'), '1');
  assert.equal(aceitarDigitacaoDinheiro('1', '1,'), '1,');
  assert.equal(aceitarDigitacaoDinheiro('1.200', '1.200,5'), '1.200,5');
  assert.equal(aceitarDigitacaoDinheiro('18,98', '18,9'), '18,9');
  assert.equal(aceitarDigitacaoDinheiro('', 'R$ 2,50'), '2,50');
  assert.equal(aceitarDigitacaoDinheiro(null, '1,2,3'), '');
});

test('preço do produto, da embalagem e valor pago do ingrediente usam a trava', () => {
  assert.match(ler('src/screens/ProdutoFormScreen.js'), /aceitarDigitacaoDinheiro\(formRef\.current\?\.preco_venda, texto\)/);
  assert.match(ler('src/screens/EmbalagemFormScreen.js'), /aceitarDigitacaoDinheiro\(p\.preco_embalagem, v\)/);
  assert.match(ler('src/screens/MateriaPrimaFormScreen.js'), /aceitarDigitacaoDinheiro\(p\.valor_pago, v\)/);
});

test('sem lembretes prontos, o app não convida para notificações e o texto não cita tela escondida', async () => {
  const m = await import('../src/utils/pushConvite.js');
  assert.equal(m.NOTIFICACOES_PUSH_PRONTAS, false);
  assert.doesNotMatch(m.CONVITE_NOTIFICACOES.mensagem, /Configurações › Notificações/);
  assert.match(ler('src/hooks/usePushPermissions.js'), /if \(!NOTIFICACOES_PUSH_PRONTAS \|\| !isPushSupported\(\)/);
});

test('Simulador → Meta: o % do custo dos ingredientes inclui as perdas, como o valor da linha', () => {
  const t = ler('src/screens/SimuladorScreen.js');
  assert.match(t, /cmvPercComPerdas: safeNum\(metaCmvPercent \* \(1 \+ perdasPerc\)\)/);
  assert.match(t, /com perdas \(em média \{formatPercent\(metaResultado\.cmvPercComPerdas/);
});

test('lista de compras: 375,00000000006 g mostra 375 g (sem subir 1 g por erro de conta)', async () => {
  const { linhaDeCompraIngrediente } = await import('../src/utils/listaComprasFormat.js');
  assert.equal(linhaDeCompraIngrediente({ tipo: 'peso', totalBase: 375.00000000006, quantidadeLiquidaBase: 1000, valorPago: 10 }).displayQty, 375);
  assert.equal(linhaDeCompraIngrediente({ tipo: 'peso', totalBase: 375.4, quantidadeLiquidaBase: 1000, valorPago: 10 }).displayQty, 376);
  assert.equal(linhaDeCompraIngrediente({ tipo: 'peso', totalBase: 1500.0000000001, quantidadeLiquidaBase: 1000, valorPago: 10 }).displayQty, 1.5);
});
