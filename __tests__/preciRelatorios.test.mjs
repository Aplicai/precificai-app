/**
 * Testes — falas da Precí nos Relatórios e no Simulador (Tour v5, prints 191,
 * 192, 194, 196, 239 e 242): reação certa por estado e voz da Precí.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REACOES } from '../src/components/preci/reacoesSvg.js';
import { veredictoDoMes, falaIngredientes, falaSimulador, falaMeta, nomeCurto, reaisInteiros } from '../src/utils/preciRelatorios.js';

function vozOk(f, rotulo) {
  assert.ok(f && typeof f.texto === 'string', rotulo);
  assert.ok(REACOES.includes(f.reacao), `${rotulo}: reação ${f.reacao}`);
  assert.ok(f.texto.length <= 96, `${rotulo}: longa (${f.texto.length}): ${f.texto}`);
  assert.doesNotMatch(f.texto, /—|–|\bCMV\b|markup|margem/i, `${rotulo}: ${f.texto}`);
  assert.doesNotMatch(f.texto.replace(/R\$ ?[\d.,]+/g, '').replace(/\d+[.,]\d+/g, ''), /[.!?]\s+\S/, `${rotulo}: duas frases: ${f.texto}`);
}

const NOME_LONGO = 'Bolo de pote de chocolate belga com morango 250 ml';

test('Relatório Geral: veredito do mês com a reação certa (prejuízo de verdade é só fraco)', () => {
  const base = { lucroMes: 1185, lucro: '20', lucroPositivo: true };
  assert.equal(veredictoDoMes({ resumo: null }), null);
  const casos = [
    [{ resumo: { ...base, lucroMes: -1234567, lucro: '8', lucroPositivo: false } }, 'fraco'],
    [{ resumo: base, atencao: [{ nome: NOME_LONGO, lucro: -0.27 }] }, 'preocupa'],
    [{ resumo: base, atencao: [{ nome: 'A', lucro: -1 }, { nome: 'B', lucro: -2 }] }, 'preocupa'],
    [{ resumo: { ...base, lucro: '9' }, margemMeta: 0.15 }, 'preocupa'],
    [{ resumo: base, atencao: [{ nome: 'A', lucro: 0.05 }], margemMeta: 0.15 }, 'lembrete'],
    [{ resumo: { ...base, lucroMes: 9876543 }, margemMeta: 0.15 }, 'lucro'],
  ];
  for (const [entrada, reacao] of casos) {
    const f = veredictoDoMes(entrada);
    vozOk(f, reacao);
    assert.equal(f.reacao, reacao, f.texto);
  }
  assert.match(veredictoDoMes(casos[0][0]).texto, /R\$\u00A01\.234\.567/);
});

test('Relatório de ingredientes: alta de preço assusta, tudo em dia vira dica de fornecedor', () => {
  vozOk(falaIngredientes({ variacoes: [{ nome: NOME_LONGO, delta: 0.211 }] }), 'alta');
  assert.equal(falaIngredientes({ variacoes: [{ nome: 'Leite', delta: 0.211 }] }).reacao, 'assustada');
  assert.equal(falaIngredientes({ variacoes: [{ nome: 'Leite', delta: 0.4 }] }).reacao, 'brava');
  assert.equal(falaIngredientes({ variacoes: [{ nome: 'Leite', delta: 0.06 }], semPreco: 2 }).reacao, 'atencao');
  for (const n of [1, 12]) {
    vozOk(falaIngredientes({ semPreco: n }), `semPreco ${n}`);
    vozOk(falaIngredientes({ estimados: n }), `estimados ${n}`);
    vozOk(falaIngredientes({ antigos: n }), `antigos ${n}`);
    vozOk(falaIngredientes({ semData: n }), `semData ${n}`);
  }
  const ok = falaIngredientes({ maisPesa: { nome: NOME_LONGO, parte: 0.54 } });
  vozOk(ok, 'em dia');
  assert.equal(ok.reacao, 'feira');
  assert.match(ok.texto, /54%/);
  vozOk(falaIngredientes({}), 'sem nada');
});

test('Simulador de impacto: explica antes e dá o veredito depois', () => {
  const antes = falaSimulador({ resultados: null });
  vozOk(antes, 'antes');
  assert.equal(antes.reacao, 'balanca');
  const r = [{ margemNova: 0.1 }];
  assert.equal(falaSimulador({ ajuste: 10, resultados: r, noPrejuizo: 3, emRisco: 3 }).reacao, 'fraco');
  assert.equal(falaSimulador({ ajuste: 10, resultados: r, emRisco: 2 }).reacao, 'preocupa');
  assert.equal(falaSimulador({ ajuste: -10, resultados: r }).reacao, 'feliz');
  assert.equal(falaSimulador({ ajuste: 10, resultados: r }).reacao, 'aliviada');
  for (const e of [
    { ajuste: 0, resultados: r }, { ajuste: 10, resultados: [] },
    { ajuste: 10, resultados: r, noPrejuizo: 1 }, { ajuste: 10, resultados: r, noPrejuizo: 12 },
    { ajuste: 10, resultados: r, emRisco: 1 }, { ajuste: 10, resultados: r, emRisco: 12 },
    { ajuste: -10, resultados: r }, { ajuste: 10, resultados: r },
  ]) vozOk(falaSimulador(e), JSON.stringify(e));
});

test('Meta de faturamento: tudo pela Precí, com reação no "como chegamos"', () => {
  const intro = falaMeta({});
  vozOk(intro, 'intro');
  assert.equal(intro.onde, 'topo');
  const inv = falaMeta({ resultado: { inviavel: true } });
  vozOk(inv, 'inviável');
  assert.equal(inv.reacao, 'fraco');
  const res = { faturamentoDiario: 336.19 };
  for (const e of [
    { resultado: res, lucro: 10000, foraDaMedia: [NOME_LONGO] },
    { resultado: res, lucro: 10000, foraDaMedia: ['A', 'B'] },
    { resultado: { faturamentoDiario: 12345.6 }, lucro: 100000 },
    { resultado: { faturamentoDiario: 12345.6 }, lucro: 100000, realizado: 50 },
  ]) {
    const f = falaMeta(e);
    vozOk(f, JSON.stringify(e));
    assert.equal(f.onde, 'resultado');
  }
  assert.equal(falaMeta({ resultado: res, lucro: 3000 }).reacao, 'calcula');
});

test('nome curto e reais inteiros', () => {
  assert.equal(nomeCurto('Brigadeiro'), 'Brigadeiro');
  assert.ok(nomeCurto(NOME_LONGO).length <= 22);
  assert.equal(reaisInteiros(-1185.4), 'R$\u00A01.185');
});

test('telas: uma Precí só e sem Alert.alert de 2 botões', () => {
  const src = (f) => readFileSync(new URL(`../src/screens/${f}`, import.meta.url), 'utf8');
  // Relatórios: um lugar só. Simulador: 2 por aba, um OU outro (antes/depois do resultado).
  for (const [f, max] of [['RelatorioSimplesScreen.js', 1], ['RelatorioInsumosScreen.js', 1], ['SimuladorScreen.js', 4]]) {
    const s = src(f);
    assert.doesNotMatch(s, /Alert\.alert\([^)]*\[\s*\{[^\]]*\},\s*\{/s, f);
    assert.ok((s.match(/<PreciDica\b/g) || []).length <= max, `${f}: PreciDica demais`);
  }
  const sim = src('SimuladorScreen.js');
  assert.match(sim, /\{!resultados && \(\(\) =>/, 'Precí do topo some quando o resultado aparece');
  assert.match(sim, /falaDaMeta\.onde === 'topo'/);
  assert.match(sim, /falaDaMeta\.onde === 'resultado'/);
  assert.match(sim, /em relação ao preço que você paga hoje/);
  assert.match(sim, /ConfirmDeleteModal/);
});

test('tour v7 (058): com filtro de categoria a fala diz "se todas as vendas fossem de…"', () => {
  const base = { lucroMes: 1390, lucro: '23', lucroPositivo: true };
  const casos = [
    [{ resumo: base, margemMeta: 0.15, categoria: 'Bolos' }, 'lucro'],
    [{ resumo: base, atencao: [{ nome: 'A', lucro: 0.05 }], margemMeta: 0.15, categoria: 'Bolos' }, 'lembrete'],
    [{ resumo: { ...base, lucroMes: -1234567, lucro: '8', lucroPositivo: false }, categoria: 'Doces finos' }, 'fraco'],
    [{ resumo: base, atencao: [{ nome: NOME_LONGO, lucro: -0.27 }], categoria: 'Bolos' }, 'preocupa'],
  ];
  for (const [entrada, reacao] of casos) {
    const f = veredictoDoMes(entrada);
    vozOk(f, reacao);
    assert.equal(f.reacao, reacao, f.texto);
    assert.match(f.texto, new RegExp(entrada.categoria));
    assert.doesNotMatch(f.texto, /você fica com/);
  }
  // Sem categoria: igual a antes.
  assert.match(veredictoDoMes({ resumo: base, margemMeta: 0.15 }).texto, /^Mês no azul, você fica com/);
});
