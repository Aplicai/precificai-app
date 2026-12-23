/**
 * Testes — Tour v5, Delivery (comentários 274, 276, 280; 23/12/2026):
 * a Precí ensina a aba Plataformas e a Visão geral, os preços por plataforma
 * ficam numa lista curta no próprio cartão (sem botão + janela) e a remoção
 * de plataforma usa o ConfirmDeleteModal com as props certas.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (f) => readFileSync(new URL(`../src/screens/${f}`, import.meta.url), 'utf8');
const hub = ler('DeliveryHubScreen.js');
const lote = ler('SimuladorLoteScreen.js');
const precos = ler('DeliveryPrecosScreen.js');

/** Strings de um `export const NOME = [ ... ]` ou `= '...'` do arquivo. */
function falas(fonte, nome) {
  const m = fonte.match(new RegExp(`export const ${nome} = (\\[[\\s\\S]*?\\]|'[^']*')`));
  assert.ok(m, `${nome} não achado`);
  return [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]);
}

function vozDaPreci(linha) {
  assert.ok(linha.length <= 96, `longa demais: ${linha}`);
  assert.doesNotMatch(linha, /—|–|\bCMV\b|markup|margem/i, linha);
  assert.doesNotMatch(linha.replace(/R\$ ?[\d.,]+/g, ''), /[.!?]\s+\S/, `duas frases: ${linha}`);
}

test('274: a Precí ensina o delivery em 3 passos, na voz dela', () => {
  const passos = falas(hub, 'PASSOS_DELIVERY');
  assert.equal(passos.length, 3);
  passos.forEach(vozDaPreci);
  assert.match(hub, /<PreciDica\s+reacao="ensina"\s+titulo="O delivery em 3 passos"/);
  // a caixa cinza com "i" saiu
  assert.ok(!/styles\.infoCard/.test(hub));
  assert.ok(!/Coloque o iFood ou outro app de delivery/.test(hub));
});

test('280: a Visão geral tem a Precí explicando (sem "Como funciona" nem "?")', () => {
  [...falas(lote, 'VISAO_GERAL_FALA'), ...falas(lote, 'VISAO_GERAL_DETALHES')].forEach(vozDaPreci);
  assert.ok(!/InfoTooltip/.test(lote));
  assert.ok(!/>Como funciona</.test(lote));
  // dentro do Delivery, "Configurar plataformas" troca de aba (não abre a tela antiga)
  assert.match(hub, /<SimuladorLoteScreen embutido aoConfigurarPlataformas=\{\(\) => setActiveTab\('plataformas'\)\}/);
});

test('276: preços da plataforma numa lista curta no cartão, digitando em sequência', () => {
  assert.ok(!/Meus preços nesta plataforma/.test(hub), 'o botão + janela saiu');
  assert.ok(!/<Modal\b/.test(hub));
  assert.match(hub, /<PrecosNaPlataforma\s/);
  assert.match(hub, /returnKeyType=\{ultimo \? 'done' : 'next'\}/);
  assert.match(hub, /keyboardType="decimal-pad"/);
  assert.match(hub, /onBlur=\{\(\) => gravar\(p\.id\)\}/);
  // grava com o id da plataforma junto (não perde a última digitação ao fechar)
  assert.match(hub, /upsertPrecoDelivery\(db, \{ produtoId, plataformaId: platId/);
});

test('remover plataforma: ConfirmDeleteModal com onCancel e nome (antes onClose/itemName)', () => {
  assert.ok(!/itemName=/.test(hub));
  assert.match(hub, /<ConfirmDeleteModal[\s\S]*?onCancel=\{\(\) => setDeleteModal\(null\)\}/);
  assert.match(hub, /nome=\{deleteModal\?\.plataforma/);
});

test('Preços do Delivery: a caixa cinza virou a Precí', () => {
  falas(precos, 'EDU_DELIVERY').forEach(vozDaPreci);
  assert.ok(!/styles\.eduCard/.test(precos));
});
