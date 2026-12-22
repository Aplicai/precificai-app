/**
 * Abertura do app (22/12/2026): trilha desenhada do cache da conta.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { trilhaDoCache } = await import('../src/utils/trilhaCache.js');
const T = await import('../src/utils/trilha.js');

const DEZ22 = new Date(2026, 11, 22, 10);
const retrato = {
  produtos: [{ id: 1, nome: 'Brigadeiro', preco_venda: 3.27, temReceita: true }],
  fixas: [], variaveis: [], faturamento: [], config: { lucro_desejado: 0 },
  insumos: [{ id: 10, valor_pago: 20, preco_por_kg: 5, marca: '', updated_at: '2026-12-01T10:00:00Z' }],
  insumosDoPrimeiro: [10], preparos: 0, embalagens: 0, combos: 0, plataformas: 0,
  perfil: { nome_negocio: '', telefone: '' }, vendasMesFechado: 0,
};
// Formato gravado no aparelho (JSON): concluidas é array.
const cache = { u: 'ana', retrato, jornada: { concluidas: ['entrada'], dados: {} } };

test('cache da mesma conta: a mesma trilha que a leitura montaria', () => {
  const t = trilhaDoCache(cache, 'ana', DEZ22);
  assert.ok(t);
  const esperado = T.montarTrilha({ retrato, jornada: { concluidas: new Set(['entrada']), dados: {}, erro: false }, hoje: DEZ22 });
  assert.deepEqual(t.atual, esperado.atual);
  assert.equal(t.etapas.length, esperado.etapas.length);
});

test('passa pelo JSON (como sai do AsyncStorage)', () => {
  const t = trilhaDoCache(JSON.parse(JSON.stringify(cache)), 'ana', DEZ22);
  assert.ok(t && t.atual);
});

test('outra conta, sem conta, sem cache ou sem retrato → null', () => {
  assert.equal(trilhaDoCache(cache, 'bia', DEZ22), null);
  assert.equal(trilhaDoCache(cache, null, DEZ22), null);
  assert.equal(trilhaDoCache(null, 'ana', DEZ22), null);
  assert.equal(trilhaDoCache({ u: 'ana' }, 'ana', DEZ22), null);
  assert.equal(trilhaDoCache('lixo', 'ana', DEZ22), null);
});

test('retrato inútil (leitura com erro guardada) nunca vira trilha vazia', () => {
  assert.equal(trilhaDoCache({ u: 'ana', retrato: { produtos: null }, jornada: {} }, 'ana', DEZ22), null);
});
