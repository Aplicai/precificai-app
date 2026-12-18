/**
 * Auditoria das contas de delivery (18/12/2026) — números de referência do
 * relatório (scratchpad/delivery-audit/relatorio.md).
 *
 * Cenário MEI: contas do mês 61,05% (R$ 2.442,05 de R$ 4.000), maquininha
 * 2,1% só no balcão, perdas 5%, lucro 15%, imposto 0.
 *   Brigadeiro: custo R$ 0,6796, balcão R$ 3,27, lucro no balcão R$ 0,49.
 *   Beijinho:   custo R$ 0,55,   balcão R$ 2,66, lucro no balcão R$ 0,40.
 *   (Beijinho era R$ 2,65 com o centavo mais próximo; o preço sugerido agora é
 *   o teto no centavo, arredondarPrecoSugerido: exato 2,6508 → 2,66.)
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  calcPrecoMesmoLucroDoBalcao, calcPrecoMesmoLucroReais, calcLucroDeliveryLiquido,
  calcLucroLiquidoBalcao, calcSugestaoDeliveryCompleta, montarCanaisComparativo,
  simularPrecoNaPlataforma,
} from '../src/utils/deliveryPricing.js';
import {
  ehDescricaoImposto, extrairImpostoPercentual, extrairMaquininhaPercentual,
  custosPorUnidadeDaPlataforma, buildContextoFinanceiro,
} from '../src/utils/deliveryAdapter.js';
import {
  taxasPadraoDaPlataforma, comissaoPendente, avisoDaPlataforma, PLATAFORMAS_PADRAO, TAXAS_REFERENCIA_NOTA,
} from '../src/utils/deliveryPlataformasPadrao.js';

const FIXO = 2442.05 / 4000;
const CTX = { lucroPerc: 0.15, fixoPerc: FIXO, impostoPerc: 0, variavelPerc: 0.021, margemSegurancaPerc: 0.05 };
const BRIG = (395 * 18.99 + 40 * 50 + 15 * 56 + 80 * 36) / 1000 / 21 + 0.05;
const BEIJ = 0.55;
const r2 = (x) => Math.round(x * 100) / 100;
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);

const plat = (nome, extra = {}) => ({ id: nome, plataforma: nome, ...taxasPadraoDaPlataforma(nome), ativo: 1, ...extra });
const mesmo = (custo, balcao, p) => calcPrecoMesmoLucroDoBalcao({ precoBalcao: balcao, cmvBalcao: custo, plat: p, contexto: CTX }).preco;

// ── Balcão não muda ────────────────────────────────────────────────────
test('Brigadeiro de balcão continua R$ 3,27 com lucro de R$ 0,49', () => {
  assert.equal(r2(calcLucroLiquidoBalcao({ precoBalcao: 3.27, cmvBalcao: BRIG, contexto: CTX })), 0.49);
  assert.equal(r2(calcLucroLiquidoBalcao({ precoBalcao: 2.66, cmvBalcao: BEIJ, contexto: CTX })), 0.40);
});

// ── 1. Taxas de referência ─────────────────────────────────────────────
test('iFood Entrega (23% + 3,2%) → mesmo lucro: Brigadeiro R$ 4,34, Beijinho R$ 3,53', () => {
  const ifood = plat('iFood Entrega');
  assert.equal(ifood.taxa_plataforma, 23);
  assert.equal(ifood.comissao_app, 3.2);
  assert.equal(r2(mesmo(BRIG, 3.27, ifood)), 4.34);
  assert.equal(r2(mesmo(BEIJ, 2.66, ifood)), 3.53); // 3,52 com o balcão antigo 2,65
  // "iFood" puro é o Plano Entrega
  assert.equal(r2(mesmo(BRIG, 3.27, plat('iFood'))), 4.34);
});

test('iFood Básico (12% + 3,2%) → mesmo lucro: Brigadeiro R$ 3,78, Beijinho R$ 3,07', () => {
  const basico = plat('iFood Básico — você entrega');
  assert.equal(basico.taxa_plataforma, 12);
  assert.equal(r2(mesmo(BRIG, 3.27, basico)), 3.78);
  assert.equal(r2(mesmo(BEIJ, 2.66, basico)), 3.07); // 3,06 com o balcão antigo 2,65
  // casar pelo nome completo: "iFood Básico" não cai mais no iFood de 27%
  assert.equal(r2(mesmo(BRIG, 3.27, plat('iFood Básico'))), 3.78);
});

test('99Food: 8,9% com entrega da 99 (aviso do km) e 10,9% com entrega própria; Rappi 0%', () => {
  assert.equal(r2(mesmo(BRIG, 3.27, plat('99Food — entrega da 99'))), 3.64);
  assert.equal(r2(mesmo(BRIG, 3.27, plat('99Food — você entrega'))), 3.73);
  assert.match(avisoDaPlataforma('99Food'), /km/);
  const rappi = plat('Rappi');
  assert.equal(rappi.taxa_plataforma, 0);
  assert.equal(rappi.comissao_app, 3.2);
  assert.match(avisoDaPlataforma('Rappi'), /confira no seu contrato/i);
  assert.equal(r2(mesmo(BRIG, 3.27, rappi)), 3.31);
});

test('sem Uber Eats; nota de referência de dez/2026', () => {
  assert.ok(!PLATAFORMAS_PADRAO.some((p) => /uber/i.test(p.plataforma)));
  assert.equal(TAXAS_REFERENCIA_NOTA, 'Taxas de referência de dez/2026; confira no seu contrato.');
});

test('Keeta e plataforma desconhecida: comissão em branco bloqueia a conta (sem 0% silencioso)', () => {
  for (const nome of ['Keeta', 'Aiqfome', 'Minha Loja']) {
    const p = plat(nome);
    assert.equal(p.taxa_plataforma, null, nome);
    assert.equal(comissaoPendente(p), true, nome);
    assert.equal(mesmo(BRIG, 3.27, p), null, nome);
    const r = calcPrecoMesmoLucroReais({ cmv: BRIG, lucroAlvoReais: 0.49, plat: p, contexto: CTX, precoBalcao: 3.27 });
    assert.equal(r.inviavel, true);
    assert.match(r.validacao.mensagem, /Preencha a comissão/);
    const s = calcSugestaoDeliveryCompleta({ cmv: BRIG, plat: p, contexto: CTX, precoBalcao: 3.27 });
    assert.equal(s.validacao.ok, false);
    assert.equal(s.comissaoPendente, true);
  }
  // depois de digitar a comissão, calcula normalmente
  const keeta = plat('Keeta', { taxa_plataforma: 20, comissao_app: 3.2 });
  assert.equal(comissaoPendente(keeta), false);
  assert.equal(r2(mesmo(BRIG, 3.27, keeta)), 4.17);
});

// ── 2. Cupom e frete por pedido ────────────────────────────────────────
test('cupom de R$ 5 num pedido de 10 unidades = R$ 0,50 por unidade', () => {
  const p = plat('iFood Entrega', { desconto_promocao: 5, itens_por_pedido: 10 });
  const u = custosPorUnidadeDaPlataforma(p);
  close(u.cupomR, 0.5);
  assert.equal(u.itensPorPedido, 10);
  // mesmo preço que lançar R$ 0,50 num pedido de 1 unidade
  const a = mesmo(BRIG, 3.27, p);
  const b = mesmo(BRIG, 3.27, plat('iFood Entrega', { desconto_promocao: 0.5 }));
  close(a, b);
  // R$ 0,50 a mais no numerador: (0,50) ÷ (1 − 0,262) a mais que sem cupom
  close(a - mesmo(BRIG, 3.27, plat('iFood Entrega')), 0.5 / (1 - 0.262));
  // e o lucro nesse preço volta a ser o do balcão
  const l = calcLucroDeliveryLiquido({ precoVenda: a, cmv: BRIG, plat: p, contexto: CTX, precoBalcao: 3.27 });
  close(l.lucro, calcLucroLiquidoBalcao({ precoBalcao: 3.27, cmvBalcao: BRIG, contexto: CTX }));
  close(l.cupomR, 0.5);
});

test('frete por pedido também é dividido; sem o campo (dados antigos) vale 1 unidade', () => {
  const novo = custosPorUnidadeDaPlataforma({ taxa_entrega: 5, itens_por_pedido: 25 });
  close(novo.freteR, 0.2);
  for (const itens of [undefined, null, '', 0, -3, 'abc']) {
    const antigo = custosPorUnidadeDaPlataforma({ taxa_entrega: 5, desconto_promocao: 2, itens_por_pedido: itens });
    assert.equal(antigo.itensPorPedido, 1, String(itens));
    close(antigo.freteR, 5);
    close(antigo.cupomR, 2);
  }
  // Antes: R$ 5 de frete num brigadeiro → ~R$ 11,11; agora, pedido de 25 → R$ 4,61
  const umPorPedido = mesmo(BRIG, 3.27, plat('iFood Entrega', { taxa_entrega: 5 }));
  const caixa25 = mesmo(BRIG, 3.27, plat('iFood Entrega', { taxa_entrega: 5, itens_por_pedido: 25 }));
  assert.ok(umPorPedido > 11);
  assert.equal(r2(caixa25), 4.61);
});

// ── 3. Imposto ─────────────────────────────────────────────────────────
test('"das" preposição não é imposto; DAS sigla, Simples, imposto, ISS, ICMS são', () => {
  for (const d of ['Taxa das maquininhas', 'Comissão das vendedoras', 'TAXA DAS MAQUININHAS', 'Taxa da maquininha']) {
    assert.equal(ehDescricaoImposto(d), false, d);
  }
  for (const d of ['DAS', 'DAS MEI', 'Pagamento do DAS', 'Das do MEI', 'Simples Nacional', 'Imposto', 'ISS', 'ICMS', 'Impostos']) {
    assert.equal(ehDescricaoImposto(d), true, d);
  }
  assert.equal(extrairImpostoPercentual([{ descricao: 'Taxa das maquininhas', percentual: 0.021 }]), 0);
  close(extrairImpostoPercentual([
    { descricao: 'Taxa das maquininhas', percentual: 0.021 },
    { descricao: 'DAS Simples', percentual: 0.06 },
  ]), 0.06);
});

// ── 4. Mensalidade ─────────────────────────────────────────────────────
test('mensalidade ÷ unidades por mês entra no preço; sem as unidades fica fora e avisa', () => {
  const base = mesmo(BRIG, 3.27, plat('iFood Entrega'));
  const com = plat('iFood Entrega', { mensalidade: 150, unidades_mes: 600 });
  const u = custosPorUnidadeDaPlataforma(com);
  close(u.mensalidadeR, 0.25);
  assert.equal(u.mensalidadeSemUnidades, false);
  const preco = mesmo(BRIG, 3.27, com);
  close(preco - base, 0.25 / (1 - 0.262));
  assert.equal(r2(preco), 4.68);
  // lucro no preço = lucro do balcão (a mensalidade sai do lucro na conta inversa)
  const l = calcLucroDeliveryLiquido({ precoVenda: preco, cmv: BRIG, plat: com, contexto: CTX, precoBalcao: 3.27 });
  close(l.lucro, calcLucroLiquidoBalcao({ precoBalcao: 3.27, cmvBalcao: BRIG, contexto: CTX }));
  // meta de 15% também carrega a mensalidade
  const s0 = calcSugestaoDeliveryCompleta({ cmv: BRIG, plat: plat('iFood Entrega'), contexto: CTX, precoBalcao: 3.27 });
  const s1 = calcSugestaoDeliveryCompleta({ cmv: BRIG, plat: com, contexto: CTX, precoBalcao: 3.27 });
  assert.ok(s1.preco > s0.preco);
  // janela de simulação mostra a parte "mensalidade"
  const sim = simularPrecoNaPlataforma({ cmv: BRIG, precoBalcao: 3.27, plat: com, contexto: CTX, precoEscolhido: 5 });
  close(sim.partes.find((p) => p.chave === 'mensalidade').valor, 0.25);
  // sem unidades por mês: não entra e sinaliza
  const sem = plat('iFood Entrega', { mensalidade: 150 });
  assert.equal(custosPorUnidadeDaPlataforma(sem).mensalidadeSemUnidades, true);
  close(mesmo(BRIG, 3.27, sem), base);
});

// ── 5. Site Próprio / WhatsApp ─────────────────────────────────────────
test('Site Próprio / WhatsApp usa a maquininha do Financeiro: mesmo lucro = preço do balcão', () => {
  const vars = [{ descricao: 'Taxa da maquininha', percentual: 0.021 }, { descricao: 'Impostos', percentual: 0 }];
  close(extrairMaquininhaPercentual(vars), 0.021);
  const ctx = buildContextoFinanceiro({ cfgRows: [], fixasRows: [], varsRows: vars, fatRows: [] });
  close(ctx.maquininhaPerc, 0.021);
  const site = plat('Site Próprio / WhatsApp');
  const comMaq = { ...site, ...taxasPadraoDaPlataforma('Site Próprio / WhatsApp', { maquininhaPerc: 0.021 }) };
  assert.equal(comMaq.comissao_app, 2.1);
  // antes (0%): R$ 3,20, mais barato que o balcão
  assert.equal(r2(mesmo(BRIG, 3.27, site)), 3.20);
  close(mesmo(BRIG, 3.27, comMaq), 3.27, 1e-6);
});

// ── 7. Comparativo de Canais com a mesma conta ─────────────────────────
test('Comparativo de Canais = mesmo lucro do balcão, sem arredondar de R$ 0,50', () => {
  const ifood = plat('iFood Entrega');
  const { canais } = montarCanaisComparativo({
    item: { precoVenda: 3.27, custoUnitario: BRIG }, plataformas: [ifood], contexto: CTX,
  });
  close(canais[1].preco, mesmo(BRIG, 3.27, ifood));
  assert.equal(r2(canais[1].preco), 4.34); // antes R$ 4,50
  close(canais[1].lucro, canais[0].lucro);
  const basico = montarCanaisComparativo({
    item: { precoVenda: 3.27, custoUnitario: BRIG }, plataformas: [plat('iFood Básico')], contexto: CTX,
  }).canais[1];
  assert.equal(r2(basico.preco), 3.78); // antes R$ 4,00
});
