// Tour 13 (UX): dica do salário e rótulo único da parte "imposto e taxas".
import test from 'node:test';
import assert from 'node:assert/strict';
import { avisoValorSemVirgula } from '../src/utils/insumoFormHelpers.js';
import { aquiNaPergunta } from '../src/utils/cardapio.js';
import { readFileSync } from 'node:fs';

test('A14b: valor por mês sem vírgula → "Entendi R$ 2.500,00 por mês."', () => {
  assert.equal(avisoValorSemVirgula('2500', { porMes: true }), 'Entendi R$ 2.500,00 por mês.');
  assert.equal(avisoValorSemVirgula('2500'), 'Entendi R$ 2.500,00. Se foi R$ 25,00, escreva 25,00.');
  assert.equal(avisoValorSemVirgula('250', { porMes: true }), null);
});

test('C05b: "na casa" na pergunta da IA vira "aqui"', () => {
  assert.equal(aquiNaPergunta('Você faz o molho na casa ou compra pronto?'), 'Você faz o molho aqui ou compra pronto?');
  assert.equal(aquiNaPergunta('Você faz a massa em casa?'), 'Você faz a massa aqui?');
  assert.equal(aquiNaPergunta('Você faz o pão ou compra pronto?'), 'Você faz o pão ou compra pronto?');
});

test('H02: a mesma parte do preço tem um nome só', () => {
  const arquivos = ['src/utils/onboardingV2.js', 'src/screens/RelatorioSimplesScreen.js', 'src/screens/ProdutoFormScreen.js', 'src/screens/FinanceiroConfigScreen.js', 'src/screens/ExportPDFScreen.js'];
  for (const f of arquivos) {
    const s = readFileSync(f, 'utf8');
    // Tour v6 (061): o resumo do Financeiro usa rotuloTaxasDaVenda (onboardingV2),
    // que dá esse mesmo nome e, sem imposto em % (MEI: imposto é o DAS), diz
    // "Taxas da maquininha e Pix" para não parecer imposto contado duas vezes.
    assert.ok(s.includes('Imposto e taxas da venda') || s.includes('rotuloTaxasDaVenda('), f);
    assert.ok(!s.includes("'Taxas de cada venda'") && !s.includes("'Impostos e taxas'"), f);
  }
});

test('H19: PDF da ficha usa formatMargem (1 casa)', () => {
  const s = readFileSync('src/screens/ExportPDFScreen.js', 'utf8');
  assert.match(s, /function fmtPct\(v\) \{[\s\S]{0,200}formatMargem\(Number\(v\)\)/);
  assert.ok(!/toFixed\(2\)\.replace\('\.', ','\) \+ '%'/.test(s));
});
