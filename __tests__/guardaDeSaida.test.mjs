import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registrarGuardaDeSaida, pedirSaida } from '../src/utils/guardaDeSaida.js';

// Web re-check v3 (04): a seta do WebHeader usa navigation.navigate, que não
// dispara beforeRemove — a ficha saía sem o "Confira o preço".

test('sem guarda registrada: não intercepta', () => {
  assert.equal(pedirSaida('rota-x', () => {}), false);
  assert.equal(pedirSaida(undefined, () => {}), false);
});

test('guarda que segura a saída recebe o prosseguir e intercepta', () => {
  let guardado = null;
  const sair = registrarGuardaDeSaida('k1', (prosseguir) => { guardado = prosseguir; return true; });
  let foi = false;
  assert.equal(pedirSaida('k1', () => { foi = true; }), true);
  assert.equal(foi, false);
  guardado();
  assert.equal(foi, true);
  sair();
  assert.equal(pedirSaida('k1', () => {}), false, 'desregistrou');
});

test('guarda que libera ou quebra não intercepta', () => {
  const a = registrarGuardaDeSaida('k2', () => false);
  assert.equal(pedirSaida('k2', () => {}), false);
  a();
  const b = registrarGuardaDeSaida('k3', () => { throw new Error('x'); });
  assert.equal(pedirSaida('k3', () => {}), false);
  b();
});

test('desregistrar uma guarda antiga não apaga a nova da mesma rota', () => {
  const velha = registrarGuardaDeSaida('k4', () => true);
  registrarGuardaDeSaida('k4', () => true);
  velha();
  assert.equal(pedirSaida('k4', () => {}), true);
});

test('fiação: WebHeader pergunta à guarda da rota atual; ficha registra a guarda do preço', () => {
  const h = readFileSync(new URL('../src/components/web/WebHeader.js', import.meta.url), 'utf8');
  assert.match(h, /pedirSaida\(currentStackRoute\?\.key, /);
  const f = readFileSync(new URL('../src/screens/ProdutoFormScreen.js', import.meta.url), 'utf8');
  assert.match(f, /registrarGuardaDeSaida\(route\.key, /);
  assert.match(f, /pendente\.prosseguir/);
});
