/**
 * Rodada 5 (H40): números da janela "Preço no iFood" (SimulacaoProdutoContent,
 * aberta pela Visão Geral do Delivery) com o Beijinho e o Brigadeiro de
 * referência. Cenário da Home/Entrada: contas do mês 2.442,05 / 4.000 = 61,05%,
 * maquininha 2,1% (só balcão), perdas 5%, lucro 15%, MEI (sem imposto sobre a
 * venda); iFood 27% de comissão + 3,2% de pagamento online.
 *
 * Contas (fixo em R$ do balcão, deliveryPricing.js):
 *   lucro balcão  = preço − custo × 1,05 − preço × (61,05% + 2,1%)
 *   mesmo lucro   = (custo × 1,05 + 61,05% × preço balcão + lucro balcão) ÷ (1 − 30,2%)
 *   sugerido (15%) = (custo × 1,05 + 61,05% × preço balcão) ÷ (1 − 15% − 30,2%)
 *
 * Rodar: node --import ./__tests__/loader.mjs --test __tests__/deliverySimulacaoJanela.test.mjs
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { simularPrecoNaPlataforma, calcPrecoMesmoLucroDoBalcao } from '../src/utils/deliveryPricing.js';
import { calcularPrecoBalcao } from '../src/utils/precificacao.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `esperado ${b}, obtido ${a}`);
const r2 = (v) => Math.round(v * 100) / 100;

const FIXO = 2442.05 / 4000;
const CTX = { lucroPerc: 0.15, fixoPerc: FIXO, impostoPerc: 0, variavelPerc: 0.021, margemSegurancaPerc: 0.05 };
const IFOOD = { id: 1, plataforma: 'iFood', taxa_plataforma: 27, comissao_app: 3.2, outros_perc: 0, desconto_promocao: 0, embalagem_extra: 0, taxa_entrega: 0, ativo: 1 };

const BEIJINHO_CUSTO = 0.55;
const BRIGADEIRO_CUSTO = (395 * 18.99 + 40 * 50 + 15 * 56 + 80 * 36) / 1000 / 21 + 0.05;

const somaPartes = (s) => s.partes.reduce((a, p) => a + p.valor, 0);

test('Brigadeiro de referência: balcão R$ 3,27 com lucro R$ 0,49 (não muda)', () => {
  const b = calcularPrecoBalcao({ cmv: BRIGADEIRO_CUSTO, lucroPerc: 0.15, fixoPerc: FIXO, variavelPerc: 0.021, margemSegurancaPerc: 0.05 });
  assert.equal(r2(b.preco), 3.27);
  const s = simularPrecoNaPlataforma({ cmv: BRIGADEIRO_CUSTO, precoBalcao: 3.27, plat: IFOOD, contexto: CTX });
  assert.equal(r2(s.lucroBalcao), 0.49);
});

test('Beijinho R$ 2,65 no iFood: lucro direto 0,40; mesmo lucro 3,72; sugerido (15%) 4,01 com lucro 0,60', () => {
  const s = simularPrecoNaPlataforma({ cmv: BEIJINHO_CUSTO, precoBalcao: 2.65, plat: IFOOD, contexto: CTX });
  assert.equal(r2(s.lucroBalcao), 0.40);
  assert.equal(r2(s.mesmoLucro.preco), 3.72);
  close(s.mesmoLucro.preco, (0.55 * 1.05 + FIXO * 2.65 + s.lucroBalcao) / (1 - 0.302));
  close(s.sugerido.preco, (0.55 * 1.05 + FIXO * 2.65) / (1 - 0.15 - 0.302));
  assert.equal(r2(s.sugerido.preco), 4.01);

  // Vendendo ao "mesmo lucro", a janela mostra o mesmo lucro do balcão.
  const noMesmo = simularPrecoNaPlataforma({ cmv: BEIJINHO_CUSTO, precoBalcao: 2.65, plat: IFOOD, contexto: CTX, precoEscolhido: s.mesmoLucro.preco });
  close(noMesmo.resultado.lucro, s.lucroBalcao);
  // E as partes da conta fecham: preço − partes = lucro.
  close(noMesmo.mesmoLucro.preco - somaPartes(noMesmo), noMesmo.resultado.lucro);

  // No sugerido, sobra 15% do preço.
  const noSug = simularPrecoNaPlataforma({ cmv: BEIJINHO_CUSTO, precoBalcao: 2.65, plat: IFOOD, contexto: CTX, precoEscolhido: s.sugerido.preco });
  close(noSug.resultado.margem, 0.15);
  assert.equal(r2(noSug.resultado.lucro), 0.60);
});

test('Brigadeiro R$ 3,27 no iFood: mesmo lucro 4,59; sugerido (15%) 4,95 com lucro 0,74', () => {
  const s = simularPrecoNaPlataforma({ cmv: BRIGADEIRO_CUSTO, precoBalcao: 3.27, plat: IFOOD, contexto: CTX });
  assert.equal(r2(s.mesmoLucro.preco), 4.59);
  close(s.mesmoLucro.preco, (BRIGADEIRO_CUSTO * 1.05 + FIXO * 3.27 + s.lucroBalcao) / (1 - 0.302));
  close(s.sugerido.preco, (BRIGADEIRO_CUSTO * 1.05 + FIXO * 3.27) / (1 - 0.15 - 0.302));
  assert.equal(r2(s.sugerido.preco), 4.95);
  const noSug = simularPrecoNaPlataforma({ cmv: BRIGADEIRO_CUSTO, precoBalcao: 3.27, plat: IFOOD, contexto: CTX, precoEscolhido: s.sugerido.preco });
  assert.equal(r2(noSug.resultado.lucro), 0.74);
  close(noSug.resultado.margem, 0.15);

  // Preço digitado R$ 4,59: lucro ≈ o do balcão (0,49); partes fecham.
  const d = simularPrecoNaPlataforma({ cmv: BRIGADEIRO_CUSTO, precoBalcao: 3.27, plat: IFOOD, contexto: CTX, precoEscolhido: 4.59 });
  assert.equal(r2(d.resultado.lucro), 0.49);
  close(4.59 - somaPartes(d), d.resultado.lucro);
  const chaves = d.partes.map((p) => p.chave);
  assert.deepEqual(chaves, ['custo', 'perdas', 'contas', 'comissao', 'online']);
  // Contas do mês = o mesmo R$ que a unidade carrega vendendo direto.
  close(d.partes.find((p) => p.chave === 'contas').valor, FIXO * 3.27);
  close(d.partes.find((p) => p.chave === 'comissao').valor, 4.59 * 0.27);
  close(d.partes.find((p) => p.chave === 'online').valor, 4.59 * 0.032);

  // Cobrando o mesmo preço do balcão no iFood, dá prejuízo.
  const igual = simularPrecoNaPlataforma({ cmv: BRIGADEIRO_CUSTO, precoBalcao: 3.27, plat: IFOOD, contexto: CTX, precoEscolhido: 3.27 });
  assert.ok(igual.resultado.lucro < 0);
});

test('janela e Visão Geral dão o mesmo "mesmo lucro" (conta única)', () => {
  for (const [custo, balcao] of [[BEIJINHO_CUSTO, 2.65], [BRIGADEIRO_CUSTO, 3.27]]) {
    const s = simularPrecoNaPlataforma({ cmv: custo, precoBalcao: balcao, plat: IFOOD, contexto: CTX });
    const m = calcPrecoMesmoLucroDoBalcao({ precoBalcao: balcao, cmvBalcao: custo, plat: IFOOD, contexto: CTX });
    close(s.mesmoLucro.preco, m.preco);
  }
});

test('embalagem de entrega entra no custo do delivery, não no lucro do balcão', () => {
  const sem = simularPrecoNaPlataforma({ cmv: BEIJINHO_CUSTO, precoBalcao: 2.65, plat: IFOOD, contexto: CTX });
  const com = simularPrecoNaPlataforma({ cmv: BEIJINHO_CUSTO, cmvDelivery: 0.85, precoBalcao: 2.65, plat: IFOOD, contexto: CTX });
  close(com.lucroBalcao, sem.lucroBalcao);
  close(com.mesmoLucro.preco - sem.mesmoLucro.preco, (0.30 * 1.05) / 0.698);
});

test('a janela (SimulacaoProdutoContent) usa simularPrecoNaPlataforma para carregar e para o preço digitado', () => {
  const sim = readFileSync(new URL('../src/screens/SimulacaoProdutoScreen.js', import.meta.url), 'utf8');
  const chamadas = sim.match(/simularPrecoNaPlataforma\(\{/g) || [];
  assert.ok(chamadas.length >= 2, 'carregar() e o render usam a mesma conta');
  assert.match(sim, /simularPrecoNaPlataforma\(\{[^}]*precoEscolhido: numEscolhido/);
  const lote = readFileSync(new URL('../src/screens/SimuladorLoteScreen.js', import.meta.url), 'utf8');
  assert.match(lote, /calcPrecoMesmoLucroReais\(\{[^}]*precoBalcao: prod\.precoVendaBalcao/);
});
