/**
 * Testes — src/utils/notaFiscal.js (importar nota fiscal, frente C).
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  interpretarItemNota, sugerirCorrespondencia, similaridadeNomes, variacaoPreco, textoVariacao,
  planoAtualizacaoInsumo, planoAtualizacaoEmbalagem, novoInsumoDoItem, novaEmbalagemDoItem,
  sugerirCategoria, LIMIAR_CORRESPONDENCIA,
} from '../src/utils/notaFiscal.js';

const MATERIAS = [
  { id: 1, nome: 'Leite condensado', unidade_medida: 'g' },
  { id: 2, nome: 'Leite', unidade_medida: 'L' },
  { id: 3, nome: 'Açúcar', unidade_medida: 'kg' },
  { id: 4, nome: 'Ovo', unidade_medida: 'un' },
  { id: 5, nome: 'Creme de leite', unidade_medida: 'g' },
  { id: 6, nome: 'Farinha de trigo', unidade_medida: 'kg' },
  { id: 8, nome: 'Chocolate meio amargo', unidade_medida: 'kg' },
];
const EMBALAGENS = [
  { id: 10, nome: 'Pote pet 250 ml', unidade_medida: 'Unidades' },
  { id: 11, nome: 'Forminha nº 5', unidade_medida: 'Unidades' },
];

test('leite condensado: marca sai, abreviação expande, 2 × 395 g = 790 g', () => {
  assert.deepEqual(interpretarItemNota('LEITE COND MOCA 395G', 2, 'UN', 14.98), {
    nomeLimpo: 'Leite condensado', qtdCompra: 790, unidadeCompra: 'g', valorPago: 14.98, tipoSugerido: 'ingrediente', naoAlimento: false,
  });
});

test('açúcar refinado 1 kg, com acento de volta', () => {
  const r = interpretarItemNota('ACUCAR REF UNIAO 1KG', 1, 'UN', 5.49);
  assert.equal(r.nomeLimpo, 'Açúcar refinado');
  assert.equal(r.qtdCompra, 1);
  assert.equal(r.unidadeCompra, 'kg');
});

test('óleo 900 ml e creme de leite 200 g', () => {
  const o = interpretarItemNota('OLEO SOJA LIZA 900ML', 1, 'UN', 7.9);
  assert.equal(o.nomeLimpo, 'Óleo de soja');
  assert.deepEqual([o.qtdCompra, o.unidadeCompra], [900, 'ml']);
  const c = interpretarItemNota('CREME LEITE NESTLE 200G', 3, 'UN', 9);
  assert.equal(c.nomeLimpo, 'Creme de leite');
  assert.deepEqual([c.qtdCompra, c.unidadeCompra], [600, 'g']);
});

test('ovos C/30 → 30 un; dúzia → 12 un', () => {
  const r = interpretarItemNota('OVOS BRANCOS C/30', 1, 'UN', 22);
  assert.deepEqual([r.nomeLimpo, r.qtdCompra, r.unidadeCompra, r.tipoSugerido], ['Ovos brancos', 30, 'un', 'ingrediente']);
  assert.equal(interpretarItemNota('OVOS VERMELHOS', 2, 'DZ', 20).qtdCompra, 24);
});

test('embalagens: pacote vira unidades, capacidade fica no nome', () => {
  const e = interpretarItemNota('EMB PET 250ML C/50', 1, 'PCT', 40);
  assert.deepEqual([e.tipoSugerido, e.qtdCompra, e.unidadeCompra], ['embalagem', 50, 'un']);
  assert.equal(e.nomeLimpo, 'Embalagem pet 250 ml');
  const f = interpretarItemNota('FORMINHA N5 C/100', 2, 'PCT', 12);
  assert.deepEqual([f.nomeLimpo, f.qtdCompra, f.tipoSugerido], ['Forminha nº 5', 200, 'embalagem']);
  assert.equal(interpretarItemNota('POTE 500ML C/TAMPA 25UN', 1, 'PCT', 30).qtdCompra, 25);
});

test('vendido a granel (uCom KG) usa a quantidade da nota; "CX 12 UN" não é embalagem', () => {
  const b = interpretarItemNota('BANANA PRATA', 1.235, 'KG', 7.4);
  assert.deepEqual([b.qtdCompra, b.unidadeCompra], [1.235, 'kg']);
  const cx = interpretarItemNota('CX 12 UN BOMBOM GAROTO', 1, 'CX', 15);
  assert.equal(cx.tipoSugerido, 'ingrediente');
  assert.equal(cx.qtdCompra, 12);
  assert.equal(cx.nomeLimpo, 'Bombom');
});

test('farinha T1 5 kg, multipack 6X1,5L, valor sem total vira 0', () => {
  const f = interpretarItemNota('FAR TRIG DONA BENTA T1 5KG', 1, 'UN', 25);
  assert.equal(f.nomeLimpo, 'Farinha de trigo tipo 1');
  assert.deepEqual([f.qtdCompra, f.unidadeCompra], [5, 'kg']);
  const a = interpretarItemNota('AGUA MIN 6X1,5L', 1, 'FD', 12);
  assert.deepEqual([a.nomeLimpo, a.qtdCompra, a.unidadeCompra], ['Água mineral', 9, 'L']);
  assert.equal(interpretarItemNota('OVOS', 1, 'UN', null).valorPago, 0);
});

test('correspondência: nome igual, qualificador e embalagem', () => {
  const lc = sugerirCorrespondencia(interpretarItemNota('LEITE COND MOCA 395G', 1, 'UN', 7.49), MATERIAS, EMBALAGENS);
  assert.deepEqual(lc.alvo, { tabela: 'materias_primas', id: 1, nome: 'Leite condensado' });
  assert.equal(lc.confianca, 1);
  const ovo = sugerirCorrespondencia(interpretarItemNota('OVOS BRANCOS C/30', 1, 'UN', 22), MATERIAS, EMBALAGENS);
  assert.equal(ovo.alvo.id, 4);
  assert.ok(ovo.confianca >= 0.9);
  const ac = sugerirCorrespondencia(interpretarItemNota('ACUCAR REF UNIAO 1KG', 1, 'UN', 5), MATERIAS, EMBALAGENS);
  assert.equal(ac.alvo.id, 3);
  const fo = sugerirCorrespondencia(interpretarItemNota('FORMINHA N5 C/100', 1, 'PCT', 6), MATERIAS, EMBALAGENS);
  assert.deepEqual(fo.alvo, { tabela: 'embalagens', id: 11, nome: 'Forminha nº 5' });
});

test('correspondência: abaixo do limiar sugere criar (leite condensado ≠ leite)', () => {
  assert.ok(similaridadeNomes('Leite condensado', 'Leite') < LIMIAR_CORRESPONDENCIA);
  assert.ok(similaridadeNomes('Leite condensado', 'Creme de leite') < LIMIAR_CORRESPONDENCIA);
  const r = sugerirCorrespondencia(interpretarItemNota('LEITE COND MOCA 395G', 1, 'UN', 7), [MATERIAS[1], MATERIAS[4]], []);
  assert.equal(r.alvo, null);
  const choc = sugerirCorrespondencia(interpretarItemNota('CHOC PO 50% 200G', 1, 'UN', 12), MATERIAS, EMBALAGENS);
  assert.equal(choc.alvo, null);
  assert.deepEqual(sugerirCorrespondencia(interpretarItemNota('BANANA PRATA', 1, 'KG', 5), [], []), { alvo: null, confianca: 0 });
});

test('abreviação no nome da conta ainda casa ("Leite cond.")', () => {
  const r = sugerirCorrespondencia(interpretarItemNota('LEITE COND MOCA 395G', 1, 'UN', 7), [{ id: 9, nome: 'Leite cond.', unidade_medida: 'g' }], []);
  assert.equal(r.alvo && r.alvo.id, 9);
});

test('variacaoPreco e texto', () => {
  assert.equal(variacaoPreco(6.99, 7.49), 7.15);
  assert.equal(textoVariacao(variacaoPreco(6.99, 7.49)), '+7%');
  assert.equal(textoVariacao(variacaoPreco(10, 9.7)), '-3%');
  assert.equal(variacaoPreco(0, 5), null);
  assert.equal(textoVariacao(null), '');
});

test('plano de atualização do ingrediente: mantém unidade e perda, compara no mesmo tamanho', () => {
  const item = interpretarItemNota('LEITE COND MOCA 395G', 2, 'UN', 14.98); // 790 g
  const row = { id: 1, unidade_medida: 'g', quantidade_bruta: 395, quantidade_liquida: 395, valor_pago: 6.99 };
  const p = planoAtualizacaoInsumo(item, row);
  assert.equal(p.ok, true);
  assert.deepEqual([p.valor_pago, p.quantidade_bruta, p.quantidade_liquida, p.unidade_medida], [14.98, 790, 790, 'g']);
  assert.equal(p.antigo, 6.99);
  assert.equal(p.novo, 7.49);
  assert.equal(textoVariacao(p.pct), '+7%');
  assert.ok(Math.abs(p.preco_por_kg - 18.962) < 0.01);

  // ingrediente em kg com 10% de perda
  const ac = planoAtualizacaoInsumo(interpretarItemNota('ACUCAR 1KG', 1, 'UN', 5), { unidade_medida: 'kg', quantidade_bruta: 5, quantidade_liquida: 4.5, valor_pago: 20 });
  assert.deepEqual([ac.quantidade_bruta, ac.quantidade_liquida, ac.novo], [1, 0.9, 25]);

  // g na nota, kg no app: converte
  const conv = planoAtualizacaoInsumo(item, { unidade_medida: 'kg', quantidade_bruta: 1, quantidade_liquida: 1, valor_pago: 18 });
  assert.equal(conv.quantidade_bruta, 0.79);

  // família diferente não dá
  assert.deepEqual(planoAtualizacaoInsumo(interpretarItemNota('OVOS C/30', 1, 'UN', 22), { unidade_medida: 'kg' }), { ok: false, motivo: 'unidade' });
});

test('plano da embalagem e itens novos', () => {
  const e = interpretarItemNota('EMB PET 250ML C/50', 1, 'PCT', 40);
  const p = planoAtualizacaoEmbalagem(e, { unidade_medida: 'Unidades', quantidade: 100, preco_embalagem: 70 });
  assert.deepEqual([p.ok, p.quantidade, p.preco_embalagem, p.preco_unitario, p.novo], [true, 50, 40, 0.8, 80]);
  assert.equal(planoAtualizacaoEmbalagem(e, { unidade_medida: 'Metros' }).ok, false);

  const n = novoInsumoDoItem(interpretarItemNota('OLEO SOJA LIZA 900ML', 1, 'UN', 7.9));
  assert.deepEqual([n.nome, n.unidade_medida, n.quantidade_bruta, n.valor_pago], ['Óleo de soja', 'mL', 900, 7.9]);
  assert.ok(Math.abs(n.preco_por_kg - 8.778) < 0.01);
  const ne = novaEmbalagemDoItem(e);
  assert.deepEqual([ne.quantidade, ne.unidade_medida, ne.preco_unitario], [50, 'Unidades', 0.8]);
});

test('categoria sugerida pelas categorias da conta', () => {
  const cats = [{ id: 1, nome: 'Laticínios' }, { id: 2, nome: 'Secos' }, { id: 3, nome: 'Chocolates' }];
  assert.equal(sugerirCategoria('Leite condensado', cats), 1);
  assert.equal(sugerirCategoria('Farinha de trigo', cats), 2);
  assert.equal(sugerirCategoria('Chocolate em pó', cats), 3);
  assert.equal(sugerirCategoria('Banana prata', cats), null);
  assert.equal(sugerirCategoria('Leite', []), null);
});

test('mesmo destino duas vezes: soma quantidade (g + kg) e valor numa compra só', async () => {
  const { agruparLinhasNota, somarItensNota } = await import('../src/utils/notaFiscal.js');
  const alvo = { tabela: 'materias_primas', id: 1, nome: 'Leite condensado' };
  const l1 = { key: 'a', it: interpretarItemNota('LEITE COND MOCA 395G', 2, 'UN', 14.98), acao: { tipo: 'atualizar', alvo } };
  const l2 = { key: 'b', it: interpretarItemNota('LEITE COND ITALAC 1KG', 1, 'UN', 17.02), acao: { tipo: 'atualizar', alvo } };
  const l3 = { key: 'c', it: interpretarItemNota('EMB PET 250ML C/50', 1, 'PCT', 40), acao: { tipo: 'criar_embalagem' } };
  const l4 = { key: 'd', it: interpretarItemNota('EMB PET 250ML C/50', 2, 'PCT', 80), acao: { tipo: 'criar_embalagem' } };
  const l5 = { key: 'e', it: interpretarItemNota('OVOS C/30', 1, 'UN', 22), acao: { tipo: 'ignorar' } };
  const g = agruparLinhasNota([l1, l3, l2, l4, l5]);
  assert.equal(g.length, 2);
  assert.deepEqual(g[0].linhas.map((l) => l.key), ['a', 'b']);
  assert.deepEqual([g[0].it.qtdCompra, g[0].it.unidadeCompra, g[0].it.valorPago, g[0].it.somados], [1790, 'g', 32, 2]);
  assert.deepEqual([g[1].it.qtdCompra, g[1].it.valorPago, g[1].it.somados], [150, 120, 2]);
  // um UPDATE só: plano a partir da soma
  const p = planoAtualizacaoInsumo(g[0].it, { unidade_medida: 'g', quantidade_bruta: 395, quantidade_liquida: 395, valor_pago: 6.99 });
  assert.deepEqual([p.quantidade_bruta, p.valor_pago], [1790, 32]);
  // famílias diferentes não somam
  assert.equal(somarItensNota([l1.it, l5.it]), null);
  assert.equal(somarItensNota([l1.it]), l1.it);
});

test('DZ na unidade não multiplica de novo; DZ só na descrição vale 12', () => {
  assert.equal(interpretarItemNota('OVOS BRANCOS DZ', 2, 'DZ', 20).qtdCompra, 24);
  assert.equal(interpretarItemNota('OVOS BRANCOS DZ', 2, 'UN', 20).qtdCompra, 24);
  assert.equal(interpretarItemNota('OVOS C/12', 1, 'DZ', 10).qtdCompra, 12);
});

test('"CX 12" / "FD 6" / "PCT 10" na descrição; "PCT 500G" é medida', () => {
  const l = interpretarItemNota('LEITE INTEGRAL 1L CX 12', 1, 'CX', 60);
  assert.deepEqual([l.nomeLimpo, l.qtdCompra, l.unidadeCompra], ['Leite integral', 12, 'L']);
  assert.equal(interpretarItemNota('LEITE INTEGRAL 1L FD 6', 2, 'FD', 60).qtdCompra, 12);
  assert.deepEqual([interpretarItemNota('GUARDANAPO PCT 50', 1, 'PCT', 4).qtdCompra, interpretarItemNota('GUARDANAPO PCT 50', 1, 'PCT', 4).tipoSugerido], [50, 'embalagem']);
  const b = interpretarItemNota('BISCOITO PCT 500G', 1, 'UN', 5);
  assert.deepEqual([b.qtdCompra, b.unidadeCompra], [500, 'g']);
  assert.equal(interpretarItemNota('AGUA MIN 6X1,5L', 1, 'FD', 12).qtdCompra, 9);
});

test('limpeza/higiene e papel', async () => {
  const { pareceNaoAlimento } = await import('../src/utils/notaFiscal.js');
  for (const d of ['DETERGENTE YPE 500ML', 'SABAO EM PO OMO', 'PAPEL HIGIENICO NEVE 12UN', 'AMACIANTE 2L', 'DESINFETANTE', 'SHAMPOO', 'ESPONJA DUPLA FACE', 'AGUA SANITARIA 1L', 'PAPEL A4']) {
    assert.equal(pareceNaoAlimento(d), true, d);
  }
  for (const d of ['LEITE COND MOCA 395G', 'PAPEL MANTEIGA 30CM', 'ACUCAR REF 1KG', 'AGUA MIN 1,5L']) {
    assert.equal(pareceNaoAlimento(d), false, d);
  }
  assert.equal(interpretarItemNota('PAPEL MANTEIGA 30CM', 1, 'UN', 9).tipoSugerido, 'embalagem');
  assert.equal(interpretarItemNota('PAPEL ALUMINIO 45CM', 1, 'UN', 9).tipoSugerido, 'embalagem');
  assert.equal(interpretarItemNota('FILME PVC 28CM', 1, 'UN', 12).tipoSugerido, 'embalagem');
  assert.equal(interpretarItemNota('PAPEL HIGIENICO 12UN', 1, 'UN', 20).naoAlimento, true);
});

test('ação inicial: na dúvida ignora; "Criar todos" pula limpeza', async () => {
  const { decidirAcaoInicial, aplicarCriarTodos, contarNovosParaCriar } = await import('../src/utils/notaFiscal.js');
  const lc = interpretarItemNota('LEITE COND MOCA 395G', 1, 'UN', 7.49);
  const alvo = { tabela: 'materias_primas', id: 1, nome: 'Leite condensado' };
  const row = { id: 1, unidade_medida: 'g', quantidade_bruta: 395, quantidade_liquida: 395, valor_pago: 6.99 };
  const ok = decidirAcaoInicial(lc, { alvo }, row);
  assert.deepEqual([ok.acao.tipo, ok.motivo], ['atualizar', null]);
  // unidade de outra família: ignora (não duplica)
  const ovo = interpretarItemNota('OVOS C/30', 1, 'UN', 22);
  const un = decidirAcaoInicial(ovo, { alvo: { tabela: 'materias_primas', id: 4, nome: 'Ovo' } }, { unidade_medida: 'kg', quantidade_bruta: 1, valor_pago: 10 });
  assert.deepEqual([un.acao.tipo, un.motivo, un.alvo.nome], ['ignorar', 'unidade', 'Ovo']);
  // variação > 50%: ignora até confirmar
  const caro = interpretarItemNota('LEITE COND MOCA 395G', 1, 'UN', 15);
  const v = decidirAcaoInicial(caro, { alvo }, row);
  assert.deepEqual([v.acao.tipo, v.motivo], ['ignorar', 'variacao']);
  assert.ok(v.plano.pct > 50);
  // sem correspondência: ignora, marcado como novo
  const novo = decidirAcaoInicial(interpretarItemNota('BANANA PRATA', 1, 'KG', 6), { alvo: null }, null);
  assert.deepEqual([novo.acao.tipo, novo.motivo], ['ignorar', 'novo']);
  const limpeza = decidirAcaoInicial(interpretarItemNota('DETERGENTE 500ML', 1, 'UN', 3), { alvo: null }, null);
  assert.equal(limpeza.motivo, 'nao_alimento');

  const linhas = [
    { key: 'a', it: interpretarItemNota('BANANA PRATA', 1, 'KG', 6), acao: { tipo: 'ignorar' }, motivo: 'novo' },
    { key: 'b', it: interpretarItemNota('EMB PET 250ML C/50', 1, 'PCT', 40), acao: { tipo: 'ignorar' }, motivo: 'novo' },
    { key: 'c', it: interpretarItemNota('DETERGENTE 500ML', 1, 'UN', 3), acao: { tipo: 'ignorar' }, motivo: 'nao_alimento' },
    { key: 'd', it: ovo, acao: { tipo: 'ignorar' }, motivo: 'unidade' },
  ];
  assert.equal(contarNovosParaCriar(linhas), 2);
  assert.deepEqual(aplicarCriarTodos(linhas).map((l) => l.acao.tipo), ['criar_ingrediente', 'criar_embalagem', 'ignorar', 'ignorar']);
});

// Auditoria 12/2026: "LT" na nota é LATA, não litro, quando a descrição já traz
// a medida. 24 latas de leite de coco 200 ml = 4,8 L (antes: 24 L).
test('unidade LT/LATA com medida na descrição: quantidade é contagem de latas', () => {
  const coco = interpretarItemNota('LEITE COCO 200ML', 24, 'LT', 72);
  assert.deepEqual([coco.qtdCompra, coco.unidadeCompra, coco.valorPago], [4800, 'ml', 72]);
  const cond = interpretarItemNota('LEITE COND 395G', 12, 'LT', 89.9);
  assert.deepEqual([cond.qtdCompra, cond.unidadeCompra], [4740, 'g']);
  const lata = interpretarItemNota('LEITE COND 395G', 3, 'LATA', 21);
  assert.deepEqual([lata.qtdCompra, lata.unidadeCompra], [1185, 'g']);
  // "L" com quantidade inteira e medida própria na descrição: também contagem.
  const oleo = interpretarItemNota('OLEO SOJA 900ML', 20, 'L', 150);
  assert.deepEqual([oleo.qtdCompra, oleo.unidadeCompra], [18000, 'ml']);
  const leite1l = interpretarItemNota('LEITE INTEGRAL 1L', 12, 'LT', 60);
  assert.deepEqual([leite1l.qtdCompra, leite1l.unidadeCompra], [12, 'L']);
  // Multipack na descrição continua multiplicando: 2 × (6 × 350 ml).
  const cerveja = interpretarItemNota('CERVEJA 6X350ML', 2, 'LT', 40);
  assert.deepEqual([cerveja.qtdCompra, cerveja.unidadeCompra], [4200, 'ml']);
});

test('LT/L sem medida na descrição, ou L fracionado, continua litro (granel)', () => {
  const granel = interpretarItemNota('LEITE INTEGRAL', 12, 'LT', 60);
  assert.deepEqual([granel.qtdCompra, granel.unidadeCompra], [12, 'L']);
  const frac = interpretarItemNota('OLEO SOJA 900ML', 1.5, 'L', 12);
  assert.deepEqual([frac.qtdCompra, frac.unidadeCompra], [1.5, 'L']);
  const kg = interpretarItemNota('QUEIJO MUSSARELA', 2.35, 'KG', 80);
  assert.deepEqual([kg.qtdCompra, kg.unidadeCompra], [2.35, 'kg']);
});

test('F08: variação de preço de centavos calculada sem arredondar e mostrada com 3 casas', async () => {
  const { textoAntesDepois } = await import('../src/utils/notaFiscal.js');
  // Forminha nº 5: 300 un por R$ 16,50 = R$ 0,055 a unidade; antes R$ 0,05.
  const it = interpretarItemNota('FORMINHA N5 MARROM C/300', 1, 'PCT', 16.5);
  const p = planoAtualizacaoEmbalagem({ ...it, unidadeCompra: 'un', qtdCompra: 300 }, { unidade_medida: 'Unidades', quantidade: 1, preco_embalagem: 0.05 });
  assert.equal(p.ok, true);
  assert.ok(Math.abs(p.novoExato - 0.055) < 1e-12);
  assert.equal(p.pct, 10); // não +20% (0,05 → 0,06 arredondado)
  assert.equal(textoVariacao(p.pct), '+10%');
  assert.equal(textoAntesDepois(p.antigo, p.novoExato), 'R$ 0,050 → R$ 0,055');
  // Acima de R$ 0,10 segue com 2 casas.
  assert.equal(textoAntesDepois(6.99, 7.49), 'R$ 6,99 → R$ 7,49');
});
