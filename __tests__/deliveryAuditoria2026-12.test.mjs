/**
 * Auditoria 12/2026 — módulo Delivery (Hub + Preços do Delivery).
 *
 * 1. Campos de taxa do Hub: o onBlur lia `e.nativeEvent.text`, que no Android
 *    não vem → nunca salvava. Agora o campo guarda o texto e grava com o parser
 *    certo (percentual = parseDecimalBR, dinheiro = parseMoneyBR).
 * 2. Visão Geral × Preços do Delivery: mesma conta, mesmo número. A visão geral
 *    antiga do Hub (desligada e agora removida) contava o cupom duas vezes,
 *    deixava de fora taxa online/outras taxas e não descontava custos do mês
 *    nem imposto. Preços do Delivery usava o custo NO DELIVERY no lucro do
 *    balcão e mostrava outro "mesmo lucro" que a Visão Geral.
 * 3. Margem 0% é 0% (nada de 30% escondido).
 * 4. Combos em Preços do Delivery não gravam "combo-5" em produto_preco_delivery.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  calcPrecoMesmoLucroReais,
  calcPrecoMesmoLucroDoBalcao,
  calcLucroLiquidoBalcao,
  calcLucroDeliveryLiquido,
  calcSugestaoDeliveryCompleta,
  calcResultadoDelivery,
  isItemComboDelivery,
} from '../src/utils/deliveryPricing.js';
import { buildContextoFinanceiro } from '../src/utils/deliveryAdapter.js';
import { lerTaxaDigitada, textoDaTaxa, CAMPOS_TAXA_PLATAFORMA } from '../src/utils/deliveryTaxasPlataforma.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `esperado ${b}, obtido ${a}`);
const fonte = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

// Cenário: produto a R$ 25 no balcão, custo R$ 8 (R$ 9,20 no delivery com a
// caixa), iFood 12% + 3,2% pagamento online + 1% outras taxas, cupom R$ 2,
// frete subsidiado R$ 1. Custos do mês 20%, imposto 6%, custos por venda 9%.
const PLAT = { id: 1, plataforma: 'iFood', taxa_plataforma: 12, comissao_app: 3.2, outros_perc: 1, desconto_promocao: 2, embalagem_extra: 0, taxa_entrega: 1, ativo: 1 };
const CTX = { lucroPerc: 0.15, fixoPerc: 0.20, impostoPerc: 0.06, variavelPerc: 0.09, margemSegurancaPerc: 0 };
const PROD = { precoBalcao: 25, cmvBalcao: 8, cmvDelivery: 9.2 };

// ── 1. Campos de taxa ───────────────────────────────────────────────────
test('taxa: percentual com vírgula é lido como decimal ("12,5" = 12,5%)', () => {
  assert.deepEqual(lerTaxaDigitada('taxa_plataforma', '12,5'), { ok: true, valor: 12.5 });
  assert.deepEqual(lerTaxaDigitada('comissao_app', '3,2'), { ok: true, valor: 3.2 });
  assert.deepEqual(lerTaxaDigitada('taxa_plataforma', '12,5%'), { ok: true, valor: 12.5 });
  assert.deepEqual(lerTaxaDigitada('taxa_plataforma', '0'), { ok: true, valor: 0 });
});

test('taxa: dinheiro usa parseMoneyBR ("1.200" é mil e duzentos, "3,50" é 3,5)', () => {
  assert.deepEqual(lerTaxaDigitada('taxa_entrega', '3,50'), { ok: true, valor: 3.5 });
  assert.deepEqual(lerTaxaDigitada('desconto_promocao', '1.200'), { ok: true, valor: 1200 });
  assert.deepEqual(lerTaxaDigitada('desconto_promocao', 'R$ 2,00'), { ok: true, valor: 2 });
});

test('taxa: vazio vale 0 (comissão e unidades ficam em branco); negativo, texto e 100% ou mais são recusados', () => {
  assert.deepEqual(lerTaxaDigitada('comissao_app', ''), { ok: true, valor: 0 });
  // Auditoria 18/12: comissão vazia = não preenchida (nunca 0% silencioso).
  assert.deepEqual(lerTaxaDigitada('taxa_plataforma', ''), { ok: true, valor: null });
  assert.deepEqual(lerTaxaDigitada('itens_por_pedido', ''), { ok: true, valor: null });
  assert.deepEqual(lerTaxaDigitada('itens_por_pedido', '10'), { ok: true, valor: 10 });
  assert.equal(lerTaxaDigitada('itens_por_pedido', '0').ok, false);
  assert.deepEqual(lerTaxaDigitada('mensalidade', '150,00'), { ok: true, valor: 150 });
  assert.equal(lerTaxaDigitada('taxa_plataforma', '-1').ok, false);
  assert.equal(lerTaxaDigitada('taxa_entrega', 'abc').ok, false);
  assert.equal(lerTaxaDigitada('taxa_plataforma', '100').ok, false);
  assert.equal(lerTaxaDigitada('embalagem_extra', '1').ok, false); // fora da lista
});

test('taxa: texto mostrado mantém a vírgula e volta ao mesmo valor', () => {
  assert.equal(textoDaTaxa(12.5, 'taxa_plataforma'), '12,5');
  assert.equal(textoDaTaxa(12, 'taxa_plataforma'), '12');
  assert.equal(textoDaTaxa(3.5, 'taxa_entrega'), '3,50');
  assert.equal(textoDaTaxa(null, 'taxa_entrega'), '0');
  assert.equal(textoDaTaxa(null, 'taxa_plataforma'), '');
  for (const campo of Object.keys(CAMPOS_TAXA_PLATAFORMA)) {
    const unidades = CAMPOS_TAXA_PLATAFORMA[campo] === 'quantidade';
    for (const v of unidades ? [1, 2.5, 12.75, 27] : [0, 1, 2.5, 12.75, 27]) {
      assert.equal(lerTaxaDigitada(campo, textoDaTaxa(v, campo)).valor, v, `${campo} ${v}`);
    }
  }
});

test('Hub: campos de taxa não leem mais e.nativeEvent.text (Android não manda)', () => {
  const hub = fonte('src/screens/DeliveryHubScreen.js');
  assert.ok(!/nativeEvent\.text\)/.test(hub), 'ainda lê nativeEvent.text');
  // 4 taxas + unidades no pedido, mensalidade e unidades por mês (12/2026).
  assert.equal((hub.match(/<CampoTaxaPlataforma /g) || []).length, 7);
  assert.match(hub, /lerTaxaDigitada\(field, texto\)/);
  assert.match(hub, /onEndEditing=\{gravar\}/);
  // Android: fechar o teclado com o voltar não tira o foco → grava também com atraso e ao desmontar.
  assert.match(hub, /setTimeout\(\(\) => \{\n\s+if \(String\(textoRef\.current\)/);
});

// ── 2. Visão Geral × Preços do Delivery ─────────────────────────────────
// Réplica da conta da Visão Geral (SimuladorLoteScreen.linhasCalculadas).
function mesmoLucroVisaoGeral({ precoBalcao, cmvBalcao, cmvDelivery }, plat, contexto) {
  const lucroLiqBalcaoReais = precoBalcao > 0
    ? Math.max(0, precoBalcao - cmvBalcao - precoBalcao * (contexto.fixoPerc + contexto.variavelPerc))
    : 0;
  if (!(lucroLiqBalcaoReais > 0)) return null;
  // Bug 12/2026: contas do mês em R$ do balcão (precoBalcao), não % do preço do delivery.
  return calcPrecoMesmoLucroReais({ cmv: cmvDelivery, lucroAlvoReais: lucroLiqBalcaoReais, plat, contexto, precoBalcao }).preco;
}

test('mesmo lucro: Visão Geral, janela "Quanto cobro" e Preços do Delivery dão o MESMO preço (produto com embalagem de delivery)', () => {
  const vg = mesmoLucroVisaoGeral(PROD, PLAT, CTX);
  const unico = calcPrecoMesmoLucroDoBalcao({ ...PROD, plat: PLAT, contexto: CTX });
  close(unico.preco, vg);
  // lucro do balcão = 25 − 8 − 25 × 29% = 9,75 (custo do BALCÃO, sem a caixa)
  close(unico.lucroAlvo, 9.75);
  close(calcLucroLiquidoBalcao({ precoBalcao: 25, cmvBalcao: 8, contexto: CTX }), 9.75);
  // (9,20 + 25 × 20% + 9,75 + cupom 2 + frete 1) ÷ (1 − 6% − 16,2%) = R$ 34,64
  // (antes R$ 37,98: os 20% do mês eram % do preço do delivery)
  close(unico.preco, (9.2 + 5 + 9.75 + 3) / 0.778);
  // Antes Preços do Delivery usava o custo no delivery (9,20) no lucro do balcão → 8,55
  const antigo = calcPrecoMesmoLucroReais({ cmv: 9.2, lucroAlvoReais: 25 - 9.2 - 25 * 0.29, plat: PLAT, contexto: CTX, precoBalcao: 25 }).preco;
  assert.ok(unico.preco - antigo > 1.5, `antes ${antigo}, agora ${unico.preco}`);
});

test('mesmo lucro: o preço sugerido rende exatamente o lucro do balcão na coluna "Lucro" de Preços do Delivery (conta completa)', () => {
  const { preco, lucroAlvo } = calcPrecoMesmoLucroDoBalcao({ ...PROD, plat: PLAT, contexto: CTX });
  const r = calcLucroDeliveryLiquido({ precoVenda: preco, cmv: PROD.cmvDelivery, plat: PLAT, contexto: CTX, precoBalcao: PROD.precoBalcao });
  close(r.lucro, lucroAlvo);
  // nada de fora: custos do mês, imposto, comissão + online + outras, cupom e frete
  // custos do mês = o R$ que a unidade carrega no balcão (25 × 20% = 5), não 20% do preço do delivery
  close(r.valorFixos, 25 * 0.20);
  close(r.valorImposto, preco * 0.06);
  close(r.comissaoPerc, 0.162);
  close(r.cupomR, 2);
  close(r.freteR, 1);
});

test('sugerido pela margem do Financeiro: o lucro a esse preço é a margem pedida (mesma conta das duas telas)', () => {
  const s = calcSugestaoDeliveryCompleta({ cmv: PROD.cmvDelivery, plat: PLAT, contexto: CTX });
  const r = calcLucroDeliveryLiquido({ precoVenda: s.preco, cmv: PROD.cmvDelivery, plat: PLAT, contexto: CTX });
  close(r.margem, CTX.lucroPerc);
});

test('exemplo da auditoria: a visão geral antiga do Hub inflava a margem (cupom 2×, sem taxa online, sem custos do mês/imposto)', () => {
  const plat = { plataforma: 'iFood', taxa_plataforma: 12, comissao_app: 3.2, outros_perc: 0, desconto_promocao: 2, taxa_entrega: 0 };
  // Conta antiga (bloco removido): taxa online fora, desconto_promocao também em embalagem_extra.
  const antigo = calcResultadoDelivery({ precoVenda: 25, custoUnit: 8, plat: { taxa_plataforma: 12, desconto_promocao: 2, embalagem_extra: 2, taxa_entrega: 0 } });
  close(antigo.lucro, 10.48);
  const novo = calcLucroDeliveryLiquido({ precoVenda: 25, cmv: 8, plat, contexto: CTX });
  // 25 − 8 − 5,00 (mês) − 1,50 (imposto) − 3,80 (12% + 3,2%) − 2 (cupom) = 4,70
  close(novo.lucro, 4.7);
});

test('Hub: não sobrou conta antiga (calcResultadoDelivery / sugerirPrecoDelivery / margem fixa 30%)', () => {
  const hub = fonte('src/screens/DeliveryHubScreen.js');
  assert.ok(!/calcResultadoDelivery\(|sugerirPrecoDelivery\(/.test(hub));
  assert.ok(!/\|\|\s*30\b/.test(hub), 'margem 30% escondida');
  assert.ok(!/margemDesejada/.test(hub));
  // Tour v6 (item 10): dicaPrecoNaPlataforma chama calcPrecoMesmoLucroDoBalcao (e o mínimo no prejuízo).
  assert.match(hub, /(calcPrecoMesmoLucroDoBalcao|dicaPrecoNaPlataforma)\(\{/);
});

test('Preços do Delivery: "Sugerido" usa a conta única com o custo do balcão no lucro do balcão', () => {
  const src = fonte('src/screens/DeliveryPrecosScreen.js');
  assert.match(src, /calcPrecoMesmoLucroDoBalcao\(\{\s*precoBalcao,\s*cmvBalcao: safeNum\(item\?\.custoUnitario\)/);
});

// ── 3. Margem 0% ────────────────────────────────────────────────────────
test('margem de lucro 0% no Financeiro continua 0% (não vira 30% nem 15%)', () => {
  const ctx = buildContextoFinanceiro({
    cfgRows: [{ lucro_desejado: 0.2, lucro_desejado_delivery: 0 }],
    fixasRows: [], varsRows: [], fatRows: [],
    options: { usarLucroDelivery: true },
  });
  assert.equal(ctx.lucroPerc, 0);
  const contexto = { ...CTX, lucroPerc: 0 };
  const s = calcSugestaoDeliveryCompleta({ cmv: PROD.cmvDelivery, plat: PLAT, contexto });
  const r = calcLucroDeliveryLiquido({ precoVenda: s.preco, cmv: PROD.cmvDelivery, plat: PLAT, contexto });
  close(r.lucro, 0);
});

// ── 4. Combos em Preços do Delivery ─────────────────────────────────────
test('combo é reconhecido pelo tipo ou pelo id "combo-N"; produto não', () => {
  assert.equal(isItemComboDelivery({ id: 'combo-5', tipo: 'combo' }), true);
  assert.equal(isItemComboDelivery({ id: 'combo-5' }), true);
  assert.equal(isItemComboDelivery({ id: 5 }), false);
  assert.equal(isItemComboDelivery({ id: 12, tipo: 'produto' }), false);
  assert.equal(isItemComboDelivery(null), false);
});

test('Preços do Delivery: salvar recusa combo antes de tocar no banco e o botão some nos combos', () => {
  const src = fonte('src/screens/DeliveryPrecosScreen.js');
  const corpo = src.slice(src.indexOf('async function salvarPrecoDelivery'));
  const guarda = corpo.indexOf('isItemComboDelivery({ id: itemId })');
  const banco = corpo.indexOf('getDatabase()');
  assert.ok(guarda > 0 && guarda < banco, 'guarda de combo tem que vir antes do banco');
  assert.match(src, /!ehCombo && textoDigitado !== undefined/);
  assert.match(src, /Ajuste o preço do combo em Combos/);
});
